/**
 * 設定モーダル（カテゴリ・定型活動・健康開始日・テーマ・認証・通信診断・JSONエクスポート・未同期キュー）
 */
import { loadConnectionConfig, saveConnectionConfig, clearConnectionConfig } from '../api.js';
import { escHtml } from '../timer.js';

export function openSettingsModal(store, api, ctx) {
  const data = store.data;
  const conn = loadConnectionConfig() || {};
  const queue = api.getQueue();
  const isMock = !!api.mockServer;
  const curTheme = localStorage.getItem('cleva_theme_v1') || 'system';
  const cats = data?.categories || [];
  const presets = data?.presets || [];
  const activePresets = presets.filter((p) => p.active !== false && String(p.active).toLowerCase() !== 'false');

  const html = `
    <div class="row-between">
      <h2 class="card-title" style="font-size:16px;">設定・通信診断</h2>
      <button class="btn btn-xs" id="set-close" type="button">閉じる</button>
    </div>

    <div class="card" style="padding:12px;">
      <div class="card-title" style="margin-bottom:8px;">表示テーマ</div>
      <div class="seg">
        ${[['system', 'OS連動'], ['light', 'ライト'], ['dark', 'ダーク']].map(([k, l]) =>
          `<button data-set-theme="${k}" class="${curTheme === k ? 'active' : ''}" type="button">${l}</button>`
        ).join('')}
      </div>
    </div>

    <div class="card" style="padding:12px;">
      <div class="card-title" style="margin-bottom:8px;">基本設定</div>
      <div class="grid-2 mobile-1">
        <div class="field">
          <label>健康データの集計開始日</label>
          <input id="set-health-start" type="date" value="${escHtml(data?.meta?.health_tracking_start_date || '2026-12-30')}" />
        </div>
        <div class="field">
          <label>止め忘れ警告（連続計測・分）</label>
          <input id="set-warn-min" type="number" min="30" step="10" value="${escHtml(data?.meta?.long_session_warn_minutes || '240')}" />
        </div>
      </div>
      <button class="btn btn-sm btn-primary" id="set-save-meta" type="button" style="margin-top:8px;">設定を保存</button>
    </div>

    <div class="card" style="padding:12px;">
      <div class="row-between" style="margin-bottom:8px;">
        <div class="card-title">通信診断・疎通テスト（本番データ無変更）</div>
        ${isMock ? `<span class="pill pill-warn">デモ/テスト中</span>` : ''}
      </div>
      <div class="stack">
        <div class="field"><label>GAS Web App URL</label><input id="set-api-url" type="url" placeholder="https://script.google.com/macros/s/.../exec" value="${escHtml(conn.apiUrl || '')}" /></div>
        <div class="field"><label>Web端末トークン（256bit・端末ローカル保存）</label><input id="set-web-token" type="password" placeholder="初回発行された WEB_TOKEN" value="${escHtml(conn.token || '')}" /></div>
        <div class="field"><label>ショートカット用トークン（疎通診断のみ・保存しません）</label><input id="set-sc-token" type="password" placeholder="任意：SHORTCUT_TOKEN の確認用" /></div>
        <div class="row">
          <button class="btn btn-sm btn-primary" id="set-diag-btn" type="button">疎通診断を実行</button>
          <button class="btn btn-sm" id="set-save-conn" type="button">接続設定を保存</button>
          <button class="btn btn-sm" id="set-clear-conn" type="button">接続設定を解除</button>
        </div>
        <pre id="set-diag-out" class="mono xs hidden" style="background:var(--surface-2);padding:10px;border-radius:8px;overflow:auto;margin:0;"></pre>
      </div>
    </div>

    <div class="card" style="padding:12px;">
      <div class="card-title" style="margin-bottom:6px;">iPhone ショートカット設定アシスタント</div>
      <div class="xs muted" style="margin-bottom:8px;">iPhone の「ショートカット」アプリへ貼る URL と JSON 本文を生成します。<code>SHORTCUT_TOKEN</code> は端末の localStorage には保存されません。固定 <code>request_id</code> を含めない形式のため、同じショートカットを繰り返し実行できます。</div>
      <div class="stack">
        <div class="grid-2 mobile-1">
          <div class="field">
            <label>操作</label>
            <select id="sc-action">
              <option value="shortcut_start_preset">定型活動を開始（shortcut_start_preset）</option>
              <option value="shortcut_pause">一時停止（shortcut_pause）</option>
              <option value="shortcut_resume">再開（shortcut_resume）</option>
              <option value="shortcut_stop">終了・時間のみ保存（shortcut_stop）</option>
              <option value="shortcut_status">状態確認（shortcut_status）</option>
            </select>
          </div>
          <div class="field">
            <label>SHORTCUT_TOKEN（未入力時はプレースホルダ）</label>
            <input id="sc-token-gen" type="password" placeholder="生成JSONに埋め込む場合のみ入力" />
          </div>
        </div>
        <div id="sc-start-opts" class="grid-2 mobile-1">
          <div class="field">
            <label>定型活動</label>
            <select id="sc-preset">
              ${activePresets.map((p) => `<option value="${escHtml(p.preset_id)}">${escHtml(p.title)}（${escHtml(p.preset_id)}）</option>`).join('') || `<option value="">（定型活動なし）</option>`}
            </select>
          </div>
          <div class="field">
            <label>別活動が計測中のとき</label>
            <select id="sc-conflict">
              <option value="pause_current">一時停止して切替（推奨）</option>
              <option value="stop_current">終了して切替</option>
              <option value="ask">エラーで止める（ask）</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label>生成された JSON 本文（POST / Content-Type: text/plain;charset=utf-8）</label>
          <pre id="sc-json-out" class="mono xs" style="background:var(--surface-2);padding:10px;border-radius:8px;overflow:auto;margin:0;white-space:pre-wrap;word-break:break-all;"></pre>
        </div>
        <div class="row">
          <button class="btn btn-sm" id="sc-copy-url" type="button">GAS URLをコピー</button>
          <button class="btn btn-sm btn-primary" id="sc-copy-json" type="button">JSON本文をコピー</button>
          <button class="btn btn-sm" id="sc-test-btn" type="button">ショートカット認証テスト（状態確認）</button>
        </div>
        <pre id="sc-test-out" class="mono xs hidden" style="background:var(--surface-2);padding:10px;border-radius:8px;overflow:auto;margin:0;"></pre>
      </div>
    </div>

    <div class="card" style="padding:12px;">
      <div class="row-between" style="margin-bottom:8px;">
        <div class="card-title">カテゴリ管理</div>
        <button class="btn btn-xs btn-primary" id="set-add-cat" type="button">＋ 追加</button>
      </div>
      <div class="chips">
        ${cats.map((c) => `<span class="pill"><span class="cat-dot" style="background:${escHtml(c.color)};"></span>${escHtml(c.name)}${c.active === false ? '(無効)' : ''}</span>`).join('')}
      </div>
    </div>

    <div class="card" style="padding:12px;">
      <div class="row-between" style="margin-bottom:8px;">
        <div class="card-title">定型活動（ワンタップ開始）</div>
        <button class="btn btn-xs btn-primary" id="set-add-preset" type="button">＋ 追加</button>
      </div>
      <div class="stack">
        ${presets.map((p) => `<div class="row-between small"><span>${escHtml(p.title)} <span class="muted xs">${escHtml(p.default_metric || '')}${p.default_unit ? `/${escHtml(p.default_unit)}` : ''}</span></span><button class="btn btn-xs" data-edit-pre="${escHtml(p.preset_id)}" type="button">編集</button></div>`).join('') || '<span class="muted xs">なし</span>'}
      </div>
    </div>

    <div class="card" style="padding:12px;">
      <div class="row-between">
        <div>
          <div class="card-title">未同期キュー（オフライン再送待機）</div>
          <div class="xs muted">${queue.length} 件待機中</div>
        </div>
        <div class="row">
          <button class="btn btn-sm" id="set-replay-q" type="button" ${queue.length === 0 ? 'disabled' : ''}>再送する</button>
          <button class="btn btn-sm" id="set-export-json" type="button">全データJSON出力</button>
        </div>
      </div>
    </div>
  `;

  ctx.openModal(html, true);

  document.getElementById('set-close')?.addEventListener('click', ctx.closeModal);
  document.querySelectorAll('[data-set-theme]').forEach((b) => {
    b.addEventListener('click', () => {
      ctx.applyTheme(b.dataset.setTheme);
      openSettingsModal(store, api, ctx);
    });
  });

  document.getElementById('set-save-meta')?.addEventListener('click', async () => {
    const start = document.getElementById('set-health-start').value;
    const warnMin = Number(document.getElementById('set-warn-min').value || 240);
    await ctx.updateSettings({ health_tracking_start_date: start, long_session_warn_minutes: warnMin });
    ctx.closeModal();
  });

  document.getElementById('set-diag-btn')?.addEventListener('click', async () => {
    const out = document.getElementById('set-diag-out');
    out.classList.remove('hidden');
    out.textContent = '診断中…';
    const url = document.getElementById('set-api-url').value.trim() || (isMock ? 'mock://local' : '');
    const wt = document.getElementById('set-web-token').value.trim() || (isMock ? 'mock-token' : '');
    const sct = document.getElementById('set-sc-token').value.trim();
    const report = {};
    try {
      report.web_ping = await api.rawCall(url, wt, 'ping', {});
    } catch (e) {
      report.web_ping = { ok: false, error: String(e) };
    }
    if (sct || isMock) {
      try {
        report.shortcut_status = await api.rawCall(url, sct || 'mock-shortcut', 'shortcut_status', {});
      } catch (e) {
        report.shortcut_status = { ok: false, error: String(e) };
      }
    }
    out.textContent = JSON.stringify(report, null, 2);
  });

  document.getElementById('set-save-conn')?.addEventListener('click', () => {
    const url = document.getElementById('set-api-url').value.trim();
    const tok = document.getElementById('set-web-token').value.trim();
    if (!url || !tok) { ctx.toast('URLとトークンを入力してください'); return; }
    saveConnectionConfig({ apiUrl: url, token: tok });
    location.href = location.pathname;
  });

  document.getElementById('set-clear-conn')?.addEventListener('click', () => {
    clearConnectionConfig();
    location.href = location.pathname;
  });

  document.getElementById('set-add-cat')?.addEventListener('click', () => ctx.openCategoryModal());
  document.getElementById('set-add-preset')?.addEventListener('click', () => ctx.openPresetModal(null));
  document.querySelectorAll('[data-edit-pre]').forEach((b) => {
    b.addEventListener('click', () => {
      const p = presets.find((x) => x.preset_id === b.dataset.editPre);
      ctx.openPresetModal(p);
    });
  });
  document.getElementById('set-replay-q')?.addEventListener('click', () => ctx.replayOfflineQueue());
  document.getElementById('set-export-json')?.addEventListener('click', () => ctx.exportAllJson());

  // iPhone ショートカット設定アシスタント
  const copyText = async (text, okMsg) => {
    try {
      await navigator.clipboard.writeText(text);
      ctx.toast(okMsg);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        ctx.toast(okMsg);
      } catch {
        ctx.toast('コピーに失敗しました。手動で選択してコピーしてください');
      } finally {
        ta.remove();
      }
    }
  };

  const buildShortcutJson = () => {
    const action = document.getElementById('sc-action')?.value || 'shortcut_start_preset';
    const tokenVal = (document.getElementById('sc-token-gen')?.value || '').trim() || '<SHORTCUT_TOKEN>';
    const body = { token: tokenVal, action };
    if (action === 'shortcut_start_preset') {
      const presetId = document.getElementById('sc-preset')?.value || '';
      const conflictStrategy = document.getElementById('sc-conflict')?.value || 'pause_current';
      body.payload = { preset_id: presetId, conflict_strategy: conflictStrategy };
    } else {
      body.payload = {};
    }
    return JSON.stringify(body);
  };

  const refreshShortcutPreview = () => {
    const action = document.getElementById('sc-action')?.value || 'shortcut_start_preset';
    const optsEl = document.getElementById('sc-start-opts');
    if (optsEl) optsEl.classList.toggle('hidden', action !== 'shortcut_start_preset');
    const outEl = document.getElementById('sc-json-out');
    if (outEl) outEl.textContent = buildShortcutJson();
  };

  ['sc-action', 'sc-preset', 'sc-conflict', 'sc-token-gen'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('change', refreshShortcutPreview);
    el.addEventListener('input', refreshShortcutPreview);
  });
  refreshShortcutPreview();

  document.getElementById('sc-copy-url')?.addEventListener('click', () => {
    const url = (document.getElementById('set-api-url')?.value || '').trim() || conn.apiUrl || '';
    if (!url) { ctx.toast('GAS Web App URL が未設定です'); return; }
    copyText(url, 'GAS URL をコピーしました');
  });

  document.getElementById('sc-copy-json')?.addEventListener('click', () => {
    copyText(buildShortcutJson(), 'ショートカット用 JSON をコピーしました');
  });

  document.getElementById('sc-test-btn')?.addEventListener('click', async () => {
    const out = document.getElementById('sc-test-out');
    out.classList.remove('hidden');
    out.textContent = 'テスト中…';
    const url = (document.getElementById('set-api-url')?.value || '').trim() || (isMock ? 'mock://local' : '');
    const tok = (document.getElementById('sc-token-gen')?.value || '').trim()
      || (document.getElementById('set-sc-token')?.value || '').trim()
      || (isMock ? 'mock-shortcut' : '');
    if (!url || !tok) {
      out.textContent = JSON.stringify({ ok: false, error: 'GAS URL と SHORTCUT_TOKEN を入力してください。' }, null, 2);
      return;
    }
    try {
      const res = await api.rawCall(url, tok, 'shortcut_status', {});
      out.textContent = JSON.stringify(res, null, 2);
    } catch (e) {
      out.textContent = JSON.stringify({ ok: false, error: String(e) }, null, 2);
    }
  });
}
