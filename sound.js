// 背景声音：全部用 Web Audio 实时合成，不使用任何录音或外部音频文件。
// 四种声音：手碟（默认）、颂钵、流水、风声。
// 设置（开关、音量、音色）保存在这台设备上。

const Sound = (() => {
  const KEY = "sedona.sound.v1";
  const TYPES = {
    handpan: { name: "手碟", desc: "圆润温暖，音符疏落，余音慢慢散去" },
    bowl: { name: "颂钵", desc: "一声一声，悠长的余音" },
    water: { name: "流水", desc: "轻轻流过的溪水" },
    wind: { name: "风声", desc: "远处缓缓吹过的风" }
  };

  // ---------- 设置 ----------
  function loadPrefs() {
    const def = { on: true, volume: 0.6, type: "handpan" };
    try {
      const p = JSON.parse(localStorage.getItem(KEY) || "null");
      if (!p || typeof p !== "object") return def;
      return {
        on: p.on !== false,
        volume: Number.isFinite(p.volume) ? Math.min(1, Math.max(0, p.volume)) : def.volume,
        type: TYPES[p.type] ? p.type : def.type
      };
    } catch (e) {
      return def;
    }
  }
  const prefs = loadPrefs();
  function savePrefs() {
    try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) { /* 忽略 */ }
  }

  // ---------- 音频结构 ----------
  // 每种声音 → bus →（直达 + 混响）→ fader（淡入淡出）→ master（音量）→ 轻微压缩 → 扬声器
  let ctx = null;
  let bus, fader, master;
  let voice = null;        // 正在播放的声音
  let voiceType = null;
  let playing = false;
  let stopTimer = null;
  let previewTimer = null;
  let pausedByHide = false;
  let noise = {};

  function volumeToGain(v) {
    return v * v * 0.9; // 听感上更均匀
  }

  function ensureCtx() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();

    master = ctx.createGain();
    master.gain.value = volumeToGain(prefs.volume);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.ratio.value = 3;
    comp.attack.value = 0.02;
    comp.release.value = 0.4;
    master.connect(comp);
    comp.connect(ctx.destination);

    fader = ctx.createGain();
    fader.gain.value = 0;
    fader.connect(master);

    bus = ctx.createGain();
    const dry = ctx.createGain();
    dry.gain.value = 0.75;
    const wet = ctx.createGain();
    wet.gain.value = 0.45;
    const reverb = ctx.createConvolver();
    reverb.buffer = makeImpulse(3.4, 2.6);
    bus.connect(dry);
    bus.connect(reverb);
    reverb.connect(wet);
    dry.connect(fader);
    wet.connect(fader);

    noise.pink = makeNoise("pink", 6);
    noise.brown = makeNoise("brown", 6);
    return ctx;
  }

  // 合成的混响：一段慢慢衰减的噪声
  function makeImpulse(seconds, decay) {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  // 粉红噪声（柔和）和棕色噪声（更低沉），用来做水声和风声
  function makeNoise(kind, seconds) {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(1, len, rate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      if (kind === "pink") {
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      } else {
        last = (last + 0.02 * white) / 1.02;
        d[i] = last * 3.5;
      }
    }
    // 首尾交叉淡化，循环时听不出接缝
    const fade = Math.floor(rate * 0.3);
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      d[len - fade + i] = d[len - fade + i] * (1 - k) + d[i] * k;
    }
    return buf;
  }

  function noiseSource(kind) {
    const src = ctx.createBufferSource();
    src.buffer = noise[kind];
    src.loop = true;
    src.loopStart = 0.3;
    src.loopEnd = src.buffer.duration;
    src.start(ctx.currentTime, Math.random() * 4);
    return src;
  }

  // 安排下一次事件：页面在后台、声音暂停时不安排，避免回来时一下子响很多声
  function every(minMs, maxMs, fn, state) {
    const tick = () => {
      if (state.stopped) return;
      if (ctx.state === "running") fn();
      state.timer = setTimeout(tick, minMs + Math.random() * (maxMs - minMs));
    };
    state.timer = setTimeout(tick, 400 + Math.random() * 800);
  }

  // ---------- 手碟 ----------
  // D 小调五声音阶，任何两个音同时响都不刺耳
  const HANDPAN_NOTES = [146.83, 220.0, 261.63, 293.66, 349.23, 392.0, 440.0, 523.25];
  const HANDPAN_WEIGHTS = [2, 3, 3, 4, 3, 3, 2, 1]; // 中低音多一些，更温暖

  function handpanNote(out, t, freq, vel) {
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.Q.value = 0.4;
    tone.frequency.setValueAtTime(3400, t);
    tone.frequency.exponentialRampToValueAtTime(900, t + 1.8);
    tone.connect(out);

    // 基音 + 八度 + 更高的泛音，泛音比基音消失得快，听起来圆润
    const partials = [
      { r: 1, a: 1, d: 6.5 },
      { r: 1.0028, a: 0.35, d: 5.5 },  // 轻微失谐，带来一点"颤"
      { r: 2, a: 0.32, d: 2.6 },
      { r: 3.01, a: 0.1, d: 1.3 },
      { r: 4.2, a: 0.035, d: 0.6 }
    ];
    partials.forEach((p) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq * p.r;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(p.a * vel * 0.22, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + p.d);
      osc.connect(g);
      g.connect(tone);
      osc.start(t);
      osc.stop(t + p.d + 0.1);
    });
  }

  function makeHandpan(out) {
    const state = { stopped: false, timer: null };
    let last = -1;
    const pickNote = () => {
      const total = HANDPAN_WEIGHTS.reduce((a, b) => a + b, 0);
      let i;
      do {
        let r = Math.random() * total;
        i = 0;
        while (r > HANDPAN_WEIGHTS[i]) { r -= HANDPAN_WEIGHTS[i]; i++; }
      } while (i === last);
      last = i;
      return i;
    };
    every(2800, 7200, () => {
      const t = ctx.currentTime + 0.05;
      const i = pickNote();
      handpanNote(out, t, HANDPAN_NOTES[i], 0.55 + Math.random() * 0.35);
      // 偶尔轻轻接一个相邻的音，像手指的第二下
      if (Math.random() < 0.25) {
        const j = Math.min(HANDPAN_NOTES.length - 1, Math.max(0, i + (Math.random() < 0.5 ? -1 : 1)));
        handpanNote(out, t + 0.5 + Math.random() * 0.6, HANDPAN_NOTES[j], 0.3 + Math.random() * 0.2);
      }
    }, state);
    return state;
  }

  // ---------- 颂钵 ----------
  const BOWL_NOTES = [174.61, 196.0, 220.0, 261.63];

  function bowlStrike(out, t, freq, vel) {
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 2600;
    tone.connect(out);
    // 颂钵的泛音不是整数倍；每个泛音用两只略微失谐的振荡器，产生缓慢的"嗡—嗡—"
    const partials = [
      { r: 1, a: 1, d: 16 },
      { r: 2.71, a: 0.42, d: 10 },
      { r: 5.33, a: 0.14, d: 5 }
    ];
    partials.forEach((p) => {
      [-0.35, 0.35].forEach((beat) => {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = freq * p.r + beat * p.r;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(p.a * vel * 0.11, t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, t + p.d);
        osc.connect(g);
        g.connect(tone);
        osc.start(t);
        osc.stop(t + p.d + 0.1);
      });
    });
  }

  function makeBowl(out) {
    const state = { stopped: false, timer: null };
    let last = -1;
    const strike = () => {
      let i;
      do { i = Math.floor(Math.random() * BOWL_NOTES.length); } while (i === last);
      last = i;
      bowlStrike(out, ctx.currentTime + 0.05, BOWL_NOTES[i], 0.6 + Math.random() * 0.3);
    };
    every(9000, 16000, strike, state);
    return state;
  }

  // ---------- 流水 ----------
  function makeWater(out) {
    const state = { stopped: false, timer: null, nodes: [] };

    // 稳定的水流底色
    const flow = noiseSource("pink");
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 250;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1600;
    const flowGain = ctx.createGain();
    flowGain.gain.value = 0.55;
    flow.connect(hp); hp.connect(lp); lp.connect(flowGain); flowGain.connect(out);

    // 水流的起伏：很慢的音量变化
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.12;
    lfo.connect(lfoGain); lfoGain.connect(flowGain.gain);
    lfo.start();

    // 潺潺声：一段窄带噪声，中心频率不停地轻轻游走
    const babble = noiseSource("pink");
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 900;
    bp.Q.value = 3;
    const babbleGain = ctx.createGain();
    babbleGain.gain.value = 0.35;
    babble.connect(bp); bp.connect(babbleGain); babbleGain.connect(out);

    const wander = { stopped: false, timer: null };
    every(140, 380, () => {
      bp.frequency.setTargetAtTime(500 + Math.random() * 1500, ctx.currentTime, 0.08);
    }, wander);

    // 偶尔一两声轻轻的水滴
    const drops = { stopped: false, timer: null };
    every(1800, 5200, () => {
      const t = ctx.currentTime + 0.02;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      const f = 900 + Math.random() * 900;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.6, t + 0.07);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.035, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      osc.connect(g); g.connect(out);
      osc.start(t); osc.stop(t + 0.15);
    }, drops);

    state.nodes = [flow, babble, lfo];
    state.children = [wander, drops];
    return state;
  }

  // ---------- 风声 ----------
  function makeWind(out) {
    const state = { stopped: false, timer: null, nodes: [] };

    const src = noiseSource("brown");
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 450;
    bp.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.value = 0.5;
    src.connect(bp); bp.connect(g); g.connect(out);

    // 高处很轻的一缕风啸
    const src2 = noiseSource("pink");
    const bp2 = ctx.createBiquadFilter();
    bp2.type = "bandpass";
    bp2.frequency.value = 1300;
    bp2.Q.value = 6;
    const g2 = ctx.createGain();
    g2.gain.value = 0.05;
    src2.connect(bp2); bp2.connect(g2); g2.connect(out);

    // 一阵一阵的风：慢慢变强、变弱
    every(3500, 8000, () => {
      const now = ctx.currentTime;
      const strength = 0.25 + Math.random() * 0.45;
      g.gain.setTargetAtTime(strength, now, 1.6 + Math.random() * 1.6);
      bp.frequency.setTargetAtTime(280 + Math.random() * 520, now, 2.2);
      g2.gain.setTargetAtTime(0.02 + Math.random() * 0.06, now, 2.5);
      bp2.frequency.setTargetAtTime(1000 + Math.random() * 700, now, 2.5);
    }, state);

    state.nodes = [src, src2];
    return state;
  }

  const MAKERS = { handpan: makeHandpan, bowl: makeBowl, water: makeWater, wind: makeWind };
  const LEVELS = { handpan: 1.4, bowl: 1.0, water: 0.55, wind: 0.75 }; // 让四种声音听起来差不多响

  // 创建一种声音（自带 2.5 秒淡入）
  function createVoice(type) {
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, ctx.currentTime);
    out.gain.linearRampToValueAtTime(LEVELS[type], ctx.currentTime + 2.5);
    out.connect(bus);
    const state = MAKERS[type](out);
    return { out, state };
  }

  function stopVoice(v, fadeSec) {
    if (!v) return;
    const now = ctx.currentTime;
    v.out.gain.cancelScheduledValues(now);
    v.out.gain.setValueAtTime(v.out.gain.value, now);
    v.out.gain.linearRampToValueAtTime(0, now + fadeSec);
    const all = [v.state].concat(v.state.children || []);
    all.forEach((s) => { s.stopped = true; clearTimeout(s.timer); });
    setTimeout(() => {
      (v.state.nodes || []).forEach((n) => { try { n.stop(); } catch (e) { /* 已停止 */ } });
      try { v.out.disconnect(); } catch (e) { /* 忽略 */ }
    }, fadeSec * 1000 + 200);
  }

  // ---------- 播放控制 ----------

  // 开始播放（或切换到另一种声音），fadeSec 秒淡入
  function play(type, fadeSec) {
    if (!ensureCtx()) return;
    if (ctx.state !== "running") ctx.resume();
    clearTimeout(stopTimer);
    if (!voice || voiceType !== type) {
      stopVoice(voice, 2.5);
      voice = createVoice(type);
      voiceType = type;
    }
    const now = ctx.currentTime;
    fader.gain.cancelScheduledValues(now);
    fader.gain.setValueAtTime(fader.gain.value, now);
    fader.gain.linearRampToValueAtTime(1, now + fadeSec);
    playing = true;
  }

  // 淡出并停止
  function stop(fadeSec) {
    if (!ctx || !playing) return;
    playing = false;
    const now = ctx.currentTime;
    fader.gain.cancelScheduledValues(now);
    fader.gain.setValueAtTime(fader.gain.value, now);
    fader.gain.linearRampToValueAtTime(0, now + fadeSec);
    clearTimeout(stopTimer);
    stopTimer = setTimeout(() => {
      stopVoice(voice, 0.1);
      voice = null;
      voiceType = null;
    }, fadeSec * 1000 + 100);
  }

  // 点"开始练习"时调用：上次开着才会响
  function startPractice() {
    if (prefs.on) play(prefs.type, 4);
  }

  function setOn(on) {
    prefs.on = on;
    savePrefs();
    clearTimeout(previewTimer);
    if (on) play(prefs.type, 2.5);
    else stop(1.5);
  }

  function setVolume(v) {
    prefs.volume = v;
    savePrefs();
    if (ctx) master.gain.setTargetAtTime(volumeToGain(v), ctx.currentTime, 0.15);
  }

  // 选音色：开着就直接换过去（交叉淡化）；关着就试听一小段
  function choose(type) {
    if (!TYPES[type]) return;
    prefs.type = type;
    savePrefs();
    clearTimeout(previewTimer);
    play(type, prefs.on ? 2.5 : 1.5);
    if (!prefs.on) {
      previewTimer = setTimeout(() => { if (!prefs.on) stop(2.5); }, 9000);
    }
  }

  // ---------- 切到后台 / 锁屏时暂停，回来后继续 ----------
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.visibilityState === "hidden") {
      if (ctx.state === "running") {
        ctx.suspend();
        pausedByHide = true;
      }
    } else if (pausedByHide) {
      pausedByHide = false;
      if (playing) ctx.resume();
    }
  });
  // 有些手机回来后需要一次轻触才能继续出声
  document.addEventListener("pointerdown", () => {
    if (ctx && playing && ctx.state !== "running") ctx.resume();
  });

  return {
    TYPES,
    prefs: () => ({ on: prefs.on, volume: prefs.volume, type: prefs.type }),
    isPlaying: () => playing,
    startPractice, setOn, setVolume, choose
  };
})();

// ================= 声音的界面：右上角小按钮、音量面板、设置页 =================

const SoundUI = (() => {
  const q = (s) => document.querySelector(s);
  const dock = q("#sound-dock");
  const toggle = q("#sound-toggle");
  const more = q("#sound-more");
  const pop = q("#sound-pop");

  function typeButtons(container, withDesc) {
    container.textContent = "";
    Object.keys(Sound.TYPES).forEach((key) => {
      const info = Sound.TYPES[key];
      const b = document.createElement("button");
      b.type = "button";
      b.className = withDesc ? "sound-type" : "chip sound-chip";
      b.dataset.sound = key;
      if (withDesc) {
        const n = document.createElement("span");
        n.className = "sound-type-name";
        n.textContent = info.name;
        const d = document.createElement("span");
        d.className = "sound-type-desc";
        d.textContent = info.desc;
        b.appendChild(n);
        b.appendChild(d);
      } else {
        b.textContent = info.name;
      }
      b.addEventListener("click", () => {
        Sound.choose(key);
        sync();
      });
      container.appendChild(b);
    });
  }

  // 让所有控件显示当前的设置
  function sync() {
    const p = Sound.prefs();
    dock.classList.toggle("muted", !p.on);
    toggle.setAttribute("aria-pressed", String(p.on));
    toggle.setAttribute("aria-label", p.on ? "背景声音：开，轻触关闭" : "背景声音：关，轻触打开");
    toggle.title = p.on ? "关闭声音" : "打开声音";
    const vol = Math.round(p.volume * 100);
    q("#pop-volume").value = vol;
    q("#set-volume").value = vol;
    q("#set-volume-value").textContent = vol;
    q("#set-sound-on").checked = p.on;
    document.querySelectorAll("[data-sound]").forEach((b) => {
      b.classList.toggle("selected", b.dataset.sound === p.type);
      b.setAttribute("aria-pressed", String(b.dataset.sound === p.type));
    });
  }

  function setPop(open) {
    pop.hidden = !open;
    more.setAttribute("aria-expanded", String(open));
  }

  toggle.addEventListener("click", () => {
    Sound.setOn(!Sound.prefs().on);
    sync();
  });
  more.addEventListener("click", (e) => {
    e.stopPropagation();
    setPop(pop.hidden);
  });
  // 点面板以外的地方，面板收起
  document.addEventListener("pointerdown", (e) => {
    if (!pop.hidden && !dock.contains(e.target)) setPop(false);
  });
  pop.addEventListener("click", (e) => {
    if (e.target.closest("[data-action]")) setPop(false);
  });

  [q("#pop-volume"), q("#set-volume")].forEach((input) => {
    input.addEventListener("input", () => {
      Sound.setVolume(Number(input.value) / 100);
      sync();
    });
  });
  q("#set-sound-on").addEventListener("change", (e) => {
    Sound.setOn(e.target.checked);
    sync();
  });

  typeButtons(q("#pop-types"), false);
  typeButtons(q("#set-types"), true);
  sync();

  return { sync };
})();
