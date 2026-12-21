import { BossCamera } from '../src/core/camera.ts';
let ok = true; const chk = (c: boolean, m: string) => { if (!c) { ok = false; console.error('FALLO', m); } };
const c = new BossCamera();
const base = { marioHalfW: 8, bowserOnScreen: true, axeLimit: 1000, keepOnRight: false, mapW: 4000 };
// Arena: the camera advances 150 px/s while Mario is right of 51.2, stops at the axe limit.
let cam = 500;
for (let i = 0; i < 60; i++) cam = c.step(cam, 1 / 60, { ...base, marioX: cam + 200 });
chk(Math.abs(cam - 650) < 1, `arena advances 150 px/s (${cam})`);
for (let i = 0; i < 600; i++) cam = c.step(cam, 1 / 60, { ...base, marioX: Math.min(cam + 200, 1400) });
chk(Math.abs(cam - 1000) < 1e-6, `arena stops at axe limit (${cam})`);
// Mario at the left edge of the arena does not pull the camera.
cam = c.step(600, 1 / 60, { ...base, marioX: 640 });
chk(cam === 600, 'Mario left of 51.2 keeps the camera');
// Mario beyond 504 pushes it.
cam = c.step(600, 1 / 60, { ...base, marioX: 600 + 520, axeLimit: 5000 });
chk(cam > 600 + 2, 'Mario pushes at the right edge');
// After the axe: kept near the right edge.
cam = c.step(1000, 1 / 60, { ...base, bowserOnScreen: false, keepOnRight: true, marioX: 1000 + 400 });
chk(cam === 1000, 'afterAxe: no scroll before the right edge');
cam = c.step(1000, 1 / 60, { ...base, bowserOnScreen: false, keepOnRight: true, marioX: 1000 + 500 });
chk(Math.abs(cam - (1000 + 500 - 496)) < 1e-6, `afterAxe: follows at 512-hw-8 (${cam})`);
console.log(ok ? 'camera OK' : 'camera FALLO'); if (!ok) process.exit(1);
