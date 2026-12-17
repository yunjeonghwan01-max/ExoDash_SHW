// ExoDASH Racer Art V1 • world coordinates • no simulation or clock ownership
window.ExoRacerArt=(()=>{
'use strict';
const {sin,cos,PI,min,max,abs,exp}=Math, tau=2*PI;
const clamp=x=>max(0,min(1,x));
// hold, priority, gaze x/y, eye length, inward cant, arch, thickness, roll
const poses={
 run:[0,0,.21,-.06,.38,0,0,.215,0],
 jump:[.44,2,.17,-.25,.44,0,0,.218,-.1],
 fall:[.35,2,.16,.22,.51,0,0,.25,.1],
 boost:[.44,3,.31,-.03,.24,.55,0,.205,-.09],
 perfect:[.65,4,.15,-.08,.04,0,.235,.175,0],
 near:[.53,2,-.28,-.06,.36,0,0,.218,-.17],
 pass:[.6,4,-.26,-.09,.045,0,.21,.177,-.13],
 passed:[.59,4,.29,-.02,.33,-.42,0,.21,.17],
 attack:[.49,5,.31,-.045,.245,.94,0,.199,0],
 danger:[.44,5,-.28,-.13,.46,-.14,0,.26,-.18],
 win:[.82,7,.2,-.08,.03,0,.25,.18,-.14],
 lose:[.59,7,-.08,.04,.22,1.31,0,.16,.21],
 stun:[.68,6,.02,.13,.21,-1.39,0,.145,-.18],
 return:[.52,5,.15,-.14,.45,.11,0,.23,-.11],
 finish:[1.3,8,.11,-.13,.03,0,.26,.18,0],
 out:[1.5,9,.02,.19,.24,-1.18,0,.155,.05],
 blink:[.17,3,.19,-.04,.23,1.55,0,.1,0]
};
let time=0,quality=2,faces=new Map(),sprites=[],pool=[],cursor=0;
function reset(){time=cursor=0;faces.clear();pool.length=0;sprites.length=0}
function face(id){
 let m=faces.get(id);
 if(!m){
  let h=71;for(const ch of String(id))h=(h*31+ch.charCodeAt(0))>>>0;
  const seed=(h*.61803399)%1;
  m={seed,pose:'run',until:-1,last:-1,at:-1,eyes:poses.run.slice(),look:0,scan:0,combo:0,pick:-1};
  if(faces.size>=64)faces.delete(faces.keys().next().value);
  faces.set(id,m);
 }
 return m;
}
function react(id,name,look=0){
 const m=face(id),p=Object.hasOwn(poses,name)&&poses[name];
 if(!p||time<m.until&&(poses[m.pose][1]>p[1]||m.pose===name))return;
 m.at=time;m.pose=name;m.until=time+p[0];m.look=look;
}
function frame(t,q='HIGH'){
 if(t<time)reset();
 time=t;quality=q==='LOW'?0:q==='MEDIUM'?1:2;
}
function disk(x,y,r){const p=new Path2D();p.arc(x,y,r,0,tau);return p}
function drawRacer(c,r,radius=26,shape=null,lift=0){
 if(radius<=0)return;
 const m=face(r.id),t=time,dt=m.last<0?.02:max(0,t-m.last);m.last=t;
 let name=t<m.until?m.pose:'run';
 if(r.expression&&Object.hasOwn(poses,r.expression))name=r.expression;
 else if(r.state==='out'&&name!=='lose')name='out';
 else if(name==='run'){
  if(r.state==='derail'||r.stunT>0||r.fx?.stun)name='stun';
  else if(r.state==='recover')name='return';
  else if(r.grounded===false)name=r.vy>320?'fall':'jump';
  else if(r.boostT>0)name='boost';
 }
 const p=poses[name],v=m.eyes,k=1-exp(-dt*(name==='run'?12:26));
 for(let i=2;i<=8;i++)v[i]+=((i===2&&t<m.until&&m.look?m.look:p[i])-v[i])*k;
 const blink=(t+m.seed*4.8)%(2.94+m.seed*2);
 const shut=name==='blink'?sin(PI*clamp((t-m.at)/.17)):p[1]<3?max(0,1-abs(blink-.09)/.083):0;
 const phase=max(0,t-m.at),bounce=sin(phase*22)*exp(-phase*7);
 const squash=(name==='perfect'||name==='lose'?-.19:name==='win'||name==='jump'?.095:0)*bounce;
 const hue=r.hue??326,y=r.y+lift;
 c.save();
 try{
  c.globalCompositeOperation='source-over';c.setLineDash([]);
  if(!shape){
   c.translate(r.x,y);c.scale(1-squash,1+squash);c.translate(-r.x,-y);
  }
  const body=shape||disk(r.x,y,radius);
  const color=l=>'hsl('+hue+',88%,'+l+'%)';
  if(quality){
   const g=c.createRadialGradient(r.x-radius*.31,y-radius*.46,0,r.x,y,radius*1.08);
   const bright=hue>44&&hue<185;
   g.addColorStop(0,color(bright?46:64));g.addColorStop(.71,color(bright?38:53));g.addColorStop(1,color(bright?29:43));c.fillStyle=g;
  }else c.fillStyle=color(hue>44&&hue<185?37:50);
  c.fill(body);
  if(r.isPlayer){c.strokeStyle='#fff';c.lineWidth=radius*.23;c.stroke(body)}
  c.strokeStyle='hsl('+hue+',72%,24%)';c.lineWidth=.079*radius;c.stroke(body);
  c.clip(body);c.translate(r.x,y);c.scale(radius,radius);
  c.translate(v[2],v[3]+.021*sin(t*3+7*m.seed));c.rotate(v[8]);
  c.strokeStyle='white';c.lineCap='round';c.lineJoin='round';
  for(let side=-1;side<=1;side+=2){
   const x=side*(.241+.24*v[6]),theta=side*v[5],arch=v[6]*(1-shut);
   const dx=sin(theta)*v[4]*.5,dy=cos(theta)*v[4]*.5;
   const eye=new Path2D();
   eye.moveTo(x+dx-arch*.59-shut*.115,(-dy+arch*.55)*(1-shut));
   eye.quadraticCurveTo(x,-arch*1.13,x-dx+arch*.59+shut*.115,(dy+arch*.55)*(1-shut));
   c.lineWidth=v[7]*(1-.51*shut)*(1-side*v[2]*.23);c.stroke(eye);
  }
 }finally{c.restore()}
}
function watch(r,list){
 const m=face(r.id);
 if(time<m.scan||time<m.until||r.state==='out')return;
 let other,dist=230;
 for(const o of list){
  if(o===r||o.state==='out'||o.fx?.stealth)continue;
  const d=Math.hypot(o.x-r.x,o.y-r.y);if(d<dist){other=o;dist=d}
 }
 if(!other)return;
 const behind=other.x<r.x,dv=other.vx-r.vx;
 react(r.id,behind&&dv>220?'danger':!behind&&dv< -220&&r.boostT>0?'attack':'near',behind?-.29:.29);
 m.scan=time+1.42+m.seed*.61;
}
// Coin dies are pre-rendered once per shine phase.
function mint(n,size){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
 const c=canvas.getContext('2d');c.scale(size/128,size/128);c.translate(64,64);
 function paint(r,y,col){c.fillStyle=col;c.fill(disk(0,y,r))}
 function grad(a,b){const g=c.createLinearGradient(-21,-45,20,47);g.addColorStop(0,a);g.addColorStop(1,b);return g}
 paint(63,0,'#542038');paint(55,0,'#d25109');paint(54,-3,grad('#ffffaf','#ffb507'));
 paint(43,-2,'#b95008');paint(40,1,grad('#ff9100','#ffcf08'));
 c.save();c.clip(disk(0,-3,53));c.rotate(.45);
 c.fillStyle='#fffbb478';c.fillRect(n*17-93,-88,15,176);c.fillRect(n*17-72,-88,5,176);c.restore();
 const star=new Path2D('M0 -34 Q7 -10 29 -3 Q7 4 0 29 Q-7 4 -29 -3 Q-7 -10 0 -34Z');
 c.translate(0,4);c.fillStyle='#d86400';c.fill(star);c.translate(0,-5);c.fillStyle='#ffffd6';c.fill(star);
 return canvas;
}
function coin(c,x,y,r=14,phase=x*.008){
 const u=time*3.3+phase,w=r*(1-.24*Math.pow(.5+.5*cos(u),5));
 const n=quality?Math.floor(((u%tau+tau)%tau)*2.7):0;
 const small=r<=25,key=n+(small?20:0);
 c.drawImage(sprites[key]||(sprites[key]=mint(n,small?36:320)),x-w,y-r,w*2,r*2);
}
function effect(owner,x,y,i,n){
 const j=cursor++%64,e=pool[j]||(pool[j]={});
 e.owner=owner;e.x=x;e.y=y;e.at=time;e.i=i;e.n=n;e.vx=owner.vx||0;
}
function pickup(r,item){
 const m=face(r.id);
 m.combo=time-m.pick<.65?m.combo+1:1;m.pick=time;
 effect(r,item.x,item.y,m.combo,0);return m.combo;
}
function steal(w,l,count){
 const n=min(count,quality===0?6:16);
 for(let i=0;i<n;i++)effect(w,l.x,l.y,i,n);
}
function effects(c,r=14){
 const alpha=c.globalAlpha;c.save();
 try{
  for(const e of pool){
   const o=e.owner;if(!o)continue;
   const a=time-e.at,i=e.i,n=e.n;
   const delay=n?.17+.021*i:0,span=n?.32:.125;
   const u=clamp((a-delay)/span),b=a-delay-span;
   if(b>.24){e.owner=null;continue}
   const angle=2.4*i;
   if(b<0){
    const fan=n?sin(min(1,a/delay)*1.57):0;
    const X=e.x+e.vx*a+fan*cos(angle)*(88+i*4),Y=e.y-fan*(114+78*sin(angle));
    const k=u*u;
    const x=X+(o.x-X)*k,y=Y+(o.y-Y)*k-32*sin(PI*u);
    if(n&&quality&&u>.1){
     const trail=new Path2D(),tail=max(0,u-.12);
     trail.moveTo(X+(o.x-X)*tail*tail,Y+(o.y-Y)*tail*tail-32*sin(PI*tail));
     trail.lineTo(x,y);c.strokeStyle='#ffe564';c.globalAlpha=alpha*.7;c.lineWidth=4;c.stroke(trail);
    }
    c.globalAlpha=alpha;coin(c,x,y,r*(1-.56*k),i+9*a);
   }else{
    const p=b/.24;c.globalAlpha=alpha*(1-p)*(n?.55:1);
    const ray=new Path2D(),N=quality===0?3:6;
    for(let j=0;j<N;j++){
     const th=angle+j*tau/N,dx=cos(th),dy=sin(th),d=27+p*(23+4*(i%4));
     ray.moveTo(o.x+dx*d,o.y+dy*d);ray.lineTo(o.x+dx*(d+13),o.y+dy*(d+13));
    }
    c.strokeStyle='#ed7900';c.lineWidth=5;c.stroke(ray);c.strokeStyle='#fff680';c.lineWidth=3;c.stroke(ray);
   }
  }
 }finally{c.restore()}
}
return {frame,reset,drawRacer,react,watch,coin,effects,pickup,steal};
})();
