/**
 * CLEVA Activity Log - Client State Store
 */
const SEEN_UNLOCKS_KEY = 'cleva_seen_unlock_keys_v1';

export class Store {
  constructor() {
    this.data = null;
    this.route = 'home';
    this.listeners = new Set();
    this.lastError = '';
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) fn(this);
  }

  setData(bootstrap) {
    this.data = bootstrap;
    this.lastError = '';
    this.emit();
  }

  setRoute(route) {
    this.route = route;
    if (route === 'achievements' && this.data) {
      this.markAllUnlocksSeen();
    }
    this.emit();
  }

  setError(msg) {
    this.lastError = msg || '';
    this.emit();
  }

  getActiveSession() {
    if (!this.data) return null;
    return (this.data.sessions || []).find((s) => s.state === 'running' || s.state === 'paused') || null;
  }

  getSessionIntervals(sessionId) {
    if (!this.data) return [];
    return (this.data.intervals || []).filter((iv) => iv.session_id === sessionId);
  }

  getCategoryMap() {
    return new Map((this.data?.categories || []).map((c) => [c.category_id, c]));
  }

  getProjectMap() {
    return new Map((this.data?.projects || []).map((p) => [p.project_id, p]));
  }

  getSeenUnlockKeys() {
    try {
      return new Set(JSON.parse(localStorage.getItem(SEEN_UNLOCKS_KEY) || '[]'));
    } catch {
      return new Set();
    }
  }

  hasUnreadUnlocks() {
    if (!this.data) return false;
    const seen = this.getSeenUnlockKeys();
    return (this.data.achievement_unlocks || []).some((u) => u.status === 'active' && !seen.has(u.unlock_key));
  }

  markAllUnlocksSeen() {
    if (!this.data) return;
    const activeKeys = (this.data.achievement_unlocks || []).filter((u) => u.status === 'active').map((u) => u.unlock_key);
    localStorage.setItem(SEEN_UNLOCKS_KEY, JSON.stringify(activeKeys));
  }

  getPastOutcomePairs() {
    const map = new Map();
    for (const o of this.data?.outcomes || []) {
      if (!o.metric || !o.unit) continue;
      const k = `${o.metric}|||${o.unit}`;
      if (!map.has(k)) map.set(k, { metric: o.metric, unit: o.unit });
    }
    for (const p of this.data?.presets || []) {
      if (!p.default_metric || !p.default_unit) continue;
      const k = `${p.default_metric}|||${p.default_unit}`;
      if (!map.has(k)) map.set(k, { metric: p.default_metric, unit: p.default_unit });
    }
    return Array.from(map.values());
  }
}
