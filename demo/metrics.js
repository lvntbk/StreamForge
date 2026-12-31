const panels=[...document.querySelectorAll('.metrics article')].map(card=>({
 card, output:card.querySelector('output'),ctx:card.querySelector('canvas').getContext('2d'),values:[]
}));
function paint(panel,value){
 const {ctx,values,card,output}=panel;
 const color=getComputedStyle(card).getPropertyValue('--accent').trim();
 values.push(Number.isFinite(value)?value:null);
 if(values.length>30)values.shift();
 output.textContent=Number.isFinite(value)?value.toLocaleString('tr-TR',{maximumFractionDigits:2}):'—';
 const max=Math.max(1,...values);
 ctx.clearRect(0,0,480,92);
 ctx.strokeStyle=getComputedStyle(card).getPropertyValue('--line').trim();
 ctx.lineWidth=1;
 for(let y=12;y<92;y+=24){
  ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(480,y);ctx.stroke();
 }
 ctx.strokeStyle=ctx.fillStyle=color;
 ctx.lineWidth=3;
 ctx.beginPath();
 values.forEach((sample,i)=>{
  if(sample===null)return;
  const x=475-(values.length-i-1)*16;
  const y=86-sample/max*74;
  if(i && values[i-1]!==null)ctx.lineTo(x,y);
  else ctx.moveTo(x,y);
  if(i===values.length-1)ctx.fillRect(x-3,y-3,6,6);
 });
 ctx.stroke();
}
let previous;
function localMetrics(){
 document.querySelector(".metrics").classList.add("device");
 previous=null;
 lastSpeed=segmentRate=null;
 for(const panel of panels){
  panel.values=[];
  paint(panel,null);
 }
}
function sample(){
 const now=performance.now();
 const quality=v.getVideoPlaybackQuality?.();
 const frames=quality && quality.totalVideoFrames-quality.droppedVideoFrames;
 let fps=null;
 if(previous && frames>=previous.frames && !v.paused)
  fps=(frames-previous.frames)*1000/(now-previous.now);
 previous=quality?{frames,now}:null;
 let buffer=0;
 for(let i=0;i<v.buffered.length;i++){
  if(v.buffered.start(i)<=v.currentTime && v.buffered.end(i)>=v.currentTime)
   buffer=v.buffered.end(i)-v.currentTime;
 }
 const readings=[lastSpeed,segmentRate,buffer,fps];
 panels.forEach((panel,i)=>paint(panel,readings[i]));
}
sample();
setInterval(sample,1000);
