import { BossCamera } from '../src/core/camera.ts';
let ok = true; const chk = (c: boolean, m: string) => { if (!c) { ok = false; console.error('FALLO', m); } };
const c = new BossCamera();
const base = { marioHalfW: 8, bowserOnScreen: true, axeLimit: 1000, keepOnRight: false, mapW: 4000, scrollsLeft: true };
// Arena: the camera advances 150 px/s while Mario is right of 51.2, stops at the axe limit.
let cam = 500;
for (let i = 0; i < 60; i++) cam = c.step(cam, 1 / 60, { ...base, marioX: cam + 200 });
chk(Math.abs(cam - 650) < 1, `arena advances 150 px/s (${cam})`);
for (let i = 0; i < 600; i++) cam = c.step(cam, 1 / 60, { ...base, marioX: Math.min(cam + 200, 1400) });
chk(Math.abs(cam - 1000) < 1e-6, `arena stops at axe limit (${cam})`);
// Mario at the left edge of the arena does not pull the camera.
cam = c.step(600, 1 / 60, { ...base, marioX: 640 });
chk(Math.abs(cam - 588.8) < 1e-6, `Mario left of 51.2 pulls the camera back (${cam})`);
// Mario beyond 504 pushes it.
cam = c.step(600, 1 / 60, { ...base, marioX: 600 + 520, axeLimit: 5000 });
chk(cam > 600 + 2, 'Mario pushes at the right edge');
// After the axe: kept near the right edge.
cam = c.step(1000, 1 / 60, { ...base, bowserOnScreen: false, keepOnRight: true, axeLimit: null, marioX: 1000 + 400 });
chk(cam === 1000, 'afterAxe: no scroll before the right edge');
cam = c.step(1000, 1 / 60, { ...base, bowserOnScreen: false, keepOnRight: true, axeLimit: null, marioX: 1000 + 500 });
chk(Math.abs(cam - (1000 + 500 - 496)) < 1e-6, `afterAxe: follows at 512-hw-8 (${cam})`);
// Wall ON (no left scroll): pushed at 240, never goes back.
cam = c.step(1000, 1 / 60, { ...base, bowserOnScreen: false, scrollsLeft: false, axeLimit: null, marioX: 1000 + 300 });
chk(Math.abs(cam - 1060) < 1e-6, `wall: camera pushed at 240 (${cam})`);
cam = c.step(1000, 1 / 60, { ...base, bowserOnScreen: false, scrollsLeft: false, marioX: 1000 + 100 });
chk(cam === 1000, 'wall: never scrolls back');
// Wall OFF: follows Mario back to the centre, clamped at the level start.
cam = c.step(1000, 1 / 60, { ...base, bowserOnScreen: false, marioX: 1000 + 100 });
chk(Math.abs(cam - 844) < 1e-6, `no wall: camera follows back (${cam})`);
cam = c.step(100, 1 / 60, { ...base, bowserOnScreen: false, marioX: 120 });
chk(cam === 0, 'no wall: clamped at 0');
// Bowser gone: smooth re-centring at 150 px/s.
const c2 = new BossCamera();
cam = 1000; for (let i = 0; i < 10; i++) cam = c2.step(cam, 1 / 60, { ...base, marioX: cam + 300 });
cam = c2.step(cam, 1 / 60, { ...base, bowserOnScreen: false, marioX: cam + 40 });
chk(cam < 1100 && cam > 900, `re-centring after the arena (${cam})`);
// The camera never passes the axe, also without Bowser.
cam = c.step(900, 1 / 60, { ...base, bowserOnScreen: false, axeLimit: 905, marioX: 900 + 500 });
chk(cam === 905, 'axe limit applies without Bowser');
// Exit: Mario walks at 175 at the right edge, then brakes; the camera keeps 175 px/s all the way until he is centred.
{
  const c3 = new BossCamera(); let cm = 1000, mx = 1000 + 496, vx = 175; const speeds: number[] = [];
  const ex = { ...base, bowserOnScreen: false, keepOnRight: true, axeLimit: null };
  for (let k = 0; k < 30; k++) { mx += vx / 60; const before = cm; cm = c3.step(cm, 1 / 60, { ...ex, marioX: mx, marioVx: vx }); speeds.push((cm - before) * 60); }
  for (let k = 0; k < 400 && !c3.exitDone; k++) { vx = Math.max(0, vx - 3); mx += vx / 60; const before = cm; cm = c3.step(cm, 1 / 60, { ...ex, atExit: true, marioX: mx, marioVx: vx }); speeds.push((cm - before) * 60); }
  const moving = speeds.slice(1, -2);
  chk(moving.every((v) => Math.abs(v - 175) < 2), `constant camera speed through the braking (${Math.min(...moving).toFixed(1)}..${Math.max(...moving).toFixed(1)})`);
  chk(c3.exitDone && Math.abs(mx - cm - 256) < 1e-6, `ends with Mario centred (${(mx - cm).toFixed(1)})`);
}
// Wall ON after the axe: no jump to 240 (Mario at 450 on screen stays there).
{
  const c4 = new BossCamera(); const ex = { ...base, bowserOnScreen: false, keepOnRight: true, axeLimit: null, scrollsLeft: false };
  const cm = c4.step(1000, 1 / 60, { ...ex, marioX: 1450, marioVx: 175 });
  chk(cm === 1000, `wall + axe: no abrupt jump (${cm})`);
}
console.log(ok ? 'camera OK' : 'camera FALLO'); if (!ok) process.exit(1);
