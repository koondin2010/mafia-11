// 레이아웃 데이터 → 런타임 맵(타일 그리드, 방 룩업, 오브젝트, 스폰).
// 모든 좌표는 타일 단위(소수 가능). 물리 계산은 px(= 타일 × TILE)로 변환해서 쓴다.
import { WORLD, SABOTAGE, crisesOfMap, airlockMissionId, cableMissionId } from '../../shared/constants.js';
import { locationsOf, MINIGAME_TYPES, allSteps } from '../../shared/theme.js';

export const T = Object.freeze({ VOID: 0, WALL: 1, ROOM: 2, HALL: 3, PROP: 4, CHASM: 5 });

export function inChamfer(dx, dy, w, h, cut) {
  if (!cut) return false;
  return dx + dy < cut || (w - 1 - dx) + dy < cut || dx + (h - 1 - dy) < cut || (w - 1 - dx) + (h - 1 - dy) < cut;
}

/** 둥근 방(shape 'round', 온실): 타일 중심이 초타원(지수 2.3) 밖이면 바닥이 아니다 — 팔각형 방(우주선)과 다른 둥근 꼬투리 모양 */
export function outsideRound(dx, dy, w, h) {
  const nx = Math.abs((dx + 0.5 - w / 2) / (w / 2)), ny = Math.abs((dy + 0.5 - h / 2) / (h / 2));
  return nx ** 2.3 + ny ** 2.3 > 1.04;
}

/** 점(px, py)이 다각형 안인가 (짝홀 규칙) */
export function inPolygon(poly, px, py) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** @returns {object} 런타임 맵 (검증은 validateMap) */
export function buildMap(layout, { maxPlayers = 15 } = {}) {
  const { width: W, height: H } = layout;
  const tiles = new Uint8Array(W * H); // VOID
  const roomGrid = new Int16Array(W * H).fill(-1);
  const at = (x, y) => y * W + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const problems = [];

  const LOCS = locationsOf(layout.id);
  const rooms = layout.rooms.map((r, idx) => {
    const loc = LOCS.find((l) => l.id === r.id);
    if (!loc) problems.push(`theme.js에 없는 장소: ${r.id}`);
    const { x, y, w, h } = r.rect;
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        if (r.shape === 'round' ? outsideRound(dx, dy, w, h) : inChamfer(dx, dy, w, h, r.cut)) continue;
        if (!inside(x + dx, y + dy)) { problems.push(`${r.id}: 맵 밖`); continue; }
        if (roomGrid[at(x + dx, y + dy)] !== -1) problems.push(`${r.id}: 다른 방과 겹침`);
        tiles[at(x + dx, y + dy)] = T.ROOM;
        roomGrid[at(x + dx, y + dy)] = idx;
      }
    }
    return { id: r.id, name: loc?.name ?? r.id, x, y, w, h, cut: r.cut ?? 0, shape: r.shape ?? null, tint: r.tint ?? '#4A4E57', deco: r.deco ?? null, index: idx, outdoor: !!loc?.outdoor };
  });

  // 복도: 빈 공간만 복도 바닥으로 (방 바닥은 유지)
  for (const c of layout.corridors) {
    for (let y = c.y; y < c.y + c.h; y++) {
      for (let x = c.x; x < c.x + c.w; x++) {
        if (!inside(x, y)) { problems.push(`복도 ${c.id}: 맵 밖`); continue; }
        if (tiles[at(x, y)] === T.VOID) tiles[at(x, y)] = T.HALL;
      }
    }
  }

  // 기둥(벽)
  for (const r of layout.rooms) {
    for (const [px, py, pw, ph] of r.pillars ?? []) {
      for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) tiles[at(r.rect.x + px + x, r.rect.y + py + y)] = T.WALL;
    }
  }

  // 바위·벽 덩어리(절대 좌표) — 바깥 모래밭 같은 넓은 바닥에 모양을 낸다
  for (const [rx, ry, rw, rh] of layout.rocks ?? []) {
    for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) if (inside(x, y)) tiles[at(x, y)] = T.WALL;
  }

  // 협곡(절대 좌표 사각형들): 빈 칸만 낭떠러지로 — 바닥과 바로 맞닿아도 벽이 생기지 않는다(건너편이 보임)
  for (const [cx, cy, cw, ch] of layout.chasm ?? []) {
    for (let y = cy; y < cy + ch; y++) for (let x = cx; x < cx + cw; x++) if (inside(x, y) && tiles[at(x, y)] === T.VOID) tiles[at(x, y)] = T.CHASM;
  }

  // 바닥에 닿은 빈 공간 → 벽
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (tiles[at(x, y)] !== T.VOID) continue;
      let nearFloor = false;
      for (let oy = -1; oy <= 1 && !nearFloor; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const nx = x + ox, ny = y + oy;
          if (inside(nx, ny) && (tiles[at(nx, ny)] === T.ROOM || tiles[at(nx, ny)] === T.HALL)) { nearFloor = true; break; }
        }
      }
      if (nearFloor) tiles[at(x, y)] = T.WALL;
    }
  }
  // 선체(hull): 다각형 안의 빈 공간은 철판(벽)으로. 선체 밖에 바닥이 있으면 레이아웃 오류
  const hull = layout.hull ?? null;
  const inHull = new Uint8Array(W * H);
  if (hull) {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!inPolygon(hull, x + 0.5, y + 0.5)) continue;
        inHull[at(x, y)] = 1;
        if (tiles[at(x, y)] === T.VOID) tiles[at(x, y)] = T.WALL;
      }
    }
    // outdoorOutsideHull: 선체(기지 건물) 밖 바닥 = 바깥(사막). 아니면 선체 밖 바닥은 오류
    if (!layout.outdoorOutsideHull) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = tiles[at(x, y)];
      if ((t === T.ROOM || t === T.HALL) && !inHull[at(x, y)]) problems.push(`선체 밖 바닥 (${x},${y})`);
    }
  }
  // 바깥 칸(공기 없음): 선체 밖 바닥. 바깥 장소의 방 칸도 바깥이다
  const outdoor = new Uint8Array(W * H);
  if (layout.outdoorOutsideHull && hull) {
    for (let i = 0; i < W * H; i++) if ((tiles[i] === T.ROOM || tiles[i] === T.HALL) && !inHull[i]) outdoor[i] = 1;
  }
  rooms.forEach((rm) => {
    if (!rm.outdoor) return;
    for (let i = 0; i < W * H; i++) if (roomGrid[i] === rm.index) outdoor[i] = 1;
  });
  for (const rm of rooms) {
    if (rm.outdoor || !layout.outdoorOutsideHull) continue;
    for (let i = 0; i < W * H; i++) if (roomGrid[i] === rm.index && outdoor[i]) { problems.push(`${rm.id}: 기지 안 장소인데 선체 밖에 있음`); break; }
  }
  // 맵 가장자리는 무조건 막는다
  const floorish = (t) => t === T.ROOM || t === T.HALL || t === T.PROP;
  for (let x = 0; x < W; x++) { if (floorish(tiles[at(x, 0)])) problems.push('맵 위쪽 가장자리에 바닥'); if (floorish(tiles[at(x, H - 1)])) problems.push('맵 아래쪽 가장자리에 바닥'); }

  // 소품
  const props = [];
  for (const r of layout.rooms) {
    for (const p of r.props ?? []) {
      const prop = { kind: p.kind, x: r.rect.x + p.x, y: r.rect.y + p.y, w: p.w, h: p.h, solid: !!p.solid, roomId: r.id };
      if (p.color) prop.color = p.color;
      props.push(prop);
      if (!prop.solid) continue;
      for (let y = prop.y; y < prop.y + prop.h; y++) {
        for (let x = prop.x; x < prop.x + prop.w; x++) {
          const t = tiles[at(x, y)];
          if (t !== T.ROOM && t !== T.HALL) problems.push(`${r.id}: 소품(${p.kind})이 바닥 밖 (${x},${y})`);
          else tiles[at(x, y)] = T.PROP;
        }
      }
    }
  }
  // 에어록 해치(고체 소품): 안쪽 = 방 기준, 바깥 = 절대 좌표. 통과는 서버가 사람을 옮긴다(air.js)
  const airlocks = [];
  for (const a of layout.airlocks ?? []) {
    const r = layout.rooms.find((rr) => rr.id === a.room);
    if (!r) { problems.push(`에어록 ${a.id}: 없는 방 ${a.room}`); continue; }
    const hin = { kind: 'hatch', x: r.rect.x + a.hatch[0], y: r.rect.y + a.hatch[1], w: 1, h: a.hatch[2], solid: true, roomId: r.id, airlockId: a.id };
    const hout = { kind: 'hatchOut', x: a.outHatch[0], y: a.outHatch[1], w: 1, h: a.outHatch[2], solid: true, roomId: null, airlockId: a.id };
    for (const pr of [hin, hout]) {
      props.push(pr);
      for (let y = pr.y; y < pr.y + pr.h; y++) {
        const t = tiles[at(pr.x, y)];
        if (t !== T.ROOM && t !== T.HALL) problems.push(`에어록 ${a.id}: 해치가 바닥 밖 (${pr.x},${y})`);
        else tiles[at(pr.x, y)] = T.PROP;
      }
    }
    airlocks.push({
      id: a.id, roomId: r.id,
      inside: { x: r.rect.x + a.station[0] + 0.5, y: r.rect.y + a.station[1] + 0.5 }, // 산소통 끼우는 곳(= 돌아오면 서는 곳)
      outside: { x: a.outside[0] + 0.5, y: a.outside[1] + 0.5 }, // 바깥 해치 앞(= 나가면 서는 곳 · 들어가는 작업 지점)
      hatchIn: { x: hin.x + 0.5, y: hin.y + hin.h / 2 }, hatchOut: { x: hout.x + 0.5, y: hout.y + hout.h / 2 },
    });
  }

  // 케이블카(협곡): 양 끝 승강 지점(절대 타일). 지점은 바닥, 사이를 서버가 곤돌라로 옮긴다(cable.js)
  const cables = [];
  for (const c of layout.cables ?? []) {
    const end = ([x, y]) => {
      const t = tiles[at(x, y)];
      if (t !== T.ROOM && t !== T.HALL) problems.push(`케이블 ${c.id}: 승강 지점이 바닥 밖 (${x},${y})`);
      return { x: x + 0.5, y: y + 0.5 };
    };
    cables.push({ id: c.id, a: end(c.a), b: end(c.b) });
  }

  // 굴러오는 돌 길(사원): 꺾이는 점들(절대 타일) → 타일 가운데 좌표 + 길이. 길 위 모든 칸이 바닥이어야 한다(소품 위 X)
  const boulders = [];
  for (const b of layout.boulders ?? []) {
    const path = b.path.map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 }));
    let length = 0;
    for (let i = 1; i < b.path.length; i++) {
      const [x0, y0] = b.path[i - 1], [x1, y1] = b.path[i];
      if (x0 !== x1 && y0 !== y1) problems.push(`돌 길 ${b.id}: 꺾이는 점은 가로·세로로만 (${x0},${y0})→(${x1},${y1})`);
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let k = 0; k <= n; k++) {
        const x = x0 + Math.sign(x1 - x0) * k, y = y0 + Math.sign(y1 - y0) * k;
        const t = tiles[at(x, y)];
        if (t !== T.ROOM && t !== T.HALL) problems.push(`돌 길 ${b.id}: 바닥이 아닌 칸 (${x},${y})`);
      }
      length += n;
    }
    boulders.push({ id: b.id, name: b.name ?? b.id, path, length });
  }

  // 긴급 버튼 테이블
  const [tx, ty, tw, th] = layout.emergencyTable;
  for (let y = ty; y < ty + th; y++) for (let x = tx; x < tx + tw; x++) tiles[at(x, y)] = T.PROP;
  props.push({ kind: 'emergencyTable', x: tx, y: ty, w: tw, h: th, solid: true, roomId: layout.hubRoomId });

  // 오브젝트: 긴급 버튼 + 미션 지점
  const objects = [{ id: 'emergency', type: 'emergency', x: layout.emergency.x, y: layout.emergency.y, roomId: layout.hubRoomId }];
  // 미션 단계 지점: stationId = "<missionId>:<stepIndex>"
  const steps = new Map(allSteps(layout.id).map((st) => [st.stationId, st]));
  for (const r of layout.rooms) {
    for (const [stationId, [sx, sy]] of Object.entries(r.stations ?? {})) {
      const st = steps.get(stationId);
      if (!st) { problems.push(`${r.id}: theme.js에 없는 미션 단계 지점 ${stationId}`); continue; }
      if (st.roomId !== r.id) problems.push(`${stationId}: ${st.roomId} 단계인데 ${r.id}에 배치됨`);
      const ax = r.rect.x + sx, ay = r.rect.y + sy;
      // 벽걸이 유형이고 바로 위가 벽이면 벽 패널로 그린다(표시 전용)
      const wall = !!MINIGAME_TYPES[st.type]?.wall && ay > 0 && tiles[at(ax, ay - 1)] === T.WALL;
      objects.push({
        id: `station:${stationId}`, type: 'mission', stationId, missionId: st.missionId, stepIndex: st.stepIndex, stepType: st.type,
        x: ax + 0.5, y: ay + 0.5, roomId: r.id, wall,
      });
    }
  }

  // 벤트: 비고체 오브젝트. links는 양방향(검증 ⑦)
  const vents = [];
  for (const v of layout.vents ?? []) {
    const r = layout.rooms.find((rr) => rr.id === v.room);
    if (!r) { problems.push(`벤트 ${v.id}: 없는 방 ${v.room}`); continue; }
    const vent = { id: v.id, type: 'vent', x: r.rect.x + v.at[0] + 0.5, y: r.rect.y + v.at[1] + 0.5, roomId: r.id, links: [...v.links] };
    vents.push(vent);
    objects.push(vent);
  }

  // 에어록 작업 지점: 비고체 오브젝트 { type:'airlock', airlockId, side:'out'(안 → 밖) | 'in'(밖 → 안) }
  for (const a of airlocks) {
    objects.push({ id: airlockMissionId(a.id, 'out'), type: 'airlock', airlockId: a.id, side: 'out', x: a.inside.x, y: a.inside.y, roomId: a.roomId });
    objects.push({ id: airlockMissionId(a.id, 'in'), type: 'airlock', airlockId: a.id, side: 'in', x: a.outside.x, y: a.outside.y, roomId: null });
  }

  // 케이블 승강 지점: 비고체 오브젝트 { type:'cable', cableId, side:'a'|'b' }
  for (const c of cables) {
    for (const side of ['a', 'b']) {
      const pt = c[side];
      const idx = roomGrid[at(Math.floor(pt.x), Math.floor(pt.y))];
      objects.push({ id: cableMissionId(c.id, side), type: 'cable', cableId: c.id, side, x: pt.x, y: pt.y, roomId: idx >= 0 ? rooms[idx].id : null });
    }
  }

  // 사보타주 수리 지점: 비고체 오브젝트 { type:'fix', kind }
  for (const r of layout.rooms) {
    for (const [kind, [sx, sy]] of Object.entries(r.sabotage ?? {})) {
      const def = SABOTAGE.CRISES[kind];
      if (!def || def.mapId !== layout.id) { problems.push(`${r.id}: 이 맵의 사보타주가 아님 ${kind}`); continue; }
      if (def.roomId !== r.id) problems.push(`사보타주 ${kind}: ${def.roomId} 방이어야 하는데 ${r.id}에 배치됨`);
      objects.push({ id: `fix:${kind}`, type: 'fix', kind, x: r.rect.x + sx + 0.5, y: r.rect.y + sy + 0.5, roomId: r.id });
    }
  }
  for (const kind of crisesOfMap(layout.id)) if (!objects.some((o) => o.type === 'fix' && o.kind === kind)) problems.push(`사보타주 ${kind}: 수리 지점 없음`);

  // 문: doorRooms의 출입구 = 그 방 바닥(4방향)에 붙은 복도 타일. 이어진(8방향) 타일끼리 문 하나
  //   대각선으로만 방과 닿은 복도 타일은 양옆이 벽이거나 이미 문이라서 닫으면 틈이 없다
  const doors = [];
  for (const roomId of layout.doorRooms ?? []) {
    const idx = rooms.findIndex((r) => r.id === roomId);
    if (idx < 0) { problems.push(`문: 없는 방 ${roomId}`); continue; }
    const cells = new Set();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (tiles[at(x, y)] !== T.HALL) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ox, oy]) => inside(x + ox, y + oy) && roomGrid[at(x + ox, y + oy)] === idx)) cells.add(at(x, y));
    }
    let n = 0;
    while (cells.size) {
      const first = cells.values().next().value;
      cells.delete(first);
      const group = [first];
      for (let i = 0; i < group.length; i++) {
        const cx = group[i] % W, cy = Math.floor(group[i] / W);
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { // 모서리 깎인 입구는 대각선 계단 모양
          const k = at(cx + ox, cy + oy);
          if (cells.has(k)) { cells.delete(k); group.push(k); }
        }
      }
      const pts = group.map((k) => [k % W, Math.floor(k / W)]);
      const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length + 0.5, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length + 0.5;
      doors.push({ id: `door:${roomId}:${n++}`, roomId, tiles: pts, x: +cx.toFixed(2), y: +cy.toFixed(2) });
    }
    if (!n) problems.push(`문: ${roomId}에 출입구가 없음`);
  }

  // 스폰: 긴급 버튼 둘레 원형
  const spawns = Array.from({ length: maxPlayers }, (_, i) => {
    const a = (i / maxPlayers) * Math.PI * 2 - Math.PI / 2;
    return { x: +(layout.emergency.x + Math.cos(a) * WORLD.SPAWN_RADIUS_TILES).toFixed(2), y: +(layout.emergency.y + Math.sin(a) * WORLD.SPAWN_RADIUS_TILES).toFixed(2) };
  });

  return {
    id: layout.id, name: layout.name, width: W, height: H, tileSize: WORLD.TILE,
    tiles, roomGrid, rooms,
    corridors: layout.corridors.map((c) => ({ ...c })),
    props, objects, spawns, vents, doors, airlocks, cables, boulders,
    bridges: [...airlocks.map((a) => ({ id: a.id, kind: 'airlock', a: a.inside, b: a.outside, extraTiles: 4 * WORLD.BASE_SPEED_TILES })), ...cables.map((c) => ({ id: c.id, kind: 'cable', a: c.a, b: c.b, extraTiles: 3 * WORLD.BASE_SPEED_TILES }))], // 검증·통계: 걸어서는 못 가지만 이어진 두 점
    hubRoomId: layout.hubRoomId,
    emergency: { ...layout.emergency },
    hull: hull ? hull.map((pt) => [...pt]) : null,
    outdoor, hasOutdoor: outdoor.some((v) => v === 1), inHull,
    crises: crisesOfMap(layout.id),
    look: layout.look ?? 'ship', // 그림 테마(바닥·벽·바깥 색) — 표시 전용
    practiceRooms: layout.practiceRooms ?? null, // 체험 모드 봇이 설 방
    buildProblems: problems,
  };
}

/** 타일 좌표(정수)의 방 id. 복도/벽이면 null */
export function roomIdAt(map, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return null;
  const idx = map.roomGrid[ty * map.width + tx];
  return idx >= 0 ? map.rooms[idx].id : null;
}

/** 클라 전송용 직렬화 (타일/방 룩업은 문자열로 압축) */
export function serializeMap(map) {
  return {
    id: map.id, name: map.name, width: map.width, height: map.height, tileSize: map.tileSize,
    tiles: Array.from(map.tiles, (t) => String(t)).join(''),
    roomGrid: Array.from(map.roomGrid, (i) => (i < 0 ? '.' : String.fromCharCode(97 + i))).join(''),
    rooms: map.rooms.map(({ id, name, x, y, w, h, cut, shape, tint, deco, outdoor }) => ({ id, name, x, y, w, h, cut, shape, tint, deco, outdoor })), // deco = 꾸밈(표시 전용)
    corridors: map.corridors,
    props: map.props,
    objects: map.objects,
    // 미션 단계 지점(정적 맵 데이터 — 누구에게 배정됐는지는 없다)
    stations: map.objects.filter((o) => o.type === 'mission').map((o) => ({ stationId: o.stationId, missionId: o.missionId, stepIndex: o.stepIndex, type: o.stepType, x: o.x, y: o.y, roomId: o.roomId, wall: o.wall })),
    vents: map.vents.map(({ id, x, y, roomId, links }) => ({ id, x, y, roomId, links })),
    doors: map.doors.map(({ id, roomId, tiles, x, y }) => ({ id, roomId, tiles, x, y })), // 문 사보타주 출입구(정적 데이터)
    airlocks: map.airlocks, // 에어록(사막): 안·바깥 작업 지점과 해치 위치
    cables: map.cables, // 케이블카(협곡): 양 끝 승강 지점
    boulders: map.boulders, // 굴러오는 돌 길(사원): [{id, name, path[{x,y}], length}]
    emergency: map.emergency,
    hubRoomId: map.hubRoomId,
    hull: map.hull,
    outdoor: map.hasOutdoor ? Array.from(map.outdoor, (v) => (v ? '1' : '0')).join('') : null, // 바깥 칸(공기 없음)
    crises: map.crises,
    look: map.look,
    inHull: map.hull ? Array.from(map.inHull, (v) => (v ? '1' : '0')).join('') : null, // 선체 안 칸(그림 전용)
  };
}

/** 이 칸(타일 정수)이 바깥인가 */
export function isOutdoorTile(map, tx, ty) {
  if (!map.hasOutdoor || tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return false;
  return map.outdoor[ty * map.width + tx] === 1;
}
