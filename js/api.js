/**
 * CLEVA Activity Log - API Client, Offline Queue & OCC Conflict Guard
 *
 * - HTTPS POST / Content-Type: text/plain;charset=utf-8（CORSプリフライト＆GAS 302対策）
 * - URLクエリにトークンを絶対に含めない
 * - オフライン再送は FIFO 順次実行・request_id保持・base_version不一致で停止し競合解決を促す
 */

const CFG_KEY = 'cleva_connection_cfg_v1';
const QUEUE_KEY = 'cleva_offline_queue_v1';

export function genRequestId() {
  if (crypto && crypto.randomUUID) return `REQ-${crypto.randomUUID()}`;
  return `REQ-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function loadConnectionConfig() {
  try {
    const raw = localStorage.getItem(CFG_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveConnectionConfig(cfg) {
  localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
}

export function clearConnectionConfig() {
  localStorage.removeItem(CFG_KEY);
}

export function loadOfflineQueue() {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(q) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
}

export class ApiClient {
  constructor({ mockServer = null, onQueueChange = () => {}, onConflict = () => {} } = {}) {
    this.mockServer = mockServer;
    this.onQueueChange = onQueueChange;
    this.onConflict = onConflict;
    this.replaying = false;
  }

  getConfig() {
    if (this.mockServer) return { mode: 'mock', apiUrl: 'mock://local', token: 'mock-token' };
    return loadConnectionConfig();
  }

  isConfigured() {
    if (this.mockServer) return true;
    const c = loadConnectionConfig();
    return !!(c && c.apiUrl && c.token);
  }

  getQueue() {
    return loadOfflineQueue();
  }

  enqueue(action, payload, requestId) {
    const q = loadOfflineQueue();
    q.push({
      request_id: requestId || genRequestId(),
      action,
      payload,
      queued_at: new Date().toISOString()
    });
    saveOfflineQueue(q);
    this.onQueueChange(q);
    return q;
  }

  dropQueueItem(requestId) {
    const q = loadOfflineQueue().filter((x) => x.request_id !== requestId);
    saveOfflineQueue(q);
    this.onQueueChange(q);
    return q;
  }

  clearQueue() {
    saveOfflineQueue([]);
    this.onQueueChange([]);
  }

  /** 直接送信（オフラインキューに入れない・pingや疎通診断用） */
  async rawCall(apiUrl, token, action, payload = {}, requestId = genRequestId()) {
    if (this.mockServer && apiUrl === 'mock://local') {
      return this.mockServer.handle(action, payload, requestId, action.startsWith('shortcut_') && token === 'mock-shortcut' ? 'shortcut' : 'web');
    }
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ token, action, request_id: requestId, payload }),
      redirect: 'follow'
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    return data;
  }

  /** 通常API呼び出し（書き込み失敗・通信断時はキュー保持し、成功と誤表示しない） */
  async call(action, payload = {}, { queueOnOffline = false, requestId = genRequestId() } = {}) {
    const cfg = this.getConfig();
    if (!cfg) {
      return { ok: false, error: { code: 'NOT_CONFIGURED', message: 'API接続設定が未完了です。' } };
    }
    try {
      if (this.mockServer) {
        return await this.mockServer.handle(action, payload, requestId, 'web');
      }
      const res = await this.rawCall(cfg.apiUrl, cfg.token, action, payload, requestId);
      if (!res.ok && res.error && (res.error.code === 'STALE_VERSION_CONFLICT' || res.error.code === 'CONFLICT_ACTIVE_SESSION')) {
        this.onConflict({ item: { request_id: requestId, action, payload }, error: res.error, fromQueue: false });
      }
      return res;
    } catch (netErr) {
      if (queueOnOffline) {
        this.enqueue(action, payload, requestId);
        return {
          ok: false,
          queued: true,
          request_id: requestId,
          error: { code: 'NETWORK_OFFLINE', message: '通信に失敗したため未同期キューに保存しました。接続回復後に再送してください。' }
        };
      }
      return {
        ok: false,
        queued: false,
        error: { code: 'NETWORK_ERROR', message: `通信エラー: ${netErr.message || netErr}` }
      };
    }
  }

  /** 未同期キューを FIFO で順次再送（OCC 競合・同時計測競合が出たら即一時停止してダイアログ通知） */
  async replayQueue(onItemSuccess = () => {}) {
    if (this.replaying) return { skipped: true };
    const cfg = this.getConfig();
    if (!cfg) return { skipped: true };

    this.replaying = true;
    let processed = 0;
    try {
      while (true) {
        const q = loadOfflineQueue();
        if (q.length === 0) break;
        const head = q[0];
        let res;
        try {
          res = this.mockServer
            ? await this.mockServer.handle(head.action, head.payload, head.request_id, 'web')
            : await this.rawCall(cfg.apiUrl, cfg.token, head.action, head.payload, head.request_id);
        } catch (netErr) {
          return { ok: false, stoppedReason: 'NETWORK_ERROR', processed, message: netErr.message };
        }

        if (res.ok) {
          this.dropQueueItem(head.request_id);
          processed += 1;
          onItemSuccess(res, head);
          continue;
        }

        const code = res.error && res.error.code;
        if (code === 'STALE_VERSION_CONFLICT' || code === 'CONFLICT_ACTIVE_SESSION') {
          this.onConflict({ item: head, error: res.error, fromQueue: true });
          return { ok: false, stoppedReason: code, processed, conflictItem: head, error: res.error };
        }

        // その他のサーバーエラーも黙って破棄せず停止
        return { ok: false, stoppedReason: code || 'SERVER_ERROR', processed, message: res.error?.message || '再送エラー' };
      }
      return { ok: true, processed };
    } finally {
      this.replaying = false;
    }
  }
}
