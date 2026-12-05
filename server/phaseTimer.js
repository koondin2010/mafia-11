// 페이즈 타이머 헬퍼 — Game의 모든 서버 타이머는 이것 하나로 관리한다.
// 시계/스케줄러를 주입할 수 있어 테스트에서 가짜 시간을 쓸 수 있다.

export class PhaseTimer {
  /**
   * @param {{ now?: () => number, setTimeout?: Function, clearTimeout?: Function }} clock
   */
  constructor(clock = {}) {
    this.now = clock.now ?? Date.now;
    this._set = clock.setTimeout ?? setTimeout;
    this._clear = clock.clearTimeout ?? clearTimeout;
    this.handle = null;
    this.endsAt = null;
    this.callback = null;
    this.onError = null; // 콜백 예외 처리기 (Game이 방 단위 오류로 처리한다). 없으면 기록만
  }

  /** ms 뒤에 cb 실행. 이전 타이머는 자동 취소. */
  start(ms, cb) {
    this.cancel();
    this.callback = cb;
    this.endsAt = this.now() + ms;
    this._schedule(ms);
  }

  _schedule(ms) {
    this.handle = this._set(() => {
      const cb = this.callback;
      this.handle = null;
      this.endsAt = null;
      this.callback = null;
      try {
        cb?.();
      } catch (e) {
        // 타이머 콜백의 예외가 프로세스를 죽이지 않게 — 방 단위로 처리
        if (this.onError) this.onError(e);
        else console.error(e);
      }
    }, Math.max(0, ms));
  }

  /** 남은 시간을 deltaMs만큼 늘린다(음수면 줄임). */
  extend(deltaMs) {
    if (!this.isActive()) return false;
    const remaining = Math.max(0, this.endsAt - this.now() + deltaMs);
    this._clear(this.handle);
    this.endsAt = this.now() + remaining;
    this._schedule(remaining);
    return true;
  }

  /** 지금 즉시 만료시켜 콜백을 실행한다. */
  fireNow() {
    if (!this.isActive()) return false;
    const cb = this.callback;
    this.cancel();
    cb?.();
    return true;
  }

  cancel() {
    if (this.handle !== null) this._clear(this.handle);
    this.handle = null;
    this.endsAt = null;
    this.callback = null;
  }

  isActive() {
    return this.handle !== null;
  }

  remainingMs() {
    return this.isActive() ? Math.max(0, this.endsAt - this.now()) : 0;
  }
}
