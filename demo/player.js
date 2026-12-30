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
const network=document.querySelector('#network');
let player;
let lastSpeed=null;
let segmentRate=null;
// Pace delivery to HLS.js, including the progress callback used for demuxing.
// The browser's actual connection and other tabs are unaffected.
function pacedLoader(mbps){
 return class extends Hls.DefaultConfig.loader{
  load(context,config,callbacks){
   const begin=performance.now();
   const progress=[];
   super.load(context,config,{
    ...callbacks,
    onProgress:(...args)=>progress.push(args),
    onSuccess:(response,stats,...rest)=>{
     const target=begin+response.data.byteLength*8/(mbps*1000);
     this.delay=setTimeout(()=>{
      stats.loading.end=performance.now();
      for(const args of progress)callbacks.onProgress?.(...args);
      callbacks.onSuccess(response,stats,...rest);
     },Math.max(0,target-performance.now()));
    }
   });
  }
  abort(){clearTimeout(this.delay);super.abort()}
  destroy(){clearTimeout(this.delay);super.destroy()}
 };
}
function connectStream(){
 const resume=!v.paused;
 const position=v.currentTime;
 buttons.forEach(button=>button.disabled=true);
 player?.destroy();
 const mbps=Number(network.value);
 const options={capLevelToPlayerSize:false,maxBufferLength:5,maxMaxBufferLength:6,startPosition:position};
 if(mbps){
  options.fLoader=pacedLoader(mbps);
  options.abrEwmaDefaultEstimate=mbps*1e6;
 }
 player=new Hls(options);
 player.on(Hls.Events.FRAG_LOADED,(_, {frag})=>{
  const {loading,loaded}=frag.stats;
  if(loading.end>loading.start)lastSpeed=loaded*8/(loading.end-loading.start)/1000;
 });
 player.on(Hls.Events.FRAG_CHANGED,(_, {frag})=>{
  segmentRate=frag.stats.loaded*8/frag.duration/1e6;
 });
 player.on(Hls.Events.ERROR,(_,e)=>{
  if(!e.fatal)return;
  state('Bağlantı hatası');
  start.hidden=true;
  document.querySelector('#note').textContent='Video yüklenemedi. Sayfayı yenileyip tekrar dene.';
 });
 v.addEventListener('loadeddata',()=>{
  buttons.forEach(button=>button.disabled=false);
 },{once:true});
 player.loadSource(master);
 player.attachMedia(v);
 if(resume)v.play().catch(()=>{if(!v.controls)start.hidden=false});
}
if(window.Hls && Hls.isSupported()){
 network.disabled=false;
 network.value='0';
 connectStream();
 network.onchange=()=>{
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',i===0));
  lastSpeed=segmentRate=null;
  document.querySelector('#note').textContent=network.value==='0'
   ?'Otomatik kalite gerçek bağlantı hızına göre ayarlanır.'
   :'Simülasyon yalnızca bu oynatıcıya segment teslimini yavaşlatır. Otomatik kalite etkin.';
  connectStream();
 };
}else if(v.canPlayType('application/vnd.apple.mpegurl')){
 v.src=master;
 document.querySelector('#note').textContent='Bu tarayıcının yerleşik oynatıcısında ağ simülasyonu kullanılamıyor.';
}
else {start.hidden=true;state("Desteklenmiyor");document.querySelector('#note').textContent='Bu tarayıcı HLS oynatmayı desteklemiyor.';buttons.forEach(b=>b.disabled=true)}
buttons.forEach((b,i)=>b.onclick=()=>{
 buttons.forEach(x=>x.setAttribute('aria-pressed',x===b));
 if(player){
  player.currentLevel=i-1;
  return
 }
 const time=v.currentTime,paused=v.paused;
 v.onloadedmetadata=()=>{v.currentTime=time;if(!paused)v.play()};
 v.src=[master,folder+'/360/index.m3u8',folder+'/720/index.m3u8',folder+'/1080/index.m3u8'][i]
});
