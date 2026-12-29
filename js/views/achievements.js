/**
 * 実績図鑑画面（解除済み/未解除/訂正後未達/データ待ち/暫定・累積実数の独立表示・健康日別内訳モーダル）
 */
import { formatHoursJa, formatSleepMinutes, addDaysYmd } from '../domain.js';
import { escHtml } from '../timer.js';

let filterTab = 'all'; // 'all' | 'health' | category_id

export function renderAchievementsView(container, store, ctx) {
  const data = store.data;
  if (!data) return;

  const cats = data.categories || [];
  const rules = (data.achievements || []).filter((r) => r.active !== false && String(r.active).toLowerCase() !== 'false');
  const unlocks = data.achievement_unlocks || [];
  const progressList = data.achievement_progress || [];

  const filtered = rules.filter((r) => {
    if (filterTab === 'all') return true;
    if (filterTab === 'health') return r.source === 'health';
    if (filterTab === 'activity') return r.source === 'activity';
    return r.scope_type === 'category' && r.scope_id === filterTab;
  });

  const activeUnlockedCount = unlocks.filter((u) => u.status === 'active').length;

  function fmtMetricVal(rule, val) {
    if (rule.metric === 'active_seconds') return formatHoursJa(val);
    if (rule.metric === 'active_days') return `${val}日`;
    if (rule.metric === 'completed_projects') return `${val}件`;
    if (rule.metric === 'steps') return `${Math.round(Number(val)).toLocaleString()} 歩`;
    if (rule.metric === 'calories_kcal') return `${Math.round(Number(val)).toLocaleString()} kcal`;
    if (rule.metric === 'sleep_minutes') return `${val}日`;
    return String(val);
  }

  function statusBadge(st, unlock) {
    if (unlock && unlock.status === 'revoked_after_edit') return `<span class="pill pill-danger">訂正後未達</span>`;
    if (st === 'unlocked') return `<span class="pill pill-ok">解除済み</span>`;
    if (st === 'provisional') return `<span class="pill pill-accent">暫定達成</span>`;
    if (st === 'waiting_for_data') return `<span class="pill pill-warn">データ待ち</span>`;
    if (st === 'needs_review') return `<span class="pill pill-danger">要確認（保留）</span>`;
    return `<span class="pill">未解除</span>`;
  }

  const cards = filtered.map((rule) => {
    const progs = progressList.filter((p) => p.achievement_id === rule.achievement_id);
    // 最新の期間プログレスを表示
    const p = progs[progs.length - 1] || { current: 0, threshold: Number(rule.threshold || 1), status: 'locked', period_key: 'ALL', unlock: null };
    const th = Number(rule.threshold || 1);
    const cur = Number(p.current || 0);
    const provAdd = Number(p.provisional_add || 0);
    const pct = Math.min(100, Math.round((cur / Math.max(1, th)) * 100));
    const rem = Math.max(0, th - cur);
    const unlock = p.unlock || unlocks.find((u) => u.achievement_id === rule.achievement_id && u.period_key === p.period_key);
    const isHealth = rule.source === 'health';

    return `
      <div class="card" ${isHealth ? `data-drill-ach="${escHtml(rule.achievement_id)}" data-drill-pk="${escHtml(p.period_key)}" style="cursor:pointer;"` : ''}>
        <div class="row-between" style="margin-bottom:6px;">
          <div class="bold" style="font-size:13px;">${escHtml(rule.name)}</div>
          ${statusBadge(p.status, unlock)}
        </div>
        <div class="gauge">
          <div class="gauge-head">
            <span class="num bold">${fmtMetricVal(rule, cur)} / ${fmtMetricVal(rule, th)}</span>
            <span class="xs muted num">${rem > 0 ? `あと ${fmtMetricVal(rule, rem)}` : '目標到達'}</span>
          </div>
          <div class="gauge-track">
            <div class="gauge-fill ${isHealth ? 'health' : (p.status === 'unlocked' ? 'mastery' : '')}" style="width:${pct}%;"></div>
          </div>
        </div>
        <div class="row-between xs muted" style="margin-top:8px;">
          <span>${unlock?.achieved_on ? `達成日: ${escHtml(unlock.achieved_on)}` : (provAdd > 0 ? `当日暫定 +${fmtMetricVal(rule, provAdd)}` : `期間: ${escHtml(p.period_key)}`)}</span>
          <div class="row" style="gap:4px;">
            ${isHealth ? `<span class="pill">日別内訳</span>` : ''}
            <button class="btn btn-xs" data-edit-ach="${escHtml(rule.achievement_id)}" type="button">条件</button>
          </div>
        </div>
      </div>
    `;
  }).join('') || `<div class="card muted small">該当する実績がありません。</div>`;

  const chips = [
    `<button class="chip ${filterTab === 'all' ? 'active' : ''}" data-af="all" type="button">すべて</button>`,
    `<button class="chip ${filterTab === 'activity' ? 'active' : ''}" data-af="activity" type="button">活動・連続記録</button>`,
    `<button class="chip ${filterTab === 'health' ? 'active' : ''}" data-af="health" type="button">健康</button>`,
    ...cats.map((c) => `<button class="chip ${filterTab === c.category_id ? 'active' : ''}" data-af="${escHtml(c.category_id)}" type="button">${escHtml(c.name)}</button>`)
  ].join('');

  container.innerHTML = `
    <div class="row-between">
      <div class="chips">${chips}</div>
      <div class="row">
        <span class="pill pill-ok num">解除済み ${activeUnlockedCount}件</span>
        <button class="btn btn-sm btn-primary" id="btn-new-ach" type="button">＋ 実績追加</button>
      </div>
    </div>
    <div class="xs muted">※ バッジ獲得後も累積実数は上限なく伸び続けます。健康バッジをタップすると日別内訳を確認できます。</div>
    <div class="grid-2 mobile-1">${cards}</div>
  `;

  container.querySelectorAll('[data-af]').forEach((b) => {
    b.addEventListener('click', () => { filterTab = b.dataset.af; renderAchievementsView(container, store, ctx); });
  });
  container.querySelector('#btn-new-ach')?.addEventListener('click', () => ctx.openAchievementModal(null));
  container.querySelectorAll('[data-edit-ach]').forEach((b) => {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const rule = rules.find((r) => r.achievement_id === b.dataset.editAch);
      if (rule) ctx.openAchievementModal(rule);
    });
  });
  container.querySelectorAll('[data-drill-ach]').forEach((card) => {
    card.addEventListener('click', () => {
      const rule = rules.find((r) => r.achievement_id === card.dataset.drillAch);
      if (!rule) return;
      openHealthDrilldown(rule, card.dataset.drillPk, data, ctx);
    });
  });
}

function openHealthDrilldown(rule, periodKey, data, ctx) {
  const startDate = data.meta?.health_tracking_start_date || '2026-12-30';
  const rows = (data.health_daily || []).filter((r) => r.metric === rule.metric);
  const byDate = new Map(rows.map((r) => [r.local_date, r]));
  const target = Number(rule.daily_target || 0);

  let html = '';
  if (rule.period === 'week' && periodKey !== 'ALL') {
    const dayLabels = ['月', '火', '水', '木', '金', '土', '日'];
    const cells = [];
    for (let i = 0; i < 7; i++) {
      const d = addDaysYmd(periodKey, i);
      const r = byDate.get(d);
      const isBefore = d < startDate;
      const isProv = d >= data.today_ymd;
      let cls = 'miss';
      let txt = '未記録';
      let sub = isBefore ? '開始前' : (isProv ? '暫定' : '未記録');
      if (r?.quality === 'needs_review') { cls = 'review'; txt = '要確認'; sub = '保留'; }
      else if (r?.quality === 'valid') {
        const v = Number(r.value);
        txt = rule.metric === 'sleep_minutes' ? formatSleepMinutes(v) : `${Math.round(v).toLocaleString()}`;
        const met = target > 0 ? v >= target : v > 0;
        cls = isProv ? 'prov' : (met ? 'met' : '');
        sub = isBefore ? '開始前' : (isProv ? '暫定' : (met ? '達成' : '未達'));
      }
      cells.push(`
        <div class="day-cell ${cls}">
          <div class="muted">${dayLabels[i]} ${d.slice(5)}</div>
          <div class="bold num" style="margin:4px 0;">${escHtml(txt)}</div>
          <div class="xs">${escHtml(sub)}</div>
        </div>
      `);
    }
    html = `
      <div class="row-between"><h3 class="card-title">${escHtml(rule.name)}（${escHtml(periodKey)} 週）</h3><button class="btn btn-xs" id="m-close" type="button">閉じる</button></div>
      <div class="xs muted">日別目標: ${rule.metric === 'sleep_minutes' ? formatSleepMinutes(target) : target} ／ 判定基準: 前日までの確定値</div>
      <div class="day-strip">${cells.join('')}</div>
    `;
  } else {
    const list = rows.filter((r) => r.local_date >= startDate).sort((a, b) => b.local_date.localeCompare(a.local_date)).slice(0, 31);
    const fmt = (v) => rule.metric === 'steps' ? `${Math.round(v).toLocaleString()} 歩` : rule.metric === 'calories_kcal' ? `${Math.round(v).toLocaleString()} kcal` : formatSleepMinutes(v);
    html = `
      <div class="row-between"><h3 class="card-title">${escHtml(rule.name)} — 日別内訳</h3><button class="btn btn-xs" id="m-close" type="button">閉じる</button></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>記録日</th><th class="right">値</th><th>状態</th></tr></thead>
          <tbody>
            ${list.map((r) => `<tr><td class="num">${escHtml(r.local_date)}</td><td class="right num">${r.quality === 'valid' ? fmt(Number(r.value)) : '-'}</td><td>${r.quality === 'needs_review' ? '要確認' : r.quality === 'missing' ? '未記録' : r.local_date >= data.today_ymd ? '暫定' : '確定'}</td></tr>`).join('') || `<tr><td colspan="3" class="muted">対象データなし</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  }
  ctx.openModal(html, true);
  document.getElementById('m-close')?.addEventListener('click', ctx.closeModal);
}
