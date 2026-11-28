# Air Mail: DAD-1 and the porch pirates' air force

An optional, repeatable side job at Fort Sensible (not in `STORY_ORDER`; nothing is gated on it). The porch pirates have gone
airborne: cargo drones lift parcels off Maple Heights porches and haul them out over the river to a slow, ugly cargo blimp. The
tower controller (the same olive-uniformed model as the man in the cab, `js/staff.js`; the cab stands empty while he's on the
apron) clears DAD-1 to "return the mail to sender". It opens once you've been to the post (`SAVE.base.visited`) or flown the jet.

| File | What it does |
|---|---|
| `js/jobs/airmail.js` | The job: giver, stages, drones, blimp, the cannon (only while the job runs), tracers, overlay, approach rings, landing assist, scoring, the scripted pilot. |
| `js/jet.js` | One appended block at the end, `Jet.job.ensure()` / `Jet.job.eject()`. Nothing above it changed (flight model, crash, eject and respawn code are untouched). |
| `js/jobs/_registry.js` | `'airmail'` added to `FILES`. |
| `dev/jobs/airmail.js` | Safety, controller, mouse, saves, screenshots, frame time. Screenshots in `dev/shots/airmail/`. |

## Flow (4-5 minutes for a person; the scripted pilot does it in under 3)

1. **Giver** on the apron by the motor pool; drive into the ring next to him. Walk to DAD-1 (marker on the ladder), E to climb in.
2. **Take-off** on runway 27 with the jet's own controls and prompts.
3. **Wave 1**: seven drones, each with a parcel, circling in a loose gaggle over the river valley south of the post.
4. **Wave 2**: five faster drones north of town. When DAD-1 comes within ~600 m they scatter and jink away from you; two dive
   **under the High Bridge** (follow one under for a bonus; never required).
5. **The blimp** ("TOTALLY LEGIT DELIVERIES · NO RETURNS · NO REFUNDS · NO EYE CONTACT") lumbers north up the river. Shoot its three
   engine pods. Sit on its tail and it spits packing peanuts: the canopy smears white for a couple of seconds, nothing else. All three
   pods down: the gun locks, the blimp settles into the river and two crew sit in an orange raft and complain on the radio.
6. **Home**: east of town to runway 27's extended centre line, then three approach rings on a ~3.4° glide path. Stop on the runway.

Ejecting or crashing fails the job (after the canopy opens); the fail card offers **Retry from <stage>**: an air stage puts DAD-1
back in the air on the way to it (wave 1 south of the post, wave 2 north-east of town, the blimp up the river, home 1 km east of the
runway). Stages: `takeoff`, `wave1`, `wave2`, `blimp`, `home`.

## The cannon

* Fire: the **Fire** action (mouse button by default, rebindable; claimed through `HT.Keys.claim('fire')` only while the job runs),
  or pad **A** (free in the jet: the pad's RT/LT are throttle). The prompt names whichever is in use.
* 11 rounds/s, heat instead of ammo (overheat at 100 locks it until it cools to 35; it cools whatever you hold). HUD meter.
* Reticle at the boresight (350 m), a **lead diamond** on the selected target (the nearest within 25° of the nose), joined by a
  dotted line. Inside the aim-assist cone (9° mouse/keys, 12° pad) the diamond turns yellow and the rounds go to the lead point.
* 36 pooled tracers (one shared geometry and material); the job's own pool of 40 billboards for sparks, flashes and puffs (it does
  not use `HT.FX`: a stream of `FX.impact` calls in the headless harness grew Chromium past 10 GB, see Weaknesses).
* Hit points: drones 3 rounds; each engine pod 20. Drones are about 9 m across (scaled up so they read at jet speed), with a box and distance on screen.

### Safety (non-negotiable; `node dev/jobs/airmail.js safety` checks each)

* Targets are machines only: drones and engine pods. Rounds test nothing else: no damage to people, cars or buildings; they vanish at
  850 m or at the ground.
* The gun refuses, with the HUD line "NOT WITH PEOPLE DOWNRANGE · GUN SAFE" and a tower line every few seconds, when:
  the jet, or any point along its line of fire, is over the **built-up area** (the whole map except the south-east meadow, plus 40 m:
  the town, the post, the strip); or any person model in the world (neighbours, staff, givers, the family, NPCs, the raft crew) is
  within 90 m of the line; or a child or family member is within 150 m of it (`HT.People.protectedNear`).
* All combat is staged over the river valleys and open country, so a player rarely meets the refusal.
* Downed drones tumble and break up in the air; parcels drift on little chutes and are "collected" (shrink away) after 9 s, still
  in the air. Nothing lands on anybody.
* The blimp crew are the only people: two from the mixed enemy look pool, unarmed, in a raft. The gun is locked once the pods are down.

## Landing (guided and forgiving)

* Three rings on the glide path (the next one bright, the rest grey), a ring marker with its distance, and a guidance panel:
  centre line, glide path (high / low / on), speed (fast / slow / ok), gear.
* On the final approach (heading roughly west, within 90 m of the centre line, under 140 m) the job's `vehicle` hook (it runs before
  the jet's flight model each frame) gently: turns you onto the centre line when your hands are off the roll, levels the wings below
  60 m, steers the nose toward the glide path, puts the gear down, eases the throttle back, flares at 2.5 m. Still airborne with the
  runway running out: an automatic **go-around** (full power, nose up) and the rings start again.
* After touchdown the brakes go on; stopped inside the post's fence wins. Landing quality: **smooth** (on the runway, under 3 m/s,
  within 5 m of the centre line), **firm** (on the runway, under 5.5 m/s), else **rough**.

## Scoring and pay

Base pay $120 (repeatable side jobs pay $40-150 base; Honey-Do Blitz, the closest in length, is $150 + points). Payout lines: parcels
returned × $8 (12 max), blimp $40, the bridge bonus $30, landing smooth $30 / firm $10 / rough $0. Par time 300 s ("Quick work").
The game's own lines (trust multiplier, the no-injury bonus, quick work) apply on top, as for every job.

| Tier (medal) | Needs | Trust (Maple) | Radio |
|---|---|---|---|
| 3 · gold | all 12 parcels, smooth landing, under 5 minutes from wheels-up | +3 | Tower and Jen |
| 2 · silver | 10+ parcels, firm or better | +2 | Tower and Doug |
| 1 · bronze | finished | +1 | Tower and Gary |

The result card's one line is the tower's, per tier. `M.score` (calendar best) = parcels × 100 + bridge 300 + landing × 100 + a time bonus.
Saves: job gains (cash, trust) are only committed on a win (`HT.Save.jobOpen/jobCommit/jobRollback`); quitting mid-job keeps nothing.

## Tests

```
node dev/jobs-check.js airmail --retry --replay     # giver, brief, drive, scripted win, fail (crash) -> retry from the stage -> win, calendar replay
node dev/jobs/airmail.js [safety] [pad] [mouse] [saves] [shots] [perf]   # SHOT=03 node dev/jobs/airmail.js shots: one picture
```

The mission HUD (mail, heat, pods) and the landing guidance are drawn by the job's overlay beside the flight HUD, not as job meters:
the job meters sit top centre, on top of the jet's heading readout.

Frame time (SwiftShader, 1280×720, same spot north of town, world built around it): free flight 9.2 ms draw + 14.2 ms sim; wave 2
with the cannon firing (7-8 tracers in the air, 4 drones) 10.2 ms draw + 13.8 ms sim.

## Weaknesses (honest)

* The drones are simple: wave 1 circles, wave 2 flees with jinks inside a box. No formation flying beyond a loose gaggle.
* The aim assist is generous on purpose; a good player will clear the waves quickly.
* The landing assist moves the jet's attitude from outside the flight model (the job's `vehicle` hook nudges `HT.Jet.F.q`); it never
  touches jet.js, but a later change to the flight model's hands-off levelling could change how strongly it pulls.
* The raft crew are tiny from the air and just sit; the complaining is on the radio.
* Parcels are "collected" in mid-air rather than landing somewhere you can see.
* The bridge and the far country only stream in on drawn frames; headless tests that step without drawing call `OW.buildNear` first.
* Memory in the headless harness (SwiftShader, one shared container limit): a flight briefly peaks at 5-8 GB of Chromium and
  then falls back to ~3 GB (garbage, freed). `HT.FX.impact` called many times a second pushed it past 10 GB, which is why the job
  has its own effects pool. Between runs nothing accumulates: geometries/textures in `renderer.info` (213/103), DOM nodes (~520),
  the JS heap (~100 MB), the jet (never rebuilt) and the hooks (registered once; the fire claim released at job end) are the same
  before run 1, after run 1 and after run 2. A long `--retry --replay` in one page can still hit the container limit on a bad
  peak; run the flags separately if it does. The screenshot run uses one browser per picture.
