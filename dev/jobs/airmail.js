/* Air Mail (js/jobs/airmail.js, docs/airmail.md): the checks dev/jobs-check.js doesn't do.
   node dev/jobs/airmail.js [safety] [pad] [mouse] [saves] [shots] [perf]     (no argument: all of them, one browser at a time)
   safety  the gun refuses over the town, toward the post, near a child, near any person; fires over open country; no fire claim
           outside the job; a whole keyboard win in which nobody's health changes
   pad     a whole win on the (scripted) controller: left stick pitch / roll, RT / LT throttle, A fires
   mouse   a real mouse button press (Playwright) fires the cannon through the Fire action
   saves   quit mid-job rolls back; a win commits; after a reload the job is done and still offered (repeatable)
   shots   jpgs in dev/shots/airmail/: giver, drones + reticle, bridge chase, blimp, approach guidance, touchdown, result card
   perf    frame time (render + sim) in free flight vs wave 2 with the cannon firing */
const {open}=require('../ai-ingame-lib.js'),{FAKE_PAD}=require('../../desktop/test/fake-pad.js'),path=require('path'),fs=require('fs');
const ALL=['safety','pad','mouse','saves','shots','perf','landing'],ARGS=process.argv.slice(2).filter(a=>ALL.includes(a)),RUN=ARGS.length?ARGS:ALL;
const SHOTS=path.join(__dirname,'../shots/airmail');
let fails=0;const ok=(c,m)=>{if(!c)fails++;console.log((c?'ok   ':'FAIL ')+m)};const info=m=>console.log('     '+m);

/* page helpers: start the job, a stage's air start, place the jet, play the scripted pilot, people's health */
const HELPERS=()=>{const H=window.__ht,T=window.__A={};
  T.j=()=>H.jobs.registry.get('airmail');T.a=()=>H.jobs.api;
  T.boot=async()=>{await H.jobs.ready;const s=H.jobs.api.SV();s.base.visited=true;/* a pilot who has flown before: the first-flight step prompts are done */s.base.jet.tut={taxi:1,thr:1,rotate:1,gear:1,bank:1,land:1};H.step(2)};
  T.look=(tx,ty,tz,dx,dy,dz)=>{/* park DAD-1 at an offset from a point, nose toward a spot beside it (the chase camera would hide a target dead ahead) */const x=tx+dx,y=ty+dy,z=tz+dz,ax=tx-dz*.35,az=tz+dx*.35;for(let i=0;i<6;i++)T.place(x,y,z,Math.atan2(-(ax-x),-(az-z)));return true};
  T.start=()=>{H.jobs.start('airmail');H.step(3);return H.M&&H.M.def.id};
  T.air=(stage)=>{T.j().load(H.M,{stage});for(let i=0;i<8;i++)H.step(1);return H.M.ph};
  T.place=(x,y,z,yaw)=>{const F=HT.Jet.F;F.pos.set(x,y,z);F.q.setFromEuler(new THREE.Euler(0,yaw+Math.PI/2,0,'YZX'));F.spd=60;F.thr=.7;F.prev=null;F.trails=[[],[]];H.step(1)};
  T.fire=(on)=>HT.Keys.fireInput(!!on,'kb');
  T.play=(n,o)=>{const j=T.j(),a=T.a();let t=0;for(;t<n&&H.M&&H.M.state==='go';t++){j.test.step(a,(T.t=(T.t||0)+1),o||{});H.step(1)}return{t,state:H.M&&H.M.state,ph:H.M&&H.M.ph,el:H.M&&Math.round(H.M.elapsed)}};
  T.until=(f,n,o)=>{const j=T.j(),a=T.a();for(let t=0;t<n&&H.M&&H.M.state==='go';t++){if(f(H.M))return true;j.test.step(a,(T.t=(T.t||0)+1),o||{});H.step(1)}return f(H.M)};
  T.peek=()=>Object.assign(T.j().test.peek(),{rounds:H.M&&H.M.rounds,refusals:H.M&&H.M.refusals,ph:H.M&&H.M.ph,state:H.M&&H.M.state});
  T.health=()=>{const out=[];for(const L of[H.jobs.api.npcs,H.enemies,H.allies])for(const e of L||[])out.push((e.id||e.kind)+':'+(e.hp|0)+(e.down?'d':''));out.push('dad:'+(H.P.hp|0));
    const PP=HT.People;if(PP&&PP.live)out.push('dead:'+PP.live.filter(d=>d.rb&&d.rb.dead).length);return out.join(',')}};
async function boot(o={}){const r=await open(o);const {p}=r;const ev=(f,a)=>p.evaluate(f,a);r.ev=ev;
  await p.click('.ht-title [data-act=newgame]').catch(()=>ev(()=>{const H=window.__ht;H.HUD.hide('title');H.enterHub()}));await p.waitForTimeout(300);
  await ev(HELPERS);await ev(()=>window.__A.boot());return r}
const shotP=async(p,ev,name)=>{fs.mkdirSync(SHOTS,{recursive:true});/* headless steps don't stream the world (OW.update runs on drawn frames): build around the camera first */await ev(()=>{const c=window.__ht.camera.position;try{HT.OpenWorld.buildNear(c.x,c.z,420)}catch(_){}try{window.__ht.HUD.banner(null)}catch(_){}window.__ht.step(1)});/* the job-start title banner's letterbox lifts on real frames; paused, it would sit over every shot */await ev(()=>{window.__rafOn=true;const c=window.__rafPending;window.__rafPending=null;if(c)requestAnimationFrame(c)});await p.waitForTimeout(700);
  await ev(()=>{window.__rafOn=false;try{window.__ht.HUD.banner(null)}catch(_){}});await ev(()=>window.__ht.draw());await p.screenshot({path:path.join(SHOTS,name+'.jpg'),type:'jpeg',quality:84,timeout:120000});info('shot '+name+'.jpg')};

const SECTIONS={
async safety(){const {b,p,errs,ev}=await boot();
  ok(await ev(()=>window.__A.start())==='airmail','job started');
  const h0=await ev(()=>window.__A.health());
  ok(await ev(()=>HT.Keys.fireInput(true,'kb'))==='game'&&!(await ev(()=>{HT.Keys.fireInput(false,'kb');return window.__A.peek().tracers})),'on foot on the apron the Fire action is not the cannon');
  ok(await ev(()=>window.__A.air('wave1'))==='wave1','air start over the south river valley (wave 1)');
  const test=async(label,x,y,z,yaw,want)=>{const r=await ev(([x,y,z,yaw])=>{const A=window.__A;A.place(x,y,z,yaw);const r0=A.peek().rounds;A.fire(true);for(let i=0;i<45;i++){A.place(x,y,z,yaw)}A.fire(false);const pk=A.peek();return{fired:pk.rounds-r0,refuse:pk.refuse}},[x,y,z,yaw]);
    const good=want==='fire'?r.fired>0&&!r.refuse:r.fired===0&&r.refuse===want;ok(good,label+' '+JSON.stringify(r));return r};
  await test('over Maple Heights (100 m up): refused, no round leaves the barrel',150,100,90,0,'town');
  await test('south of the post, pointing north at it: refused',294,90,420,0,'town');
  await test('over Riverside at 150 m, pointing at empty sky: refused (the whole built-up area)',380,150,60,Math.PI/2,'town');
  await test('over the river valley south of town, pointing south: fires',294,90,700,Math.PI,'fire');
  /* a child standing in the field downrange: HT.People.protectedNear */
  const kid=await ev(()=>{const PP=HT.People,a=window.__A.a();const d=PP.make('son')||PP.make('daughter');if(!d)return false;d.root.position.set(300,0,1050);a.L.group.add(d.root);window.__kid=d;return true});
  if(kid){await test('a child 350 m downrange in the open: refused',294,90,700,Math.PI,'people');await ev(()=>{window.__kid.root.parent.remove(window.__kid.root)})}else ok(false,'could not make a child model');
  const nb=await ev(()=>{const PP=HT.People,a=window.__A.a();const d=PP.make('neighbour');if(!d)return false;d.root.position.set(330,0,900);a.L.group.add(d.root);window.__nb=d;return true});
  if(nb){await test('any person near the line of fire (a neighbour 40 m off it): refused',294,90,700,Math.PI,'people');await ev(()=>{window.__nb.root.parent.remove(window.__nb.root)})}else ok(false,'could not make a neighbour model');
  await test('person gone: fires again',294,90,700,Math.PI,'fire');
  const said=await ev(()=>window.__A.peek().refusals);ok(said>=1,'the tower said no on the radio ('+said+' refusal lines)');
  /* the rest of the job, whole, by the scripted pilot on the keyboard */
  await ev(()=>{const H=window.__ht;H.jobs.finish(false)});await ev(()=>{const H=window.__ht;const a=H.UIacts;a['result:restart']?a['result:restart']():a['result:retry']();H.step(3)});
  const w=await ev(()=>window.__A.play(12000,{}));ok(w.state==='won','keyboard: a whole win from the apron '+JSON.stringify(w));
  const h1=await ev(()=>window.__A.health());ok(h1===h0,'nobody\'s health changed during the job ('+h0.slice(0,80)+' -> '+h1.slice(0,80)+')');
  const after=await ev(()=>{window.__ht.step(40);return HT.Keys.fireInput(true,'kb')});await ev(()=>HT.Keys.fireInput(false,'kb'));ok(after==='game','after the job the Fire action is not claimed (no cannon outside the job)');
  const bad=errs.filter(e=>!/favicon/.test(e));ok(!bad.length,'no console errors '+bad.slice(0,3).join(' | '));await b.close()},

async pad(){const {b,p,errs,ev}=await boot();await ev(FAKE_PAD);
  await ev(()=>{window.__AM_PAD={rs:1,ps:1,t:1000};window.__A.start()});
  /* calibrate: which way the stick rolls and pitches DAD-1 (the bot then flies with it) */
  await ev(()=>window.__A.air('wave1'));
  const cal=await ev(()=>{const H=window.__ht,F=HT.Jet.F,A=window.__A,tick=()=>{HT.Pad._tick(window.__AM_PAD.t+=33)};A.place(294,120,700,Math.PI);
    const st=()=>HT.Jet.state();window.__pad.set({axes:[.8,0,0,0]});for(let i=0;i<12;i++){tick();H.step(1)}const bank=st().bank;window.__pad.set({axes:[0,0,0,0]});tick();A.place(294,120,700,Math.PI);
    window.__pad.set({axes:[0,-.8,0,0]});for(let i=0;i<12;i++){tick();H.step(1)}const pitch=st().pitch;window.__pad.set({axes:[0,0,0,0]});tick();return{bank,pitch,active:HT.Pad.active}});
  ok(cal.active&&Math.abs(cal.bank)>.05&&Math.abs(cal.pitch)>.02,'the left stick rolls and pitches the jet '+JSON.stringify(cal));
  await ev(c=>{window.__AM_PAD.rs=c.bank>0?1:-1;window.__AM_PAD.ps=c.pitch>0?1:-1},cal);
  await ev(()=>{const H=window.__ht;H.jobs.finish(false)});await ev(()=>{const H=window.__ht;const a=H.UIacts;a['result:restart']?a['result:restart']():a['result:retry']();H.step(3)});
  const w=await ev(()=>{const r=window.__A.play(12000,{});r.rounds=window.__ht.M&&window.__ht.M.rounds;return r});ok(w.state==='won','controller: a whole win (stick, triggers, A to fire) '+JSON.stringify(w));
  const bad=errs.filter(e=>!/favicon/.test(e));ok(!bad.length,'no console errors '+bad.slice(0,3).join(' | '));await b.close()},

async mouse(){const {b,p,errs,ev}=await boot();await ev(()=>window.__A.start());await ev(()=>window.__A.air('wave1'));
  await ev(()=>window.__A.place(294,90,700,Math.PI));
  await ev(()=>{const I=HT.Input;try{I.relock&&I.relock()}catch(_){}});
  const box=await p.locator('canvas').first().boundingBox();const cx=box.x+box.width/2,cy=box.y+box.height/2;
  await p.mouse.move(cx,cy);await p.mouse.click(cx,cy);await ev(()=>window.__ht.step(2));/* the first click may only ask for pointer lock */
  const r0=await ev(()=>window.__A.peek().rounds);
  await p.mouse.down();for(let i=0;i<10;i++){await ev(()=>{window.__A.place(294,90,700,Math.PI);window.__ht.step(2)})}const mid=await ev(()=>window.__A.peek());await p.mouse.up();await ev(()=>window.__ht.step(4));
  const r1=await ev(()=>window.__A.peek());ok(mid.rounds>r0&&mid.trig,'a real mouse button press fires the cannon ('+(mid.rounds-r0)+' rounds, tracers in the air: '+mid.tracers+')');
  ok(!r1.trig,'releasing it stops');
  const bad=errs.filter(e=>!/favicon/.test(e));ok(!bad.length,'no console errors '+bad.slice(0,3).join(' | '));await b.close()},

async saves(){const {b,p,errs,ev}=await boot();
  const disk=()=>ev(()=>{window.HT.Save.saveNow();try{const s=JSON.parse(localStorage.getItem('ht-save'));return{cash:s.cash,trust:s.prog&&s.prog.trust,job:s.jobs&&s.jobs.airmail||null}}catch(e){return null}});
  const d0=await disk();
  await ev(()=>window.__A.start());await ev(()=>window.__A.until(M=>M.ph==='wave2',8000,{}));
  const mid=await ev(()=>({parcels:window.__ht.M.parcels,ph:window.__ht.M.ph}));info('mid-job: '+JSON.stringify(mid));
  await ev(()=>window.__ht.quitToTitle());const d1=await disk();
  ok(d1.cash===d0.cash&&d1.trust===d0.trust&&!(d1.job&&d1.job.done),'quit to title mid-job: nothing kept ('+JSON.stringify(d0)+' -> '+JSON.stringify(d1)+')');
  await p.click('.ht-title [data-act=continue]').catch(()=>ev(()=>{const H=window.__ht;H.HUD.hide('title');H.enterHub()}));await p.waitForFunction(()=>window.__ht.mode==='hub',null,{timeout:60000}).catch(()=>{});await ev(()=>window.__ht.step(5));
  await ev(()=>window.__A.start());const w=await ev(()=>window.__A.play(12000,{}));ok(w.state==='won','won '+JSON.stringify(w));await ev(()=>window.__ht.step(40));
  const d2=await disk();ok(d2.job&&d2.job.done&&d2.cash>d1.cash&&d2.trust>d1.trust,'a win commits: done, paid, trust ('+JSON.stringify(d2)+')');
  await ev(()=>{const H=window.__ht;H.UIacts['result:go']&&H.UIacts['result:go']();H.step(3)});await ev(()=>window.HT.Save.saveNow());
  await p.reload();await p.waitForFunction(()=>window.__ht&&window.__ht.assets&&window.__ht.assets.done,null,{timeout:90000});await ev(()=>{window.__rafOn=false});
  await p.click('.ht-title [data-act=continue]',{timeout:90000}).catch(()=>ev(()=>{const H=window.__ht;H.HUD.hide('title');H.enterHub()}));await p.waitForFunction(()=>window.__ht.mode==='hub',null,{timeout:60000}).catch(()=>{});
  const r=await ev(async()=>{const H=window.__ht;await H.jobs.ready;H.step(40);H.enterHub();H.step(5);const i=H.jobs.index('airmail'),s=H.jobs.api.SV();const g=H.npcs.find(n=>(n.jobs||[]).includes(i));
    return{done:!!(s.jobs.airmail&&s.jobs.airmail.done),runs:s.jobs.airmail&&s.jobs.airmail.runs,giver:!!g,cal:(H.jobs.calEntries()||[]).some(e=>e.id==='airmail')}});
  ok(r.done&&r.giver&&r.cal,'after a reload: done, the controller still offers it (repeatable), on the calendar '+JSON.stringify(r));
  const bad=errs.filter(e=>!/favicon/.test(e));ok(!bad.length,'no console errors '+bad.slice(0,3).join(' | '));await b.close()},

async shots(){/* one browser per picture: a flight rendered at the flight draw radius under SwiftShader is several GB */
  const ONLY=process.env.SHOT;const one=async(name,setup,o={})=>{if(ONLY&&!name.startsWith(ONLY))return;const {b,p,errs,ev}=await boot({dpr:1});try{const r=await setup(ev,p);if(r!==false)await shotP(p,ev,name);else ok(false,name+': setup failed');
      const bad=errs.filter(e=>!/favicon/.test(e));if(bad.length)ok(false,name+': console errors '+bad.slice(0,2).join(' | '))}catch(e){ok(false,name+' threw '+(e.message||e).split('\n')[0])}await b.close()};
  await one('01-giver',ev=>ev(async()=>{const H=window.__ht;H.enterHub();H.step(5);const i=H.jobs.index('airmail');const n=H.npcs.find(n=>(n.jobs||[]).includes(i));if(!n)return false;
    try{await HT.People.preload(['nb_marcus'])}catch(_){}H.P.pos.set(n.pos.x-5.5,0,n.pos.z+4);H.P.yaw=Math.atan2(-5.5,4);H.P.pitch=-.06;for(let k=0;k<40;k++)H.step(1);return true}));
  await one('02-drones-kill',ev=>ev(()=>{const A=window.__A;A.start();A.air('wave1');A.place(294,95,330,Math.PI);/* the moment of a kill, with chutes from the earlier ones still in the air */
    let last=0;return A.until(M=>{if(M.kills>last){last=M.kills;if(M.kills>=4&&M.chutes.length>=10&&M.drones.some(d=>d.st==='fall'&&d.t<.25&&d.p.distanceTo(HT.Jet.F.pos)<260))return true}return false},5000,{})}));
  await one('03-bridge-chase',ev=>ev(()=>{const A=window.__A,H=window.__ht;A.start();A.air('wave2');A.place(294,24,-420,Math.PI);
    /* the runners go when DAD-1 comes near; follow behind one down to the bridge, then a frame with the bridge ahead */
    const ok=A.until(M=>M.drones.some(d=>d.runner&&d.st==='fly'&&d.k>=2&&d.p.z<-70),2500,{});const d=H.M.drones.find(d=>d.runner&&d.st==='fly');if(!d)return false;
    for(let i=0;i<6;i++)A.place(300,9,-150,Math.PI);return ok}));
  await one('04-blimp',ev=>ev(()=>{const A=window.__A;A.start();A.air('blimp');const r=A.until(M=>M.blimp&&M.blimp.pods.some(p=>p.down),5000,{});const B=window.__ht.M.blimp;A.look(B.p.x,B.p.y,B.p.z,-120,8,95);return r}));
  await one('05-blimp-deflate',ev=>ev(()=>{const A=window.__A,H=window.__ht;A.start();A.air('blimp');A.until(M=>!!M.blimp,30,{});A.j().test.downAll(H.M);A.until(M=>M.blimp.st==='deflate'&&M.blimp.t>2.4,400,{});
    const B=H.M.blimp;A.look(B.p.x,B.p.y,B.p.z,-180,20,160);return true}));
  await one('05b-blimp-down-raft',ev=>ev(()=>{const A=window.__A,H=window.__ht;A.start();A.air('blimp');A.until(M=>!!M.blimp,30,{});A.j().test.downAll(H.M);A.until(M=>M.blimp.st==='down'&&M.blimp.t>2,3000,{});
    const B=H.M.blimp;A.look(B.p.x,2,B.p.z,95,22,70);return true}));
  await one('06-approach-guidance',ev=>ev(()=>{const A=window.__A;A.start();A.air('home');return A.until(M=>M.ring>=1&&HT.Jet.F.pos.x<650,4000,{})}));
  await one('07-touchdown',ev=>ev(()=>{const A=window.__A,H=window.__ht;A.start();A.air('home');const r=A.until(M=>M.landed&&!HT.Jet.F.air,5000,{});H.step(3);return r}));
  await one('08-result',ev=>ev(()=>{const A=window.__A,H=window.__ht;A.start();A.air('home');const r=A.play(5000,{});H.step(45);return r.state==='won'}));
  ok(true,'shots written to dev/shots/airmail/')},

async landing(){/* sloppy approaches from all over, the job's home stage only, flown on input: LAND_MODE=kb|pad LAND_N=5 LAND_SEED=1 */
  const MODE=process.env.LAND_MODE||'kb',N=+process.env.LAND_N||5,SEED=+process.env.LAND_SEED||1;const {b,p,errs,ev}=await boot();if(MODE==='pad'){await ev(FAKE_PAD);await ev(()=>{window.__AM_PAD={rs:1,ps:1,t:1000}})}
  const res=[];for(let k=0;k<N;k++){const r=await ev(([k,seed,pad])=>{const H=window.__ht,A=window.__A;let s=(seed*977+k*131)>>>0;const R=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296};
      if(H.M&&H.M.state!=='go'){const a=H.UIacts;a['result:go']&&a['result:go']();H.step(3)}if(H.mode!=='hub'){H.enterHub();H.step(3)}
      A.start();A.air('home');const x=950+R()*450,z=237+(R()<.5?-1:1)*(40+R()*200),y=110+R()*150,yaw=Math.PI/2+(R()-.5)*1.2,spd=45+R()*45;for(let i=0;i<3;i++)A.place(x,y,z,yaw);HT.Jet.F.spd=spd;HT.Jet.F.gear=0;
      const out=A.play(4500,{sloppy:.45});const M=H.M,L=M.landed||{};return{k,start:[x|0,z|0,y|0,+yaw.toFixed(2),spd|0],state:out.state,t:Math.round(out.t/30),landQ:M.landQ|0,vs:+(L.vs||0).toFixed(2),off:L.z!=null?+Math.abs(L.z-237).toFixed(1):null,goArounds:M.goAround|0,end:[HT.Jet.F.pos.x|0,HT.Jet.F.pos.z|0]}},[k,SEED,MODE==='pad']);
    res.push(r);info(MODE+' attempt '+(k+1)+': '+JSON.stringify(r))}
  const won=res.filter(r=>r.state==='won').length;ok(won>=Math.ceil(N*.8),MODE+': '+won+'/'+N+' sloppy approaches landed and stopped on the runway');
  const bad=errs.filter(e=>!/favicon/.test(e));ok(!bad.length,'no console errors '+bad.slice(0,3).join(' | '));await b.close()},

async perf(){/* PERF_PART=free|wave runs one half per browser (both in one page can hit the container's memory limit) */const PART=process.env.PERF_PART||'both';const {b,p,errs,ev}=await boot();
  const measure=n=>ev(n=>{const H=window.__ht;let d=0,s=0;for(let i=0;i<n;i++){const t0=performance.now();H.step(1);const t1=performance.now();H.draw();const t2=performance.now();s+=t1-t0;d+=t2-t1}
    return{sim:+(s/n).toFixed(2),draw:+(d/n).toFixed(2)}},n);
  /* free flight: the hub, DAD-1 at the same height over the same valley */
  let free=null,ff=true;if(PART!=='wave'){ff=await ev(()=>{const H=window.__ht;H.enterHub();H.step(5);const e=HT.Jet.job.ensure();H.enterVehicle(e);H.step(2);const F=HT.Jet.F;F.air=true;F.gear=0;F.gearK=0;F.pos.set(420,95,-120);F.q.setFromEuler(new THREE.Euler(0,0+Math.PI/2,0,'YZX'));F.spd=62;F.thr=.6;for(let i=0;i<40;i++){F.pos.set(420,95,-120);H.step(1)}HT.OpenWorld.buildNear(420,-120,700);return HT.Jet.F.air});
  await measure(5);free=await measure(60);info('free flight: '+JSON.stringify(free));if(PART==='free'){await b.close();return}
  await ev(()=>{const H=window.__ht;H.exitVehicle();H.enterHub();H.step(3)})}
  await ev(()=>{window.__A.start();window.__A.air('wave2')});
  await ev(()=>{window.__A.place(420,95,-120,0);HT.OpenWorld.buildNear(420,-120,700);window.__A.fire(true)});
  const busy=await ev(()=>{const H=window.__ht,M=H.M,A=window.__A;for(let i=0;i<60;i++){A.place(420,95,-120,0);H.step(1)}return{drones:M.drones.filter(d=>d.st==='fly').length}});
  await measure(5);const wave=await ev(n=>{const H=window.__ht,A=window.__A;let d=0,s=0,tr=0;for(let i=0;i<n;i++){if(window.__A.peek().hot){HT.Keys.fireInput(false,'kb');H.step(1);HT.Keys.fireInput(true,'kb')}A.place(420,95,-120,0);const t0=performance.now();H.step(1);const t1=performance.now();H.draw();const t2=performance.now();s+=t1-t0;d+=t2-t1;tr+=A.peek().tracers}
    return{sim:+(s/n).toFixed(2),draw:+(d/n).toFixed(2),tracers:+(tr/n).toFixed(1)}},60);
  await ev(()=>window.__A.fire(false));info('wave 2, cannon firing: '+JSON.stringify(Object.assign(wave,busy)));
  if(free)ok(ff&&wave.draw<free.draw*1.6+4,'frame time in wave 2 with tracers stays near free flight (draw '+free.draw+' -> '+wave.draw+' ms, sim '+free.sim+' -> '+wave.sim+' ms, SwiftShader)');
  const bad=errs.filter(e=>!/favicon/.test(e));ok(!bad.length,'no console errors '+bad.slice(0,3).join(' | '));await b.close()}};

(async()=>{for(const k of RUN){console.log('--- '+k);try{await SECTIONS[k]()}catch(e){fails++;console.log('FAIL '+k+' threw: '+(e&&e.message||e).split('\n')[0])}}
  console.log(fails?fails+' FAILED':'all ok');process.exit(fails?1:0)})();
