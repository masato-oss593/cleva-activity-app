/**
 * CLEVA Activity Log - Docked Mini Timer Controller
 */
import { formatDuration } from './domain.js';

export function computeElapsedSeconds(session, intervals, nowMs = Date.now()) {
  if (!session) return 0;
  let sec = 0;
  for (const iv of intervals) {
    const s = new Date(iv.start_at).getTime();
    const e = iv.end_at ? new Date(iv.end_at).getTime() : (session.state === 'running' ? nowMs : NaN);
    if (Number.isFinite(s) && Number.isFinite(e) && e > s) sec += (e - s) / 1000;
  }
  return Math.max(0, Math.floor(sec));
}

export function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderMiniTimer(el, store, handlers) {
  const ses = store.getActiveSession();
  const warnBanner = document.getElementById('warn-banner');

  if (!ses) {
    el.className = 'mini-timer';
    el.innerHTML = `
      <div class="timer-info">
        <span class="muted small">現在計測中の活動はありません</span>
      </div>
      <button id="mt-start-btn" class="btn btn-primary" type="button">＋ 活動開始</button>
    `;
    el.querySelector('#mt-start-btn').addEventListener('click', handlers.onOpenStart);
    if (warnBanner) warnBanner.classList.add('hidden');
    return;
  }

  const intervals = store.getSessionIntervals(ses.session_id);
  const elapsed = computeElapsedSeconds(ses, intervals);
  const isRunning = ses.state === 'running';
  const warnMin = Number(store.data?.meta?.long_session_warn_minutes || 240);

  el.className = `mini-timer ${isRunning ? 'running' : 'paused'}`;
  el.innerHTML = `
    <div class="timer-info">
      <span class="timer-dot ${isRunning ? '' : 'paused'}" aria-hidden="true"></span>
      <div class="grow">
        <div class="timer-title">${escHtml(ses.title)}</div>
        <div class="xs muted">${isRunning ? '計測中' : '一時停止中'}</div>
      </div>
    </div>
    <div id="mt-clock" class="timer-clock">${formatDuration(elapsed)}</div>
    <div class="row">
      <button id="mt-toggle" class="btn btn-sm" type="button">${isRunning ? '一時停止' : '再開'}</button>
      <button id="mt-stop" class="btn btn-sm btn-primary" type="button">終了</button>
    </div>
  `;

  el.querySelector('#mt-toggle').addEventListener('click', () => {
    if (isRunning) handlers.onPause(ses);
    else handlers.onResume(ses);
  });
  el.querySelector('#mt-stop').addEventListener('click', () => handlers.onOpenStop(ses));

  if (warnBanner) {
    if (elapsed >= warnMin * 60) {
      warnBanner.classList.remove('hidden');
      warnBanner.innerHTML = `
        <span>連続計測が ${Math.floor(elapsed / 60)}分 を超えています（止め忘れ確認）。</span>
        <button id="warn-fix-end" class="btn btn-sm" type="button">終了時刻を指定して終了</button>
      `;
      warnBanner.querySelector('#warn-fix-end').addEventListener('click', () => handlers.onOpenStop(ses));
    } else {
      warnBanner.classList.add('hidden');
    }
  }
}
