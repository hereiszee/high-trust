/* =====================================================================
   AIR MAIL (side job, docs/airmail.md): DAD-1 against the porch pirates' air force.
   The porch pirates have gone airborne: cargo drones are lifting parcels off Maple Heights porches and hauling them out over the
   river to a slow, ugly cargo blimp. The tower controller at Fort Sensible clears DAD-1 to "return the mail to sender".
   Flow: the controller on the apron (giver) -> climb into DAD-1, take off -> wave 1 (drones circling over the river valley south of
   town) -> wave 2 (faster drones north of town that scatter; two dive under the High Bridge: optional bonus for following) ->
   the blimp (shoot its three engine pods; it settles into the river, the crew bob in a raft complaining) -> home: three approach
   rings on the glide path to runway 27 and a forgiving landing assist -> stop on the runway. Ejecting or crashing fails it.

   The cannon exists only while this job runs (the jet has none in free flight). It is a nose gun on the Fire action
   (HT.Keys.claim('fire'): mouse button by default, rebindable) and pad A (free in the jet). Heat, not ammo. Pooled tracers.
   SAFETY (non-negotiable, dev/jobs/airmail.js tests each): targets are machines only (drones, blimp engine pods). Rounds hit
   nothing else: no damage to people, cars or buildings; they vanish at range or at the ground. The gun refuses ("Not with people
   downrange.") when the jet or any point of its line of fire is over the built-up area (the town, the post, the strip: the whole
   map except the south-east meadow, plus a margin), or near any person, or anywhere near family or children (HT.People.protectedNear,
   150 m). All combat is staged over the river valleys and open country. Downed drones break up in the air; parcels drift on little
   chutes and are collected before they land. The blimp crew are the only people: the gun locks once the pods are down.

   Stages ([CP]): takeoff -> wave1 -> wave2 -> blimp -> home. A retry from an air stage starts DAD-1 in the air on the way there.
   Files: js/jobs/airmail.js, a small hook block at the end of js/jet.js (Jet.job.ensure / eject).
   Tests: node dev/jobs-check.js airmail --retry --replay, node dev/jobs/airmail.js (safety, pad, mouse, saves, shots, frame time).
   ===================================================================== */
(function(){'use strict';const J=window.HT&&HT.Jobs;if(!J)return;const A=()=>J.api;const ID='airmail';
const JET=()=>window.HT&&HT.Jet;const JF=()=>JET()&&JET().F;
const clamp=(v,a,b)=>v<a?a:v>b?b:v,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),pick=a=>a[Math.floor(Math.random()*a.length)];
const KL=(id,d)=>{try{return HT.Keys&&HT.Keys.label?HT.Keys.label(id):d}catch(_){return d}},PADON=()=>!!(HT.Pad&&HT.Pad.active),PB=n=>HT.Pad&&HT.Pad.btn?HT.Pad.btn(n):n;
const fireKey=()=>PADON()?PB('A'):KL('fire','Fire');
/* the tower controller (js/staff.js: a neighbour-pool model in the post's olive) comes down from the cab to hand out this one */
function roles(){try{const PP=HT.People;if(PP&&PP.roles&&!PP.roles.tower)PP.roles.tower='nb_marcus'}catch(_){}}roles();

/* ---------------- tuning (metres, seconds) ---------------- */
const K={rate:11,vb:640,range:850,heat:1.55,cool:30,coolHot:22,lockAt:100,unlockAt:35,cone:9*Math.PI/180,padCone:12*Math.PI/180,spread:.006,
  droneR:4.6,podR:7.4,droneHp:3,podHp:20,w1:19,w2:10,w1Spd:24,w2Spd:37,blimpSpd:6,safePeople:150,safeNpc:90,
  pay:120,perParcel:4,blimpPay:40,bridgePay:30,landPay:[0,0,10,30],par:300};
/* the built-up area: the whole map but the south-east meadow, with a margin (the gun says no over any of it) */
const BUILT=[{x0:-40,z0:-40,x1:504,z1:200},{x0:-40,z0:140,x1:324,z1:344}];
const inBuilt=(x,z)=>BUILT.some(b=>x>b.x0&&x<b.x1&&z>b.z0&&z<b.z1);
const W1C={x:294,z:600,R:170},W2Z={x0:80,x1:720,z0:-700,z1:-110},BLIMP0={x:294,z:-640,y:125},BLIMP_STOP=-1060;
const RWY={z:237,x0:12,x1:276};
const TD=255,SLOPE=.06;/* touchdown aim point and the glide slope (about 3.4 degrees) */
const RINGS=[{x:950,y:46},{x:700,y:31},{x:480,y:17}];
/* air starts for a stage retry: where DAD-1 picks up (game yaw: 0 north, PI south, PI/2 west) */
const AIRSTART={wave1:{x:294,z:380,y:95,yaw:Math.PI,spd:60},wave2:{x:560,z:-40,y:110,yaw:0.6,spd:62},blimp:{x:294,z:-330,y:95,yaw:0,spd:60},home:{x:1150,z:237,y:115,yaw:Math.PI/2,spd:60}};

const LINES={
  brief:["DAD-1, Fort Sensible Tower. Somebody's drones are lifting parcels off Maple Heights porches and flying them out over the river.",
    "They're taking it all to a cargo blimp. A blimp. In this economy. Jen's spice rack is up there. Doug's knee brace. Somebody's entire birthday.",
    "I'm clearing you to return the mail to sender. Nose cannon's bolted on for today only. Over the river and open country. Not over the town. I mean it."],
  board:"Climb in. The cannon's live today only. Paperwork says it's a \"parcel recovery device\".",
  w1:["Tower, DAD-1: drones in sight over the river. Little parcels hanging off them like Christmas ornaments.","Seven drones south over the river. Shoot the drone, not the box. The box has a chute."],
  kill:["Parcel away. Little chute. Somebody's getting their socks.","Return to sender!","Signed for.","That's a drone that won't be leaving a doorbell video.","Package recovered. Ground crew's got it.","Delivered. To the ground. Gently."],
  w2:["Tower: second bunch, north of town, heading for the High Bridge. These ones are quicker. They know.","DAD-1, the north group's running. Two of them just dove for the bridge. You don't have to follow. You want to follow."],
  runner:"Two of them are going UNDER the High Bridge. Tower did not suggest you follow. Tower is looking away now.",
  bridge:["DAD-1 just followed a drone under the High Bridge. I've filed it under 'things I did not see'.","Under the bridge! Doug owes me five dollars."],
  blimp:["There it is. The blimp. It's... it's somehow worse in person.","Tower: three engine pods. Pop the pods and it comes down slow. Nobody in the gondola gets a scratch. That's the deal."],
  peanuts:["They're throwing packing peanuts at you. That's... that's just rude.","Peanuts on the canopy! Wipers. We don't have wipers.","Junk mail on the windshield. Pre-approved for a credit card."],
  esc:{3:['Tower',"Three down. The rest are still doing the conga. They're having a better day than me."],6:['Pirate radio',"Uh, boss? The jet is shooting the merchandise."],
    9:['Tower',"Nine. A grill just floated past my window on a parachute. I'm not putting that in the log."],12:['Pirate radio',"Who brings a JET to a porch?"],
    15:['Tower',"Fifteen. I've stopped asking where the trampolines are coming from."],19:['Tower',"That's the smiley face gone. It smiled right up to the end. Good for it."],
    22:['Pirate radio',"Take the gnome and abort! ABORT!"],25:['Tower',"Twenty-five. Ground crew has run out of places to put the flamingos."],29:['Tower',"That's every drone. Every grill, gnome and porch swing accounted for. Tower is going to lie down."]},
  deflate:"Oh no. Oh, it's doing the balloon thing. It's doing the BALLOON thing.",flop:"And... belly flop. Ten out of ten from the Tower judges.",
  pod:["One pod down. It's listing like my uncle at a wedding.","Two down. It's going nowhere. Slowly.","That's the last pod. Gun's locked, DAD-1. Let it settle."],
  raft:[["Blimp crew","We'd like to file a complaint."],["Blimp crew","This raft is SMALLER than the brochure."],["Tower","Coast guard's on the way. They're bringing the parcels back by van. The parcels, not you."]],
  home:["Tower: nice work. Come on home. Runway two-seven, from the east. Follow the rings, the jet does the hard part.","Gun's cold. Come home the long way: east of town, then the rings."],
  safety:["DAD-1, negative. Not with people downrange. Point it at the river.","Not over the town, DAD-1. Not over the post either. River. Fields. Sky.","Gun's on safe, DAD-1. There's people down there. Find the river."],
  heat:"Cannon's hot. Let it breathe.",
  land:{3:"Smooth. Smoother than my coffee. Tower out.",2:"Firm. Firm is fine. Firm is how my dad landed everything.",1:"You're down. The runway would like a word, but you're down."},
  tier:{3:[["Tower","DAD-1, Tower. Every parcel home and a landing I'll describe to my grandkids. The porch pirates have been grounded."],["Jen","The spice rack came back. You're forgiven for the boom over the cul-de-sac."]],
    2:[["Tower","Good flying, DAD-1. Most of the mail's home and the blimp's a pool float."],["Doug","My knee brace is back. Slightly singed. I'm wearing it to the HOA meeting."]],
    1:[["Tower","DAD-1, the blimp's in the river and you're on the ground. That's a win. The parcels that got away are a problem for future us."],["Gary","Half the street got their mail. The other half got a story."]]},
  end:{3:"Tower: Every box home, every drone recycled, one blimp now a pool float. Air mail: returned.",
    2:"Tower: The blimp's a pool float and most of the mail's home. The rest is somewhere over the next county.",
    1:"Tower: The blimp's down and so are you. Some of the mail is still on a long, scenic route."},
  eject:"DAD-1 has ejected. The jet's fine. The mail's still out there. We'll go again.",
  crash:"DAD-1... the ground won that one. You're fine. The jet's fine. It's a rental. Go again."};

/* ---------------- resources: built at job start, disposed at job end ---------------- */
const R={geo:[],mat:[],tex:[],objs:[]};
function own(x,list){list.push(x);return x}
function freeRes(){PF.list=[];for(const o of R.objs)try{o.parent&&o.parent.remove(o)}catch(_){}for(const g of R.geo)try{g.dispose()}catch(_){}for(const m of R.mat)try{m.dispose()}catch(_){}
  for(const t of R.tex)try{t.dispose()}catch(_){}R.geo=[];R.mat=[];R.tex=[];R.objs=[];MESH=null}
function add(o){const a=A();a.wmAdd(o);R.objs.push(o);return o}
const lin=h=>new THREE.Color(h).convertSRGBToLinear();
/* merge [[geometry, matrix, hex]] into one vertex-coloured geometry (the drone frame: one draw per drone) */
function merge(parts){const T=THREE,P=[],N=[],C=[];for(const[g0,m,hex]of parts){const g=g0.index?g0.toNonIndexed():g0.clone();if(m)g.applyMatrix4(m);g.computeVertexNormals();const c=lin(hex);
    const p=g.attributes.position.array,n=g.attributes.normal.array;for(let i=0;i<p.length;i+=3){P.push(p[i],p[i+1],p[i+2]);N.push(n[i],n[i+1],n[i+2]);C.push(c.r,c.g,c.b)}g.dispose();g0.dispose()}
  const o=new T.BufferGeometry();o.setAttribute('position',new T.Float32BufferAttribute(P,3));o.setAttribute('normal',new T.Float32BufferAttribute(N,3));o.setAttribute('color',new T.Float32BufferAttribute(C,3));o.computeBoundingSphere();return o}
const M4=(x,y,z,rx,ry,rz,sx,sy,sz)=>new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx||0,ry||0,rz||0)),new THREE.Vector3(sx||1,sy||1,sz||1));
function canvasTex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=4;return own(t,R.tex)}
let MESH=null;
function meshes(){if(MESH)return MESH;const T=THREE,B=(w,h,d)=>new T.BoxGeometry(w,h,d),Cy=(r,h,s)=>new T.CylinderGeometry(r,r,h,s||12);
  /* a quadcopter: grey body, hazard-orange arms, dark rotor discs, a hook; about 4.5 m across (scaled so it reads at jet speed) */
  const frame=merge([[B(1.5,.5,1.5),null,'#3a3f47'],[B(.9,.25,.9),M4(0,.36,0),'#2a2e34'],
    [B(4.2,.14,.24),M4(0,0,0,0,Math.PI/4,0),'#e8792a'],[B(4.2,.14,.24),M4(0,0,0,0,-Math.PI/4,0),'#e8792a'],
    ...[[1,1],[1,-1],[-1,1],[-1,-1]].flatMap(([sx,sz])=>[[Cy(.12,.4,8),M4(sx*1.48,.2,sz*1.48),'#222'],[Cy(.95,.05,18),M4(sx*1.48,.42,sz*1.48),'#1b1d20']]),
    [Cy(.05,1.1,6),M4(0,-.75,0),'#888'],[B(.5,.06,.5),M4(0,-1.3,0),'#666'],[B(.3,.3,.06),M4(.76,.05,0),'#ff3a2a']]);
  const parcel=merge([[B(1.3,1,1.3),null,'#b98a58'],[B(1.32,.18,.2),M4(0,.3,0),'#e6d9b8'],[B(.2,1.02,1.32),null,'#d9c79c']]);
  /* the silly cargo the swarm is hauling off Maple Heights porches (each one geometry, shared by every drone carrying it) */
  const S_=(r,ws,hs,p0,pl)=>new T.SphereGeometry(r,ws||12,hs||8,0,Math.PI*2,p0||0,pl||Math.PI),Cn=(r,h,s)=>new T.ConeGeometry(r,h,s||10);
  const cargo={parcel,
    grill:merge([[S_(.85,14,8,Math.PI/2,Math.PI/2),null,'#1d1f22'],[S_(.86,14,6,0,Math.PI/2),M4(0,.05,0),'#262a2e'],[B(.5,.1,.14),M4(0,.92,0),'#c0392b'],
      ...[0,2.1,4.2].map(a=>[Cy(.05,1.3,6),M4(Math.cos(a)*.5,-1.05,Math.sin(a)*.5,Math.cos(a)*.25,0,-Math.sin(a)*.25),'#55585c']),[Cy(.18,.12,10),M4(.3,-1.7,0),'#333']]),
    trampoline:merge([[Cy(1.9,.14,24),null,'#2f6fd0'],[Cy(1.6,.16,24),null,'#111'],...[[1,1],[1,-1],[-1,1],[-1,-1]].map(([x,z])=>[Cy(.05,1,6),M4(x*1.3,-.55,z*1.3),'#999'])]),
    gnome:merge([[Cy(.45,.9,10),M4(0,-.2,0),'#2b5fa8'],[S_(.32),M4(0,.45,0),'#f0c8a0'],[Cn(.3,.55,10),M4(0,.22,.18,.5,0,0),'#f2f2f2'],[Cn(.36,.9,10),M4(0,.95,0),'#d6302b'],[B(.6,.18,.4),M4(0,-.7,0),'#3b2a1e']]),
    mailbox:merge([[B(.16,1.8,.16),M4(0,-.6,0),'#6b4a2e'],[B(.6,.55,1.1),M4(0,.5,0),'#3d5f9a'],[Cy(.3,1.1,12),M4(0,.78,0,Math.PI/2,0,0),'#3d5f9a'],[B(.05,.35,.12),M4(.33,.85,.3),'#e23a2a']]),
    flamingo:merge([[S_(.7,14,10),M4(0,0,0,0,0,0,1.5,1,1),'#ff7fb0'],[Cy(.14,1.3,8),M4(.85,.7,0,0,0,-.35),'#ff7fb0'],[S_(.28),M4(1.1,1.35,0),'#ff7fb0'],[Cn(.1,.35,8),M4(1.38,1.3,0,0,0,-1.8),'#222'],
      [Cy(.04,1.1,6),M4(-.1,-1,0),'#ff7fb0'],[Cy(.04,1.1,6),M4(.15,-1,0),'#ff7fb0']]),
    swing:merge([[B(2.4,.12,.8),null,'#f4f1ea'],[B(2.4,.7,.1),M4(0,.38,-.38),'#f4f1ea'],[B(.1,.4,.8),M4(-1.2,.2,0),'#f4f1ea'],[B(.1,.4,.8),M4(1.2,.2,0),'#f4f1ea'],
      [Cy(.02,1.6,4),M4(-1.1,.85,0),'#777'],[Cy(.02,1.6,4),M4(1.1,.85,0),'#777'],[B(2.6,.1,.1),M4(0,1.65,0),'#8a6a4a']])};
  const CARGO=['parcel','grill','trampoline','gnome','mailbox','flamingo','swing'];
  /* packing-peanut confetti: one Points cloud, pooled (one draw call for every burst) */
  const PEAN=320,pg=new T.BufferGeometry(),pp=new Float32Array(PEAN*3).fill(-9999);pg.setAttribute('position',new T.BufferAttribute(pp,3));
  const pm=own(new T.PointsMaterial({color:new T.Color('#fbf6e6'),size:.9,sizeAttenuation:true,transparent:true,opacity:.95,depthWrite:false}),R.mat);
  const chute=merge([[new T.ConeGeometry(1.6,.9,10,1,true),M4(0,2.6,0),'#f2efe6'],[new T.CylinderGeometry(.02,.02,2.2,4),M4(.6,1.4,0,0,0,.25),'#555'],[new T.CylinderGeometry(.02,.02,2.2,4),M4(-.6,1.4,0,0,0,-.25),'#555']]);
  const vc=own(new T.MeshStandardMaterial({vertexColors:true,roughness:.6,metalness:.2}),R.mat),vcs=own(new T.MeshStandardMaterial({vertexColors:true,roughness:.9,side:T.DoubleSide}),R.mat);
  const tracerG=new T.BoxGeometry(.22,.22,12);tracerG.translate(0,0,-6);
  const tracerM=own(new T.MeshBasicMaterial({color:new T.Color(4,2.6,1.1),transparent:true,opacity:.95,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}),R.mat);
  const ringG=new T.TorusGeometry(26,1.3,8,48),ringM=own(new T.MeshBasicMaterial({color:new T.Color(.5,2.2,1),transparent:true,opacity:.75,depthWrite:false,toneMapped:false}),R.mat);
  const ringM2=own(new T.MeshBasicMaterial({color:new T.Color(.55,.6,.6),transparent:true,opacity:.35,depthWrite:false}),R.mat);
  for(const g of[frame,chute,tracerG,ringG,pg,...Object.values(cargo)])own(g,R.geo);
  return MESH={frame,parcel,cargo,CARGO,chute,vc,vcs,tracerG,tracerM,ringG,ringM,ringM2,pean:{g:pg,m:pm,n:PEAN,v:new Float32Array(PEAN*3),t:new Float32Array(PEAN),k:0,pts:null}}}
function droneMesh(kind){const m=meshes(),T=THREE,g=new T.Group();const f=new T.Mesh(m.frame,m.vc);f.scale.setScalar(2.1);g.add(f);const p=new T.Mesh(m.cargo[kind]||m.parcel,m.vc);p.scale.setScalar(1.5);p.position.y=-4;g.add(p);g.userData.parcel=p;
  g.traverse(o=>{if(o.isMesh){o.castShadow=false;o.userData.noBatch=true}});return add(g)}
function parcelChute(kind){const m=meshes(),T=THREE,g=new T.Group();const c=new T.Mesh(m.cargo[kind]||m.parcel,m.vc);c.position.y=kind&&kind!=='parcel'?-.6:0;g.add(c);const ch=new T.Mesh(m.chute,m.vcs);if(kind&&kind!=='parcel')ch.scale.setScalar(1.5);g.add(ch);return add(g)}
/* confetti burst: n packing peanuts out of a point */
function peanuts(p,n,spd){const P_=meshes().pean;if(!P_.pts){P_.pts=new THREE.Points(P_.g,P_.m);P_.pts.frustumCulled=false;P_.pts.renderOrder=5;add(P_.pts)}const a=P_.g.attributes.position.array;
  for(let i=0;i<n;i++){const k=P_.k=(P_.k+1)%P_.n;a[k*3]=p.x;a[k*3+1]=p.y;a[k*3+2]=p.z;const th=Math.random()*6.283,ph=Math.random()*3.1416,s=(spd||14)*(.4+Math.random()*.8);
    P_.v[k*3]=Math.sin(ph)*Math.cos(th)*s;P_.v[k*3+1]=Math.cos(ph)*s*.7+4;P_.v[k*3+2]=Math.sin(ph)*Math.sin(th)*s;P_.t[k]=2.2+Math.random()}P_.g.attributes.position.needsUpdate=true}
function peanutTick(dt){const m=MESH;if(!m||!m.pean.pts)return;const P_=m.pean,a=P_.g.attributes.position.array;let any=false;
  for(let k=0;k<P_.n;k++){if(P_.t[k]<=0)continue;any=true;P_.t[k]-=dt;if(P_.t[k]<=0){a[k*3+1]=-9999;continue}const d=Math.max(0,1-dt*1.8);P_.v[k*3]*=d;P_.v[k*3+2]*=d;P_.v[k*3+1]=P_.v[k*3+1]*d-6*dt;
    a[k*3]+=P_.v[k*3]*dt;a[k*3+1]+=P_.v[k*3+1]*dt;a[k*3+2]+=P_.v[k*3+2]*dt}if(any)P_.g.attributes.position.needsUpdate=true}
/* the blimp: a lumpy grey-green envelope, a gondola, four fins, three engine pods (the targets), a banner with generic markings */
function blimpMesh(){const T=THREE,g=new T.Group();
  const env=new T.Mesh(own(new T.SphereGeometry(1,28,16),R.geo),own(new T.MeshStandardMaterial({color:lin('#8e9784'),roughness:.85}),R.mat));env.scale.set(9,9,31);g.add(env);
  const patch=new T.Mesh(own(new T.SphereGeometry(1,10,8),R.geo),own(new T.MeshStandardMaterial({color:lin('#a59b7a'),roughness:.9}),R.mat));patch.scale.set(3.4,2.4,4);patch.position.set(-6.9,3.2,-6);g.add(patch);/* a patch. Duct tape, probably */
  const tex=canvasTex(2048,384,(x,w,h)=>{x.fillStyle='#efe6c8';x.fillRect(0,0,w,h);x.fillStyle='#c0392b';x.fillRect(0,0,w,26);x.fillRect(0,h-26,w,26);x.fillStyle='#3b2f2a';x.font='900 150px "Arial Narrow",Arial';x.textAlign='center';x.fillText('TOTALLY LEGIT DELIVERIES',w/2,190);
    x.font='700 74px Arial';x.fillText('WE DELIVER* · *TO OURSELVES',w/2,300)});
  const bm=own(new T.MeshStandardMaterial({map:tex,roughness:.8,side:T.DoubleSide}),R.mat),bg=own(new T.PlaneGeometry(40,7.5),R.geo);
  for(const s of[-1,1]){const b=new T.Mesh(bg,bm);b.position.set(s*9.06,0,1);b.rotation.y=s*Math.PI/2;b.scale.x=1;g.add(b)}
  const dark=own(new T.MeshStandardMaterial({color:lin('#3d4045'),roughness:.6,metalness:.3}),R.mat),bx=own(new T.BoxGeometry(1,1,1),R.geo);
  const gon=new T.Mesh(bx,own(new T.MeshStandardMaterial({color:lin('#c9c2ad'),roughness:.7}),R.mat));gon.scale.set(4.2,2.6,11);gon.position.set(0,-10.2,-2);g.add(gon);
  const win=new T.Mesh(bx,own(new T.MeshStandardMaterial({color:lin('#28323a'),roughness:.15,metalness:.5}),R.mat));win.scale.set(4.3,1,8);win.position.set(0,-9.6,-2.5);g.add(win);
  for(const[rx,rz,sx,sy]of[[0,0,.5,8],[0,Math.PI/2,.5,8]]){for(const s of[-1,1]){const f=new T.Mesh(bx,dark);f.scale.set(rz?7:.5,rz?.5:7,6);f.position.set(rz?s*9:0,rz?0:s*9,26);g.add(f)}}
  /* engine pods: left, right, and a pusher on the tail */
  const podG=own(new T.CylinderGeometry(1.5,1.2,4.6,14),R.geo);podG.rotateX(Math.PI/2);const propG=own(new T.CylinderGeometry(2.3,2.3,.12,16),R.geo);propG.rotateX(Math.PI/2);
  const podM=own(new T.MeshStandardMaterial({color:lin('#d9a13b'),roughness:.5,metalness:.4}),R.mat),propM=own(new T.MeshStandardMaterial({color:lin('#202224'),roughness:.6,transparent:true,opacity:.55,depthWrite:false}),R.mat);
  const pods=[];for(const[x,y,z]of[[-12.5,-3,4],[12.5,-3,4],[0,10.4,23]]){const p=new T.Group();p.position.set(x,y,z);const body=new T.Mesh(podG,podM);p.add(body);const pr=new T.Mesh(propG,propM);pr.position.z=2.5;p.add(pr);
    if(y<0){const st=new T.Mesh(bx,dark);st.scale.set(Math.abs(x)-8.5,.4,.8);st.position.set(-Math.sign(x)*(Math.abs(x)-8.5)/2-Math.sign(x)*1.2,0,0);p.add(st)}else{const st=new T.Mesh(bx,dark);st.scale.set(.5,2.2,.8);st.position.y=-1.6;p.add(st)}
    g.add(p);pods.push({g:p,prop:pr,hp:K.podHp,down:false,smokeT:0})}
  g.scale.setScalar(2.3);/* far too big, on purpose: about 140 m nose to tail */
  g.traverse(o=>{if(o.isMesh){o.castShadow=false;o.userData.noBatch=true}});add(g);return{g,env,pods,gon}}
function raftMesh(){const T=THREE,g=new T.Group();const tg=own(new T.TorusGeometry(2.2,.55,8,20),R.geo);tg.rotateX(Math.PI/2);
  g.add(new T.Mesh(tg,own(new T.MeshStandardMaterial({color:lin('#f06a22'),roughness:.6}),R.mat)));const fl=new T.Mesh(own(new T.CircleGeometry(2,16),R.geo),own(new T.MeshStandardMaterial({color:lin('#3b3f44'),roughness:.9}),R.mat));fl.rotation.x=-Math.PI/2;fl.position.y=-.2;g.add(fl);return add(g)}
function ringMesh(){const m=meshes(),r=new THREE.Mesh(m.ringG,m.ringM);r.rotation.y=Math.PI/2;r.renderOrder=3;return add(r)}

/* ---------------- tracers (pooled) ---------------- */
const TR={pool:[],live:[]};
function tracerPool(){const m=meshes();if(TR.pool.length+TR.live.length)return;for(let i=0;i<36;i++){const t=new THREE.Mesh(m.tracerG,m.tracerM);t.visible=false;t.frustumCulled=false;t.renderOrder=4;add(t);TR.pool.push({mesh:t,p:new THREE.Vector3(),v:new THREE.Vector3(),d:0,on:false})}}
function shoot(p,dir,spd){const t=TR.pool.pop();if(!t)return null;t.p.copy(p);t.v.copy(dir).multiplyScalar(spd);t.d=0;t.on=true;t.mesh.visible=true;TR.live.push(t);return t}
function tracerTick(M,dt){const tmp=new THREE.Vector3(),TG=TR.live.length?targets(M):[];for(let i=TR.live.length-1;i>=0;i--){const t=TR.live[i];const step=t.v.length()*dt;const p0=tmp.copy(t.p);t.p.addScaledVector(t.v,dt);t.d+=step;
    let hit=hitTest(TG,p0,t.p);if(hit){onHit(M,hit,t.p);kill(i);continue}
    if(t.d>K.range||t.p.y<.6){kill(i);continue}/* rounds vanish at range or at the ground: they never touch anything but a target */
    t.mesh.position.copy(t.p);t.mesh.lookAt(t.p.x+t.v.x,t.p.y+t.v.y,t.p.z+t.v.z)}
  function kill(i){const t=TR.live[i];t.on=false;t.mesh.visible=false;TR.live.splice(i,1);TR.pool.push(t)}}
/* segment p0->p1 against every live target's sphere */
function hitTest(TG,p0,p1){const d=new THREE.Vector3().subVectors(p1,p0),L=d.length();if(!L)return null;d.multiplyScalar(1/L);let best=null;
  for(const tg of TG){if(!tg.alive())continue;const r=tg.r,c=tg.p;const w=new THREE.Vector3().subVectors(c,p0),t=clamp(w.dot(d),0,L);const q=p0.clone().addScaledVector(d,t);if(q.distanceToSquared(c)<r*r&&(!best||t<best.t))best={tg,t}}return best&&best.tg}

/* ---------------- the targets: drones, blimp pods ---------------- */
function targets(M){const out=[];for(const d of M.drones||[])if(d.st==='fly')out.push({kind:'drone',o:d,p:d.p,v:d.v,r:K.droneR,alive:()=>d.st==='fly'});
  const B=M.blimp;if(B&&B.st==='fly')for(const pd of B.pods)if(!pd.down){const w=pd.g.getWorldPosition(new THREE.Vector3());out.push({kind:'pod',o:pd,p:w,v:B.v,r:K.podR,alive:()=>!pd.down&&B.st==='fly'})}return out}
function onHit(M,tg,at){tone(1300,900,.05,.05);M.hits=(M.hits|0)+1;
  puff(at,1.4,'spark',.25);
  if(tg.kind==='drone'){const d=tg.o;d.hp--;if(d.hp<=0)downDrone(M,d)}
  else{const pd=tg.o;pd.hp--;if(pd.hp<=0&&!pd.down)downPod(M,pd)}}
function downDrone(M,d){const a=A();d.st='fall';d.t=0;M.kills++;
  if(d.parcel){M.parcels++;/* the cargo on its own chute, and the parcels it had stuffed in the frame raining down on little ones */
    chute(M,d.cargo,d.p.clone().add(new THREE.Vector3(0,-4,0)),d.v,1.5);for(let k=0;k<3;k++)chute(M,'parcel',d.p.clone().add(new THREE.Vector3((Math.random()-.5)*6,-1,(Math.random()-.5)*6)),d.v,.7)}
  if(d.mesh.userData.parcel)d.mesh.userData.parcel.visible=false;
  pop(d.p);peanuts(d.p,46,16);tone(320,120,.25,.12);tone(900,1800,.12,.05);
  const esc=LINES.esc[M.kills];if(esc)say(esc[0],esc[1],true);else if(M.kills===1||Math.random()<.3)say('Tower',pick(LINES.kill));a.feed(CARGO_NAME[d.cargo]+' recovered','trust')}
const CARGO_NAME={parcel:'Parcel',grill:'A grill',trampoline:'A trampoline',gnome:'A garden gnome',mailbox:'A whole mailbox',flamingo:'An inflatable flamingo',swing:'A porch swing'};
function chute(M,kind,p,v,sc){if(M.chutes.length>=40){const o=M.chutes.shift();o.g.visible=false;if(o.g.parent)o.g.parent.remove(o.g)}const c=parcelChute(kind);c.position.copy(p);c.scale.setScalar(sc);
  M.chutes.push({g:c,t:0,sc,v:v.clone().multiplyScalar(.25).add(new THREE.Vector3((Math.random()-.5)*4,2,(Math.random()-.5)*4))})}
function downPod(M,pd){const a=A(),B=M.blimp;pd.down=true;pd.prop.visible=false;const n=B.pods.filter(p=>p.down).length;
  pop(pd.g.getWorldPosition(new THREE.Vector3()),true);tone(200,60,.5,.16);say('Tower',LINES.pod[n-1],true);a.feed('Engine pod '+n+' of 3 down','info');B.spitT=Math.min(B.spitT,1);
  if(n>=3){B.st='deflate';B.t=0;B.h=0;B.vel=new THREE.Vector3(0,0,-30);B.wT=0;B.sT=0;M.gunLock=true;trigger(M,false);peanuts(B.p,120,26);setTimeout(()=>say('Tower',LINES.deflate,true),900)}}

/* wave 1: a loose gaggle circling over the river valley south of town, each with a parcel */
/* wave 1: eighteen drones in three silly formations over the river valley south of the post: a conga line round the circle, an arrow
   flying the other way round, and a smiley face hanging in the sky (it turns slowly, so it smiles at everyone) */
const FORM=[...[0,1,2,3,4,5].map(i=>({f:'conga',k:i})),...[[0,0],[-14,-12],[-14,12],[-28,-24],[-28,24],[-40,0]].map(([a,c],i)=>({f:'arrow',k:i,a,c})),
  ...[[-16,14],[16,14],[-22,-4],[-12,-14],[0,-18],[12,-14],[22,-4]].map(([x,y],i)=>({f:'smile',k:i,x,y}))];
function spawnWave1(M){M.drones=M.drones.filter(d=>d.st!=='fly');const C=meshes().CARGO;M.w1t=0;for(let i=0;i<K.w1;i++){const fm=FORM[i%FORM.length];
    const d={w:1,i,fm,p:new THREE.Vector3(W1C.x,90,W1C.z),v:new THREE.Vector3(),hp:K.droneHp,cargo:C[i%C.length],parcel:true,st:'fly',t:0,ph:Math.random()*6};d.mesh=droneMesh(d.cargo);w1Pos(d,0);d.mesh.position.copy(d.p);M.drones.push(d)}}
function w1Pos(d,T_){const fm=d.fm,R0=W1C.R,w=K.w1Spd/R0;
  if(fm.f==='conga'){const th=T_*w-fm.k*.14;d.p.set(W1C.x+Math.cos(th)*R0,82+Math.sin(T_*1.8-fm.k*.9)*5,W1C.z+Math.sin(th)*R0)}/* a conga line: a hop each, in turn */
  else if(fm.f==='arrow'){const th=-T_*w*.85+Math.PI,cx=W1C.x+Math.cos(th)*(R0+40),cz=W1C.z+Math.sin(th)*(R0+40),tx=Math.sin(th),tz=-Math.cos(th),rx=Math.cos(th),rz=Math.sin(th);
    d.p.set(cx+tx*fm.a+rx*fm.c,100+Math.sin(T_*.6)*3,cz+tz*fm.a+rz*fm.c)}
  else{const yaw=T_*.25,cx=W1C.x,cz=W1C.z-30;d.p.set(cx+Math.cos(yaw)*fm.x,118+fm.y+Math.sin(T_*.9)*2,cz+Math.sin(yaw)*fm.x)}}
/* wave 2: north of town; they cruise toward the blimp, scatter when DAD-1 comes, two run under the High Bridge */
function spawnWave2(M){M.drones=M.drones.filter(d=>d.st!=='fly');const C=meshes().CARGO;for(let i=0;i<K.w2;i++){const runner=i<2;
    const p=runner?new THREE.Vector3(294+(i?6:-6),45,-215-i*14):new THREE.Vector3(120+(i%5)*120,62+(i%4)*12,-250-Math.floor(i/5)*90);
    /* the two runners dive under the High Bridge southbound, pull a loop over the deck and run north again over the river (catchable there) */
    const d={w:2,i,runner,cargo:C[(i+3)%C.length],path:runner?[[294,40,-170],[294,11,-105],[294+(i?2:-2),7.5,-64],[294,9,-47],[298,30,-44],[304,46,-80],[310,52,-170],[330+i*30,58,-300]]:null,k:0,
      p,v:new THREE.Vector3(0,0,-K.w2Spd*.6),hp:K.droneHp,parcel:true,st:'fly',t:0,mesh:droneMesh(C[(i+3)%C.length]),ph:Math.random()*6,wait:true,pickT:0,dir:new THREE.Vector3(0,0,-1)};M.drones.push(d)}}
function droneTick(M,dt,jp){const tmp=new THREE.Vector3();M.w1t=(M.w1t||0)+dt;
  for(const d of M.drones){d.t+=dt;
    if(d.st==='fall'){d.v.y-=9.8*dt;d.p.addScaledVector(d.v,dt);d.mesh.rotation.x+=dt*5;d.mesh.rotation.z+=dt*3.4;d.mesh.position.copy(d.p);
      if(d.t>1.3){d.st='gone';d.mesh.visible=false;pop(d.p)}continue}/* breaks up in the air: nothing reaches the ground */
    if(d.st!=='fly')continue;const old=tmp.copy(d.p);
    if(d.w===1){w1Pos(d,M.w1t)}
    else{const near=jp&&jp.distanceTo(d.p)<620;if(near&&d.wait){d.wait=false;if(d.runner&&!M.said.runner){M.said.runner=1;say('Tower',LINES.runner,true)}}
      let want;if(d.wait)want=new THREE.Vector3(0,0,-1);
      else if(d.runner&&d.k<d.path.length){const q=d.path[d.k];want=new THREE.Vector3(q[0]-d.p.x,q[1]-d.p.y,q[2]-d.p.z);if(want.length()<9)d.k++;want.normalize()}
      else{d.pickT-=dt;if(d.pickT<=0){d.pickT=2.5+Math.random()*2.5;/* away from DAD-1, with a sideways jink */const aw=jp?new THREE.Vector3(d.p.x-jp.x,0,d.p.z-jp.z).normalize():new THREE.Vector3(0,0,-1);
          const side=new THREE.Vector3(-aw.z,0,aw.x).multiplyScalar(Math.random()<.5?-.9:.9);d.dir.copy(aw).add(side).normalize();d.dir.y=(Math.random()-.5)*.3}
        want=d.dir.clone();const c={x:(W2Z.x0+W2Z.x1)/2,z:(W2Z.z0+W2Z.z1)/2};if(d.p.x<W2Z.x0||d.p.x>W2Z.x1||d.p.z<W2Z.z0||d.p.z>W2Z.z1){want.set(c.x-d.p.x,0,c.z-d.p.z).normalize();d.pickT=Math.min(d.pickT,1)}
        if(d.p.y<32)want.y=.4;else if(d.p.y>115)want.y=-.4;want.normalize()}
      const spd=d.wait?K.w2Spd*.6:K.w2Spd*(d.runner&&d.k<d.path.length?1.05:1);d.v.lerp(want.multiplyScalar(spd),Math.min(1,dt*1.6));d.p.addScaledVector(d.v,dt)}
    d.v.copy(d.p).sub(old).multiplyScalar(1/Math.max(dt,1e-4));
    d.mesh.position.copy(d.p);d.mesh.rotation.set(clamp(-d.v.z*.012,-.4,.4),Math.sin(d.t*.5+d.ph)*.3,clamp(d.v.x*.012,-.4,.4))}}
function chuteTick(M,dt){for(let i=M.chutes.length-1;i>=0;i--){const c=M.chutes[i];c.t+=dt;c.v.multiplyScalar(Math.max(0,1-dt*1.5));c.v.y=Math.max(c.v.y-9.8*dt,-4.5);c.g.position.addScaledVector(c.v,dt);c.g.rotation.y+=dt*.6;
    /* collected on the way down: after 9 s it shrinks away, still in the air (a parcel never lands on anybody) */
    if(c.t>9){const s=Math.max(0,1-(c.t-9)/1.2);c.g.scale.setScalar(s*(c.sc||1.5));if(s<=0){c.g.visible=false;M.chutes.splice(i,1)}}}}
/* the blimp: north up the river at a walking pace, spits packing peanuts at a jet behind it; pods down: it settles into the river */
function spawnBlimp(M){const m=blimpMesh();M.blimp={...m,st:'fly',p:new THREE.Vector3(BLIMP0.x,BLIMP0.y,BLIMP0.z),v:new THREE.Vector3(0,0,-K.blimpSpd),t:0,spitT:4};m.g.position.copy(M.blimp.p)}
function blimpTick(M,dt,jp){const B=M.blimp;if(!B)return;B.t+=dt;
  if(B.st==='fly'){const n=B.pods.filter(p=>!p.down).length;const spd=K.blimpSpd*(n/3);B.v.set(0,0,B.p.z>BLIMP_STOP?-spd:0);B.p.addScaledVector(B.v,dt);B.g.position.copy(B.p);B.g.rotation.z=Math.sin(B.t*.4)*.03+(B.pods[0].down?-.07:0)+(B.pods[1].down?.07:0);
    for(const pd of B.pods){if(!pd.down)pd.prop.rotation.z+=dt*24;else{pd.smokeT-=dt;if(pd.smokeT<=0){pd.smokeT=.7;puff(pd.g.getWorldPosition(new THREE.Vector3()),3.2,'smoke',1.6)}}}
    /* packing peanuts: a jet close behind it gets a smeared canopy for a moment (harmless) */
    B.spitT-=dt;if(jp&&B.spitT<=0&&jp.distanceTo(B.p)<330&&jp.z>B.p.z+30){B.spitT=7;smear(2.6);peanuts(B.p.clone().add(new THREE.Vector3(0,0,70)),60,22);say('Tower',pick(LINES.peanuts),true);tone(500,240,.3,.06)}}
  /* the third pod: it deflates and whistles round the sky in loops like a let-go balloon, then belly-flops into the river */
  else if(B.st==='deflate'){const T_=B.t;B.h+=dt*(1.6+T_*.15);const sp=46;B.vel.set(Math.sin(B.h)*sp,Math.sin(T_*2.1)*16-1.5,Math.cos(B.h)*sp);B.vel.x+=(294-B.p.x)*.25;
    B.p.addScaledVector(B.vel,dt);B.p.y=Math.max(70,Math.min(170,B.p.y));B.g.position.copy(B.p);B.g.lookAt(B.p.x-B.vel.x,B.p.y-B.vel.y,B.p.z-B.vel.z);B.g.rotateZ(Math.sin(T_*5)*.5+T_*1.4);
    const k=Math.min(1,T_/6);B.env.scale.set(9-3.5*k+Math.sin(T_*13)*.4,9-5*k+Math.cos(T_*11)*.4,31-9*k);
    B.wT-=dt;if(B.wT<=0){B.wT=.3;tone(1500-k*900,1300-k*900,.28,.05)}B.sT-=dt;if(B.sT<=0){B.sT=.1;puff(B.p.clone(),10,'smoke',1.3);if(Math.random()<.4)peanuts(B.p,8,8)}
    if(T_>6.5){B.st='flop';B.t=0;say('Tower',LINES.flop,true)}}
  else if(B.st==='flop'){B.p.x+=(294-B.p.x)*Math.min(1,dt*1.5);B.p.y-=dt*(28+B.t*20);B.g.position.copy(B.p);B.g.rotation.set(0,0,0);B.g.rotateX(.12);
    if(B.p.y<=5){B.p.y=4;B.st='down';B.t=0;B.env.scale.set(7,3.2,23);B.g.position.copy(B.p);
      for(let i=0;i<6;i++)puff(B.p.clone().add(new THREE.Vector3((Math.random()-.5)*90,2,(Math.random()-.5)*120)),30+Math.random()*25,'water',2.2);peanuts(B.p,160,30);tone(90,40,.8,.2);raft(M)}}
  else if(B.st==='down'){B.g.position.y=4+Math.sin(B.t*.8)*.3}}
function raft(M){const a=A(),B=M.blimp,r=raftMesh();r.position.set(B.p.x+46,.1,B.p.z-20);M.raft={g:r,crew:[]};
  /* two of the blimp's crew in the raft: the mixed enemy pool (no single look), never a target (the gun is locked) */
  const looks=[{shirt:'#4a3f5a',pants:'#3a4150',hood:1,shoes:'#111'},{shirt:'#52524f',pants:'#2a2a2a',shoes:'#c0392b'}];
  for(let i=0;i<2;i++){let d=null;try{d=a.makeDude(looks[i])}catch(_){d=null}if(!d)continue;d.root.position.set(r.position.x+(i?.9:-.9),-.35,r.position.z);d.root.rotation.y=i?2.4:-.6;add(d.root);M.raft.crew.push(d)}
  let k=0;for(const[w,t]of LINES.raft){setTimeout(()=>{if(M.state==='go')say(w,t,true)},1200+k*3200);k++}}

/* ---------------- the gun: aim, lead, safety, heat ---------------- */
const G={trig:false,padA:false,acc:0,heat:0,hot:false,refuse:null,refT:0,heatSaid:0,claim:null,sel:null,lead:null};
function gunPose(){const F=JF();const f=new THREE.Vector3(1,0,0).applyQuaternion(F.q),u=new THREE.Vector3(0,1,0).applyQuaternion(F.q);return{f,u,o:F.pos.clone().addScaledVector(f,6.5).addScaledVector(u,1.5)}}
/* the nearest target inside 25 degrees of the nose, with its lead point (where to aim so the rounds meet it) */
function select(M,g){const F=JF();let best=null;for(const tg of targets(M)){const d=new THREE.Vector3().subVectors(tg.p,g.o),dist=d.length();if(dist>1300)continue;const ang=d.normalize().angleTo(g.f);if(ang>25*Math.PI/180)continue;
    const sc=ang+dist/9000;if(!best||sc<best.sc)best={tg,sc,dist,ang}}if(!best)return null;
  const vs=K.vb+F.spd;let t=best.dist/vs,lp=best.tg.p.clone();for(let k=0;k<3;k++){lp=best.tg.p.clone().addScaledVector(best.tg.v,t);t=lp.distanceTo(g.o)/vs}best.lead=lp;best.leadAng=lp.clone().sub(g.o).normalize().angleTo(g.f);return best}
/* null = clear to fire; else the reason (shown on the reticle, said once in a while) */
function unsafe(M,g,dir){const F=JF(),a=A();if(M.gunLock)return'locked';if(inBuilt(F.pos.x,F.pos.z))return'town';
  const PP=HT.People,others=[];for(const L of[a.npcs,a.enemies,a.allies])for(const e of L||[])if(e&&e.pos)others.push(e.pos);if(M.raft)for(const d of M.raft.crew)others.push(d.root.position);
  /* every person model standing in the world (neighbours, staff, pedestrians, givers, the family), live or still loading */
  if(PP&&PP.live){const w=new THREE.Vector3();for(const d of PP.live){if(d===a.P.dude||!d.root.parent||!d.root.visible)continue;/* not the dad in the seat */d.root.getWorldPosition(w);others.push({x:w.x,z:w.z})}}
  for(let s=0;s<=K.range+60;s+=30){const x=g.o.x+dir.x*s,z=g.o.z+dir.z*s;if(inBuilt(x,z))return'town';
    if(s%90===0&&PP&&PP.protectedNear&&PP.protectedNear(x,z,K.safePeople))return'people';
    for(const q of others)if(Math.hypot(q.x-x,q.z-z)<K.safeNpc)return'people'}
  return null}
function trigger(M,on){G.trig=!!on}
function gunTick(M,dt){const F=JF(),a=A(),inJet=F&&F.on&&F.air&&a.CV&&a.CV.type==='jet';
  /* pad A (free in the jet: js/gamepad.js maps RT/LT throttle, RB burner, X gear, Y eject, B look back) */
  let padA=false;try{if(PADON()){const gp=[...(navigator.getGamepads?navigator.getGamepads():[])].find(p=>p&&p.connected);padA=!!(gp&&gp.buttons[0]&&(gp.buttons[0].pressed||gp.buttons[0].value>.5))}}catch(_){}G.padA=padA;
  G.heat=Math.max(0,G.heat-dt*(G.hot?K.coolHot:G.trig||padA?0:K.cool));/* overheated: it cools down whether or not the trigger is held */if(G.hot&&G.heat<K.unlockAt)G.hot=false;
  G.sel=null;G.refuse=null;if(!inJet||M.ph==='home'||M.ph==='board'||M.ph==='takeoff'){G.acc=0;return}
  const g=gunPose();G.sel=select(M,g);const cone=PADON()?K.padCone:K.cone;const assist=G.sel&&G.sel.leadAng<cone;
  const dir=assist?G.sel.lead.clone().sub(g.o).normalize():g.f.clone();G.refuse=unsafe(M,g,dir);
  if(!(G.trig||padA)){G.acc=0;return}
  if(G.refuse){if(a.simT-G.refT>6&&G.refuse!=='locked'){G.refT=a.simT;say('Tower',pick(LINES.safety),true);M.refusals++}G.acc=0;return}
  if(G.hot){if(a.simT-G.heatSaid>8){G.heatSaid=a.simT;a.feed(LINES.heat,'info')}return}
  G.acc+=dt*K.rate;while(G.acc>=1){G.acc-=1;const d=dir.clone();d.x+=(Math.random()-.5)*K.spread*2;d.y+=(Math.random()-.5)*K.spread*2;d.z+=(Math.random()-.5)*K.spread*2;d.normalize();
    if(shoot(g.o,d,K.vb+F.spd)){M.rounds++;G.heat+=K.heat;if(M.rounds%2)tone(170,80,.08,.04)}if(G.heat>=K.lockAt){G.hot=true;break}}}
/* a burst in mid-air: sparks and a puff (FX.explosion would scorch the ground under it) */
function pop(p,big){puff(p,big?7:4.5,'fire',.45);puff(p,big?9:6,'smoke',1.4);if(big)puff(p,12,'smoke',2.2)}
/* the job's own little effects pool (sparks, a fireball flash, a grey puff): a few billboards, no dependency on the game's FX budget */
const PF={list:[]};
function puffMats(){const m=meshes();if(m.puff)return m.puff;const T=THREE,g=own(new T.PlaneGeometry(1,1),R.geo);
  return m.puff={g,mats:{spark:new T.Color(4,3,1.6),fire:new T.Color(3.2,1.5,.5),smoke:new T.Color(.42,.42,.44),water:new T.Color(.85,.92,.96)}},m.puff}
function puff(p,size,kind,life){const a=A(),P_=puffMats();let f=PF.list.find(x=>!x.on);if(!f){if(PF.list.length>=40)return;const m=new THREE.Mesh(P_.g,null);m.frustumCulled=false;m.renderOrder=5;add(m);f={m,on:false,mats:{}};PF.list.push(f)}
  if(!f.mats[kind]){f.mats[kind]=own(new THREE.MeshBasicMaterial({color:P_.mats[kind],transparent:true,depthWrite:false,blending:kind==='smoke'||kind==='water'?THREE.NormalBlending:THREE.AdditiveBlending,toneMapped:false,side:THREE.DoubleSide}),R.mat)}
  f.m.material=f.mats[kind];f.on=true;f.t=0;f.life=life;f.size=size;f.kind=kind;f.m.position.copy(p);f.m.visible=true;f.m.scale.setScalar(size*.3)}
function puffTick(dt){const cam=A().camera;for(const f of PF.list){if(!f.on)continue;f.t+=dt;const k=f.t/f.life;if(k>=1){f.on=false;f.m.visible=false;continue}
    f.m.quaternion.copy(cam.quaternion);f.m.scale.setScalar(f.size*(.3+k*(f.kind==='smoke'||f.kind==='water'?1.4:.9)));const soft=f.kind==='smoke'||f.kind==='water';f.m.material.opacity=soft?.75*(1-k):1-k*k;if(soft)f.m.position.y+=dt*(f.kind==='water'?6:2)}}
const say=(who,t,front)=>{try{A().radio(who,t,front)}catch(_){}};
/* only on a running audio context: a suspended one (no gesture yet, a headless test) never ends scheduled oscillators, so they would pile up */
function tone(f,to,d,g){try{const Au=HT.Audio;if(Au&&Au.ctx&&Au.ctx.state==='running')Au.tone({f,to,type:'square',d,gain:g})}catch(_){}}

/* ---------------- the overlay: reticle, lead, target boxes, landing guidance, the peanut smear ---------------- */
let OV=null;
function overlay(on){if(!on){if(OV){OV.root.remove();OV=null}return}if(OV)return OV;const d=document.createElement('div');d.className='ht-airmail';d.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:18;font-family:"Barlow","Arial Narrow",Arial,sans-serif';
  d.innerHTML='<svg width="100%" height="100%" style="position:absolute;inset:0;overflow:visible"><g data-r="ret" fill="none" stroke-width="2.5"><circle r="22"/><line x1="-34" x2="-12"/><line x1="12" x2="34"/><line y1="-34" y2="-12"/><line y1="12" y2="34"/><circle r="2.5" fill="currentColor"/></g>'+
    '<g data-r="lead" fill="none" stroke-width="2.5"><path d="M0,-11 L11,0 L0,11 L-11,0 Z"/></g><line data-r="tie" stroke-width="1.2" stroke-dasharray="4 5"/><g data-r="boxes"></g></svg>'+
    '<div data-r="panel" style="position:absolute;left:calc(50% - 395px);top:62%;min-width:150px;background:rgba(10,20,14,.55);border:1px solid rgba(125,255,154,.3);border-radius:8px;padding:6px 10px;color:#b9ffc9;font-weight:700;font-size:14px;line-height:1.5;letter-spacing:.04em;display:none"></div>'+
    '<div data-r="why" style="position:absolute;left:50%;top:58%;transform:translateX(-50%);font-weight:800;font-size:clamp(14px,1.7vw,19px);letter-spacing:.06em;color:#ffd0c0;text-shadow:0 2px 4px #000;display:none"></div>'+
    '<div data-r="guide" style="position:absolute;left:calc(50% + 245px);top:62%;min-width:230px;text-align:left;background:rgba(10,20,14,.66);border:1px solid rgba(125,255,154,.35);border-radius:10px;padding:8px 16px;color:#b9ffc9;font-weight:700;font-size:clamp(14px,1.6vw,18px);line-height:1.35;display:none"></div>'+
    '<div data-r="smear" style="position:absolute;inset:0;opacity:0;transition:opacity .4s;background:radial-gradient(ellipse at 30% 40%,rgba(255,252,240,.85) 0 7%,transparent 8%),radial-gradient(ellipse at 62% 35%,rgba(250,248,235,.8) 0 6%,transparent 7%),radial-gradient(ellipse at 48% 62%,rgba(255,255,245,.78) 0 9%,transparent 10%),radial-gradient(ellipse at 75% 66%,rgba(245,243,230,.7) 0 5%,transparent 6%),radial-gradient(ellipse at 20% 72%,rgba(250,250,240,.7) 0 6%,transparent 7%),radial-gradient(ellipse at 40% 22%,rgba(255,255,250,.6) 0 4%,transparent 5%)"></div>';
  document.body.appendChild(d);const q=k=>d.querySelector('[data-r='+k+']');OV={root:d,panel:q('panel'),ret:q('ret'),lead:q('lead'),tie:q('tie'),boxes:q('boxes'),why:q('why'),guide:q('guide'),smear:q('smear'),box:[],smT:0};
  for(let i=0;i<12;i++){const g=document.createElementNS('http://www.w3.org/2000/svg','g');g.innerHTML='<path fill="none" stroke-width="2" d="M-14,-6 V-14 H-6 M6,-14 H14 V-6 M14,6 V14 H6 M-6,14 H-14 V6"/><text y="28" text-anchor="middle" font-size="13" font-weight="700" stroke="none"></text>';g.style.display='none';OV.boxes.appendChild(g);OV.box.push({g,t:g.querySelector('text')})}
  return OV}
function smear(s){if(!OV)return;OV.smT=s;OV.smear.style.opacity='1'}
const show=(el,on)=>{const v=on?'':'none';if(el.style.display!==v)el.style.display=v};
function overlayTick(M,dt){const a=A(),F=JF();const on=F&&F.on&&a.CV&&a.CV.type==='jet'&&a.mode==='mission';if(!on){if(OV)show(OV.root,false);return}const o=overlay(true);show(o.root,true);
  if(o.smT>0){o.smT-=dt;if(o.smT<=0)o.smear.style.opacity='0'}
  const combat=F.air&&(M.ph==='wave1'||M.ph==='wave2'||M.ph==='blimp')&&!M.gunLock;const g=gunPose();
  const P=x=>a.project(x.x,x.y,x.z);const col=G.refuse?'#a7b0b4':G.hot?'#ff9a4a':'#7dff9a';
  if(combat){const bp=P(g.o.clone().addScaledVector(g.f,350));show(o.ret,!bp.behind);o.ret.setAttribute('transform','translate('+bp.x.toFixed(1)+','+bp.y.toFixed(1)+')');o.ret.style.color=col;o.ret.setAttribute('stroke',col);
    const s=G.sel;const lp=s&&P(s.lead);const showL=!!(s&&!lp.behind);show(o.lead,showL);show(o.tie,showL);
    if(showL){const inCone=s.leadAng<(PADON()?K.padCone:K.cone),lc=inCone?'#ffe14a':'#7dff9a';o.lead.setAttribute('transform','translate('+lp.x.toFixed(1)+','+lp.y.toFixed(1)+')'+(inCone?' scale(1.25)':''));o.lead.setAttribute('stroke',lc);
      o.tie.setAttribute('x1',bp.x.toFixed(1));o.tie.setAttribute('y1',bp.y.toFixed(1));o.tie.setAttribute('x2',lp.x.toFixed(1));o.tie.setAttribute('y2',lp.y.toFixed(1));o.tie.setAttribute('stroke',lc)}
    const why=G.refuse==='town'||G.refuse==='people'?'NOT WITH PEOPLE DOWNRANGE · GUN SAFE':G.hot?'CANNON HOT':'';o.why.textContent=why;show(o.why,!!why)}
  else{show(o.ret,false);show(o.lead,false);show(o.tie,false);show(o.why,false)}
  /* boxes on targets (and the approach rings when heading home), with the distance on the nearest */
  const list=[];if(combat)for(const tg of targets(M))list.push({p:tg.p,lab:tg.kind==='pod'?'POD':'DRONE'});
  if(M.ph==='home')for(let i=M.ring;i<RINGS.length&&list.length<1;i++){const r=RINGS[i];list.push({p:new THREE.Vector3(r.x,r.y,RWY.z),lab:'RING '+(i+1)})}
  list.forEach(x=>x.d=x.p.distanceTo(F.pos));list.sort((p,q)=>p.d-q.d);
  for(let i=0;i<o.box.length;i++){const b=o.box[i],x=list[i];if(!x){show(b.g,false);continue}const sp=P(x.p);if(sp.behind||sp.x<-40||sp.y<-40||sp.x>innerWidth+40||sp.y>innerHeight+40){show(b.g,false);continue}
    show(b.g,true);b.g.setAttribute('transform','translate('+sp.x.toFixed(1)+','+sp.y.toFixed(1)+')');const c=x.lab.startsWith('RING')?'#9dffb4':G.sel&&G.sel.tg.p===x.p?'#ffe14a':'#ff8a6a';b.g.querySelector('path').setAttribute('stroke',c);b.t.setAttribute('fill',c);
    const txt=i===0?x.lab+' · '+Math.round(x.d)+' m':'';if(b.t.textContent!==txt)b.t.textContent=txt}
  /* the panel: mail returned, cannon heat, the blimp's pods */
  {const bar=(v,n)=>'▮'.repeat(Math.round(v*n))+'▯'.repeat(n-Math.round(v*n));let h='';
    if(M.ph==='wave1'||M.ph==='wave2'||M.ph==='blimp'||M.ph==='home')h+='MAIL '+M.parcels+' / '+(K.w1+K.w2);
    if(combat)h+='<br><span style="color:'+(G.hot?'#ff9a4a':'inherit')+'">'+(G.hot?'HOT ':'HEAT ')+bar(G.heat/100,8)+'</span>';
    if(M.ph==='blimp'&&M.blimp)h+='<br>PODS '+M.blimp.pods.map(p=>p.down?'✕':'●').join(' ');
    if(o.panel.innerHTML!==h)o.panel.innerHTML=h;show(o.panel,!!h)}
  /* landing guidance (heading home, near the approach): line up, glide path, speed, gear */
  const gd=guidance(M);const gs=gd?gd.join('<br>'):'';if(o.guide.innerHTML!==gs)o.guide.innerHTML=gs;show(o.guide,!!gd)}
function guidance(M){const F=JF();if(M.ph!=='home'||!F.on)return null;const x=F.pos.x,z=F.pos.z,alt=Math.max(0,F.lastAlt||F.pos.y);
  if(!F.air){return F.spd>2?['Down! Hands off: the brakes are on.']:null}
  if(x<RWY.x1-10||x>1500||Math.abs(z-RWY.z)>420)return['Runway 27: come in from the east · follow the rings'];
  const glide=Math.max(0,(x-TD)*SLOPE),dz=z-RWY.z;
  const lineUp=Math.abs(dz)<8?'Centre line ✓':(dz>0?'Drift right of centre · bank left':'Drift left of centre · bank right');
  const gp=alt>glide+12?'High: ease the nose down':alt<glide-10?'Low: nose up a touch':'Glide path ✓';
  const sp=F.spd>66?'Fast: throttle back':F.spd<40?'Slow: a little throttle':'Speed ✓';
  return[lineUp,gp+' · '+sp,F.gear?'Gear down ✓':'Gear: coming down']}

/* ---------------- the landing assist (forgiving): on the final approach it lines you up, levels the wings, holds a gentle sink ---------------- */
let _q,_e,_v,_up;const tmps=()=>{if(!_q){_q=new THREE.Quaternion();_e=new THREE.Euler();_v=new THREE.Vector3();_up=new THREE.Vector3(0,1,0)}};
function assist(M,dt){tmps();const F=JF(),a=A();if(M.ph!=='home'||!F||!F.on||!F.air)return;const x=F.pos.x,z=F.pos.z,alt=F.lastAlt||F.pos.y;
  const f=_v.set(1,0,0).applyQuaternion(F.q),hdg=Math.atan2(-f.x,-f.z),toW=wrap(hdg-Math.PI/2);
  if(M.ga&&(alt>60||x<RWY.x0-150||x>RWY.x1+300))M.ga=false;if(M.ga)return;
  if(!(x>RWY.x0+20&&x<RWY.x1+700&&Math.abs(z-RWY.z)<90&&Math.abs(toW)<.75&&alt<140))return;M.assisted=true;
  const handsOff=Math.abs(F.inp.r)<.3||alt<25&&Math.abs(F.inp.r)<.6;/* it helps, never flies for you: a firm hand on the stick always wins (the last 25 m it lets a little wobble through) */
  /* heading: aim at a point on the centre line ahead */
  if(handsOff){const ahead=Math.max(60,(x-RWY.x1)*.5+40),want=Math.atan2(-(-ahead),-(RWY.z-z));const err=wrap(want-hdg);_q.setFromAxisAngle(_up,clamp(err,-1,1)*Math.min(1,dt*.9));F.q.premultiply(_q)}
  /* wings level below 60 m */
  if(alt<60&&Math.abs(F.inp.r)<.6){const u=new THREE.Vector3(0,1,0).applyQuaternion(F.q),r=new THREE.Vector3(0,0,1).applyQuaternion(F.q),bank=Math.atan2(-r.y,u.y);_q.setFromAxisAngle(f,-bank*Math.min(1,dt*(handsOff?2.5:1.2)));F.q.premultiply(_q)}
  /* glide: nose toward the path, never steeper than -7 degrees near the ground */
  const glide=Math.max(0,(x-TD)*SLOPE),pt=Math.asin(clamp(f.y,-1,1));let want=clamp((glide-alt)*.025-.06,-.22,.05);if(alt<8)want=Math.max(want,x<RWY.x1?-.07:-.05);if(x<RWY.x1&&alt<8&&alt>2.5)want=Math.min(want,-.05);/* over the runway: settle, don't float */if(alt<2.5)want=-.01;/* the flare */
  if(Math.abs(F.inp.p)<.3||alt<20&&Math.abs(F.inp.p)<.6){const side=new THREE.Vector3(0,0,1).applyQuaternion(F.q);_q.setFromAxisAngle(side,(want-pt)*Math.min(1,dt*4.5));F.q.premultiply(_q)}
  F.q.normalize();if(alt<70&&!F.gear){F.gear=1}const pulling=F.inp.p<-.6;/* nose hard up: the pilot is going around; leave the throttle alone *//* the throttle is eased back once at each step (50 m, 25 m, 5 m): after that W / RT moves it again as normal */
  if(!pulling){const st=M.thrStep|0;if(alt<50&&st<1){M.thrStep=1;F.thr=Math.min(F.thr,.3)}if(alt<25&&st<2){M.thrStep=2;F.thr=Math.min(F.thr,.2)}if(alt<5&&st<3){M.thrStep=3;F.thr=Math.min(F.thr,.1)}}
  /* out of runway and still floating: go around (full power, nose up), then come back round to the rings */
  if(x<RWY.x0+70&&alt>1&&!M.ga){M.ga=true;M.thrStep=0;M.ring=0;M.goAround=(M.goAround|0)+1;F.thr=1;F.gear=0;say('Tower',"Go around, DAD-1! Power up, nose up. Come round and try the rings again.",true);_q.setFromAxisAngle(new THREE.Vector3(0,0,1).applyQuaternion(F.q),.25);F.q.premultiply(_q)}}

/* ---------------- the job ---------------- */
let END='';
J.register(ID,{
  def:{giver:'tower',giverName:'Tower',giverLook:{variant:'nb_marcus',shirt:'#55603f',pants:'#4b4f3a'},hood:'maple',title:'Air Mail',
    role:'Fort Sensible Tower · Air traffic, coffee, regrets',place:'Fort Sensible, the apron',
    lines:LINES.brief,obj:'Take DAD-1 up, shoot down the parcel drones over the river, bring down the cargo blimp, and land back at Fort Sensible.',
    crew:[],weapons:[],noGuns:"Not on foot. Today the cannon is on the jet. And only on the jet.",
    from:{x:214,z:211},start:{x:207,z:196},
    unlock:{when:()=>{const s=A()&&A().SV();return!!(s&&s.base&&(s.base.visited||(s.base.jet&&s.base.jet.flights)))}},
    repeatable:true,pay:K.pay,par:K.par,winTrust:0,roam:true,order:85,
    stages:['takeoff','wave1','wave2','blimp','home'],stageLabels:{takeoff:'Take-off',wave1:'The drones',wave2:'The runners',blimp:'The blimp',home:'Home'},failPolicy:'escalate',
    medals:['Finished','22 drones or more and a firm landing','Every drone down, a smooth landing, under 5 minutes'],
    radio:[['Tower',LINES.board]],
    get endLine(){return END||LINES.end[1]}},
  start(M,o){const a=A();freeRes();TR.pool=[];TR.live=[];M.noCars=true;M.drones=[];M.chutes=[];M.kills=0;M.parcels=0;M.rounds=0;M.refusals=0;M.said={};M.ring=0;M.bridge=false;M.gunLock=false;
    M.ph='board';M.blimp=null;M.raft=null;M.air0=null;M.landed=null;M.downT=0;M.airStart=null;M.tdVs=0;M.wasIn=false;M.score=0;END='';G.trig=false;G.heat=0;G.hot=false;
    tracerPool();const e=JET()&&JET().job&&JET().job.ensure();if(e&&a.CV!==e){try{JET().home()}catch(_){}}
    if(G.claim)G.claim();G.claim=HT.Keys&&HT.Keys.claim?HT.Keys.claim('fire',(down)=>{const F=JF();if(!M||M.state!=='go'||!F||!F.on){if(!down)G.trig=false;return false}G.trig=!!down;return true}):null;
    M.crewHash=hpHash();
    M.boardSaid=!!(o&&o.checkpoint)},
  upd(dt,M,F){const a=A(),Jf=JF(),Jt=JET();if(!Jt||!Jf)return;const e=Jt.job&&Jt.job.ensure();if(!e)return;const inJet=Jf.on&&a.CV===e;
    if(M.airStart)airStart(M,e);
    const jp=inJet?Jf.pos:null;
    droneTick(M,dt,jp);chuteTick(M,dt);puffTick(dt);peanutTick(dt);blimpTick(M,dt,jp);tracerTick(M,dt);gunTick(M,dt);
    if(inJet){M.wasIn=true;if(Jf.air)M.lastVs=Jf.vs}
    /* eject: Use twice in the air (no centre-screen prompt for the whole flight: the controls strip lists Eject; the prompt shows only once armed) */
    if(inJet&&Jf.air){const armed=M.ejArm!=null&&a.simT-M.ejArm<3;if(a.useTap){a.useTap=false;if(armed){M.ejArm=null;JET().job.eject()}else{M.ejArm=a.simT;tone(700,700,.12,.05)}}
      if(armed)F.prompt=(PADON()?PB('Y'):KL('use','E'))+' · Again to eject'}
    /* ejected or crashed: the chute opens, then the job ends (retry from the stage) */
    if(M.wasIn&&!inJet&&(Jf.chute||!a.CV)&&M.ph!=='board'){M.downT+=dt;if(!M.downWhy){const s=a.SV();M.downWhy=s&&s.base&&s.base.jet&&(s.base.jet.crashes|0)>(M.crash0|0)?'crash':'eject'}
      F.objs.push(['Under the canopy',false]);if(M.downT>2.6)return a.endMission(false,M.downWhy==='crash'?LINES.crash:LINES.eject,M.downWhy==='crash'?'DAD-1 met the ground':'DAD-1 ejected');return}
    if(M.ph==='board'){if(!M.boardSaid){M.boardSaid=true;a.radio('Tower',"DAD-1 is on the apron by Hangar 2. Ladder's on the left side. Go get 'em.",true)}const ld=ladder(e);F.target={x:ld.x,z:ld.z,label:'DAD-1'};F.objs.push(['Climb into DAD-1 (on the apron by Hangar 2)',false]);
      if(!inJet)F.taps.push({x:ld.x,z:ld.z,r:4.6,txt:'Climb into DAD-1',fn:()=>{try{a.enterCar(e)}catch(_){}}});
      if(inJet){M.ph='takeoff';const s=a.SV();M.crash0=s&&s.base&&s.base.jet?s.base.jet.crashes|0:0;a.feed('Cannon: '+fireKey()+' (in the air, over the river or open country)','info')}return}
    if(M.ph==='takeoff'){F.objs.push(['Take off: runway two-seven, westbound',false]);if(inJet&&Jf.air&&Jf.lastAlt>4){M.air0=M.elapsed;mark(M,'wave1');M.ph='wave1';spawnWave1(M);say('Tower',LINES.w1[0],true);setTimeout(()=>say('Tower',LINES.w1[1]),3500)}
      return}
    if(M.ph==='wave1'){if(!M.drones.length)spawnWave1(M);const left=M.drones.filter(d=>d.w===1&&d.st==='fly');F.objs.push(['Shoot down the parcel drones over the river, south of the post',false]);
      F.objs.push(['Cannon: '+fireKey()+' · the gun is safe over the town and the post',false]);F.target=left.length?near(left,jp):{x:W1C.x,z:W1C.z,label:'Drones'};if(F.target&&!F.target.label)F.target.label='Drones';
      if(!left.length){M.ph='wave2';mark(M,'wave2');spawnWave2(M);say('Tower',LINES.w2[0],true);setTimeout(()=>say('Tower',LINES.w2[1]),5000)}}
    else if(M.ph==='wave2'){const left=M.drones.filter(d=>d.w===2&&d.st==='fly');if(!M.drones.some(d=>d.w===2))spawnWave2(M);
      F.objs.push(['Catch the runners north of town, by the High Bridge',false]);F.objs.push(['Optional: follow one under the High Bridge',M.bridge]);F.target=left.length?near(left,jp):{x:294,z:-200,label:'Runners'};if(F.target&&!F.target.label)F.target.label='Runners';
      if(!left.length){M.ph='blimp';mark(M,'blimp');spawnBlimp(M);say('Tower',LINES.blimp[0],true);setTimeout(()=>say('Tower',LINES.blimp[1]),4000)}}
    else if(M.ph==='blimp'){const B=M.blimp||(spawnBlimp(M),M.blimp);const n=B.pods.filter(p=>!p.down).length;F.objs.push(['Shoot the blimp\'s three engine pods (not the gondola: there are people in it)',n===0]);
      F.target={x:B.p.x,z:B.p.z,label:'The blimp'};
      if(B.st==='down'&&B.t>2.5){M.ph='home';mark(M,'home');say('Tower',pick(LINES.home),true);rings(M)}}
    else if(M.ph==='home'){homeTick(M,dt,F,inJet);if(M.state!=='go')return}
    if(inJet&&Jf.air)bridgeCheck(M);
    /* mail, heat and pods are drawn by the overlay (the job meters sit top centre, on top of the jet's heading readout) */
  },
  vehicle(car,dt){const M=A().M;if(M&&M.def&&M.def.id===ID)assist(M,dt)},
  hud(state){const M=A().M;if(!M)return;state.weapon=null;state.weapons=[];overlayTick(M,1/30)},
  save:M=>({stage:M.cpStage||'takeoff',parcels:M.parcels|0,kills:M.kills|0,bridge:!!M.bridge,air0:M.air0,rounds:M.rounds|0,refusals:M.refusals|0}),
  load(M,s){if(!s)return;M.parcels=s.parcels|0;M.kills=s.kills|0;M.bridge=!!s.bridge;M.air0=s.air0;M.rounds=s.rounds|0;M.refusals=s.refusals|0;
    const stage=s.stage||'takeoff';M.cpStage=stage;if(AIRSTART[stage]){M.airStart=Object.assign({stage},AIRSTART[stage]);M.ph='air'}},
  payout(M,ok){if(!ok)return[];const out=[['Parcels returned ×'+M.parcels,K.perParcel*M.parcels],['Blimp brought down, crew dry-ish',K.blimpPay]];
    if(M.bridge)out.push(['Followed a drone under the High Bridge',K.bridgePay]);const lq=M.landQ|0;out.push(['Landing: '+(['','rough','firm','smooth'][lq]||'down'),K.landPay[lq]||0]);return out},
  medal(M){return M.tier||1},
  end(M,ok){},
  test:{give(a){const s=a.SV();if(s&&s.base)s.base.visited=true},step:(a,t,o)=>bot(a,t,o),
    downAll:M=>{if(M.blimp)for(const pd of M.blimp.pods)if(!pd.down)downPod(M,pd)},/* screenshots: skip to the blimp settling */
    peek:()=>({refuse:G.refuse,heat:Math.round(G.heat),hot:G.hot,tracers:TR.live.length,sel:!!G.sel,trig:G.trig}),
    sample:()=>({stage:'wave2',parcels:4,kills:4,bridge:true,air0:12,rounds:300,refusals:1}),cpNode:false}
});
/* the jet back in the air for a stage retry (the CP snapshot has you on the apron; the job puts DAD-1 where that stage starts) */
function airStart(M,e){tmps();const a=A(),F=JF(),s=M.airStart;
  if(a.CV!==e){if(a.CV)try{a.exitCar()}catch(_){}e.pos.set(s.x,0,s.z);e.yaw=s.yaw;try{a.syncCar(e);a.enterCar(e)}catch(_){}return}
  if(!F.on)return;F.air=true;F.pos.set(s.x,s.y,s.z);F.q.setFromEuler(_e.set(0,s.yaw+Math.PI/2,0,'YZX'));F.spd=s.spd;F.thr=.7;F.gear=0;F.gearK=0;F.lastAlt=s.y;F.vs=0;F.prev=null;
  try{HT.OpenWorld.buildNear&&HT.OpenWorld.buildNear(s.x,s.z)}catch(_){}
  M.airStart=null;M.wasIn=true;if(M.air0==null)M.air0=M.elapsed;const st=s.stage;M.ph=st==='home'?'home':st;const sv=a.SV();M.crash0=sv&&sv.base&&sv.base.jet?sv.base.jet.crashes|0:0;
  if(st==='wave1')spawnWave1(M);else if(st==='wave2')spawnWave2(M);else if(st==='blimp')spawnBlimp(M);else if(st==='home')rings(M)}
function mark(M,stage){M.cpStage=stage;A().CP.mark(stage)}
function ladder(e){const v=new THREE.Vector3();try{e.obj.userData.ladder.getWorldPosition(v)}catch(_){v.set(e.pos.x,0,e.pos.z)}return{x:v.x,z:v.z}}
function near(list,jp){let b=null,bd=1e18;for(const d of list){const k=jp?d.p.distanceToSquared(jp):0;if(k<bd){bd=k;b=d}}return b?{x:b.p.x,z:b.p.z}:null}
function bridgeCheck(M){const F=JF(),HB=JET().HB;if(!HB||M.bridge)return;const p=F.pos,pr=M.bPrev;M.bPrev=p.clone();if(!pr)return;
  if((pr.z-HB.z)*(p.z-HB.z)<=0&&p.x>HB.x0&&p.x<HB.x1&&p.y<HB.deck-1.3&&p.y>0&&M.ph==='wave2'){M.bridge=true;say('Tower',pick(LINES.bridge),true);A().feed('Bonus · under the High Bridge','trust')}}
function rings(M){M.ringM=RINGS.map(r=>{const m=ringMesh();m.position.set(r.x,r.y,RWY.z);return m});M.ring=0}
function homeTick(M,dt,F,inJet){const a=A(),Jf=JF();
  if(M.ringM)M.ringM.forEach((m,i)=>{m.material=i===M.ring?meshes().ringM:meshes().ringM2;m.visible=i>=M.ring});
  if(inJet&&Jf.air){const p=Jf.pos,pr=M.hPrev||p.clone();M.hPrev=p.clone();/* a ring counts when you fly through its plane westbound, within 40 m of its centre (later rings count too) */
    for(let i=M.ring;i<RINGS.length;i++){const q=RINGS[i];if(pr.x>=q.x&&p.x<q.x&&Math.hypot(p.y-q.y,p.z-RWY.z)<40){M.ring=i+1;tone(880,1320,.18,.07);if(M.ring===1)A().feed('Approach ring 1 · the jet will help you line up from here','info')}}}
  const r=RINGS[M.ring];
  F.objs.push(['Head home: runway two-seven at Fort Sensible, from the east',false]);F.objs.push(['Approach rings · '+M.ring+'/'+RINGS.length,M.ring>=RINGS.length]);
  F.target=r?{x:r.x,z:RWY.z,label:'Approach ring '+(M.ring+1)}:{x:RWY.x1,z:RWY.z,label:'Runway 27'};
  if(inJet&&Jf.air)M.tdVs=Jf.vs;
  if(inJet&&!Jf.air&&!M.landed&&M.air0!=null){M.landed={vs:M.lastVs||M.tdVs||0,z:Jf.pos.z,x:Jf.pos.x};}
  if(M.landed&&inJet&&Jf.air)M.landed=null;/* a bounce or a touch-and-go */
  if(M.landed&&inJet&&!Jf.air){Jf.thr=Math.min(Jf.thr,0);Jf.spd=Math.max(0,Jf.spd-10*dt);/* the job's extra braking: a long float still stops on the runway *//* rolling out: the brakes */const base=HT.Base&&HT.Base.def&&HT.Base.def(),f=base&&base.fence,inPost=f&&Jf.pos.x>f.x0-40&&Jf.pos.x<f.x1+40&&Jf.pos.z>f.z0-40&&Jf.pos.z<f.z1+40;
    if(!inPost){F.objs.push(['That\'s not Fort Sensible. Take off again and come home',false,'warn']);M.landed=null;Jf.thr=Jf.thr;return}
    if(Jf.spd<1.5)finish(M)}}
function finish(M){const a=A(),L=M.landed;const vs=Math.abs(L.vs||0),off=Math.abs(L.z-RWY.z),onRw=L.x>RWY.x0&&L.x<RWY.x1&&off<9;
  M.landQ=onRw&&vs<3&&off<5?3:onRw&&vs<5.5?2:1;const t=M.air0!=null?M.elapsed-M.air0:999;M.flightT=Math.round(t);
  M.score=M.parcels*100+(M.bridge?300:0)+M.landQ*100+Math.max(0,Math.round((330-t)*2));
  M.tier=M.parcels>=K.w1+K.w2&&M.landQ>=3&&t<300?3:M.parcels>=22&&M.landQ>=2?2:1;
  END=LINES.end[M.tier];say('Tower',LINES.land[M.landQ],true);let k=0;for(const[w,tx]of LINES.tier[M.tier]){setTimeout(()=>say(w,tx),1500+k*2600);k++}
  a.addTrust((M.replay?.25:1)*M.tier,'maple');M.hurt=hpHash()!==M.crewHash;
  try{a.exitCar()}catch(_){}/* out on the runway beside her: the flight HUD goes away under the result card */
  a.endMission(true)}
/* the result card: this job's numbers in place of the generic ones (the porch.js pattern; filled from the HUD hook while paused) */
J.on('hud',()=>{const a=A(),M=a&&a.M;if(!M||!M.def||M.def.id!==ID||M.state==='go'||M.resDone||typeof document==='undefined')return;const r=document.querySelector('.ht-result .col');if(!r)return;M.resDone=true;
  const cells=[...r.querySelectorAll('.ht-stats > div')];const set=(d,k,v,sub)=>{if(!d)return;d.innerHTML='';const b=document.createElement('b'),sp=document.createElement('span');b.textContent=k;sp.className='ht-num';sp.textContent=v;d.appendChild(b);d.appendChild(sp);if(sub){const sm=document.createElement('small');sm.textContent=sub;d.appendChild(sm)}};
  const by=k=>cells.find(d=>{const b=d.querySelector('b');return b&&b.textContent.trim().toLowerCase()===k});const pods=M.blimp?M.blimp.pods.filter(p=>p.down).length:0;
  set(by('neutralized'),'Cargo returned',M.parcels+'/'+(K.w1+K.w2),'grills, gnomes, a porch swing');set(by('zip-tied'),M.state==='won'?'Landing':'Blimp pods',M.state==='won'?(['—','Rough','Firm','Smooth'][M.landQ|0]||'—'):pods+'/3',M.state==='won'?(M.bridge?'and under the High Bridge':''):'')});
/* everybody's health, to show the cannon never touched a person (dev/jobs/airmail.js reads it) */
function hpHash(){const a=A();let s='';for(const L of[a.npcs,a.enemies,a.allies])for(const e of L||[])s+=(e.hp|0)+',';return s+'|'+(a.P?a.P.hp|0:0)}
/* the system side: dress the controller when he's handing out the job, keep one of him (the cab stands empty while he's down here), clean up */
(function hook(){if(!J.on){setTimeout(hook,60);return}
  J.on('pose',()=>{try{roles();const a=A();if(!a)return;const M=a.M,run=M&&M.def&&M.def.id===ID&&M.state==='go';
    if(!run&&(R.objs.length||OV||G.claim)){overlay(false);if(G.claim){G.claim();G.claim=null}G.trig=false;freeRes();TR.pool=[];TR.live=[]}
    if(a.mode==='hub'){const n=(a.npcs||[]).find(n=>n.id==='tower');if(n&&n.dude&&!n.dude._staff&&HT.Staff)HT.Staff.dress(n.dude);const cab=HT.Staff&&HT.Staff.S&&HT.Staff.S.d;if(cab&&n)cab.root.visible=false}}catch(e){if(!hook.err){hook.err=1;console.warn('[airmail]',e)}}})})();

/* ---------------- the scripted pilot (dev/jobs-check.js, dev/jobs/airmail.js): keys (or the fake pad), the Fire action, no teleporting in the air ---------------- */
const BOT={};
function bot(a,t,o){const M=a.M,Jt=JET(),F=JF();if(!M||!Jt||!F)return;if(BOT.M!==M||BOT.ph!==M.ph){BOT.M=M;BOT.ph=M.ph;BOT.entry=false;BOT.brk=0}const k=a.keys,pad=!!window.__AM_PAD;BOT.o=o||{};
  const set=(c)=>{/* c: roll -1..1 (right +), pitch -1..1 (nose up +), thr 0..1, fire */
    if(pad)return padSet(c);
    k.a=c.roll<-.18;k.d=c.roll>.18;k[' ']=c.pitch>.15;k.q=c.pitch<-.15;
    if(c.thr!=null){k.w=F.thr<c.thr-.04;k.s=F.thr>c.thr+.04}else{k.w=false;k.s=false}
    const want=!!c.fire;if(want!==!!BOT.fire){BOT.fire=want;try{HT.Keys.fireInput(want,'kb')}catch(_){}}};
  if(M.ph==='board'){const e=Jt.job.ensure(),ld=ladder(e);if(!a.CV){if(Math.hypot(a.P.pos.x-ld.x,a.P.pos.z-ld.z)>4.4){const rx=Math.cos(e.yaw),rz=-Math.sin(e.yaw),sd=Math.sign((ld.x-e.pos.x)*rx+(ld.z-e.pos.z)*rz)||1;a.P.pos.set(ld.x+rx*sd*1.6,0,ld.z+rz*sd*1.6);a.collide(a.P.pos,.35)}else if(t%6===0)a.useTap=true}return}
  if(M.ph==='air'||M.airStart)return set({roll:0,pitch:0,thr:.7});
  if(!F.on){set({roll:0,pitch:0});return}
  if(!F.air){if(M.landed||M.ph==='home')return set({roll:0,pitch:0,thr:0});return set({roll:0,pitch:0,thr:1})}/* the rotate assist lifts her off at speed */
  if(BOT.o.fail&&M.ph==='wave1'&&M.elapsed-(M.air0||0)>14){return set({roll:0,pitch:-1,thr:1})}/* --retry: fly it into the ground */
  const st=Jt.state();let tgt=null,thr=.85,fire=false;
  if(M.ph==='takeoff'){tgt={x:st.x-400,y:90,z:st.z}}
  else if(M.ph==='wave1'||M.ph==='wave2'||M.ph==='blimp'){const g=gunPose();const s=G.sel;
    let aim=null;const list=targets(M);let n=null,nd=1e9;for(const tg of list){const d=tg.p.distanceTo(F.pos);if(d<nd){nd=d;n=tg}}
    if(s&&s.ang<.5){aim=s.lead}else if(n)aim=n.p.clone().addScaledVector(n.v,nd/(K.vb+st.spd));
    if(!aim)aim=M.ph==='wave1'?new THREE.Vector3(W1C.x,90,W1C.z):M.ph==='wave2'?new THREE.Vector3(294,70,-250):new THREE.Vector3(294,90,-600);
    tgt={x:aim.x,y:aim.y,z:aim.z};
    /* too close: break off and come round again */
    if(nd<110&&(!s||s.leadAng>.2)){BOT.brk=a.simT+3.2}
    if(BOT.brk>a.simT){const away=new THREE.Vector3(F.pos.x-aim.x,0,F.pos.z-aim.z).normalize();tgt={x:F.pos.x+away.x*300+(-away.z)*200,y:Math.max(aim.y,80),z:F.pos.z+away.z*300+away.x*200}}
    /* inside the built-up box: get out of it first (the gun is safe there anyway) */
    if(inBuilt(F.pos.x,F.pos.z)&&M.ph==='wave1'&&!aim)tgt={x:294,y:90,z:420};
    thr=nd<450?.32:.9;if(G.hot)fire=false;fire=!!(s&&s.leadAng<K.cone*.9&&!G.refuse&&s.dist<700&&!G.hot)}
  else if(M.ph==='home'){const r=RINGS[M.ring];if(r){const E={x:1320,y:100,z:RWY.z};if(M.ring===0&&!BOT.entry){/* round the east side of town to the entry point, then the rings */
        tgt=F.pos.x<520&&F.pos.z<260?{x:620,y:110,z:-60}:E;if(Math.hypot(F.pos.x-E.x,F.pos.z-E.z)<140)BOT.entry=true}else{/* on the extended centre line: a cross-track controller (heading west, turned toward the line) */const want=Math.PI/2-Math.atan((F.pos.z-RWY.z)/110);tgt={x:F.pos.x-Math.sin(want)*300,y:r.y,z:F.pos.z-Math.cos(want)*300};if(F.pos.x<r.x-30){BOT.entry=false}}thr=.5}/* missed it: go round */
    else{tgt={x:RWY.x0,y:0,z:RWY.z};thr=.35}}
  const c=pilot(st,tgt,M.ph==='home'&&M.ring>=1);c.thr=thr;c.fire=fire;
  /* --sloppy (dev/jobs/airmail.js landing): a clumsy pilot: random stick wobble, a lazy throttle hand, late corrections */
  if(BOT.o.sloppy){const k=BOT.o.sloppy;if(!BOT.sl||a.simT>BOT.sl.until)BOT.sl={until:a.simT+.4+Math.random()*.8,r:(Math.random()-.5)*2*k,p:(Math.random()-.5)*1.4*k,t:(Math.random()-.3)*.5*k};
    c.roll=clamp(c.roll*(1-k*.4)+BOT.sl.r,-1,1);c.pitch=clamp(c.pitch*(1-k*.4)+BOT.sl.p,-1,1);c.thr=clamp(c.thr+BOT.sl.t,0,1)}
  if(M.ph==='home'&&!RINGS[M.ring]&&!BOT.o.sloppy){c.roll=0;c.pitch=0}/* the assist flies the last bit (a sloppy pilot keeps fiddling) */
  set(c)}
function pilot(st,T,landing){const dx=T.x-st.x,dz=T.z-st.z,dist=Math.hypot(dx,dz)||1,hd=Math.atan2(-dx,-dz),err=wrap(hd-st.hdg);
  const wantBank=-clamp(err*1.7,-1.05,1.05);let roll=clamp((wantBank-st.bank)*2.2,-1,1);
  let wantP=clamp(Math.atan2(T.y-st.y,dist)*1.3,-.3,.35);if(!landing){if(st.alt<35&&wantP<.05)wantP=.12;if(st.alt<18)wantP=.3}/* the low-altitude floor, except on the approach */
  const pitch=clamp((wantP-st.pitch)*5,-1,1)*(Math.abs(st.bank)>1.2?.3:1);return{roll,pitch}}
function padSet(c){const P=window.__pad;if(!P)return;const F=JF();const sh=v=>Math.sign(v)*Math.sqrt(Math.min(1,Math.abs(v)));/* the pad squares the stick (fine control near centre): undo it so small corrections still move */
  const ax=[sh(c.roll)*(window.__AM_PAD.rs||1),sh(-c.pitch)*(window.__AM_PAD.ps||1),0,0];
  const b={0:c.fire?1:0};const thrUp=c.thr!=null&&F.thr<c.thr-.04,thrDn=c.thr!=null&&F.thr>c.thr+.04;b[7]=thrUp?1:0;b[6]=thrDn?1:0;P.set({axes:ax,buttons:b});try{HT.Pad._tick(window.__AM_PAD.t=(window.__AM_PAD.t||1000)+33)}catch(_){}}
})();
