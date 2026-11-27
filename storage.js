// 本地保存：练习记录和书写草稿，都只存在这台设备的浏览器里（localStorage）。
// 读写都包在 try/catch 里：浏览器不允许保存时（比如某些无痕模式），页面照样能用。

const Store = (() => {
  const RECORDS_KEY = "sedona.records.v1";
  const HARVESTS_KEY = "sedona.harvests.v1";
  const DRAFT_KEY = "sedona.draft.v1";

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  function remove(key) {
    try { localStorage.removeItem(key); } catch (e) { /* 忽略 */ }
  }

  // 每条记录的唯一编号
  function newId() {
    if (window.crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
    return "r-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  // ---- 练习记录 ----
  // 一条记录的样子：
  // { id, startedAt, endedAt, emotion, startScore, endScore, rounds, wants: [], event, feeling }

  function getRecords() {
    const list = read(RECORDS_KEY, []);
    return Array.isArray(list) ? list : [];
  }

  function addRecord(data) {
    const record = Object.assign({ id: newId() }, data);
    const list = getRecords();
    list.push(record);
    return write(RECORDS_KEY, list) ? record : null;
  }

  function deleteRecord(id) {
    const ok = write(RECORDS_KEY, getRecords().filter((r) => r.id !== id));
    // 收获里对这条记录的关联也一并去掉
    if (ok) {
      const harvests = getHarvests();
      let changed = false;
      harvests.forEach((h) => {
        if (h.linkedIds.includes(id)) {
          h.linkedIds = h.linkedIds.filter((x) => x !== id);
          changed = true;
        }
      });
      if (changed) write(HARVESTS_KEY, harvests);
    }
    return ok;
  }

  // ---- 收获 ----
  // 一条收获的样子：
  // { id, createdAt, updatedAt, change（生活里的转变）, eventChange（困扰的事后来的变化）, linkedIds: [练习记录编号] }

  function getHarvests() {
    const list = read(HARVESTS_KEY, []);
    if (!Array.isArray(list)) return [];
    list.forEach((h) => { if (!Array.isArray(h.linkedIds)) h.linkedIds = []; });
    return list;
  }

  // 新建或修改一条收获（有 id 就是修改）
  function saveHarvest(data) {
    const list = getHarvests();
    const now = new Date().toISOString();
    let harvest;
    if (data.id) {
      harvest = list.find((h) => h.id === data.id);
      if (!harvest) return null;
      harvest.change = data.change;
      harvest.eventChange = data.eventChange;
      harvest.linkedIds = data.linkedIds.slice();
      harvest.updatedAt = now;
    } else {
      harvest = {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        change: data.change,
        eventChange: data.eventChange,
        linkedIds: data.linkedIds.slice()
      };
      list.push(harvest);
    }
    return write(HARVESTS_KEY, list) ? harvest : null;
  }

  function deleteHarvest(id) {
    return write(HARVESTS_KEY, getHarvests().filter((h) => h.id !== id));
  }

  // 清除所有记录和收获，也一并清除未完成的草稿
  function clearAll() {
    remove(RECORDS_KEY);
    remove(HARVESTS_KEY);
    remove(DRAFT_KEY);
  }

  // ---- 书写草稿 ----

  function getDraft() {
    const d = read(DRAFT_KEY, null);
    if (!d || typeof d !== "object") return { event: "", feeling: "" };
    return { event: String(d.event || ""), feeling: String(d.feeling || "") };
  }

  function saveDraft(draft) {
    if (!draft.event && !draft.feeling) {
      remove(DRAFT_KEY);
      return true;
    }
    return write(DRAFT_KEY, {
      event: draft.event,
      feeling: draft.feeling,
      updatedAt: new Date().toISOString()
    });
  }

  function clearDraft() {
    remove(DRAFT_KEY);
  }

  // ---- 备份与恢复 ----

  function exportData() {
    return {
      app: "sedona-release",
      version: 2,
      exportedAt: new Date().toISOString(),
      records: getRecords(),
      harvests: getHarvests()
    };
  }

  // 检查导入的一条收获
  function cleanHarvest(h) {
    if (!h || typeof h !== "object" || typeof h.id !== "string" || !h.id) return null;
    if (isNaN(Date.parse(h.createdAt))) return null;
    return {
      id: h.id.slice(0, 80),
      createdAt: h.createdAt,
      updatedAt: isNaN(Date.parse(h.updatedAt)) ? h.createdAt : h.updatedAt,
      change: String(h.change || "").slice(0, 20000),
      eventChange: String(h.eventChange || "").slice(0, 20000),
      linkedIds: Array.isArray(h.linkedIds) ? h.linkedIds.filter((x) => typeof x === "string").slice(0, 200) : []
    };
  }

  // 检查导入的一条记录，只保留认识的字段
  function clean(r) {
    if (!r || typeof r !== "object" || typeof r.id !== "string" || !r.id) return null;
    if (isNaN(Date.parse(r.endedAt))) return null;
    const score = (v) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(10, Math.max(0, Math.round(n))) : null;
    };
    return {
      id: r.id.slice(0, 80),
      startedAt: isNaN(Date.parse(r.startedAt)) ? r.endedAt : r.startedAt,
      endedAt: r.endedAt,
      emotion: String(r.emotion || "").slice(0, 40),
      startScore: score(r.startScore),
      endScore: score(r.endScore),
      rounds: Math.max(1, parseInt(r.rounds, 10) || 1),
      wants: Array.isArray(r.wants) ? r.wants.map(String).slice(0, 20) : [],
      event: String(r.event || "").slice(0, 20000),
      feeling: String(r.feeling || "").slice(0, 20000)
    };
  }

  // 把导入的内容合并进已有列表：编号相同的不会重复添加
  function mergeInto(key, existing, incoming, cleaner) {
    const ids = new Set(existing.map((x) => x.id));
    let added = 0;
    incoming.forEach((item) => {
      const c = cleaner(item);
      if (c && !ids.has(c.id)) {
        existing.push(c);
        ids.add(c.id);
        added += 1;
      }
    });
    if (added && !write(key, existing)) throw new Error("save");
    return { added: added, skipped: incoming.length - added };
  }

  // 支持旧版备份（只有记录）和新版备份（记录 + 收获）
  function importData(data) {
    const records = Array.isArray(data) ? data : (data && Array.isArray(data.records) ? data.records : null);
    if (!records) throw new Error("format");
    const harvests = data && Array.isArray(data.harvests) ? data.harvests : [];
    const r = mergeInto(RECORDS_KEY, getRecords(), records, clean);
    const h = mergeInto(HARVESTS_KEY, getHarvests(), harvests, cleanHarvest);
    return { records: r, harvests: h };
  }

  return {
    getRecords, addRecord, deleteRecord, clearAll,
    getHarvests, saveHarvest, deleteHarvest,
    getDraft, saveDraft, clearDraft,
    exportData, importData
  };
})();
