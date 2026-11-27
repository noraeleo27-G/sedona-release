// 历史、日历、记录详情、收获、备份与隐私

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

const hist = {
  month: null,       // 日历当前显示的月份（当月 1 号）
  selectedDay: null, // 日历上选中的日期，比如 "2026-11-26"
  view: null,        // 当前页面，比如 { name: "record", id: "..." }
  stack: [],         // 之前看过的页面，用来"返回"
  editLinks: []      // 写收获时预先选好的练习记录
};

function pad(n) {
  return String(n).padStart(2, "0");
}
function dayKey(d) {
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
function fmtDay(d) {
  return (d.getMonth() + 1) + "月" + d.getDate() + "日 · 周" + WEEKDAYS[d.getDay()];
}
function fmtFull(d) {
  return d.getFullYear() + "年" + (d.getMonth() + 1) + "月" + d.getDate() + "日 周" +
    WEEKDAYS[d.getDay()] + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
}
function fmtTime(d) {
  return pad(d.getHours()) + ":" + pad(d.getMinutes());
}

// 小工具：创建元素（文字一律用 textContent，避免把写下的内容当成 HTML）
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function sortedRecords() {
  return Store.getRecords()
    .slice()
    .sort((a, b) => Date.parse(b.endedAt) - Date.parse(a.endedAt));
}
function sortedHarvests() {
  return Store.getHarvests()
    .slice()
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}
function findRecord(id) {
  return Store.getRecords().find((r) => r.id === id);
}
function findHarvest(id) {
  return Store.getHarvests().find((h) => h.id === id);
}

// ================= 首页 =================

// 首页的日期，以及"这一周的涟漪"：练习过的日子是一圈灰绿色涟漪，今天是原木色
function renderHome() {
  const now = new Date();
  $("#home-date").textContent = (now.getMonth() + 1) + "月" + now.getDate() + "日 · 周" + WEEKDAYS[now.getDay()];

  const todayIndex = (now.getDay() + 6) % 7; // 周一是 0
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - todayIndex);
  const perDay = {};
  let count = 0;
  Store.getRecords().forEach((r) => {
    const d = new Date(r.endedAt);
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const diff = Math.round((day - monday) / 86400000);
    if (diff >= 0 && diff < 7) {
      perDay[diff] = (perDay[diff] || 0) + 1;
      count += 1;
    }
  });

  const box = $("#week-days");
  box.textContent = "";
  ["一", "二", "三", "四", "五", "六", "日"].forEach((name, i) => {
    const day = el("div", "day");
    const dot = el("span", "dot");
    if (perDay[i]) dot.classList.add("on");
    if (i === todayIndex) dot.classList.add("today");
    day.appendChild(dot);
    day.appendChild(document.createTextNode(name));
    day.setAttribute("aria-label", "周" + name + (perDay[i] ? "，" + perDay[i] + " 次练习" : ""));
    box.appendChild(day);
  });
  $("#week-count").textContent = count ? count + " 次练习" : "还没有涟漪，也没关系";
}

// ================= 页面切换与"返回" =================

// 从开始页/结束页进入：重新开始一条浏览路径
function openRoot(view) {
  hist.stack = [];
  hist.view = view;
  render(view);
}
// 进入下一层页面，记住当前页面以便返回
function go(view) {
  if (hist.view) {
    hist.stack.push(hist.view);
  } else {
    // 从首页或结束页进来：记住那一页，返回时回到那里
    const active = document.querySelector(".screen.active");
    hist.stack.push({ name: "plain", screen: active ? active.id.replace("screen-", "") : "start" });
  }
  hist.view = view;
  render(view);
}
// 返回上一页；没有上一页就回到开始页
function back() {
  const prev = hist.stack.pop();
  if (!prev) {
    hist.view = null;
    show("start");
    return;
  }
  hist.view = prev;
  render(prev);
}

function render(view) {
  switch (view.name) {
    case "plain": show(view.screen); break;
    case "settings": SoundUI.sync(); show("settings"); break;
    case "history": renderHistory(); show("history"); break;
    case "record": renderRecord(view.id); break;
    case "harvests": renderHarvestList(); show("harvests"); break;
    case "harvest": renderHarvest(view.id); break;
    case "harvest-edit": renderHarvestEdit(view.id); break;
    case "backup":
      setBackupMsg("");
      $("#clear-confirm").hidden = true;
      show("backup");
      break;
  }
}

// ================= 卡片 =================

function scoreText(r) {
  const a = r.startScore == null ? "–" : r.startScore;
  const b = r.endScore == null ? "–" : r.endScore;
  return a + " → " + b;
}

// 一条练习记录的小卡片
function recordCard(r, withDate, fullSnippet) {
  const d = new Date(r.endedAt);
  const card = el("button", "rec-card");
  card.type = "button";
  card.addEventListener("click", () => go({ name: "record", id: r.id }));

  const top = el("span", "rec-top");
  top.appendChild(el("span", "rec-time", withDate ? fmtDay(d) + " " + fmtTime(d) : fmtTime(d)));
  top.appendChild(el("span", "rec-score", scoreText(r)));
  card.appendChild(top);

  card.appendChild(el("span", "rec-emotion", r.emotion ? "「" + r.emotion + "」" : "（没有写感受）"));
  if (r.event) card.appendChild(el("span", "rec-snippet" + (fullSnippet ? " full" : ""), r.event));
  return card;
}

// 一份收获的小卡片
function harvestCard(h, withDate) {
  const d = new Date(h.createdAt);
  const card = el("button", "rec-card harvest-card");
  card.type = "button";
  card.addEventListener("click", () => go({ name: "harvest", id: h.id }));

  const top = el("span", "rec-top");
  top.appendChild(el("span", "rec-time", withDate ? fmtDay(d) + " " + fmtTime(d) : fmtTime(d)));
  const links = h.linkedIds.filter((id) => findRecord(id)).length;
  top.appendChild(el("span", "harvest-tag", links ? "关联 " + links + " 次练习" : "收获"));
  card.appendChild(top);

  if (h.change) card.appendChild(el("span", "rec-snippet", h.change));
  if (h.eventChange) card.appendChild(el("span", "rec-snippet soft", h.eventChange));
  return card;
}

// ================= 历史页与日历 =================

function openHistory() {
  if (!hist.month) {
    const now = new Date();
    hist.month = new Date(now.getFullYear(), now.getMonth(), 1);
  }
  openRoot({ name: "history" });
}

function renderHistory() {
  if (!hist.month) {
    const now = new Date();
    hist.month = new Date(now.getFullYear(), now.getMonth(), 1);
  }
  const records = sortedRecords();
  const harvests = sortedHarvests();
  renderCalendar(records, harvests);
  renderDayPanel(records, harvests);
  renderList(records);
}

function renderCalendar(records, harvests) {
  const y = hist.month.getFullYear();
  const m = hist.month.getMonth();
  $("#cal-title").textContent = y + "年" + (m + 1) + "月";

  // 统计每天的练习和收获
  const practice = {};
  const harvest = {};
  records.forEach((r) => {
    const k = dayKey(new Date(r.endedAt));
    practice[k] = (practice[k] || 0) + 1;
  });
  harvests.forEach((h) => {
    const k = dayKey(new Date(h.createdAt));
    harvest[k] = (harvest[k] || 0) + 1;
  });

  const grid = $("#cal-grid");
  grid.textContent = "";
  const offset = (new Date(y, m, 1).getDay() + 6) % 7; // 周一开头
  for (let i = 0; i < offset; i++) grid.appendChild(el("span", "cal-blank"));

  const today = dayKey(new Date());
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  for (let day = 1; day <= daysInMonth; day++) {
    const key = dayKey(new Date(y, m, day));
    const btn = el("button", "cal-day");
    btn.type = "button";
    btn.appendChild(el("span", "cal-num", String(day)));

    const p = practice[key] || 0;
    const h = harvest[key] || 0;
    if (p || h) {
      const dots = el("span", "cal-dots");
      if (p) dots.appendChild(el("span", "cal-dot"));
      if (h) dots.appendChild(el("span", "cal-dot harvest"));
      btn.appendChild(dots);
    }
    if (key === today) btn.classList.add("today");
    if (key === hist.selectedDay) btn.classList.add("selected");

    let label = (m + 1) + "月" + day + "日";
    if (p) label += "，" + p + " 次练习";
    if (h) label += "，" + h + " 份收获";
    btn.setAttribute("aria-label", label);

    btn.addEventListener("click", () => {
      hist.selectedDay = hist.selectedDay === key ? null : key;
      renderHistory();
    });
    grid.appendChild(btn);
  }
}

function renderDayPanel(records, harvests) {
  const panel = $("#day-panel");
  if (!hist.selectedDay) {
    panel.hidden = true;
    return;
  }
  const parts = hist.selectedDay.split("-").map(Number);
  $("#day-title").textContent = fmtDay(new Date(parts[0], parts[1] - 1, parts[2]));

  const box = $("#day-list");
  box.textContent = "";
  const dayRecords = records.filter((r) => dayKey(new Date(r.endedAt)) === hist.selectedDay).reverse();
  const dayHarvests = harvests.filter((h) => dayKey(new Date(h.createdAt)) === hist.selectedDay).reverse();

  if (!dayRecords.length && !dayHarvests.length) {
    box.appendChild(el("p", "hint", "这一天没有练习，也没有收获。"));
  }
  if (dayRecords.length) {
    box.appendChild(el("p", "sub-label", "练习"));
    const list = el("div", "record-list");
    dayRecords.forEach((r) => list.appendChild(recordCard(r, false, true)));
    box.appendChild(list);
  }
  if (dayHarvests.length) {
    box.appendChild(el("p", "sub-label", "收获"));
    const list = el("div", "record-list");
    dayHarvests.forEach((h) => list.appendChild(harvestCard(h, false)));
    box.appendChild(list);
  }
  panel.hidden = false;
}

function renderList(records) {
  const list = $("#record-list");
  list.textContent = "";
  $("#history-empty").hidden = records.length > 0;
  records.forEach((r) => list.appendChild(recordCard(r, true, false)));
}

// ================= 练习记录详情 =================

function field(label, value, isWriting) {
  const wrap = el("div", "field");
  wrap.appendChild(el("div", "field-label", label));
  wrap.appendChild(el("div", "field-value" + (isWriting ? " writing" : ""), value));
  return wrap;
}

function renderRecord(id) {
  const r = findRecord(id);
  if (!r) {
    back();
    return;
  }
  const box = $("#record-detail");
  box.textContent = "";

  box.appendChild(el("h2", "rec-date", fmtFull(new Date(r.endedAt))));
  box.appendChild(field("释放的感受", r.emotion ? "「" + r.emotion + "」" : "（没有写）"));

  // 强度变化：沿用结束页的样式
  const compare = el("div", "compare");
  [["开始时", r.startScore, ""], ["结束时", r.endScore, " now"]].forEach(([label, score, extra]) => {
    const item = el("div", "compare-item");
    item.appendChild(el("span", "compare-label", label));
    item.appendChild(el("span", "compare-num", score == null ? "–" : String(score)));
    const bar = el("div", "bar");
    const fill = el("div", "bar-fill" + extra);
    fill.style.width = (score || 0) * 10 + "%";
    bar.appendChild(fill);
    item.appendChild(bar);
    compare.appendChild(item);
  });
  const strength = el("div", "field");
  strength.appendChild(el("div", "field-label", "强度变化"));
  strength.appendChild(compare);
  box.appendChild(strength);

  box.appendChild(field("轮数", r.rounds + " 轮"));
  if (r.wants && r.wants.length) box.appendChild(field("感受背后的想要", r.wants.join("、")));
  box.appendChild(field("事情是这样的……", r.event || "（没有写）", true));
  box.appendChild(field("我心里的感觉是……", r.feeling || "（没有写）", true));

  // 后来的转变：关联到这次练习的收获
  const linked = sortedHarvests().filter((h) => h.linkedIds.includes(id)).reverse();
  const list = $("#record-harvests");
  list.textContent = "";
  linked.forEach((h) => list.appendChild(harvestCard(h, true)));
  $("#record-later").classList.toggle("empty", linked.length === 0);

  $("#rec-delete-confirm").hidden = true;
  show("record");
}

// ================= 收获 =================

function renderHarvestList() {
  const harvests = sortedHarvests();
  const list = $("#harvest-list");
  list.textContent = "";
  $("#harvests-empty").hidden = harvests.length > 0;
  harvests.forEach((h) => list.appendChild(harvestCard(h, true)));
}

function renderHarvest(id) {
  const h = findHarvest(id);
  if (!h) {
    back();
    return;
  }
  const box = $("#harvest-detail");
  box.textContent = "";

  box.appendChild(el("p", "harvest-kicker", "收获"));
  box.appendChild(el("h2", "rec-date", fmtFull(new Date(h.createdAt))));
  if (h.updatedAt && h.updatedAt !== h.createdAt) {
    box.appendChild(el("p", "hint", "修改于 " + fmtFull(new Date(h.updatedAt))));
  }
  box.appendChild(field("从释放以后，生活里发生的转变", h.change || "（没有写）", true));
  box.appendChild(field("原本困扰我的事，后来怎么样了", h.eventChange || "（没有写）", true));

  const records = h.linkedIds.map(findRecord).filter(Boolean)
    .sort((a, b) => Date.parse(b.endedAt) - Date.parse(a.endedAt));
  const wrap = el("div", "field");
  wrap.appendChild(el("div", "field-label", "关联的练习"));
  if (records.length) {
    const list = el("div", "record-list");
    records.forEach((r) => list.appendChild(recordCard(r, true, false)));
    wrap.appendChild(list);
  } else {
    wrap.appendChild(el("div", "field-value hint", "没有关联练习"));
  }
  box.appendChild(wrap);

  $("#harvest-delete-confirm").hidden = true;
  show("harvest");
}

// 写下 / 编辑收获
function renderHarvestEdit(id) {
  const h = id ? findHarvest(id) : null;
  if (id && !h) {
    back();
    return;
  }
  $("#harvest-edit-title").textContent = h ? "编辑收获" : "写下收获";
  $("#harvest-change").value = h ? h.change : "";
  $("#harvest-event").value = h ? h.eventChange : "";
  $("#harvest-error").hidden = true;

  const selected = new Set(h ? h.linkedIds : hist.editLinks);
  const records = sortedRecords();
  const list = $("#pick-list");
  list.textContent = "";
  $("#pick-empty").hidden = records.length > 0;

  records.forEach((r) => {
    const d = new Date(r.endedAt);
    const item = el("label", "pick");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.value = r.id;
    box.checked = selected.has(r.id);
    item.classList.toggle("checked", box.checked);
    box.addEventListener("change", () => item.classList.toggle("checked", box.checked));
    item.appendChild(box);

    const text = el("span", "pick-text");
    const top = el("span", "rec-top");
    top.appendChild(el("span", "rec-time", fmtDay(d) + " " + fmtTime(d)));
    top.appendChild(el("span", "rec-score", scoreText(r)));
    text.appendChild(top);
    text.appendChild(el("span", "rec-emotion", r.emotion ? "「" + r.emotion + "」" : "（没有写感受）"));
    if (r.event) text.appendChild(el("span", "rec-snippet", r.event));
    item.appendChild(text);
    list.appendChild(item);
  });

  show("harvest-edit");
  [$("#harvest-change"), $("#harvest-event")].forEach(autoGrow);
}

[$("#harvest-change"), $("#harvest-event")].forEach((t) => {
  t.addEventListener("input", () => {
    autoGrow(t);
    $("#harvest-error").hidden = true;
  });
});

function saveHarvestFromForm() {
  const change = $("#harvest-change").value.trim();
  const eventChange = $("#harvest-event").value.trim();
  if (!change && !eventChange) {
    $("#harvest-error").textContent = "写下一点点就可以保存。";
    $("#harvest-error").hidden = false;
    return;
  }
  const linkedIds = Array.from($$("#pick-list input:checked")).map((b) => b.value);
  const saved = Store.saveHarvest({
    id: hist.view.id || null,
    change: change,
    eventChange: eventChange,
    linkedIds: linkedIds
  });
  if (!saved) {
    $("#harvest-error").textContent = "这台设备暂时没办法保存，可以稍后再试。";
    $("#harvest-error").hidden = false;
    return;
  }
  // 新写的收获：回到原来的页面（它会出现在那里）；编辑：回到这份收获
  back();
}

// ================= 备份与隐私 =================

function setBackupMsg(text) {
  $("#backup-msg").textContent = text;
}

function exportRecords() {
  const data = Store.exportData();
  if (!data.records.length && !data.harvests.length) {
    setBackupMsg("目前还没有记录或收获可以导出。");
    return;
  }
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "释放练习备份-" + dayKey(new Date()) + ".json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setBackupMsg("已导出 " + data.records.length + " 条记录、" + data.harvests.length +
    " 份收获。请把这个文件保存在你自己的设备里。");
}

$("#import-file").addEventListener("change", (event) => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const res = Store.importData(JSON.parse(String(reader.result)));
      const added = res.records.added + res.harvests.added;
      const skipped = res.records.skipped + res.harvests.skipped;
      let text = added
        ? "已恢复 " + res.records.added + " 条记录、" + res.harvests.added + " 份收获。"
        : "没有新的内容需要恢复。";
      if (skipped) text += "有 " + skipped + " 项已经存在或无法识别，没有重复添加。";
      setBackupMsg(text);
    } catch (e) {
      setBackupMsg("这个文件好像不是练习记录的备份，没有导入任何内容。");
    }
    event.target.value = "";
  };
  reader.onerror = () => {
    setBackupMsg("没能读取这个文件，可以再试一次。");
    event.target.value = "";
  };
  reader.readAsText(file);
});

// ================= 按钮动作 =================

Object.assign(actions, {
  history() {
    openHistory();
  },
  harvests() {
    openRoot({ name: "harvests" });
  },
  "harvests-from-history"() {
    go({ name: "harvests" });
  },
  settings() {
    go({ name: "settings" });
  },
  back() {
    back();
  },
  "cal-prev"() {
    hist.month = new Date(hist.month.getFullYear(), hist.month.getMonth() - 1, 1);
    renderHistory();
  },
  "cal-next"() {
    hist.month = new Date(hist.month.getFullYear(), hist.month.getMonth() + 1, 1);
    renderHistory();
  },
  "rec-delete-ask"() {
    $("#rec-delete-confirm").hidden = false;
  },
  "rec-delete-cancel"() {
    $("#rec-delete-confirm").hidden = true;
  },
  "rec-delete-do"() {
    Store.deleteRecord(hist.view.id);
    back();
  },
  "harvest-new"() {
    hist.editLinks = [];
    go({ name: "harvest-edit", id: null });
  },
  "harvest-for-record"() {
    hist.editLinks = [hist.view.id];
    go({ name: "harvest-edit", id: null });
  },
  "harvest-edit"() {
    go({ name: "harvest-edit", id: hist.view.id });
  },
  "harvest-save"() {
    saveHarvestFromForm();
  },
  "harvest-delete-ask"() {
    $("#harvest-delete-confirm").hidden = false;
  },
  "harvest-delete-cancel"() {
    $("#harvest-delete-confirm").hidden = true;
  },
  "harvest-delete-do"() {
    Store.deleteHarvest(hist.view.id);
    back();
  },
  "open-backup"() {
    go({ name: "backup" });
  },
  export() {
    exportRecords();
  },
  "clear-ask"() {
    const n = Store.getRecords().length;
    const h = Store.getHarvests().length;
    $("#clear-confirm-text").textContent =
      "这会删除全部 " + n + " 条练习记录、" + h + " 份收获，以及还没完成的书写草稿。删除后就找不回来了。确定要清除吗？";
    $("#clear-confirm").hidden = false;
  },
  "clear-cancel"() {
    $("#clear-confirm").hidden = true;
  },
  "clear-do"() {
    Store.clearAll();
    clearJournal();
    hist.selectedDay = null;
    $("#clear-confirm").hidden = true;
    setBackupMsg("所有记录和收获都已清除。");
  }
});

// 打开页面时先画好首页
renderHome();
