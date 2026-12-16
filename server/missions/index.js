// 미니게임 타입 레지스트리 — 새 타입 = types/<id>.js 파일 1개 + 아래 한 줄 + shared/theme.js MINIGAME_TYPES 한 줄.
// 타입 인터페이스:
//   generate(params, rand) → { publicPuzzle, secret }   rand(n) → 0..n-1. secret은 절대 클라로 보내지 않는다
//   check(secret, answer) → boolean                    정답 여부
//   minMs(params) → number                             최소 소요 시간(ms)
//   verify(secret, answer, elapsedMs, params) → boolean  check && elapsedMs ≥ minMs
import hold from './types/hold.js';
import wires from './types/wires.js';
import switches from './types/switches.js';
import levers from './types/levers.js';
import calibrate from './types/calibrate.js';
import oxygen from './types/oxygen.js';
import water from './types/water.js';
import prune from './types/prune.js';
import bloom from './types/bloom.js';
import seeds from './types/seeds.js';
import nutrient from './types/nutrient.js';
import pipes from './types/pipes.js';
import solar from './types/solar.js';
import signal from './types/signal.js';
import rover from './types/rover.js';
import balance from './types/balance.js';
import fuses from './types/fuses.js';
import crank from './types/crank.js';
import tank from './types/tank.js';
import drill from './types/drill.js';
import stars from './types/stars.js';
import crystal from './types/crystal.js';
import plasma from './types/plasma.js';
import relay from './types/relay.js';
import specimen from './types/specimen.js';
import glyphs from './types/glyphs.js';
import rings from './types/rings.js';
import brush from './types/brush.js';
import dials from './types/dials.js';
import scanner from './types/scanner.js';
import tiles from './types/tiles.js';

const TYPES = new Map([hold, wires, switches, levers, calibrate, oxygen, water, prune, bloom, seeds, nutrient, pipes, solar, signal, rover, balance, fuses, crank, tank, drill, stars, crystal, plasma, relay, specimen, glyphs, rings, brush, dials, scanner, tiles].map((t) => [t.id, t]));

export function getMissionType(id) {
  const t = TYPES.get(id);
  if (!t) throw new Error(`[missions] 등록되지 않은 미션 타입: ${id}`);
  return t;
}

export function listMissionTypes() {
  return [...TYPES.keys()];
}
