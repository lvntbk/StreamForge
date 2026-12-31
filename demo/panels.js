(()=>{
 const get=id=>document.getElementById(id);
 const tabs=document.querySelectorAll('[data-tab]');
 function select(view){
  const local=!get('local').hidden;
  const editing=view==='edit'||view==='export';
  document.body.dataset.view=view;
  tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(tab.dataset.tab===view)));
  get('playback').hidden=local||view!=='player';
  get('sourceInfo').hidden=!local||view!=='player';
  get('info').hidden=local||view!=='player';
  get('media').hidden=view!=='library'&&view!=='player';
  get('analytics').hidden=view!=='stats';
  get('localGroup').hidden=!local||!editing;
  get('prompt').hidden=local||!editing;
  get('promptHeading').textContent=view==='edit'?'Video stüdyosu':'Dönüştür';
  get('exportRange').hidden=view!=='export'||get('trim').hidden;
  if(view==='export')showRange();
  get('studioTitle').hidden=view!=='edit';
  get('exportTitle').hidden=view!=='export';
 }
 tabs.forEach(tab=>tab.onclick=()=>{
  select(tab.dataset.tab);
  if(matchMedia('(max-width:900px)').matches)window.scrollTo({top:0});
 });
 get('browse').onclick=()=>get('file').click();
 document.addEventListener('sourcechange',()=>{
  select(document.body.dataset.view==='export'?'export':'edit');
 });
 function showRange(){
  get('exportRange').hidden=document.body.dataset.view!=='export'||get('trim').hidden;
  get('rangeValue').textContent=get('begin').value+' – '+get('end').value+' s';
 }
 get('rangeEdit').onclick=()=>select('edit');
 v.addEventListener('loadedmetadata',()=>queueMicrotask(showRange));
 select('player');
 for(const [id,delta] of [['back',-5],['forward',5]]){
  get(id).onclick=()=>{
   if(Number.isFinite(v.duration))v.currentTime=Math.max(0,Math.min(v.duration,v.currentTime+delta));
  };
 }
 const ruler=document.querySelector('.ruler');
 function drawRuler(){
  ruler.replaceChildren();
  if(!Number.isFinite(v.duration))return;
  const narrow=ruler.clientWidth<540;
  const steps=narrow?4:(v.duration%8===0?8:6);
  for(let i=0;i<=steps;i++){
   const time=Math.round(v.duration*i/steps*10)/10;
   const tick=document.createElement('span');
   tick.textContent=[Math.floor(time/60),time%60].map(n=>(n<10?"0":"")+Number(n.toFixed(1))).join(':');
   ruler.append(tick);
  }
 }
 v.addEventListener('durationchange',drawRuler);
 new ResizeObserver(drawRuler).observe(ruler);
})();
