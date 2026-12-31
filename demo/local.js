(()=>{
 const el=id=>document.getElementById(id);
 const input=el('file'),convert=el('convert'),save=el('save'),msg=el('msg');
 let source,worker,file,timer,previewEnd;
 const format=el('format'),begin=el('begin'),end=el('end');
 function buttonText(){
  convert.textContent={mp4:'Sıkıştır ve MP4 oluştur',mp3:'MP3 oluştur',gif:'GIF oluştur'}[format.value];
 }
 function validRange(){
  const a=begin.valueAsNumber,b=end.valueAsNumber;
  if(!(a>=0 && b>a && b<=Number(end.max))){
   msg.textContent='Başlangıç ve bitiş sürelerini kontrol et.';
   return false;
  }
  return true;
 }
 function update(){
  clearResult();
  buttonText();
  const limited=el('targetMB').value!=='0';
  el('qualitySettings').hidden=limited;
  el('sizeHint').hidden=!limited;
  el('visual').hidden=format.value==='mp3';
  el('videoSettings').hidden=format.value!=='mp4';
  if(!convert.disabled)msg.textContent=limits;
 }
 const preset=el('preset');
 el('settings').onchange=({target})=>{
  if(target===preset && preset.value){
   const chat=preset.value==='whatsapp';
   format.value='mp4';
   el('crop').value=chat?'original':'portrait';
   el('resolution').value=chat?'720':'1080';
   el('targetMB').value=chat?'10':'0';
   el('compression').value=chat?'28':'24';
  }else if(target!==el('mute') && target!==el('rotation')){
   preset.value='';
  }
  update();
 };
 function initRange(){
  const length=Math.floor(v.duration*100)/100;
  begin.max=end.max=el('inPoint').max=el('outPoint').max=length;
  begin.value=el('inPoint').value=0;
  end.value=el('outPoint').value=length;
  previewEnd=null;
  update();
 }
 el('resetTrim').onclick=initRange;
 for(const [box,id] of [[begin,'inPoint'],[end,'outPoint']]){
  const slider=el(id);
  for(const field of [box,slider])field.oninput=()=>{
   previewEnd=null;
   update();
   const other=field===box?slider:box;
   other.value=field.value;
   if(field.value && field.validity.valid){
    v.pause();
    v.currentTime=field.valueAsNumber;
   }
  };
 }
 el('preview').onclick=()=>{
  if(!validRange()){msg.scrollIntoView({block:'nearest'});return}
  v.currentTime=begin.valueAsNumber;
  previewEnd=end.valueAsNumber;
  v.play().catch(()=>state('Oynatılamadı'));
 };
 v.addEventListener('timeupdate',()=>{
  if(previewEnd!==null && v.currentTime>=previewEnd){
   v.pause();
   v.currentTime=previewEnd;
   previewEnd=null;
  }
 });
 v.addEventListener('pause',()=>{previewEnd=null});
 const limits='Dönüştürme sınırı 100 MB, 2 dakika ve 8,3 megapiksel.';
 function stop(text=''){
  el('compression').disabled=el('resolution').disabled=false;
  clearTimeout(timer);
  worker?.terminate();
  worker=null;
  buttonText();
  el('settings').disabled=el('trim').inert=false;
  el('progress').hidden=true;
  msg.textContent=text;
 }
 function clearResult(){
  el("comparison").hidden=true;
  if(save.hasAttribute('href'))URL.revokeObjectURL(save.href);
  save.removeAttribute('href');
  save.hidden=true;
 }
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
  previewEnd=null;
  el('trim').hidden=true;
  el('settings').querySelectorAll('select').forEach(select=>select.selectedIndex=0);
  el('compression').value='28';
  el('mute').checked=false;
  update();
  player?.destroy();
  player=null;
  localMetrics();
  document.querySelector('aside').hidden=true;
  el('local').hidden=false;
  document.dispatchEvent(new Event("sourcechange"));
  document.querySelector('.clip[aria-current]')?.removeAttribute('aria-current');
  document.querySelector('small').textContent='YEREL VİDEO';
  document.querySelector('h1').textContent=file.name;
  el('local').append(el('note'));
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
   el('trim').hidden=convert.disabled;
   if(!convert.disabled)initRange();
   msg.textContent=limits;
  };
  v.onerror=()=>{
   stop();
   v.pause();
   el('trim').hidden=true;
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
 el("compose").onclick=()=>{if(!convert.disabled&&validRange())openMix(file,begin.valueAsNumber,end.valueAsNumber,el("mute").checked)};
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
  if(!validRange())return;
  const type=format.value;
  if(type==='gif' && end.valueAsNumber-begin.valueAsNumber>10){
   msg.textContent='GIF için en fazla 10 saniyelik aralık seç.';
   return;
  }
  clearResult();
  v.pause();
  try{worker=new Worker('convert.js')}
  catch{stop('Dönüştürücü başlatılamadı.');return}
  el('compression').disabled=el('resolution').disabled=true;
  el('trim').inert=el('settings').disabled=true;
  el('progress').hidden=false;
  el('progress').removeAttribute('value');
  const current=worker;
  timer=setTimeout(()=>stop('İşlem süresi doldu. Daha kısa bir video dene.'),300000);
  convert.textContent='İptal et';
  msg.textContent='Dönüştürücü yükleniyor…';
  worker.onerror=()=>worker===current && stop('Dönüştürme başarısız. Daha küçük bir video dene.');
  worker.onmessage=({data})=>{
   if(current!==worker)return;
   if(data.error)return stop(data.error);
   if(data.progress!=null){
    el('progress').value=data.progress;
    msg.textContent='İşleniyor · %'+data.progress;
    return;
   }
   if(data.status){msg.textContent=data.status;return}
   const result=new Blob([data.data],{type:{mp4:'video/mp4',mp3:'audio/mpeg',gif:'image/gif'}[type]});
   if(save.hasAttribute('href'))URL.revokeObjectURL(save.href);
   save.href=URL.createObjectURL(result);
   save.download=file.name.replace(/\.[^.]*$/,'').replace(/[^\p{L}\p{N} _-]/gu,'_').slice(0,80)+'-streamforge.'+type;
   save.textContent=type.toUpperCase()+' indir';
   save.hidden=false;
   const diff=(result.size/file.size-1)*100;
   el('comparison').hidden=false;
   for(const [id,bar,bytes] of [['before','inputBar',file.size],['after','outputBar',result.size]]){
    el(id).textContent=(bytes/1e6).toLocaleString('tr-TR',{maximumFractionDigits:3})+' MB';
    el(bar).max=Math.max(file.size,result.size);
    el(bar).value=bytes;
   }
   stop(type.toUpperCase()+' hazır · '+(Math.abs(diff)<0.05?'Boyut aynı':'%'+Math.abs(diff).toLocaleString('tr-TR',{maximumFractionDigits:1})+(diff>0?' daha büyük':' daha küçük')));
  };
  worker.postMessage({file,format:type,targetMB:type==='mp4'?Number(el('targetMB').value):0,
   begin:begin.valueAsNumber,end:end.valueAsNumber,
   rotation:Number(el('rotation').value),crop:el('crop').value,mute:el('mute').checked,height:Number(el('resolution').value),crf:Number(el('compression').value)});
 };
})();
