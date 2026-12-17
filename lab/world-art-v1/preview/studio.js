'use strict';
const $=q=>document.querySelector(q),view=$('canvas'),c=view.getContext('2d',{alpha:false});
const names=['ORIGINAL','CITY','SPACE','VOLCANO','SKY','ICE'];
const colors=['#f1beed','#ffc993','#baaaff','#ff9474','#a6e5ff','#80f4e3'];
const art=window.ExoWorldArt;
const s={biome:'ORIGINAL',nextBiome:null,transition:0,width:0,height:0,dpr:1,time:0,dt:0,paused:false,
 cameraX:0,cameraY:0,zoom:1,speedKmh:300,round:1,progress:0,altitude:0,gravityMode:'NORMAL',
 gravityScale:1,seed:12345,quality:matchMedia('(pointer:coarse)').matches?'MEDIUM':'HIGH'};
let racing=false,auto=false,dirty=true,prev=0,start=0,frames=0;
art.init();
function resize(){
 s.width=view.clientWidth;s.height=view.clientHeight;
 s.dpr=Math.min(devicePixelRatio,2,Math.sqrt(3000000/(s.width*s.height)));
 view.width=Math.round(s.width*s.dpr);view.height=Math.round(s.height*s.dpr);
 c.setTransform(s.dpr,0,0,s.dpr,0,0);art.resize(s.width,s.height,s.dpr);dirty=true;
}
new ResizeObserver(resize).observe(view);resize();
function update(){
 dirty=true;
 $('nav').childNodes.forEach(b=>b.classList.toggle('on',b.textContent===s.biome));
 $('#gravity').hidden=s.biome!=='SPACE';
 $('#sky').hidden=s.biome!=='SKY';
 document.querySelectorAll('#gravity button').forEach(b=>b.classList.toggle('on',b.textContent===s.gravityMode));
 $('#symbol').setAttribute('d',s.paused?'M4 2L18 10L4 18Z':'M4 3H8V17H4ZM12 3H16V17H12Z');
 $('#track').classList.toggle('on',racing);$('#track').textContent=racing?'배경만 보기':'주행 보기';
 $('#quality').value=s.quality;
 $('#flight').classList.toggle('on',auto);$('#flight').textContent=auto?'수동 전환':'상승 · 하강';
 if(s.paused)$('#fps').textContent='PAUSED';
 altitudeLabel();
}
function altitudeLabel(){
 $('#height').value=Math.round(s.altitude*1000);
 $('#alt').value=Math.round(s.altitude*100)+'%';
}
function select(i){
 s.biome=names[i];s.round=i+1;auto=false;s.progress=0;
 if(s.biome==='SKY')s.altitude=0;
 update();
}
names.forEach((n,i)=>{
 const b=document.createElement('button');b.textContent=n;b.title=String(i+1);
 b.style.setProperty('--accent',colors[i]);b.onclick=()=>select(i);$('nav').append(b);
});
document.querySelectorAll('#gravity button').forEach((b,i)=>b.onclick=()=>{
 s.gravityMode=b.textContent;s.gravityScale=[.4,1,2][i];update();
});
$('#flight').onclick=()=>{
 auto=!auto;if(auto){s.progress=s.altitude=0;s.paused=false}update();
};
$('#height').oninput=e=>{auto=false;s.altitude=+e.target.value/1000;update()};
$('#rate').oninput=e=>{s.speedKmh=300*e.target.value;$('#value').value=(+e.target.value).toFixed(1)+'×';dirty=true};
$('#track').onclick=()=>{racing=!racing;update()};
$('#quality').onchange=e=>{s.quality=e.target.value;update()};
$('#play').onclick=()=>{s.paused=!s.paused;frames=0;start=0;update()};
$('#full').hidden=!document.fullscreenEnabled;
$('#full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
view.onclick=$('#hide').onclick=()=>$('main').classList.toggle('hidden');
onkeydown=e=>{
 if(e.repeat)return;
 const target={Space:'#play',KeyR:'#track',KeyH:'#hide',KeyF:'#full'}[e.code];
 if(target){e.preventDefault();$(target).click()}
 if(/^[1-6]$/.test(e.key))select(+e.key-1);
};
function paint(){
 art.drawBackground(c,s);
 if(racing){
  let slope=0;
  if(auto){
   const p=s.progress;
   if(p<.26)slope=-Math.cos(p/.26*Math.PI/2);
   else if(p>.35)slope=.72*Math.sin((p-.35)/.65*Math.PI/2)*Math.min(1,(1-p)/.08);
  }
  racePreview(c,s.width,s.height,s.cameraX,s.biome,slope);
  art.drawForeground(c,s);
 }
}
function tick(now){
 s.dt=prev&&!s.paused?Math.min(.08,(now-prev)/1000):0;prev=now;
 if(!s.paused||dirty){
  s.time+=s.dt;s.cameraX+=s.dt*780*(s.speedKmh/300);
  if(auto){
   s.progress=Math.min(1,s.progress+s.dt*s.speedKmh/6600);
   const p=s.progress;
   s.altitude=p<.26?Math.sin(p/.26*Math.PI/2):p<.35?1:Math.cos((p-.35)/.65*Math.PI/2);
   if(p>=1){s.altitude=0;auto=false;update()}
   altitudeLabel();
  }
  paint();dirty=false;
  if(s.paused){start=0;frames=0;}
  else if(!start)start=now;
  else if(++frames&&now-start>650){
   $('#fps').textContent=Math.round(1000*frames/(now-start))+' FPS';start=now;frames=0;
  }
 }
 requestAnimationFrame(tick);
}
update();requestAnimationFrame(tick);
