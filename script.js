const $ = (id) => document.getElementById(id);

const whiteClock = $("whiteClock");
const blackClock = $("blackClock");
const whiteTime = $("whiteTime");
const blackTime = $("blackTime");
const whiteMoves = $("whiteMoves");
const blackMoves = $("blackMoves");
const whiteIndicator = $("whiteIndicator");
const blackIndicator = $("blackIndicator");

const startButton = $("startButton");
const pauseButton = $("pauseButton");
const resetButton = $("resetButton");
const flipButton = $("flipButton");
const applyButton = $("applyButton");

const statusLight = $("statusLight");
const periodLabel = $("periodLabel");
const modeLabel = $("modeLabel");
const delayLabel = $("delayLabel");
const hint = $("hint");

let settings = {
  minutes: 10,
  seconds: 0,
  increment: 0,
  delay: 0,
  name: "10 + 0"
};

let remaining = [600000, 600000];
let moves = [0, 0];
let activePlayer = null;
let running = false;
let finished = false;
let flipped = false;
let turnStartedAt = null;
let savedRemaining = null;
let timerInterval = null;

const playerNames = ["White", "Black"];

function initialTime() {
  return (settings.minutes * 60 + settings.seconds) * 1000;
}

function formatTime(milliseconds) {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function currentRemaining() {
  if (!running || activePlayer === null || turnStartedAt === null) {
    return remaining.slice();
  }

  const elapsed = Date.now() - turnStartedAt;
  const chargeable = Math.max(0, elapsed - settings.delay * 1000);

  const result = remaining.slice();
  result[activePlayer] = Math.max(0, remaining[activePlayer] - chargeable);

  return result;
}

function render() {
  const times = currentRemaining();

  whiteTime.textContent = formatTime(times[0]);
  blackTime.textContent = formatTime(times[1]);

  whiteMoves.textContent = `${moves[0]} MOVES`;
  blackMoves.textContent = `${moves[1]} MOVES`;

  whiteClock.classList.toggle("active", activePlayer === 0);
  blackClock.classList.toggle("active", activePlayer === 1);

  whiteIndicator.style.visibility = activePlayer === 0 ? "visible" : "hidden";
  blackIndicator.style.visibility = activePlayer === 1 ? "visible" : "hidden";

  statusLight.classList.toggle("running", running);
  statusLight.classList.toggle("finished", finished);

  startButton.disabled = running || finished;
  pauseButton.disabled = !running;

  if (finished) {
    startButton.innerHTML = "✓ <span>Finished</span>";
    periodLabel.textContent = "TIME OUT";
  } else if (running) {
    startButton.innerHTML = "▶ <span>Running</span>";
    periodLabel.textContent = `${playerNames[activePlayer].toUpperCase()} TO MOVE`;
  } else if (activePlayer !== null) {
    startButton.innerHTML = "▶ <span>Resume</span>";
    periodLabel.textContent = "PAUSED";
  } else {
    startButton.innerHTML = "▶ <span>Start</span>";
    periodLabel.textContent = "READY";
  }

  modeLabel.textContent = settings.name.toUpperCase();
  delayLabel.textContent =
    `INCREMENT: ${settings.increment} SEC  ·  DELAY: ${settings.delay} SEC`;

  if (finished) {
    hint.textContent = `${playerNames[activePlayer]} ran out of time. Reset to play again.`;
  } else if (running) {
    hint.textContent = `Tap ${playerNames[activePlayer].toLowerCase()}'s clock after making a move.`;
  } else if (activePlayer !== null) {
    hint.textContent = "Clock paused. Press Resume to continue.";
  } else {
    hint.textContent = "Press Start to begin. White moves first.";
  }
}

function stopTimer() {
  if (timerInterval !== null) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function checkFlag() {
  if (!running || activePlayer === null) return;

  const times = currentRemaining();

  if (times[activePlayer] <= 0) {
    remaining = times;
    remaining[activePlayer] = 0;
    running = false;
    finished = true;
    turnStartedAt = null;
    stopTimer();
    render();
  }
}

function tick() {
  if (!running) return;

  checkFlag();
  render();
}

function startGame() {
  if (running || finished) return;

  if (activePlayer === null) {
    activePlayer = 0;
  }

  running = true;
  turnStartedAt = Date.now();

  stopTimer();
  timerInterval = setInterval(tick, 50);

  render();
}

function pauseGame() {
  if (!running) return;

  remaining = currentRemaining();
  running = false;
  turnStartedAt = null;

  stopTimer();
  render();
}

function switchTurn(player) {
  if (!running || finished || player !== activePlayer) return;

  const times = currentRemaining();

  if (times[player] <= 0) {
    checkFlag();
    return;
  }

  // Save the current player's clock after accounting for delay.
  remaining = times;

  // Add increment to the player who just completed their move.
  remaining[player] += settings.increment * 1000;

  moves[player]++;

  // Switch to the other player.
  activePlayer = player === 0 ? 1 : 0;
  turnStartedAt = Date.now();

  render();
}

function resetGame() {
  stopTimer();

  remaining = [initialTime(), initialTime()];
  moves = [0, 0];
  activePlayer = null;
  running = false;
  finished = false;
  turnStartedAt = null;
  savedRemaining = null;

  render();
}

function selectPreset(button) {
  const minutes = Number(button.dataset.minutes);
  const increment = Number(button.dataset.increment);

  settings = {
    minutes,
    seconds: 0,
    increment,
    delay: 0,
    name: `${minutes} + ${increment}`
  };

  $("minutesInput").value = minutes;
  $("secondsInput").value = 0;
  $("incrementInput").value = increment;
  $("delayInput").value = 0;

  document.querySelectorAll(".preset").forEach((preset) => {
    preset.classList.toggle("active", preset === button);
  });

  resetGame();
}

function applyCustomSettings() {
  const minutes = Number($("minutesInput").value);
  const seconds = Number($("secondsInput").value);
  const increment = Number($("incrementInput").value);
  const delay = Number($("delayInput").value);

  const values = [minutes, seconds, increment, delay];

  if (
    values.some((value) => !Number.isInteger(value) || value < 0) ||
    minutes > 599 ||
    seconds > 59 ||
    increment > 600 ||
    delay > 600 ||
    (minutes === 0 && seconds === 0)
  ) {
    hint.textContent = "Invalid settings. Check the time values and try again.";
    return;
  }

  settings = {
    minutes,
    seconds,
    increment,
    delay,
    name: "Custom"
  };

  document.querySelectorAll(".preset").forEach((preset) => {
    preset.classList.remove("active");
  });

  resetGame();
  hint.textContent = "Custom settings applied. Ready to play!";
}

function flipClocks() {
  flipped = !flipped;

  $("blackClock").parentElement.classList.toggle(
    "clock-stack-flipped",
    flipped
  );

  // The actual player identities and turn order do not change.
  hint.textContent = flipped
    ? "Clock display flipped."
    : "Clock display returned to normal.";
}

whiteClock.addEventListener("click", () => switchTurn(0));
blackClock.addEventListener("click", () => switchTurn(1));

startButton.addEventListener("click", startGame);
pauseButton.addEventListener("click", pauseGame);
resetButton.addEventListener("click", resetGame);
flipButton.addEventListener("click", flipClocks);
applyButton.addEventListener("click", applyCustomSettings);

document.querySelectorAll(".preset").forEach((button) => {
  button.addEventListener("click", () => selectPreset(button));
});

// Keep the displayed time accurate when the browser tab is backgrounded.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    checkFlag();
    render();
  }
});

// Initialize the clock.
resetGame();
render();
