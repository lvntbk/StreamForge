function openMix(file,startAt,endAt,muted){
 const $=id=>document.getElementById(id);
 const dialog=$('mix'),canvas=$('scene'),ctx=canvas.getContext('2d'),save=$('mixSave');
 const status=text=>$('mixStatus').textContent=text;
 const fields=['caption','face','ink','placement','corner'];
 const urls=[],past=[],future=[];
 let state={clips:[],caption:'',face:'sans-serif',ink:'#ffffff',placement:'0.86',corner:'right',logo:null};
 let editingCaption=false;
 let active,audio,dest,recorder,frame,busy=false,loading=false,closed=false;
 const supported=window.MediaRecorder&&canvas.captureStream&&window.AudioContext;
 const mime=supported&&['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/webm;codecs=vp8,opus','video/mp4','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
 $('renderMix').textContent=mime?(mime.includes('mp4')?'MP4':'WebM')+' · Montajı kaydet':'Montajı kaydet';
 function url(blob){const u=URL.createObjectURL(blob);urls.push(u);return u}
 function clear(){
  if(save.href)URL.revokeObjectURL(save.href);
  save.removeAttribute('href');save.hidden=true;status('');
 }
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
 }
 function draw(){
  const w=canvas.width,h=canvas.height;
  ctx.fillStyle='black';ctx.fillRect(0,0,w,h);
  if(active?.readyState>=2){
   const s=Math.min(w/active.videoWidth,h/active.videoHeight);
   const a=active.videoWidth*s,b=active.videoHeight*s;
   ctx.drawImage(active,(w-a)/2,(h-b)/2,a,b);
  }
  const unit=Math.min(w,h);
  if(state.logo){
   const img=state.logo.image,k=unit*.2/Math.max(img.width,img.height);
   const x=state.corner==='left'?w*.04:w*.96-img.width*k;
   ctx.globalAlpha=.85;
   ctx.drawImage(img,x,state.corner==='bottom'?h*.96-img.height*k:h*.04,img.width*k,img.height*k);
   ctx.globalAlpha=1;
  }
  ctx.font='bold '+unit*.078+'px '+state.face;
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.strokeStyle='#000b';ctx.lineWidth=unit*.009;ctx.fillStyle=state.ink;
  ctx.strokeText(state.caption,w/2,h*state.placement,w*.9);
  ctx.fillText(state.caption,w/2,h*state.placement,w*.9);
 }
 function refresh(){
  clear();
  for(const key of fields)$(key).value=state[key];
  $('parts').replaceChildren();
  state.clips.forEach((clip,i)=>{
   const li=document.createElement('li'),name=document.createElement('span');
   name.textContent=(i+1)+'. '+clip.file.name+' · '+(clip.end-clip.start).toFixed(1)+' s';
   li.append(name);
   for(const [label,delta] of [['↑',-1],['↓',1],['×',0]]){
    const b=document.createElement('button');
    b.textContent=label;b.disabled=delta?!state.clips[i+delta]:state.clips.length===1;
    b.setAttribute('aria-label',({1:'Aşağı',0:'Sil','-1':'Yukarı'})[delta]);
    b.onclick=()=>{
     const clips=state.clips.slice();clips.splice(i,1);
     if(delta)clips.splice(i+delta,0,clip);
     change({clips});
    };
    li.append(b);
   }
   $('parts').append(li);
  });
  active=state.clips[0].video;controls();draw();
  if(!mime)status('Bu tarayıcı kayıt desteklemiyor.');
 }
 function change(patch){
  editingCaption=false;
  if(state.clips.length)past.push(state);
  if(past.length>24)past.shift();
  future.length=0;state={...state,...patch};refresh();
 }
 for(const key of fields.filter(key=>key!=='caption')){
  $(key).onchange=()=>change({[key]:$(key).value});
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
 };
 $('caption').onblur=()=>{editingCaption=false};
 $('clearCaption').onclick=()=>change({caption:''});
 $('undo').onclick=()=>{future.push(state);state=past.pop();refresh()};
 $('redo').onclick=()=>{past.push(state);state=future.pop();refresh()};
 function add(f,start=0,end){
  if(!f||closed)return;
  if(state.clips.length>=5||state.clips.reduce((n,c)=>n+c.file.size,f.size)>1e8){
   status('En fazla 5 klip ve 100 MB.');return;
  }
  loading=true;controls();
  const video=document.createElement('video');
  video.playsInline=true;video.preload='auto';video.muted=muted;
  video.onerror=()=>{if(!closed){loading=false;controls();status('Video açılamadı.')}};
  video.onloadedmetadata=()=>{
   if(closed)return;
   end=end??video.duration;
   if(!Number.isFinite(end)||video.videoWidth*video.videoHeight>3840*2160||!video.videoHeight||
    state.clips.reduce((n,c)=>n+c.end-c.start,end-start)>120){
    loading=false;controls();status('En fazla 2 dakika ve 8,3 megapiksel.');return;
   }
   if(!state.clips.length){
    const scale=Math.min(1,1280/Math.max(video.videoWidth,video.videoHeight));
    canvas.width=2*Math.max(1,Math.floor(video.videoWidth*scale/2));
    canvas.height=2*Math.max(1,Math.floor(video.videoHeight*scale/2));
   }
   video.onloadedmetadata=null;
   video.onseeked=video.onloadeddata=()=>{if(!closed&&active===video)draw()};
   video.currentTime=start;
   loading=false;change({clips:[...state.clips,{video,file:f,start,end}]});
  };
  video.src=url(f);
 }
 $('appendClip').onclick=()=>$('extra').click();
 $('extra').onchange=e=>{add(e.target.files[0]);e.target.value=''};
 $('brand').onclick=()=>$('imageFile').click();
 const logoStatus=text=>$('logoStatus').textContent=text;
 $('imageFile').onchange=async event=>{
  const file=event.target.files[0];
  event.target.value='';
  if(!file)return;
  logoStatus('');
  loading=true;controls();
  let source;
  try{
   const validTypes=['image/png','image/jpeg','image/webp'];
   if(file.size>3e6||!(validTypes.includes(file.type)||(!file.type&&/\.(png|jpe?g|webp)$/i.test(file.name))))throw Error();
   source=URL.createObjectURL(file);
   const image=new Image();
   image.src=source;
   await image.decode();
   if(closed)return;
   if(!image.naturalWidth||image.naturalWidth*image.naturalHeight>8e6)throw Error();
   const scale=Math.min(1,256/Math.max(image.naturalWidth,image.naturalHeight));
   const thumbnail=document.createElement('canvas');
   thumbnail.width=Math.max(1,Math.round(image.naturalWidth*scale));
   thumbnail.height=Math.max(1,Math.round(image.naturalHeight*scale));
   thumbnail.getContext('2d').drawImage(image,0,0,thumbnail.width,thumbnail.height);
   change({logo:{image:thumbnail,name:file.name}});
  }catch{
   if(!closed)logoStatus('PNG, JPG veya WebP seç. En fazla 3 MB ve 8 megapiksel.');
  }finally{
   if(source)URL.revokeObjectURL(source);
   if(!closed){loading=false;controls()}
  }
 };
 $('unbrand').onclick=()=>{logoStatus('');change({logo:null})};
 function stop(done=false){
  busy=false;cancelAnimationFrame(frame);active?.pause();
  if(recorder){
   if(!done)recorder.onstop=null;
   if(recorder.state!=='inactive')recorder.stop();
   recorder.stream.getVideoTracks().forEach(t=>t.stop());recorder=null;
  }
  for(const clip of state.clips)clip.video.currentTime=clip.start;
  active=state.clips[0]?.video;controls();draw();
 }
 async function play(record){
  v.pause();busy=true;controls();status('');
  try{
   if(record){
    clear();
    if(!audio){audio=new AudioContext();dest=audio.createMediaStreamDestination()}
    await audio.resume();
    if(!busy)return;
    const stream=canvas.captureStream(30);
    if(!muted)stream.addTrack(dest.stream.getAudioTracks()[0]);
    recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:4000000});
    const chunks=[];
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
    recorder.onerror=()=>{stop();status('Kayıt başarısız.')};
    recorder.onstop=()=>{
     if(closed||!chunks.length)return;
     const ext=mime.includes('mp4')?'mp4':'webm';
     save.href=URL.createObjectURL(new Blob(chunks,{type:mime.split(';')[0]}));
     save.download='StreamForge.'+ext;save.textContent=ext.toUpperCase()+' indir';save.hidden=false;
    };
   }
   let index=0;
   async function next(){
    const clip=state.clips[index++];
    if(!clip){stop(true);return}
    active=clip.video;
    if(audio&&!muted){
     clip.node??=audio.createMediaElementSource(active);
     clip.node.disconnect();clip.node.connect(record?dest:audio.destination);
    }
    active.currentTime=clip.start;
    await active.play();
    if(!busy)return;
    if(record&&recorder.state==='inactive')recorder.start();
    function tick(){
     if(!busy)return;
     draw();
     if(active.ended||active.currentTime>=clip.end){
      active.pause();next().catch(fail);
     }else frame=requestAnimationFrame(tick);
    }
    tick();
   }
   await next();
  }catch{fail()}
 }
 function fail(){if(busy){stop();status('Oynatma veya kayıt başarısız.')}}
 $('watch').onclick=()=>busy?stop():play(false);
 $('renderMix').onclick=()=>play(true);
 $('exitMix').onclick=()=>dialog.close();
 function visibility(){if(document.hidden&&busy){stop();status('Sekme gizlendiği için işlem durdu.')}}
 document.addEventListener('visibilitychange',visibility);
 dialog.onclose=()=>{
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
 v.pause();clear();controls();dialog.showModal();add(file,startAt,endAt);
}
