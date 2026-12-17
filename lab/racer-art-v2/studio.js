'use strict';
const $=q=>document.querySelector(q),canvas=$('canvas'),c=canvas.getContext('2d'),A=ExoRacerArt;
const {sin,cos,PI,max,min,abs}=Math,TAU=2*PI;
const hues=[322,262,135,28,200,0,175,88];
const pack=hues.map((hue,id)=>({id,hue,x:0,y:0,vx:0,isPlayer:false}));
const moods={run:'질주',blink:'깜빡임',jump:'점프',fall:'낙하',boost:'급가속',perfect:'PERFECT',near:'경계',pass:'추월',passed:'추월당함',attack:'돌진',danger:'위험',win:'CRASH 승',lose:'CRASH 패',stun:'무력화',return:'복귀',finish:'결승',out:'탈락'};
const keys=Object.keys(moods),views=[['쇼케이스','실제 크기','8명 비교','이전과 비교'],['이전과 비교','연속 획득','CRASH 약탈'],['자동 주행','CRASH 재생']];
let distance=0,version=2,frozen=false;
let W,H=840,dpr,mode=0,t=0,last=0,prev=-.001,paused=false,dirty=true,selected=0,hit=[];
const val=()=>$('#style').selectedIndex;
function options(el,names){el.replaceChildren(...names.map(n=>new Option(n)))}
options($('#mood'),Object.values(moods));
function resize(){
 dpr=min(devicePixelRatio,2);canvas.width=innerWidth*dpr;canvas.height=canvas.clientHeight*dpr;
 W=H*canvas.width/canvas.height;dirty=true;
}
function restart(){distance=0;t=0;prev=-.001;dirty=true;A.reset();for(const r of pack){r.hue=hues[r.id];r.expression=null;r.isPlayer=false;r.grounded=true;r.looked=false;r.vx=r.vy=0;r.tx=1;r.ty=0;r.boostT=0}}
function select(i){
 mode=i;document.querySelectorAll('nav button').forEach((b,j)=>b.classList.toggle('active',i===j-1));
 options($('#style'),i===-1?['확대','실제 크기','8인 질주','일반 · ICE']:views[i]);$('#bio').hidden=i<=0;$('#mood').hidden=!!i;
 $('#controls').hidden=$('#test').hidden=i!==-1;restart();
}
document.querySelectorAll('nav button').forEach((b,i)=>b.onclick=()=>select(i-1));
$('#style').onchange=restart;
$('#mood').onchange=()=>{restart();paused=false;sync()};
$('#bio').onchange=$('#q').onchange=()=>dirty=true;
$('#speed').oninput=e=>$('output').value=(+e.target.value).toFixed(1)+'×';
function sync(){$('#pause').textContent=paused?'▶':'Ⅱ'}
$('#pause').onclick=()=>{paused=!paused;sync()};
$('#hide').onclick=()=>$('#ui').classList.toggle('hide');
canvas.onclick=e=>{
 const x=e.clientX*W/innerWidth,y=e.clientY*H/canvas.clientHeight;
 for(const [X,Y,r,i] of hit)if(Math.hypot(X-x,Y-y)<r){selected=i;dirty=true;return}
 $('#hide').click();
};
onkeydown=e=>{
 if(e.code==='Space'){e.preventDefault();$('#pause').click()}
 if(e.key==='h')$('#hide').click();
 if('1234'.includes(e.key))select(+e.key-2);
};
new ResizeObserver(resize).observe(canvas);resize();select(-1);
function dot(x,y,r,col){c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,TAU);c.fill()}
function text(str,x,y,size,col='#24213e'){
 c.font='800 '+size+'px system-ui';c.textAlign='center';c.fillStyle=col;c.fillText(str,x,y);
}
function tag(str,x,y){
 c.font='800 21px system-ui';let a=c.measureText(str).width/2+19;
 c.fillStyle='#171731de';c.beginPath();c.roundRect(x-a,y-26,a*2,39,19);c.fill();text(str,x,y,21,'#fff');
}
function oldBall(x,y,r,h){
 c.save();c.translate(x,y);dot(0,0,r,'hsl('+h+',85%,34%)');
 c.clip();dot(-r*.12,-r*.12,.92*r,'hsl('+h+',95%,58%)');
 c.strokeStyle='hsl('+h+',100%,88%)';c.lineWidth=r*.13;c.beginPath();
 c.ellipse(0,0,.78*r,.78*r*max(.08,abs(cos(t*4))),t+.5,0,TAU);c.stroke();
 dot(0,0,.4*r,'hsl('+h+',100%,83%)');dot(0,0,.24*r,'white');
 c.beginPath();c.ellipse(-.42*r,-.5*r,r*.2,r*.11,-.6,0,TAU);c.fill();c.restore();
}
function oldCoin(x,y,r,ph){
 c.save();c.translate(x,y);c.scale(r/32*max(.16,abs(cos(ph))),r/32);
 for(const [R,col] of [[30,'#7a3d00'],[27,'#ffc21f'],[20,'#e89400'],[18,'#ffd84a']])dot(0,0,R,col);
 c.fillStyle='#fff6c4';c.beginPath();for(let i=0;i<10;i++){
  let a=i*PI/5-PI/2,k=i%2?5.5:13;c.lineTo(cos(a)*k,sin(a)*k)
 }c.fill();c.beginPath();c.ellipse(-13,-15,7,3.5,-.8,0,TAU);c.fill();c.restore();
}
function character(){
 c.fillStyle='#f7f5f1';c.fillRect(0,0,W,H);
 const name=keys[$('#mood').selectedIndex],r=pack[selected],style=val();
 const u=t%2.35;
 if(name!=='run'&&(prev<0||u<t-prev))A.react(selected,name);
 const M=W/2,B=min(W/2,640);
 if(style===2){
  const list=['run','attack','win','fall','danger','lose','pass','stun'];
  for(let i=0;i<8;i++){
   let o=pack[i];o.x=M+(i%4-1.5)*B*.48;o.y=261+Math.floor(i/4)*255;
   o.expression=i===selected?name:list[i];const R=min(83,B*.205);
   A.drawRacer(c,o,R);text(moods[o.expression],o.x,o.y+R+38,23);
   hit.push([o.x,o.y,R,i]);
  }
 }else{
  const x=M+(style===3?B*.43:0),R=style===1?26:min(157,B*.32);
  const y=369+5*sin(t*2)-(name==='jump'?115*sin(PI*min(1,u/.9)):0);
  r.x=x;r.y=y;r.expression=null;
  if(style===3){oldBall(M-B*.43,y,R,r.hue);text('LAB 05',M-B*.43,596,24)}
  c.fillStyle='#24123e10';c.beginPath();c.ellipse(x,382+R,R*.74,R*.074,0,0,TAU);c.fill();
  A.drawRacer(c,r,R);text(style===3?'V1':moods[name],x,596,26);
  if(!style){
   for(let j=0;j<6;j++){
    const a=M+(j<3?-1:1)*B*(.54+(j%3)*.174),b=368+36*sin(t*1.7+j);
    const o=pack[(selected+1+j)%8];o.x=a;o.y=b;o.expression=['near','attack','win','danger','jump','stun'][j];
    A.drawRacer(c,o,min(40,B*.07));hit.push([a,b,45,o.id]);
   }
  }
 }
 for(let i=0;i<8;i++){
  const x=M+(i-3.5)*min(65,W/10);
  if(i===selected){dot(x,687,26,'#211d39');dot(x,687,22,'#fff')}
  dot(x,687,18,'hsl('+hues[i]+',88%,50%)');hit.push([x,687,29,i]);
 }
}
function coins(){
 const mid=W/2;
 if(val()===0){
  for(let j=0;j<2;j++){
   const x=mid+(j?1:-1)*W*.2;
   if(j)A.coin(c,x,294,105,1);else oldCoin(x,294,105,t*2);
   tag(j?'V1':'LAB 05',x,465);
   for(let i=-5;i<=5;i++){
    const X=x+i*min(W*.036,57),Y=576+i*i*2.8;
    if(j)A.coin(c,X,Y,14,i*.43);else oldCoin(X,Y,14,t*4+i*.43);
   }
  }
  return;
 }
 const a=pack[0],b=pack[1];a.x=mid-213;a.y=436;b.x=mid+213;b.y=436;
 c.save();c.translate(mid,420);c.scale(1.52,1.52);c.translate(-mid,-420);
 if(val()===1){
  for(let i=Math.floor(t*9);i<t*9+22;i++){
   const x=a.x+(i-t*9)*61;
   if(x>a.x)A.coin(c,x,436,14,i*.5);
  }
  for(let i=Math.floor(prev*9)+1;i<=t*9;i++)A.pickup(a,{x:a.x+54,y:436});
 }else{
  const u=t%2.55;
  a.x=mid-180+142*sin(PI*min(1,u/1.65));
  b.x=mid+42+min(175,max(0,u-.78)*410);
  if(u<.78)b.x=mid+19;
  if(u>.76&&u<.76+t-prev){A.steal(a,b,14);A.react(0,'win');A.react(1,'lose')}
  if(u<.71)A.react(0,'attack');
  A.drawRacer(c,b,29);
 }
 A.effects(c);A.drawRacer(c,a,29);c.restore();
}

function race(){
 const D=t*740,X=W*.32,road=x=>599+66*sin(x*.004)+28*sin(x*.009);
 const jump=x=>{const p=((x%2760)+2760)%2760;return p<970?225*4*(p/970)*(1-p/970):0};
 const track=new Path2D();
 for(let x=-12;x<W+14;x+=6)track.lineTo(x,road(x+D));
 track.lineTo(W+14,880);track.lineTo(-14,880);
 const g=c.createLinearGradient(0,500,0,850);
 g.addColorStop(0,'#92f5b9');g.addColorStop(1,'#55bcce');c.fillStyle=g;c.fill(track);
 c.save();c.clip(track);c.strokeStyle='#ffffff44';c.lineWidth=100;
 for(let x=-D%276-380;x<W+350;x+=276){c.beginPath();c.moveTo(x,880);c.lineTo(x+340,446);c.stroke()}
 c.restore();c.lineWidth=10;c.strokeStyle='#27bba5';c.stroke(track);c.lineWidth=3;c.strokeStyle='#fff';c.stroke(track);
 const p=pack[0],v=pack[1],cycle=val()?3:7,u=t%cycle;
 const impact=val()?1:4.8,dt=t-prev;
 for(let i=0;i<8;i++){
  const o=pack[i],offset=i===0?0:i===1?min(520,max(-285,(impact-u)*310))+max(0,u-impact)*114:
   (i-3.65)*W*.159+132*sin(t*(.67+i*.104)+i);
  o.x=X+offset;
  if(i===1&&u>impact)o.x=X+max(-248,-(u-impact)*351);
  if(i===1){
   const elapsed=u-impact;
   const forward=min(475,-elapsed*335);
   o.x=X+(elapsed<0?forward:max(-248,-elapsed*351));
   if(elapsed>.96)o.x=X-248+min(1,(elapsed-.96)/(cycle-impact-.96))*min(723,impact*335+248);
  }
  const pos=D+o.x;
  o.y=road(pos)-27-jump(pos)-(i===1&&u>impact?168*sin(PI*min(1,(u-impact)/.84)):0);
  if(o.grounded===false&&jump(pos)<1&&prev>=0)A.react(i,'perfect');
  o.grounded=jump(pos)<1;o.vy=(jump(pos-2)-jump(pos))*370;
  o.vx=0;o.isPlayer=!i;
  if(i>1&&abs(offset)<160&&abs(o.y-p.y)<80&&o.looked!==true){
   A.react(i,'near',offset>0?-.26:.26);o.looked=true;
  }
  if(abs(offset)>240)o.looked=false;
  if(i>1&&prev>=0&&offset*(offset-132*(sin(t*(.67+i*.104)+i)-sin(prev*(.67+i*.104)+i)))<0){
   A.react(i,offset>0?'pass':'passed');A.react(0,offset>0?'passed':'pass');
  }
  const tail=c.createLinearGradient(o.x-122,0,o.x,0);
  tail.addColorStop(0,'hsla('+o.hue+',94%,62%,0)');tail.addColorStop(1,'hsla('+o.hue+',94%,62%,.76)');
  c.fillStyle=tail;c.beginPath();c.moveTo(o.x-133,o.y+7);c.lineTo(o.x,o.y-19);c.lineTo(o.x,o.y+19);c.fill();
 }
 if(u>impact-.55&&u<impact){A.react(0,'attack');A.react(1,'danger')}
 if(u>=impact&&u<impact+dt){A.steal(p,v,13);A.react(0,'win');A.react(1,'lose')}
 for(let i=Math.floor((D+X)/69);i*69<D+W+55;i++){
  const pos=i*69,x=pos-D,y=road(pos)-29-jump(pos);
  if(x>X+32)A.coin(c,x,y,14,i*.56);
  else if(x+740*dt>X+32)A.pickup(p,{x,y});
 }
 A.effects(c);
 for(let i=7;i>=0;i--)A.drawRacer(c,pack[i],26,null,0,{biome:$('#bio').value,speedKmh:230,slope:.264*cos((pack[i].x+D)*.004)+.252*cos((pack[i].x+D)*.009)});
}
function paint(){
 hit.length=0;const z=canvas.height/H;c.setTransform(z,0,0,z,0,0);
 const quality=$('#q').value;A.frame(t,quality);
 A.configure({enabled:mode===-1?version===2:mode===2,strength:mode===-1?+$('#power').value/100:1,rhythm:mode===-1?+$('#tempo').value/100:1});
 if(mode===-1)motion();
 else if(!mode)character();
 else{
  ExoWorldArt.drawBackground(c,{width:W,height:H,dpr:z,biome:$('#bio').value,time:t,cameraX:t*(mode===2?740:80),altitude:.64,quality});
  if(mode===1)coins();else race();
 }
 prev=t;dirty=false;
}
function tick(now){
 const dt=last?min(.06,(now-last)/1000):0;last=now;
 if(!paused)t+=dt*Number($('#speed').value);
 if(!paused||dirty)paint();
 requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

$('#test').onchange=restart;
for(const id of ['km','tempo','power'])$('#'+id).oninput=e=>{
 e.target.title=e.target.value+(id==='km'?' km/h':'%');dirty=true;
 if(id==='km'&&$('#test').selectedIndex===1)$('#test').selectedIndex=0;
};
$('#version').onclick=()=>{version=3-version;$('#version').textContent='V'+version;dirty=true};
$('#ice').onclick=()=>{frozen=!frozen;$('#ice').classList.toggle('active',frozen);dirty=true};
function motion(){
 const test=$('#test').selectedIndex,n=val()===2?8:val()===3?2:1;
 const dt=prev<0?0:t-prev;
 const cycle=t%4;
 let speed=+$('#km').value;
 if(test===1)speed=35+525*min(1,max(0,(cycle-.54)*2.7),max(0,(2.92-cycle)*4.7));
 $('#read').textContent=Math.round(speed)+' km/h';
 distance+=dt*speed*1.24;
 const Z=n===8||val()===1?1:n===2?min(3.65,W/326):min(4.66,W/151);
 const slope=test===2?(n===1?.59:min(.3,469/W))*sin(distance*.00155):0;
 const floorY=test===3?578:493;
 const at=x=>floorY+slope*(x-W*.5);
 const ang=Math.atan(slope);
 for(let j=0;j<(n===2?2:1);j++){
  c.save();const ice=n===2?!!j:frozen;
  const left=j*W*.5,width=n===2?W*.5:W;
  c.beginPath();c.rect(left,0,width,H);c.clip();
  c.fillStyle=ice?'#d8f3ff':'#f8f4ee';c.fillRect(left,0,width,H);
  const col=ice?'#56b7ee':'#53caa9';
  const g=c.createLinearGradient(0,410,0,H);g.addColorStop(0,ice?'#c6fcff':'#b3f2cc');g.addColorStop(1,col);
  const floor=new Path2D();floor.moveTo(-5,at(-5));floor.lineTo(W+5,at(W+5));floor.lineTo(W+5,1400);floor.lineTo(-5,1400);floor.closePath();
  c.fillStyle=g;c.fill(floor);c.strokeStyle=col;c.lineWidth=12;c.stroke(floor);c.strokeStyle='#fff';c.lineWidth=4;c.stroke(floor);
  c.save();c.clip(floor);
  c.translate(W/2,floorY);c.rotate(ang);
  c.fillStyle='#ffffff59';
  for(let x=-distance%228-Math.ceil(W/228)*228;x<W+970;x+=228){
   c.beginPath();c.moveTo(x,0);c.lineTo(x+51,0);c.lineTo(x-643,980);c.lineTo(x-694,980);c.fill();
  }
  c.fillStyle='#fff9';c.fillRect(-W,27,W*2,5);c.restore();
  if(n===2)text(ice?'ICE':'ORIGINAL',left+width*.5,674,26);
  c.restore();
 }
 for(let i=0;i<n;i++){
  const r=pack[i],ice=n===2?!!i:frozen;
  const x=n===8?W*(.5+(i-3.5)*.113)+21*sin(t*2+i):n===2?W*(.25+.5*i):W*.5;
  r.hue=n===2?hues[0]:hues[i];
  const u=(t+(n===8?i*.09:0))%2.8,air=test===3&&u>.56&&u<1.56,phase=u-.56;
  if(!air&&!r.grounded){A.impulse(i,'perfect');A.react(i,'perfect')}
  if(air&&r.grounded){A.impulse(i,'jump');A.react(i,'jump')}
  if(test===4&&cycle>=.8&&cycle<.8+dt)A.impulse(i,'bump');
  if(test===4&&cycle>=2&&cycle<2+dt){A.impulse(i,'lose',1.3);A.react(i,'lose')}
  if(test===1&&cycle>.55&&cycle<.55+dt)A.react(i,'boost');
  r.x=0;r.y=0;r.boostT=speed>410?.1:0;r.grounded=!air;r.tx=cos(ang);r.ty=sin(ang);
  r.vx=speed/.12*r.tx;r.vy=air?(phase-.5)*1770:r.vx*slope;
  const jump=air?4*phase*(1-phase)*(Z>2?132:215):0;
  c.save();c.translate(x+26*Z*sin(ang),at(x)-26*Z*cos(ang)-jump);c.scale(Z,Z);
  A.drawRacer(c,r,26,null,0,{speedKmh:speed,biome:ice?'ICE':'ORIGINAL'});
  c.restore();
 }
}
