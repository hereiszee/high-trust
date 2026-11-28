/* Going home lands the dad on the ground at home (owner's playtest: "WHEN I GO HOME IT GLITCHES AND I'm IN THE SKY").
   node dev/home-arrival-check.js [--shots]
   For each prior state (fresh, after a flight and a landing, after an eject and the parachute landing by the van, under the open
   canopy by the van, after crashing the jet on the base and off it, after the tank, at the drag strip, in the van, with a tow rig on,
   mid-job, and after reloading a save made under the canopy / after the tank) it goes home every way the game has:
     ft    the map's fast travel to Home (on foot by the van, or in it; the van is brought within 30 m when it is far away)
     door  walking up to the front door and going in (enterHome), then back out of the front door (exitHome)
     hub   the end-of-job return (enterHub: the dad at home)
   and records the dad's y, the camera's y and the ground height at home right after the arrival and 3 s later. A failure is any arrival
   where the dad or the camera is not on the ground at home (in the air, falling, at flight height, on a roof, under the map), or the
   van went home without him. A refused fast travel is fine as long as nothing moved, and the same state then gets home after the landing.
   Fails on console errors. --shots writes docs/screenshots/home-arrival/*.jpg. */
const {open}=require('./ai-ingame-lib.js'),fs=require('fs'),path=require('path');
const SHOTS=process.argv.includes('--shots'),OUT=path.join(__dirname,'../docs/screenshots/home-arrival');if(SHOTS)fs.mkdirSync(OUT,{recursive:true});
let fails=0;const rows=[];const ok=(c,m)=>{console.log((c?'  ok   ':'  FAIL ')+m);if(!c)fails++};
(async()=>{let {b,p,errs}=await open({viewport:{width:1280,height:720}});const ev=(f,a)=>p.evaluate(f,a);
  const step=n=>ev(n=>{const H=window.__ht;for(let i=0;i<n;i+=6){H.step(Math.min(6,n-i));H.ow.update(H.camera)}},n);
  const fresh=()=>ev(()=>{try{localStorage.removeItem('ht-save')}catch(_){}const H=window.__ht;H.HUD.hide('title');H.enterHub();H.step(3)});
  const HOME=await (async()=>{await fresh();return ev(()=>{const a=HT.Jobs.api,W=a.WORLD;return{place:W.places.home,door:{x:W.doors.home.x,z:W.doors.home.z},start:{x:window.__ht.L.start.x,z:window.__ht.L.start.z}}})})();
  /* ---- prior states ---- */
  const parkVan=(x,z,yaw)=>ev(([x,z,yaw])=>{const H=window.__ht,a=HT.Jobs.api,V=H.VAN;if(H.CV)H.exitVehicle();V.pos.set(x,0,z);V.yaw=yaw||0;a.owStopCar(V);a.syncCar(V);H.step(1)},[x,z,yaw]);
  const toJet=async()=>{await ev(()=>{const H=window.__ht,d=HT.Base.def();H.P.pos.set(d.jet.x,0,d.jet.z-4.6);H.step(4)});await p.keyboard.press('e');await step(4)};
  const air=(x,y,z,o)=>ev(([x,y,z,o])=>{const F=HT.Jet.F;F.air=true;F.gear=o.gear?1:0;F.gearK=o.gear?1:0;F.spd=o.spd;F.thr=o.thr;F.vs=o.vs||0;F.pos.set(x,y,z);window.__ht.step(2)},[x,y,z,o]);
  const eject=async()=>{await p.keyboard.press('e');await step(2);await p.keyboard.press('e');await step(10)};
  const chuteDown=async()=>{for(let i=0;i<300;i++){if(!(await ev(()=>!!HT.Jet.F.chute)))return true;await step(6)}return false};
  const apron=()=>parkVan(240,214,Math.PI/2);
  const S={
    fresh:async()=>{},
    flownLanded:async()=>{await apron();await toJet();for(let i=0;i<10;i++)await p.keyboard.press('w');await step(30);
      await air(150,60,221,{gear:1,spd:60,thr:.8});await step(30);/* up and flying */
      await air(120,.3,221,{gear:1,spd:40,thr:0,vs:-.5});await step(10);for(let i=0;i<10;i++)await p.keyboard.press('s');
      for(let i=0;i<60;i++){const j=await ev(()=>HT.Jet.state());if(!j.air&&j.spd<1)break;await step(6)}await p.keyboard.press('e');await step(6)},
    ejectedLanded:async()=>{await apron();await toJet();await air(200,140,215,{spd:60,thr:.6});await eject();await chuteDown()},
    chuteOpen:async()=>{await apron();await toJet();await air(200,140,215,{spd:60,thr:.6});await eject();
      for(let i=0;i<400;i++){const s=await ev(()=>{const H=window.__ht,c=HT.Jet.F.chute;return{c:!!c,open:!!(c&&c.open),d:Math.hypot(H.P.pos.x-H.VAN.pos.x,H.P.pos.z-H.VAN.pos.z)}});
        if(!s.c||s.open&&s.d<28)break;await step(2)}},
    crashBase:async()=>{await apron();await toJet();await air(180,.02,215,{spd:40,thr:.5,vs:-12});await step(10);ok(await ev(()=>!!HT.Jet.F.chute||!window.__ht.CV),'crashed on the base (gear up, into the ground)');await chuteDown()},
    crashOff:async()=>{await apron();await toJet();await air(60,.02,40,{spd:40,thr:.5,vs:-12});await step(10);ok(await ev(()=>!!HT.Jet.F.chute||!window.__ht.CV),'crashed off the base, over Maple Heights');await chuteDown()},
    tank:async()=>{await ev(()=>{const H=window.__ht,d=HT.Base.def();H.P.pos.set(d.tank.x+2.6,0,d.tank.z);H.step(4)});await p.keyboard.press('e');await step(4);
      await p.keyboard.down('w');await step(60);await p.keyboard.up('w');await step(30);await p.keyboard.press('e');await step(6);await ev(()=>{const H=window.__ht;if(H.CV)H.exitVehicle();H.step(2)})},
    dragstrip:async()=>{await parkVan(276,292,Math.PI/2);await ev(()=>{const H=window.__ht;H.P.pos.set(276,0,294.5);H.step(3)});await p.keyboard.press('e');await step(4);
      await p.keyboard.down('w');await step(45);await p.keyboard.up('w');await p.keyboard.down('s');await step(40);await p.keyboard.up('s');await step(10)},
    inVan:async()=>{await parkVan(120,15,-Math.PI/2);await ev(()=>{const H=window.__ht;H.enterVehicle(H.VAN);H.step(3)})},
    towRig:async()=>{await parkVan(120,15,-Math.PI/2);await ev(()=>{const H=window.__ht,V=H.VAN;H.enterVehicle(V);const c=H.vehicles.find(q=>q!==V&&q.owner==='neighbour');
      if(c&&HT.Tow){HT.Tow.lend(true);const fx=-Math.sin(V.yaw),fz=-Math.cos(V.yaw);c.pos.set(V.pos.x-fx*6.5,0,V.pos.z-fz*6.5);c.yaw=V.yaw;HT.Jobs.api.syncCar(c);try{HT.Tow.attach(V,c,{quiet:true})}catch(e){}}H.step(3)})},
    midJob:async()=>{await parkVan(120,15,-Math.PI/2);await ev(()=>{const H=window.__ht;H.setJob(0);H.P.pos.set(124,0,15);H.step(3)})},
  };
  /* ---- the readings: right after the arrival and 3 s later ---- */
  const read=()=>ev(()=>{const H=window.__ht,P=H.P,c=H.camera;H.draw();const gnd=H.support(P.pos.x,P.pos.z,P.pos.y+.05).y,J=HT.Jet.F;
    return{mode:H.mode,x:P.pos.x,z:P.pos.z,y:P.pos.y,vy:P.vy,onG:P.onGround,camY:c.position.y,camX:c.position.x,camZ:c.position.z,gnd:H.support(c.position.x,c.position.z,0).y,pg:gnd,
      dudeY:P.dude&&P.dude.root.visible?P.dude.root.position.y:null,cv:H.CV?H.CV.type:null,van:{x:H.VAN.pos.x,z:H.VAN.pos.z},chute:!!J.chute,fly:!!J.fly,jetOn:!!J.on}});
  const fmt=r=>'y '+r.y.toFixed(2)+' cam.y '+r.camY.toFixed(2)+' ground '+r.pg.toFixed(2)+(r.cv?' in '+r.cv:' on foot')+(r.chute?' CHUTE':'')+(r.fly?' FLY':'');
  /* on the ground at home: near the target, feet on the ground, no fall, camera above the ground and below a sane height, near the dad */
  const judge=(r,tgt,rad)=>{const bad=[];const d=Math.hypot(r.x-tgt.x,r.z-tgt.z);if(r.mode==='hub'&&d>rad)bad.push('dad '+d.toFixed(0)+' m from home');
    if(r.cv&&Math.hypot(r.van.x-r.x,r.van.z-r.z)>6)bad.push('in the van but '+Math.hypot(r.van.x-r.x,r.van.z-r.z).toFixed(0)+' m from it');
    if(Math.abs(r.y-r.pg)>.3)bad.push('feet '+(r.y-r.pg).toFixed(2)+' m off the ground');if(!r.onG||Math.abs(r.vy)>.01)bad.push('falling (vy '+r.vy.toFixed(2)+')');
    if(r.dudeY!=null&&Math.abs(r.dudeY-r.pg)>.6)bad.push('body at y '+r.dudeY.toFixed(2));
    const cy=r.camY-Math.min(r.gnd,r.pg);if(cy<.3||cy>(r.mode==='home'?3:7.5))bad.push('camera '+cy.toFixed(2)+' m up');
    if(Math.hypot(r.camX-r.x,r.camZ-r.z)>16)bad.push('camera '+Math.hypot(r.camX-r.x,r.camZ-r.z).toFixed(0)+' m from the dad');
    if(r.chute||r.fly||r.jetOn)bad.push('flight state left (chute '+r.chute+', fly '+r.fly+', jet '+r.jetOn+')');return bad};
  const measure=async(tag,tgt,rad)=>{const r0=await read();await step(90);const r1=await read();const bad=[...judge(r0,tgt,rad).map(s=>'arrival: '+s),...judge(r1,tgt,rad).map(s=>'+3 s: '+s)];
    rows.push(tag.padEnd(34)+' | '+fmt(r0)+' | +3s '+fmt(r1));ok(!bad.length,tag+': '+(bad.length?bad.join('; '):fmt(r0)+' -> '+fmt(r1)));
    if(SHOTS||bad.length){const f=tag.replace(/[^a-z0-9]+/gi,'-')+'.jpg';await ev(()=>window.__ht.draw());if(SHOTS)await p.screenshot({path:path.join(OUT,f),type:'jpeg',quality:80})}return!bad.length};
  /* ---- the ways home ---- */
  const fastTravel=async(tag,o)=>{const pre=await ev(()=>{const H=window.__ht;return{x:H.P.pos.x,z:H.P.pos.z,v:{x:H.VAN.pos.x,z:H.VAN.pos.z},cv:!!H.CV,chute:!!HT.Jet.F.chute}});
    if(!pre.cv&&!o.inCar&&Math.hypot(pre.x-pre.v.x,pre.z-pre.v.z)>=30&&!pre.chute){await parkVan(pre.x+4,pre.z,0);await ev(()=>{const H=window.__ht;H.P.pos.set(H.VAN.pos.x-3,0,H.VAN.pos.z);H.step(1)})}
    const go=await ev(()=>HT.Roam.fastTravel('home'));
    if(!go){const r=await ev(()=>{const H=window.__ht;return{x:H.P.pos.x,z:H.P.pos.z,v:{x:H.VAN.pos.x,z:H.VAN.pos.z}}});await p.waitForTimeout(500);const r2=await ev(()=>{const H=window.__ht;return{v:{x:H.VAN.pos.x,z:H.VAN.pos.z}}});
      const still=Math.hypot(r2.v.x-r.v.x,r2.v.z-r.v.z)<.5;
      if(pre.chute){ok(still,tag+': refused under the canopy, nothing moved');if(!(await chuteDown()))return ok(false,tag+': the canopy never landed');await step(30);return fastTravel(tag+' (after landing)',o)}
      return ok(false,tag+': fast travel refused')}
    await p.waitForTimeout(450);await step(1);for(let i=0;i<40;i++){if(await ev(()=>document.getElementById('owFade').style.opacity==='0'))break;await p.waitForTimeout(150)}await step(1);
    return measure(tag,HOME.place,12)};
  const door=async tag=>{await ev(d=>{const H=window.__ht;if(H.CV)H.exitVehicle();H.P.pos.set(d.x,0,d.z+2.6);H.step(2)},HOME.door);
    await p.waitForFunction(()=>window.__ht.homeReady,null,{timeout:60000});const inn=await ev(()=>window.__ht.enterHome());
    if(!inn)return ok(false,tag+': the front door did not open');await step(4);await measure(tag+' -> inside',{x:0,z:0},1e9);
    await ev(()=>window.__ht.exitHome('front'));await step(4);return measure(tag+' -> back out the front door',HOME.door,8)};
  const hub=async tag=>{await ev(()=>{window.__ht.enterHub();window.__ht.step(2)});await step(2);return measure(tag,HOME.start,8)};
  const T0=Date.now();
  const ONLY=(process.argv.find(a=>a.startsWith('--only='))||'').slice(7).split(',').filter(Boolean);
  for(const[name,setup]of Object.entries(S)){if(ONLY.length&&!ONLY.includes(name))continue;console.log('== '+name);
    for(const way of['ft','door','hub']){if(name==='inVan'&&way!=='ft'||name==='towRig'&&way!=='ft')continue;
      await fresh();await setup();const st=await ev(()=>{const H=window.__ht,P=H.P;return'(state: '+(H.CV?'in '+H.CV.type:'on foot')+' at '+P.pos.x.toFixed(0)+','+P.pos.z.toFixed(0)+(HT.Jet.F.chute?', under the canopy '+HT.Jet.F.chute.p.y.toFixed(0)+' m':'')+')'});
      const tag=name+' / '+way;console.log('  '+st);
      if(way==='ft')await fastTravel(tag,{inCar:name==='inVan'||name==='towRig'});else if(way==='door')await door(tag);else await hub(tag)}}
  /* ---- a save made in those states, the page reloaded, Continue, then home ---- */
  for(const name of['chuteOpen','tank']){if(ONLY.length&&!ONLY.includes('reload'))continue;console.log('== reload after '+name);await fresh();await S[name]();await ev(()=>window.__ht.saveGame());
    await p.reload();await p.waitForFunction(()=>window.__ht&&window.__ht.assets&&window.__ht.assets.done,null,{timeout:90000});await ev(()=>{window.__rafOn=false});await p.waitForTimeout(300);
    await ev(()=>{const b=document.querySelector('.ht-title [data-act=continue]');b&&b.click()});await p.waitForTimeout(500);await ev(()=>{const b=document.querySelector('.ht-dlg [data-act=ok], .ht-dialog [data-act=ok]');b&&b.click()});await p.waitForTimeout(300);
    await ev(()=>{const H=window.__ht;if(H.mode!=='hub'){H.HUD.hide('title');H.enterHub()}H.step(3)});await step(6);
    await measure('reload('+name+') / continue',HOME.start,8);await fastTravel('reload('+name+') / ft',{});}
  console.log('\n'+rows.join('\n'));
  ok(!errs.length,'no console errors'+(errs.length?': '+errs.slice(0,4).join(' | '):''));
  console.log((fails?'FAILED '+fails:'PASSED')+' in '+((Date.now()-T0)/1000).toFixed(0)+' s');await b.close();process.exit(fails?1:0)})().catch(e=>{console.error(e);process.exit(2)});
