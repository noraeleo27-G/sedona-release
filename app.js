// 圣多纳释放练习：页面流程控制 + 书写区

// 可选的情绪词和身体部位
const EMOTIONS = [
  "焦虑", "担心", "害怕", "紧张", "不安", "生气", "烦躁", "委屈", "难过",
  "失落", "孤独", "内疚", "羞愧", "无力", "疲惫", "失望", "嫉妒", "压力"
];
const BODY_PARTS = [
  "头部", "额头", "喉咙", "肩膀", "胸口", "心口", "胃部", "腹部", "背部", "手", "全身", "说不清"
];

// 问题的不同说法，每次随机选一个。
// s 是问句里的主语：释放感受时是"这个感受"/"它"，
// 释放"想要"时是"这个「想要控制」的感觉"这样的说法。
const Q3_VARIANTS = [
  (s) => "你可以允许" + s.full + "在这里吗？",
  (s) => "你能允许" + s.full + "在这里吗？"
];
// 释放"想要"时额外加入"欢迎"的说法
const Q3_WANT_EXTRA = [
  (s) => "你能欢迎" + s.full + "吗？",
  (s) => "你可以欢迎" + s.full + "吗？"
];
const Q4_VARIANTS = [
  (s) => "你能允许" + s.short + "离开吗？",
  (s) => "你可以允许" + s.short + "离开吗？",
  (s) => "你能" + s.letGo + "吗？"
];
const Q5_TEXT = (s) => "你愿意" + s.letGo + "吗？";

// 显示书写区的页面（练习过程中的每一步）
const PRACTICE_SCREENS = ["1", "2", "3", "4", "5", "6", "7", "want"];

// 本次练习的状态（练习中只在页面里；结束时才保存成一条记录）
const state = {
  emotion: "",
  startScore: 5,
  currentScore: 5,
  round: 1,
  phase: "feeling", // "feeling" 释放感受；"want" 释放感受背后的想要
  want: "",
  wants: [],        // 这次练习里选过的"想要"
  startedAt: null
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

// 当前问句里用的主语
function subject() {
  if (state.phase === "want") {
    const name = "这个「" + state.want + "」的感觉";
    return { full: name, short: name, letGo: "让" + name + "随它去" };
  }
  return { full: "这个感受", short: "它", letGo: "随它去" };
}

// 切换到某一屏
function show(id) {
  $$(".screen").forEach((s) => s.classList.remove("active"));
  $("#screen-" + id).classList.add("active");
  window.scrollTo(0, 0);

  // 书写区只在练习过程中出现
  const inPractice = PRACTICE_SCREENS.includes(id);
  journal.hidden = !inPractice;
  if (!inPractice) setJournalOpen(false);

  // 首页有自己的大标题，其他页面用顶部的小标题
  document.body.classList.toggle("is-home", id === "start");
  document.body.classList.toggle("in-practice", inPractice);
  // 回到首页、练习或结束页时，历史页的"返回"路径重新开始
  if ((id === "start" || id === "end" || inPractice) && typeof hist !== "undefined") {
    hist.view = null;
    hist.stack = [];
  }
  if (id === "start" && typeof renderHome === "function") renderHome();
  renderSteps(id, inPractice);

  const progress = $("#progress");
  const step = Number(id);
  if (state.phase === "want" && step >= 3 && step <= 6) {
    progress.textContent = "第 " + state.round + " 轮 · 释放「" + state.want + "」 · " + (step - 2) + " / 4";
  } else if (step >= 1 && step <= 7) {
    progress.textContent = "第 " + state.round + " 轮 · 第 " + step + " / 7 步";
  } else if (id === "want") {
    progress.textContent = "第 " + state.round + " 轮";
  } else {
    progress.textContent = "";
  }

  const s = subject();
  if (id === "3") {
    const variants = state.phase === "want" ? Q3_VARIANTS.concat(Q3_WANT_EXTRA) : Q3_VARIANTS;
    $("#q3-text").textContent = pick(variants)(s);
  }
  if (id === "4") $("#q4-text").textContent = pick(Q4_VARIANTS)(s);
  if (id === "5") $("#q5-text").textContent = Q5_TEXT(s);
}

// 练习进度：七颗小圆点，当前这一步是一圈轻轻扩散的涟漪
function renderSteps(id, inPractice) {
  const box = $("#steps");
  box.hidden = !inPractice;
  if (!inPractice) return;
  if (!box.children.length) {
    for (let i = 1; i <= 7; i++) box.appendChild(document.createElement("span"));
  }
  const current = id === "want" ? 6.5 : Number(id);
  Array.from(box.children).forEach((dot, i) => {
    const n = i + 1;
    dot.className = n < current ? "done" : n === current ? "current" : "";
  });
}

// 轻触时，从手指的位置泛起一圈涟漪（"减少动态效果"打开时不显示）
const calmMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const RIPPLE_TARGETS = ".btn, .chip, .rec-card, .tile, .soft-btn, .journal-toggle, .cal-day, .pick, .hero, .back-btn, .soft-link, .sound-btn, .sound-type";
document.addEventListener("pointerdown", (event) => {
  if (calmMotion.matches) return;
  const target = event.target.closest(RIPPLE_TARGETS);
  if (!target) return;
  const rect = target.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 1.5;
  const ripple = document.createElement("span");
  ripple.className = "tap";
  ripple.style.width = ripple.style.height = size + "px";
  ripple.style.left = event.clientX - rect.left - size / 2 + "px";
  ripple.style.top = event.clientY - rect.top - size / 2 + "px";
  target.appendChild(ripple);
  setTimeout(() => ripple.remove(), 1000);
});

// 进入第 7 步重新打分，滑块从上一次的分数开始
function toRating() {
  state.phase = "feeling";
  setSlider("#rating2", "#rating2-value", state.currentScore);
  show("7");
}

// ================= 书写区 =================

const journal = $("#journal");
const journalToggle = $("#journal-toggle");
const journalBody = $("#journal-body");
const journalEvent = $("#journal-event");
const journalFeeling = $("#journal-feeling");
const journalSaved = $("#journal-saved");
let draftTimer = null;
let savedTimer = null;

function journalHasText() {
  return journalEvent.value.trim() !== "" || journalFeeling.value.trim() !== "";
}

function updateJournalSub() {
  const open = journal.classList.contains("open");
  let text;
  if (open) text = "写多写少都可以，点这里收起";
  else if (journalHasText()) text = "已经写下一些，随时可以补写";
  else text = "点开就可以写，随时收起";
  $("#journal-sub").textContent = text;
  journal.classList.toggle("has-text", journalHasText());
}

// 输入框随内容长高，但有上限（由 CSS 的 max-height 控制），不会把问题推出屏幕
function autoGrow(el) {
  el.style.height = "auto";
  el.style.height = el.scrollHeight + 2 + "px";
}

function setJournalOpen(open) {
  journal.classList.toggle("open", open);
  journalToggle.setAttribute("aria-expanded", String(open));
  journalBody.inert = !open;
  if (open) {
    requestAnimationFrame(() => {
      autoGrow(journalEvent);
      autoGrow(journalFeeling);
    });
  }
  updateJournalSub();
}

journalToggle.addEventListener("click", () => {
  setJournalOpen(!journal.classList.contains("open"));
});

function saveDraftNow() {
  clearTimeout(draftTimer);
  draftTimer = null;
  const ok = Store.saveDraft({ event: journalEvent.value, feeling: journalFeeling.value });
  journalSaved.textContent = ok ? "已自动保存为草稿" : "这台设备暂时没办法保存草稿";
  journalSaved.classList.add("show");
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => journalSaved.classList.remove("show"), 1800);
}

[journalEvent, journalFeeling].forEach((el) => {
  el.addEventListener("input", () => {
    autoGrow(el);
    updateJournalSub();
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveDraftNow, 500);
  });
});

// 离开或切到后台时，把还没来得及保存的内容存下来
function flushDraft() {
  if (draftTimer) saveDraftNow();
}
window.addEventListener("pagehide", flushDraft);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") flushDraft();
});

// 打开页面时，恢复上次没写完的草稿
function loadDraft() {
  const draft = Store.getDraft();
  journalEvent.value = draft.event;
  journalFeeling.value = draft.feeling;
  updateJournalSub();
}

// 清空书写区（练习保存后，或清除所有记录后）
function clearJournal() {
  journalEvent.value = "";
  journalFeeling.value = "";
  journalEvent.style.height = "";
  journalFeeling.style.height = "";
  clearTimeout(draftTimer);
  draftTimer = null;
  updateJournalSub();
}

// ================= 练习流程 =================

// 生成词语按钮
function makeChips(container, words, onSelect) {
  words.forEach((w) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.textContent = w;
    b.addEventListener("click", () => onSelect(b, w));
    container.appendChild(b);
  });
}

function clearSelected(container) {
  container.querySelectorAll(".chip").forEach((c) => c.classList.remove("selected"));
}

// 情绪：选词会填入输入框；自己输入时取消选中
const emotionInput = $("#emotion-input");
const emotionChips = $("#emotion-chips");
makeChips(emotionChips, EMOTIONS, (btn, word) => {
  clearSelected(emotionChips);
  btn.classList.add("selected");
  emotionInput.value = word;
  $("#emotion-error").hidden = true;
});
emotionInput.addEventListener("input", () => {
  clearSelected(emotionChips);
  $("#emotion-error").hidden = true;
});

// 身体部位：可多选，也可以不选
const bodyChips = $("#body-chips");
makeChips(bodyChips, BODY_PARTS, (btn) => btn.classList.toggle("selected"));

// 打分滑块
function bindSlider(inputId, outputId) {
  const input = $(inputId);
  const output = $(outputId);
  input.addEventListener("input", () => { output.textContent = input.value; });
}
bindSlider("#rating1", "#rating1-value");
bindSlider("#rating2", "#rating2-value");

function setSlider(inputId, outputId, value) {
  $(inputId).value = value;
  $(outputId).textContent = value;
}

// 把情绪名填到页面各处（用 textContent，避免把输入当成 HTML）
function fillEmotionName() {
  $$(".emotion-name").forEach((el) => { el.textContent = "「" + state.emotion + "」"; });
}

// 练习完成：保存一条记录，书写区的内容归入这条记录
function saveRecord() {
  flushDraft();
  const record = Store.addRecord({
    startedAt: state.startedAt || new Date().toISOString(),
    endedAt: new Date().toISOString(),
    emotion: state.emotion,
    startScore: state.startScore,
    endScore: state.currentScore,
    rounds: state.round,
    wants: state.wants.slice(),
    event: journalEvent.value.trim(),
    feeling: journalFeeling.value.trim()
  });
  if (record) {
    Store.clearDraft();
    clearJournal();
  }
  return record;
}

// 结束页
function showEnd(saved) {
  const s = state.startScore;
  const e = state.currentScore;
  $("#round-count").textContent = state.round;
  $("#start-score").textContent = s;
  $("#end-score").textContent = e;
  $("#start-bar").style.width = "0%";
  $("#end-bar").style.width = "0%";

  let note;
  if (e < s) note = "感受的强度有所变化。留意一下此刻的自己就好。";
  else if (e === s) note = "强度没有变化，这也完全没问题。愿意停下来感受，本身就很好。";
  else note = "感受变得更明显了，这很常见，有时是它正在被看见。你可以随时再回来练习。";
  $("#end-note").textContent = note;

  $("#end-saved").textContent = saved
    ? "这次练习已经轻轻收好，保存在这台设备上。"
    : "这次练习没能保存下来（这台设备暂时不允许保存），写下的内容还留在草稿里。";

  show("end");
  // 等页面显示后再展开进度条，产生动画
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      $("#start-bar").style.width = s * 10 + "%";
      $("#end-bar").style.width = e * 10 + "%";
    });
  });
}

// 开始新的练习前重置（不清空书写草稿）
function resetAll() {
  state.emotion = "";
  state.startScore = 5;
  state.currentScore = 5;
  state.round = 1;
  state.phase = "feeling";
  state.want = "";
  state.wants = [];
  state.startedAt = null;
  emotionInput.value = "";
  clearSelected(emotionChips);
  clearSelected(bodyChips);
  setSlider("#rating1", "#rating1-value", 5);
  $("#emotion-error").hidden = true;
}

// 按钮动作（history.js 里还会加入历史、备份相关的动作）
const actions = {
  begin() {
    resetAll();
    Sound.startPractice(); // 上次开着声音的话，慢慢淡入
    show("1");
  },
  "to-2"() {
    const text = emotionInput.value.trim();
    if (!text) {
      $("#emotion-error").hidden = false;
      emotionInput.focus();
      return;
    }
    state.emotion = text;
    state.startScore = Number($("#rating1").value);
    state.currentScore = state.startScore;
    state.startedAt = new Date().toISOString();
    fillEmotionName();
    show("2");
  },
  "to-3"() {
    show("3");
  },
  again() {
    state.currentScore = Number($("#rating2").value);
    state.round += 1;
    clearSelected(bodyChips);
    show("2");
  },
  finish() {
    state.currentScore = Number($("#rating2").value);
    const record = saveRecord();
    showEnd(Boolean(record));
  },
  restart() {
    resetAll();
    Sound.startPractice();
    show("1");
  },
  home() {
    show("start");
  }
};

document.addEventListener("click", (event) => {
  const actionBtn = event.target.closest("[data-action]");
  if (actionBtn && actions[actionBtn.dataset.action]) {
    actions[actionBtn.dataset.action](actionBtn);
    return;
  }

  // 问题页的选项：任何答案都可以，先停留一下，再进入下一步
  const option = event.target.closest(".option");
  if (!option || breathing) return;
  const next = option.closest(".options").dataset.next;
  const answer = option.textContent.trim();

  breathe(option, () => {
    if (next === "after-6") {
      // 释放完感受 → 问背后的想要；释放完想要 → 重新打分
      if (state.phase === "feeling") show("want");
      else toRating();
    } else if (next === "want") {
      if (answer === "不确定") {
        toRating();
      } else {
        state.want = answer;
        if (!state.wants.includes(answer)) state.wants.push(answer);
        state.phase = "want";
        show("3");
      }
    } else {
      show(next);
    }
  });
});

// ================= 问题之间的呼吸停留 =================
// 点下答案 → 答案轻轻亮起，其他选项淡下去 → 卡片缓缓隐去
// → 一颗呼吸的涟漪和一句轻声的话，停留一会儿 → 下一个问题慢慢浮现

const PAUSE = {
  chosen: 900,    // 答案亮起、停一停（毫秒）
  fade: 700,      // 卡片隐去
  breath: 3200,   // 呼吸停留
  exhale: 1000,   // 涟漪像呼气一样慢慢散去
  still: 300      // 散去之后，留一小段空白，再出现下一个问题
};
const BREATH_LINES = [
  "停一停，感受此刻的自己",
  "慢慢吸一口气……再慢慢呼出来",
  "让这个回答，在心里落一落",
  "不用急，感受就好",
  "留意一下，身体有什么变化",
  "就这样，和自己待一会儿"
];
const breathBox = $("#breath");
let breathing = false;
let breathTimer = null;
let breathFinish = null;
let lastLine = "";

function breathe(option, next) {
  breathing = true;
  const screen = option.closest(".screen");
  screen.classList.add("answered");
  option.classList.add("chosen");

  setTimeout(() => {
    screen.classList.add("leaving");
    setTimeout(() => {
      screen.classList.remove("active", "answered", "leaving");
      option.classList.remove("chosen");

      let line = pick(BREATH_LINES);
      while (line === lastLine) line = pick(BREATH_LINES);
      lastLine = line;
      $("#breath-line").textContent = line;
      breathBox.hidden = false;

      // 结束停留：先呼气散去，留一点空白，再让下一个问题浮上来
      breathFinish = () => {
        clearTimeout(breathTimer);
        breathFinish = null;
        breathBox.classList.add("exhale");
        setTimeout(() => {
          breathBox.hidden = true;
          breathBox.classList.remove("exhale");
          setTimeout(() => {
            breathing = false;
            next();
          }, PAUSE.still);
        }, PAUSE.exhale);
      };
      breathTimer = setTimeout(breathFinish, PAUSE.breath);
    }, PAUSE.fade);
  }, PAUSE.chosen);
}

// 停留时轻触一下，也可以直接继续
breathBox.addEventListener("click", () => {
  if (breathFinish) breathFinish();
});

// 在输入框里按回车也能进入下一步
emotionInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") actions["to-2"]();
});

loadDraft();
