const $ = id => document.getElementById(id);
const labels = {queued:'Bekliyor',processing:'İşleniyor',ready:'Hazır',failed:'Başarısız'};
let hls, activeId, lastRows=[];
function msg(text){$('notice').textContent=text;}
async function request(url, options){
  const r=await fetch(url,options);
  if(!r.ok){let body;try{body=await r.json()}catch{};throw Error(body?.detail || ('HTTP '+r.status));}
  return r.json();
}
function textCell(row,text){const td=row.insertCell();td.textContent=text;return td;}
function render(jobs){
  lastRows=jobs;
  for(const state of Object.keys(labels)) $(state).textContent=jobs.filter(j=>j.status===state).length;
  const body=$('rows');body.replaceChildren();
  if(!jobs.length){const tr=body.insertRow();const td=tr.insertCell();td.colSpan=5;td.textContent='Henüz iş yok. Örnek video oluşturarak başlayabilirsin.';return;}
  for(const j of jobs){
    const tr=body.insertRow(), title=textCell(tr,j.title);
    if(j.error){const detail=document.createElement('small');detail.textContent=j.error;title.append(detail);}
    const td=tr.insertCell(), badge=document.createElement('span');badge.className='badge '+j.status;badge.textContent=labels[j.status];td.append(badge);
    textCell(tr,j.attempts);
    textCell(tr,j.encode_seconds == null ? "—" : j.encode_seconds.toFixed(1)+" sn");
    const action=tr.insertCell();
    if(j.status==='ready'||j.status==='failed'){
      const b=document.createElement('button');b.className='rowbtn';b.textContent=j.status==='ready'?'Oynat':'Tekrar dene';
      b.onclick=async()=>{if(j.status==='ready')play(j);else{try{await request('/api/jobs/'+j.id+'/retry',{method:'POST'});await refresh()}catch(e){msg(e.message)}}};action.append(b);
    }else action.textContent='—';
  }
}
async function refresh(){
  try{
    const [jobs, system]=await Promise.all([request('/api/jobs'),request('/api/system')]);
    render(jobs);
    $('database').textContent=system.database==='postgresql'?'PostgreSQL · bağlı':'SQLite · bağlı';
    $('worker').textContent=system.worker_online?'Worker çevrimiçi':'Worker çevrimdışı';
    $('worker').className=system.worker_online?'good':'warn';
    $('health').replaceChildren(Object.assign(document.createElement('i'),{className:system.worker_online?'':'warn'}), document.createTextNode(system.worker_online?'SİSTEM ÇALIŞIYOR':'WORKER BEKLENİYOR'));
    $('published').textContent=system.published_seconds.toFixed(1)+' sn';
    $('average').textContent=system.average_encode_seconds==null?'—':system.average_encode_seconds.toFixed(1)+' sn';
    $('updated').textContent='Son kontrol: '+new Date().toLocaleTimeString('tr-TR');
  }catch(e){$('health').textContent='API BAĞLANTISI YOK';$('database').textContent='Bağlantı yok';$('worker').textContent='Durum bilinmiyor';msg('API bağlantısı: '+e.message)}
}
function play(job){
  const video=$('video'), q=$('quality');activeId=job.id;
  if(hls)hls.destroy();hls=null;video.pause();video.removeAttribute('src');video.load();
  $('empty').hidden=true;$('nowplaying').textContent=job.title;
  $('media-info').hidden=true;
  request('/api/jobs/'+job.id+'/media-info').then(info=>{
    if(activeId!==job.id)return;
    const box=$('media-info');box.replaceChildren();
    for(const v of info.variants){
      const item=document.createElement('div'); const label=document.createElement('b');label.textContent=v.height+'p';
      const detail=document.createElement('small');detail.textContent=v.segments+' segment · '+(v.bytes/1024/1024).toFixed(2)+' MB';
      item.append(label,detail);box.append(item);
    }
    box.hidden=false;
  }).catch(()=>{});
  $('playstatus').textContent='Manifest yükleniyor…';q.replaceChildren(new Option('Otomatik','-1'));q.disabled=true;
  if(window.Hls && Hls.isSupported()){
    hls=new Hls();hls.loadSource(job.playback_url);hls.attachMedia(video);
    hls.on(Hls.Events.MANIFEST_PARSED,(_,data)=>{
      data.levels.forEach((level,i)=>q.add(new Option(level.height+'p',String(i))));
      q.disabled=false;$('playstatus').textContent='HLS hazır · Oynat tuşuna bas';
      video.play().catch(()=>{});
    });
    hls.on(Hls.Events.LEVEL_SWITCHED,(_,data)=>{$('playstatus').textContent='Aktif kalite: '+hls.levels[data.level].height+'p'});
    hls.on(Hls.Events.ERROR,(_,data)=>{if(data.fatal){$('playstatus').textContent='Oynatma hatası: '+data.details}});
    q.onchange=()=>{if(hls)hls.currentLevel=Number(q.value)};
  }else if(video.canPlayType('application/vnd.apple.mpegurl')){
    video.src=job.playback_url;$('playstatus').textContent='Yerleşik HLS oynatma';video.play().catch(()=>{});
  }else $('playstatus').textContent='Tarayıcı HLS desteklemiyor.';
}
$('upload').onsubmit=async e=>{
  e.preventDefault();const f=$('file').files[0];if(!f)return;if(f.size>100*1024*1024){msg('Dosya 100 MB sınırını aşıyor.');return;}
  const b=e.currentTarget.querySelector('button');b.disabled=true;msg('Yükleniyor…');
  try{const form=new FormData();form.append('file',f);await request('/api/jobs',{method:'POST',body:form});msg('Video kuyruğa eklendi.');$('file').value='';await refresh()}catch(e){msg(e.message)}finally{b.disabled=false}
};
$('demo').onclick=async()=>{const b=$('demo');b.disabled=true;msg('Örnek hazırlanıyor…');try{await request('/api/demo',{method:'POST'});msg('Örnek video kuyruğa eklendi.');await refresh()}catch(e){msg(e.message)}finally{b.disabled=false}};
let refreshing=false;
async function poll(){if(refreshing)return;refreshing=true;try{await refresh()}finally{refreshing=false}}
poll();setInterval(poll,1500);
