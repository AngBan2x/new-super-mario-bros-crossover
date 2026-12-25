// MarioBase.takeDamageStart sets alpha = TD_ALPHA; Character.noDamageTmrLsr restores it. Mario does not flicker (flickerStart is only used by Samus and Mega Man).
import { Game } from '../src/core/game.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { INVULN_TIME } from '../src/entities/mario.ts';
import { mkArea, stand, idle, ok, done } from './helpers.ts';

const g = new Game(mkArea([])); const m = g.mario;
stand(g, 100); m.power = 'big';
ok(!m.translucent, 'an unhurt Mario is opaque');
m.hit();
ok(m.translucent, 'translucent from the moment he is hit, during the shrink');
let t = 0; while (m.phase === 'shrinking' && t < 3) { g.step(SIM_DT, idle); t += SIM_DT; }
ok(m.phase === 'normal' && m.translucent, 'still translucent while invulnerable');
for (let i = 0; i < Math.ceil(INVULN_TIME / SIM_DT) + 2; i++) g.step(SIM_DT, idle);
ok(!m.translucent, 'opaque again when the invulnerability ends');
done();
