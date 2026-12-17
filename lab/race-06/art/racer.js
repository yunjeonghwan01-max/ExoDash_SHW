// ExoDASH Racer Art V2 • world coordinates • no simulation or clock ownership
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
// Contact frame: u follows the terrain tangent, v points into the road.
// Each racer integrates a bounded stride clock independently of world position.
const settings={enabled:true,strength:1,rhythm:1};
function configure(opt={}){
 if(opt.enabled!=null)settings.enabled=!!opt.enabled;
 if(Number.isFinite(opt.strength))settings.strength=min(1.5,max(0,opt.strength));
 if(Number.isFinite(opt.rhythm))settings.rhythm=min(1.6,max(.4,opt.rhythm));
}
function impulse(id,kind,power=1){
 const m=face(id);
 m.hit=kind;m.impact=time;m.power=min(1.35,max(.1,power));
}
const N=36,ux=[],uy=[];
for(let i=0;i<N;i++){ux.push(cos(i*tau/N));uy.push(sin(i*tau/N))}
function locomote(c,r,m,R,y,dt,env){
 const ground=r.grounded!==false&&r.state!=='derail'&&r.state!=='out';
 const vx=r.vx||0,vy=r.vy||0;
 const speed=max(0,env?.speedKmh??r.kmh??Math.hypot(vx,vy)*.12);
 const ice=(env?.biome??r.biome)==='ICE';
 const slope=env?.slope??((r.ty||0)/max(.001,r.tx||1));
 const theta=Math.atan(slope),C=cos(theta),S=sin(theta);
 const fresh=m.phase==null||dt>.3;
 if(fresh){
  m.phase=m.seed*tau;m.speed=speed;m.g=+ground;m.ice=+ice;m.force=0;
  m.prevGround=ground;m.vy=vy;m.points=new Float32Array(N*2);
 }
 if(m.prevGround!==ground&&time-(m.impact??-2)>.07)
  impulse(r.id,ground?'land':'jump',ground?.52+abs(m.vy)*.0006:1);
 m.prevGround=ground;m.vy=vy;
 const h=min(dt,.08),soft=1-exp(-h*14);
 m.g+=(+ground-m.g)*(1-exp(-h*18));m.ice+=(+ice-m.ice)*(1-exp(-h*9));
 m.force+=(max(-1,min(1,(speed-m.speed)/66))-m.force)*soft;
 m.speed+=(speed-m.speed)*(1-exp(-h*8));
 const v=m.speed,fast=clamp(v/530),active=clamp(v/56),skate=m.ice;
 const hz=min(3.65,(.92+2.54*(1-exp(-v/169)))*settings.rhythm);
 m.phase=(m.phase+tau*h*hz*active*(1-.6*skate))%tau;
 const a=m.phase,drive=active*m.g*(1-.92*skate)*(1-.91*fast**2);
 const age=time-(m.impact??-5),hit=m.hit;
 const spring=(age<.7?exp(-age*8)*sin(25*age):0)*(m.power||1);
 const landing=hit==='land'||hit==='perfect';
 const load=landing?spring:hit==='jump'?-.72*spring:0;
 const kick=(hit==='perfect'?1:hit==='win'?.7:0)*max(0,sin(PI*clamp((age-.05)/.34)));
 const shock=hit==='bump'||hit==='lose'?spring:0;
 const force=m.force+kick*.66;
 const push=drive*(.96-.22*S);
 const amplitude=settings.strength;
 const press=min(.23,max(-.115,amplitude*(push*(.062+.091*cos(a))+.105*fast*m.g+.26*load-.05*kick+.09*shock)));
 const stretch=min(.25,max(-.12,.71*press+amplitude*(.048*fast+.047*push*sin(a)+.048*force-.16*shock)));
 const sweep=amplitude*(.146*fast+.128*push*sin(a-.55)+.128*force-.15*shock);
 const fly=(1-m.g)*min(.15,Math.hypot(vx,vy)*.000069)*amplitude;
 const dir=Math.atan2(vy,abs(vx)+.01)-theta,ax=cos(dir),ay=sin(dir);
 const pts=m.points,J=r.jelly,T=env?.terrain;
 const edge=(r.isPlayer?.112:.04),gap=1-edge;
 for(let i=0;i<N;i++){
  const u=ux[i],b=uy[i];
  // Front stretches first. The same compression travels towards the heel.
  const wave=push*.105*amplitude*sin(a-1.7*(1-u)-.85*b);
  const jelly=J?.r?.length?max(-.055,min(.055,((J.r[Math.floor(i*J.r.length/N)]||1)-1)*.36)):0;
  const j=u*ax+b*ay;
  let x=u*(1+stretch+jelly)+sweep*(.3-u*u)-.075*push*b*sin(a)*amplitude+wave*u+fly*(2*j*ax-u);
  let z=b*(1-press+jelly)+press*.78+wave*(1-b*b)+fly*(2*j*ay-b);
  // Move the contact patch from the leading edge to the heel, never lift it.
  if(ground){
   z+=max(0,b)**3*(.044+.045*active+.06*push*cos(a)+.05*push*u*sin(a));
   z=min(gap,z);
   if(i===N/4){z=gap;x=0}
  }
  x=max(-1.31,min(1.25,x));z=max(-1.22,min(1.21,z));
  const X=r.x+R*(x*C-z*S),Y=y+R*(x*S+z*C);
  pts[i*2]=X;pts[i*2+1]=ground&&T?min(Y,T.heightAt(X)-R*edge):Y;
 }
 const path=new Path2D();
 path.moveTo((pts[0]+pts[2*N-2])/2,(pts[1]+pts[2*N-1])/2);
 for(let i=0;i<N*2;i+=2){
  const k=(i+2)%(2*N);
  path.quadraticCurveTo(pts[i],pts[i+1],(pts[i]+pts[k])*.5,(pts[i+1]+pts[k+1])*.5);
 }
 path.closePath();
 const bob=.69*press,lag=max(-.11,min(.095,.034*push*sin(a-.8)-.071*force+.085*shock))*amplitude;
 m.fx=lag*C-bob*S;m.fy=lag*S+bob*C;m.roll=theta*.29*m.g+.043*push*sin(a);
 if(ground&&active>.02&&amplitude>0){
  c.save();c.translate(r.x,y);c.rotate(theta);c.scale(R,R);
  const alpha=c.globalAlpha,slide=skate>.5;
  c.lineCap='round';c.globalAlpha=alpha*active*(slide?.61:.45)*min(1,amplitude);
  const smear=new Path2D();smear.moveTo(-.18,.954);
  smear.quadraticCurveTo(-.62,1,-.76-fast*.96-skate*1.18-kick*.3,.925);
  c.strokeStyle=slide?'#d2ffff':'hsl('+r.hue+',85%,61%)';c.lineWidth=slide?.055:.103;c.stroke(smear);
  if(!slide&&quality&&fast<.98){
   const n=r.isPlayer&&quality===2?3:2;
   for(let i=0;i<n;i++){
    const ph=(a/tau+1.88-i*.067)%1,life=ph/.51;
    if(life>=1)continue;
    c.globalAlpha=alpha*min(1,amplitude)*active*(.53+.24*fast)*sin(life*PI);
    const q=-.49-life*(1.2+fast+i*.21),z=.925-(.21+.13*i)*sin(life*2.5);
    const p=new Path2D();p.moveTo(q,z);p.lineTo(q-.1-fast*.19,z-.035);
    c.strokeStyle='#fff';c.lineWidth=.065;c.stroke(p);
   }
  }
  c.restore();
 }
 return path;
}
function drawRacer(c,r,radius=26,shape=null,lift=0,env=null){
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
  const elastic=settings.enabled&&settings.strength>0&&(r.grounded!=null||r.vx!=null||env!=null);
  if(elastic)shape=locomote(c,r,m,radius,y,dt,env);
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
  if(elastic){c.translate(m.fx,m.fy);c.rotate(m.roll)}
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
return {frame,reset,configure,impulse,drawRacer,react,watch,coin,effects,pickup,steal};
})();
