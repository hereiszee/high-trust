/* The jet comes home after every crash or eject: node dev/jet-respawn-check.js
   Owner's report: crash the jet on Fort Sensible and it only turned up at Hangar 2 "after a while". eject() sends it home, but a crash
   ejects from inside the per-frame vehicle hook, and the hook (and index.html's car update after it) wrote the wreck's position back,
   so it sat where it crashed until the 20 s out-of-sight tow. Each case below flies (or taxis) into the ground, a building or the water,
   or ejects, then checks: one jet, at its parking spot, facing the right way, within a second of the crash, and E climbs back in. */
const {open}=require('./ai-ingame-lib.js');
let fails=0;const ok=(c,m)=>{console.log((c?'  ok   ':'  FAIL ')+m);if(!c)fails++};
(async()=>{const {b,p,errs}=await open();const ev=(f,a)=>p.evaluate(f,a);
  const step=n=>ev(n=>{const H=window.__ht;H.step(n);H.ow.update(H.camera)},n);
  await ev(()=>{try{localStorage.removeItem('ht-save')}catch(_){}const H=window.__ht;H.HUD.hide('title');H.enterHub();H.step(3)});
  await p.mouse.click(640,360);await step(2);
  const board=async()=>{await ev(()=>{HT.Jet.home();const e=HT.Jet.S.e,P=window.__ht.P;P.pos.set(e.pos.x+Math.cos(e.yaw)*5.2,0,e.pos.z-Math.sin(e.yaw)*5.2);window.__ht.step(4)});await step(4);await p.keyboard.press('e');await step(4);return ev(()=>HT.Jet.state().on)};
  const where=()=>ev(()=>{const H=window.__ht,e=HT.Jet.S.e,d=HT.Base.def().jet;let dy=e.yaw-d.yaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));
    return{t:H.simT,dist:Math.hypot(e.pos.x-d.x,e.pos.z-d.z),obj:Math.hypot(e.obj.position.x-d.x,e.obj.position.z-d.z),dy,jets:H.L.cars.filter(c=>c.type==='jet').length,inCars:H.L.cars.includes(e),
      chute:!!HT.Jet.F.chute,CV:H.CV?H.CV.type:null}});
  /* air: [x,y,z,heading (0 = north, PI/2 = west), pitch, speed]; taxi: on the wheels at speed into a wall; eject: E twice at altitude */
  const CASES=[
    {id:'crash on the apron',air:[296,8,221,Math.PI/2,-.5,60]},
    {id:'crash on the runway',air:[150,8,236,-Math.PI/2,-.5,60]},
    {id:'crash into the hangar roof',air:[253,8,186,Math.PI,-.2,60]},
    {id:'taxi into the hangar wall',taxi:[253,210.2,0,12]},
    {id:'crash off the base (Maple Heights)',air:[-200,8,230,0,-.5,60]},
    {id:'crash in the river',air:[294,8,-40,0,-.5,60]},
    {id:'eject over the base',air:[200,90,230,Math.PI/2,0,80],eject:true},
    {id:'eject far away',air:[-260,90,260,0,0,80],eject:true}];
  for(const c of CASES){console.log('== '+c.id);/* each case starts from the parked jet (so one failure doesn't spill into the next) */
    ok(await board(),'E climbs into the jet');
    await ev(c=>{const F=HT.Jet.F,T=THREE;const [x,y,z,hdg,pitch,spd]=c.air||[c.taxi[0],0,c.taxi[1],c.taxi[2],0,c.taxi[3]];
      F.air=!!c.air;F.gear=c.air?0:1;F.gearK=F.gear;F.spd=spd;F.thr=.5;F.pos.set(x,y,z);
      /* the model's nose is +x: yaw it to the heading, then pitch about its right (+z) axis */
      F.q.setFromEuler(new T.Euler(0,hdg+Math.PI/2,pitch,'YXZ'))},c);
    if(c.eject){await step(2);await p.keyboard.press('e');await step(2);await p.keyboard.press('e')}
    let t0=null,s=null;for(let i=0;i<300;i++){await step(1);s=await where();if(s.CV==null){t0=s.t;break}}
    ok(t0!=null,'the flight ended ('+(c.eject?'ejected':'crashed')+')');
    /* a second of game time after the crash: the jet is already home (before the fix it stayed at the wreck) */
    await step(60);s=await where();
    ok(s.dist<1&&s.obj<1&&Math.abs(s.dy)<.05,'a second later the jet is at its parking spot ('+s.dist.toFixed(1)+' m, model '+s.obj.toFixed(1)+' m, yaw off '+s.dy.toFixed(2)+')');
    ok(s.jets===1&&s.inCars,'one jet, no wreck or duplicate ('+s.jets+')');
    for(let i=0;i<120&&s.chute;i++){await step(10);s=await where()}ok(!s.chute,'down from the canopy');
    s=await where();ok(s.dist<1,'still parked after the landing ('+s.dist.toFixed(1)+' m)');
    ok(await board(),'E climbs back in');await ev(()=>{const F=HT.Jet.F;F.spd=0;F.thr=0});await p.keyboard.press('e');await step(4);
    ok(!(await where()).CV,'and out again')}
  ok(!errs.length,'no console errors'+(errs.length?': '+errs.slice(0,3).join(' | '):''));
  console.log(fails?fails+' FAILED':'all ok');await b.close();process.exit(fails?1:0)})();
