// Single-thread FFmpeg runs in an isolated worker. Only engine assets are fetched.
const root='https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.';
async function asset(ext,hash){
 const response=await fetch(root+ext,{integrity:'sha384-'+hash,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'});
 if(!response.ok)throw Error('download');
 return response.arrayBuffer();
}
onmessage=async({data:{file,height,crf}})=>{
 if(![360,720,1080].includes(height)||![24,28,33].includes(crf)||!(file instanceof File) || !file.size || file.size>100e6){
  postMessage({error:'Geçersiz dosya veya dosya boyutu.'});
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
  ff.setProgress(({progress})=>{
   if(progress>0 && progress<=1)postMessage({status:'Dönüştürülüyor · %'+Math.floor(progress*100)});
  });
  ff.exec('-protocol_whitelist','file','-format_whitelist','mov,matroska,webm,avi',
   '-i','input','-t','120','-map_metadata','-1','-map_chapters','-1','-map','0:v:0','-map','0:a:0?','-vf',
   `scale=w='min(${height*16/9},iw)':h='min(${height},ih)':force_original_aspect_ratio=decrease:force_divisible_by=2`,
   '-c:v','libx264','-pix_fmt','yuv420p','-preset','veryfast','-crf',String(crf),'-maxrate',height===1080?'6M':'4M','-bufsize','8M','-threads','1','-c:a','aac','-b:a','128k','-movflags','+faststart','output.mp4');
  if(ff.ret!==0)throw Error('encoding');
  const data=ff.FS.readFile('output.mp4');
  postMessage({data},[data.buffer]);
 }catch(e){
  console.error(e);
  postMessage({error:loaded?'Dönüştürme başarısız. Daha küçük bir video dene.':'Dönüştürücü yüklenemedi. Bağlantını kontrol et.'});
 }
};
