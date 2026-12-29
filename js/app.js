/**
 * CLEVA Activity Log - Main Application Controller (ES Module)
 */
import { ApiClient, loadConnectionConfig, saveConnectionConfig } from './api.js';
import { Store } from './store.js';
import { createMockServer } from './mock_server.js';
import { renderMiniTimer, computeElapsedSeconds, escHtml } from './timer.js';
import { formatDuration, toJstIso, toJstYmd, detectSessionOverlaps } from './domain.js';
import { renderHomeView } from './views/home.js';
import { renderProjectsView } from './views/projects.js';
import { renderHistoryView } from './views/history.js';
import { renderAchievementsView } from './views/achievements.js';
import { openSettingsModal } from './views/settings.js';

const THEME_KEY = 'cleva_theme_v1';
const params = new URLSearchParams(location.search);
const useMock = params.get('mode') === 'mock';
const mockServer = useMock ? createMockServer() : null;

const store = new Store();
const api = new ApiClient({
  mockServer,
  onQueueChange: (q) => updateSyncBadge(q),
  onConflict: (info) => openConflictModal(info)
});

let timerTickId = null;
let toastTimerId = null;

function applyTheme(mode) {
  localStorage.setItem(THEME_KEY, mode);
  if (mode === 'light') document.documentElement.setAttribute('data-theme', 'light');
  else if (mode === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
  else document.documentElement.removeAttribute('data-theme');
}
applyTheme(localStorage.getItem(THEME_KEY) || 'system');

function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimerId);
  toastTimerId = setTimeout(() => el.classList.add('hidden'), 3200);
}

function updateSyncBadge(queue = api.getQueue()) {
  const badge = document.getElementById('sync-badge');
  const cnt = document.getElementById('sync-count');
  if (!badge || !cnt) return;
  cnt.textContent = String(queue.length);
  badge.classList.toggle('hidden', queue.length === 0);
}

function openModal(innerHtml, wide = false) {
  const bd = document.getElementById('modal-backdrop');
  const panel = document.getElementById('modal-panel');
  panel.className = `modal-panel${wide ? ' wide' : ''}`;
  panel.innerHTML = innerHtml;
  bd.classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modal-backdrop').classList.add('hidden');
}

document.getElementById('modal-backdrop').addEventListener('click', (e) => {
  if (e.target.id === 'modal-backdrop') closeModal();
});

function isoToLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const jst = new Date(d.getTime() + 9 * 3600000);
  return jst.toISOString().slice(0, 16);
}

function localInputToJstIso(val) {
  if (!val) return '';
  return `${val}:00+09:00`;
}

const ctx = {
  selectedProjectId: '',
  toast,
  openModal,
  closeModal,
  applyTheme,

  async refresh() {
    const res = await api.call('bootstrap');
    if (res.ok) {
      store.setData(res.data);
      document.getElementById('error-banner').classList.add('hidden');
    } else {
      store.setError(res.error?.message || 'データ取得に失敗しました');
      showErrorBanner(res.error?.message || 'データ取得に失敗しました');
    }
  },

  async startSession(payload, conflictStrategy = 'ask') {
    const active = store.getActiveSession();
    if (active && conflictStrategy === 'ask') {
      openSwitchConflictModal(active, payload);
      return;
    }
    const body = {
      ...payload,
      conflict_strategy: conflictStrategy,
      active_base_version: active ? active.version : undefined
    };
    const res = await api.call('session_start', body, { queueOnOffline: true });
    handleMutationResult(res, `「${payload.title}」を開始しました`);
  },

  async pauseSession(ses) {
    const res = await api.call('session_pause', { session_id: ses.session_id, base_version: ses.version }, { queueOnOffline: true });
    handleMutationResult(res, '一時停止しました');
  },

  async resumeSession(ses) {
    const res = await api.call('session_resume', { session_id: ses.session_id, base_version: ses.version }, { queueOnOffline: true });
    handleMutationResult(res, '計測を再開しました');
  },

  async stopSession(payload) {
    const res = await api.call('session_stop', payload, { queueOnOffline: true });
    handleMutationResult(res, '活動を保存しました');
  },

  async saveManualSession(payload) {
    const res = await api.call('session_save_manual', payload, { queueOnOffline: true });
    handleMutationResult(res, '事後記録を保存しました');
  },

  async updateSession(payload) {
    const res = await api.call('session_update', payload, { queueOnOffline: true });
    handleMutationResult(res, '活動を更新しました');
  },

  async deleteSession(ses) {
    const res = await api.call('session_delete', { session_id: ses.session_id, base_version: ses.version }, { queueOnOffline: true });
    handleMutationResult(res, '活動を削除しました');
  },

  async toggleTaskComplete(taskId, completed, baseVersion) {
    const res = await api.call('task_toggle_complete', { task_id: taskId, completed, base_version: baseVersion }, { queueOnOffline: true });
    handleMutationResult(res, completed ? 'タスクを完了にしました' : 'タスクを進行中に戻しました');
  },

  async updateTaskMeta(payload) {
    const res = await api.call('task_update_meta', payload, { queueOnOffline: true });
    handleMutationResult(res, 'タスクを更新しました');
  },

  async upsertTask(payload) {
    const res = await api.call('task_upsert', payload, { queueOnOffline: true });
    handleMutationResult(res, 'タスクを保存しました');
  },

  async upsertProject(payload) {
    const res = await api.call('project_upsert', payload, { queueOnOffline: true });
    handleMutationResult(res, 'プロジェクトを保存しました');
  },

  async upsertCategory(payload) {
    const res = await api.call('category_upsert', payload, { queueOnOffline: true });
    handleMutationResult(res, 'カテゴリを保存しました');
  },

  async upsertPreset(payload) {
    const res = await api.call('preset_upsert', payload, { queueOnOffline: true });
    handleMutationResult(res, '定型活動を保存しました');
  },

  async createAssessment(payload) {
    const res = await api.call('assessment_create', payload, { queueOnOffline: true });
    handleMutationResult(res, '習熟度を記録しました');
  },

  async deleteAssessment(id) {
    const res = await api.call('assessment_delete', { assessment_id: id }, { queueOnOffline: true });
    handleMutationResult(res, '評価を削除しました');
  },

  async upsertAchievement(payload) {
    const res = await api.call('achievement_upsert', payload, { queueOnOffline: true });
    handleMutationResult(res, '実績ルールを保存しました');
  },

  async updateSettings(payload) {
    const res = await api.call('settings_update', payload, { queueOnOffline: false });
    handleMutationResult(res, '設定を保存しました');
  },

  async syncHealthNow() {
    toast('健康データを同期しています…');
    const res = await api.call('health_sync_now', {}, { queueOnOffline: false });
    handleMutationResult(res, res.ok ? '健康データを同期しました' : '健康データ同期で一部エラーが発生しました');
  },

  async replayOfflineQueue() {
    const res = await api.replayQueue((itemRes) => {
      if (itemRes.data?.bootstrap) store.setData(itemRes.data.bootstrap);
    });
    if (res.ok) {
      toast(`未同期の操作 ${res.processed}件 を同期しました`);
      await ctx.refresh();
    } else if (res.stoppedReason === 'NETWORK_ERROR') {
      toast('通信できないため再送を中断しました');
    } else if (res.stoppedReason && res.stoppedReason !== 'STALE_VERSION_CONFLICT' && res.stoppedReason !== 'CONFLICT_ACTIVE_SESSION') {
      toast(`再送エラー: ${res.message || res.stoppedReason}`);
    }
  },

  async exportAllJson() {
    const res = await api.call('export_all');
    if (!res.ok) { toast('エクスポート失敗'); return; }
    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `cleva_backup_${toJstYmd()}.json`;
    a.click();
    toast('JSONバックアップを出力しました');
  },

  openStartModal() {
    const cats = (store.data?.categories || []).filter((c) => c.active !== false);
    const projs = store.data?.projects || [];
    openModal(`
      <div class="row-between"><h3 class="card-title">自由入力で活動を開始</h3><button class="btn btn-xs" id="m-close" type="button">閉じる</button></div>
      <div class="stack">
        <div class="field"><label>活動名 *</label><input id="fs-title" type="text" placeholder="例：復習、ドキュメント整理、散歩" /></div>
        <div class="grid-2">
          <div class="field"><label>カテゴリ</label><select id="fs-cat"><option value="">未分類</option>${cats.map((c) => `<option value="${escHtml(c.category_id)}">${escHtml(c.name)}</option>`).join('')}</select></div>
          <div class="field"><label>プロジェクト（任意）</label><select id="fs-proj"><option value="">なし</option>${projs.map((p) => `<option value="${escHtml(p.project_id)}">${escHtml(p.name)}</option>`).join('')}</select></div>
        </div>
        <button class="btn btn-primary" id="fs-go" type="button">計測を開始</button>
      </div>
    `);
    document.getElementById('m-close')?.addEventListener('click', closeModal);
    document.getElementById('fs-go')?.addEventListener('click', () => {
      const title = document.getElementById('fs-title').value.trim();
      if (!title) { toast('活動名を入力してください'); return; }
      closeModal();
      ctx.startSession({
        title,
        category_id: document.getElementById('fs-cat').value,
        project_id: document.getElementById('fs-proj').value,
        source: 'web'
      });
    });
  },

  openStopModal(ses) {
    const intervals = store.getSessionIntervals(ses.session_id);
    const elapsed = computeElapsedSeconds(ses, intervals);
    const task = ses.task_id ? (store.data?.tasks || []).find((t) => t.task_id === ses.task_id) : null;
    const preset = (store.data?.presets || []).find((p) => p.title === ses.title || (ses.task_id && p.task_id === ses.task_id));
    const pairs = store.getPastOutcomePairs();
    const defMetric = task?.target_metric || preset?.default_metric || '';
    const defUnit = task?.target_unit || preset?.default_unit || '';
    const increments = String(preset?.quick_increments || '1,5,10').split(',').map((x) => Number(x.trim())).filter((n) => n > 0);
    const warnMin = Number(store.data?.meta?.long_session_warn_minutes || 240);

    openModal(`
      <div class="row-between">
        <div>
          <h3 class="card-title">活動を終了：${escHtml(ses.title)}</h3>
          <div class="xs muted num">実作業時間: ${formatDuration(elapsed)}</div>
        </div>
        <button class="btn btn-xs" id="m-close" type="button">戻る</button>
      </div>

      <button class="btn btn-ok" id="st-time-only" type="button" style="width:100%;">時間のみで保存（追加入力を省略）</button>

      ${elapsed >= warnMin * 60 ? `
        <div class="field">
          <label>終了時刻を修正（長時間計測のため確認推奨）</label>
          <input id="st-end-at" type="datetime-local" value="${escHtml(isoToLocalInput(toJstIso()))}" />
        </div>
      ` : ''}

      <div class="card" style="padding:12px;">
        <div class="card-title" style="margin-bottom:6px;">成果を記録（任意）</div>
        <div class="grid-3">
          <div class="field"><label>指標名</label><input id="st-metric" type="text" value="${escHtml(defMetric)}" placeholder="例：過去問演習" /></div>
          <div class="field"><label>数量</label><input id="st-qty" type="number" min="0" step="any" placeholder="0" /></div>
          <div class="field"><label>単位</label><input id="st-unit" type="text" value="${escHtml(defUnit)}" placeholder="例：ページ" /></div>
        </div>
        <div class="row" style="margin-top:6px;">
          ${increments.map((n) => `<button class="btn btn-xs" data-qadd="${n}" type="button">+${n}</button>`).join('')}
        </div>
        ${pairs.length > 0 ? `<div class="chips" style="margin-top:8px;">${pairs.slice(0, 8).map((p) => `<button class="chip" data-pair-m="${escHtml(p.metric)}" data-pair-u="${escHtml(p.unit)}" type="button">${escHtml(p.metric)}（${escHtml(p.unit)}）</button>`).join('')}</div>` : ''}
      </div>

      ${task && task.status !== '完了' ? `
        <div class="card" style="padding:12px;">
          <div class="card-title" style="margin-bottom:6px;">タスク更新（任意）</div>
          ${!task.target_quantity ? `
            <div class="field">
              <label>部分進捗（手動は 0〜95% / 100%は下の完了チェック）: <strong id="st-mp-lbl" class="num">${Number(task.manual_progress) || 0}%</strong></label>
              <input id="st-mp" type="range" min="0" max="95" step="5" value="${Number(task.manual_progress) || 0}" />
            </div>
          ` : ''}
          <label class="row small" style="margin-top:6px;cursor:pointer;">
            <input id="st-complete" type="checkbox" style="width:auto;" />
            <span>このタスクを「完了」にする（時間記録のみでは完了になりません）</span>
          </label>
        </div>
      ` : ''}

      <div class="field"><label>活動内容・メモ（任意）</label><textarea id="st-memo" placeholder="やったこと・次回へのメモ"></textarea></div>
      <button class="btn btn-primary" id="st-save" type="button">記録して終了</button>
    `);

    document.getElementById('m-close')?.addEventListener('click', closeModal);
    document.getElementById('st-mp')?.addEventListener('input', (e) => {
      document.getElementById('st-mp-lbl').textContent = `${e.target.value}%`;
    });
    document.querySelectorAll('[data-qadd]').forEach((b) => {
      b.addEventListener('click', () => {
        const inp = document.getElementById('st-qty');
        inp.value = String((Number(inp.value) || 0) + Number(b.dataset.qadd));
      });
    });
    document.querySelectorAll('[data-pair-m]').forEach((b) => {
      b.addEventListener('click', () => {
        document.getElementById('st-metric').value = b.dataset.pairM;
        document.getElementById('st-unit').value = b.dataset.pairU;
      });
    });

    const getEndIso = () => {
      const inp = document.getElementById('st-end-at');
      return (inp && inp.value) ? localInputToJstIso(inp.value) : toJstIso();
    };

    document.getElementById('st-time-only')?.addEventListener('click', () => {
      closeModal();
      ctx.stopSession({ session_id: ses.session_id, end_at: getEndIso(), base_version: ses.version });
    });
    document.getElementById('st-save')?.addEventListener('click', () => {
      const m = document.getElementById('st-metric').value.trim();
      const q = Number(document.getElementById('st-qty').value);
      const u = document.getElementById('st-unit').value.trim();
      const outcomes = (m && u && q > 0) ? [{ metric: m, quantity: q, unit: u, task_id: ses.task_id || '' }] : [];
      const mpEl = document.getElementById('st-mp');
      const cmpEl = document.getElementById('st-complete');
      closeModal();
      ctx.stopSession({
        session_id: ses.session_id,
        end_at: getEndIso(),
        memo: document.getElementById('st-memo').value,
        outcomes,
        task_manual_progress: mpEl ? Number(mpEl.value) : undefined,
        mark_task_complete: cmpEl ? cmpEl.checked : false,
        base_version: ses.version
      });
    });
  },

  openSessionEditModal(ses) {
    const isNew = !ses;
    const cats = store.data?.categories || [];
    const projs = store.data?.projects || [];
    const existingOut = ses ? (store.data?.outcomes || []).find((o) => o.session_id === ses.session_id) : null;
    const defaultStart = ses ? isoToLocalInput(ses.start_at) : `${store.data.today_ymd}T09:00`;
    const defaultEnd = ses ? isoToLocalInput(ses.end_at) : `${store.data.today_ymd}T10:00`;
    const breakSec = ses && ses.start_at && ses.end_at
      ? Math.max(0, Math.round((new Date(ses.end_at).getTime() - new Date(ses.start_at).getTime()) / 1000) - Number(ses.active_seconds || 0))
      : 0;

    openModal(`
      <div class="row-between"><h3 class="card-title">${isNew ? '活動を事後登録' : '活動を編集'}</h3><button class="btn btn-xs" id="m-close" type="button">閉じる</button></div>
      <div class="stack">
        <div class="field"><label>活動名 *</label><input id="se-title" type="text" value="${escHtml(ses?.title || '')}" /></div>
        <div class="grid-2">
          <div class="field"><label>開始日時 (JST)</label><input id="se-start" type="datetime-local" value="${escHtml(defaultStart)}" /></div>
          <div class="field"><label>終了日時 (JST)</label><input id="se-end" type="datetime-local" value="${escHtml(defaultEnd)}" /></div>
        </div>
        <div class="grid-3">
          <div class="field"><label>休憩（分）</label><input id="se-break" type="number" min="0" value="${Math.round(breakSec / 60)}" /></div>
          <div class="field"><label>カテゴリ</label><select id="se-cat"><option value="">未分類</option>${cats.map((c) => `<option value="${escHtml(c.category_id)}" ${ses?.category_id === c.category_id ? 'selected' : ''}>${escHtml(c.name)}</option>`).join('')}</select></div>
          <div class="field"><label>プロジェクト</label><select id="se-proj"><option value="">なし</option>${projs.map((p) => `<option value="${escHtml(p.project_id)}" ${ses?.project_id === p.project_id ? 'selected' : ''}>${escHtml(p.name)}</option>`).join('')}</select></div>
        </div>
        <div class="grid-3">
          <div class="field"><label>成果指標（任意）</label><input id="se-metric" type="text" value="${escHtml(existingOut?.metric || '')}" /></div>
          <div class="field"><label>数量</label><input id="se-qty" type="number" min="0" step="any" value="${escHtml(existingOut?.quantity ?? '')}" /></div>
          <div class="field"><label>単位</label><input id="se-unit" type="text" value="${escHtml(existingOut?.unit || '')}" /></div>
        </div>
        <div class="field"><label>メモ</label><textarea id="se-memo">${escHtml(ses?.memo || '')}</textarea></div>
        <div id="se-overlap-warn" class="banner banner-warn hidden" style="border-radius:8px;"></div>
        <div class="row-between">
          ${!isNew ? `<button class="btn btn-sm btn-danger" id="se-del" type="button">削除</button>` : '<span></span>'}
          <button class="btn btn-primary" id="se-save" type="button">保存</button>
        </div>
      </div>
    `);
    document.getElementById('m-close')?.addEventListener('click', closeModal);
    const checkOverlap = () => {
      const sIso = localInputToJstIso(document.getElementById('se-start').value);
      const eIso = localInputToJstIso(document.getElementById('se-end').value);
      const ov = detectSessionOverlaps(store.data?.sessions || [], sIso, eIso, ses?.session_id || '');
      const el = document.getElementById('se-overlap-warn');
      if (ov.length > 0) {
        el.classList.remove('hidden');
        el.textContent = `⚠ 既存活動（${ov.map((x) => x.title).join('、')}）と時間が重複しています。確認のうえ保存してください。`;
      } else el.classList.add('hidden');
    };
    document.getElementById('se-start')?.addEventListener('change', checkOverlap);
    document.getElementById('se-end')?.addEventListener('change', checkOverlap);
    checkOverlap();

    document.getElementById('se-del')?.addEventListener('click', () => {
      closeModal();
      ctx.deleteSession(ses);
    });
    document.getElementById('se-save')?.addEventListener('click', () => {
      const sIso = localInputToJstIso(document.getElementById('se-start').value);
      const eIso = localInputToJstIso(document.getElementById('se-end').value);
      const m = document.getElementById('se-metric').value.trim();
      const q = Number(document.getElementById('se-qty').value);
      const u = document.getElementById('se-unit').value.trim();
      const payload = {
        title: document.getElementById('se-title').value.trim() || '活動',
        start_at: sIso,
        end_at: eIso,
        break_seconds: Math.max(0, Number(document.getElementById('se-break').value || 0)) * 60,
        category_id: document.getElementById('se-cat').value,
        project_id: document.getElementById('se-proj').value,
        memo: document.getElementById('se-memo').value,
        outcomes: (m && u && q > 0) ? [{ metric: m, quantity: q, unit: u }] : []
      };
      closeModal();
      if (isNew) ctx.saveManualSession(payload);
      else ctx.updateSession({ ...payload, session_id: ses.session_id, base_version: ses.version });
    });
  },

  openProjectModal(proj) {
    const isNew = !proj;
    const cats = store.data?.categories || [];
    openModal(`
      <div class="row-between"><h3 class="card-title">${isNew ? '新規プロジェクト（目標管理タブにも追記）' : 'プロジェクト編集'}</h3><button class="btn btn-xs" id="m-close" type="button">閉じる</button></div>
      <div class="stack">
        <div class="field"><label>プロジェクト名 *</label><input id="pm-name" type="text" value="${escHtml(proj?.name || '')}" /></div>
        <div class="grid-2">
          <div class="field"><label>カテゴリ</label><select id="pm-cat">${cats.map((c) => `<option value="${escHtml(c.category_id)}" ${proj?.category_id === c.category_id ? 'selected' : ''}>${escHtml(c.name)}</option>`).join('')}</select></div>
          <div class="field"><label>状態</label><select id="pm-status">${['進行中', '準備中', '保留', '完了'].map((s) => `<option ${proj?.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        </div>
        <div class="field"><label>目標</label><input id="pm-goal" type="text" value="${escHtml(proj?.goal || '')}" /></div>
        <div class="field"><label>期限（任意）</label><input id="pm-due" type="date" value="${escHtml(proj?.due_date || '')}" /></div>
        <button class="btn btn-primary" id="pm-save" type="button">保存</button>
      </div>
    `);
    document.getElementById('m-close')?.addEventListener('click', closeModal);
    document.getElementById('pm-save')?.addEventListener('click', () => {
      const name = document.getElementById('pm-name').value.trim();
      if (!name) { toast('プロジェクト名を入力してください'); return; }
      closeModal();
      ctx.upsertProject({
        project_id: proj?.project_id,
        name,
        category_id: document.getElementById('pm-cat').value,
        status: document.getElementById('pm-status').value,
        goal: document.getElementById('pm-goal').value,
        due_date: document.getElementById('pm-due').value,
        base_version: proj?.version
      });
    });
  },

  openTaskModal(task, proj) {
    const isNew = !task;
    openModal(`
      <div class="row-between"><h3 class="card-title">${isNew ? 'タスク追加（タスク管理タブにも追記）' : 'タスク編集'}</h3><button class="btn btn-xs" id="m-close" type="button">閉じる</button></div>
      <div class="stack">
        <div class="field"><label>タスク名 *</label><input id="tm-title" type="text" value="${escHtml(task?.title || '')}" /></div>
        <div class="grid-3">
          <div class="field"><label>期限</label><input id="tm-due" type="date" value="${escHtml(task?.due_date || '')}" /></div>
          <div class="field"><label>今日ピン/予定日</label><input id="tm-plan" type="date" value="${escHtml(task?.planned_date || '')}" /></div>
          <div class="field"><label>重み</label><input id="tm-weight" type="number" min="0" step="0.5" value="${escHtml(task?.weight ?? 1)}" /></div>
        </div>
        <div class="grid-3">
          <div class="field"><label>目標指標（任意）</label><input id="tm-tmetric" type="text" value="${escHtml(task?.target_metric || '')}" placeholder="例：過去問演習" /></div>
          <div class="field"><label>目標数量</label><input id="tm-tqty" type="number" min="0" step="any" value="${escHtml(task?.target_quantity ?? '')}" /></div>
          <div class="field"><label>単位</label><input id="tm-tunit" type="text" value="${escHtml(task?.target_unit || '')}" placeholder="例：ページ" /></div>
        </div>
        ${!task?.target_quantity && task?.status !== '完了' ? `
          <div class="field"><label>手動部分進捗（0〜95%）: <strong id="tm-mp-l" class="num">${Number(task?.manual_progress) || 0}%</strong></label><input id="tm-mp" type="range" min="0" max="95" step="5" value="${Number(task?.manual_progress) || 0}" /></div>
        ` : ''}
        <button class="btn btn-primary" id="tm-save" type="button">保存</button>
      </div>
    `);
    document.getElementById('m-close')?.addEventListener('click', closeModal);
    document.getElementById('tm-mp')?.addEventListener('input', (e) => { document.getElementById('tm-mp-l').textContent = `${e.target.value}%`; });
    document.getElementById('tm-save')?.addEventListener('click', () => {
      const title = document.getElementById('tm-title').value.trim();
      if (!title) { toast('タスク名を入力してください'); return; }
      const mpEl = document.getElementById('tm-mp');
      closeModal();
      ctx.upsertTask({
        task_id: task?.task_id,
        project_id: task?.project_id || proj?.project_id || '',
        project_name: task?.project_name || proj?.name || '',
        title,
        due_date: document.getElementById('tm-due').value,
        planned_date: document.getElementById('tm-plan').value,
        weight: Number(document.getElementById('tm-weight').value || 1),
        target_metric: document.getElementById('tm-tmetric').value.trim(),
        target_quantity: document.getElementById('tm-tqty').value === '' ? '' : Number(document.getElementById('tm-tqty').value),
        target_unit: document.getElementById('tm-tunit').value.trim(),
        manual_progress: mpEl ? Number(mpEl.value) : (task?.manual_progress || 0),
        base_version: task?.version
      });
    });
  },

  openAssessmentModal(proj) {
    openModal(`
      <div class="row-between"><h3 class="card-title">習熟度を記録（${escHtml(proj.name)}）</h3><button class="btn btn-xs" id="m-close" type="button">閉じる</button></div>
      <div class="stack">
        <div class="field"><label>測定日</label><input id="am-date" type="date" value="${escHtml(store.data.today_ymd)}" /></div>
        <div class="field"><label>対象（例：2019年度過去問） *</label><input id="am-scope" type="text" /></div>
        <div class="grid-2">
          <div class="field"><label>得点 *</label><input id="am-score" type="number" min="0" step="any" /></div>
          <div class="field"><label>満点 *</label><input id="am-max" type="number" min="1" step="any" value="100" /></div>
        </div>
        <button class="btn btn-primary" id="am-save" type="button">記録</button>
      </div>
    `);
    document.getElementById('m-close')?.addEventListener('click', closeModal);
    document.getElementById('am-save')?.addEventListener('click', () => {
      closeModal();
      ctx.createAssessment({
        project_id: proj.project_id,
        measured_at: document.getElementById('am-date').value,
        scope: document.getElementById('am-scope').value.trim() || '評価',
        score: Number(document.getElementById('am-score').value),
        max_score: Number(document.getElementById('am-max').value)
      });
    });
  },

  openAchievementModal(rule) {
    const isNew = !rule;
    openModal(`
      <div class="row-between"><h3 class="card-title">${isNew ? '実績ルール追加' : '実績ルール編集'}</h3><button class="btn btn-xs" id="m-close" type="button">閉じる</button></div>
      <div class="stack">
        <div class="field"><label>実績名 *</label><input id="ac-name" type="text" value="${escHtml(rule?.name || '')}" /></div>
        <div class="grid-2">
          <div class="field"><label>種別</label><select id="ac-source"><option value="activity" ${rule?.source !== 'health' ? 'selected' : ''}>活動</option><option value="health" ${rule?.source === 'health' ? 'selected' : ''}>健康</option></select></div>
          <div class="field"><label>集計方法</label><select id="ac-agg">${['sum', 'count_days_gte', 'streak_days', 'project_complete'].map((a) => `<option ${rule?.aggregation === a ? 'selected' : ''}>${a}</option>`).join('')}</select></div>
        </div>
        <div class="grid-3">
          <div class="field"><label>指標</label><input id="ac-metric" type="text" value="${escHtml(rule?.metric || 'active_seconds')}" /></div>
          <div class="field"><label>閾値（秒/日/歩/kcal/件）</label><input id="ac-th" type="number" value="${escHtml(rule?.threshold ?? 18000)}" /></div>
          <div class="field"><label>期間</label><select id="ac-per">${['all', 'week', 'month'].map((p) => `<option ${rule?.period === p ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
        </div>
        <div class="field"><label>日別目標（count_days_gte 用・睡眠8h=480）</label><input id="ac-dt" type="number" value="${escHtml(rule?.daily_target ?? '')}" /></div>
        <button class="btn btn-primary" id="ac-save" type="button">保存</button>
      </div>
    `);
    document.getElementById('m-close')?.addEventListener('click', closeModal);
    document.getElementById('ac-save')?.addEventListener('click', () => {
      closeModal();
      ctx.upsertAchievement({
        achievement_id: rule?.achievement_id,
        name: document.getElementById('ac-name').value.trim(),
        source: document.getElementById('ac-source').value,
        aggregation: document.getElementById('ac-agg').value,
        metric: document.getElementById('ac-metric').value.trim(),
        threshold: Number(document.getElementById('ac-th').value),
        period: document.getElementById('ac-per').value,
        daily_target: document.getElementById('ac-dt').value === '' ? '' : Number(document.getElementById('ac-dt').value),
        base_version: rule?.version
      });
    });
  },

  openCategoryModal() {
    openModal(`
      <div class="row-between"><h3 class="card-title">カテゴリ追加</h3><button class="btn btn-xs" id="m-close" type="button">閉じる</button></div>
      <div class="stack">
        <div class="field"><label>カテゴリ名</label><input id="cm-name" type="text" /></div>
        <div class="field"><label>アクセントカラー</label><input id="cm-color" type="color" value="#3b82f6" /></div>
        <button class="btn btn-primary" id="cm-save" type="button">保存</button>
      </div>
    `);
    document.getElementById('m-close')?.addEventListener('click', closeModal);
    document.getElementById('cm-save')?.addEventListener('click', () => {
      closeModal();
      ctx.upsertCategory({ name: document.getElementById('cm-name').value.trim(), color: document.getElementById('cm-color').value });
    });
  },

  openPresetModal(preset) {
    const cats = store.data?.categories || [];
    openModal(`
      <div class="row-between"><h3 class="card-title">${preset ? '定型活動編集' : '定型活動追加'}</h3><button class="btn btn-xs" id="m-close" type="button">閉じる</button></div>
      <div class="stack">
        <div class="field"><label>表示名</label><input id="pr-title" type="text" value="${escHtml(preset?.title || '')}" /></div>
        <div class="field"><label>カテゴリ</label><select id="pr-cat">${cats.map((c) => `<option value="${escHtml(c.category_id)}" ${preset?.category_id === c.category_id ? 'selected' : ''}>${escHtml(c.name)}</option>`).join('')}</select></div>
        <div class="grid-3">
          <div class="field"><label>既定指標</label><input id="pr-m" type="text" value="${escHtml(preset?.default_metric || '')}" /></div>
          <div class="field"><label>既定単位</label><input id="pr-u" type="text" value="${escHtml(preset?.default_unit || '')}" /></div>
          <div class="field"><label>加算ボタン</label><input id="pr-q" type="text" value="${escHtml(preset?.quick_increments || '1,5,10')}" /></div>
        </div>
        <button class="btn btn-primary" id="pr-save" type="button">保存</button>
      </div>
    `);
    document.getElementById('m-close')?.addEventListener('click', closeModal);
    document.getElementById('pr-save')?.addEventListener('click', () => {
      closeModal();
      ctx.upsertPreset({
        preset_id: preset?.preset_id,
        title: document.getElementById('pr-title').value.trim(),
        category_id: document.getElementById('pr-cat').value,
        default_metric: document.getElementById('pr-m').value.trim(),
        default_unit: document.getElementById('pr-u').value.trim(),
        quick_increments: document.getElementById('pr-q').value.trim() || '1,5,10',
        base_version: preset?.version
      });
    });
  }
};

function openSwitchConflictModal(activeSes, nextPayload) {
  openModal(`
    <h3 class="card-title">現在別の活動が計測中です</h3>
    <div class="small">計測中: <strong>${escHtml(activeSes.title)}</strong>（${activeSes.state === 'running' ? '稼働中' : '一時停止中'}）<br>新しく「<strong>${escHtml(nextPayload.title)}</strong>」を開始する方法を選んでください。</div>
    <div class="stack">
      <button class="btn btn-primary" id="sw-stop" type="button">現在の活動を終了して切り替える</button>
      <button class="btn" id="sw-pause" type="button">現在の活動を一時停止して切り替える</button>
      <button class="btn btn-ghost" id="sw-cancel" type="button">キャンセル</button>
    </div>
  `);
  document.getElementById('sw-stop')?.addEventListener('click', () => { closeModal(); ctx.startSession(nextPayload, 'stop_current'); });
  document.getElementById('sw-pause')?.addEventListener('click', () => { closeModal(); ctx.startSession(nextPayload, 'pause_current'); });
  document.getElementById('sw-cancel')?.addEventListener('click', closeModal);
}

function openConflictModal({ item, error, fromQueue }) {
  openModal(`
    <h3 class="card-title" style="color:var(--danger);">端末間の更新競合を検出しました</h3>
    <div class="small">${escHtml(error.message || '別端末で先に更新されたため、古い状態での上書きを中止しました。')}</div>
    <div class="xs muted mono" style="background:var(--surface-2);padding:8px;border-radius:6px;">
      操作: ${escHtml(item.action)} / 送信元版: v${escHtml(error.client_base_version ?? '?')} / サーバー版: v${escHtml(error.server_version ?? '?')}
    </div>
    <div class="stack">
      <button class="btn btn-primary" id="cf-accept-server" type="button">サーバーの最新状態を採用（未送信のこの操作を破棄）</button>
      <button class="btn" id="cf-close" type="button">あとで確認する（キューに保持）</button>
    </div>
  `);
  document.getElementById('cf-accept-server')?.addEventListener('click', async () => {
    if (fromQueue) api.dropQueueItem(item.request_id);
    closeModal();
    await ctx.refresh();
    toast('サーバーの最新状態を採用しました');
  });
  document.getElementById('cf-close')?.addEventListener('click', closeModal);
}

function showErrorBanner(msg) {
  const el = document.getElementById('error-banner');
  el.textContent = msg;
  el.classList.remove('hidden');
}

function handleMutationResult(res, successMsg) {
  if (res.ok) {
    if (res.data?.bootstrap) store.setData(res.data.bootstrap);
    if (res.data?.newlyUnlocked && res.data.newlyUnlocked.length > 0) {
      toast(`実績解除: ${res.data.newlyUnlocked.length}件（実績図鑑で確認できます）`);
    } else {
      toast(successMsg);
    }
  } else if (res.queued) {
    toast('オフラインのため未同期キューに保存しました');
  } else if (res.error?.code !== 'STALE_VERSION_CONFLICT' && res.error?.code !== 'CONFLICT_ACTIVE_SESSION') {
    toast(`エラー: ${res.error?.message || '操作に失敗しました'}`);
    showErrorBanner(res.error?.message || '操作に失敗しました');
  }
}

function renderSetupWizard() {
  document.getElementById('env-badge').textContent = '未接続';
  const container = document.getElementById('view-container');
  container.innerHTML = `
    <div class="card" style="max-width:520px;margin:24px auto;">
      <h2 class="card-title" style="font-size:17px;margin-bottom:8px;">CLEVA Activity Log 初期接続</h2>
      <p class="small muted" style="margin-top:0;">GAS Web App の URL と、初回発行した Web 端末トークンを入力してください。情報はブラウザのローカル領域にのみ保存されます。</p>
      <div class="stack">
        <div class="field"><label>GAS Web App URL</label><input id="wiz-url" type="url" placeholder="https://script.google.com/macros/s/.../exec" /></div>
        <div class="field"><label>Web 端末トークン（WEB_TOKEN）</label><input id="wiz-token" type="password" placeholder="初回セットアップ時に発行された鍵" /></div>
        <button class="btn btn-primary" id="wiz-connect" type="button">接続して開始</button>
        <button class="btn" id="wiz-demo" type="button">デモ／テストデータで試す（本番シート非接続）</button>
      </div>
    </div>
  `;
  document.getElementById('wiz-connect')?.addEventListener('click', () => {
    const u = document.getElementById('wiz-url').value.trim();
    const t = document.getElementById('wiz-token').value.trim();
    if (!u || !t) { toast('URLとトークンを入力してください'); return; }
    saveConnectionConfig({ apiUrl: u, token: t });
    location.reload();
  });
  document.getElementById('wiz-demo')?.addEventListener('click', () => {
    location.href = `${location.pathname}?mode=mock`;
  });
}

function renderApp() {
  const titles = { home: 'ホーム', projects: 'プロジェクト', history: '活動履歴', achievements: '実績図鑑' };
  document.getElementById('page-title').textContent = titles[store.route] || 'ホーム';
  document.querySelectorAll('[data-route]').forEach((b) => b.classList.toggle('active', b.dataset.route === store.route));

  const unread = store.hasUnreadUnlocks();
  document.getElementById('ach-dot-side')?.classList.toggle('hidden', !unread);
  document.getElementById('ach-dot-mobile')?.classList.toggle('hidden', !unread);

  const container = document.getElementById('view-container');
  if (store.route === 'home') renderHomeView(container, store, ctx);
  else if (store.route === 'projects') renderProjectsView(container, store, ctx);
  else if (store.route === 'history') renderHistoryView(container, store, ctx);
  else if (store.route === 'achievements') renderAchievementsView(container, store, ctx);

  renderMiniTimer(document.getElementById('mini-timer'), store, {
    onOpenStart: () => ctx.openStartModal(),
    onPause: (s) => ctx.pauseSession(s),
    onResume: (s) => ctx.resumeSession(s),
    onOpenStop: (s) => ctx.openStopModal(s)
  });

  if (timerTickId) clearInterval(timerTickId);
  const active = store.getActiveSession();
  if (active && active.state === 'running') {
    timerTickId = setInterval(() => {
      const clock = document.getElementById('mt-clock');
      if (clock) {
        clock.textContent = formatDuration(computeElapsedSeconds(active, store.getSessionIntervals(active.session_id)));
      }
    }, 1000);
  }
}

store.subscribe(renderApp);

// Wire navigation & global controls
document.querySelectorAll('[data-route]').forEach((b) => {
  b.addEventListener('click', () => store.setRoute(b.dataset.route));
});
const cycleTheme = () => {
  const cur = localStorage.getItem(THEME_KEY) || 'system';
  const next = cur === 'system' ? 'dark' : cur === 'dark' ? 'light' : 'system';
  applyTheme(next);
  toast(`テーマ: ${next === 'system' ? 'OS連動' : next === 'dark' ? 'ダーク' : 'ライト'}`);
};
document.getElementById('btn-theme')?.addEventListener('click', cycleTheme);
document.getElementById('btn-theme-side')?.addEventListener('click', cycleTheme);
document.getElementById('btn-settings')?.addEventListener('click', () => openSettingsModal(store, api, ctx));
document.getElementById('btn-settings-side')?.addEventListener('click', () => openSettingsModal(store, api, ctx));
document.getElementById('btn-refresh')?.addEventListener('click', () => ctx.refresh());
document.getElementById('sync-badge')?.addEventListener('click', () => ctx.replayOfflineQueue());
window.addEventListener('online', () => { if (api.getQueue().length > 0) ctx.replayOfflineQueue(); });

if ('serviceWorker' in navigator && !useMock && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// Boot
updateSyncBadge();
if (useMock) {
  document.getElementById('mode-pill').classList.remove('hidden');
  document.getElementById('env-badge').textContent = 'デモ/テスト';
  ctx.refresh();
} else if (api.isConfigured()) {
  document.getElementById('env-badge').textContent = '接続済み';
  ctx.refresh();
} else {
  renderSetupWizard();
}
