// 미니게임 레지스트리 — 미션 단계 type → 미니게임 모듈.
// 모듈 형태: { id, mount(container, puzzle, api) → { unmount(), wrong?(reason) } }
//   puzzle: 서버가 보낸 publicPuzzle (정답 없음)
//   api:    { submit(answer), cancel(), now(), elapsed() }  — 판정은 항상 서버. wrong()은 서버가 오답이라고 했을 때 불린다.
// 새 유형 추가: 이 폴더에 파일 하나 + 아래 목록에 한 줄 (서버 server/missions/types/ 에도 같은 id로).
import hold from './hold.js';
import wires from './wires.js';
import switches from './switches.js';
import levers from './levers.js';
import calibrate from './calibrate.js';
import oxygen from './oxygen.js';
// 외계 온실
import water from './water.js';
import prune from './prune.js';
import bloom from './bloom.js';
import seeds from './seeds.js';
import nutrient from './nutrient.js';
import pipes from './pipes.js';
// 사막 기지
import solar from './solar.js';
import signal from './signal.js';
import rover from './rover.js';
import balance from './balance.js';
import fuses from './fuses.js';
import crank from './crank.js';
import tank from './tank.js'; // 에어록 전용
// 협곡 기지
import drill from './drill.js';
import stars from './stars.js';
import crystal from './crystal.js';
import plasma from './plasma.js';
import relay from './relay.js';
import specimen from './specimen.js';
// 고대 사원
import glyphs from './glyphs.js';
import rings from './rings.js';
import brush from './brush.js';
import dials from './dials.js';
import scanner from './scanner.js';
import tiles from './tiles.js';

const REGISTRY = new Map([hold, wires, switches, levers, calibrate, oxygen, water, prune, bloom, seeds, nutrient, pipes, solar, signal, rover, balance, fuses, crank, tank, drill, stars, crystal, plasma, relay, specimen, glyphs, rings, brush, dials, scanner, tiles].map((m) => [m.id, m]));

export function getMinigame(type) {
  return REGISTRY.get(type) ?? null;
}
