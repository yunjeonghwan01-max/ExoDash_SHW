// Optional LAB 05/06 adapter. Install once, after LAB.Bus.
window.installRacerArt=function(bus,art=window.ExoRacerArt){
 if(!bus||!art)return null;
 const bridge={
  enabled:true,
  begin(t,q){return safe(()=>art.frame(t,q))},
  reset(){return safe(()=>art.reset())},
  body(c,r,rr,path,lift,visible,env){
   return safe(()=>{art.watch(r,visible);art.drawRacer(c,r,rr,path,lift,env)});
  },
  coins(c,race,vb,rr){
   return safe(()=>{
    const C=race.coins,L=C.list;
    for(let i=C.index(vb.l-40);i<L.length&&L[i].x<vb.r+40;i++){
     const item=L[i];
     if(!item.t?.has(race.player.id))art.coin(c,item.x,item.y,rr);
    }
    art.effects(c,rr);
   });
  }
 };
 function safe(fn){
  if(!bridge.enabled)return false;
  try{fn();return true}
  catch(error){bridge.enabled=false;console.warn('Racer Art V2 disabled',error);return false}
 }
 function on(key,fn){bus.on(key,(...args)=>safe(()=>fn(...args)))}
 const act=(r,key)=>art.react(r.id,key);
 on('jump',r=>{act(r,'jump');art.impulse(r.id,'jump')});
 on('bump',(a,b,kmh)=>{for(const r of [a,b])art.impulse(r.id,'bump',Math.min(.85,.35+kmh*.003))});
 on('crater',r=>act(r,'jump'));
 on('pad',r=>act(r,'boost'));
 on('land',(r,q)=>{art.impulse(r.id,q==='perfect'?'perfect':'land');if(q==='perfect')act(r,'perfect')});
 on('pass',(a,b)=>{act(a,'pass');act(b,'passed')});
 on('crash',(w,l)=>{act(w,'win');act(l,'lose');art.impulse(w.id,'win');art.impulse(l.id,'lose',1.35)});
 on('spawn',r=>act(r,'return'));
 on('finish',r=>act(r,r.state==='out'?'out':'finish'));
 on('coin',(r,item)=>{if(r.isPlayer)art.pickup(r,item)});
 on('steal',(w,l,n)=>{if(n>0)art.steal(w,l,n)});
 return bridge;
};
