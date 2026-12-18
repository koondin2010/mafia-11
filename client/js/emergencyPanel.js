// 긴급 회의 판 — 긴급 테이블 앞에서 E를 누르면 미니게임처럼 가운데 판이 뜨고, 판의 큰 버튼을 눌러야 회의가 열린다.
//   쿨타임·위기(사보타주) 중에도 판은 열리지만 버튼 위에 유리 덮개가 씌워져 눌리지 않는다(두드리면 "팅").
//   판정은 서버(emergency) 그대로 — 여기서는 보이는 것만 막는다.
import { $, show } from './dom.js';
import { makeStage, C, rr, alpha, mix, label, reduced } from './minigames/stage.js';
import { sfx } from './sound.js';

const W = 420, H = 300;
const BX = W / 2, BY = 150, BR = 58; // 버튼 중심·반지름
const GLASS_MS = 420; // 유리 덮개가 걷히는/덮이는 시간

/**
 * @param {{ state: () => { lockedBy: 'limit'|'sabotage'|'cooldown'|null, leftMs: number, usesLeft: number|null }, onPress: () => void }} o
 */
export function createEmergencyPanel({ state, onPress }) {
  const root = $('emergency-overlay');
  const body = $('emergency-body');
  const status = $('emergency-status');
  let stage = null, open = false;
  let glass = 1, glassFrom = 1, glassTo = 1, glassAt = 0; // 1 = 덮임
  let pressAt = 0, tapAt = 0, sent = false;

  const glassNow = (t) => {
    const k = reduced() ? 1 : Math.min(1, (t - glassAt) / GLASS_MS);
    const e = 1 - (1 - k) ** 3;
    glass = glassFrom + (glassTo - glassFrom) * e;
    return glass;
  };
  const setGlass = (to, t) => { if (to === glassTo) return; glassFrom = glassNow(t); glassTo = to; glassAt = t; };

  function statusText(s) {
    if (s.lockedBy === 'limit') return '이번 판 긴급 회의를 다 썼어요';
    if (s.lockedBy === 'sabotage') return '사보타주를 고치기 전엔 열 수 없어요';
    if (s.lockedBy === 'cooldown') return `${Math.ceil(s.leftMs / 1000)}초 뒤에 열려요`;
    if (sent) return '';
    return s.usesLeft > 0 ? `버튼을 누르면 모두가 모여요 · ${s.usesLeft}회 남음` : '버튼을 누르면 모두가 모여요';
  }

  function draw(g, t) {
    const c = C();
    const s = state();
    setGlass(s.lockedBy ? 1 : 0, t);
    const gl = glassNow(t);
    const txt = statusText(s);
    if (status.textContent !== txt) { status.textContent = txt; status.classList.toggle('is-locked', !!s.lockedBy); }

    // 바탕 판: 철판 + 경고 줄무늬 테두리
    rr(g, 18, 14, W - 36, H - 28, 6);
    g.fillStyle = c.mgMetalDark; g.fill();
    g.save(); rr(g, 18, 14, W - 36, H - 28, 6); g.clip();
    g.strokeStyle = alpha(c.mapHazard, 0.55); g.lineWidth = 10;
    for (let x = -H; x < W; x += 28) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + H, 0); g.stroke(); }
    g.restore();
    rr(g, 34, 30, W - 68, H - 60, 6);
    g.fillStyle = c.mgMetal; g.fill();
    g.strokeStyle = alpha(c.text1, 0.12); g.lineWidth = 1; g.stroke();
    g.fillStyle = alpha(c.text1, 0.08); g.fillRect(36, 31, W - 72, 1);
    // 나사
    for (const [x, y] of [[46, 42], [W - 46, 42], [46, H - 42], [W - 46, H - 42]]) {
      g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fillStyle = c.mgMetalDark; g.fill();
      g.strokeStyle = alpha(c.text1, 0.25); g.beginPath(); g.moveTo(x - 2.5, y); g.lineTo(x + 2.5, y); g.stroke();
    }
    label(g, 'EMERGENCY', BX, 50, { size: 13, weight: 800, color: alpha(c.text1, 0.55) });

    // 버튼 받침(원통) + 버튼
    const press = pressAt ? Math.min(1, (t - pressAt) / 120) * (1 - Math.max(0, Math.min(1, (t - pressAt - 260) / 200))) : 0;
    g.beginPath(); g.ellipse(BX, BY + 16, BR + 18, BR * 0.55 + 12, 0, 0, Math.PI * 2);
    g.fillStyle = c.void; g.fill();
    g.beginPath(); g.ellipse(BX, BY + 8, BR + 16, BR * 0.55 + 10, 0, 0, Math.PI * 2);
    g.fillStyle = c.mgMetalDark; g.fill(); g.strokeStyle = alpha(c.text1, 0.15); g.stroke();
    const lift = 16 - press * 11;
    // 버튼 옆면
    g.beginPath();
    g.ellipse(BX, BY + 8, BR, BR * 0.5, 0, 0, Math.PI);
    g.lineTo(BX - BR, BY + 8 - lift);
    g.ellipse(BX, BY + 8 - lift, BR, BR * 0.5, 0, Math.PI, 0, true);
    g.closePath();
    g.fillStyle = mix(c.alarm, c.void, 0.45); g.fill();
    // 윗면
    const top = BY + 8 - lift;
    g.beginPath(); g.ellipse(BX, top, BR, BR * 0.5, 0, 0, Math.PI * 2);
    g.fillStyle = s.lockedBy ? mix(c.alarm, c.mgMetalDark, 0.35) : c.alarm; g.fill();
    g.strokeStyle = mix(c.alarm, c.text1, 0.35); g.lineWidth = 1.5; g.stroke();
    g.beginPath(); g.ellipse(BX - 14, top - 8, BR * 0.45, BR * 0.13, -0.2, 0, Math.PI * 2);
    g.fillStyle = alpha(c.text1, 0.22); g.fill();

    // 유리 덮개(돔) — gl 1이면 덮임, 0이면 위로 걷힘
    if (gl > 0.01) {
      const up = (1 - gl) * 120;
      g.save();
      g.globalAlpha = Math.min(1, gl * 1.4);
      const gx = BX, gy = BY + 12 - up, rw = BR + 14, rh = 62;
      g.beginPath();
      g.moveTo(gx - rw, gy);
      g.lineTo(gx - rw, gy - rh + 18);
      g.ellipse(gx, gy - rh + 18, rw, rw * 0.5, 0, Math.PI, 0);
      g.lineTo(gx + rw, gy);
      g.ellipse(gx, gy, rw, rw * 0.5, 0, 0, Math.PI);
      g.closePath();
      g.fillStyle = alpha(c.mgGlass, 0.16); g.fill();
      g.strokeStyle = alpha(c.mgGlass, 0.7); g.lineWidth = 1.5; g.stroke();
      g.beginPath(); g.ellipse(gx, gy - rh + 18, rw, rw * 0.5, 0, 0, Math.PI * 2);
      g.fillStyle = alpha(c.mgGlass, 0.12); g.fill(); g.stroke();
      // 반사광
      g.strokeStyle = alpha(c.mgGlass, 0.55); g.lineWidth = 3;
      g.beginPath(); g.moveTo(gx - rw + 12, gy - 6); g.lineTo(gx - rw + 12, gy - rh + 14); g.stroke();
      g.lineWidth = 1.5; g.beginPath(); g.moveTo(gx - rw + 22, gy - 10); g.lineTo(gx - rw + 22, gy - rh + 22); g.stroke();
      // 두드린 자국 반짝(짧게)
      if (tapAt && t - tapAt < 260) {
        g.strokeStyle = alpha(c.text1, 0.6 * (1 - (t - tapAt) / 260)); g.lineWidth = 1.5;
        g.beginPath(); g.arc(gx + 18, gy - rh + 26, 6 + (t - tapAt) / 30, 0, Math.PI * 2); g.stroke();
      }
      // 잠금 띠 + 남은 초
      const tag = s.lockedBy === 'limit' ? '0회' : s.lockedBy === 'sabotage' ? '잠김' : s.lockedBy === 'cooldown' ? `${Math.ceil(s.leftMs / 1000)}` : '';
      if (tag) {
        rr(g, gx - 30, gy + rw * 0.5 + 10, 60, 22, 6);
        g.fillStyle = alpha(c.alarm, 0.2); g.fill(); g.strokeStyle = alpha(c.alarm, 0.7); g.lineWidth = 1; g.stroke();
        label(g, tag, gx, gy + rw * 0.5 + 21, { size: 13, weight: 800, color: c.text1 });
      }
      g.restore();
    }
  }

  function hit(p) {
    const s = state();
    const inButton = Math.hypot((p.x - BX) / (BR + 14), (p.y - (BY - 4)) / (BR * 0.5 + 34)) <= 1;
    if (!inButton) return;
    const now = performance.now();
    if (s.lockedBy) { tapAt = now; sfx('glassTap'); stage?.shake(); return; }
    if (sent) return;
    sent = true; pressAt = now;
    sfx('bigPress');
    setTimeout(() => { if (open) onPress(); }, 180);
  }

  const keydown = (e) => {
    if (!open) return;
    if (e.code === 'Escape') { e.preventDefault(); close(); }
    else if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); hit({ x: BX, y: BY }); }
  };
  window.addEventListener('keydown', keydown);
  $('btn-emergency-close').addEventListener('click', () => close());

  function close(silent = false) {
    if (!open) return;
    stage?.stop(); stage = null;
    body.replaceChildren();
    show(root, false);
    open = false;
    if (!silent) sfx('modalClose');
  }

  return {
    isOpen: () => open,
    open() {
      if (open) return;
      open = true; sent = false; pressAt = 0; tapAt = 0;
      const t = performance.now();
      glassFrom = glassTo = glass = state().lockedBy ? 1 : 0; glassAt = t;
      status.textContent = '';
      sfx('modalOpen');
      show(root, true);
      stage = makeStage(body, { w: W, h: H, label: '긴급 회의 버튼', draw, down: hit });
    },
    /** 서버가 거부했을 때(멀어짐 등) 다시 누를 수 있게 */
    denied() { sent = false; },
    close,
  };
}
