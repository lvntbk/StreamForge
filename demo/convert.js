// Single-thread FFmpeg runs in an isolated worker. Only engine assets are fetched.
const root='https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.';
async function asset(ext,hash){
 const response=await fetch(root+ext,{integrity:'sha384-'+hash,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'});
 if(!response.ok)throw Error('download');
 return response.arrayBuffer();
}
function sendFile(ff,path){
 const data=ff.FS.readFile(path);
 if(!data.length)throw Error('empty');
 postMessage({data},[data.buffer]);
}
onmessage=async({data:{file,height,crf,targetMB=0,format,begin,end,rotation,crop,mute,montage=false}})=>{
 if(!(file instanceof File)||!file.size||file.size>100e6||
    (montage===true?file.type!=='video/webm':![360,720,1080].includes(height)||![24,28,33].includes(crf))){
  postMessage({error:'Geçersiz dosya veya dosya boyutu.'});
  return;
 }
 if(montage!==true&&(![0,10,25,50].includes(targetMB)||(targetMB!==0&&format!=='mp4')||
    !['mp4','mp3','gif'].includes(format)||![0,90,180,270].includes(rotation)||
    !['original','square','wide','portrait'].includes(crop)||!Number.isFinite(begin)||
    !Number.isFinite(end)||begin<0||end>120||end<=begin||(format==='gif'&&end-begin>10))){
  postMessage({error:'Geçersiz düzenleme ayarları.'});
  return;
 }
 let loaded=false;
 try{
  const [script,wasmBinary]=await Promise.all([
   asset('js','sKfkiFtvUk+vexk+0EUhEh366190/4WpgUAsUvaxEfyg7+E1Zt5Y5hrsU808g8Q9'),
   asset('wasm','U1VDhkPYrM3wTCT4/vjSpSsKqG/UjljYrYCI4hBSJ02svbCkxuCi6U6u/peg5vpW')
  ]);
  const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
  try{importScripts(url)}finally{URL.revokeObjectURL(url)}
  const ff=await createFFmpegCore({wasmBinary});
  loaded=true;
  postMessage({status:'Dönüştürülüyor…'});
  ff.FS.writeFile('input',new Uint8Array(await file.arrayBuffer()));
  if(montage===true){
   const target='montage.mp4';
   ff.exec('-protocol_whitelist','file','-format_whitelist','matroska,webm','-i','input',
    '-map','0:v:0','-map','0:a:0?','-map_metadata','-1','-map_chapters','-1',
    '-c:v','libx264','-pix_fmt','yuv420p','-preset','veryfast','-crf','24',
    '-threads','1','-c:a','aac','-b:a','128k','-movflags','+faststart',target);
   if(ff.ret!==0)throw Error('encoding');
   sendFile(ff,target);
   return;
  }
  const duration=end-begin;
  ff.setProgress(({time})=>{
   if(time>0)postMessage({progress:Math.min(99,Math.floor(time/10000/duration))});
  });
  const args=['-protocol_whitelist','file','-format_whitelist','mov,matroska,webm,avi',
   '-ss',String(begin),'-i','input','-t',String(duration),'-map_metadata','-1','-map_chapters','-1'];
  if(format==='mp3'){
   args.push('-map','0:a:0','-vn','-c:a','libmp3lame','-b:a','160k');
  }else{
   const filters=[];
   if(rotation===90)filters.push('transpose=clock');
   if(rotation===180)filters.push('hflip','vflip');
   if(rotation===270)filters.push('transpose=cclock');
   if(crop!=='original'){
    const ratio={square:1,wide:16/9,portrait:9/16}[crop];
    filters.push(`crop='trunc(min(iw,ih*${ratio})/2)*2':'trunc(min(ih,iw/${ratio})/2)*2'`);
   }
   const gif=format==='gif';
   if(gif)filters.push('fps=10');
   const width=gif?480:height*16/9;
   filters.push(`scale=w='min(${width},iw)':h='min(${gif?480:height},ih)':force_original_aspect_ratio=decrease:force_divisible_by=2`);
   args.push('-map','0:v:0','-vf',filters.join(','));
   if(gif)args.push('-an','-loop','0');
   else{
    args.push('-c:v','libx264','-pix_fmt','yuv420p','-preset','veryfast');
    if(targetMB){
     // Decimal MB. Reserve 6% for container overhead and a half-second VBV burst.
     const budget=targetMB*8000*0.94;
     const videoKbps=Math.floor((budget-(mute?0:128*duration))/(duration+0.5));
     const rate=Math.min(videoKbps,height===1080?12000:height===720?6000:3000);
     args.push('-crf','20','-maxrate',rate+'k','-bufsize',Math.floor(rate/2)+'k');
    }else{
     args.push('-crf',String(crf),'-maxrate',height===1080?'6M':'4M','-bufsize','8M');
    }
    args.push('-threads','1','-movflags','+faststart');
    if(mute)args.push('-an');
    else args.push('-map','0:a:0?','-c:a','aac','-b:a','128k');
   }
  }
  const target='output.'+format;
  ff.exec(...args,target);
  if(ff.ret!==0){
   if(format==='mp3'){postMessage({error:'Ses çıkarılamadı. Ses kanalı olan bir video seç.'});return}
   throw Error('encoding');
  }
  // Never truncate the clip or offer an oversized download.
  if(targetMB&&ff.FS.stat(target).size>targetMB*1e6){
   postMessage({error:'Boyut sınırı aşıldı. Klibi kısalt veya daha yüksek bir sınır seç.'});
   return;
  }
  sendFile(ff,target);
 }catch(e){
  console.error(e);
  postMessage({error:loaded?'Dönüştürme başarısız. Daha küçük bir video dene.':'Dönüştürücü yüklenemedi. Bağlantını kontrol et.'});
 }
};
