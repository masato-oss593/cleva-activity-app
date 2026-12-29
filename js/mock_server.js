/**
 * CLEVA Activity Log - In-Memory Mock API Server (Demo & Automated Tests Only)
 *
 * ?mode=mock 時および tests/test_suite.js から利用する。
 * 実際のスプレッドシートや個人データは一切含まない合成サンプルデータのみで構成。
 */
import {
  toJstYmd, toJstIso, addDaysYmd, evaluateAllAchievements, computeHealthSyncResult
} from './domain.js';

export function createMockServer(opt = {}) {
  const todayYmd = opt.todayYmd || toJstYmd();
  const yesterday = addDaysYmd(todayYmd, -1);
  const twoDaysAgo = addDaysYmd(todayYmd, -2);
  const nowIso = opt.nowIso || toJstIso();

  const requestLog = new Map();
  let seq = 100;
  const nextId = (p) => `${p}-DEMO-${++seq}`;

  const state = opt.initialState || {
    meta: {
      schema_version: '1.2.0',
      timezone: 'Asia/Tokyo',
      health_tracking_start_date: addDaysYmd(todayYmd, -5),
      long_session_warn_minutes: '240'
    },
    categories: [
      { category_id: 'CAT-STUDY', name: '学業', color: '#3b82f6', sort_order: 1, active: true, version: 1 },
      { category_id: 'CAT-RESEARCH', name: '研究', color: '#8b5cf6', sort_order: 2, active: true, version: 1 },
      { category_id: 'CAT-TRAIN', name: 'トレーニング', color: '#10b981', sort_order: 3, active: true, version: 1 },
      { category_id: 'CAT-CREATE', name: '創作', color: '#f59e0b', sort_order: 4, active: true, version: 1 },
      { category_id: 'CAT-WORK', name: '仕事', color: '#06b6d4', sort_order: 5, active: true, version: 1 },
      { category_id: 'CAT-LIFE', name: '生活管理', color: '#64748b', sort_order: 6, active: true, version: 1 }
    ],
    projects: [
      { project_id: 'PRJ-EXAM', category_id: 'CAT-STUDY', name: '試験対策サンプル科目', status: '進行中', goal: '過去問を全範囲照合して80%以上', due_date: addDaysYmd(todayYmd, 14), mastery_rule: 'latest', active: true, version: 1 },
      { project_id: 'PRJ-PAPER', category_id: 'CAT-RESEARCH', name: '文献調査プロジェクト', status: '進行中', goal: '関連論文10本を整理', due_date: addDaysYmd(todayYmd, 30), mastery_rule: 'latest', active: true, version: 1 },
      { project_id: 'PRJ-TRACK', category_id: 'CAT-CREATE', name: '楽曲制作サンプル', status: '進行中', goal: 'デモ1曲を完成させる', due_date: '', mastery_rule: 'latest', active: true, version: 1 }
    ],
    tasks: [
      { task_id: 'TSK-0001', project_id: 'PRJ-EXAM', project_name: '試験対策サンプル科目', title: '過去問3年分を講義資料と照合', status: '進行中', priority: '高', due_date: todayYmd, completed_at: '', planned_date: todayYmd, weight: 2, manual_progress: 30, target_metric: '過去問演習', target_quantity: 60, target_unit: 'ページ', version: 1 },
      { task_id: 'TSK-0002', project_id: 'PRJ-EXAM', project_name: '試験対策サンプル科目', title: '弱点ノート作成', status: '未着手', priority: '中', due_date: addDaysYmd(todayYmd, 5), completed_at: '', planned_date: '', weight: 1, manual_progress: 0, target_metric: '', target_quantity: null, target_unit: '', version: 1 },
      { task_id: 'TSK-0003', project_id: 'PRJ-PAPER', project_name: '文献調査プロジェクト', title: '主要レビュー論文を精読', status: '未着手', priority: '中', due_date: addDaysYmd(todayYmd, -1), completed_at: '', planned_date: '', weight: 1, manual_progress: 0, target_metric: '論文精読', target_quantity: 5, target_unit: '本', version: 1 },
      { task_id: 'TSK-0004', project_id: 'PRJ-TRACK', project_name: '楽曲制作サンプル', title: '歌詞仕上げ', status: '進行中', priority: '高', due_date: '', completed_at: '', planned_date: todayYmd, weight: 1, manual_progress: 60, target_metric: '', target_quantity: null, target_unit: '', version: 1 }
    ],
    presets: [
      { preset_id: 'PRE-1', category_id: 'CAT-STUDY', project_id: 'PRJ-EXAM', task_id: 'TSK-0001', title: '過去問演習', default_metric: '過去問演習', default_unit: 'ページ', quick_increments: '1,5,10', sort_order: 1, active: true, version: 1 },
      { preset_id: 'PRE-2', category_id: 'CAT-RESEARCH', project_id: 'PRJ-PAPER', task_id: 'TSK-0003', title: '論文精読', default_metric: '論文精読', default_unit: '本', quick_increments: '1,2,5', sort_order: 2, active: true, version: 1 },
      { preset_id: 'PRE-3', category_id: 'CAT-TRAIN', project_id: '', task_id: '', title: '筋力トレーニング', default_metric: '筋トレ', default_unit: 'セット', quick_increments: '1,3,5', sort_order: 3, active: true, version: 1 },
      { preset_id: 'PRE-4', category_id: 'CAT-CREATE', project_id: 'PRJ-TRACK', task_id: 'TSK-0004', title: '楽曲制作', default_metric: '制作', default_unit: '曲', quick_increments: '1,2,5', sort_order: 4, active: true, version: 1 }
    ],
    sessions: [
      { session_id: 'SES-D1', category_id: 'CAT-STUDY', project_id: 'PRJ-EXAM', task_id: 'TSK-0001', title: '過去問演習', start_at: `${twoDaysAgo}T10:00:00+09:00`, end_at: `${twoDaysAgo}T12:00:00+09:00`, active_seconds: 7200, state: 'completed', memo: '第1回〜第2回', source: 'web', version: 1, created_at: nowIso, updated_at: nowIso },
      { session_id: 'SES-D2', category_id: 'CAT-RESEARCH', project_id: 'PRJ-PAPER', task_id: 'TSK-0003', title: '論文精読', start_at: `${yesterday}T14:00:00+09:00`, end_at: `${yesterday}T15:30:00+09:00`, active_seconds: 5400, state: 'completed', memo: '導入と方法を確認', source: 'web', version: 1, created_at: nowIso, updated_at: nowIso },
      { session_id: 'SES-D3', category_id: 'CAT-TRAIN', project_id: '', task_id: '', title: '筋力トレーニング', start_at: `${yesterday}T20:00:00+09:00`, end_at: `${yesterday}T21:00:00+09:00`, active_seconds: 3600, state: 'completed', memo: '上半身', source: 'web', version: 1, created_at: nowIso, updated_at: nowIso }
    ],
    intervals: [
      { interval_id: 'INT-D1', session_id: 'SES-D1', start_at: `${twoDaysAgo}T10:00:00+09:00`, end_at: `${twoDaysAgo}T12:00:00+09:00` },
      { interval_id: 'INT-D2', session_id: 'SES-D2', start_at: `${yesterday}T14:00:00+09:00`, end_at: `${yesterday}T15:30:00+09:00` },
      { interval_id: 'INT-D3', session_id: 'SES-D3', start_at: `${yesterday}T20:00:00+09:00`, end_at: `${yesterday}T21:00:00+09:00` }
    ],
    outcomes: [
      { outcome_id: 'OUT-D1', session_id: 'SES-D1', task_id: 'TSK-0001', metric: '過去問演習', quantity: 20, unit: 'ページ', note: '', recorded_at: `${twoDaysAgo}T12:00:00+09:00` },
      { outcome_id: 'OUT-D2', session_id: 'SES-D2', task_id: 'TSK-0003', metric: '論文精読', quantity: 2, unit: '本', note: '', recorded_at: `${yesterday}T15:30:00+09:00` }
    ],
    assessments: [
      { assessment_id: 'ASM-D1', project_id: 'PRJ-EXAM', measured_at: twoDaysAgo, scope: '2018年度過去問', score: 68, max_score: 100, note: '', version: 1, created_at: `${twoDaysAgo}T18:00:00+09:00` },
      { assessment_id: 'ASM-D2', project_id: 'PRJ-EXAM', measured_at: yesterday, scope: '2019年度過去問', score: 74, max_score: 100, note: '', version: 1, created_at: `${yesterday}T18:00:00+09:00` }
    ],
    achievements: [
      { achievement_id: 'ACH-TIME-ALL-5H', name: '全体累積時間 5時間', scope_type: 'all', scope_id: '', source: 'activity', metric: 'active_seconds', aggregation: 'sum', daily_target: '', threshold: 18000, tier: '1', period: 'all', active: true, rule_version: 1, version: 1 },
      { achievement_id: 'ACH-TIME-STD-5H', name: '学業累積時間 5時間', scope_type: 'category', scope_id: 'CAT-STUDY', source: 'activity', metric: 'active_seconds', aggregation: 'sum', daily_target: '', threshold: 18000, tier: '1', period: 'all', active: true, rule_version: 1, version: 1 },
      { achievement_id: 'ACH-STREAK-3D', name: '連続活動記録 3日', scope_type: 'all', scope_id: '', source: 'activity', metric: 'active_days', aggregation: 'streak_days', daily_target: '', threshold: 3, tier: '1', period: 'all', active: true, rule_version: 1, version: 1 },
      { achievement_id: 'ACH-PRJ-1', name: 'プロジェクト完了 1件', scope_type: 'all', scope_id: '', source: 'activity', metric: 'completed_projects', aggregation: 'project_complete', daily_target: '', threshold: 1, tier: '1', period: 'all', active: true, rule_version: 1, version: 1 },
      { achievement_id: 'ACH-WK-20H', name: '週間活動目標 20時間', scope_type: 'all', scope_id: '', source: 'activity', metric: 'active_seconds', aggregation: 'sum', daily_target: '', threshold: 72000, tier: '1', period: 'week', active: true, rule_version: 1, version: 1 },
      { achievement_id: 'ACH-HL-STEPS-100000', name: '累積歩数 100,000歩', scope_type: 'health', scope_id: '', source: 'health', metric: 'steps', aggregation: 'sum', daily_target: '', threshold: 100000, tier: '1', period: 'all', active: true, rule_version: 1, version: 1 },
      { achievement_id: 'ACH-HL-SLEEP-WK5', name: '睡眠8時間以上 週5日', scope_type: 'health', scope_id: '', source: 'health', metric: 'sleep_minutes', aggregation: 'count_days_gte', daily_target: 480, threshold: 5, tier: '1', period: 'week', active: true, rule_version: 1, version: 1 },
      { achievement_id: 'ACH-HL-KCAL-100000', name: '消費カロリー累積 100,000kcal', scope_type: 'health', scope_id: '', source: 'health', metric: 'calories_kcal', aggregation: 'sum', daily_target: '', threshold: 100000, tier: '1', period: 'all', active: true, rule_version: 1, version: 1 }
    ],
    achievement_unlocks: [],
    health_daily: [],
    health_sync_state: []
  };

  // Seed mock health data cleanly via computeHealthSyncResult
  const seedHealth = computeHealthSyncResult(
    ['日付', '歩数', '睡眠時間(m)', '消費カロリー(kcal)'],
    [
      [addDaysYmd(todayYmd, -4), 8420, 485, 2710],
      [addDaysYmd(todayYmd, -3), 11200, 460, 2980],
      [addDaysYmd(todayYmd, -2), 7540, 492, 2650],
      [yesterday, 9810, 481, 2890],
      [todayYmd, 4320, '', 1420]
    ],
    { todayYmd, trackingStartDate: state.meta.health_tracking_start_date, nowIso }
  );
  if (state.health_daily.length === 0) {
    state.health_daily = seedHealth.dailyRows;
    state.health_sync_state = seedHealth.syncStates;
  }

  function snapshot() {
    const evalRes = evaluateAllAchievements({
      achievements: state.achievements,
      sessions: state.sessions.filter((s) => s.state !== 'deleted'),
      intervals: state.intervals,
      tasks: state.tasks,
      healthDaily: state.health_daily,
      unlocks: state.achievement_unlocks,
      trackingStartDate: state.meta.health_tracking_start_date
    }, todayYmd, toJstIso());
    state.achievement_unlocks = evalRes.unlocks;
    return JSON.parse(JSON.stringify({
      meta: state.meta,
      today_ymd: todayYmd,
      categories: state.categories,
      projects: state.projects,
      tasks: state.tasks,
      presets: state.presets,
      sessions: state.sessions.filter((s) => s.state !== 'deleted'),
      intervals: state.intervals,
      outcomes: state.outcomes,
      assessments: state.assessments,
      achievements: state.achievements,
      achievement_unlocks: state.achievement_unlocks,
      achievement_progress: evalRes.progressList,
      health_daily: state.health_daily,
      health_sync_state: state.health_sync_state
    }));
  }

  function assertVer(row, baseVersion, type) {
    if (baseVersion === undefined || baseVersion === null || baseVersion === '') return;
    const sv = Number(row.version || 1);
    const cv = Number(baseVersion);
    if (sv !== cv) {
      throw {
        code: 'STALE_VERSION_CONFLICT',
        message: `${type} は別端末で既に更新されています（サーバー版 v${sv} / 送信元基準版 v${cv}）。`,
        entity_type: type,
        server_version: sv,
        client_base_version: cv,
        server_entity: JSON.parse(JSON.stringify(row))
      };
    }
  }

  function closeOpen(sessionId, endIso) {
    for (const iv of state.intervals) {
      if (iv.session_id === sessionId && !iv.end_at) iv.end_at = endIso;
    }
  }
  function calcSec(sessionId) {
    return Math.round(state.intervals
      .filter((iv) => iv.session_id === sessionId && iv.end_at)
      .reduce((acc, iv) => acc + Math.max(0, (new Date(iv.end_at).getTime() - new Date(iv.start_at).getTime()) / 1000), 0));
  }
  function activeSes() {
    return state.sessions.find((s) => s.state === 'running' || s.state === 'paused') || null;
  }

  async function handle(action, payload = {}, requestId = '', scope = 'web') {
    if (action === 'ping') {
      return {
        ok: true,
        server_time: toJstIso(),
        data: {
          auth_ok: true,
          token_scope: scope,
          schema_version: '1.2.0',
          server_timezone: 'Asia/Tokyo',
          demo_mode: true,
          checks: {
            db: { ok: true, tab_count: 15, missing_tabs: [] },
            progress: { ok: true, spreadsheet_timezone: 'Asia/Tokyo', has_task_id_column: true },
            health: { ok: true, read_only: true, missing_headers: [] }
          }
        }
      };
    }
    if (action === 'bootstrap') return { ok: true, server_time: toJstIso(), data: snapshot() };
    if (action === 'export_all') return { ok: true, server_time: toJstIso(), data: { exported_at: toJstIso(), demo_mode: true, tables: snapshot() } };
    if (action === 'shortcut_status') {
      const a = activeSes();
      return { ok: true, server_time: toJstIso(), data: a ? { active: true, state: a.state, session_id: a.session_id, title: a.title, active_seconds: calcSec(a.session_id), version: a.version } : { active: false, state: 'idle', active_seconds: 0 } };
    }

    const shortcutOnly = ['shortcut_start_preset', 'shortcut_pause', 'shortcut_resume', 'shortcut_stop'];
    if (scope === 'shortcut' && !shortcutOnly.includes(action)) {
      return { ok: false, error: { code: 'FORBIDDEN_SCOPE', message: 'ショートカット用トークンでは許可されていない操作です。' } };
    }

    if (requestId && requestLog.has(requestId)) {
      const cached = JSON.parse(requestLog.get(requestId));
      return { ...cached, idempotent_replay: true };
    }

    try {
      const now = toJstIso();
      let resData = {};
      if (action === 'shortcut_start_preset') {
        const p = state.presets.find((x) => x.preset_id === payload.preset_id);
        if (!p) throw { code: 'VALIDATION_ERROR', message: '定型活動が見つかりません。' };
        payload = { category_id: p.category_id, project_id: p.project_id, task_id: p.task_id, title: p.title, source: 'shortcut', conflict_strategy: payload.conflict_strategy || 'ask' };
        action = 'session_start';
      }
      if (action === 'shortcut_pause') {
        const a = activeSes();
        if (!a) throw { code: 'CONFLICT_ACTIVE_SESSION', message: '計測中の活動はありません。' };
        payload = { session_id: a.session_id, base_version: payload.base_version };
        action = 'session_pause';
      }
      if (action === 'shortcut_resume') {
        const a = activeSes();
        if (!a) throw { code: 'CONFLICT_ACTIVE_SESSION', message: '再開できる活動がありません。' };
        payload = { session_id: a.session_id, base_version: payload.base_version };
        action = 'session_resume';
      }
      if (action === 'shortcut_stop') {
        const a = activeSes();
        if (!a) throw { code: 'CONFLICT_ACTIVE_SESSION', message: '終了できる活動がありません。' };
        payload = { session_id: a.session_id, base_version: payload.base_version };
        action = 'session_stop';
      }

      if (action === 'session_start') {
        const act = activeSes();
        if (act) {
          if (payload.conflict_strategy === 'stop_current') {
            assertVer(act, payload.active_base_version, 'session');
            closeOpen(act.session_id, now);
            act.end_at = now; act.active_seconds = calcSec(act.session_id); act.state = 'completed'; act.version += 1;
          } else if (payload.conflict_strategy === 'pause_current') {
            assertVer(act, payload.active_base_version, 'session');
            if (act.state === 'running') {
              closeOpen(act.session_id, now);
              act.active_seconds = calcSec(act.session_id); act.state = 'paused'; act.version += 1;
            }
          } else {
            throw { code: 'CONFLICT_ACTIVE_SESSION', message: '別の活動が計測中です。', active_session: act };
          }
        }
        const sid = payload.session_id || nextId('SES');
        const startAt = payload.start_at || now;
        const ses = {
          session_id: sid, category_id: payload.category_id || '', project_id: payload.project_id || '',
          task_id: payload.task_id || '', title: payload.title || '無題の活動', start_at: startAt, end_at: '',
          active_seconds: 0, state: 'running', memo: payload.memo || '', source: payload.source || 'web',
          client_request_id: requestId, version: 1, created_at: now, updated_at: now
        };
        state.sessions.push(ses);
        state.intervals.push({ interval_id: nextId('INT'), session_id: sid, start_at: startAt, end_at: '' });
        if (ses.task_id) {
          const t = state.tasks.find((x) => x.task_id === ses.task_id);
          if (t && t.status === '未着手') t.status = '進行中';
        }
        resData = { entity_id: sid, session: ses, bootstrap: snapshot() };
      } else if (action === 'session_pause') {
        const s = state.sessions.find((x) => x.session_id === payload.session_id);
        if (!s) throw { code: 'VALIDATION_ERROR', message: 'セッションが見つかりません。' };
        assertVer(s, payload.base_version, 'session');
        closeOpen(s.session_id, payload.paused_at || now);
        s.active_seconds = calcSec(s.session_id); s.state = 'paused'; s.version += 1; s.updated_at = now;
        resData = { entity_id: s.session_id, session: s, bootstrap: snapshot() };
      } else if (action === 'session_resume') {
        const s = state.sessions.find((x) => x.session_id === payload.session_id);
        if (!s) throw { code: 'VALIDATION_ERROR', message: 'セッションが見つかりません。' };
        assertVer(s, payload.base_version, 'session');
        state.intervals.push({ interval_id: nextId('INT'), session_id: s.session_id, start_at: payload.resumed_at || now, end_at: '' });
        s.state = 'running'; s.version += 1; s.updated_at = now;
        resData = { entity_id: s.session_id, session: s, bootstrap: snapshot() };
      } else if (action === 'session_stop') {
        const s = state.sessions.find((x) => x.session_id === payload.session_id);
        if (!s) throw { code: 'VALIDATION_ERROR', message: 'セッションが見つかりません。' };
        assertVer(s, payload.base_version, 'session');
        const endIso = payload.end_at || now;
        closeOpen(s.session_id, endIso);
        s.end_at = endIso; s.active_seconds = calcSec(s.session_id); s.state = 'completed';
        if (payload.memo !== undefined) s.memo = payload.memo;
        s.version += 1; s.updated_at = now;
        for (const o of payload.outcomes || []) {
          if (Number(o.quantity) > 0 && o.metric && o.unit) {
            state.outcomes.push({ outcome_id: nextId('OUT'), session_id: s.session_id, task_id: o.task_id || s.task_id || '', metric: o.metric, quantity: Number(o.quantity), unit: o.unit, note: o.note || '', recorded_at: now });
          }
        }
        if (s.task_id && payload.task_manual_progress !== undefined && payload.task_manual_progress !== '') {
          const t = state.tasks.find((x) => x.task_id === s.task_id);
          if (t) { t.manual_progress = Math.max(0, Math.min(95, Number(payload.task_manual_progress))); t.version = (t.version || 1) + 1; }
        }
        if (s.task_id && payload.mark_task_complete === true) {
          const t = state.tasks.find((x) => x.task_id === s.task_id);
          if (t) { t.status = '完了'; t.completed_at = todayYmd; t.version = (t.version || 1) + 1; }
        }
        const prevIds = new Set(state.achievement_unlocks.filter((u) => u.status === 'active').map((u) => u.unlock_key));
        const bs = snapshot();
        const newly = bs.achievement_unlocks.filter((u) => u.status === 'active' && !prevIds.has(u.unlock_key));
        resData = { entity_id: s.session_id, session: s, newlyUnlocked: newly, bootstrap: bs };
      } else if (action === 'session_save_manual') {
        const sMs = new Date(payload.start_at).getTime();
        const eMs = new Date(payload.end_at).getTime();
        if (!Number.isFinite(sMs) || !Number.isFinite(eMs) || eMs <= sMs) throw { code: 'VALIDATION_ERROR', message: '時刻が不正です。' };
        const brk = Math.max(0, Number(payload.break_seconds || 0));
        const activeSec = Math.max(0, Math.round((eMs - sMs) / 1000) - brk);
        const sid = nextId('SES');
        const ses = { session_id: sid, category_id: payload.category_id || '', project_id: payload.project_id || '', task_id: payload.task_id || '', title: payload.title || '事後記録', start_at: payload.start_at, end_at: payload.end_at, active_seconds: activeSec, state: 'completed', memo: payload.memo || '', source: 'manual', version: 1, created_at: now, updated_at: now };
        state.sessions.push(ses);
        state.intervals.push({ interval_id: nextId('INT'), session_id: sid, start_at: payload.start_at, end_at: brk > 0 ? toJstIso(sMs + Math.max(1000, activeSec * 1000)) : payload.end_at });
        for (const o of payload.outcomes || []) {
          if (Number(o.quantity) > 0 && o.metric && o.unit) state.outcomes.push({ outcome_id: nextId('OUT'), session_id: sid, task_id: ses.task_id, metric: o.metric, quantity: Number(o.quantity), unit: o.unit, note: '', recorded_at: now });
        }
        resData = { entity_id: sid, session: ses, bootstrap: snapshot() };
      } else if (action === 'session_update') {
        const s = state.sessions.find((x) => x.session_id === payload.session_id);
        if (!s) throw { code: 'VALIDATION_ERROR', message: 'セッションが見つかりません。' };
        assertVer(s, payload.base_version, 'session');
        Object.assign(s, {
          category_id: payload.category_id ?? s.category_id,
          project_id: payload.project_id ?? s.project_id,
          task_id: payload.task_id ?? s.task_id,
          title: payload.title ?? s.title,
          start_at: payload.start_at ?? s.start_at,
          end_at: payload.end_at ?? s.end_at,
          memo: payload.memo ?? s.memo,
          version: (s.version || 1) + 1,
          updated_at: now
        });
        if (payload.start_at || payload.end_at || payload.break_seconds !== undefined) {
          const sMs = new Date(s.start_at).getTime(), eMs = new Date(s.end_at).getTime();
          if (Number.isFinite(sMs) && Number.isFinite(eMs) && eMs > sMs) {
            const brk = Math.max(0, Number(payload.break_seconds || 0));
            s.active_seconds = Math.max(0, Math.round((eMs - sMs) / 1000) - brk);
            state.intervals = state.intervals.filter((iv) => iv.session_id !== s.session_id);
            state.intervals.push({ interval_id: nextId('INT'), session_id: s.session_id, start_at: s.start_at, end_at: brk > 0 ? toJstIso(sMs + s.active_seconds * 1000) : s.end_at });
          }
        }
        if (payload.outcomes !== undefined) {
          state.outcomes = state.outcomes.filter((o) => o.session_id !== s.session_id);
          for (const o of payload.outcomes) {
            if (Number(o.quantity) > 0 && o.metric && o.unit) state.outcomes.push({ outcome_id: nextId('OUT'), session_id: s.session_id, task_id: s.task_id, metric: o.metric, quantity: Number(o.quantity), unit: o.unit, note: '', recorded_at: now });
          }
        }
        resData = { entity_id: s.session_id, session: s, bootstrap: snapshot() };
      } else if (action === 'session_delete') {
        const s = state.sessions.find((x) => x.session_id === payload.session_id);
        if (!s) throw { code: 'VALIDATION_ERROR', message: 'セッションが見つかりません。' };
        assertVer(s, payload.base_version, 'session');
        s.state = 'deleted'; s.version += 1; s.updated_at = now;
        resData = { entity_id: s.session_id, bootstrap: snapshot() };
      } else if (action === 'category_upsert') {
        const ex = state.categories.find((c) => c.category_id === payload.category_id);
        if (ex) { assertVer(ex, payload.base_version, 'category'); Object.assign(ex, payload, { version: ex.version + 1 }); }
        else { state.categories.push({ category_id: nextId('CAT'), name: payload.name, color: payload.color || '#64748b', sort_order: state.categories.length + 1, active: true, version: 1 }); }
        resData = { entity_id: payload.category_id || '', bootstrap: snapshot() };
      } else if (action === 'preset_upsert') {
        const ex = state.presets.find((p) => p.preset_id === payload.preset_id);
        if (ex) { assertVer(ex, payload.base_version, 'preset'); Object.assign(ex, payload, { version: ex.version + 1 }); }
        else { state.presets.push({ ...payload, preset_id: nextId('PRE'), active: true, sort_order: state.presets.length + 1, version: 1 }); }
        resData = { entity_id: payload.preset_id || '', bootstrap: snapshot() };
      } else if (action === 'project_upsert') {
        const ex = state.projects.find((p) => p.project_id === payload.project_id);
        if (ex) { assertVer(ex, payload.base_version, 'project'); Object.assign(ex, payload, { version: ex.version + 1 }); }
        else { state.projects.push({ project_id: nextId('PRJ'), category_id: payload.category_id || 'CAT-LIFE', name: payload.name, status: payload.status || '進行中', goal: payload.goal || '', due_date: payload.due_date || '', mastery_rule: payload.mastery_rule || 'latest', active: true, version: 1 }); }
        resData = { entity_id: payload.project_id || '', bootstrap: snapshot() };
      } else if (action === 'task_upsert') {
        const ex = state.tasks.find((t) => t.task_id === payload.task_id);
        if (ex) { assertVer(ex, payload.base_version, 'task'); Object.assign(ex, payload, { version: (ex.version || 1) + 1 }); }
        else {
          const p = state.projects.find((x) => x.project_id === payload.project_id);
          state.tasks.push({ task_id: nextId('TSK'), project_id: payload.project_id || '', project_name: p ? p.name : '', title: payload.title, status: payload.status || '未着手', priority: payload.priority || '中', due_date: payload.due_date || '', completed_at: '', planned_date: payload.planned_date || '', weight: Number(payload.weight) || 1, manual_progress: 0, target_metric: payload.target_metric || '', target_quantity: payload.target_quantity ? Number(payload.target_quantity) : null, target_unit: payload.target_unit || '', version: 1 });
        }
        resData = { entity_id: payload.task_id || '', bootstrap: snapshot() };
      } else if (action === 'task_update_meta') {
        const t = state.tasks.find((x) => x.task_id === payload.task_id);
        if (!t) throw { code: 'VALIDATION_ERROR', message: 'タスクが見つかりません。' };
        assertVer(t, payload.base_version, 'task_meta');
        Object.assign(t, payload, { version: (t.version || 1) + 1 });
        resData = { entity_id: t.task_id, bootstrap: snapshot() };
      } else if (action === 'task_toggle_complete') {
        const t = state.tasks.find((x) => x.task_id === payload.task_id);
        if (!t) throw { code: 'VALIDATION_ERROR', message: 'タスクが見つかりません。' };
        assertVer(t, payload.base_version, 'task_meta');
        t.status = payload.completed ? '完了' : '進行中';
        t.completed_at = payload.completed ? todayYmd : '';
        t.version = (t.version || 1) + 1;
        resData = { entity_id: t.task_id, completed: !!payload.completed, bootstrap: snapshot() };
      } else if (action === 'assessment_create') {
        state.assessments.push({ assessment_id: nextId('ASM'), project_id: payload.project_id, measured_at: payload.measured_at || todayYmd, scope: payload.scope, score: Number(payload.score), max_score: Number(payload.max_score), note: payload.note || '', version: 1, created_at: now });
        resData = { bootstrap: snapshot() };
      } else if (action === 'assessment_delete') {
        state.assessments = state.assessments.filter((a) => a.assessment_id !== payload.assessment_id);
        resData = { bootstrap: snapshot() };
      } else if (action === 'achievement_upsert') {
        const ex = state.achievements.find((a) => a.achievement_id === payload.achievement_id);
        if (ex) { assertVer(ex, payload.base_version, 'achievement'); Object.assign(ex, payload, { rule_version: (ex.rule_version || 1) + 1, version: (ex.version || 1) + 1 }); }
        else { state.achievements.push({ ...payload, achievement_id: nextId('ACH'), active: true, rule_version: 1, version: 1 }); }
        resData = { bootstrap: snapshot() };
      } else if (action === 'settings_update') {
        if (payload.health_tracking_start_date) state.meta.health_tracking_start_date = payload.health_tracking_start_date;
        if (payload.long_session_warn_minutes !== undefined) state.meta.long_session_warn_minutes = String(payload.long_session_warn_minutes);
        resData = { bootstrap: snapshot() };
      } else if (action === 'health_sync_now') {
        const res = computeHealthSyncResult(
          ['日付', '歩数', '睡眠時間(m)', '消費カロリー(kcal)'],
          [
            [addDaysYmd(todayYmd, -4), 8420, 485, 2710],
            [addDaysYmd(todayYmd, -3), 11200, 460, 2980],
            [addDaysYmd(todayYmd, -2), 7540, 492, 2650],
            [yesterday, 9810, 481, 2890],
            [todayYmd, 4680, '', 1540]
          ],
          { todayYmd, trackingStartDate: state.meta.health_tracking_start_date, nowIso: now, previousDaily: state.health_daily }
        );
        state.health_daily = res.dailyRows;
        state.health_sync_state = res.syncStates;
        resData = { sync_result: { ok: true }, bootstrap: snapshot() };
      } else {
        throw { code: 'INVALID_ACTION', message: `未対応の action: ${action}` };
      }

      const out = { ok: true, data: resData, server_time: now };
      if (requestId) requestLog.set(requestId, JSON.stringify(out));
      return out;
    } catch (err) {
      return { ok: false, error: err && err.code ? err : { code: 'INTERNAL_ERROR', message: String(err) }, server_time: toJstIso() };
    }
  }

  return { handle, getInternalState: () => state };
}
