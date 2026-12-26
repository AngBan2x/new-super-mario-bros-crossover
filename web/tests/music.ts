// GameSuperMarioBros.createPlayList: NES Super Mario Bros. music by level type (NSF tracks; MusicInfo.TRACK_OFFSET = -1).
import { levelSong, SMB_NES_FILE } from '../src/core/music.ts';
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
done();
