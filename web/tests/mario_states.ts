import { readFileSync, existsSync } from 'node:fs';
import { parseLevel } from '../src/core/levelParser.ts';
import { Mario, type Input, DEFAULT_HITBOXES, DIE_FREEZE, DIE_BOOST, DIE_RESPAWN, INVULN_TIME } from '../src/entities/mario.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { TILE } from '../src/core/tiles.ts';

let fails = 0;
const ok = (c: boolean, m: string) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };

const xml = readFileSync('../assets/documents/levelDataSmb.xml', 'utf8');
const lv = parseLevel(xml, '1-1'); const area = lv.areas.get(lv.mainArea)!;
const Y0 = 13 * TILE; // pies sobre el suelo (fila 13)
const idle: Input = { left: false, right: false, run: false, jump: false };
const run = (m: Mario, sec: number, inp = idle) => { for (let i = 0; i < Math.round(sec / SIM_DT); i++) m.step(SIM_DT, inp); };
const fresh = (x = 5 * TILE) => { const m = new Mario(area); m.reset(x, Y0); run(m, 0.3); return m; };

// Hitboxes
ok(DEFAULT_HITBOXES.small.h === 30 && DEFAULT_HITBOXES.big.h === 56 && DEFAULT_HITBOXES.small.w === 26, 'hitboxes por defecto = HRect del atlas (26x30 chico, 26x56 grande)');

// Crecer
{
  const m = fresh(); m.growDuration = 0.65;
  m.grow(); ok(m.phase === 'growing' && m.freezesWorld, 'grow(): fase growing y mundo congelado');
  const x0 = m.x; run(m, 0.3, { ...idle, right: true });
  ok(m.x === x0, 'durante crecer Mario no se mueve');
  run(m, 0.5);
  ok(m.power === 'big' && m.phase === 'normal' && !m.freezesWorld, 'tras la animacion es grande y el mundo se descongela');
  ok(m.hitH === 56, `hitbox grande (${m.hitH})`);
  m.grow(); ok(m.phase === 'normal', 'grow() siendo grande no hace nada');
}

// Crecer bajo un techo: stuckInWall del original, el motor lo empuja 3 px/frame contra su orientacion hasta que queda libre
{
  const col = 8; area.cells[11]![col] = [{ name: 'groundBlock', props: {} }];
  const m = fresh(col * TILE + 16); m.growDuration = 0.2; m.grow(); run(m, 0.2); const x1 = m.x; run(m, 0.6);
  ok(m.power === 'big' && m.x < x1 && m.hitH === 56, 'bajo un techo, el grande queda incrustado y es empujado hacia atras (stuckInWall)');
  ok(m.x + 13 <= col * TILE || m.x - 13 >= (col + 1) * TILE, `termina fuera del techo (x ${m.x})`);
  area.cells[11]![col] = [];
}

// Agacharse
{
  const m = fresh(); m.growDuration = 0.2; m.grow(); run(m, 0.4);
  run(m, 0.1, { ...idle, down: true }); ok(m.crouching && m.hitH === 30, 'agachado reduce el hitbox');
  const x0 = m.x; run(m, 0.2, { ...idle, down: true, right: true }); ok(Math.abs(m.x - x0) < 1e-9, 'agachado en el suelo no avanza');
  run(m, 0.1); ok(!m.crouching && m.hitH === 56, 'al soltar se levanta');
  const s = fresh(); run(s, 0.1, { ...idle, down: true }); ok(!s.crouching, 'Mario chico no se agacha (skin sin frame crouch_1)');
  const c = fresh(); c.canCrouchSmall = true; run(c, 0.1, { ...idle, down: true });
  ok(c.crouching, 'Mario chico se agacha si el skin tiene frame crouch_1');
}

// Salto agachado: la postura se mantiene en el aire mientras siga pulsado abajo
{
  const m = fresh(); m.growDuration = 0.2; m.grow(); run(m, 0.4);
  run(m, 0.1, { ...idle, down: true });
  const y0 = m.y; run(m, 0.1, { ...idle, down: true, jump: true });
  ok(!m.onGround && m.y < y0 && m.crouching && m.hitH === 30, 'salta agachado y mantiene la postura en el aire');
  run(m, 0.2, { ...idle, down: true, jump: true });
  ok(m.crouching, 'sigue agachado durante el ascenso');
  run(m, 0.1, { ...idle, jump: true });
  ok(m.crouching && m.hitH === 30, 'al soltar abajo en el aire sigue agachado (frame fijo, como el original)');
  run(m, 3, { ...idle });
  ok(m.onGround && !m.crouching && m.hitH === 56, 'al aterrizar sin abajo se pone de pie');
  const k = fresh(); k.growDuration = 0.2; k.grow(); run(k, 0.4);
  run(k, 0.05, { ...idle, jump: true }); run(k, 0.1, { ...idle, jump: true, down: true });
  ok(!k.crouching, 'abajo pulsado ya en el aire (sin agacharse antes) no agacha');
}

// Dano: grande -> chico con invulnerabilidad; chico -> muere
{
  const m = fresh(); m.growDuration = 0.2; m.grow(); run(m, 0.4); m.hurtDuration = 0.5;
  m.hit(); ok(m.phase === 'shrinking' && m.freezesWorld, 'hit() siendo grande: fase shrinking');
  run(m, 0.6); ok(m.power === 'small' && m.phase === 'normal' && Math.abs(m.invuln - (INVULN_TIME - 0.1)) < 0.05, 'tras encoger: chico e invulnerable ~1.25 s');
  m.hit(); ok(m.phase === 'normal' && m.alive, 'durante la invulnerabilidad los golpes se ignoran');
  run(m, INVULN_TIME + 0.1); ok(m.invuln === 0, 'la invulnerabilidad termina');
  m.hit(); ok(m.phase === 'dying', 'chico sin invulnerabilidad muere al recibir un golpe');
}

// Muerte
{
  const m = fresh(); m.die(); ok(m.phase === 'dying' && !m.alive, 'die(): fase dying');
  const y0 = m.y; run(m, DIE_FREEZE - 0.05); ok(m.y === y0, 'congelado durante 250 ms');
  run(m, 0.3); ok(m.y < y0 - 5, `despues del congelado sube (impulso ${DIE_BOOST} px/s; y ${m.y.toFixed(0)} < ${y0})`);
  run(m, 1.5); ok(m.y > y0, 'luego cae atravesando el suelo (sin colisiones)');
  ok(!m.needsRespawn, 'aun no reaparece antes de 3 s'); run(m, DIE_RESPAWN); ok(m.needsRespawn, 'pide reaparecer a los 3 s');
  m.reset(5 * TILE, Y0); ok(m.power === 'small' && m.phase === 'normal' && !m.needsRespawn, 'reset() restaura el estado inicial');
  const p = fresh(); const py = p.y; p.die(true); run(p, 0.1); ok(p.y > py, 'muerte en pozo: cae sin pausa ni salto');
}

// Con assets: la secuencia de crecer/dano existe
if (existsSync('public/assets/atlas.json')) {
  const f = JSON.parse(readFileSync('public/assets/atlas.json', 'utf8')).clips.MarioMc.frames as { label: string | null }[];
  const idx = (l: string) => f.findIndex((x) => x.label === l);
  ok(idx('growEnd') - idx('growStart') + 1 === 13 && idx('takeDamageEnd') - idx('takeDamageStart') + 1 === 18, 'atlas: crecer = 13 frames, dano = 18 frames');
}
console.log(fails ? `\n${fails} fallos` : '\nTodo OK'); process.exit(fails ? 1 : 0);
