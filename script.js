
"use strict";

/*
  DGT 3000 Digital
  Unofficial browser-based simulator.
  Timing reference: DGT 3000 documented presets.
*/

const $ = id => document.getElementById(id);

const presets = [
  {id:1, name:"5 minutes", mode:"TIME", base:300},
  {id:2, name:"10 minutes", mode:"TIME", base:600},
  {id:3, name:"25 minutes", mode:"TIME", base:1500},
  {id:4, name:"1 hour", mode:"TIME", base:3600},
  {id:5, name:"2 hours", mode:"TIME", base:7200},
  {id:6, name:"2 hours + 30 minutes", mode:"TIME", base:7200, stages:[1800]},
  {id:7, name:"2 hours + 1 hour", mode:"TIME", base:7200, stages:[3600]},
  {id:8, name:"2h + 1h + 30m", mode:"TIME", base:7200, stages:[3600,1800]},
  {id:9, name:"2h + 1h + 1h", mode:"TIME", base:7200, stages:[3600,3600]},
  {id:10, name:"3m + 2s Fischer", mode:"FISCH", base:180, bonus:2},
  {id:11, name:"25m + 10s Fischer", mode:"FISCH", base:1500, bonus:10},
  {id:12, name:"90m + 30s Fischer", mode:"FISCH", base:5400, bonus:30},
  {id:13, name:"90m + 30m + 30s Fischer", mode:"FISCH", base:5400, bonus:30, stages:[1800]},
  {id:14, name:"100m + 50m + 15m + 30s Fischer", mode:"FISCH", base:6000, bonus:30, stages:[3000,900]},
  {id:15, name:"25m + 10s Bronstein", mode:"DELAY", base:1500, bonus:10},
  {id:16, name:"1h55m + 5s Bronstein", mode:"DELAY", base:6900, bonus:5},
  {id:17, name:"2h + 15m + 30s Bronstein", mode:"DELAY", base:7200, bonus:30, stages:[900]},
  {id:18, name:"2h + 1h + 15m + 30s Bronstein", mode:"DELAY", base:7200, bonus:30, stages:[3600,900]},
  {id:19, name:"1h + Canadian Byo-yomi", mode:"CAN", base:3600, bonus:300},
  {id:20, name:"1h + Japanese Byo-yomi", mode:"BYO", base:3600, bonus:20},
  {id:21, name:"25m + Upcount", mode:"UPCOUNT", base:1500},
  {id:22, name:"5m + 2s US delay", mode:"US", base:300, bonus:2},
  {id:23, name:"25m + 5s US delay", mode:"US", base:1500, bonus:5},
  {id:24, name:"1h55m + 1h + 5s US delay", mode:"US", base:6900, bonus:5, stages:[3600]},
  {id:25, name:"Computer / Internet mode", mode:"LINK", base:0}
];

const customDefaults = {
  base:600,
  bonus:0,
  mode:"TIME",
  moveLimit:0
};

let settings = {
  preset:1,
  base:300,
  bonus:0,
  mode:"TIME",
  stages:[],
  moveLimit:0,
  sound:true,
  freeze:false
};

let state = {
  clocks:[300,300],
  delay:[0,0],
  active:0,
  running:false,
  started:false,
  moves:0,
  period:1,
  phaseMoves:0,
  lastTick:0,
  flag:false,
  soundPlayed:false
};

let audioContext = null;
let frame = null;

const format = seconds => {
  seconds = Math.max(0, seconds);
  const whole = Math.floor(seconds);
  const tenths = Math.floor((seconds - whole) * 10);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2,"0")}:${String(secs).padStart(2,"0")}`;
  }

  if (whole < 20) {
    return `${minutes}:${String(secs).padStart(2,"0")}.${tenths}`;
  }

  return `${minutes}:${String(secs).padStart(2,"0")}`;
};

function sound(frequency=800, duration=100) {
  if (!settings.sound) return;

  try {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === "suspended") audioContext.resume();

    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();

    oscillator.frequency.value = frequency;
    oscillator.type = "sine";
    gain.gain.value = 0.07;

    oscillator.connect(gain);
    gain.connect(audioContext.destination);

    oscillator.start();
    oscillator.stop(audioContext.currentTime + duration / 1000);
  } catch (error) {
    console.warn("Audio unavailable", error);
  }
}

function getPreset(id) {
  return presets.find(p => p.id === id);
}

function saveSettings() {
  try {
    localStorage.setItem("dgt3000-settings", JSON.stringify({
      ...settings
    }));
  } catch {}
}

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem("dgt3000-settings"));
    if (saved && presets.some(p => p.id === saved.preset)) {
      settings = {...settings,...saved};
    }
  } catch {}
}

function fillPresetSelect() {
  const select = $("presetSelect");

  select.innerHTML = presets.map(p =>
    `<option value="${p.id}">
      ${String(p.id).padStart(2,"0")} · ${p.name}
    </option>`
  ).join("") + `
    <option value="26">26 · Custom 1</option>
    <option value="27">27 · Custom 2</option>
    <option value="28">28 · Custom 3</option>
    <option value="29">29 · Custom 4</option>
    <option value="30">30 · Custom 5</option>
  `;

  select.value = settings.preset;
}

function applyPreset(id) {
  pauseClock();

  settings.preset = id;

  if (id >= 26) {
    const custom = loadCustom(id);
    settings.base = custom.base;
    settings.bonus = custom.bonus;
    settings.mode = custom.mode;
    settings.moveLimit = custom.moveLimit;
    settings.stages = [];
  } else {
    const p = getPreset(id);
    if (!p) return;

    settings.base = p.base;
    settings.bonus = p.bonus || 0;
    settings.mode = p.mode;
    settings.stages = [...(p.stages || [])];
    settings.moveLimit = 0;
  }

  $("customMinutes").value = Math.floor(settings.base / 60);
  $("customSeconds").value = settings.base % 60;
  $("bonus").value = settings.bonus;
  $("moveLimit").value = settings.moveLimit;
  $("modeSelect").value = settings.mode;

  resetClock();
  saveSettings();
  render();
}

function loadCustom(id) {
  try {
    const all = JSON.parse(localStorage.getItem("dgt3000-custom") || "{}");
    return {...customDefaults,...all[id]};
  } catch {
    return {...customDefaults};
  }
}

function saveCustom(id) {
  try {
    const all = JSON.parse(localStorage.getItem("dgt3000-custom") || "{}");
    all[id] = {
      base:settings.base,
      bonus:settings.bonus,
      mode:settings.mode,
      moveLimit:settings.moveLimit
    };
    localStorage.setItem("dgt3000-custom",JSON.stringify(all));
  } catch {}
}

function applyCustom() {
  const minutes = Number($("customMinutes").value);
  const seconds = Number($("customSeconds").value);
  const bonus = Number($("bonus").value);
  const moveLimit = Number($("moveLimit").value);

  if (
    !Number.isInteger(minutes) || minutes < 0 || minutes > 599 ||
    !Number.isInteger(seconds) || seconds < 0 || seconds > 59 ||
    !Number.isInteger(bonus) || bonus < 0 || bonus > 3600 ||
    !Number.isInteger(moveLimit) || moveLimit < 0 || moveLimit > 500 ||
    minutes * 60 + seconds <= 0
  ) {
    $("statusText").textContent = "INVALID SETTINGS";
    return;
  }

  settings.base = minutes * 60 + seconds;
  settings.bonus = bonus;
  settings.mode = $("modeSelect").value;
  settings.moveLimit = moveLimit;
  settings.stages = [];

  const id = Number($("presetSelect").value);
  settings.preset = id >= 26 ? id : 26;

  $("presetSelect").value = settings.preset;
  saveCustom(settings.preset);
  resetClock();
  saveSettings();
  $("setupPanel").classList.remove("open");
  render();
}

function resetClock() {
  state = {
    clocks:[settings.base,settings.base],
    delay:[0,0],
    active:0,
    running:false,
    started:false,
    moves:0,
    period:1,
    phaseMoves:0,
    lastTick:0,
    flag:false,
    soundPlayed:false
  };

  cancelAnimationFrame(frame);
  render();
}

function startClock() {
  if (state.flag) return;

  if (!state.started) {
    state.started = true;
    state.running = true;
    state.lastTick = performance.now();
    sound(700);
    render();
    tick();
    return;
  }

  if (!state.running) {
    state.running = true;
    state.lastTick = performance.now();
    render();
    tick();
  }
}

function pauseClock() {
  if (!state.running) return;

  updateClock();
  state.running = false;
  cancelAnimationFrame(frame);
  render();
}

function updateClock() {
  if (!state.running) return;

  const now = performance.now();
  const elapsed = Math.max(0,(now-state.lastTick)/1000);
  state.lastTick = now;

  const side = state.active;

  if (settings.mode === "UPCOUNT") {
    state.clocks[side] += elapsed;
  } else if (settings.mode === "DELAY" || settings.mode === "US") {
    const delayUsed = Math.min(state.delay[side],elapsed);
    state.delay[side] -= delayUsed;
    const remaining = elapsed - delayUsed;
    state.clocks[side] -= remaining;
  } else {
    state.clocks[side] -= elapsed;
  }

  if (state.clocks[side] <= 0 && settings.mode !== "UPCOUNT") {
    state.clocks[side] = 0;
    handleZero(side);
  }

  if (state.clocks[side] <= 10 && !state.soundPlayed) {
    state.soundPlayed = true;
    sound(950,80);
  }
}

function tick() {
  if (!state.running) return;

  updateClock();
  render();

  if (state.running) {
    frame = requestAnimationFrame(tick);
  }
}

function handleZero(side) {
  const next = settings.stages[state.period - 1];

  if (next !== undefined) {
    state.period++;
    state.clocks[0] += next;
    state.clocks[1] += next;
    state.phaseMoves = 0;
    sound(1100,180);
    return;
  }

  state.flag = true;

  if (settings.freeze) {
    state.running = false;
    cancelAnimationFrame(frame);
    sound(350,500);
    $("statusText").textContent =
      side === 0 ? "WHITE FLAG FALLEN" : "BLACK FLAG FALLEN";
  } else {
    sound(350,300);
  }
}

function switchPlayer() {
  if (!state.running || state.flag) {
    if (!state.started) startClock();
    return;
  }

  updateClock();
  if (!state.running) {
    render();
    return;
  }

  const previous = state.active;

  if (settings.mode === "FISCH") {
    state.clocks[previous] += settings.bonus;
  }

  if (settings.mode === "BYO" && state.clocks[previous] <= 0) {
    state.clocks[previous] = settings.bonus;
  }

  if (settings.mode === "CAN") {
    state.delay[previous] = 0;
  }

  state.active = 1 - previous;
  state.moves += previous === 1 ? 1 : 0;
  state.phaseMoves++;

  if (
    settings.moveLimit > 0 &&
    state.phaseMoves >= settings.moveLimit &&
    settings.stages.length
  ) {
    const next = settings.stages[state.period - 1];
    if (next !== undefined) {
      state.period++;
      state.clocks[0] += next;
      state.clocks[1] += next;
      state.phaseMoves = 0;
    }
  }

  state.delay[state.active] =
    settings.mode === "DELAY" || settings.mode === "US"
      ? settings.bonus : 0;

  state.soundPlayed = false;
  state.lastTick = performance.now();
  $("lever").classList.toggle("black",state.active === 1);

  sound(650,55);
  render();
}

function render() {
  $("whiteTime").textContent = format(state.clocks[0]);
  $("blackTime").textContent = format(state.clocks[1]);

  $("whiteSub").textContent =
    state.delay[0] > 0 ? `DELAY ${format(state.delay[0])}` : "";

  $("blackSub").textContent =
    state.delay[1] > 0 ? `DELAY ${format(state.delay[1])}` : "";

  $("whiteDisplay").classList.toggle("active",state.active === 0);
  $("blackDisplay").classList.toggle("active",state.active === 1);

  $("whiteDisplay").classList.toggle("flag",state.flag && state.clocks[0] === 0);
  $("blackDisplay").classList.toggle("flag",state.flag && state.clocks[1] === 0);

  $("modeLeft").textContent = settings.mode;
  $("modeRight").textContent = settings.mode;

  $("lcdStatus").textContent =
    state.running ? "▶" : state.started ? "Ⅱ" : "Ⅱ";

  $("periodInfo").textContent = `PERIOD: ${state.period}`;
  $("optionInfo").textContent =
    `OPTION: ${String(settings.preset).padStart(2,"0")}`;
  $("moveInfo").textContent = `MOVES: ${state.moves}`;
  $("freezeInfo").textContent = settings.freeze ? "❄" : "";

  $("pauseBtn").textContent = state.running ? "Ⅱ" : "▶";

  $("lever").classList.toggle("black",state.active === 1);

  if (!state.flag) {
    $("statusText").textContent = state.running
      ? `${state.active === 0 ? "WHITE" : "BLACK"} TO MOVE`
      : state.started ? "CLOCK PAUSED" : "READY";
  }
}

function changePreset(amount) {
  if (state.running) return;

  let id = settings.preset + amount;
  id = Math.max(1,Math.min(30,id));

  $("presetSelect").value = id;
  applyPreset(id);
}

function toggleSettings() {
  $("setupPanel").classList.toggle("open");
}

function toggleSound() {
  settings.sound = !settings.sound;
  $("soundBtn").textContent =
    `SOUND: ${settings.sound ? "ON" : "OFF"}`;
  saveSettings();
  sound();
}

function toggleFreeze() {
  settings.freeze = !settings.freeze;
  $("freezeBtn").textContent =
    `FREEZE: ${settings.freeze ? "ON" : "OFF"}`;
  $("freezeInfo").textContent = settings.freeze ? "❄" : "";
  saveSettings();
}

function initialize() {
  loadSettings();
  fillPresetSelect();

  $("presetSelect").value = settings.preset;
  $("soundBtn").textContent =
    `SOUND: ${settings.sound ? "ON" : "OFF"}`;
  $("freezeBtn").textContent =
    `FREEZE: ${settings.freeze ? "ON" : "OFF"}`;

  applyPreset(settings.preset);

  $("pauseBtn").addEventListener("click",() => {
    state.running ? pauseClock() : startClock();
  });

  $("lever").addEventListener("click",switchPlayer);

  $("whiteDisplay").addEventListener("click",() => {
    if (state.running && state.active === 0) switchPlayer();
  });

  $("blackDisplay").addEventListener("click",() => {
    if (state.running && state.active === 1) switchPlayer();
  });

  $("prevBtn").addEventListener("click",() => changePreset(-1));
  $("minusBtn").addEventListener("click",() => changePreset(-1));
  $("plusBtn").addEventListener("click",() => changePreset(1));
  $("nextBtn").addEventListener("click",() => {
    if (!state.running && !state.started) {
      applyPreset(settings.preset);
    } else {
      switchPlayer();
    }
  });

  $("resetBtn").addEventListener("click",() => {
    pauseClock();
    resetClock();
  });

  $("settingsBtn").addEventListener("click",toggleSettings);
  $("closeSettingsBtn").addEventListener("click",toggleSettings);
  $("applyBtn").addEventListener("click",applyCustom);

  $("soundBtn").addEventListener("click",toggleSound);
  $("freezeBtn").addEventListener("click",toggleFreeze);

  $("presetSelect").addEventListener("change",e => {
    applyPreset(Number(e.target.value));
  });

  document.addEventListener("visibilitychange",() => {
    if (state.running) {
      updateClock();
      state.lastTick = performance.now();
      render();
    }
  });

  window.addEventListener("pagehide",() => {
    if (state.running) {
      updateClock();
      state.running = false;
    }
  });

  render();
}

initialize();
