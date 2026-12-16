import type { CharacterId, EnemyKind } from '../types';

export type EnemyHealthTransition =
  | {
      kind: 'koopa';
      flyingToWalkingAtOrBelow: 600;
      shellAtOrBelow: 200;
      shellRecoverySegmentsMs: readonly [3800, 900, 250];
    }
  | {
      kind: 'crab';
      marioFireballHealth: 400;
      angryAtOrBelow: 400;
      frozenFireballStillSetsHealth: true;
      frozenSuppressesAngryTransition: true;
    };

export type EnemyHealthDescriptor =
  | {
      policy: 'finite';
      sourceHealth: number;
      transition?: EnemyHealthTransition;
    }
  | {
      policy: 'zeroHealthSpecial';
      sourceHealth: 0;
      pierceResistance: 11;
    };

export interface EnemyHealthContext {
  playerType: CharacterId;
  bowserType?: 'Fireball' | 'FireballHammer' | 'Hammer';
}

const KOOPA_TRANSITION: EnemyHealthTransition = {
  kind: 'koopa',
  flyingToWalkingAtOrBelow: 600,
  shellAtOrBelow: 200,
  shellRecoverySegmentsMs: [3800, 900, 250],
};

const CRAB_TRANSITION: EnemyHealthTransition = {
  kind: 'crab',
  marioFireballHealth: 400,
  angryAtOrBelow: 400,
  frozenFireballStillSetsHealth: true,
  frozenSuppressesAngryTransition: true,
};

function finite(sourceHealth: number, transition?: EnemyHealthTransition): EnemyHealthDescriptor {
  return transition ? { policy: 'finite', sourceHealth, transition } : { policy: 'finite', sourceHealth };
}

/**
 * Resolves original AS3 enemy health without mutating the live port entity.
 * Runtime integration is intentionally deferred until attack damage, enemy
 * HP, thresholds, and character-dependent Bowser creation are migrated together.
 */
export function resolveSourceEnemyHealth(
  kind: EnemyKind,
  context: EnemyHealthContext,
): EnemyHealthDescriptor {
  switch (kind) {
    case 'goomba':
      return finite(250);

    case 'koopa_green':
    case 'koopa_red':
      return finite(600, KOOPA_TRANSITION);
    case 'parakoopa_green':
    case 'parakoopa_green_horiz':
    case 'parakoopa_red':
      return finite(900, KOOPA_TRANSITION);

    case 'beetle':
    case 'spiketop':
      return finite(600);
    case 'spiny':
      return finite(350);

    case 'piranha_green':
    case 'piranha_red':
    case 'piranha_green_down':
    case 'piranha_red_down':
      return finite(275);

    case 'blooper':
      return finite(600);
    case 'cheep_slow':
    case 'cheep_fast':
      return finite(300);
    case 'cheep_flying':
      return finite(200);

    case 'hammer_bro':
    case 'hammer_bro_chase':
    case 'lakitu':
      return finite(800);
    case 'bullet_bill':
    case 'barrel':
      return finite(400);
    case 'fly':
      return finite(350);
    case 'icicle':
      return finite(25);

    case 'crab':
      return finite(600, CRAB_TRANSITION);

    case 'bowser':
    case 'bowser_fake': {
      // Bowser.as checks player is MarioBase, which includes Mario and Luigi.
      if (context.playerType === 'mario' || context.playerType === 'luigi') return finite(5000);
      switch (context.bowserType ?? 'Fireball') {
        case 'Fireball':
          return finite(2400);
        case 'Hammer':
          return finite(3600);
        case 'FireballHammer':
          return finite(4400);
      }
    }

    case 'fire_enemy':
      // FireEnemy leaves health at AS3 default zero; its resistance is 11.
      // Do not assign HealthValue.FIRE_ENEMY (the source assignment is commented out).
      return { policy: 'zeroHealthSpecial', sourceHealth: 0, pierceResistance: 11 };

    default: {
      const exhaustive: never = kind;
      return exhaustive;
    }
  }
}

export type RuntimeEnemyVitals =
  | {
      policy: 'finite';
      hp: number;
      maxHp: number;
      transition?: EnemyHealthTransition;
    }
  | {
      policy: 'zeroHealthSpecial';
      sourceHealth: 0;
      pierceResistance: 11;
    };

/**
 * Converts the source catalog to the port's runtime HP scale.
 *
 * One original AS3 health unit is 0.01 port HP. Special zero-health enemies
 * deliberately remain a separate policy: assigning their source zero to a
 * live entity would make them immediately defeatable by ordinary damage.
 */
export function resolveRuntimeEnemyVitals(
  kind: EnemyKind,
  context: EnemyHealthContext,
): RuntimeEnemyVitals {
  const descriptor = resolveSourceEnemyHealth(kind, context);
  if (descriptor.policy === 'zeroHealthSpecial') return descriptor;

  const hp = descriptor.sourceHealth / 100;
  return descriptor.transition
    ? { policy: 'finite', hp, maxHp: hp, transition: descriptor.transition }
    : { policy: 'finite', hp, maxHp: hp };
}
