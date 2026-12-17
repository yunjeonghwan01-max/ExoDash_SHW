// Coordinates are in a virtual 840-unit high viewport.
window.SpaceWorld=(()=>{
'use strict';
const {sin,cos,PI,pow}=Math,TAU=2*PI,H=840,TILE=2100;
function seed(n){return ()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)}
function gradient(g,stops){
 stops.forEach((v,i)=>Array.isArray(v)?g.addColorStop(...v):g.addColorStop(i/(stops.length-1),v));return g;
}
function vertical(c,a,b,...colors){return gradient(c.createLinearGradient(0,a,0,b),colors)}
function circle(c,x,y,r,color){
 c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=color;c.fill();
}
function line(c,color,w=1){c.strokeStyle=color;c.lineWidth=w;c.stroke()}
function glow(c,x,y,w,h,color){
 c.save();c.translate(x,y);c.scale(w,h);
 const g=gradient(c.createRadialGradient(0,0,0,0,0,1),[color,color.slice(0,7)+'00']);
 c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
function bake(w,h,scale,paint){
 const canvas=document.createElement('canvas');
 canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
 const c=canvas.getContext('2d');c.scale(canvas.width/w,canvas.height/h);paint(c);
 return canvas;
}
function sparkle(c,x,y,r,color){
 c.beginPath();c.moveTo(x,y-r);
 for(let i=0;i<4;i++){
  const a=i*PI/2,b=a+PI/2;
  c.bezierCurveTo(x+sin(a)*r*.19,y-cos(a)*r*.19,x+sin(b)*r*.19,y-cos(b)*r*.19,x+sin(b)*r,y-cos(b)*r);
 }
 c.fillStyle=color;c.fill();
}
function galaxy(c,x,y,r,angle,hue){
 c.save();c.translate(x,y);c.rotate(angle);c.scale(r/100,r/240);
 glow(c,0,0,118,100,hue+'5a');
 const rand=seed(671);
 for(let i=0;i<3;i++){
  c.beginPath();
  for(let k=0;k<=200;k++){
   const u=k<100?k/100:(200-k)/100,a=i*TAU/3+u*4.7+(k<100?.82*(1-u):0);
   c.lineTo(98*u*cos(a),98*u*sin(a));
  }
  c.fillStyle=hue+'50';c.fill();
 }
 for(let i=0;i<540;i++){
  const d=rand(),a=i*TAU/3+d*4.7+rand()*.85;
  circle(c,d*96*cos(a),d*96*sin(a),rand()*1.75,'#fff2ff8a');
 }
 glow(c,0,0,47,49,'#ffdfedce');glow(c,0,0,22,26,'#fff5e8');
 circle(c,0,0,5,'#fff9ed');c.restore();
}
function heavens(c){
 const rand=seed(200),bell=()=>rand()+rand()+rand()-1.5;
 c.fillStyle=vertical(c,0,H,'#0c0a30',[.24,'#22205b'],[.49,'#534198'],[.69,'#b97bc6'],[.81,'#ffafbd'],'#ffc3aa');
 c.fillRect(0,0,TILE,H);
 // The dust stream crosses the edges periodically.
 const middle=x=>232+245*cos(x*TAU/TILE+.44)+32*cos(x*TAU*3/TILE);
 for(let i=0;i<125;i++){
  const x=rand()*TILE,y=middle(x)+bell()*108,r=60+rand()*150;
  for(let j=-1;j<=1;j++)glow(c,x+j*TILE,y,r,r*.72,['#487cff15','#8177ff1b','#ed8cdb12'][i%3]);
 }
 for(let i=0;i<5200;i++){
  const x=rand()*TILE,y=i<3300?middle(x)+bell()*119:rand()*675,s=.4+rand()**4*1.6;
  c.globalAlpha=(.12+rand()*.64)*(i<3300?.66:1);
  c.fillStyle=['#bbdcff','#fff9fd','#ffc5ea'][i%3];c.fillRect(x,y,s,s);
 }
 c.globalAlpha=1;
 for(const args of [[411,184,82,-.39,'#ffb3ec'],[122,386,36,.26,'#99edff'],[757,67,27,-.55,'#cbaaff'],[1380,363,53,-.52,'#b4dfff'],[1674,107,97,.32,'#ffc2e2'],[1944,297,33,-.45,'#c1bcff'],[615,451,26,-.35,'#ffc6e2'],[1190,101,31,.13,'#ffbcee']])galaxy(c,...args);
}
function planet(c){
 c.translate(175,120);c.rotate(.25);
 glow(c,0,0,136,136,'#65dcff61');
 const ring=a=>{
  c.beginPath();c.ellipse(0,0,154,23,0,a,a+PI);line(c,'#caf5ff9a',2);
  c.beginPath();c.ellipse(0,0,139,20,0,a,a+PI);line(c,'#9cd7ff88',6);
 };
 ring(PI);
 c.save();circle(c,0,0,78,vertical(c,-78,78,'#cffaff','#74c8f5','#848ce9','#6d58ba'));c.clip();
 for(let i=0;i<6;i++){
  c.fillStyle='#554196';c.globalAlpha=.26+i*.09;c.fillRect(-80,i*12+6,160,1.8+i*1.25);
 }
 c.globalAlpha=1;circle(c,20,29,90,'#41348965');c.restore();
 ring(0);
}
function vortex(c){
 c.translate(660,420);
 const rand=seed(12);
 glow(c,0,0,467,414,'#ec63bc87');
 glow(c,0,-15,264,250,'#ff819ba6');
 glow(c,0,1,654,101,'#ff8d9bb8');
 // Back of the disk, as two lensed images above and below the shadow.
 function arch(r,side){
  const h=r*side;
  c.moveTo(-498,0);
  c.bezierCurveTo(-188,0,-r*1.12,h*.056,-r*.84,h*.535);
  c.bezierCurveTo(-r*.49,h*1.165,r*.49,h*1.165,r*.84,h*.535);
  c.bezierCurveTo(r*1.12,h*.056,188,0,498,0);
 }
 function band(r,s,w,col){
  c.beginPath();arch(r,s);
  line(c,gradient(c.createLinearGradient(-498,0,498,0),[col.slice(0,7)+'00',[.29,col],[.71,col],col.slice(0,7)+'00']),w);
 }
 for(const s of [-1,1]){
  c.save();if(s===1)c.scale(1,.94);
  const colors=s<0?['#ff6cc239','#ff699968','#fe7796ad','#ff987e','#ffbd85','#ffe6a5']:['#ae83ff39','#947aff77','#b698ff99','#ff8edb','#ffacaa','#ffe5bb'];
  [219,202,190,179,168,156].forEach((r,i)=>band(r,s,[1,3,5,8,11,14][i],colors[i]));
  band(233,s,.9,'#ffa4dc57');band(163,s,1.6,'#fff5bc');
  c.restore();
 }
 for(let i=0;i<420;i++){
  const a=rand()*TAU,r=167+rand()**2*102;
  circle(c,r*cos(a),r*sin(a),rand()*1.5,'#ffd1bd84');
 }
 circle(c,0,0,149,'#ffb189');circle(c,0,0,146,'#fffacf');
 circle(c,0,0,142,vertical(c,-142,142,'#100921','#09071d','#100b30'));
 c.beginPath();c.arc(0,0,136,PI*.96,PI*1.75);line(c,'#ff966746',1.5);
 // Foreshortened lanes sweep across the near face.
 function bow(w,h){
  c.moveTo(-w,0);c.bezierCurveTo(-w,h*.61,-w*.62,h,0,h);
  c.bezierCurveTo(w*.62,h,w,h*.61,w,0);
 }
 function lane(w,h,v,paint){
  c.beginPath();bow(w,h);
  c.bezierCurveTo(w,v*.61,w*.62,v,0,v);
  c.bezierCurveTo(-w*.62,v,-w,v*.61,-w,0);
  c.fillStyle=paint;c.fill();
 }
 const hot=gradient(c.createLinearGradient(-500,0,500,0),['#ff829c','#ffe394','#fffde3','#ffdf9d','#ff916d']);
 const rose=gradient(c.createLinearGradient(-550,0,550,0),['#d471ff88','#ff76ae','#ffa57f','#ff6c8c','#e769b699']);
 glow(c,0,41,557,77,'#ff832980');
 lane(575,-4,74,rose);
 lane(546,5,49,hot);
 lane(490,14,30,'#fffee5');
 lane(560,55,61,'#ffda98');
 lane(615,80,88,rose);
 lane(583,93,96,rose);
 lane(532,46,49,'#fffbd1');
 for(let i=0;i<18;i++){
  const w=410+rand()*170,h=rand()*83;
  c.beginPath();bow(w,h);line(c,i%3===0?'#ee487a59':'#fff5bb90',rand()*1.4);
 }
 for(const [w,h] of [[610,108],[526,100],[468,120],[628,71],[530,-13]]){
  c.beginPath();bow(w,h);line(c,'#ffc3be94',1.4);
 }
 glow(c,-162,27,167,41,'#fff097ad');
}


function mountains(c,W,d,y){
 const layers=[
 [556,66,.047,'#a279c3','#d795c9','#ffdbf0'],
 [614,62,.104,'#765eb1','#b578c6','#f0caff'],
 [690,75,.215,'#4b418f','#694395','#cbb7ff'],
 [794,56,.38,'#241f60','#201544','#9086e0']
 ];
 layers.forEach(([base,amp,rate,hi,lo,edge],i)=>{
  const surf=new Path2D();
  for(let x=-4;x<W+10;x+=6){
   const a=(x+d*rate)*(.0046+i*.00056)+i*3;
   const h=base-y*rate+amp*(.66*sin(a)+.33*sin(2.21*a+1.4)+.085*cos(4.2*a));
   surf.lineTo(x,h);
  }
  const fill=new Path2D(surf);fill.lineTo(W+10,H);fill.lineTo(-5,H);
  c.fillStyle=vertical(c,base-amp,base+amp*1.8,hi,lo);c.fill(fill);
  c.strokeStyle=edge;c.lineWidth=1.8;c.stroke(surf);
 });
}
function asteroid(c,x,y,r,a){
 c.save();c.translate(x,y);c.rotate(a);c.scale(r,r*.85);
 c.beginPath();c.moveTo(-1,-.1);c.lineTo(-.65,-.7);c.lineTo(.3,-.94);c.lineTo(1,-.26);c.lineTo(.68,.66);c.lineTo(-.29,1);c.lineTo(-.88,.42);
 c.fillStyle='#302767';c.fill();
 c.beginPath();c.moveTo(-1,-.1);c.lineTo(-.65,-.7);c.lineTo(.3,-.94);c.lineTo(1,-.26);c.lineTo(.05,-.47);
 c.fillStyle='#bb9be7';c.fill();
 c.beginPath();c.moveTo(-1,-.1);c.lineTo(.05,-.47);c.lineTo(-.29,1);c.lineTo(-.88,.42);c.fillStyle='#6455a6';c.fill();
 c.restore();
}
return class SpaceWorld{
 constructor(){
  const rand=seed(79);
  this.points=Array.from({length:198},()=>[rand()*TILE,rand()*610,rand(),rand()*TAU]);
 }
 draw(c,width,height,t,d,camY=0){
  const scale=height/H,W=width/scale,y=Math.max(-180,Math.min(180,camY));
  const res=Math.min(2,Math.max(1,Math.ceil(scale*2)/2));
  if(this.res!==res){
   this.sky=bake(TILE,H,res,heavens);this.lens=bake(1320,840,res,vortex);this.ice=bake(350,240,res,planet);this.res=res;
  }
  c.save();c.scale(scale,scale);
  const offset=(d*.009%TILE+TILE)%TILE;
  // Snap neighbouring opaque tiles to the same device pixel.
  for(let x=-offset;x<W;x+=TILE){
   const left=Math.round(x*scale)/scale;
   c.drawImage(this.sky,left,0,Math.round((x+TILE)*scale)/scale-left,H);
  }
  for(let x=-offset-TILE;x<W+15;x+=TILE){
   for(const [u,v,s,a] of this.points){
    if(x+u< -15||x+u>W+15)continue;
    c.globalAlpha=.64+.34*sin(t*(1+s)+a);
    if(s>.82)sparkle(c,x+u,v,4+32*(s-.82),'#fff9f3');
    else circle(c,x+u,v,1+s,'#c9edff');
   }
  }
  c.globalAlpha=1;
  const k=Math.min(1,W/1340),cx=W*.637-k*32*sin(d*.00014),cy=293-y*.027+6*sin(t*.23);
  const px=W*.148-Math.min(46,Math.max(9,(W-1290)*.21))*k*sin(d*.00032);
  const clearance=Math.max(0,Math.min(1,(1570-W)/240));
  const py=320-72*clearance+20*sin(t*.18)-y*.05;
  c.drawImage(this.ice,px-175*k,py-120*k,350*k,240*k);
  circle(c,px+113*k,py-74*k,14*k,vertical(c,py-89*k,py-60*k,'#ffdfbb','#c484de','#6d58b5'));
  c.save();c.translate(cx,cy);c.scale(k,k);c.rotate(-.214+.02*sin(.17*t));
  c.drawImage(this.lens,-660,-420,1320,840);
  for(let i=0;i<105;i++){
   const [u,v,s,a]=this.points[i],w=315+u*.116,h=12+v*.115;
   const angle=(a+t*170/w)%TAU;
   if(angle>PI)continue;
   c.globalAlpha=Math.min(1,angle*8,(PI-angle)*8);
   c.beginPath();c.ellipse(0,0,w,h,0,angle,angle+.016+.08*s);line(c,'#fffee2db',s*2+.6);
   if(s>.86)circle(c,w*cos(angle),h*sin(angle),1.9,'#fffde5');
  }
  c.restore();
  for(let i=0;i<4;i++){
   const u=(t*.144+i*.237)%1;
   const x=((i*679+327+u*435-d*.03)%(W+450)+W+450)%(W+450)-150;
   const v=-30+i*56+u*239;
   const g=gradient(c.createLinearGradient(x-132,v-73,x,v),['#fffaff00','#fffaff']);
   c.globalAlpha=sin(PI*u)**2;c.beginPath();c.moveTo(x-132,v-73);c.lineTo(x,v);line(c,g,1.9);circle(c,x,v,2,'#ffffff');
  }
  c.globalAlpha=1;
  mountains(c,W,d,y);
  for(let i=0;i<18;i++){
   const [u,v,s,a]=this.points[i];
   const x=((u-d*(.11+s*.15))%TILE+TILE)%TILE;
   const h=448+v*.36+12*sin(a+t*.57)-y*.15;
   for(let j=x-TILE;j<W+40;j+=TILE)if(j>-40)asteroid(c,j,h,3+15*s**3,.27*t+a);
  }
  c.restore();
 }
};
})();
