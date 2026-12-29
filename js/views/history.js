/**
 * 活動履歴画面（期間集計・日跨ぎ按分・事後登録/編集・「健康」フィルター集約）
 */
import {
  computePeriodAggregates, formatHoursJa, formatDuration, formatSleepMinutes,
  toJstYmd, addDaysYmd, dateInPeriod
} from '../domain.js';
import { escHtml } from '../timer.js';

let viewMode = 'activity'; // 'activity' | 'health'
let periodType = 'week';   // 'day' | 'week' | 'month' | 'year' | 'all'
let anchorYmd = '';
let filterCatId = '';
let filterProjId = '';

export function renderHistoryView(container, store, ctx) {
  const data = store.data;
  if (!data) return;
  if (!anchorYmd) anchorYmd = data.today_ymd;

  const cats = data.categories || [];
  const catMap = store.getCategoryMap();
  const projs = data.projects || [];
  const projMap = store.getProjectMap();

  const headerHtml = `
    <div class="row-between">
      <div class="seg">
        <button data-hmode="activity" class="${viewMode === 'activity' ? 'active' : ''}" type="button">活動ログ</button>
        <button data-hmode="health" class="${viewMode === 'health' ? 'active' : ''}" type="button">健康</button>
      </div>
      <div class="seg">
        ${[['day', '日'], ['week', '週'], ['month', '月'], ['year', '年'], ['all', '全期間']].map(([k, l]) =>
          `<button data-period="${k}" class="${periodType === k ? 'active' : ''}" type="button">${l}</button>`
        ).join('')}
      </div>
    </div>
    ${periodType !== 'all' ? `
      <div class="row-between">
        <div class="row">
          <button class="btn btn-xs" id="h-prev" type="button">← 前へ</button>
          <span class="bold num">${escHtml(periodLabel(periodType, anchorYmd))}</span>
          <button class="btn btn-xs" id="h-next" type="button">次へ →</button>
          <button class="btn btn-xs" id="h-today" type="button">今日</button>
        </div>
        ${viewMode === 'activity' ? `<button class="btn btn-sm btn-primary" id="h-add-manual" type="button">＋ 事後登録</button>` : ''}
      </div>
    ` : (viewMode === 'activity' ? `<div class="row-between"><span class="xs muted">※ 2026-12-30〜31 の先行運用分も全期間に含まれ、2027年年間集計とは区別されます。</span><button class="btn btn-sm btn-primary" id="h-add-manual" type="button">＋ 事後登録</button></div>` : '')}
  `;

  let bodyHtml = '';
  if (viewMode === 'activity') {
    const agg = computePeriodAggregates(data, { periodType, anchorYmd, categoryId: filterCatId, projectId: filterProjId });

    const catBars = Object.entries(agg.byCategory).sort((a, b) => b[1] - a[1]).map(([cid, sec]) => {
      const cat = catMap.get(cid);
      const pct = agg.totalSeconds > 0 ? Math.round((sec / agg.totalSeconds) * 100) : 0;
      return `
        <div class="gauge">
          <div class="gauge-head">
            <span class="row" style="gap:6px;"><span class="cat-dot" style="background:${escHtml(cat?.color || '#64748b')};"></span>${escHtml(cat?.name || '未分類')}</span>
            <span class="bold num">${formatHoursJa(sec)} (${pct}%)</span>
          </div>
          <div class="gauge-track"><div class="gauge-fill" style="width:${pct}%;background:${escHtml(cat?.color || '#64748b')};"></div></div>
        </div>
      `;
    }).join('') || `<div class="muted small">この期間の活動記録はありません。</div>`;

    const outcomeChips = agg.outcomes.map((o) =>
      `<span class="pill pill-accent num">${escHtml(o.metric)}: ${o.total} ${escHtml(o.unit)}</span>`
    ).join('') || `<span class="muted small">成果記録なし</span>`;

    const dayEntries = Object.entries(agg.byDay).sort((a, b) => a[0].localeCompare(b[0]));
    const maxSec = Math.max(1, ...dayEntries.map((d) => d[1]));
    const barChart = dayEntries.length > 0 ? `
      <div class="mini-bars">
        ${dayEntries.slice(-14).map(([ymd, sec]) => `
          <div class="mini-bar-col" title="${ymd}: ${formatHoursJa(sec)}">
            <div class="mini-bar" style="height:${Math.max(4, Math.round((sec / maxSec) * 60))}px;"></div>
            <div class="mini-bar-lbl num">${ymd.slice(8)}</div>
          </div>
        `).join('')}
      </div>
    ` : `<div class="muted small">推移データなし</div>`;

    const sessions = (data.sessions || []).filter((s) => {
      if (s.state === 'deleted' || s.state === 'running' || s.state === 'paused') return false;
      if (filterCatId && s.category_id !== filterCatId) return false;
      if (filterProjId && s.project_id !== filterProjId) return false;
      return dateInPeriod(toJstYmd(s.start_at), periodType, anchorYmd);
    }).sort((a, b) => String(b.start_at).localeCompare(String(a.start_at)));

    const logRows = sessions.map((s) => {
      const cat = catMap.get(s.category_id);
      const proj = projMap.get(s.project_id);
      const outs = (data.outcomes || []).filter((o) => o.session_id === s.session_id);
      const outTxt = outs.map((o) => `${o.metric} ${o.quantity}${o.unit}`).join(' / ');
      return `
        <tr>
          <td class="num xs">${escHtml(toJstYmd(s.start_at))}<br><span class="muted">${escHtml((s.start_at || '').slice(11, 16))}〜${escHtml((s.end_at || '').slice(11, 16))}</span></td>
          <td>
            <div class="bold">${escHtml(s.title)}</div>
            <div class="xs muted"><span class="cat-dot" style="background:${escHtml(cat?.color || '#64748b')};"></span> ${escHtml(cat?.name || '未分類')}${proj ? ` / ${escHtml(proj.name)}` : ''}${s.source === 'shortcut' ? ' ・ SC' : s.source === 'manual' ? ' ・ 事後' : ''}</div>
          </td>
          <td class="right num bold">${formatDuration(s.active_seconds)}</td>
          <td class="xs">${escHtml(outTxt || '-')}</td>
          <td class="right"><button class="btn btn-xs" data-edit-ses="${escHtml(s.session_id)}" type="button">編集</button></td>
        </tr>
      `;
    }).join('') || `<tr><td colspan="5" class="muted small">該当する活動ログはありません。</td></tr>`;

    bodyHtml = `
      <div class="row">
        <select id="h-cat-filter" style="width:auto;">
          <option value="">全カテゴリ</option>
          ${cats.map((c) => `<option value="${escHtml(c.category_id)}" ${filterCatId === c.category_id ? 'selected' : ''}>${escHtml(c.name)}</option>`).join('')}
        </select>
        <select id="h-proj-filter" style="width:auto;">
          <option value="">全プロジェクト</option>
          ${projs.map((p) => `<option value="${escHtml(p.project_id)}" ${filterProjId === p.project_id ? 'selected' : ''}>${escHtml(p.name)}</option>`).join('')}
        </select>
      </div>
      <div class="grid-3">
        <div class="kpi"><div class="kpi-label">実作業時間合計</div><div class="kpi-val num">${formatHoursJa(agg.totalSeconds)}</div><div class="kpi-sub num">${agg.sessionCount} セッション</div></div>
        <div class="kpi"><div class="kpi-label">完了タスク数</div><div class="kpi-val num">${agg.completedTasks} 件</div><div class="kpi-sub">明示完了のみ集計</div></div>
        <div class="kpi"><div class="kpi-label">成果記録数</div><div class="kpi-val num">${agg.outcomes.reduce((a, b) => a + b.count, 0)} 件</div><div class="kpi-sub">${agg.outcomes.length} 指標</div></div>
      </div>
      <div class="grid-2 mobile-1">
        <div class="card"><div class="card-header"><h3 class="card-title">カテゴリ別内訳</h3></div><div class="stack">${catBars}</div></div>
        <div class="card"><div class="card-header"><h3 class="card-title">日別推移（JST按分）</h3></div>${barChart}</div>
      </div>
      <div class="card"><div class="card-header"><h3 class="card-title">成果累計（指標 × 単位 別）</h3></div><div class="chips">${outcomeChips}</div></div>
      <div class="card">
        <div class="card-header"><h3 class="card-title">活動ログ一覧</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>日時</th><th>活動</th><th class="right">実作業</th><th>成果</th><th></th></tr></thead>
            <tbody>${logRows}</tbody>
          </table>
        </div>
      </div>
    `;
  } else {
    // 健康タブ（6カテゴリと独立・同期ステータス・手動更新を集約）
    const startDate = data.meta?.health_tracking_start_date || '2026-12-30';
    const syncStates = data.health_sync_state || [];
    const anyErr = syncStates.some((s) => s.sync_status === 'error');
    const lastOk = syncStates.map((s) => s.last_success_at).filter(Boolean).sort().pop() || '未同期';
    const hrAll = data.health_daily || [];

    const metricCards = [
      { key: 'steps', label: '歩数', unit: '歩', target: null, fmt: (v) => `${Math.round(v).toLocaleString()} 歩` },
      { key: 'sleep_minutes', label: '睡眠時間', unit: '分', target: 480, fmt: (v) => formatSleepMinutes(v) },
      { key: 'calories_kcal', label: '消費カロリー', unit: 'kcal', target: null, fmt: (v) => `${Math.round(v).toLocaleString()} kcal` }
    ].map((m) => {
      const st = syncStates.find((s) => s.metric === m.key);
      const rows = hrAll.filter((r) => r.metric === m.key && r.local_date >= startDate && dateInPeriod(r.local_date, periodType, anchorYmd));
      const confirmedValid = rows.filter((r) => r.quality === 'valid' && r.local_date < data.today_ymd);
      const provRow = rows.find((r) => r.local_date === data.today_ymd && r.quality === 'valid');
      const reviewCount = rows.filter((r) => r.quality === 'needs_review').length;
      const sum = confirmedValid.reduce((a, b) => a + Number(b.value), 0);
      const avg = confirmedValid.length > 0 ? sum / confirmedValid.length : null;
      const metDays = m.target ? confirmedValid.filter((r) => Number(r.value) >= m.target).length : null;
      const totalDaysInRange = Math.max(confirmedValid.length, rows.filter((r) => r.local_date < data.today_ymd).length);

      const barRows = rows.slice().sort((a, b) => a.local_date.localeCompare(b.local_date)).slice(-14);
      const maxVal = Math.max(1, ...barRows.filter((r) => r.quality === 'valid').map((r) => Number(r.value)));

      return `
        <div class="card">
          <div class="row-between">
            <h3 class="card-title">${escHtml(m.label)}</h3>
            <span class="pill ${st?.sync_status === 'error' ? 'pill-danger' : 'pill-ok'}">${st?.sync_status === 'error' ? escHtml(st.error_code || 'エラー') : '正常'}</span>
          </div>
          <div class="kpi-val num" style="margin-top:6px;">${avg !== null ? m.fmt(avg) : '未記録'} <span class="xs muted">日平均</span></div>
          <div class="xs muted num" style="margin-top:2px;">
            記録あり ${confirmedValid.length} / ${totalDaysInRange}日 ・ 累積 ${m.fmt(sum)}
            ${metDays !== null ? ` ・ 8h以上 ${metDays}日` : ''}
          </div>
          ${provRow ? `<div class="xs" style="margin-top:4px;"><span class="pill pill-accent">当日暫定: ${m.fmt(Number(provRow.value))}</span></div>` : ''}
          ${reviewCount > 0 ? `<div class="xs" style="margin-top:4px;"><span class="pill pill-danger">要確認 ${reviewCount}件（解除保留）</span></div>` : ''}
          <div class="xs muted" style="margin-top:4px;">最新記録日: ${escHtml(st?.latest_data_date || 'なし')}</div>
          <div class="mini-bars">
            ${barRows.map((r) => {
              const cls = r.quality !== 'valid' ? 'missing' : (r.local_date === data.today_ymd ? 'health provisional' : 'health');
              const h = r.quality === 'valid' ? Math.max(4, Math.round((Number(r.value) / maxVal) * 58)) : 2;
              return `<div class="mini-bar-col" title="${r.local_date}（記録日）: ${r.quality === 'valid' ? m.fmt(r.value) : r.quality}"><div class="mini-bar ${cls}" style="height:${h}px;"></div><div class="mini-bar-lbl num">${r.local_date.slice(8)}</div></div>`;
            }).join('') || `<span class="muted xs">開始日(${escHtml(startDate)})以降のデータなし</span>`}
          </div>
        </div>
      `;
    }).join('');

    const recentDates = Array.from(new Set(hrAll.filter((r) => dateInPeriod(r.local_date, periodType, anchorYmd)).map((r) => r.local_date))).sort().reverse().slice(0, 31);
    const tblRows = recentDates.map((d) => {
      const getR = (m) => hrAll.find((r) => r.local_date === d && r.metric === m);
      const cell = (r, fmt) => {
        if (!r || r.quality === 'missing') return `<span class="muted">未記録</span>`;
        if (r.quality === 'needs_review') return `<span class="pill pill-danger">要確認</span>`;
        const prov = r.local_date >= data.today_ymd ? ` <span class="pill">暫定</span>` : '';
        return `${fmt(Number(r.value))}${prov}`;
      };
      const beforeStart = d < startDate ? ` <span class="pill">開始前</span>` : '';
      return `
        <tr>
          <td class="num">${escHtml(d)}${beforeStart}</td>
          <td class="right num">${cell(getR('steps'), (v) => `${Math.round(v).toLocaleString()} 歩`)}</td>
          <td class="right num">${cell(getR('sleep_minutes'), (v) => formatSleepMinutes(v))}</td>
          <td class="right num">${cell(getR('calories_kcal'), (v) => `${Math.round(v).toLocaleString()} kcal`)}</td>
        </tr>
      `;
    }).join('') || `<tr><td colspan="4" class="muted small">該当期間の健康データがありません。</td></tr>`;

    bodyHtml = `
      <div class="card">
        <div class="row-between">
          <div>
            <div class="bold">健康データ同期ステータス（from GHP 読取専用）</div>
            <div class="xs muted num">最終同期成功: ${escHtml(lastOk)} ｜ 集計開始日: ${escHtml(startDate)}（以前の記録は履歴保持・実績非算入）</div>
            ${anyErr ? `<div class="xs" style="color:var(--danger);margin-top:4px;">一部の指標で同期エラーが発生しています。前回値を保持中です。活動記録は通常通り継続できます。</div>` : ''}
          </div>
          <button class="btn btn-sm btn-primary" id="btn-health-sync" type="button">↻ 今すぐ同期</button>
        </div>
      </div>
      <div class="grid-3">${metricCards}</div>
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">日別記録（記録日ベース）</h3>
          <span class="xs muted">消費カロリー単位: kcal</span>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>記録日</th><th class="right">歩数</th><th class="right">睡眠時間</th><th class="right">消費カロリー</th></tr></thead>
            <tbody>${tblRows}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  container.innerHTML = headerHtml + bodyHtml;

  container.querySelectorAll('[data-hmode]').forEach((b) => b.addEventListener('click', () => { viewMode = b.dataset.hmode; renderHistoryView(container, store, ctx); }));
  container.querySelectorAll('[data-period]').forEach((b) => b.addEventListener('click', () => { periodType = b.dataset.period; renderHistoryView(container, store, ctx); }));
  container.querySelector('#h-prev')?.addEventListener('click', () => { anchorYmd = shiftAnchor(periodType, anchorYmd, -1); renderHistoryView(container, store, ctx); });
  container.querySelector('#h-next')?.addEventListener('click', () => { anchorYmd = shiftAnchor(periodType, anchorYmd, 1); renderHistoryView(container, store, ctx); });
  container.querySelector('#h-today')?.addEventListener('click', () => { anchorYmd = data.today_ymd; renderHistoryView(container, store, ctx); });
  container.querySelector('#h-cat-filter')?.addEventListener('change', (e) => { filterCatId = e.target.value; renderHistoryView(container, store, ctx); });
  container.querySelector('#h-proj-filter')?.addEventListener('change', (e) => { filterProjId = e.target.value; renderHistoryView(container, store, ctx); });
  container.querySelector('#h-add-manual')?.addEventListener('click', () => ctx.openSessionEditModal(null));
  container.querySelector('#btn-health-sync')?.addEventListener('click', () => ctx.syncHealthNow());
  container.querySelectorAll('[data-edit-ses]').forEach((b) => {
    b.addEventListener('click', () => {
      const ses = (data.sessions || []).find((x) => x.session_id === b.dataset.editSes);
      if (ses) ctx.openSessionEditModal(ses);
    });
  });
}

function periodLabel(type, ymd) {
  if (type === 'day') return ymd;
  if (type === 'month') return ymd.slice(0, 7);
  if (type === 'year') return `${ymd.slice(0, 4)}年`;
  if (type === 'week') {
    const d = new Date(`${ymd}T00:00:00Z`);
    const dow = d.getUTCDay();
    const mon = addDaysYmd(ymd, dow === 0 ? -6 : 1 - dow);
    const sun = addDaysYmd(mon, 6);
    return `${mon} 〜 ${sun}`;
  }
  return '全期間';
}

function shiftAnchor(type, ymd, dir) {
  if (type === 'day') return addDaysYmd(ymd, dir);
  if (type === 'week') return addDaysYmd(ymd, dir * 7);
  if (type === 'month') {
    const [y, m] = ymd.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + dir, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`;
  }
  if (type === 'year') {
    const [y] = ymd.split('-').map(Number);
    return `${y + dir}-01-01`;
  }
  return ymd;
}
