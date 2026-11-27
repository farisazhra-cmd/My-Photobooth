'use strict';
function lzw(idx){
  const out=[];let bits=0,nb=0,cs=9,next=258;const dict=new Map();
  const emit=c=>{bits|=c<<nb;nb+=cs;while(nb>=8){out.push(bits&255);bits>>>=8;nb-=8;}};
  emit(256);let p=idx[0];
  for(let i=1;i<idx.length;i++){
    const c=idx[i],k=p*256+c,g=dict.get(k);
    if(g!==undefined){p=g;continue;}
    emit(p);
    if(next<4096){
      if(next>=(1<<cs)&&cs<12)cs++;
      dict.set(k,next++);
    }else{emit(256);dict.clear();cs=9;next=258;}
    p=c;
  }
  emit(p);emit(257);
  if(nb>0)out.push(bits&255);
  return out;
}
function encode(frames,w,h,delay){
  const o=[];const b=(...a)=>o.push(...a);
  const str=s=>{for(const ch of s)o.push(ch.charCodeAt(0));};
  str('GIF89a');b(w&255,w>>8,h&255,h>>8,0xF7,0,0);
  for(let i=0;i<256;i++)b(Math.round(((i>>5)&7)*255/7),Math.round(((i>>2)&7)*255/7),Math.round((i&3)*255/3));
  b(0x21,0xFF,0x0B);str('NETSCAPE2.0');b(3,1,0,0,0);
  frames.forEach((buf,n)=>{
    const d=new Uint8ClampedArray(buf),idx=new Uint8Array(w*h);
    for(let i=0,j=0;i<d.length;i+=4,j++)idx[j]=((d[i]>>5)<<5)|((d[i+1]>>5)<<2)|(d[i+2]>>6);
    b(0x21,0xF9,4,0,delay&255,delay>>8,0,0);
    b(0x2C,0,0,0,0,w&255,w>>8,h&255,h>>8,0,8);
    const data=lzw(idx);
    for(let i=0;i<data.length;i+=255){const ch=data.slice(i,i+255);b(ch.length);for(const v of ch)o.push(v);}
    b(0);
    self.postMessage({progress:Math.round((n+1)/frames.length*100)});
  });
  b(0x3B);
  return new Uint8Array(o);
}
self.onmessage=e=>{
  const {frames,w,h,delay}=e.data;
  const bytes=encode(frames,w,h,delay);
  self.postMessage({done:true,bytes:bytes.buffer},[bytes.buffer]);
};
