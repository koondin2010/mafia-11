// 연인(특수) — 직업과 따로 붙는 관계. 설정 loversPairs(0|1)이면 게임 시작 때 한 쌍을 정한다.
//   · 짝: 시민팀-시민팀 또는 시민팀-마피아팀 (중립 직업은 고르지 않는다 · 마피아끼리는 안 된다)
//   · 서로를 안다(분홍 이름) — 직업은 모른다
//   · 한 명이 죽으면 다른 한 명도 죽는다(systems/kill.js killPlayer)
//   · 원래 팀으로도 이길 수 있고, 둘 다 살아서 마지막 3명 안에 들면 즉시 "연인 승리"(winCheck.js)
// 직업 ID로 분기하지 않는다: 팀(team) 속성만 본다.
import { TEAM } from '../../shared/constants.js';

export function assignLovers(game) {
  if (!(game.settings.loversPairs > 0)) return null;
  const list = game.playerList();
  const teamOf = (p) => game.getRoleOf(p)?.team;
  const citizens = list.filter((p) => teamOf(p) === TEAM.CITIZEN);
  if (citizens.length < 1) return null;
  const a = citizens[game.randInt(citizens.length)];
  const rest = list.filter((p) => p !== a && (teamOf(p) === TEAM.CITIZEN || teamOf(p) === TEAM.MAFIA));
  if (!rest.length) return null;
  const b = rest[game.randInt(rest.length)];
  a.loverId = b.id;
  b.loverId = a.id;
  return [a.id, b.id];
}

/** 이 사람이 볼 수 있는 연인 정보(본인의 짝만) */
export function loverInfoFor(game, viewer) {
  const lover = viewer?.loverId ? game.getPlayer(viewer.loverId) : null;
  return lover ? { id: lover.id, name: lover.name, color: lover.color } : null;
}
