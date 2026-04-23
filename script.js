const ROWS = 6;
const COLS = 7;
const EMPTY = 0;
const HUMAN = 1;
const AI = 2;

const boardEl = document.getElementById("board");
const statusEl = document.getElementById("status");
const newGameBtn = document.getElementById("new-game");
const difficultySlider = document.getElementById("difficulty");
const difficultyValue = document.getElementById("difficulty-value");
const difficultyLabel = document.getElementById("difficulty-label");
const themeSelect = document.getElementById("theme");
const soundToggle = document.getElementById("sound-toggle");
const subtitleEl = document.getElementById("subtitle");
const aiControlsEl = document.getElementById("ai-controls");
const legendPlayerOneEl = document.getElementById("legend-player-one");
const legendPlayerTwoEl = document.getElementById("legend-player-two");
const modeScreenEl = document.getElementById("mode-screen");
const modeAiBtn = document.getElementById("mode-ai");
const modePvpBtn = document.getElementById("mode-pvp");

const GAME_MODE_AI = "ai";
const GAME_MODE_PVP = "pvp";

let board = createBoard();
let currentPlayer = HUMAN;
let gameOver = false;
let audioCtx;
let masterGain;
let soundEnabled = true;
let lastMove = null;
let gameMode = null;

const difficultyProfiles = [
  { depth: 1, randomness: 0.35, label: "Very Easy" },
  { depth: 2, randomness: 0.28, label: "Easy" },
  { depth: 3, randomness: 0.22, label: "Casual" },
  { depth: 4, randomness: 0.16, label: "Tricky" },
  { depth: 5, randomness: 0.12, label: "Skilled" },
  { depth: 6, randomness: 0.08, label: "Advanced" },
  { depth: 7, randomness: 0.04, label: "Expert" },
  { depth: 8, randomness: 0.015, label: "Master" },
  { depth: 9, randomness: 0.005, label: "Grandmaster" },
  { depth: 10, randomness: 0, label: "Unfair" }
];

renderBoard();
updateDifficultyUI();
statusEl.textContent = "Choose a mode to start";

boardEl.addEventListener("click", (event) => {
  const target = event.target.closest("button[data-col]");
  if (!target || gameOver || gameMode === null) return;
  if (gameMode === GAME_MODE_AI && currentPlayer !== HUMAN) return;

  initAudio();
  const col = Number(target.dataset.col);
  handleMove(col);
});

newGameBtn.addEventListener("click", () => {
  if (gameMode === null) {
    modeScreenEl.classList.remove("hidden");
    return;
  }
  initAudio();
  resetGame();
  playChord([330, 392], "triangle", 0.06, 0.07);
});

difficultySlider.addEventListener("input", () => {
  updateDifficultyUI();
  initAudio();
  playUiTone(500 + Number(difficultySlider.value) * 20, "triangle", 0.028);
});

themeSelect.addEventListener("change", () => {
  document.body.dataset.theme = themeSelect.value;
  initAudio();
  playChord([320, 420, 560], "triangle", 0.065, 0.055);
});

soundToggle.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  initAudio();
  if (masterGain) {
    masterGain.gain.setTargetAtTime(soundEnabled ? 0.9 : 0.0001, audioCtx.currentTime, 0.02);
  }
  soundToggle.setAttribute("aria-pressed", String(soundEnabled));
  soundToggle.textContent = soundEnabled ? "Sound: On" : "Sound: Off";
  if (soundEnabled) {
    playUiTone(620, "triangle", 0.03);
  }
});

modeAiBtn.addEventListener("click", () => {
  initAudio();
  setGameMode(GAME_MODE_AI);
  playChord([360, 460], "triangle", 0.06, 0.06);
});

modePvpBtn.addEventListener("click", () => {
  initAudio();
  setGameMode(GAME_MODE_PVP);
  playChord([390, 520], "triangle", 0.06, 0.06);
});

function createBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(EMPTY));
}

function renderBoard(winCells = []) {
  const winSet = new Set(winCells.map(([r, c]) => `${r}-${c}`));
  let html = "";

  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const cell = board[row][col];
      let className = "cell";
      let style = "";

      if (cell === HUMAN) className += " player";
      if (cell === AI) className += " ai";
      if (winSet.has(`${row}-${col}`)) className += " win";
      if (lastMove && lastMove.row === row && lastMove.col === col) {
        className += " last-drop";
        style = `style=\"--drop-steps:${row + 1}\"`;
      }

      html += `<button class="${className}" ${style} data-col="${col}" aria-label="Column ${
        col + 1
      }"></button>`;
    }
  }

  boardEl.innerHTML = html;
}

function updateDifficultyUI() {
  const value = Number(difficultySlider.value);
  const profile = difficultyProfiles[value - 1];
  difficultyValue.textContent = String(value);
  difficultyLabel.textContent = profile.label;
}

function resetGame() {
  board = createBoard();
  currentPlayer = HUMAN;
  gameOver = false;
  lastMove = null;
  statusEl.textContent = getTurnText();
  renderBoard();

  if (gameMode === GAME_MODE_AI && currentPlayer === AI) {
    window.setTimeout(handleAIMove, 110);
  }
}

function setGameMode(mode) {
  gameMode = mode;
  modeScreenEl.classList.add("hidden");
  syncModeUI();
  resetGame();
}

function syncModeUI() {
  const isAI = gameMode === GAME_MODE_AI;
  aiControlsEl.style.display = isAI ? "grid" : "none";
  legendPlayerOneEl.textContent = "Player 1";
  legendPlayerTwoEl.textContent = isAI ? "Computer" : "Player 2";
  subtitleEl.textContent = isAI
    ? "Challenge the computer, tune difficulty, and own the board."
    : "Pass-and-play mode: battle another player on the same device.";
}

function getPlayerName(player) {
  if (player === HUMAN) return "Player 1";
  return gameMode === GAME_MODE_AI ? "Computer" : "Player 2";
}

function getTurnText() {
  return `${getPlayerName(currentPlayer)} turn`;
}

function handleMove(col) {
  const row = getOpenRow(board, col);
  if (row === -1) return;

  dropPiece(board, row, col, currentPlayer);
  lastMove = { row, col };
  playDrop(currentPlayer, row);

  const winningLine = getWinningLine(board, currentPlayer);
  if (winningLine) {
    const winnerName = getPlayerName(currentPlayer);
    endGame(`${winnerName} wins!`, winningLine, currentPlayer);
    return;
  }

  if (isDraw(board)) {
    endGame("Draw game", [], null);
    return;
  }

  currentPlayer = currentPlayer === HUMAN ? AI : HUMAN;
  renderBoard();

  if (gameMode === GAME_MODE_AI && currentPlayer === AI) {
    statusEl.textContent = "Computer thinking...";
    window.setTimeout(handleAIMove, 110);
    return;
  }

  statusEl.textContent = getTurnText();
}

function handleAIMove() {
  if (gameOver || gameMode !== GAME_MODE_AI) return;

  const { depth, randomness } = difficultyProfiles[Number(difficultySlider.value) - 1];
  const col = chooseAIMove(board, depth, randomness);
  const row = getOpenRow(board, col);

  if (row === -1) {
    endGame("Draw game", [], null);
    return;
  }

  dropPiece(board, row, col, AI);
  lastMove = { row, col };
  playDrop(AI, row);

  const aiWin = getWinningLine(board, AI);
  if (aiWin) {
    endGame("Computer wins!", aiWin, AI);
    return;
  }

  if (isDraw(board)) {
    endGame("Draw game", [], null);
    return;
  }

  currentPlayer = HUMAN;
  statusEl.textContent = getTurnText();
  renderBoard();
}

function endGame(message, winCells, winner) {
  gameOver = true;
  statusEl.textContent = `${message} - press New Game`;
  renderBoard(winCells);

  if (winner === HUMAN) {
    playChord([520, 660, 780], "triangle", 0.09, 0.075);
  } else if (winner === AI) {
    playChord([260, 200, 150], "sawtooth", 0.09, 0.08);
  } else {
    playChord([300, 340, 380], "square", 0.07, 0.05);
  }
}

function getOpenRow(state, col) {
  for (let row = ROWS - 1; row >= 0; row -= 1) {
    if (state[row][col] === EMPTY) return row;
  }
  return -1;
}

function dropPiece(state, row, col, player) {
  state[row][col] = player;
}

function validColumns(state) {
  const cols = [];
  for (let c = 0; c < COLS; c += 1) {
    if (state[0][c] === EMPTY) cols.push(c);
  }
  return cols;
}

function isDraw(state) {
  return validColumns(state).length === 0;
}

function cloneBoard(state) {
  return state.map((row) => [...row]);
}

function chooseAIMove(state, depth, randomness) {
  const cols = validColumns(state);

  for (const col of cols) {
    const test = cloneBoard(state);
    const row = getOpenRow(test, col);
    dropPiece(test, row, col, AI);
    if (getWinningLine(test, AI)) return col;
  }

  for (const col of cols) {
    const test = cloneBoard(state);
    const row = getOpenRow(test, col);
    dropPiece(test, row, col, HUMAN);
    if (getWinningLine(test, HUMAN)) return col;
  }

  let bestScore = -Infinity;
  let bestCols = [];

  for (const col of orderColumns(cols)) {
    const test = cloneBoard(state);
    const row = getOpenRow(test, col);
    dropPiece(test, row, col, AI);
    const score = minimax(test, depth - 1, -Infinity, Infinity, false);

    if (score > bestScore) {
      bestScore = score;
      bestCols = [col];
    } else if (score === bestScore) {
      bestCols.push(col);
    }
  }

  const topChoice = bestCols[Math.floor(Math.random() * bestCols.length)] ?? cols[0];

  if (Math.random() < randomness) {
    const noisyPick = cols[Math.floor(Math.random() * cols.length)];
    return noisyPick;
  }

  return topChoice;
}

function minimax(state, depth, alpha, beta, maximizingPlayer) {
  const aiLine = getWinningLine(state, AI);
  if (aiLine) return 100000 + depth;

  const humanLine = getWinningLine(state, HUMAN);
  if (humanLine) return -100000 - depth;

  const cols = validColumns(state);
  if (depth === 0 || cols.length === 0) {
    return scorePosition(state, AI) - scorePosition(state, HUMAN);
  }

  if (maximizingPlayer) {
    let value = -Infinity;
    for (const col of orderColumns(cols)) {
      const test = cloneBoard(state);
      const row = getOpenRow(test, col);
      dropPiece(test, row, col, AI);
      value = Math.max(value, minimax(test, depth - 1, alpha, beta, false));
      alpha = Math.max(alpha, value);
      if (alpha >= beta) break;
    }
    return value;
  }

  let value = Infinity;
  for (const col of orderColumns(cols)) {
    const test = cloneBoard(state);
    const row = getOpenRow(test, col);
    dropPiece(test, row, col, HUMAN);
    value = Math.min(value, minimax(test, depth - 1, alpha, beta, true));
    beta = Math.min(beta, value);
    if (alpha >= beta) break;
  }
  return value;
}

function orderColumns(cols) {
  const center = (COLS - 1) / 2;
  return [...cols].sort((a, b) => Math.abs(a - center) - Math.abs(b - center));
}

function scorePosition(state, player) {
  let score = 0;
  const opponent = player === AI ? HUMAN : AI;

  const centerCol = Math.floor(COLS / 2);
  let centerCount = 0;
  for (let r = 0; r < ROWS; r += 1) {
    if (state[r][centerCol] === player) centerCount += 1;
  }
  score += centerCount * 4;

  const windows = collectWindows(state);
  for (const window of windows) {
    score += evaluateWindow(window, player, opponent);
  }

  return score;
}

function collectWindows(state) {
  const windows = [];

  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS - 3; c += 1) {
      windows.push([state[r][c], state[r][c + 1], state[r][c + 2], state[r][c + 3]]);
    }
  }

  for (let r = 0; r < ROWS - 3; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      windows.push([state[r][c], state[r + 1][c], state[r + 2][c], state[r + 3][c]]);
    }
  }

  for (let r = 0; r < ROWS - 3; r += 1) {
    for (let c = 0; c < COLS - 3; c += 1) {
      windows.push([
        state[r][c],
        state[r + 1][c + 1],
        state[r + 2][c + 2],
        state[r + 3][c + 3]
      ]);
    }
  }

  for (let r = 3; r < ROWS; r += 1) {
    for (let c = 0; c < COLS - 3; c += 1) {
      windows.push([
        state[r][c],
        state[r - 1][c + 1],
        state[r - 2][c + 2],
        state[r - 3][c + 3]
      ]);
    }
  }

  return windows;
}

function evaluateWindow(window, player, opponent) {
  const countPlayer = window.filter((x) => x === player).length;
  const countOpponent = window.filter((x) => x === opponent).length;
  const countEmpty = window.filter((x) => x === EMPTY).length;

  if (countPlayer === 4) return 120;
  if (countPlayer === 3 && countEmpty === 1) return 15;
  if (countPlayer === 2 && countEmpty === 2) return 5;

  if (countOpponent === 3 && countEmpty === 1) return -12;
  if (countOpponent === 4) return -120;

  return 0;
}

function getWinningLine(state, player) {
  const directions = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1]
  ];

  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      if (state[row][col] !== player) continue;

      for (const [dr, dc] of directions) {
        const cells = [[row, col]];
        for (let step = 1; step < 4; step += 1) {
          const r = row + dr * step;
          const c = col + dc * step;
          if (r < 0 || r >= ROWS || c < 0 || c >= COLS || state[r][c] !== player) break;
          cells.push([r, c]);
        }
        if (cells.length === 4) return cells;
      }
    }
  }

  return null;
}

function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = soundEnabled ? 0.9 : 0.0001;
    masterGain.connect(audioCtx.destination);
  }

  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function playDrop(player, row) {
  if (!audioCtx || !masterGain || !soundEnabled) return;

  const t = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  const filter = audioCtx.createBiquadFilter();

  osc.type = player === HUMAN ? "triangle" : "square";
  const base = player === HUMAN ? 360 : 240;
  osc.frequency.setValueAtTime(base - row * 12, t);
  osc.frequency.exponentialRampToValueAtTime(base * 0.62, t + 0.1);

  filter.type = "lowpass";
  filter.frequency.value = player === HUMAN ? 1800 : 1200;

  gain.gain.setValueAtTime(0.001, t);
  gain.gain.exponentialRampToValueAtTime(0.11, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);

  osc.start(t);
  osc.stop(t + 0.18);
}

function playChord(freqs, wave, duration = 0.08, volume = 0.08) {
  if (!audioCtx || !masterGain || !soundEnabled) return;

  const now = audioCtx.currentTime;
  for (const freq of freqs) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = wave;
    osc.frequency.value = freq;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(masterGain);

    osc.start(now);
    osc.stop(now + duration + 0.03);
  }
}

function playUiTone(freq, wave, duration = 0.03) {
  if (!audioCtx || !masterGain || !soundEnabled) return;

  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = wave;
  osc.frequency.value = freq;

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.045, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(masterGain);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}
