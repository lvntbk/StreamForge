(()=>{
 const el=id=>document.getElementById(id);
 const notice=text=>{el('toolMessage').textContent=text};
 el('rate').onchange=()=>v.defaultPlaybackRate=v.playbackRate=Number(el('rate').value);
 el('still').onclick=()=>{
  if(!v.videoWidth || v.readyState<2){notice('Önce videoyu oynat.');return}
  const frame=document.createElement('canvas');
  frame.width=v.videoWidth;
  frame.height=v.videoHeight;
  try{
   frame.getContext('2d').drawImage(v,0,0);
   const link=document.createElement('a');
   link.download='streamforge-'+Math.round(v.currentTime*1000)+'.jpg';
   link.href=frame.toDataURL('image/jpeg',0.94);
   link.click();
   notice('');
  }catch{notice('Bu kare kaydedilemedi.')}
 };
 el('pip').hidden=!document.pictureInPictureEnabled;
 el('pip').onclick=async()=>{
  try{
   if(document.pictureInPictureElement)await document.exitPictureInPicture();
   else await v.requestPictureInPicture();
   notice('');
  }catch{notice('Önce oynatmayı başlat veya tarayıcı izinlerini kontrol et.')}
 };
 el('full').onclick=async()=>{
  try{
   if(v.requestFullscreen)await v.requestFullscreen();
   else v.webkitEnterFullscreen();
  }catch{notice('Tam ekran için oynatıcı kontrollerini kullan.')}
 };
 el('edit').onclick=()=>{
  if(el('local').hidden)el('file').click();
  else el('local').scrollIntoView();
 };
 let promptEvent;
 window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();
  promptEvent=event;
 });
 el('install').onclick=async()=>{
  if(!promptEvent){el('guide').showModal();return}
  const event=promptEvent;
  promptEvent=null;
  await event.prompt();
 };
 window.addEventListener('appinstalled',()=>el('install').hidden=true);
 if(matchMedia('(display-mode: standalone)').matches || navigator.standalone)el('install').hidden=true;
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>notice('Çevrimdışı açılış etkinleştirilemedi.'));
 if(!navigator.onLine)notice('Çevrimdışısın. Video seçerek cihazındaki bir dosyayı oynatabilirsin.');
 function theme(light){
  document.documentElement.classList.toggle('light',light);
  el('theme').setAttribute('aria-pressed',String(light));
 }
 try{theme(localStorage.getItem('sf-theme')==='light')}catch{}
 el('theme').onclick=()=>{
  const light=!document.documentElement.classList.contains('light');
  theme(light);
  try{localStorage.setItem('sf-theme',light?'light':'dark')}catch{}
 };
})();
