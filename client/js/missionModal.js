// 미션 모달 — 서버가 보낸 퍼즐(missionPuzzle)로 미니게임을 띄우고, 제출/취소/결과를 중계한다.
// 왼쪽: 미션 이름·설명·"단계 1/2", 오른쪽: 미니게임. 닫기 버튼 · Esc = 취소. 판정은 서버.
import { $, show } from './dom.js';
import { getMinigame } from './minigames/index.js';
import { sfx } from './sound.js';

const SUCCESS_MS = 400; // 성공 표시 후 닫기까지
const TOO_FAST_RETRY_MS = 250; // 서버 최소 시간 전이면 같은 답을 잠시 뒤 다시 보낸다

export function createMissionModal({ onSubmit, onCancel }) {
  const root = $('mission-overlay');
  const panel = root.querySelector('.mission-panel');
  const body = $('mission-body');
  let game = null; // 현재 미니게임 인스턴스
  let open = false;
  let lastAnswer = null;
  let retries = 0;
  let closeTimer = 0;

  function teardown() {
    clearTimeout(closeTimer);
    game?.unmount?.();
    game = null;
    body.replaceChildren();
    panel.classList.remove('is-success');
    show(root, false);
    open = false;
  }

  function cancel() {
    if (!open) return;
    const succeeded = panel.classList.contains('is-success');
    if (!succeeded) sfx('modalClose');
    teardown();
    if (!succeeded) onCancel();
  }

  const keydown = (e) => { if (open && e.code === 'Escape') { e.preventDefault(); cancel(); } };
  window.addEventListener('keydown', keydown);
  $('btn-mission-close').addEventListener('click', cancel);

  return {
    isOpen: () => open,
    /** @param mission 내 목록 항목(publicList) @param msg missionPuzzle */
    open(mission, msg) {
      teardown();
      const mg = getMinigame(msg.type);
      if (!mg) { onCancel(); return false; }
      $('mission-room').textContent = mission?.roomName ?? '';
      $('mission-name').textContent = mission?.name ?? '미션';
      $('mission-desc').textContent = mission?.desc ?? '';
      const count = mission?.stepCount ?? 1;
      $('mission-step').textContent = count > 1 ? `단계 ${msg.stepIndex + 1}/${count}` : '';
      $('mission-status').textContent = '';
      open = true;
      retries = 0;
      sfx('modalOpen');
      show(root, true);
      const start = performance.now();
      game = mg.mount(body, msg.puzzle, {
        submit: (answer) => { lastAnswer = answer; onSubmit(answer); },
        cancel,
        now: () => performance.now(),
        elapsed: () => performance.now() - start,
      });
      return true;
    },
    /** missionResult 처리. 모달과 관계없는 결과(start 실패)는 false */
    result(m) {
      if (!open) return false;
      if (m.ok) {
        panel.classList.add('is-success');
        $('mission-status').textContent = m.missionDone ? '미션 완료' : '단계 완료';
        clearTimeout(closeTimer);
        closeTimer = setTimeout(teardown, SUCCESS_MS);
        return true;
      }
      if (m.closed) { teardown(); return true; }
      if (m.reason === 'tooFast' && lastAnswer && retries < 20) {
        retries += 1;
        setTimeout(() => { if (open) onSubmit(lastAnswer); }, TOO_FAST_RETRY_MS);
        return true;
      }
      game?.wrong?.(m.reason);
      return true;
    },
    /** 서버 쪽에서 세션이 이미 끝났을 때(페이즈 변경 등) 조용히 닫기 */
    close: teardown,
  };
}
