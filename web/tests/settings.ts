/** Saved settings. "classic screen scroll" was saved as `leftWall` until 6E.2. */
import { ok, done } from './helpers.ts';
import { loadSettings } from '../src/core/settings.ts';

const store = (v: object) => { (globalThis as any).localStorage = { getItem: () => JSON.stringify(v), setItem: () => {} }; };
store({}); ok(loadSettings().classicScroll === true, 'classic screen scroll is on by default');
store({ leftWall: false }); ok(loadSettings().classicScroll === false, 'the old left wall choice is kept');
store({ leftWall: false, classicScroll: true }); ok(loadSettings().classicScroll === true, 'and the new one wins over it');
done();
