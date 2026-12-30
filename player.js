const sunset=new URLSearchParams(location.search).get('clip')==='sunset';
const folder=sunset?'sunset':'hls';
document.querySelectorAll('.clip')[Number(sunset)].setAttribute('aria-current','page');
const v=document.querySelector('video'),buttons=[...document.querySelectorAll('nav button')],master=folder+'/master.m3u8';
if(sunset){
 document.querySelector('h1').textContent='Gün batımı';
 document.querySelector('aside .row:last-child b').textContent='12 sn';
 v.poster='sunset.jpg';
 v.setAttribute('aria-label','Gün batımı animasyonu');
}
v.onresize=()=>{if(v.videoHeight)document.querySelector('#res').textContent=v.videoWidth+' × '+v.videoHeight};
const start=document.querySelector('#start'), statusText=document.querySelector('#status');
function state(label,active=false){
 statusText.textContent=label;
 statusText.classList.toggle('active',active);
}
start.onclick=()=>v.play().catch(()=>state('Oynatılamadı'));
v.onclick=()=>{if(!start.hidden)start.click()};
v.onplay=()=>{start.hidden=true;v.controls=true};
v.onplaying=()=>state('Oynatılıyor',true);
v.onpause=()=>!v.error && state('Duraklatıldı');
v.onwaiting=()=>!v.error && state('Yükleniyor');
v.onloadeddata=()=>{if(v.videoHeight && !start.hidden)state('Hazır',true)};
let player;
if(window.Hls && Hls.isSupported()){
 player=new Hls({capLevelToPlayerSize:false});player.loadSource(master);player.attachMedia(v);
 player.on(Hls.Events.ERROR,(_,e)=>{if(e.fatal){state('Bağlantı hatası');start.hidden=true;document.querySelector('#note').textContent='Video yüklenemedi. Sayfayı yenileyip tekrar dene.'}});
}else if(v.canPlayType('application/vnd.apple.mpegurl')) v.src=master;
else {start.hidden=true;state("Desteklenmiyor");document.querySelector('#note').textContent='Bu tarayıcı HLS oynatmayı desteklemiyor.';buttons.forEach(b=>b.disabled=true)}
buttons.forEach((b,i)=>b.onclick=()=>{
 buttons.forEach(x=>x.setAttribute('aria-pressed',x===b));
 if(player){
  player.currentLevel=i-1;
  return
 }
 const time=v.currentTime,paused=v.paused;
 v.onloadedmetadata=()=>{v.currentTime=time;if(!paused)v.play()};
 v.src=[master,folder+'/360/index.m3u8',folder+'/720/index.m3u8'][i]
});
