// GameSuperMarioBros.createPlayList: NES Super Mario Bros. music by level type (NSF tracks; MusicInfo.TRACK_OFFSET = -1).
import { levelSong, musicFor, SMB_NES_FILE } from '../src/core/music.ts';
import { ok, done } from './helpers.ts';

const track = (type: string, hurry = false) => levelSong(type, hurry)?.track;
ok(SMB_NES_FILE === 'GameSuperMarioBros_NSF.bin', 'the NES Mario skin plays from the SMB NSF');
ok(levelSong('normal', false)!.file === SMB_NES_FILE && track('normal') === 0, 'overworld is NSF track 1 (index 0)');
ok(track('platform') === 0 && track('cheepCheep') === 0, 'platform and cheep levels use the overworld song');
ok(track('water') === 1 && track('underGround') === 2 && track('pipeBonus') === 2, 'water, underground and pipe bonus');
ok(track('castle') === 4 && track('coinHeaven') === 6 && track('intro') === 7, 'castle, coin heaven and pipe intro');
ok(track('normal', true) === 9 && track('water', true) === 10 && track('underGround', true) === 11 && track('castle', true) === 12 && track('coinHeaven', true) === 13, 'hurry versions');
ok(track('intro', true) === 9, 'a song without a hurry version falls back to the overworld hurry song');
ok(levelSong('unknown', false) === null, 'no song for an unknown type');

const base = { stage: 'play', alive: true, areaId: 'a', mainArea: 'a', areaType: 'normal' };
ok(musicFor(base)?.channel === 'main' && musicFor(base)!.song.track === 0, 'the main area plays on the main player');
ok(musicFor({ ...base, areaId: 'b', areaType: 'pipeBonus' })?.channel === 'minor', 'other areas play on the secondary player');
ok(musicFor({ ...base, alive: false }) === null && musicFor({ ...base, stage: 'flag' }) === null, 'silent while dying and on the flag pole (their music is 5C)');
ok(musicFor({ ...base, stage: 'bridge' })?.song.track === 0, 'the level song goes on while the bridge breaks');
ok(['axe', 'exit', 'thanks'].every((stage) => musicFor({ ...base, stage })?.song.track === 5), 'castle won: SngBeatWorld (NSF track 6)');
ok(musicFor({ ...base, gameOver: true }) === null, 'no level music on the game over screen');
done();
