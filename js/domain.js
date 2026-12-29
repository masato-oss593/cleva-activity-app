/**
 * CLEVA Activity Log - Shared Pure Domain Logic (ES Module)
 *
 * GASバックエンド（Config/HealthSync/Achievements）と同一アルゴリズムをブラウザ側で共有。
 * 単体テスト（tests/test_suite.js）およびフロントエンド集計で使用。
 * 非公開IDやトークンは一切含まない。
 */

export const HEALTH_HEADER_MAP = {
  date: '日付',
  steps: '歩数',
  sleep_minutes: '睡眠時間(m)',
  calories_kcal: '消費カロリー(kcal)'
};

export const HEALTH_UNIT_MAP = {
  steps: '歩',
  sleep_minutes: '分',
  calories_kcal: 'kcal'
};

export const HEALTH_METRICS = ['steps', 'sleep_minutes', 'calories_kcal'];

function pad2(n) {
  return (n < 10 ? '0' : '') + String(n);
}

export function isValidYmdParts(y, m, d) {
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d;
}

/** UTC変換で日ズレを起こさない 1899-12-30 起算のシリアル値整数変換 */
export function serialToYmd(serialNum) {
  const days = Math.floor(Number(serialNum));
  if (!Number.isFinite(days) || days < 1 || days > 100000) return null;
  const dt = new Date(Date.UTC(1899, 11, 30) + days * 86400000);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

/** JST 基準 YYYY-MM-DD を Date/ms から取得 */
export function toJstYmd(input = Date.now()) {
  const d = input instanceof Date ? input : new Date(input);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(d);
  const map = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.year}-${map.month}-${map.day}`;
}

export function toJstIso(input = Date.now()) {
  const d = input instanceof Date ? input : new Date(input);
  const jst = new Date(d.getTime() + 9 * 3600000);
  const y = jst.getUTCFullYear();
  const mo = pad2(jst.getUTCMonth() + 1);
  const day = pad2(jst.getUTCDate());
  const h = pad2(jst.getUTCHours());
  const mi = pad2(jst.getUTCMinutes());
  const s = pad2(jst.getUTCSeconds());
  return `${y}-${mo}-${day}T${h}:${mi}:${s}+09:00`;
}

export function addDaysYmd(ymd, delta) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function diffDaysYmd(a, b) {
  const [ya, ma, da] = a.split('-').map(Number);
  const [yb, mb, db] = b.split('-').map(Number);
  return Math.round((Date.UTC(ya, ma - 1, da) - Date.UTC(yb, mb - 1, db)) / 86400000);
}

export function weekMondayYmd(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = dt.getUTCDay();
  const offset = dow === 0 ? -6 : 1 - dow;
  dt.setUTCDate(dt.getUTCDate() + offset);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function jstStartOfDayMs(ymd) {
  return new Date(`${ymd}T00:00:00+09:00`).getTime();
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${pad2(h)}:${pad2(m)}:${pad2(sec)}`;
}

export function formatHoursJa(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h === 0) return `${m}分`;
  if (m === 0) return `${h}時間`;
  return `${h}時間${m}分`;
}

export function formatSleepMinutes(mins) {
  if (mins === null || mins === undefined || mins === '' || !Number.isFinite(Number(mins))) return '未記録';
  const total = Math.round(Number(mins));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${h}時間${m}分`;
}

/** 柔軟な日付パーサ（シリアル値・Date・Etc/GMT・文字列・「なし」・空欄・未解釈テキスト） */
export function parseFlexibleDateJst(rawVal, spreadsheetTz = 'Asia/Tokyo', displayStr = '') {
  const disp = displayStr ? String(displayStr).trim() : '';
  if (rawVal === null || rawVal === undefined || rawVal === '') {
    return disp ? parseFlexibleDateJst(disp, spreadsheetTz) : { ymd: null, raw: '', status: 'empty' };
  }
  if (rawVal instanceof Date && !Number.isNaN(rawVal.getTime())) {
    const tz = spreadsheetTz === 'Etc/GMT' ? 'UTC' : (spreadsheetTz || 'Asia/Tokyo');
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(rawVal);
    const mp = {};
    for (const p of parts) mp[p.type] = p.value;
    const ymd = `${mp.year}-${mp.month}-${mp.day}`;
    return { ymd, raw: disp || ymd, status: 'parsed' };
  }
  if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
    const ymd = serialToYmd(rawVal);
    return ymd ? { ymd, raw: disp || String(rawVal), status: 'parsed' } : { ymd: null, raw: String(rawVal), status: 'unparsed' };
  }
  const s = String(rawVal).trim();
  if (!s) return { ymd: null, raw: '', status: 'empty' };
  const noneTokens = ['なし', '無し', '未定', '未設定', '期限なし', '-', 'ー', '―', '—', 'none', 'n/a', 'na'];
  if (noneTokens.includes(s.toLowerCase())) return { ymd: null, raw: s, status: 'none' };

  if (/^\d{4,6}(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (n >= 30000 && n <= 80000) {
      const ymd = serialToYmd(n);
      if (ymd) return { ymd, raw: s, status: 'parsed' };
    }
  }
  const norm = s.replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
  const mIso = norm.match(/^(\d{4})-(\d{1,2})-(\d{1,2})T/);
  if (mIso) {
    if (/[Z+\-]\d{2}:?\d{2}$/.test(norm) || /Z$/.test(norm)) {
      const d = new Date(norm);
      if (!Number.isNaN(d.getTime())) return { ymd: toJstYmd(d), raw: s, status: 'parsed' };
    }
    const y = Number(mIso[1]), mo = Number(mIso[2]), da = Number(mIso[3]);
    if (isValidYmdParts(y, mo, da)) return { ymd: `${y}-${pad2(mo)}-${pad2(da)}`, raw: s, status: 'parsed' };
  }
  const mYmd = norm.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})(?:\s.*)?$/);
  if (mYmd) {
    const y = Number(mYmd[1]), mo = Number(mYmd[2]), da = Number(mYmd[3]);
    if (isValidYmdParts(y, mo, da)) return { ymd: `${y}-${pad2(mo)}-${pad2(da)}`, raw: s, status: 'parsed' };
  }
  const mJp = norm.match(/^(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
  if (mJp) {
    const y = Number(mJp[1]), mo = Number(mJp[2]), da = Number(mJp[3]);
    if (isValidYmdParts(y, mo, da)) return { ymd: `${y}-${pad2(mo)}-${pad2(da)}`, raw: s, status: 'parsed' };
  }
  return { ymd: null, raw: s, status: 'unparsed' };
}

/** intervals を JST 00:00 境界で日別秒数に按分 */
export function splitIntervalsByJstDay(intervals, nowMs = null) {
  const result = {};
  for (const iv of intervals || []) {
    const s = new Date(iv.start_at).getTime();
    const e = iv.end_at ? new Date(iv.end_at).getTime() : (nowMs ?? NaN);
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) continue;
    let cur = s;
    while (cur < e) {
      const ymd = toJstYmd(cur);
      const nextMs = jstStartOfDayMs(addDaysYmd(ymd, 1));
      const segEnd = Math.min(e, nextMs);
      result[ymd] = (result[ymd] || 0) + (segEnd - cur) / 1000;
      cur = segEnd;
    }
  }
  return result;
}

/** 今日のタスク抽出：ピン留め + 期限超過 + 今日期限 + 進行中 */
export function getTodayTasks(tasks, todayYmd) {
  return (tasks || []).filter((t) => {
    const isDone = String(t.status).trim() === '完了';
    if (isDone) {
      return t.completed_at === todayYmd || t.planned_date === todayYmd;
    }
    if (t.planned_date === todayYmd) return true;
    if (t.due_date && t.due_date <= todayYmd) return true;
    if (String(t.status).trim() === '進行中') return true;
    return false;
  }).sort((a, b) => {
    const aDone = a.status === '完了' ? 1 : 0;
    const bDone = b.status === '完了' ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    const aRun = a.status === '進行中' ? 0 : 1;
    const bRun = b.status === '進行中' ? 0 : 1;
    if (aRun !== bRun) return aRun - bRun;
    return (a.due_date || '9999-99-99').localeCompare(b.due_date || '9999-99-99');
  });
}

/** 重み付きプロジェクト進捗率 */
export function computeProjectProgress(project, tasks, outcomes) {
  const pTasks = (tasks || []).filter((t) => t.project_id === project.project_id);
  let totalWeight = 0;
  let weightedSum = 0;
  let remainingTasks = 0;
  const remainingQuantities = [];

  for (const t of pTasks) {
    const w = Number.isFinite(Number(t.weight)) ? Math.max(0, Number(t.weight)) : 1;
    let pct = 0;
    if (String(t.status).trim() === '完了') {
      pct = 100;
    } else {
      remainingTasks += 1;
      const tq = t.target_quantity !== null && t.target_quantity !== '' ? Number(t.target_quantity) : NaN;
      if (Number.isFinite(tq) && tq > 0 && t.target_metric && t.target_unit) {
        const doneQty = (outcomes || [])
          .filter((o) => o.task_id === t.task_id && o.metric === t.target_metric && o.unit === t.target_unit)
          .reduce((acc, o) => acc + (Number(o.quantity) || 0), 0);
        pct = Math.min(100, (doneQty / tq) * 100);
        remainingQuantities.push({
          task_id: t.task_id,
          title: t.title,
          metric: t.target_metric,
          unit: t.target_unit,
          done: doneQty,
          target: tq,
          remaining: Math.max(0, tq - doneQty)
        });
      } else {
        pct = Math.max(0, Math.min(95, Number(t.manual_progress) || 0));
      }
    }
    totalWeight += w;
    weightedSum += w * pct;
  }

  if (pTasks.length === 0 || totalWeight === 0) {
    return { percent: null, label: '未設定', totalTasks: pTasks.length, remainingTasks, remainingQuantities };
  }
  const percent = weightedSum / totalWeight;
  return {
    percent: Math.round(percent * 10) / 10,
    label: `${Math.round(percent)}%`,
    totalTasks: pTasks.length,
    remainingTasks,
    remainingQuantities
  };
}

/** 学習習熟度計算（latest / avg_last3 / avg_all / max） */
export function computeProjectMastery(project, assessments) {
  const list = (assessments || [])
    .filter((a) => a.project_id === project.project_id && Number(a.max_score) > 0)
    .sort((a, b) => {
      const dc = String(b.measured_at || '').localeCompare(String(a.measured_at || ''));
      if (dc !== 0) return dc;
      return String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });

  if (list.length === 0) {
    return { percent: null, label: '未測定', basis: '未測定', rule: project.mastery_rule || 'latest', count: 0 };
  }
  const rule = project.mastery_rule || 'latest';
  const pctOf = (a) => (Number(a.score) / Number(a.max_score)) * 100;
  let val = 0;
  let basis = '';
  if (rule === 'avg_last3') {
    const sub = list.slice(0, 3);
    val = sub.reduce((s, a) => s + pctOf(a), 0) / sub.length;
    basis = `直近${sub.length}回平均`;
  } else if (rule === 'avg_all') {
    val = list.reduce((s, a) => s + pctOf(a), 0) / list.length;
    basis = `全${list.length}回平均`;
  } else if (rule === 'max') {
    val = Math.max(...list.map(pctOf));
    basis = `最高点（全${list.length}回）`;
  } else {
    val = pctOf(list[0]);
    basis = `直近: ${list[0].scope || list[0].measured_at}`;
  }
  return {
    percent: Math.round(val * 10) / 10,
    label: `${Math.round(val)}%`,
    basis,
    rule,
    count: list.length
  };
}

/** 活動日連続記録（ストリーク） */
export function computeActivityStreak(activeDatesSorted, todayYmd) {
  if (!activeDatesSorted || activeDatesSorted.length === 0) {
    return { bestStreak: 0, bestAchievedOn: '', currentStreak: 0 };
  }
  let best = 1;
  let bestEnd = activeDatesSorted[0];
  let run = 1;
  for (let i = 1; i < activeDatesSorted.length; i++) {
    if (diffDaysYmd(activeDatesSorted[i], activeDatesSorted[i - 1]) === 1) run += 1;
    else run = 1;
    if (run > best) { best = run; bestEnd = activeDatesSorted[i]; }
  }
  const lastDate = activeDatesSorted[activeDatesSorted.length - 1];
  let current = 0;
  if (lastDate === todayYmd || diffDaysYmd(todayYmd, lastDate) === 1) {
    current = 1;
    for (let j = activeDatesSorted.length - 1; j > 0; j--) {
      if (diffDaysYmd(activeDatesSorted[j], activeDatesSorted[j - 1]) === 1) current += 1;
      else break;
    }
  }
  return { bestStreak: best, bestAchievedOn: bestEnd, currentStreak: current };
}

/** 期間フィルタ判定（day / week / month / year / all） */
export function dateInPeriod(ymd, periodType, anchorYmd) {
  if (!ymd) return false;
  if (periodType === 'all') return true;
  if (periodType === 'day') return ymd === anchorYmd;
  if (periodType === 'week') return weekMondayYmd(ymd) === weekMondayYmd(anchorYmd);
  if (periodType === 'month') return ymd.slice(0, 7) === anchorYmd.slice(0, 7);
  if (periodType === 'year') return ymd.slice(0, 4) === anchorYmd.slice(0, 4);
  return true;
}

/** 期間別の活動集計（日跨ぎ按分対応、2026年末と2027年次を厳密分離） */
export function computePeriodAggregates(state, { periodType, anchorYmd, categoryId = '', projectId = '' }) {
  const sessions = (state.sessions || []).filter((s) => s.state !== 'deleted');
  const sMap = new Map(sessions.map((s) => [s.session_id, s]));
  const intervals = (state.intervals || []).filter((iv) => sMap.has(iv.session_id) && iv.end_at);

  const byCategory = {};
  const byProject = {};
  const byDay = {};
  let totalSeconds = 0;
  const matchedSessionIds = new Set();

  for (const iv of intervals) {
    const ses = sMap.get(iv.session_id);
    if (categoryId && ses.category_id !== categoryId) continue;
    if (projectId && ses.project_id !== projectId) continue;
    const split = splitIntervalsByJstDay([iv]);
    for (const [ymd, sec] of Object.entries(split)) {
      if (!dateInPeriod(ymd, periodType, anchorYmd)) continue;
      totalSeconds += sec;
      byDay[ymd] = (byDay[ymd] || 0) + sec;
      const cid = ses.category_id || '_none';
      byCategory[cid] = (byCategory[cid] || 0) + sec;
      const pid = ses.project_id || '_none';
      byProject[pid] = (byProject[pid] || 0) + sec;
      matchedSessionIds.add(ses.session_id);
    }
  }

  // 成果累計（指標 × 単位 を分離保持。同じ単位でも異なる指標は合算しない）
  const outcomesMap = new Map();
  for (const o of state.outcomes || []) {
    const ses = sMap.get(o.session_id);
    if (!ses) continue;
    if (categoryId && ses.category_id !== categoryId) continue;
    if (projectId && ses.project_id !== projectId) continue;
    const oYmd = toJstYmd(ses.start_at || o.recorded_at);
    if (!dateInPeriod(oYmd, periodType, anchorYmd)) continue;
    const key = `${o.metric}|||${o.unit}`;
    const cur = outcomesMap.get(key) || { metric: o.metric, unit: o.unit, total: 0, count: 0 };
    cur.total += Number(o.quantity) || 0;
    cur.count += 1;
    outcomesMap.set(key, cur);
  }

  // 完了タスク数
  const completedTasks = (state.tasks || []).filter((t) => {
    if (String(t.status).trim() !== '完了') return false;
    if (projectId && t.project_id !== projectId) return false;
    if (categoryId) {
      const p = (state.projects || []).find((pr) => pr.project_id === t.project_id);
      if (!p || p.category_id !== categoryId) return false;
    }
    if (periodType === 'all') return true;
    return dateInPeriod(t.completed_at, periodType, anchorYmd);
  }).length;

  return {
    totalSeconds: Math.round(totalSeconds),
    byCategory,
    byProject,
    byDay,
    outcomes: Array.from(outcomesMap.values()),
    completedTasks,
    sessionCount: matchedSessionIds.size
  };
}

/** 既存セッションとの時間帯重複検出 */
export function detectSessionOverlaps(sessions, startIso, endIso, excludeSessionId = '') {
  const s = new Date(startIso).getTime();
  const e = new Date(endIso).getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return [];
  return (sessions || []).filter((ses) => {
    if (ses.state === 'deleted' || ses.session_id === excludeSessionId) return false;
    const ss = new Date(ses.start_at).getTime();
    const ee = ses.end_at ? new Date(ses.end_at).getTime() : Date.now();
    if (!Number.isFinite(ss) || !Number.isFinite(ee)) return false;
    return ss < e && ee > s;
  });
}

/** 健康同期正規化（GAS HealthSync.gs と同一ロジック） */
export function computeHealthSyncResult(headerRow, dataRows, opts) {
  const {
    todayYmd,
    trackingStartDate = '2026-12-30',
    nowIso = toJstIso(),
    previousDaily = [],
    spreadsheetTz = 'Asia/Tokyo',
    sourceId = 'from_ghp_daily'
  } = opts;

  const headers = (headerRow || []).map((h) => String(h).trim());
  const dateCol = headers.indexOf(HEALTH_HEADER_MAP.date);
  const colIdxMap = {
    steps: headers.indexOf(HEALTH_HEADER_MAP.steps),
    sleep_minutes: headers.indexOf(HEALTH_HEADER_MAP.sleep_minutes),
    calories_kcal: headers.indexOf(HEALTH_HEADER_MAP.calories_kcal)
  };

  if (dateCol === -1) {
    return {
      ok: false,
      error_code: 'HEALTH_HEADER_MISMATCH',
      error_message: '必須見出し「日付」が見つかりません。',
      dailyRows: previousDaily,
      syncStates: HEALTH_METRICS.map((m) => ({
        source_id: sourceId, metric: m, last_attempt_at: nowIso,
        last_success_at: '', latest_data_date: '', sync_status: 'error',
        error_code: 'HEALTH_HEADER_MISMATCH', rows_processed: 0
      }))
    };
  }

  const buckets = {};
  const allDatesSet = new Set();
  const presentMetrics = {};
  for (const m of HEALTH_METRICS) {
    buckets[m] = {};
    presentMetrics[m] = colIdxMap[m] !== -1;
  }

  for (const row of dataRows || []) {
    if (!row) continue;
    const pd = parseFlexibleDateJst(row[dateCol], spreadsheetTz);
    if (!pd.ymd) continue;
    allDatesSet.add(pd.ymd);
    for (const m of HEALTH_METRICS) {
      if (!presentMetrics[m]) continue;
      const val = colIdxMap[m] < row.length ? row[colIdxMap[m]] : '';
      if (!buckets[m][pd.ymd]) buckets[m][pd.ymd] = [];
      if (val === '' || val === null || val === undefined || String(val).replace(/,/g, '').trim() === '') {
        buckets[m][pd.ymd].push({ kind: 'empty', value: null });
        continue;
      }
      const num = Number(String(val).replace(/,/g, '').trim());
      if (!Number.isFinite(num) || num < 0) {
        buckets[m][pd.ymd].push({ kind: 'invalid', value: null });
        continue;
      }
      buckets[m][pd.ymd].push({ kind: 'valid', value: m === 'steps' ? Math.round(num) : num });
    }
  }

  const resultRows = [];
  const syncStates = [];
  for (const m of HEALTH_METRICS) {
    if (!presentMetrics[m]) {
      for (const pr of previousDaily) if (pr.metric === m) resultRows.push(pr);
      syncStates.push({
        source_id: sourceId, metric: m, last_attempt_at: nowIso,
        last_success_at: '', latest_data_date: '', sync_status: 'error',
        error_code: 'HEALTH_COLUMN_MISSING', rows_processed: 0
      });
      continue;
    }
    const datesForMetric = new Set(allDatesSet);
    for (const pr of previousDaily) if (pr.metric === m && pr.local_date) datesForMetric.add(pr.local_date);
    const sorted = Array.from(datesForMetric).sort();
    let latestValid = '';
    let processed = 0;

    for (const ymd of sorted) {
      const entries = buckets[m][ymd];
      const isProv = ymd >= todayYmd;
      if (!entries || entries.length === 0) {
        resultRows.push({ source_id: sourceId, local_date: ymd, metric: m, value: '', unit: HEALTH_UNIT_MAP[m], quality: 'missing', is_provisional: isProv, updated_at: nowIso });
        continue;
      }
      const hasInvalid = entries.some((e) => e.kind === 'invalid');
      const valids = entries.filter((e) => e.kind === 'valid').map((e) => e.value);
      if (hasInvalid) {
        resultRows.push({ source_id: sourceId, local_date: ymd, metric: m, value: '', unit: HEALTH_UNIT_MAP[m], quality: 'needs_review', is_provisional: isProv, updated_at: nowIso });
        processed += 1;
        continue;
      }
      if (valids.length === 0) {
        resultRows.push({ source_id: sourceId, local_date: ymd, metric: m, value: '', unit: HEALTH_UNIT_MAP[m], quality: 'missing', is_provisional: isProv, updated_at: nowIso });
        continue;
      }
      const first = valids[0];
      if (valids.some((v) => Math.abs(v - first) > 1e-9)) {
        resultRows.push({ source_id: sourceId, local_date: ymd, metric: m, value: '', unit: HEALTH_UNIT_MAP[m], quality: 'needs_review', is_provisional: isProv, updated_at: nowIso });
        processed += 1;
        continue;
      }
      if (ymd > latestValid) latestValid = ymd;
      processed += 1;
      resultRows.push({ source_id: sourceId, local_date: ymd, metric: m, value: first, unit: HEALTH_UNIT_MAP[m], quality: 'valid', is_provisional: isProv, updated_at: nowIso });
    }
    syncStates.push({
      source_id: sourceId, metric: m, last_attempt_at: nowIso,
      last_success_at: nowIso, latest_data_date: latestValid, sync_status: 'ok',
      error_code: '', rows_processed: processed
    });
  }

  return { ok: true, error_code: '', dailyRows: resultRows, syncStates, trackingStartDate };
}

/** 実績判定エンジン（GAS Achievements.gs と同一仕様） */
export function evaluateAllAchievements(state, todayYmd, nowIso = toJstIso()) {
  const rules = (state.achievements || []).filter((r) => r.active === true || String(r.active).toLowerCase() === 'true' || r.active === 1);
  const sessions = (state.sessions || []).filter((s) => s.state !== 'deleted');
  const sMap = new Map(sessions.map((s) => [s.session_id, s]));
  const intervals = (state.intervals || []).filter((iv) => sMap.has(iv.session_id) && iv.end_at);

  const dayAllSec = {};
  const dayCatSec = {};
  const dayProjSec = {};
  const activeDates = new Set();

  for (const iv of intervals) {
    const ses = sMap.get(iv.session_id);
    if (!ses) continue;
    const byDay = splitIntervalsByJstDay([iv]);
    for (const [ymd, sec] of Object.entries(byDay)) {
      if (sec <= 0) continue;
      dayAllSec[ymd] = (dayAllSec[ymd] || 0) + sec;
      activeDates.add(ymd);
      if (ses.category_id) {
        dayCatSec[ses.category_id] = dayCatSec[ses.category_id] || {};
        dayCatSec[ses.category_id][ymd] = (dayCatSec[ses.category_id][ymd] || 0) + sec;
      }
      if (ses.project_id) {
        dayProjSec[ses.project_id] = dayProjSec[ses.project_id] || {};
        dayProjSec[ses.project_id][ymd] = (dayProjSec[ses.project_id][ymd] || 0) + sec;
      }
    }
  }

  const tasksByProj = {};
  for (const t of state.tasks || []) {
    if (!t.project_id) continue;
    (tasksByProj[t.project_id] = tasksByProj[t.project_id] || []).push(t);
  }
  const completedProjectsCount = Object.values(tasksByProj).filter(
    (list) => list.length > 0 && list.every((t) => String(t.status).trim() === '完了')
  ).length;

  const trackingStartDate = state.trackingStartDate || '2026-12-30';
  const healthMap = {};
  for (const hr of state.healthDaily || []) {
    healthMap[hr.metric] = healthMap[hr.metric] || {};
    healthMap[hr.metric][hr.local_date] = hr;
  }

  const unlocks = (state.unlocks || []).map((u) => ({ ...u }));
  const unlockByKey = new Map(unlocks.map((u) => [u.unlock_key, u]));
  const newlyUnlocked = [];
  const progressList = [];
  const streak = computeActivityStreak(Array.from(activeDates).sort(), todayYmd);

  function applyUnlock(rule, periodKey, isMet, achievedOn, value) {
    const key = `${rule.achievement_id}|${rule.tier || '1'}|${periodKey}`;
    let ex = unlockByKey.get(key);
    if (isMet) {
      if (!ex) {
        ex = {
          unlock_id: `ULK-${Math.random().toString(36).slice(2, 10).toUpperCase()}`,
          unlock_key: key,
          achievement_id: rule.achievement_id,
          tier: rule.tier || '1',
          period_key: periodKey,
          achieved_on: achievedOn || todayYmd,
          unlocked_at: nowIso,
          value_at_unlock: value,
          rule_version: Number(rule.rule_version) || 1,
          status: 'active',
          updated_at: nowIso
        };
        unlocks.push(ex);
        unlockByKey.set(key, ex);
        newlyUnlocked.push(ex);
      } else if (ex.status !== 'active') {
        ex.status = 'active';
        ex.achieved_on = achievedOn || ex.achieved_on || todayYmd;
        ex.value_at_unlock = value;
        ex.rule_version = Number(rule.rule_version) || 1;
        ex.updated_at = nowIso;
      }
    } else if (ex && ex.status === 'active') {
      ex.status = 'revoked_after_edit';
      ex.updated_at = nowIso;
    }
    return ex || null;
  }

  for (const rule of rules) {
    const th = Number(rule.threshold || 0);
    const agg = String(rule.aggregation || 'sum');
    const period = String(rule.period || 'all');

    if (rule.source === 'activity') {
      if (agg === 'streak_days') {
        const met = streak.bestStreak >= th;
        const rec = applyUnlock(rule, 'ALL', met, met ? streak.bestAchievedOn : '', streak.bestStreak);
        progressList.push({ achievement_id: rule.achievement_id, period_key: 'ALL', current: streak.bestStreak, current_provisional: streak.currentStreak, threshold: th, status: met ? 'unlocked' : 'locked', unlock: rec });
      } else if (agg === 'project_complete') {
        const met = completedProjectsCount >= th;
        const rec = applyUnlock(rule, 'ALL', met, met ? todayYmd : '', completedProjectsCount);
        progressList.push({ achievement_id: rule.achievement_id, period_key: 'ALL', current: completedProjectsCount, threshold: th, status: met ? 'unlocked' : 'locked', unlock: rec });
      } else {
        const src = rule.scope_type === 'category' ? (dayCatSec[rule.scope_id] || {})
          : rule.scope_type === 'project' ? (dayProjSec[rule.scope_id] || {}) : dayAllSec;
        if (period === 'all') {
          let total = 0; let achievedOn = '';
          for (const d of Object.keys(src).sort()) {
            total += src[d];
            if (!achievedOn && total >= th) achievedOn = d;
          }
          const met = total >= th;
          const rec = applyUnlock(rule, 'ALL', met, achievedOn, Math.round(total));
          progressList.push({ achievement_id: rule.achievement_id, period_key: 'ALL', current: Math.round(total), threshold: th, status: met ? 'unlocked' : 'locked', unlock: rec });
        } else {
          const curPk = period === 'week' ? weekMondayYmd(todayYmd) : todayYmd.slice(0, 7);
          const pks = new Set([curPk]);
          for (const d of Object.keys(src)) pks.add(period === 'week' ? weekMondayYmd(d) : d.slice(0, 7));
          for (const u of unlocks) if (u.achievement_id === rule.achievement_id && String(u.tier) === String(rule.tier || '1')) pks.add(u.period_key);
          for (const pk of Array.from(pks).sort()) {
            let sum = 0; let aOn = '';
            const ds = Object.keys(src).filter((d) => (period === 'week' ? weekMondayYmd(d) : d.slice(0, 7)) === pk).sort();
            for (const d of ds) { sum += src[d]; if (!aOn && sum >= th) aOn = d; }
            const met = sum >= th;
            const rec = applyUnlock(rule, pk, met, aOn, Math.round(sum));
            if (pk === curPk) progressList.push({ achievement_id: rule.achievement_id, period_key: pk, current: Math.round(sum), threshold: th, status: met ? 'unlocked' : 'locked', unlock: rec });
          }
        }
      }
      continue;
    }

    // health
    const mMap = healthMap[rule.metric] || {};
    if (agg === 'sum' && period === 'all') {
      let confirmed = 0; let prov = 0; let hasReview = false; let aOn = '';
      for (const d of Object.keys(mMap).filter((x) => x >= trackingStartDate).sort()) {
        const r = mMap[d];
        if (r.quality === 'needs_review') { if (d < todayYmd) hasReview = true; continue; }
        if (r.quality !== 'valid') continue;
        const v = Number(r.value);
        if (!Number.isFinite(v)) continue;
        if (d < todayYmd) { confirmed += v; if (!aOn && confirmed >= th) aOn = d; }
        else if (d === todayYmd) prov += v;
      }
      const met = confirmed >= th;
      const key = `${rule.achievement_id}|${rule.tier || '1'}|ALL`;
      const rec = !hasReview ? applyUnlock(rule, 'ALL', met, aOn, confirmed) : (unlockByKey.get(key) || null);
      let status = 'locked';
      if (met && !hasReview) status = 'unlocked';
      else if (hasReview) status = 'needs_review';
      else if (confirmed + prov >= th) status = 'provisional';
      else if (rec && rec.status === 'revoked_after_edit') status = 'revoked_after_edit';
      progressList.push({ achievement_id: rule.achievement_id, period_key: 'ALL', current: confirmed, provisional_add: prov, threshold: th, status, unlock: rec });
    } else if (agg === 'count_days_gte' && period === 'week') {
      const dtgt = Number(rule.daily_target || 0);
      const curMon = weekMondayYmd(todayYmd);
      const weeks = new Set([curMon]);
      for (const d of Object.keys(mMap)) if (d >= trackingStartDate) weeks.add(weekMondayYmd(d));
      for (const u of unlocks) if (u.achievement_id === rule.achievement_id && String(u.tier) === String(rule.tier || '1')) weeks.add(u.period_key);

      for (const mon of Array.from(weeks).sort()) {
        let metDays = 0; let provDays = 0; let missDays = 0; let validDays = 0; let validSum = 0; let hasReview = false; let aOn = '';
        for (let i = 0; i < 7; i++) {
          const d = addDaysYmd(mon, i);
          if (d < trackingStartDate) continue;
          const r = mMap[d];
          const isPast = d < todayYmd;
          const isToday = d === todayYmd;
          if (!r || r.quality === 'missing') { if (isPast || isToday) missDays += 1; continue; }
          if (r.quality === 'needs_review') { hasReview = true; continue; }
          if (r.quality === 'valid') {
            const v = Number(r.value);
            if (isPast) {
              validDays += 1; validSum += v;
              if (v >= dtgt) { metDays += 1; if (!aOn && metDays >= th) aOn = d; }
            } else if (isToday && v >= dtgt) {
              provDays += 1;
            }
          }
        }
        const met = metDays >= th;
        const key = `${rule.achievement_id}|${rule.tier || '1'}|${mon}`;
        const rec = !hasReview ? applyUnlock(rule, mon, met, aOn, metDays) : (unlockByKey.get(key) || null);
        let status = 'locked';
        if (met && !hasReview) status = 'unlocked';
        else if (hasReview) status = 'needs_review';
        else if (rec && rec.status === 'revoked_after_edit') status = 'revoked_after_edit';
        else if (!met && metDays + provDays >= th) status = 'provisional';
        else if (!met && missDays > 0) status = 'waiting_for_data';
        progressList.push({
          achievement_id: rule.achievement_id, period_key: mon,
          current: metDays, provisional_add: provDays, valid_days: validDays, missing_days: missDays,
          avg_value: validDays > 0 ? validSum / validDays : null, threshold: th, daily_target: dtgt,
          status, unlock: rec
        });
      }
    }
  }

  return { unlocks, newlyUnlocked, progressList };
}
