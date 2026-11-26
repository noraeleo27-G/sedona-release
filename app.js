// 圣多纳释放练习：页面流程控制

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

// 本次练习的状态（只在页面里，不保存）
const state = {
  emotion: "",
  startScore: 5,
  currentScore: 5,
  round: 1,
  phase: "feeling", // "feeling" 释放感受；"want" 释放感受背后的想要
  want: ""
};

// 当前问句里用的主语
function subject() {
  if (state.phase === "want") {
    const name = "这个「" + state.want + "」的感觉";
    return { full: name, short: name, letGo: "让" + name + "随它去" };
  }
  return { full: "这个感受", short: "它", letGo: "随它去" };
}

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

// 切换到某一屏
function show(id) {
  $$(".screen").forEach((s) => s.classList.remove("active"));
  $("#screen-" + id).classList.add("active");
  window.scrollTo(0, 0);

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

// 进入第 7 步重新打分，滑块从上一次的分数开始
function toRating() {
  state.phase = "feeling";
  setSlider("#rating2", "#rating2-value", state.currentScore);
  show("7");
}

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

// 结束页
function showEnd() {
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

  show("end");
  // 等页面显示后再展开进度条，产生动画
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      $("#start-bar").style.width = s * 10 + "%";
      $("#end-bar").style.width = e * 10 + "%";
    });
  });
}

function resetAll() {
  state.emotion = "";
  state.startScore = 5;
  state.currentScore = 5;
  state.round = 1;
  state.phase = "feeling";
  state.want = "";
  emotionInput.value = "";
  clearSelected(emotionChips);
  clearSelected(bodyChips);
  setSlider("#rating1", "#rating1-value", 5);
  $("#emotion-error").hidden = true;
}

// 按钮动作
const actions = {
  begin() {
    resetAll();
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
    showEnd();
  },
  restart() {
    resetAll();
    show("1");
  }
};

document.addEventListener("click", (event) => {
  const actionBtn = event.target.closest("[data-action]");
  if (actionBtn && actions[actionBtn.dataset.action]) {
    actions[actionBtn.dataset.action]();
    return;
  }

  // 问题页的选项：任何答案都直接进入下一步
  const option = event.target.closest(".option");
  if (!option) return;
  const next = option.closest(".options").dataset.next;
  const answer = option.textContent.trim();

  if (next === "after-6") {
    // 释放完感受 → 问背后的想要；释放完想要 → 重新打分
    if (state.phase === "feeling") show("want");
    else toRating();
  } else if (next === "want") {
    if (answer === "不确定") {
      toRating();
    } else {
      state.want = answer;
      state.phase = "want";
      show("3");
    }
  } else {
    show(next);
  }
});

// 在输入框里按回车也能进入下一步
emotionInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") actions["to-2"]();
});
