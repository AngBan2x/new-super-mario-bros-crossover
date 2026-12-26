/**
 * The two music players of SoundManager: `main` (the level's main area) and `minor` (other areas). Only one sounds at a time;
 * going back to the main one with the same song continues where it was paused (SoundManager.changeMusic).
 */
import type { Gme, Player } from './gme.ts';

export type Channel = 'main' | 'minor';
export interface SongRequest { channel: Channel; key: string; data: Uint8Array; track: number; volume: number }

export class Deck {
  private readonly gme: Gme;
  private readonly rate: number;
  private readonly players: Partial<Record<Channel, { key: string; player: Player; gain: number }>> = {};
  private current: Channel | null = null;

  constructor(gme: Gme, rate: number) { this.gme = gme; this.rate = rate; }

  play(req: SongRequest): boolean {
    const held = this.players[req.channel];
    // The secondary player always starts over; the main one resumes.
    if (held && held.key === req.key && req.channel === 'main') { this.current = 'main'; return true; }
    this.drop(req.channel);
    const player = this.gme.open(req.data, this.rate);
    if (!player || !player.start(req.track)) { player?.delete(); this.current = null; return false; }
    this.players[req.channel] = { key: req.key, player, gain: req.volume };
    this.current = req.channel;
    return true;
  }

  stop(): void { this.drop('main'); this.drop('minor'); this.current = null; }

  render(left: Float32Array, right: Float32Array): void {
    const c = this.current ? this.players[this.current] : undefined;
    if (c) c.player.render(left, right, c.gain);
    else { left.fill(0); right.fill(0); }
  }

  private drop(channel: Channel): void {
    this.players[channel]?.player.delete();
    delete this.players[channel];
  }
}
