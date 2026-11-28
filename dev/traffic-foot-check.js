/* The dad on foot against ambient traffic, in the real game (headless Chromium + SwiftShader, driven through window.__ht.step()).
   node dev/traffic-foot-check.js
   Bug it guards: walking up to a traffic car's door shoved the car aside. The dad (collider radius 0.35, the car's collider padded 0.04)
   could stand 0.39 m from the body, but OW.traffic's final guard (trSep) kept the car out of a 0.45 m box round him, so every frame
   he leaned on it the car was moved 0.06 m. Checks:
     1. walking into a stopped traffic car's door (and along its side) for 4 s moves the car < 0.05 m
     2. the player's car driven into a stopped traffic car still shoves it
     3. a moving traffic car still stops short of the dad standing in its lane (and never touches him) */
const {open}=require('./ai-ingame-lib.js');
let fails=0;const ok=(c,msg)=>{if(!c)fails++;console.log((c?'ok   ':'FAIL ')+msg)};
(async()=>{const {b,p,errs}=await open();
try{
await p.evaluate(()=>{const H=window.__ht;H.enterHub();H.HUD.hide('title');H.step(3);H.openBridge&&H.openBridge();H.step(2);
  const O=H.ow,G=O.roads(),OWS=H.OWS;OWS.trafficWant=0;const T=window.__TF={};
  T.clear=()=>{OWS.noTraffic=true;H.step(1);OWS.noTraffic=false};
  T.edges=[];for(const [i,n] of G.nodes.entries())for(const e of n.e){const m=G.nodes[e.to],l=Math.hypot(m.x-n.x,m.z-n.z);T.edges.push({a:i,b:e.to,l})}
  T.lanePt=(a,b,at,side)=>{const A=G.nodes[a],B=G.nodes[b],l=Math.hypot(B.x-A.x,B.z-A.z),ux=(B.x-A.x)/l,uz=(B.z-A.z)/l,s=side==null?1.5:side;return{x:A.x+ux*at-uz*s,z:A.z+uz*at+ux*s,yaw:Math.atan2(-ux,-uz)}};
  T.keysOff=()=>{for(const k in H.keys)H.keys[k]=false};
  T.foot=()=>{if(H.CV)H.exitVan();H.step(1)};
  T.inVan=()=>{if(!H.CV){H.P.pos.copy(H.VAN.pos);H.enterVan()}};
  T.foot();T.clear()});

/* 1. on foot, into the door: a few roads, both sides, straight in and at a slant (sliding along the side) */
const R1=await p.evaluate(()=>{const H=window.__ht,T=__TF,O=H.ow,res=[];const E=T.edges.filter(e=>e.l>=60);
  for(let k=0;k<6;k++){T.clear();T.foot();const e=E[(k*7)%E.length];const t=O.trafficAdd({a:e.a,b:e.b,at:25,spd:0,max:.001,type:['sedan','suv','hatch'][k%3]});
    /* the dad away from the road while it settles */
    H.P.pos.set(t.c.x+40,0,t.c.z+40);H.step(10);
    const c=t.c,f=[-Math.sin(c.yaw),-Math.cos(c.yaw)],side=k%2?1:-1,rx=-f[1]*side,rz=f[0]*side,w=c.stats.wid/2;
    /* a step out from the door, facing it (slanted runs aim a little forward so he slides along the side) */
    const sx=c.x+rx*(w+1.2)+f[0]*.4,sz=c.z+rz*(w+1.2)+f[1]*.4,slant=k>=3?.5:0;
    H.P.pos.set(sx,0,sz);const dx=-rx+f[0]*slant,dz=-rz+f[1]*slant;H.P.yaw=Math.atan2(-dx,-dz);H.P.vault=null;
    const x0=c.x,z0=c.z;let prompt=null,minD=1e9;T.keysOff();H.keys.w=true;
    for(let i=0;i<120;i++){H.P.yaw=Math.atan2(-dx,-dz);H.step(1);minD=Math.min(minD,Math.hypot(H.P.pos.x-c.x,H.P.pos.z-c.z));if(H.prompt)prompt=H.prompt}
    T.keysOff();H.step(15);
    res.push({k,ty:t.ty,slant:!!slant,moved:+Math.hypot(c.x-x0,c.z-z0).toFixed(4),sep:t.sepN|0,minD:+minD.toFixed(2),prompt:prompt&&String(prompt).replace(/<[^>]*>/g,'')})}
  T.clear();return res});
console.log('     on foot: '+JSON.stringify(R1));
const worst=Math.max(...R1.map(r=>r.moved));
ok(worst<.05,'on foot: walking into a stopped traffic car\'s door for 4 s moves it at most '+worst.toFixed(4)+' m over '+R1.length+' runs (limit 0.05)');
ok(R1.every(r=>r.minD<2),'on foot: the dad reached the door every time (closest '+Math.min(...R1.map(r=>r.minD)).toFixed(2)+' m to the car centre)');

/* 2. the player's car still pushes a traffic car */
const R2=await p.evaluate(()=>{const H=window.__ht,T=__TF,O=H.ow;T.clear();T.inVan();const e=H.CV||H.VAN;H.repairCar&&H.repairCar(e,'full');const E=T.edges.filter(e=>e.l>=70)[1];
  const q=T.lanePt(E.a,E.b,12);e.pos.set(q.x,0,q.z);e.yaw=q.yaw;e.spd=0;if(e.car){Object.assign(e.car,{x:q.x,z:q.z,yaw:q.yaw,spd:0,steer:0,vdx:-Math.sin(q.yaw),vdz:-Math.cos(q.yaw)})}H.step(1);
  const t=O.trafficAdd({a:E.a,b:E.b,at:40,spd:0,max:.01,type:'sedan'});H.step(5);const x0=t.c.x,z0=t.c.z;
  T.keysOff();H.keys.w=true;let hit=-1;for(let i=0;i<240;i++){H.step(1);if(hit<0&&O.trafficLog().some(x=>x.ev==='hit'&&x.id===t.id))hit=i;if(hit>=0&&i>hit+3){H.keys.w=false;H.keys[' ']=true}if(hit>=0&&i>hit+60)break}
  T.keysOff();H.step(10);const moved=Math.hypot(t.c.x-x0,t.c.z-z0);H.exitVan();H.step(2);T.clear();return{moved:+moved.toFixed(2),hit}});
console.log('     car push: '+JSON.stringify(R2));
ok(R2.moved>.5,'the player\'s car driven into a stopped traffic car still shoves it '+R2.moved+' m');

/* 3. a moving traffic car stops for the dad standing in its lane */
const R3=await p.evaluate(()=>{const H=window.__ht,T=__TF,O=H.ow,res=[];const E=T.edges.filter(e=>e.l>=60);
  for(let k=0;k<3;k++){T.clear();T.foot();const e=E[(k*5+2)%E.length],X=Math.min(e.l-8,50),q=T.lanePt(e.a,e.b,X);H.P.pos.set(q.x,0,q.z);H.P.yaw=q.yaw;H.step(1);
    const v=[8,10,12][k],t=O.trafficAdd({a:e.a,b:e.b,at:Math.max(0,X-40),spd:v,max:v,type:'sedan'});let minG=1e9,still=0,rest=null;
    for(let i=0;i<30*10;i++){H.step(1);const B=O.trafficBox(t),f=[B.fx,B.fz],dx=H.P.pos.x-B.x,dz=H.P.pos.z-B.z,a=Math.abs(dx*f[0]+dz*f[1])-B.hl,l=Math.abs(-dx*f[1]+dz*f[0])-B.hw,g=Math.max(a,l);
      minG=Math.min(minG,g);still=Math.abs(t.c.spd)<.15?still+1:0;if(still>=10&&rest==null)rest=g}
    res.push({v,stopped:rest!=null,gap:rest==null?null:+rest.toFixed(2),minGap:+minG.toFixed(2)})}
  T.clear();return res});
console.log('     stop for him: '+JSON.stringify(R3));
ok(R3.every(r=>r.stopped&&r.gap>1.5&&r.minGap>.5),'a moving traffic car (8-12 m/s) stops short of the dad in its lane: gaps '+R3.map(r=>r.gap).join(', ')+' m, closest '+Math.min(...R3.map(r=>r.minGap)).toFixed(2)+' m');

ok(!errs.length,'no page errors'+(errs.length?': '+errs.slice(0,3).join(' | '):''));
}finally{await b.close()}
console.log(fails?fails+' FAILED':'all ok');process.exit(fails?1:0)})().catch(e=>{console.error(e);process.exit(2)});
