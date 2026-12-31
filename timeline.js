(()=>{
 const get=id=>document.getElementById(id);
 const play=get('play'),seek=get('seek'),frames=get('frames');
 const ctx=frames.getContext('2d');
 const film=document.createElement('canvas');
 film.width=2560;
 film.height=90;
 const strip=film.getContext('2d');
 const cover=new Image();
 let reader;
 function paint(){
  const count=Math.min(16,Math.max(4,Math.round(frames.clientWidth/80)));
  frames.width=count*160;
  for(let i=0;i<count;i++){
   const source=Math.floor((i+0.5)*16/count);
   ctx.drawImage(film,source*160,0,160,90,i*160,0,158,90);
  }
 }
 cover.onload=()=>{
  if(!get('local').hidden)return;
  strip.drawImage(cover,0,0);
  paint();
 };
 cover.src=folder+'/strip.jpg';
 new ResizeObserver(paint).observe(frames);
 // Sample a separate, muted decoder so thumbnail seeks never move the playhead.
 function release(){
  if(!reader)return;
  reader.onseeked=reader.onloadedmetadata=reader.onerror=null;
  reader.removeAttribute('src');
  reader.load();
  reader=null;
 }
 v.addEventListener('loadedmetadata',()=>{
  if(get('local').hidden)return;
  release();
  strip.clearRect(0,0,film.width,film.height);
  paint();
  if(!Number.isFinite(v.duration)||v.duration<=0||v.duration>120 || v.videoWidth*v.videoHeight>3840*2160)return;
  reader=document.createElement('video');
  reader.muted=reader.playsInline=true;
  let i=0;
  const next=()=>{reader.currentTime=v.duration*(i+.5)/16};
  reader.onloadedmetadata=next;
  reader.onerror=release;
  reader.onseeked=()=>{
   const scale=Math.min(160/reader.videoWidth,90/reader.videoHeight);
   const w=reader.videoWidth*scale,h=reader.videoHeight*scale;
   strip.drawImage(reader,i*160+(160-w)/2,(90-h)/2,w,h);
   paint();
   if(++i===16)release();
   else next();
  };
  reader.src=v.src;
 });
 v.addEventListener('emptied',()=>{
  release();
  if(!get('local').hidden){
   strip.clearRect(0,0,film.width,film.height);
   paint();
  }
 });
 const clock=seconds=>{
  if(!Number.isFinite(seconds))return '--:--';
  return [Math.floor(seconds/60),Math.floor(seconds%60)].map(n=>String(n).padStart(2,'0')).join(':');
 };
 function sync(){
  seek.disabled=!(v.duration>0 && Number.isFinite(v.duration));
  seek.value=seek.disabled?0:Math.round(v.currentTime/v.duration*1000);
  get('elapsed').textContent=clock(v.currentTime);
  get('total').textContent=clock(v.duration);
  seek.setAttribute('aria-valuetext',clock(v.currentTime)+' / '+clock(v.duration));
 }
 function icon(){
  play.querySelector('path').setAttribute('d',v.paused?'M7 4l13 8-13 8z':'M6 4h4v16H6zM14 4h4v16h-4z');
  play.dataset.tr=v.paused?'Oynat':'Duraklat';
  play.setAttribute('aria-label',document.documentElement.lang==='en'?(v.paused?'Play':'Pause'):play.dataset.tr);
 }
 play.onclick=()=>v.paused?v.play().catch(()=>state("Oynatılamadı")):v.pause();
 seek.oninput=()=>{if(!seek.disabled)v.currentTime=v.duration*Number(seek.value)/1000};
 for(const event of ['durationchange','timeupdate','emptied','seeked'])v.addEventListener(event,sync);
 for(const event of ['play','pause','emptied','ended'])v.addEventListener(event,icon);
 sync();
 icon();
})();
