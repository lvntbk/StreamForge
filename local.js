(()=>{
 const el=id=>document.getElementById(id);
 const input=el('file'),convert=el('convert'),save=el('save'),msg=el('msg');
 let source,worker,file,timer;
 const limits='Dönüştürme sınırı 100 MB, 2 dakika ve 8,3 megapiksel.';
 function stop(text=''){
  el('compression').disabled=el('resolution').disabled=false;
  clearTimeout(timer);
  worker?.terminate();
  worker=null;
  convert.textContent='Sıkıştır ve MP4 oluştur';
  msg.textContent=text;
 }
 function clearResult(){
  el("comparison").hidden=true;
  if(save.hasAttribute('href'))URL.revokeObjectURL(save.href);
  save.removeAttribute('href');
  save.hidden=true;
 }
 el('compression').onchange=el('resolution').onchange=()=>{
  clearResult();
  if(!convert.disabled)msg.textContent=limits;
 };
 function openFile(next){
  if(!next)return;
  if(!next.type.startsWith('video/')&&!/\.(mp4|webm|mov|mkv|m4v|avi)$/i.test(next.name)){
   el('note').textContent='Bir video dosyası seç. MP4 veya WebM deneyebilirsin.';
   return;
  }
  stop();
  if(source)URL.revokeObjectURL(source);
  clearResult();
  convert.disabled=true;
  file=next;
  player?.destroy();
  player=null;
  localMetrics();
  document.querySelector('aside').hidden=true;
  el('local').hidden=false;
  document.querySelector('.clip[aria-current]')?.removeAttribute('aria-current');
  document.querySelector('small').textContent='YEREL VİDEO';
  document.querySelector('h1').textContent=file.name;
  el('note').textContent='Dosya cihazında kalır. Çözünürlük kaynaktan büyükse video büyütülmez.';
  el('size').textContent=(file.size/1e6).toLocaleString('tr-TR',{maximumFractionDigits:3})+' MB';
  el('dimensions').textContent=el('length').textContent='—';
  start.hidden=false;
  v.controls=false;
  v.muted=false;
  v.loop=false;
  v.removeAttribute('poster');
  v.setAttribute('aria-label',file.name);
  state('Yükleniyor');
  v.onloadedmetadata=()=>{
   if(!v.videoWidth || !v.videoHeight){v.onerror();return}
   el('dimensions').textContent=v.videoWidth+' × '+v.videoHeight;
   el('length').textContent=v.duration.toLocaleString('tr-TR',{maximumFractionDigits:2})+' sn';
   convert.disabled=!file.size || file.size>100e6 || !Number.isFinite(v.duration) ||
    v.duration<=0 || v.duration>120 || v.videoWidth*v.videoHeight>3840*2160;
   msg.textContent=limits;
  };
  v.onerror=()=>{
   stop();
   v.pause();
   state('Açılamadı');
   start.hidden=true;
   convert.disabled=true;
   msg.textContent='Bu video tarayıcıda açılamadı. MP4 veya WebM dene.';
  };
  v.onended=()=>state('Bitti');
  source=URL.createObjectURL(file);
  v.src=source;
  v.load();
  v.scrollIntoView({block:'nearest'});
 }
 input.onchange=()=>{openFile(input.files[0]);input.value=''};
 el('choose').onclick=el('pick').onclick=()=>input.click();
 window.ondragover=e=>{e.preventDefault();document.body.classList.add('over')};
 window.ondragleave=e=>{if(!e.relatedTarget)document.body.classList.remove('over')};
 window.ondrop=e=>{
  e.preventDefault();
  document.body.classList.remove('over');
  openFile(e.dataTransfer.files[0]);
 };
 convert.onclick=()=>{
  if(worker){stop('İptal edildi.');return}
  clearResult();
  v.pause();
  try{worker=new Worker('convert.js')}
  catch{stop('Dönüştürücü başlatılamadı.');return}
  el('compression').disabled=el('resolution').disabled=true;
  const current=worker;
  timer=setTimeout(()=>stop('İşlem süresi doldu. Daha kısa bir video dene.'),300000);
  convert.textContent='İptal et';
  msg.textContent='Dönüştürücü yükleniyor…';
  worker.onerror=()=>worker===current && stop('Dönüştürme başarısız. Daha küçük bir video dene.');
  worker.onmessage=({data})=>{
   if(current!==worker)return;
   if(data.error)return stop(data.error);
   if(data.status){msg.textContent=data.status;return}
   const result=new Blob([data.data],{type:'video/mp4'});
   if(save.hasAttribute('href'))URL.revokeObjectURL(save.href);
   save.href=URL.createObjectURL(result);
   save.download=file.name.replace(/\.[^.]*$/,'').replace(/[^\p{L}\p{N} _-]/gu,'_').slice(0,80)+'-streamforge.mp4';
   save.hidden=false;
   const diff=(result.size/file.size-1)*100;
   el('comparison').hidden=false;
   for(const [id,bar,bytes] of [['before','inputBar',file.size],['after','outputBar',result.size]]){
    el(id).textContent=(bytes/1e6).toLocaleString('tr-TR',{maximumFractionDigits:3})+' MB';
    el(bar).max=Math.max(file.size,result.size);
    el(bar).value=bytes;
   }
   stop('MP4 hazır · '+(Math.abs(diff)<0.05?'Boyut aynı':'%'+Math.abs(diff).toLocaleString('tr-TR',{maximumFractionDigits:1})+(diff>0?' daha büyük':' daha küçük')));
  };
  worker.postMessage({file,height:Number(el('resolution').value),crf:Number(el('compression').value)});
 };
})();
