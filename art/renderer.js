// Coordinates are in a virtual 840-unit high viewport.
(()=>{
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
class SpaceWorld{
 constructor(){
  const rand=seed(79);
  this.points=Array.from({length:198},()=>[rand()*TILE,rand()*610,rand(),rand()*TAU]);
 }
 draw(c,width,height,t,d,camY=0,g=0,q=2){
  const scale=height/H,W=width/scale,y=Math.max(-180,Math.min(180,camY));
  const res=[.625,.875,1.125][q];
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
  if(g<0){
   c.globalAlpha=-g*.45;glow(c,W*.31,378,W*.78,535,'#40ceffcc');c.globalAlpha=1;
  }
  const k=Math.min(1,W/1340),cx=W*.637-k*32*sin(d*.00014),cy=293-y*.027+6*sin(t*.23);
  const px=W*.148-Math.min(46,Math.max(9,(W-1290)*.21))*k*sin(d*.00032);
  const clearance=Math.max(0,Math.min(1,(1570-W)/240));
  const py=320-72*clearance+20*sin(t*.18)-y*.05;
  c.drawImage(this.ice,px-175*k,py-120*k,350*k,240*k);
  circle(c,px+113*k,py-74*k,14*k,vertical(c,py-89*k,py-60*k,'#ffdfbb','#c484de','#6d58b5'));
  c.save();c.translate(cx,cy);c.scale(k*(1+g*.14),k*(1+g*.14));c.rotate(-.214+g*.065+.02*sin(.17*t));
  if(g>0){
   c.globalAlpha=g*.78;
   glow(c,0,0,740,540,'#ff4566c0');
   for(let j=0;j<4;j++){
    const u=(t*.44+j*.25)%1;
    c.globalAlpha=g*sin(PI*u)*.34;
    c.beginPath();c.arc(0,0,375-u*213,0,TAU);line(c,'#ffcd98',1.7);
   }
   c.globalAlpha=1;
  }
  c.drawImage(this.lens,-660,-420,1320,840);
  for(let i=0;i<45+30*q;i++){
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
   const h=448+v*.36+(12-10*g)*sin(a+t*.57)+g*46-y*.15;
   for(let j=x-TILE;j<W+40;j+=TILE)if(j>-40)asteroid(c,j,h,(3+15*s**3)*(1+g*.21),.27*t+a);
  }
  c.restore();
 }
};


// Shared drawing vocabulary. All scene coordinates use the audition's 840 high stage.
const {min,max,abs,floor,round,sqrt}=Math;
const mod=(n,m)=>n-m*floor(n/m);
const clamp=x=>min(1,max(0,x));
function smooth(a,b,v){let f=clamp((v-a)/(b-a));return f*f*(3-2*f)}
function rect(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
function poly(c,color,...p){
 c.beginPath();c.moveTo(p[0],p[1]);
 for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);
 c.closePath();c.fillStyle=color;c.fill();
}
function oval(c,x,y,w,h,color){
 c.beginPath();c.ellipse(x,y,w,h,0,0,TAU);c.fillStyle=color;c.fill();
}
function bar(c,x,y,X,Y,color,w=1){
 c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);line(c,color,w);
}
function ring(c,x,y,r,color,w=1){
 c.beginPath();c.arc(x,y,r,0,TAU);line(c,color,w);
}
function path(c,color,svg){c.fillStyle=color;c.fill(new Path2D(svg))}
function sky(c,W,...colors){rect(c,0,0,W,H,vertical(c,0,H,...colors))}
function cache(f,id,w,h,paint){
 let img=f.assets[id];
 if(!img)img=f.assets[id]=bake(w,h,[.6,.82,1.06][f.q],paint);
 return img;
}
function repeat(f,img,w,h,y,offset){
 const c=f.c;
 for(let x=-mod(offset,w);x<f.W;x+=w){
  const left=round(x*f.scale)/f.scale;
  c.drawImage(img,left,y,round((x+w)*f.scale)/f.scale-left,h);
 }
}
function dust(f,count,color,base,span,drift){
 const {c,W,t,d,points}=f;c.fillStyle=color;
 for(let i=0;i<count;i++){
  let p=points[i],x=mod(p[0]*(W+20)-d*drift,W+20)-10,y=base+span*p[1],r=p[2];
  c.globalAlpha=.56+.4*sin(p[3]+t*(1+r));
  if(r>.91)sparkle(c,x,y,3+(r-.91)*58,color);
  else c.fillRect(x,y,1+1.6*r,1+1.6*r);
 }
 c.globalAlpha=1;
}
function ridge(f,base,amp,rate,k,phase,top,bot,edge){
 const {c,W,d,Y}=f;
 base-=Y*rate;
 c.beginPath();c.moveTo(-5,1000);
 for(let i=-5;i<W+12;i+=8){
  let a=(i+d*rate)*k+phase;
  c.lineTo(i,base+amp*(.58*sin(a)+.37*cos(2.22*a+phase)+.12*sin(3.45*a-1)));
 }
 c.lineTo(W+10,1000);c.fillStyle=vertical(c,base-amp,base+amp*1.75,top,bot);c.fill();
 if(edge)line(c,edge,1.9);
}
function original(f){
 const {c,W,t,d,Y}=f;
 sky(c,W,'#aaa0e4',[.37,'#d4b5f6'],[.69,'#f7c9f1'],'#ffd9c8');
 const x=W*.64+19*sin(d*.00015),y=316-7*sin(t*.2)-Y*.026,r=min(W*.157,181);
 glow(c,x,y,r*2.72,r*2.72,'#ffdec880');
 dust(f,70+f.q*28,'#ffffff',0,586,.013);
 c.save();c.translate(x,y);c.scale(r/180,r/180);
 const sun=vertical(c,-180,180,'#fff5a9','#ffb28a','#82b8f7');
 c.beginPath();c.rect(-181,-181,362,203);
 for(let i=1;i<8;i++)c.rect(-181,22*i+i*1.9,362,22-i*1.9);
 c.clip();circle(c,0,0,180,sun);c.restore();
 for(let i=0;i<4;i++){
  const u=mod(t*.19+i*.27,1),X=mod(W*(.23+i*.31)+u*415-d*.032,W+410)-135,v=-70+i*63+248*u;
  c.globalAlpha=sin(PI*u)**2;
  bar(c,X-160,v-96,X,v,'#fff8fccc',1.8);circle(c,X,v,2.1,'#fff');c.globalAlpha=1;
 }
 ridge(f,506,113,.048,.0045,4.8,'#c7c1eb','#bd9dde','#fff9ffd6');
 ridge(f,569,87,.116,.005,1.8,'#c798df','#b988d4','#fff9ffd4');
 ridge(f,633,72,.237,.0051,4,'#db90de','#b971c4','#fff4ffd9');
 glow(c,W*.25,735,680,340,'#ed8ef426');
 for(let i=0;i<4+f.q*2;i++){
  const [u,v,s,a]=f.points[i];
  c.save();c.translate(mod(u*(W+120)-d*(.23+s*.13),W+120)-60,290+470*v+14*sin(t+a));c.rotate(a+t*.29);
  c.globalAlpha=.14+.08*sin(t+a);c.strokeStyle='#fff';c.lineWidth=2;
  const r=6+s*15;
  if(i%3===0)ring(c,0,0,r,'#fff',2);
  else if(i%3===1)c.strokeRect(-r*.65,-r*.65,r*1.3,r*1.3);
  else {c.beginPath();c.moveTo(0,-r);c.lineTo(.87*r,r*.5);c.lineTo(-.87*r,r*.5);c.closePath();line(c,'#fff',2)}
  c.restore();
 }
}
// Racing circuit
function checks(c,x,y,n,s){
 for(let i=0;i<n;i++)for(let j=0;j<3;j++)rect(c,x+i*s,y+j*s,s+.3,s+.3,(i+j)%2?'#202b52':'#fff');
}
function skyline(c){
 const r=seed(758);
 for(let i=0;i<2;i++){
  let x=0;
  while(x<1900){
   let w=22+r()*71,h=60+r()*167+i*17,y=315-h;
   rect(c,x,y,w,h,i?'#6da4c7':'#a7d7df');
   rect(c,x,y,w*.28,h,i?'#94cddd':'#c2e9e9');
   rect(c,x+w*.4,y-9,w*.46,10,'#86b8d4');
   if(r()>.5)bar(c,x+13,y,x+13,y-33,'#6a9cc7',2);
   for(let j=9;j<h;j+=12)rect(c,x+w*.34,y+j,w*.58,3,'#cff9ff63');
   x+=w+3+r()*8;
  }
 }
}
function grandstand(c){
 const r=seed(221);
 rect(c,0,76,1200,340,'#354877');
 for(let i=0;i<10;i++){
  let x=i*120;
  rect(c,x+5,82,7,263,'#7f91a9');
  for(let j=0;j<17;j++){
   let y=149+j*12;
   rect(c,x,y+5,120,3,'#78849c');
   for(let k=0;k<13;k++){
    let X=x+14+k*7.9+r()*2,yShift=r()*4;
    const colors=['#e4f7ff','#fc7068','#ffd871','#7096ed','#fff','#54d6dc','#fa997a'];
    rect(c,X,y-yShift,6,8,colors[floor(r()*7)]);circle(c,X+3,y-yShift-2,2.3,r()>.3?'#ffddd1':'#865044');
   }
  }
  poly(c,'#cedaec',x,64,x+10,64,x+61,143,x+50,143);
  poly(c,'#9abaca',x+120,30,x+120,46,x+59,143,x+51,143);
  rect(c,x,218,120,17,'#e3edf2');rect(c,x,235,120,8,'#243563');
  rect(c,x,210,120,2,'#acc8e0');
 }
 for(let i=0;i<4;i++){
  let x=i*300;
  poly(c,'#f9ffff',x,43,x+265,0,x+300,43,x+300,63,x,63);
  poly(c,'#97b4d0',x,43,x+264,21,x+300,43,x+300,62,x,62);
  rect(c,x,62,300,18,'#e7424a');rect(c,x,80,300,7,'#fef9ee');
  poly(c,'#25325b56',x,87,x+300,87,x+300,160,x,193);
  rect(c,x,338,300,44,i%2?'#ed454c':'#203665');
  checks(c,x+17,348,7,8);
  for(let j=0;j<5;j++)poly(c,'#fff',x+165+j*17,369,x+177+j*17,349,x+188+j*17,349,x+176+j*17,369);
 }
 rect(c,0,382,1200,38,'#a9b9d2');
}
function tower(c){
 c.translate(190,0);
 rect(c,-6,6,12,158,'#536b8e');rect(c,-2,6,5,158,'#fff');circle(c,0,6,5,'#f04444');
 rect(c,-65,182,130,441,'#dce8ef');rect(c,-42,182,84,441,'#8caac1');
 for(let i=0;i<3;i++){
  const y=260-i*74,w=175-i*25;
  poly(c,'#243865',-w,y,w,y,w-28,y+63,38-w,y+63);
  poly(c,'#548ac4',-w,y,w*.41,y,w*.32,y+62,38-w,y+62);
  for(let j=-4;j<5;j++)bar(c,j*w*.19,y,j*w*.16,y+63,'#a7dcf2',3);
  rect(c,-w-6,y-12,2*w+12,17,'#fcfbf4');
  rect(c,-w-4,y+5,2*w+8,7,'#b5c7d3');
 }
 rect(c,-181,313,362,18,'#fff');
 rect(c,-156,331,312,46,'#ed404e');checks(c,-143,339,7,10);
 c.fillStyle='#fff';c.font='italic 900 30px Arial';c.fillText('ZIVOs  GRAND  PRIX',-62,364,205);
 for(let i=0;i<5;i++)rect(c,-78,392+i*38,156,10,'#345179');
}
function airship(c){
 c.translate(171,67);
 poly(c,'#ef434f',-94,-9,-147,-56,-112,-56,-42,-22);
 poly(c,'#e23c51',-94,12,-144,52,-109,52,-38,21);
 rect(c,-20,36,54,24,'#354579');rect(c,-14,47,41,5,'#a8f3ff');
 oval(c,0,0,140,48,vertical(c,-48,48,'#ffffff','#fffdf2','#92bbd6'));
 c.save();c.beginPath();c.ellipse(0,0,140,48,0,0,TAU);c.clip();
 poly(c,'#ee4651',-155,-60,-50,-60,-92,60,-155,60);
 poly(c,'#ef4954',-34,-60,-19,-60,-61,60,-76,60);
 c.fillStyle='#223968';c.font='italic 900 37px Arial';c.fillText('ZIVO',-42,11);
 checks(c,64,-10,6,7);c.restore();
}

function city(f){
 const {c,W,d,t,Y}=f;
 sky(c,W,'#429ce7','#92e1ff','#fff6dc','#fcd694');
 glow(c,W*.79,34,420,365,'#fffad9ba');
 for(let i=0;i<11;i++){
  let x=mod(i*513-t*11-d*.021,W+620)-310,y=67+i*97%253;
  oval(c,x,y,144+i*9,4,'#ffffff9e');oval(c,x+44,y-8,85,7,'#ffffff8a');
 }
 repeat(f,cache(f,'city',1900,315,skyline),1900,315,218-Y*.04,d*.04);
 rect(c,0,288,W,217,vertical(c,288,505,'#f1feff00','#fffadc90'));
 const ship=cache(f,'ship',340,133,airship);
 c.drawImage(ship,W*.237-170+62*sin(.087*t)-.004*Y,56+10*sin(.25*t),340,133);
 const y=354-Y*.14;
 for(let x=125-mod(d*.12,917);x<W+83;x+=917){
  rect(c,x-6,y-118,12,190,'#7789a7');rect(c,x-3,y-118,4,190,'#dbeced');
  rect(c,x-72,y-147,144,60,'#36507b');
  for(let j=0;j<24;j++)circle(c,x-60+j%8*17,y-136+floor(j/8)*19,6.2,'#fffbd8');
 }
 repeat(f,cache(f,'crowd',1200,420,grandstand),1200,420,y,d*.16);
 for(let i=floor(d*.16/150)-1;i<(d*.16+W)/150+1;i++){
  let x=i*150-d*.16,v=y+38-mod(i,2)*21;
  bar(c,x,v,x,v-82,'#e5faff',4);
  const k=sin(t*6+i)*7;
  c.beginPath();c.moveTo(x,v-82);c.bezierCurveTo(x+21,v-92+k,x+34,v-67-k,x+60,v-82+k);
  c.lineTo(x+60,v-53+k);c.bezierCurveTo(x+34,v-38-k,x+21,v-63+k,x,v-53);
  c.fillStyle=['#ec4452','#fff','#4262d7','#ffcd50'][mod(i,4)];c.fill();
 }
 for(let i=0;i<12+5*f.q;i++){
  const [u,v,s,a]=f.points[i],power=max(0,cos(t*(1+s)+a))**38;
  if(power<.04)continue;
  const x=mod(u*(W+20)-d*.16,W+20)-10;
  c.globalAlpha=power;sparkle(c,x,y+148+v*160,8+6*s,'#fff');
 }
 c.globalAlpha=1;
 const tx=W*.687+78*sin(.0003*d);
 c.drawImage(cache(f,'tower',380,639,tower),tx-190,66-Y*.17,380,639);
 rect(c,0,y+190,W,143,vertical(c,y+190,y+333,'#6d80ac21','#7187ad7a'));
 rect(c,0,678-Y*.2,W,226,'#495c84');
 const b=704-Y*.25;
 rect(c,0,b-17,W,235,vertical(c,b,b+146,'#c2d5df','#7184a0'));
 for(let i=floor(d*.32/156);i*156<W+d*.32+156;i++){
  let x=i*156-d*.32;
  rect(c,x,b,156,41,i%2?'#ed5154':'#fffaf2');rect(c,x,b+41,156,9,'#334971');
  rect(c,x,b+62,3,130,'#627591');
 }
 for(let j=0;j<4;j++)bar(c,0,b+72+j*23,W,b+72+j*23,'#e1eff8',3);
}
// A distant eruption, with its light embedded in the rock rather than the track.
function volcanoRock(c,assets){
 assets.flows=[];assets.cone=new Path2D();
 c.translate(620,32);
 const flank='M -620 408 Q -274 349 -112 41 L -85 4 L -56 11 L -24 7 L 8 18 L 50 8 L 72 12 L 98 0 Q 291 327 620 410 L 620 550 H -620 Z';
 assets.cone=new Path2D(flank);c.save();c.clip(assets.cone);
 rect(c,-620,0,1240,550,vertical(c,0,480,'#be4464','#69406b','#342a5b'));
 const r=seed(332);
 for(let i=0;i<23;i++){
  let x=i*9-99,v=x*4.9+(r()-.5)*140;
  poly(c,i%2?'#f568562e':'#331f554f',x,0,v-43,427,v+47,427);
 }
 path(c,'#43245188','M 40 4 L 70 119 L 45 133 L 176 282 L 109 236 L 109 500 H 630 V 0Z');
 for(let i=-3;i<=3;i++){
  c.beginPath();let x=i*26,y=4;c.moveTo(x,y);const flow=new Path2D();flow.moveTo(x,y);
  for(let j=0;j<13;j++){
   x+=i*(5+j*1.1)+(r()-.5)*44;y+=14+r()*29;c.lineTo(x,y);flow.lineTo(x,y);
  }
  assets.flows.push(flow);c.lineJoin='round';
  line(c,'#ff3e3f41',26);line(c,'#fa5942',10+5*cos(i*3));
  line(c,vertical(c,0,326,'#fffbac','#ffac49','#ff774a00'),5+2*sin(i));
 }
 glow(c,0,0,278,227,'#ff8736ac');
 path(c,'#ffcd4a','M-96 2L-96 29L-73 20L-49 33L-22 20L8 33L38 24L69 29L105 18L103 -2Z');
 c.restore();
}
function eruption(f){
 const {c,t,q}=f;
 const pulse=.5+.5*sin(2*t);
 glow(c,0,-38,244,206+58*pulse,'#ff8a3ce8');
 for(let i=0;i<28;i++){
  const p=f.points[i],u=mod(t*.134+p[0],1),r=(37+u*91)*(.58+.47*p[1]);
  const x=185*u*u+sin(p[3]+t*.32)*(24+u*58),y=-54-383*u;
  c.globalAlpha=.93*smooth(0,.26,u)*(1-smooth(.76,1,u));
  circle(c,x,y,r+1.5,'#ffa26e');circle(c,x+1,y-3,r,vertical(c,y-r,y+r,'#513157','#783961','#e4694c'));
 }
 c.globalAlpha=1;
 for(let i=0;i<7;i++){
  const x=i*23-69,h=(49+99*abs(sin(i*37+1)))*(1+.2*sin(t*5+i*7));
  poly(c,'#ff6436',x-32,17,x*1.55,-h,x+26,17);
  poly(c,'#ffbe47',x-20,18,x*1.4,-h*.71,x+25,18);
 }
 for(let i=0;i<42+q*18;i++){
  const [a,b,r,p]=f.points[i],u=mod(t*(.56+.33*a)+b,1);
  const x=(a-.5)*(50+u*567),y=-4*u*(1-u)*(60+r*142)+50*u;
  c.globalAlpha=sin(PI*u);
  bar(c,x,y,x-(a-.5)*12,y+9-18*u,i%2?'#ff9740':'#ffea88',2+3*r);
 }
 c.globalAlpha=1;oval(c,0,9,92,14,'#ffef91');glow(c,0,6,146,98,'#ffca50');
}
function volcano(f){
 const {c,W,t,d,Y}=f;
 sky(c,W,'#332c60',[.21,'#935478'],[.51,'#ff9467'],[.7,'#ffca75'],'#913e6b');
 const x=W*.62+31*sin(d*.00018),y=276-Y*.14;
 for(let i=0;i<10;i++){
  let u=mod(i*363-t*17-d*.028,W+680)-340,v=46+i*337%338;
  oval(c,u,v,210+i*12,5+i*.6,'#ffc78436');
 }
 ridge(f,450,117,.044,.006,3.1,'#bd6468','#f9976e');
 for(let i=0;i<2;i++){
  const X=W*(i?.96:.133)-50*sin(.00041*d),h=394-44*i-Y*.074;
  poly(c,'#8e4d65',X-490,770,X-39,h,X+44,h+3,X+490,770);
  oval(c,X,h,42,4,'#ffb051');glow(c,X,h-13,112,91,'#ff79489c');
  for(let j=0;j<8;j++){
   const u=mod(t*.17+j/8,1);
   c.globalAlpha=(1-u)*.59;circle(c,X+u*96+sin(u*14+t*.4)*9,h-u*142,14+u*38,'#8f4d67');
  }
  c.globalAlpha=1;
 }
 c.save();c.translate(x,y);eruption(f);
 c.drawImage(cache(f,'rock',1240,580,g=>volcanoRock(g,f.assets)),-620,-32,1240,580);
 c.save();c.clip(f.assets.cone);
 c.lineCap='round';c.setLineDash([22,56,6,90]);c.lineWidth=4;
 c.strokeStyle=vertical(c,0,342,'#fff6a2','#ffe681ad','#ffab5200');
 for(let i=0;i<7;i++){
  c.lineDashOffset=-t*(37+5*i)+63*i;c.stroke(f.assets.flows[i]);
 }
 c.restore();
 glow(c,0,12,168,62,'#fff069a3');c.restore();
 ridge(f,582,91,.124,.007,2,'#713859','#ab4a59','#ff9660');
 rect(c,0,582,W,191,vertical(c,582,750,'#ff734700','#fb8749','#fcad4c'));
 for(let i=0;i<41;i++){
  let u=mod(i*563.7-d*.16-t*27,W+290)-145;
  oval(c,u,635+i*51%118,41+i*2,1.9,'#ffe77d87');
 }
 ridge(f,677,74,.21,.007,4,'#422953','#50224b','#ff8550');
 ridge(f,768,88,.34,.009,1.7,'#282048','#1d1a38','#ad4a59');
 for(let i=0;i<34+f.q*17;i++){
  let [a,b,r,p]=f.points[i],u=mod(b+t*(.08+.13*r),1);
  c.globalAlpha=.82*sin(PI*u);
  let X=mod(a*(W+60)-d*(.09+r*.19)+18*cos(p+t),W+60)-30,v=825-u*770;
  bar(c,X,v,X+2,v-3-6*r,i%4?'#ffcf74':'#49304c',1+3*r);
 }
 c.globalAlpha=1;
}

// Sky: the same altitude samples work in both directions.
function cloud(c,x,y,r){
 c.save();c.translate(x,y);c.scale(r,r);
 path(c,vertical(c,-128,51,'#fff','#fffef5','#c9ebfa'),
  'M-195 22Q-189 -3 -147 0Q-144 -47 -93 -40C-89 -144 39 -154 68 -66Q133 -81 145 -11Q184 -15 201 22Q166 42 -4 42Q-188 42 -195 22Z');
 path(c,'#99ccf13d','M-172 31Q-133 29 -109 7Q-41 26 3 -32Q53 0 92 -33Q104 13 158 8L197 24Q125 53 -172 31');
 oval(c,1,35,185,9,'#b6e0f8');oval(c,-37,40,205,4,'#d0edfa');
 c.restore();
}
function cloudBank(c){
 const rand=seed(491);
 for(let i=0;i<15;i++)cloud(c,180+i*90,158+rand()*42,.39+rand()*.67);
 for(let i=0;i<7;i++)cloud(c,208+i*186,221+rand()*35,.59+rand()*.69);
}
function balloon(c,x,y,s,color){
 c.save();c.translate(x,y);c.scale(s,s);
 bar(c,-11,35,-7,54,'#875458',2);bar(c,11,35,7,54,'#875458',2);
 rect(c,-9,53,18,12,'#964e4e');rect(c,-10,53,20,4,'#fbc676');
 path(c,color,'M-12 39 C-21 24 -53 1 -47 -32 C-41 -81 41 -81 47 -32 C53 1 21 24 12 39Z');
 path(c,'#fff7e0','M-7 39C-38 -1 -31 -60 -6 -66Q-18 -24 -2 39ZM7 39C38 -1 31 -60 6 -66Q18 -24 2 39Z');
 path(c,'#82498136','M-12 39L12 39Q46 3 47 -22Q32 17 -32 14Z');
 c.restore();
}
function fields(c){
 rect(c,0,0,1800,510,vertical(c,0,450,'#9dddad','#79c983','#55bbae'));
 const r=seed(863);
 for(let i=0;i<55;i++){
  let x=r()*1920,y=20+r()*433;
  poly(c,['#ffed86','#55bc84','#a2de71','#d7ec77','#62d39a'][i%5],x,y,x+135,y,x+26,y+61,x-112,y+61);
  if(i%3===1&&(x<343||x>1180))for(let j=0;j<4;j++){
   let X=x+j*22;rect(c,X,y-18,16,18,'#fff6ca');poly(c,'#eb7e5f',X-3,y-18,X+8,y-27,X+18,y-18);
  }
 }
 path(c,'#c8fff4','M610 0Q1295 85 880 146T1050 310Q1210 366 950 510H392Q1120 337 661 297T717 130Q1171 66 554 0Z');
 path(c,'#50c6e3','M600 0Q1272 83 854 145T1015 315Q1170 368 909 510H454Q1150 332 688 292T737 132Q1192 66 567 0Z');
 for(let i=0;i<34;i++){
  const x=r()*1800,y=50+r()*396;
  oval(c,x,y,36,7,'#408f794a');
  for(let j=0;j<4;j++)circle(c,x+j*13-23,y-8-r()*9,12,'#4aaf7e');
 }
}
function ground(f,a){
 const {c,d,W,t}=f;
 c.save();
 const shrink=1-.81*a;
 c.translate(W/2,463+a*571);c.scale(shrink,shrink);c.translate(-W/2,0);
 const old=f.W;f.W=W/shrink;
 c.translate((W-f.W)*.5,0);
 ridge(f,-63,102,.042,.004,4.2,'#8cd1db','#a4e3cc');
 ridge(f,-18,68,.083,.006,2,'#71cbb8','#84c98a');
 repeat(f,cache(f,'meadow',1800,510,fields),1800,510,0,d*.14);
 for(let x=245-mod(d*.146,675);x<f.W+160;x+=675){
  const y=79+24*sin((x+d*.146)*.006);
  poly(c,'#fffdfa',x-5,y-146,x+5,y-146,x+10,y,x-10,y);
  c.save();c.translate(x,y-146);c.rotate(t*.81);
  for(let j=0;j<3;j++){
   c.rotate(TAU/3);poly(c,'#ffffff',-3,0,-9,-29,0,-116,4,-115,4,0);
   poly(c,'#ff9871',-2,-96,0,-116,4,-115,4,-96);
  }
  circle(c,0,0,9,'#88b2ca');c.restore();
 }
 ridge(f,287,92,.27,.006,2.6,'#96d96d','#4bb998','#e7f8ae');
 f.W=old;c.restore();
}
function skyRide(f){
 const {c,W,d,t,a}=f;
 sky(c,W,'#299deb','#8bdeff','#d4f7fc','#fff7e0');
 c.globalAlpha=smooth(.12,1,a);
 sky(c,W,'#061952',[.26,'#1153b2'],[.52,'#239ee9'],[.75,'#a7eeff'],'#fff');
 c.globalAlpha=1;
 const X=W*.685,y=134+69*a;
 glow(c,X,y,497,461,'#e0fdff9c');
 for(let i=0;i<6;i++){
  const x=X+(i-3)*276;
  poly(c,'#fffce811',X,y,x,920,x+141,920);
 }
 ring(c,X,y,129+sin(t*.27)*4,'#ffffff45',2);
 ring(c,X,y,142+sin(t*.27)*5,'#ffffff2e');
 glow(c,X,y,179,179,'#fffdcbec');circle(c,X,y,60,'#fffef1');
 if(a<.68){
  c.globalAlpha=1-smooth(.39,.68,a);
  ground(f,a);
  const haze=clamp(.12+a*.56);
  rect(c,0,284+571*a,W,382,vertical(c,284+571*a,660+571*a,'#d3fff900','rgba(225,255,255,'+haze+')','#edffff00'));
 }
 if(a<.54){
  c.globalAlpha=1-smooth(.1,.54,a);
  for(let i=0;i<6;i++){
   let x=mod(i*643-d*.023-t*9,W+420)-210;
   cloud(c,x,144+(i*67)%197+a*487,.26+i*.044);
  }
  c.globalAlpha=1;
 }
 const bank=cache(f,'bank',1590,340,cloudBank);
 if(a>.54){
  const open=smooth(.54,.84,a);
  c.globalAlpha=open;
  c.save();c.translate(W*.48,468+(1-a)*378);
  const R=max(W*1.16,1630);
  c.beginPath();c.arc(0,R,R,0,TAU);
  line(c,'#8effff26',104);line(c,'#c8ffff42',59);line(c,'#d3ffff99',24);line(c,'#fff',7);
  c.fillStyle=vertical(c,0,375,'#f1fffe',[.21,'#67d8f5'],[.55,'#398cdc'],'#0f57bd');c.fill();c.clip();
  for(let i=0;i<100;i++){
   const [u,v,s]=f.points[i];
   let x=mod(u*(W+400)-d*.026,W+400)-W*.48-200,h=v*341;
   oval(c,x,h,12+91*s,1+h*.013,'#eefeff7a');
  }
  c.restore();c.globalAlpha=1;
  // Sparse cloud islands make the planetary curvature visible through gaps.
  for(let i=0;i<13;i++){
   const [u,v,s]=f.points[i],w=156+s*358;
   const x=mod(u*(W+850)-d*(.02+v*.026)-t*6,W+850)-530;
   const curve=(x+w*.5-W*.48)**2/(2*R);
   const h=479+v*146+curve+(1-a)*378;
   c.save();c.translate(x+w/2,h);c.rotate((x+w*.5-W*.48)/R);
   c.drawImage(bank,-w/2,0,w,25+v*46);c.restore();
  }
  c.globalAlpha=smooth(.54,.72,a);
  for(let i=0;i<2;i++){
   for(let x=-mod(d*(.061+i*.029)+i*731+t*9,1390)-1390;x<W+260;x+=1390){
    c.drawImage(bank,x-72,615+80*i+380*(1-a),1580,149+i*87);
   }
  }
  if(a>.68)dust(f,44,'#fff',0,219,.008);
 }
 for(let i=0;i<3;i++){
  c.globalAlpha=1-smooth(.41,.61,a);
  const x=mod(W*(.21+i*.34)-d*(.032+i*.01)+113,W+226)-113;
  balloon(c,x,189+i*78+a*(732+144*i)+sin(t*.6+i)*13,[1.07,.44,.78][i]*(1-.59*a),['#ff6e58','#ffb029','#ee5998'][i]);
 }
 c.globalAlpha=1;
 // Two offset cloud shelves pass across the camera at different rates.
 for(let i=0;i<2;i++){
  const h=-517-i*451+a*(1664+i*398);
  if(h>H+30||h< -490)continue;
  c.globalAlpha=.88+.11*i;
  for(let x=-mod(d*(.095+i*.081)+647*i+t*18,1640)-3280;x<W+380;x+=1640){
   if(x+1800>0)c.drawImage(bank,x-370,h,2170,461);
  }
 }
 c.globalAlpha=1;
 const mist=sin(PI*smooth(.18,.71,a))**2;
 if(mist>.001){c.globalAlpha=mist*.37;rect(c,0,0,W,H,'#fff');c.globalAlpha=1}
 if(a>.6){
  c.globalAlpha=smooth(.6,.95,a);
  const u=mod(t*.022+.38,1),x=u*(W+810)-236,v=382-234*u;
  const trail=gradient(c.createLinearGradient(x-648,v,x,v),['#ffffff00','#ffffffce']);
  for(let j=0;j<2;j++)bar(c,x-648,v+98+j*16,x,v+j*3,trail,3);
  poly(c,'#fff',x-18,v-2,x+12,v,x-17,v+6,x-7,v,x-20,v-13);
  c.globalAlpha=1;
 }
}

// Polar night
function aurora(c){
 // Long translucent folds with a sharp luminous hem.
 for(let i=0;i<1870;i++){
  const a=TAU*i/1760;
  const y=330+74*sin(a*2)+51*sin(a*3+.9)+34*sin(5*a+.3);
  const h=197+99*(1+cos(a*3)),k=.46+.23*sin(7*a)+.13*sin(a*29)+.07*sin(113*a);
  c.globalAlpha=clamp(k);
  const g=vertical(c,y-h+184,y+184,'#896dff00','#59e4d04d','#47ffb5',[.96,'#75ffd9'],'#72ffef00');
  bar(c,i-108,y-h+184,i,y+184,g,1.6);
 }
 c.globalAlpha=1;
}
function glaciers(c){
 const r=seed(497);
 for(let i=0;i<=18;i++){
  let x=i*106,y=89+r()*167+78*sin(i*.97),w=90+r()*119;
  if(i===0||i===18){y=231;w=139}
  poly(c,'#489ac1',x-w,402,x,y,x+w,402);
  poly(c,'#befaff',x-w,402,x,y,x-8,y+92,x+6,y+131,x-31,y+122);
  poly(c,'#3373a7',x,y,x+w,402,x+24,y+174);
  poly(c,'#72dbed',x-w,402,x-31,y+122,x-12,402);
 }
}
function wall(c){
 const blue=vertical(c,0,560,'#c1ffff','#36bcd5','#1a589d','#202a6a');
 path(c,blue,'M0 67L55 25L134 19L209 102L226 248L288 299L345 306L382 394L496 455L575 575H0Z');
 poly(c,'#edffff',0,67,55,25,134,19,209,102,112,64);
 poly(c,'#4ea6da',112,64,209,102,226,248,288,299,153,251);
 poly(c,'#9ff4ff',112,64,153,251,226,248,142,299);
 poly(c,'#15448180',0,67,72,66,28,338,72,560,0,570);
 poly(c,'#bdfaff76',53,154,112,64,55,341,61,238);
 poly(c,'#3580be',226,248,288,299,345,306,382,394,310,461);
 poly(c,'#acfaf4',226,248,288,299,345,306,294,329);
 poly(c,'#1333797a',92,490,153,251,165,394,267,311,202,557);
 poly(c,'#8bfff872',300,317,355,390,296,358,267,485);
 poly(c,'#99edf8',382,394,496,455,414,439,384,469);
 poly(c,'#19498b',414,439,496,455,575,575,451,575);
}
function ice(f){
 const {c,W,d,t,Y}=f;
 sky(c,W,'#031e49',[.25,'#07567a'],[.52,'#26b3bb'],[.69,'#a4f1ee'],'#3d89c6');
 const x=W*.62+25*cos(.0002*d),y=242-Y*.023;
 dust(f,100+f.q*33,'#eeffff',0,449,.009);
 const curtain=cache(f,'curtain',1760,700,aurora);
 for(let i=0;i<2;i++){
  c.save();c.translate(0,-73+i*82+sin(t*.44+i)*19);
  c.globalAlpha=i?.94:.48;c.scale(1,.89+.09*cos(.33*t+i));
  repeat(f,curtain,1760,700,-184,d*.024+233*i+45*sin(t*.32+i));c.restore();
 }
 glow(c,x,y,283,280,'#befffabc');
 ring(c,x,y,113,'#bcfaff69',1.5);
 circle(c,x,y,90,vertical(c,y-90,y+90,'#fff','#c5fff9','#92deef'));
 for(let i=0;i<5;i++){
  const u=mod(i*283-t*13-d*.03,W+440)-220;
  oval(c,u,263+i*34,196,2+i*.51,'#deffff7c');
 }
 repeat(f,cache(f,'glaciers',1908,402,glaciers),1908,402,205-Y*.054,d*.063);
 rect(c,0,338,W,193,vertical(c,338,531,'#a0fcff00','#87e7f9a3'));
 rect(c,0,528,W,315,vertical(c,528,840,'#9bfbff','#298fc1','#243a83'));
 for(let i=0;i<111;i++){
  const [a,b,s]=f.points[i],v=b*b;
  const X=mod(a*(W+240)-d*(.07+v*.114),W+240)-120;
  const h=531+v*307;
  oval(c,X,h,8+99*s,1+v*5,'#bdfaff77');
  if(i%3===0)oval(c,x+245*(s-.5)*v,h,10+23*s,1.5,'#ffffffbc');
 }
 const cliff=cache(f,'cliff',580,575,wall);
 for(let i=0;i<2;i++){
  c.save();if(i){c.translate(W,0);c.scale(-1,1)}
  const k=min(1.17,W/1430)*(i?.86:1.03);
  const p=-94+54*sin(d*.00052+i*2),bottom=737-Y*.14;
  c.drawImage(cliff,p,bottom-570*k,580*k,575*k);
  oval(c,p+255*k,bottom,330*k,4,'#b7f9ffa8');
  c.restore();
 }
 for(let i=0;i<13;i++){
  const [a,b,s]=f.points[i],X=mod(a*(W+501)-d*(.23+b*.17),W+501)-261;
  const h=707+b*171,w=67+s*129;
  poly(c,'#184b92',X,h,X+w,h-6,X+w-25,h+37,X+29,h+48);
  poly(c,'#7ecef6',X,h,X+w*.34,h-22,X+w*.84,h-25,X+w,h-6,X+w*.4,h+11);
  bar(c,X,h,X+w*.4,h+11,'#d5ffff',3);
 }
 for(let i=0;i<46+28*f.q;i++){
  const [u,v,r,a]=f.points[i];
  let X=mod(u*(W+80)-d*(.08+r*.24)+19*cos(t+a)-t*22,W+80)-40;
  circle(c,X,mod(v*871+t*(11+r*34),871)-15,1+r*2,'#eeffffb8');
 }
}

function space(f){
 if(!f.assets.scene)f.assets.scene=new SpaceWorld();
 const target=f.mode==='LOW'?-1:f.mode==='HIGH'?1:0;
 if(f.gravity==null||f.t<f.last||(f.paused&&f.target!==target))f.gravity=target;
 else if(!f.paused)f.gravity+=(target-f.gravity)*(1-Math.exp(-5*(f.t-f.last)));
 f.last=f.t;f.target=target;
 f.assets.scene.draw(f.c,f.W,H,f.t,f.d,f.Y,f.gravity,f.q);
}
const scenes={ORIGINAL:original,CITY:city,SPACE:space,VOLCANO:volcano,SKY:skyRide,ICE:ice};
const active=new Map();
let buffer,ctx,width=1,height=1,dpr=1,points,pointSeed;
function init(){
 if(!buffer){
  buffer=document.createElement('canvas');
  ctx=buffer.getContext('2d',{alpha:false});
 }
}
function resize(w,h,r=1){width=w;height=h;dpr=r}
function release(f){
 for(const asset of Object.values(f.assets)){
  if(asset instanceof HTMLCanvasElement)asset.width=asset.height=1;
  if(asset instanceof SpaceWorld){
   for(const tile of [asset.sky,asset.ice,asset.lens])if(tile)tile.width=tile.height=1;
  }
 }
}
function dispose(){
 for(const f of active.values())release(f);
 if(buffer)buffer.width=buffer.height=1;
 active.clear();buffer=ctx=points=null;
}
function render(c,s,id,alpha,w,h,q){
 let f=active.get(id);
 if(!f||f.q!==q){
  if(f)release(f);
  f={assets:Object.create(null),q};active.set(id,f);
 }
 f.W=w*H/h;f.c=ctx;f.scale=buffer.height/H;
 f.d=s.cameraX||0;f.Y=max(-210,min(210,s.cameraY||0));f.t=s.time||0;
 f.a=clamp(s.altitude||0);f.mode=s.gravityMode;f.paused=s.paused;f.points=points;
 ctx.save();
 try{
  ctx.setTransform(buffer.width/f.W,0,0,f.scale,0,0);
  scenes[id](f);
 }finally{ctx.restore()}
 c.globalAlpha=alpha;c.drawImage(buffer,0,0,w,h);
}
function valid(n){return Object.hasOwn(scenes,n)}
function drawBackground(c,s){
 init();
 const w=s.width||width,h=s.height||height,q=s.quality==='LOW'?0:s.quality==='MEDIUM'?1:2;
 const pixels=q===0?540000:q===1?1050000:2073600;
 const scale=min(s.dpr||dpr,sqrt(pixels/(w*h)),4096/w,2304/h);
 const bw=max(1,round(w*scale)),bh=max(1,round(h*scale));
 if(buffer.width!==bw||buffer.height!==bh){buffer.width=bw;buffer.height=bh}
 if(!points||pointSeed!==s.seed){
  pointSeed=s.seed;const rand=seed(pointSeed??12345);
  points=Array.from({length:210},()=>[rand(),rand(),rand(),rand()*TAU]);
 }
 const id=valid(s.biome)?s.biome:'ORIGINAL',b=s.nextBiome;
 const u=b!==id&&valid(b)?clamp(s.transition||0):0;
 for(const key of active.keys())if(!(key===id&&u<1||key===b&&u>0)){
  release(active.get(key));active.delete(key);
 }
 // Only blits touch the host context, leaving its current path intact.
 c.save();
 try{
  c.globalCompositeOperation='source-over';if('filter' in c)c.filter='none';c.shadowColor='transparent';
  if(u<1)render(c,s,id,1,w,h,q);
  if(u>0)render(c,s,b,u,w,h,q);
 }finally{c.restore()}
}
function foreground(c,s,id,opacity){
 if(opacity<=0)return;
 const w=s.width||width,h=s.height||height,W=H*w/h,t=s.time||0,d=s.cameraX||0;
 const ice=id==='ICE',lava=id==='VOLCANO',sky=id==='SKY';
 const amount=(ice?26:lava?16:sky?12:7)*(s.quality==='LOW'?.5:1);
 const length=clamp((s.speedKmh||0)/640);
 c.globalAlpha=opacity*(ice?.63:lava?.71:.34);
 c.fillStyle=lava?'#ffcf70':'#ffffff';
 for(let i=0;i<amount;i++){
  const r=mod(i*.634,1);
  const x=mod(i*683.5-d*(.31+.3*r)-41*t,W+251)-140;
  let y=mod(561+i*191.4+t*(lava?-126:ice?50:2)+ (sky?937*(s.altitude||0):0),922)-41;
  if(lava)c.fillRect(x,y,2+r*2,5+6*r);
  else c.fillRect(x,y,2+(ice?73:sky?114:49)*r*length,1+2*r);
 }
}
function drawForeground(c,s){
 const u=s.nextBiome!==s.biome&&valid(s.nextBiome)?clamp(s.transition||0):0;
 c.save();
 try{
  const scale=(s.height||height)/H;c.scale(scale,scale);
  c.globalCompositeOperation='source-over';if('filter' in c)c.filter='none';c.shadowColor='transparent';
  foreground(c,s,s.biome,1-u);if(u)foreground(c,s,s.nextBiome,u);
 }finally{c.restore()}
}
window.ExoWorldArt={init,drawBackground,drawForeground,resize,dispose};
})();
