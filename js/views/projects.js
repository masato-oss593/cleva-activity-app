/**
 * プロジェクト画面（カテゴリ別選択・重み付き進捗・残成果量・タスク編集・学業習熟度管理）
 */
import { computeProjectProgress, computeProjectMastery } from '../domain.js';
import { escHtml } from '../timer.js';

let filterCatId = '';

export function renderProjectsView(container, store, ctx) {
  const data = store.data;
  if (!data) return;
  const cats = (data.categories || []).filter((c) => c.active !== false && String(c.active).toLowerCase() !== 'false');
  const catMap = store.getCategoryMap();
  const projects = (data.projects || []).filter((p) => !filterCatId || p.category_id === filterCatId);
  const selected = projects.find((p) => p.project_id === ctx.selectedProjectId) || projects[0] || null;
  if (selected) ctx.selectedProjectId = selected.project_id;

  const catChips = `<button class="chip ${!filterCatId ? 'active' : ''}" data-cat="" type="button">すべて</button>` +
    cats.map((c) => `<button class="chip ${filterCatId === c.category_id ? 'active' : ''}" data-cat="${escHtml(c.category_id)}" type="button"><span class="cat-dot" style="background:${escHtml(c.color)};"></span> ${escHtml(c.name)}</button>`).join('');

  const listHtml = projects.map((p) => {
    const cat = catMap.get(p.category_id);
    const prog = computeProjectProgress(p, data.tasks, data.outcomes);
    const isSel = selected && selected.project_id === p.project_id;
    return `
      <button class="list-item" data-sel-proj="${escHtml(p.project_id)}" type="button" style="width:100%;text-align:left;cursor:pointer;${isSel ? 'border-color:var(--accent);background:var(--accent-soft);' : ''}">
        <div class="grow">
          <div class="row" style="gap:6px;">
            <span class="cat-dot" style="background:${escHtml(cat?.color || '#64748b')};"></span>
            <span class="bold">${escHtml(p.name)}</span>
          </div>
          <div class="xs muted">${escHtml(cat?.name || '')} ・ ${escHtml(p.status || '進行中')}</div>
        </div>
        <span class="bold num">${escHtml(prog.label)}</span>
      </button>
    `;
  }).join('') || `<div class="muted small">プロジェクトがありません。</div>`;

  let detailHtml = `<div class="card muted small">左のリストからプロジェクトを選択してください。</div>`;
  if (selected) {
    const cat = catMap.get(selected.category_id);
    const isStudy = cat && cat.name === '学業';
    const prog = computeProjectProgress(selected, data.tasks, data.outcomes);
    const mastery = isStudy ? computeProjectMastery(selected, data.assessments) : null;
    const pTasks = (data.tasks || []).filter((t) => t.project_id === selected.project_id);
    const pAssess = (data.assessments || [])
      .filter((a) => a.project_id === selected.project_id)
      .sort((a, b) => String(b.measured_at).localeCompare(String(a.measured_at)));

    const taskHtml = pTasks.map((t) => {
      const done = String(t.status).trim() === '完了';
      const tq = t.target_quantity !== null && t.target_quantity !== '' ? Number(t.target_quantity) : NaN;
      let pctText = '';
      let pctVal = 0;
      if (done) {
        pctVal = 100; pctText = '100%（完了）';
      } else if (Number.isFinite(tq) && tq > 0 && t.target_metric && t.target_unit) {
        const dQty = (data.outcomes || [])
          .filter((o) => o.task_id === t.task_id && o.metric === t.target_metric && o.unit === t.target_unit)
          .reduce((a, b) => a + (Number(b.quantity) || 0), 0);
        pctVal = Math.min(100, (dQty / tq) * 100);
        pctText = `${dQty} / ${tq} ${t.target_unit}（${Math.round(pctVal)}%）`;
      } else {
        pctVal = Math.max(0, Math.min(95, Number(t.manual_progress) || 0));
        pctText = `${pctVal}%`;
      }

      const dueDisp = t.due_date ? t.due_date : (t.due_date_raw || '未設定');
      return `
        <div class="card" style="padding:10px 12px;${done ? 'opacity:0.7;' : ''}">
          <div class="row-between">
            <div class="row grow" style="gap:8px;">
              <button class="check-btn ${done ? 'checked' : ''}" data-t-complete="${escHtml(t.task_id)}" data-next="${done ? '0' : '1'}" type="button">${done ? '✓' : ''}</button>
              <div class="grow">
                <div class="bold" style="font-size:13px;${done ? 'text-decoration:line-through;' : ''}">${escHtml(t.title)}</div>
                <div class="xs muted num">重み: ${escHtml(t.weight ?? 1)} ・ 期限: ${escHtml(dueDisp)} ・ 状態: ${escHtml(t.status)}${t.planned_date === data.today_ymd ? ' ・ 今日ピン' : ''}</div>
              </div>
            </div>
            <div class="row" style="gap:4px;">
              ${!done ? `<button class="btn btn-xs btn-primary" data-t-start="${escHtml(t.task_id)}" type="button">開始</button>` : ''}
              <button class="btn btn-xs" data-t-edit="${escHtml(t.task_id)}" type="button">編集</button>
            </div>
          </div>
          <div class="gauge" style="margin-top:8px;">
            <div class="gauge-head">
              <span class="xs muted">${Number.isFinite(tq) && tq > 0 ? escHtml(t.target_metric) : '部分進捗（手動は0〜95%）'}</span>
              <span class="xs bold num">${escHtml(pctText)}</span>
            </div>
            <div class="gauge-track"><div class="gauge-fill" style="width:${pctVal}%;"></div></div>
          </div>
        </div>
      `;
    }).join('') || `<div class="muted small">タスクが登録されていません。</div>`;

    const remQtyHtml = prog.remainingQuantities.length > 0
      ? `<div class="chips" style="margin-top:8px;">${prog.remainingQuantities.map((q) => `<span class="pill num">${escHtml(q.metric)}: 残り ${q.remaining} ${escHtml(q.unit)}（${q.done}/${q.target}）</span>`).join('')}</div>`
      : '';

    const masteryHtml = isStudy ? `
      <div class="card" style="margin-top:12px;">
        <div class="card-header">
          <div>
            <h3 class="card-title">学習の習熟度（作業進捗とは独立管理）</h3>
            <div class="xs muted">現在値: <strong class="num">${escHtml(mastery.label)}</strong>（${escHtml(mastery.basis)}）</div>
          </div>
          <div class="row">
            <select id="mastery-rule-sel" style="width:auto;padding:4px 8px;font-size:12px;">
              <option value="latest" ${selected.mastery_rule === 'latest' ? 'selected' : ''}>直近1回</option>
              <option value="avg_last3" ${selected.mastery_rule === 'avg_last3' ? 'selected' : ''}>直近3回平均</option>
              <option value="avg_all" ${selected.mastery_rule === 'avg_all' ? 'selected' : ''}>全回平均</option>
              <option value="max" ${selected.mastery_rule === 'max' ? 'selected' : ''}>最高点</option>
            </select>
            <button class="btn btn-sm btn-primary" id="btn-add-assessment" type="button">＋ 評価を記録</button>
          </div>
        </div>
        <div class="gauge" style="margin-bottom:10px;">
          <div class="gauge-track"><div class="gauge-fill mastery" style="width:${mastery.percent ?? 0}%;"></div></div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>測定日</th><th>対象</th><th class="right">得点</th><th class="right">正答率</th><th></th></tr></thead>
            <tbody>
              ${pAssess.map((a) => `
                <tr>
                  <td class="num">${escHtml(a.measured_at)}</td>
                  <td>${escHtml(a.scope)}</td>
                  <td class="right num">${a.score} / ${a.max_score}</td>
                  <td class="right num bold">${Math.round((Number(a.score) / Number(a.max_score)) * 100)}%</td>
                  <td class="right"><button class="btn btn-xs" data-del-asm="${escHtml(a.assessment_id)}" type="button">削除</button></td>
                </tr>
              `).join('') || `<tr><td colspan="5" class="muted small">まだ評価が記録されていません（未測定）。</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    ` : '';

    detailHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <div class="row" style="gap:6px;">
              <span class="cat-dot" style="background:${escHtml(cat?.color || '#64748b')};"></span>
              <h2 class="card-title" style="font-size:16px;">${escHtml(selected.name)}</h2>
              <span class="pill">${escHtml(selected.status || '進行中')}</span>
            </div>
            <div class="xs muted" style="margin-top:4px;">${escHtml(selected.goal || '目標未設定')}${selected.due_date ? ` ｜ 期限 ${escHtml(selected.due_date)}` : ''}</div>
          </div>
          <div class="row">
            <button class="btn btn-sm" id="btn-edit-proj" type="button">編集</button>
            <button class="btn btn-sm btn-primary" id="btn-add-task" type="button">＋ タスク追加</button>
          </div>
        </div>
        <div class="gauge">
          <div class="gauge-head">
            <span class="muted">重み付き作業進捗率</span>
            <span class="bold num">${escHtml(prog.label)}（未完了 ${prog.remainingTasks} / 全${prog.totalTasks}件）</span>
          </div>
          <div class="gauge-track"><div class="gauge-fill" style="width:${prog.percent ?? 0}%;background:${escHtml(cat?.color || 'var(--accent)')};"></div></div>
        </div>
        ${remQtyHtml}
        <div class="stack" style="margin-top:12px;">${taskHtml}</div>
      </div>
      ${masteryHtml}
    `;
  }

  container.innerHTML = `
    <div class="row-between">
      <div class="chips">${catChips}</div>
      <button class="btn btn-sm btn-primary" id="btn-new-proj" type="button">＋ 新規プロジェクト</button>
    </div>
    <div class="grid-2 mobile-1" style="grid-template-columns:minmax(220px, 280px) 1fr;">
      <div class="stack">${listHtml}</div>
      <div>${detailHtml}</div>
    </div>
  `;

  container.querySelectorAll('[data-cat]').forEach((b) => {
    b.addEventListener('click', () => { filterCatId = b.dataset.cat; renderProjectsView(container, store, ctx); });
  });
  container.querySelectorAll('[data-sel-proj]').forEach((b) => {
    b.addEventListener('click', () => { ctx.selectedProjectId = b.dataset.selProj; renderProjectsView(container, store, ctx); });
  });
  container.querySelector('#btn-new-proj')?.addEventListener('click', () => ctx.openProjectModal(null));
  container.querySelector('#btn-edit-proj')?.addEventListener('click', () => ctx.openProjectModal(selected));
  container.querySelector('#btn-add-task')?.addEventListener('click', () => ctx.openTaskModal(null, selected));
  container.querySelector('#btn-add-assessment')?.addEventListener('click', () => ctx.openAssessmentModal(selected));

  container.querySelector('#mastery-rule-sel')?.addEventListener('change', (e) => {
    if (!selected) return;
    ctx.upsertProject({ project_id: selected.project_id, name: selected.name, mastery_rule: e.target.value, base_version: selected.version });
  });
  container.querySelectorAll('[data-del-asm]').forEach((b) => {
    b.addEventListener('click', () => ctx.deleteAssessment(b.dataset.delAsm));
  });
  container.querySelectorAll('[data-t-complete]').forEach((b) => {
    b.addEventListener('click', () => {
      const t = (data.tasks || []).find((x) => x.task_id === b.dataset.tComplete);
      ctx.toggleTaskComplete(b.dataset.tComplete, b.dataset.next === '1', t?.version);
    });
  });
  container.querySelectorAll('[data-t-start]').forEach((b) => {
    b.addEventListener('click', () => {
      const t = (data.tasks || []).find((x) => x.task_id === b.dataset.tStart);
      if (!t || !selected) return;
      ctx.startSession({ category_id: selected.category_id, project_id: selected.project_id, task_id: t.task_id, title: t.title, source: 'web' });
    });
  });
  container.querySelectorAll('[data-t-edit]').forEach((b) => {
    b.addEventListener('click', () => {
      const t = (data.tasks || []).find((x) => x.task_id === b.dataset.tEdit);
      ctx.openTaskModal(t, selected);
    });
  });
}
