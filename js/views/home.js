/**
 * ホーム画面（中核3要素厳守・直近バッジは配置しない）
 * 1. 進行中プロジェクトの進捗率（学業は習熟度も並列表示）
 * 2. 今日のタスク（ピン留め＋期限超過＋今日期限＋進行中）
 * 3. 活動開始（定型活動ワンタップ／自由入力）
 */
import {
  getTodayTasks, computeProjectProgress, computeProjectMastery, formatDuration
} from '../domain.js';
import { escHtml } from '../timer.js';

export function renderHomeView(container, store, ctx) {
  const data = store.data;
  if (!data) {
    container.innerHTML = `<div class="card muted">データを読み込んでいます…</div>`;
    return;
  }
  const today = data.today_ymd;
  const catMap = store.getCategoryMap();
  const inProgressProjects = (data.projects || []).filter((p) => p.active !== false && String(p.status) !== '完了');
  const todayTasks = getTodayTasks(data.tasks || [], today);
  const presets = (data.presets || []).filter((p) => p.active !== false && String(p.active).toLowerCase() !== 'false');

  // 1. 進行中プロジェクト進捗カード
  const projCards = inProgressProjects.map((p) => {
    const cat = catMap.get(p.category_id);
    const prog = computeProjectProgress(p, data.tasks, data.outcomes);
    const isStudy = cat && cat.name === '学業';
    const mastery = isStudy ? computeProjectMastery(p, data.assessments) : null;
    return `
      <div class="card" data-open-proj="${escHtml(p.project_id)}" style="cursor:pointer;">
        <div class="row-between" style="margin-bottom:6px;">
          <div class="row" style="gap:6px;min-width:0;">
            <span class="cat-dot" style="background:${escHtml(cat?.color || '#64748b')};"></span>
            <span class="bold" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(p.name)}</span>
          </div>
          <span class="xs muted">${escHtml(cat?.name || '')}</span>
        </div>
        <div class="gauge">
          <div class="gauge-head">
            <span class="muted">作業進捗</span>
            <span class="bold num">${escHtml(prog.label)} <span class="muted xs">（残${prog.remainingTasks}件）</span></span>
          </div>
          <div class="gauge-track">
            <div class="gauge-fill" style="width:${prog.percent ?? 0}%;background:${escHtml(cat?.color || 'var(--accent)')};"></div>
          </div>
        </div>
        ${isStudy ? `
          <div class="gauge" style="margin-top:8px;">
            <div class="gauge-head">
              <span class="muted">習熟度</span>
              <span class="bold num">${escHtml(mastery.label)} <span class="muted xs">${escHtml(mastery.basis)}</span></span>
            </div>
            <div class="gauge-track">
              <div class="gauge-fill mastery" style="width:${mastery.percent ?? 0}%;"></div>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }).join('') || `<div class="card muted small">進行中のプロジェクトがありません。</div>`;

  // 2. 今日のタスク
  const taskRows = todayTasks.map((t) => {
    const done = String(t.status).trim() === '完了';
    const pinned = t.planned_date === today;
    const overdue = !done && t.due_date && t.due_date < today;
    const dueLabel = t.due_date
      ? (overdue ? `<span class="pill pill-danger num">期限超過 ${escHtml(t.due_date.slice(5))}</span>`
        : t.due_date === today ? `<span class="pill pill-warn num">今日期限</span>`
        : `<span class="xs muted num">期限 ${escHtml(t.due_date.slice(5))}</span>`)
      : (t.due_date_status === 'none' ? `<span class="xs muted">期限なし</span>`
        : t.due_date_status === 'unparsed' ? `<span class="pill pill-warn">${escHtml(t.due_date_raw || '要確認')}</span>` : '');

    return `
      <div class="list-item ${done ? 'completed' : ''}">
        <button class="check-btn ${done ? 'checked' : ''}" data-toggle-task="${escHtml(t.task_id)}" data-next-done="${done ? '0' : '1'}" title="完了切替" type="button">${done ? '✓' : ''}</button>
        <div class="grow">
          <div class="bold" style="font-size:13px;${done ? 'text-decoration:line-through;' : ''}">${escHtml(t.title)}</div>
          <div class="row" style="gap:6px;margin-top:2px;">
            <span class="xs muted">${escHtml(t.project_name || '')}</span>
            ${t.status === '進行中' ? `<span class="pill pill-accent">進行中</span>` : ''}
            ${pinned ? `<span class="pill">今日ピン</span>` : ''}
            ${dueLabel}
          </div>
        </div>
        <div class="row" style="gap:4px;">
          <button class="btn btn-xs" data-pin-task="${escHtml(t.task_id)}" data-pin-val="${pinned ? '' : escHtml(today)}" title="今日にピン留め" type="button">${pinned ? 'ピン解除' : 'ピン'}</button>
          ${!done ? `<button class="btn btn-sm btn-primary" data-start-task="${escHtml(t.task_id)}" type="button">開始</button>` : ''}
        </div>
      </div>
    `;
  }).join('') || `<div class="muted small" style="padding:8px 2px;">今日の対象タスクはありません（プロジェクト画面からピン留め・追加できます）。</div>`;

  // 3. 活動開始（定型活動ワンタップ＋自由入力）
  const presetBtns = presets.map((pr) => {
    const cat = catMap.get(pr.category_id);
    return `
      <button class="preset-btn" data-start-preset="${escHtml(pr.preset_id)}" type="button">
        <div class="row" style="gap:6px;">
          <span class="cat-dot" style="background:${escHtml(cat?.color || '#64748b')};"></span>
          <span class="bold" style="font-size:13px;">${escHtml(pr.title)}</span>
        </div>
        <div class="xs muted">${escHtml(cat?.name || '')}${pr.default_metric ? ` ・ ${escHtml(pr.default_metric)}（${escHtml(pr.default_unit)}）` : ''}</div>
      </button>
    `;
  }).join('');

  container.innerHTML = `
    <section>
      <div class="row-between" style="margin-bottom:8px;">
        <h2 class="section-title" style="margin:0;">進行中プロジェクト</h2>
        <button class="btn btn-xs" id="home-goto-proj" type="button">すべて見る</button>
      </div>
      <div class="grid-2 mobile-1">${projCards}</div>
    </section>

    <section class="card">
      <div class="card-header">
        <h2 class="card-title">今日のタスク <span class="muted xs num">(${todayTasks.filter((t) => t.status !== '完了').length}件未完了)</span></h2>
        <span class="xs muted num">${escHtml(today)}</span>
      </div>
      <div class="stack">${taskRows}</div>
    </section>

    <section class="card">
      <div class="card-header">
        <h2 class="card-title">活動を開始</h2>
        <button class="btn btn-sm" id="home-free-start" type="button">自由入力で開始</button>
      </div>
      <div class="preset-grid">${presetBtns || '<span class="muted small">定型活動は設定から追加できます。</span>'}</div>
    </section>
  `;

  container.querySelector('#home-goto-proj')?.addEventListener('click', () => store.setRoute('projects'));
  container.querySelector('#home-free-start')?.addEventListener('click', () => ctx.openStartModal());

  container.querySelectorAll('[data-open-proj]').forEach((el) => {
    el.addEventListener('click', () => {
      ctx.selectedProjectId = el.dataset.openProj;
      store.setRoute('projects');
    });
  });

  container.querySelectorAll('[data-start-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pr = presets.find((p) => p.preset_id === btn.dataset.startPreset);
      if (pr) ctx.startSession({
        category_id: pr.category_id,
        project_id: pr.project_id,
        task_id: pr.task_id,
        title: pr.title,
        source: 'web'
      });
    });
  });

  container.querySelectorAll('[data-start-task]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = (data.tasks || []).find((x) => x.task_id === btn.dataset.startTask);
      if (!t) return;
      const proj = (data.projects || []).find((p) => p.project_id === t.project_id);
      ctx.startSession({
        category_id: proj ? proj.category_id : '',
        project_id: t.project_id,
        task_id: t.task_id,
        title: t.title,
        source: 'web'
      });
    });
  });

  container.querySelectorAll('[data-toggle-task]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = btn.dataset.toggleTask;
      const nextDone = btn.dataset.nextDone === '1';
      const t = (data.tasks || []).find((x) => x.task_id === tid);
      ctx.toggleTaskComplete(tid, nextDone, t?.version);
    });
  });

  container.querySelectorAll('[data-pin-task]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = btn.dataset.pinTask;
      const t = (data.tasks || []).find((x) => x.task_id === tid);
      ctx.updateTaskMeta({ task_id: tid, planned_date: btn.dataset.pinVal, base_version: t?.version });
    });
  });
}
