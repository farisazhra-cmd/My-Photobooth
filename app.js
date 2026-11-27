'use strict';
const $=id=>document.getElementById(id);
const CW=360,CH=480,PAD=30,GAP=18,HEAD=90,FOOT=70;
const THEMES={
  polos:{bg:'#fff0f6',ac:'#ff6fa5',t:'My Photobooth'},
  ultah:{bg:'#ffe9f1',ac:'#ff4d94',t:'Happy Birthday!'},
  nikah:{bg:'#fffaf0',ac:'#b8975a',t:'Our Wedding Day'},
  retro:{bg:'#fdf3d8',ac:'#e0507a',t:'Retro Booth'}
};
const EMOJI=['💖','✨','🎀','🌸','⭐','😎','🎂','💍'];
let stream=null,facing='user',busy=false,shots=[],burst=[],picked=new Set(),stickers=[],logoImg=null,gifWorker=null;
const video=$('video'),strip=$('strip'),sleep=ms=>new Promise(r=>setTimeout(r,ms));

function toast(msg,ms=3200){const t=$('toast');t.textContent=msg;t.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>{t.hidden=true;},ms);}
function confirmBox(text,yes){
  $('mText').textContent=text;$('modal').hidden=false;
  const close=()=>{$('modal').hidden=true;$('mYes').onclick=$('mNo').onclick=null;};
  $('mYes').onclick=()=>{close();yes();};$('mNo').onclick=close;
}
function savePrefs(){try{localStorage.setItem('mpb',JSON.stringify({n:$('count').value,f:$('frame').value,k:$('filter').value}));}catch(e){}}
function loadPrefs(){
  try{
    const p=JSON.parse(localStorage.getItem('mpb')||'null');
    if(p){
      if(['3','4'].includes(p.n))$('count').value=p.n;
      if(THEMES[p.f])$('frame').value=p.f;
      if(['normal','bw','vintage','grain'].includes(p.k))$('filter').value=p.k;
    }
  }catch(e){}
}
$('date').value=new Date().toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'});

/* Kamera */
function stopCam(){
  if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}
  video.srcObject=null;$('ph').hidden=false;$('bStrip').disabled=true;$('bBurst').disabled=true;$('bCam').textContent='Aktifkan kamera';
}
async function startCam(){
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){toast('Kamera tidak didukung. Gunakan tombol Unggah foto.');return;}
  stopCam();
  try{
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:facing,width:{ideal:1280},height:{ideal:720}},audio:false});
    video.srcObject=stream;await video.play();
    video.classList.toggle('mirror',facing==='user');
    $('ph').hidden=true;$('bStrip').disabled=false;$('bBurst').disabled=false;$('bSwitch').hidden=false;$('bCam').textContent='Matikan kamera';
  }catch(e){
    stream=null;
    toast(e&&e.name==='NotAllowedError'?'Izin kamera ditolak. Izinkan kamera di browser atau unggah foto.':'Kamera tidak bisa dibuka (mungkin dipakai aplikasi lain). Coba unggah foto.',4500);
  }
}
window.addEventListener('pagehide',stopCam);

/* Ambil foto */
function crop(src,sw,sh){
  const c=document.createElement('canvas');c.width=CW;c.height=CH;
  const t=CW/CH;let cw=sw,ch=sh;
  if(sw/sh>t)cw=sh*t;else ch=sw/t;
  c.getContext('2d').drawImage(src,(sw-cw)/2,(sh-ch)/2,cw,ch,0,0,CW,CH);
  return c;
}
const grab=()=>crop(video,video.videoWidth,video.videoHeight);
async function flash(){const f=$('flash');f.hidden=false;await sleep(120);f.hidden=true;}
async function countdown(){
  const cd=$('cd');
  for(let k=3;k>=1;k--){cd.textContent=k;cd.hidden=false;await sleep(900);}
  cd.hidden=true;
}
async function takeStrip(){
  if(busy||!stream)return;busy=true;setBtns(true);
  const n=+$('count').value,arr=[];
  for(let i=0;i<n;i++){
    toast('Foto '+(i+1)+' dari '+n,1200);
    await countdown();await flash();arr.push(grab());
  }
  busy=false;setBtns(false);showResult(arr);
}
async function takeBurst(){
  if(busy||!stream)return;busy=true;setBtns(true);
  burst=[];toast('Burst dimulai, gaya terbaikmu!',1500);await sleep(1200);
  for(let i=0;i<7;i++){burst.push(grab());flash();await sleep(400);}
  busy=false;setBtns(false);openPicker();
}
function setBtns(d){['bStrip','bBurst','bCam'].forEach(id=>{$(id).disabled=d||(id!=='bCam'&&!stream);});}
function openPicker(){
  const n=+$('count').value;picked=new Set();
  const g=$('pickGrid');g.textContent='';
  burst.forEach((c,i)=>{
    const t=document.createElement('canvas');t.width=CW/2;t.height=CH/2;
    t.getContext('2d').drawImage(c,0,0,t.width,t.height);
    t.onclick=()=>{
      if(picked.has(i))picked.delete(i);else if(picked.size<n)picked.add(i);else toast('Maksimal '+n+' foto.');
      t.classList.toggle('sel',picked.has(i));updPick();
    };
    g.appendChild(t);
  });
  $('picker').hidden=false;updPick();$('picker').scrollIntoView({behavior:'smooth'});
}
function updPick(){
  const n=+$('count').value;
  $('pickInfo').textContent='Terpilih '+picked.size+' dari '+n+' foto. Urutan sesuai ketukanmu.';
  $('bUse').disabled=picked.size!==n;
}
$('bUse').onclick=()=>{
  const arr=[...picked].map(i=>burst[i]);burst=[];picked=new Set();$('picker').hidden=true;showResult(arr);
};
$('fUp').onchange=async e=>{
  const files=[...e.target.files].filter(f=>f.type.startsWith('image/')),n=+$('count').value;
  e.target.value='';
  if(!files.length){toast('Pilih file gambar.');return;}
  const arr=[];
  try{
    for(const f of files.slice(0,n)){
      const bmp=await createImageBitmap(f);arr.push(crop(bmp,bmp.width,bmp.height));
    }
  }catch(err){toast('Gagal membaca gambar.');return;}
  while(arr.length<n)arr.push(arr[arr.length%files.length]);
  if(files.length<n)toast('Foto kurang dari '+n+', beberapa foto diulang.');
  showResult(arr);
};

/* Render strip */
function filtered(c){
  const k=$('filter').value;
  if(k==='normal')return c;
  const o=document.createElement('canvas');o.width=c.width;o.height=c.height;
  const x=o.getContext('2d');x.drawImage(c,0,0);
  const d=x.getImageData(0,0,o.width,o.height),p=d.data;
  for(let i=0;i<p.length;i+=4){
    const r=p[i],g=p[i+1],b=p[i+2];
    if(k==='bw'){p[i]=p[i+1]=p[i+2]=.299*r+.587*g+.114*b;}
    else if(k==='vintage'){
      p[i]=(.393*r+.769*g+.189*b)*.9+18;p[i+1]=(.349*r+.686*g+.168*b)*.9+14;p[i+2]=(.272*r+.534*g+.131*b)*.85+22;
    }else{
      const v=.299*r+.587*g+.114*b,n=(Math.random()-.5)*70;
      p[i]=v*.4+r*.6+n;p[i+1]=v*.4+g*.6+n;p[i+2]=v*.4+b*.6+n;
    }
  }
  x.putImageData(d,0,0);return o;
}
function render(){
  const n=shots.length;if(!n)return;
  const th=THEMES[$('frame').value]||THEMES.polos,W=CW+PAD*2,H=HEAD+n*CH+(n-1)*GAP+FOOT;
  strip.width=W;strip.height=H;
  const x=strip.getContext('2d');
  x.fillStyle=th.bg;x.fillRect(0,0,W,H);
  x.strokeStyle=th.ac;x.lineWidth=8;x.strokeRect(4,4,W-8,H-8);
  shots.forEach((c,i)=>{
    const y=HEAD+i*(CH+GAP);
    x.drawImage(filtered(c),PAD,y);
    x.strokeStyle='#fff';x.lineWidth=4;x.strokeRect(PAD,y,CW,CH);
  });
  x.textAlign='center';x.fillStyle=th.ac;x.font='bold 30px system-ui,sans-serif';
  x.fillText(($('title').value.trim().slice(0,40)||th.t),W/2,56,W-PAD*2);
  x.fillStyle='#6b4a58';x.font='600 18px system-ui,sans-serif';x.textAlign='right';
  x.fillText($('date').value.slice(0,30),W-PAD,H-28);
  if(logoImg){
    const hh=44,ww=Math.min(110,logoImg.width*hh/logoImg.height);
    x.drawImage(logoImg,PAD,H-FOOT+8,ww,hh);
  }
  x.textAlign='center';x.font='46px system-ui,sans-serif';
  stickers.forEach(s=>x.fillText(s.e,s.x*W,s.y*H));
}
function showResult(arr){
  shots=arr;stickers=[];stopCam();
  $('result').hidden=false;render();$('result').scrollIntoView({behavior:'smooth'});
}
['filter','frame','title','date'].forEach(id=>$(id).addEventListener('input',()=>{savePrefs();render();}));
$('count').onchange=()=>{savePrefs();if(!$('picker').hidden)openPicker();};

/* Stiker */
const sb=$('stickers');
EMOJI.forEach(e=>{
  const b=document.createElement('button');b.type='button';b.textContent=e;b.setAttribute('aria-label','Stiker '+e);
  b.onclick=()=>{stickers.push({e,x:.15+Math.random()*.7,y:.12+Math.random()*.76});render();};
  sb.appendChild(b);
});
const cl=document.createElement('button');cl.type='button';cl.textContent='🗑';cl.setAttribute('aria-label','Hapus stiker');
cl.onclick=()=>{stickers=[];render();};sb.appendChild(cl);

/* Logo */
$('logo').onchange=e=>{
  const f=e.target.files[0];if(!f)return;
  if(!['image/png','image/jpeg','image/svg+xml'].includes(f.type)){toast('Logo harus PNG, JPG, atau SVG.');e.target.value='';return;}
  if(f.size>2*1024*1024){toast('Ukuran logo maksimal 2 MB.');e.target.value='';return;}
  const u=URL.createObjectURL(f),im=new Image();
  im.onload=()=>{logoImg=im;URL.revokeObjectURL(u);render();toast('Logo ditambahkan.');};
  im.onerror=()=>{URL.revokeObjectURL(u);toast('Logo tidak bisa dibaca.');};
  im.src=u;
};

/* Output */
function saveBlob(blob,name){
  const u=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(u),4000);
}
const toBlob=()=>new Promise(r=>strip.toBlob(r,'image/png'));
$('bDl').onclick=async()=>{const b=await toBlob();if(b){saveBlob(b,'my-photobooth.png');toast('Foto tersimpan 🎉');}};
$('bShare').onclick=async()=>{
  const b=await toBlob();if(!b)return;
  const f=new File([b],'my-photobooth.png',{type:'image/png'});
  if(navigator.canShare&&navigator.canShare({files:[f]})){
    try{await navigator.share({files:[f],title:'My Photobooth'});}
    catch(e){if(e.name!=='AbortError')toast('Gagal membagikan. Gunakan Unduh PNG.');}
  }else toast('Berbagi tidak didukung di perangkat ini. Gunakan Unduh PNG.');
};
$('bPrint').onclick=()=>window.print();
$('bGif').onclick=()=>{
  if(!shots.length||gifWorker)return;
  if(!window.Worker){toast('Browser tidak mendukung GIF.');return;}
  const w=240,h=320,frames=[];
  const seq=shots.map((c,i)=>i);
  const order=seq.concat(seq.slice(1,-1).reverse());
  order.forEach(i=>{
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const x=c.getContext('2d');x.drawImage(filtered(shots[i]),0,0,w,h);
    frames.push(x.getImageData(0,0,w,h).data.buffer);
  });
  $('prog').value=0;$('prog').hidden=false;$('bGif').disabled=true;
  try{gifWorker=new Worker('gif-worker.js');}
  catch(e){toast('Worker GIF gagal dimuat.');$('prog').hidden=true;$('bGif').disabled=false;return;}
  const end=()=>{gifWorker.terminate();gifWorker=null;$('prog').hidden=true;$('bGif').disabled=false;};
  gifWorker.onmessage=ev=>{
    if(ev.data.progress!==undefined)$('prog').value=ev.data.progress;
    if(ev.data.done){saveBlob(new Blob([ev.data.bytes],{type:'image/gif'}),'my-photobooth.gif');toast('GIF tersimpan 🎉');end();}
  };
  gifWorker.onerror=()=>{toast('Pembuatan GIF gagal.');end();};
  gifWorker.postMessage({frames,w,h,delay:12},frames);
};
$('bReset').onclick=()=>confirmBox('Hapus hasil ini dan mulai lagi?',()=>{
  shots=[];stickers=[];$('result').hidden=true;window.scrollTo({top:0,behavior:'smooth'});
});

/* Tombol kamera */
$('bCam').onclick=()=>{stream?stopCam():startCam();};
$('bSwitch').onclick=()=>{facing=facing==='user'?'environment':'user';startCam();};
$('bStrip').onclick=takeStrip;
$('bBurst').onclick=takeBurst;
loadPrefs();
