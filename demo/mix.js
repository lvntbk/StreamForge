function openMix(file,startAt,endAt,muted,draft){
 const $=id=>document.getElementById(id);
 const dialog=$('mix'),canvas=$('scene'),ctx=canvas.getContext('2d'),save=$('mixSave');
 const status=text=>$('mixStatus').textContent=text;
 const fields=['caption','face','ink','placement','corner'];
 const timedLayers=['caption','logo'];
 const duration=()=>state.clips.reduce((total,clip)=>total+clip.end-clip.start,0);
 const reaches=(layer,time)=>time>=state[layer+'Start']&&(state[layer+'End']==null||time<state[layer+'End']);
 const timeline=$('mixSeek');
 const urls=[],past=[],future=[];
 const audioNodes=new WeakMap();
 let state={clips:[],caption:'',face:'sans-serif',ink:'#ffffff',placement:'0.86',corner:'right',logo:null,captionStart:0,captionEnd:null,logoStart:0,logoEnd:null};
 let editingCaption=false;
 let trimIndex=null,previewTime=0;
 let playbackRevision=0,downloadRevision=0;
 let saving=!!draft,saveTimer,draftRevision=0;
 const draftStatus=text=>$('draftStatus').textContent=text;
 function storeDraft(){
  clearTimeout(saveTimer);
  saveTimer=null;
  if(!saving||!state.clips.length)return;
  const revision=++draftRevision;
  const {clips,logo,...settings}=state;
  const snapshot={
   clips:clips.map(({file,start,end})=>({file,start,end})),
   logo:logo?.file??null, settings, muted, width:canvas.width, height:canvas.height
  };
  mixDraft.write(snapshot).then(()=>{
   updateDraftButton();
   if(!closed&&revision===draftRevision){
    draftStatus('Taslak bu cihazda kaydedildi. Değişiklikler otomatik kaydedilir.');
    $('deleteMixDraft').hidden=false;
   }
  }).catch(()=>{
   if(!closed&&revision===draftRevision)draftStatus('Taslak kaydedilemedi. Tarayıcı depolamasını kontrol edip yeniden dene.');
  });
 }
 function scheduleSave(){
  if(!saving)return;
  clearTimeout(saveTimer);
  draftStatus('Taslak kaydediliyor…');
  saveTimer=setTimeout(storeDraft,300);
 }
 let active,audio,dest,recorder,frame,busy=false,loading=false,closed=false;
 const supported=window.MediaRecorder&&canvas.captureStream&&window.AudioContext;
 const mime=supported&&['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/webm;codecs=vp8,opus','video/mp4','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
 $('renderMix').textContent=mime?(mime.includes('mp4')?'MP4':'WebM')+' · Montajı kaydet':'Montajı kaydet';
 function url(blob){const u=URL.createObjectURL(blob);urls.push(u);return u}
 const shareButton=$('mixShare'),mp4Button=$('mixMp4');
 const outputStatus=text=>$('mixOutputStatus').textContent=text;
 let outputFile,conversion,conversionTimeout,sharing=false;
 function stopConversion(){
  clearTimeout(conversionTimeout);
  conversion?.terminate();
  conversion=null;
  mp4Button.textContent='MP4’e dönüştür';
 }
 function clear(){
  downloadRevision++;
  stopConversion();
  if(save.hasAttribute('href'))URL.revokeObjectURL(save.href);
  outputFile=null;
  sharing=false;
  save.removeAttribute('href');
  save.hidden=shareButton.hidden=mp4Button.hidden=$('mixOutput').hidden=true;
  outputStatus('');
  status('');
 }
 function setOutput(blob){
  if(save.hasAttribute('href'))URL.revokeObjectURL(save.href);
  const mp4=blob.type==='video/mp4';
  const extension=mp4?'mp4':'webm';
  outputFile=new File([blob],'StreamForge.'+extension,{type:blob.type});
  save.href=URL.createObjectURL(outputFile);
  save.download=outputFile.name;
  save.textContent=mp4?'MP4 indir':'WebM indir';
  save.hidden=$('mixOutput').hidden=false;
  shareButton.hidden=true;
  shareButton.disabled=sharing=false;
  try{
   shareButton.hidden=!(navigator.share&&navigator.canShare?.({files:[outputFile]}));
  }catch{}
  mp4Button.hidden=mp4;
  outputStatus(mp4?'':'MP4 dönüştürme motoru internet bağlantısı gerektirir.');
 }
 shareButton.onclick=async()=>{
  if(!outputFile||sharing)return;
  const file=outputFile;
  sharing=shareButton.disabled=true;
  try{
   await navigator.share({files:[file]});
  }catch(error){
   if(outputFile===file&&error.name!=='AbortError')outputStatus('Paylaşım açılamadı. Videoyu indirebilirsin.');
  }finally{
   if(outputFile===file)sharing=shareButton.disabled=false;
  }
 };
 mp4Button.onclick=()=>{
  if(conversion){
   stopConversion();
   outputStatus('MP4 dönüştürme iptal edildi.');
   return;
  }
  if(outputFile?.type!=='video/webm')return;
  const original=outputFile;
  function failed(message){
   stopConversion();
   outputStatus(message);
  }
  try{
   conversion=new Worker('convert.js');
   const worker=conversion;
   mp4Button.textContent='Dönüştürmeyi iptal et';
   outputStatus('MP4 hazırlanıyor…');
   worker.onerror=()=>{
    if(conversion===worker)failed('MP4 hazırlanamadı. WebM dosyasını indirebilirsin.');
   };
   worker.onmessage=({data})=>{
    if(conversion!==worker||outputFile!==original)return;
    if(data.error){
     failed(data.error);
    }else if(data.data){
     stopConversion();
     setOutput(new Blob([data.data],{type:'video/mp4'}));
     outputStatus('MP4 hazır.');
    }
   };
   conversionTimeout=setTimeout(()=>{
    if(conversion===worker)failed('MP4 dönüştürme zaman aşımına uğradı. WebM dosyasını indirebilirsin.');
   },300000);
   worker.postMessage({file:original,montage:true});
  }catch{
   failed('MP4 hazırlanamadı. WebM dosyasını indirebilirsin.');
  }
 };
 function controls(){
  $('tools').disabled=busy||loading;
  $('undo').disabled=busy||loading||!past.length;
  $('redo').disabled=busy||loading||!future.length;
  $('watch').disabled=loading||!state.clips.length;
  $('watch').textContent=busy?'Durdur':'Önizle';
  $('renderMix').disabled=!mime||busy||loading||!state.clips.length;
  $('clearCaption').disabled=!state.caption;
  $('unbrand').disabled=!state.logo;
  $('brand').textContent=state.logo?'Logoyu değiştir':'+ Logo';
  $('logoName').hidden=!state.logo;
  $('logoName').textContent=state.logo?.name??'';
  $('corner').disabled=!state.logo;
  $('appendClip').disabled=state.clips.length>=5;
  timeline.disabled=busy||loading||!state.clips.length;
  $('saveMixDraft').disabled=busy||loading||!state.clips.length;
  $('deleteMixDraft').disabled=busy||loading;
 }
 function draw(time=previewTime){
  const w=canvas.width,h=canvas.height;
  ctx.fillStyle='black';ctx.fillRect(0,0,w,h);
  if(active?.readyState>=2){
   const s=Math.min(w/active.videoWidth,h/active.videoHeight);
   const a=active.videoWidth*s,b=active.videoHeight*s;
   ctx.drawImage(active,(w-a)/2,(h-b)/2,a,b);
  }
  const unit=Math.min(w,h);
  if(state.logo&&reaches('logo',time)){
   const img=state.logo.image,k=unit*.2/Math.max(img.width,img.height);
   const x=state.corner==='left'?w*.04:w*.96-img.width*k;
   ctx.globalAlpha=.85;
   ctx.drawImage(img,x,state.corner==='bottom'?h*.96-img.height*k:h*.04,img.width*k,img.height*k);
   ctx.globalAlpha=1;
  }
  if(!state.caption||!reaches('caption',time))return;
  ctx.font='bold '+unit*.078+'px '+state.face;
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.strokeStyle='#000b';ctx.lineWidth=unit*.009;ctx.fillStyle=state.ink;
  ctx.strokeText(state.caption,w/2,h*state.placement,w*.9);
  ctx.fillText(state.caption,w/2,h*state.placement,w*.9);
 }
 function seek(time){
  previewTime=Math.min(Math.max(time,0),duration());
  timeline.value=previewTime;
  let offset=0;
  for(const [index,clip] of state.clips.entries()){
   const length=clip.end-clip.start;
   if(previewTime<offset+length||index===state.clips.length-1){
    active=clip.video;
    const targetTime=Math.min(clip.end,clip.start+previewTime-offset);
    if(Math.abs(active.currentTime-targetTime)>0.001)active.currentTime=targetTime;
    break;
   }
   offset+=length;
  }
  draw();
 }
 function showTrim(){
  const clip=state.clips[trimIndex];
  $('clipTrim').hidden=!clip;
  if(!clip)return;
  $('trimClipName').textContent=clip.file.name;
  $('clipIn').value=clip.start;
  $('clipOut').value=clip.end;
  $('clipIn').max=$('clipOut').max=clip.video.duration;
  $('clipTrimStatus').textContent='';
 }
 function applyTrim(){
  const clip=state.clips[trimIndex];
  const start=$('clipIn').valueAsNumber,end=$('clipOut').valueAsNumber;
  if(!(start>=0&&end>start&&end<=clip.video.duration&&duration()-(clip.end-clip.start)+end-start<=120)){
   $('clipTrimStatus').textContent='Klip aralığını kontrol et. Montaj en fazla 2 dakika olabilir.';
   return;
  }
  const clips=state.clips.slice();
  clips[trimIndex]={...clip,start,end};
  previewTime=clips.slice(0,trimIndex).reduce((total,item)=>total+item.end-item.start,0);
  change({clips});
 }
 timeline.oninput=()=>seek(timeline.valueAsNumber);
 $('applyClipTrim').onclick=applyTrim;
 function refresh(){
  clear();
  for(const key of fields)$(key).value=state[key];
  for(const layer of timedLayers){
   $(layer+'Start').value=state[layer+'Start'];
   $(layer+'End').value=state[layer+'End']??'';
  }
  $('timingStatus').textContent='';
  $('parts').replaceChildren();
  state.clips.forEach((clip,i)=>{
   const li=document.createElement('li'),name=document.createElement('span');
   name.textContent=(i+1)+'. '+clip.file.name+' · '+(clip.end-clip.start).toFixed(1)+' s';
   const trim=document.createElement('button');
   trim.textContent='Kes';
   trim.onclick=()=>{
    trimIndex=i;
    showTrim();
    $('clipIn').focus();
    seek(state.clips.slice(0,i).reduce((total,item)=>total+item.end-item.start,0));
   };
   li.append(name,trim);
   for(const [label,delta] of [['↑',-1],['↓',1],['×',0]]){
    const b=document.createElement('button');
    b.textContent=label;b.disabled=delta?!state.clips[i+delta]:state.clips.length===1;
    b.setAttribute('aria-label',({1:'Aşağı',0:'Sil','-1':'Yukarı'})[delta]);
    b.onclick=()=>{
     const clips=state.clips.slice();clips.splice(i,1);
     if(delta)clips.splice(i+delta,0,clip);
     trimIndex=null;
     change({clips});
    };
    li.append(b);
   }
   $('parts').append(li);
  });
  showTrim();
  timeline.max=duration();
  seek(previewTime);
  controls();
  if(!mime)status('Bu tarayıcı kayıt desteklemiyor.');
 }
 function change(patch){
  editingCaption=false;
  if(state.clips.length)past.push(state);
  if(past.length>24)past.shift();
  future.length=0;state={...state,...patch};refresh();scheduleSave();
 }
 for(const key of fields.filter(key=>key!=='caption')){
  $(key).onchange=()=>change({[key]:$(key).value});
 }
 for(const layer of timedLayers){
  for(const suffix of ['Start','End']){
   const input=$(layer+suffix);
   input.onchange=()=>{
    const start=$(layer+'Start').valueAsNumber;
    const endInput=$(layer+'End');
    const end=endInput.value===''&&!endInput.validity.badInput?null:endInput.valueAsNumber;
    if(!(start>=0&&start<=120&&(end==null||(end>start&&end<=120)))){
     $('timingStatus').textContent='Başlangıç ve bitişi kontrol et. En fazla 120 saniye girebilirsin.';
     return;
    }
    change({[layer+'Start']:start,[layer+'End']:end});
   };
  }
 }
 $('caption').oninput=()=>{
  const caption=$('caption').value;
  if(caption===state.caption)return;
  if(!editingCaption){
   change({caption});
   editingCaption=true;
   return;
  }
  state={...state,caption};
  controls();
  draw();
  scheduleSave();
 };
 $('caption').onblur=()=>{editingCaption=false};
 $('clearCaption').onclick=()=>change({caption:''});
 $('undo').onclick=()=>{future.push(state);state=past.pop();trimIndex=null;refresh();scheduleSave()};
 $('redo').onclick=()=>{past.push(state);state=future.pop();trimIndex=null;refresh();scheduleSave()};
 function loadClip(file,start=0,end){
  return new Promise((resolve,reject)=>{
   const video=document.createElement('video');
   video.playsInline=true;
   video.preload='auto';
   video.muted=muted;
   video.onerror=()=>reject(Error('Video açılamadı.'));
   video.onloadedmetadata=()=>{
    video.onloadedmetadata=null;
    end=end??video.duration;
    if(!(start>=0&&end>start&&end<=video.duration&&video.videoWidth&&video.videoHeight&&
      video.videoWidth*video.videoHeight<=3840*2160)){
     reject(Error('Video veya klip aralığı desteklenmiyor.'));
     return;
    }
    video.onseeked=video.onloadeddata=()=>{
     if(!closed&&!busy&&active===video)draw();
    };
    resolve({video,file,start,end});
   };
   video.src=url(file);
  });
 }
 async function add(file,start,end){
  if(!file||closed||loading)return;
  if(state.clips.length>=5||state.clips.reduce((total,clip)=>total+clip.file.size,file.size)>1e8){
   status('En fazla 5 klip ve 100 MB.');return;
  }
  loading=true;controls();
  try{
   const clip=await loadClip(file,start,end);
   if(closed)return;
   if(duration()+clip.end-clip.start>120)throw Error('Montaj en fazla 2 dakika olabilir.');
   if(!state.clips.length){
    const {videoWidth,videoHeight}=clip.video;
    const scale=Math.min(1,1280/Math.max(videoWidth,videoHeight));
    canvas.width=2*Math.max(1,Math.floor(videoWidth*scale/2));
    canvas.height=2*Math.max(1,Math.floor(videoHeight*scale/2));
   }
   change({clips:[...state.clips,clip]});
  }catch(error){
   if(!closed)status(error.message);
  }finally{
   if(!closed){loading=false;controls()}
  }
 }
 $('appendClip').onclick=()=>$('extra').click();
 $('extra').onchange=e=>{add(e.target.files[0]);e.target.value=''};
 $('brand').onclick=()=>$('imageFile').click();
 const logoStatus=text=>$('logoStatus').textContent=text;
 async function loadLogo(file){
  let source;
  try{
   const validTypes=['image/png','image/jpeg','image/webp'];
   if(file.size>3e6||!(validTypes.includes(file.type)||(!file.type&&/\.(png|jpe?g|webp)$/i.test(file.name))))throw Error();
   source=URL.createObjectURL(file);
   const image=new Image();
   image.src=source;
   await image.decode();
   if(!image.naturalWidth||image.naturalWidth*image.naturalHeight>8e6)throw Error();
   const scale=Math.min(1,256/Math.max(image.naturalWidth,image.naturalHeight));
   const thumbnail=document.createElement('canvas');
   thumbnail.width=Math.max(1,Math.round(image.naturalWidth*scale));
   thumbnail.height=Math.max(1,Math.round(image.naturalHeight*scale));
   thumbnail.getContext('2d').drawImage(image,0,0,thumbnail.width,thumbnail.height);
   return {image:thumbnail,name:file.name,file};
  }finally{
   if(source)URL.revokeObjectURL(source);
  }
 }
 $('imageFile').onchange=async event=>{
  const file=event.target.files[0];
  event.target.value='';
  if(!file)return;
  logoStatus('');
  loading=true;controls();
  try{
   const logo=await loadLogo(file);
   if(!closed)change({logo});
  }catch{
   if(!closed)logoStatus('PNG, JPG veya WebP seç. En fazla 3 MB ve 8 megapiksel.');
  }finally{
   if(!closed){loading=false;controls()}
  }
 };
 $('unbrand').onclick=()=>{logoStatus('');change({logo:null})};
 function stop(done=false){
  playbackRevision++;
  busy=false;cancelAnimationFrame(frame);active?.pause();
  if(recorder){
   if(!done)recorder.onstop=null;
   if(recorder.state!=='inactive')recorder.stop();
   recorder.stream.getVideoTracks().forEach(t=>t.stop());recorder=null;
  }
  if(!closed&&state.clips.length)seek(previewTime);
  controls();
 }
 async function play(record){
  const revision=++playbackRevision;
  const playing=()=>busy&&revision===playbackRevision;
  function fail(){
   if(!playing())return;
   stop();
   status('Oynatma veya kayıt başarısız.');
  }
  v.pause();busy=true;controls();status('');
  try{
   if(record){
    clear();
    const outputRevision=downloadRevision;
    if(!audio){audio=new AudioContext();dest=audio.createMediaStreamDestination()}
    await audio.resume();
    if(!playing())return;
    const stream=canvas.captureStream(30);
    if(!muted)stream.addTrack(dest.stream.getAudioTracks()[0]);
    recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:4000000});
    const chunks=[];
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
    recorder.onerror=fail;
    recorder.onstop=()=>{
     if(closed||outputRevision!==downloadRevision||!chunks.length)return;
     setOutput(new Blob(chunks,{type:mime.includes('mp4')?'video/mp4':'video/webm'}));
    };
   }
   let index=0;
   let playhead=0;
   async function next(){
    const clip=state.clips[index++];
    if(!clip){stop(true);return}
    active=clip.video;
    if(audio&&!muted){
     let node=audioNodes.get(active);
     if(!node){
      node=audio.createMediaElementSource(active);
      audioNodes.set(active,node);
     }
     node.disconnect();
     node.connect(record?dest:audio.destination);
    }
    active.currentTime=clip.start;
    await active.play();
    if(!playing())return;
    draw(playhead);
    if(record&&recorder.state==='inactive')recorder.start();
    function tick(){
     if(!playing())return;
     const time=playhead+Math.max(0,Math.min(clip.end,active.currentTime)-clip.start);
     timeline.value=time;
     draw(time);
     if(active.ended||active.currentTime>=clip.end){
      playhead+=clip.end-clip.start;
      active.pause();next().catch(fail);
     }else frame=requestAnimationFrame(tick);
    }
    tick();
   }
   await next();
  }catch{fail()}
 }
 $('watch').onclick=()=>busy?stop():play(false);
 $('renderMix').onclick=()=>play(true);
 $('exitMix').onclick=()=>dialog.close();
 $('saveMixDraft').onclick=async()=>{
  $('saveMixDraft').disabled=true;
  try{
   const existing=!saving&&await mixDraft.exists();
   if(closed)return;
   if(existing&&!window.confirm('Bu cihazdaki önceki taslak değiştirilsin mi?'))return;
   saving=true;
   storeDraft();
  }catch{
   if(!closed)draftStatus('Bu tarayıcıda taslak depolaması kullanılamıyor.');
  }finally{
   if(!closed)controls();
  }
 };
 $('deleteMixDraft').onclick=async()=>{
  if(!window.confirm('Bu cihazdaki taslak silinsin mi?'))return;
  saving=false;
  clearTimeout(saveTimer);
  saveTimer=null;
  const revision=++draftRevision;
  try{
   await mixDraft.remove();
   updateDraftButton();
   if(!closed&&revision===draftRevision){
    $('deleteMixDraft').hidden=true;
    draftStatus('Taslak silindi.');
   }
  }catch{
   if(!closed)draftStatus('Taslak silinemedi.');
  }
 };
 function flushDraft(){if(saveTimer!=null)storeDraft()}
 window.addEventListener('pagehide',flushDraft);
 function visibility(){if(document.hidden&&busy){stop();status('Sekme gizlendiği için işlem durdu.')}}
 document.addEventListener('visibilitychange',visibility);
 dialog.onclose=()=>{
  flushDraft();
  window.removeEventListener('pagehide',flushDraft);
  closed=true;stop();clear();audio?.close();
  document.removeEventListener('visibilitychange',visibility);
  for(const node of dialog.querySelectorAll('button,input,select')){
   node.onclick=node.onchange=node.oninput=null;
  }
  $('parts').replaceChildren();dialog.onclose=null;
  $('caption').onblur=null;
  $('caption').value='';
  logoStatus('');
  canvas.width=canvas.height=1;
  state.clips=[];past.length=future.length=0;active=null;state.logo=null;
  urls.forEach(u=>URL.revokeObjectURL(u));
 };
 async function restore(){
  loading=true;controls();
  try{
   const clips=[];
   for(const clip of draft.clips){
    if(closed)return;
    clips.push(await loadClip(clip.file,clip.start,clip.end));
   }
   const logo=draft.logo?await loadLogo(draft.logo):null;
   if(closed)return;
   if(!clips.length)throw Error('Empty draft');
   canvas.width=draft.width;
   canvas.height=draft.height;
   state={...state,...draft.settings,clips,logo};
   draftStatus('Taslak açıldı. Değişiklikler bu cihazda otomatik kaydedilir.');
   refresh();
  }catch{
   if(!closed)draftStatus('Taslak açılamadı. Yeni bir montaj başlatabilirsin.');
  }finally{
   if(!closed){loading=false;controls()}
  }
 }
 trimIndex=null;
 showTrim();
 $('captionTiming').open=$('logoTiming').open=false;
 timeline.value=timeline.max=0;
 $('deleteMixDraft').hidden=!draft;
 draftStatus('');
 v.pause();clear();controls();dialog.showModal();
 if(draft)restore();
 else add(file,startAt,endAt);
}


const resumeMix=document.getElementById('resumeMix');
async function updateDraftButton(){
 try{
  resumeMix.hidden=!(await mixDraft.exists());
 }catch{
  resumeMix.hidden=true;
 }
}
resumeMix.onclick=async()=>{
 resumeMix.disabled=true;
 try{
  const draft=await mixDraft.read();
  if(draft)openMix(null,0,0,draft.muted,draft);
  else resumeMix.hidden=true;
 }catch{
  resumeMix.hidden=true;
 }finally{
  resumeMix.disabled=false;
 }
};
updateDraftButton();
