/* Tetris — keyboard + touch, responsive canvas. */

const COLS = 10;
const ROWS = 20;
const LOCK_DELAY = 500;   // ms a grounded piece waits before locking
const MAX_LOCK_RESETS = 15;

// Earthy palettes drawn from the giannacrisha.com neutrals, one per theme:
// deep tones read on the cream well, lifted tones on the dark one. Both were
// checked for contrast against their own background (light min 3.3:1, dark
// min 4.5:1) and for pairwise separation, so no two pieces get confusable
// (tightest pair 24 dE light, 20 dE dark).
const PALETTES = {
  light: {
    I: "#48796b",   // verdigris
    O: "#a7781b",   // ochre
    T: "#77527e",   // dusty plum
    S: "#63753a",   // olive
    Z: "#772218",   // oxblood
    J: "#3d5573",   // slate indigo
    L: "#a34d14"    // burnt clay
  },
  dark: {
    I: "#8ab9a9",
    O: "#dcb04a",
    T: "#b992c0",
    S: "#a2b56e",
    Z: "#c96a51",
    J: "#7e9bc7",
    L: "#dd9046"
  }
};

let pieceColors = PALETTES.light;

const SHAPES = {
  I: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],
  O: [[1,1],[1,1]],
  T: [[0,1,0],[1,1,1],[0,0,0]],
  S: [[0,1,1],[1,1,0],[0,0,0]],
  Z: [[1,1,0],[0,1,1],[0,0,0]],
  J: [[1,0,0],[1,1,1],[0,0,0]],
  L: [[0,0,1],[1,1,1],[0,0,0]]
};

// Offsets tried when a rotation would collide (simple wall/floor kicks).
const KICKS = [[0,0],[-1,0],[1,0],[-2,0],[2,0],[0,-1],[-1,-1],[1,-1]];

const canvas = document.getElementById("tetris");
const context = canvas.getContext("2d");
const nextCanvas = document.getElementById("next");
const nextContext = nextCanvas.getContext("2d");
const holdCanvas = document.getElementById("hold");
const holdContext = holdCanvas.getContext("2d");

const scoreEl = document.getElementById("score");
const bestEl = document.getElementById("best");
const linesEl = document.getElementById("lines");
const levelEl = document.getElementById("level");
const restartBtn = document.getElementById("restartBtn");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayNote = document.getElementById("overlayNote");
const boardWrap = document.querySelector(".board-wrap");
const themeToggle = document.getElementById("themeToggle");

let blockSize = 30;

let board, player, nextPiece, holdPiece, bag;
let score, lines, level, best;
let dropCounter, dropInterval, lockCounter, lockResets, lastTime;
let paused, gameOver, holdUsed;

/* ---------- theme ----------
   The canvas paints with literal colours, so the tokens the CSS owns are
   read back out of the custom properties whenever the theme changes. */

const THEME_KEY = "tetris.theme";
const themeColors = { well: "#f3ead9", grid: "rgba(144,100,47,0.13)" };

function readThemeColors() {
  const cs = getComputedStyle(document.documentElement);
  const well = cs.getPropertyValue("--well").trim();
  const grid = cs.getPropertyValue("--grid").trim();
  if (well) themeColors.well = well;
  if (grid) themeColors.grid = grid;
}

function currentTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function setTheme(mode, persist = true) {
  document.documentElement.setAttribute("data-theme", mode);
  pieceColors = PALETTES[mode] || PALETTES.light;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", mode === "dark" ? "#1a1a1a" : "#fffdfa");
  if (persist) {
    try { localStorage.setItem(THEME_KEY, mode); } catch (e) { /* no storage */ }
  }
  readThemeColors();
  if (board) draw();
}

function initTheme() {
  let stored = null;
  try { stored = localStorage.getItem(THEME_KEY); } catch (e) { /* no storage */ }
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  setTheme(stored || (prefersDark ? "dark" : "light"), false);

  // follow the OS only while the player hasn't picked a side themselves
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", event => {
    let explicit = null;
    try { explicit = localStorage.getItem(THEME_KEY); } catch (e) { /* no storage */ }
    if (!explicit) setTheme(event.matches ? "dark" : "light", false);
  });
}

/* ---------- persistence ---------- */

function loadBest() {
  try {
    return parseInt(localStorage.getItem("tetris.best") || "0", 10) || 0;
  } catch (e) {
    return 0;
  }
}

function saveBest(value) {
  try {
    localStorage.setItem("tetris.best", String(value));
  } catch (e) {
    /* storage unavailable (private mode) — keep playing without persistence */
  }
}

/* ---------- pieces ---------- */

function createBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
}

// 7-bag randomiser: every batch of 7 contains each piece exactly once,
// so you never get a long drought of the piece you need.
function refillBag() {
  bag = Object.keys(SHAPES);
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
}

function nextFromBag() {
  if (!bag || bag.length === 0) refillBag();
  return bag.pop();
}

function createPiece(type = nextFromBag()) {
  return {
    type,
    matrix: SHAPES[type].map(row => [...row]),
    pos: { x: 0, y: 0 }
  };
}

function resetPiecePosition(piece) {
  piece.pos.y = 0;
  piece.pos.x = Math.floor((COLS - piece.matrix[0].length) / 2);
}

/* ---------- geometry ---------- */

function collide(board, piece, offsetX = 0, offsetY = 0) {
  const { matrix, pos } = piece;
  for (let y = 0; y < matrix.length; y++) {
    for (let x = 0; x < matrix[y].length; x++) {
      if (!matrix[y][x]) continue;
      const boardY = y + pos.y + offsetY;
      const boardX = x + pos.x + offsetX;
      if (boardX < 0 || boardX >= COLS || boardY >= ROWS) return true;
      if (boardY >= 0 && board[boardY][boardX]) return true;
    }
  }
  return false;
}

// Cells hold the piece letter rather than a colour, so a locked stack
// repaints correctly when the palette swaps with the theme.
function merge(board, piece) {
  piece.matrix.forEach((row, y) => {
    row.forEach((value, x) => {
      if (value && y + piece.pos.y >= 0) {
        board[y + piece.pos.y][x + piece.pos.x] = piece.type;
      }
    });
  });
}

function rotateMatrix(matrix, dir) {
  const rotated = matrix[0].map((_, i) => matrix.map(row => row[i]));
  return dir > 0 ? rotated.map(row => row.reverse()) : rotated.reverse();
}

function ghostDropDistance() {
  let distance = 0;
  while (!collide(board, player, 0, distance + 1)) distance++;
  return distance;
}

function isGrounded() {
  return collide(board, player, 0, 1);
}

/* ---------- rendering ---------- */

function sizeCanvas(cnv, ctx, cssWidth, cssHeight, unit) {
  const dpr = window.devicePixelRatio || 1;
  cnv.width = Math.round(cssWidth * dpr);
  cnv.height = Math.round(cssHeight * dpr);
  cnv.style.width = cssWidth + "px";
  cnv.style.height = cssHeight + "px";
  ctx.setTransform(unit * dpr, 0, 0, unit * dpr, 0, 0);
}

function resize() {
  const narrow = window.innerWidth < 760;
  const availW = narrow
    ? window.innerWidth - 24
    : window.innerWidth - 264 - 76;

  // Preview size depends only on the breakpoint, so set it first — the panel
  // height measured below then already accounts for it.
  const previewUnit = narrow ? 14 : 22;
  sizeCanvas(nextCanvas, nextContext, previewUnit * 4, previewUnit * 4, previewUnit);
  sizeCanvas(holdCanvas, holdContext, previewUnit * 4, previewUnit * 4, previewUnit);

  // Measure the actual surrounding chrome rather than assuming a fixed
  // reserve, so the well fills whatever height is genuinely left over.
  let availH;
  if (narrow) {
    const container = document.querySelector(".game-container");
    const cs = getComputedStyle(container);
    const gaps =
      parseFloat(cs.rowGap || 0) +
      parseFloat(cs.paddingTop) +
      parseFloat(cs.paddingBottom);
    const chrome =
      document.querySelector(".panel-left").offsetHeight +
      document.getElementById("touchControls").offsetHeight +
      gaps + 4;
    availH = window.innerHeight - chrome;
  } else {
    availH = window.innerHeight - 44;
  }

  blockSize = Math.floor(Math.min(availW / COLS, availH / ROWS));
  blockSize = Math.max(10, Math.min(34, blockSize));

  sizeCanvas(canvas, context, COLS * blockSize, ROWS * blockSize, blockSize);
  boardWrap.style.width = COLS * blockSize + "px";
  boardWrap.style.height = ROWS * blockSize + "px";

  draw();
}

// Soft-cornered tiles, matching the 8-24px radii used across the site.
function cellPath(ctx, x, y, inset, radius) {
  const size = 1 - inset * 2;
  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(x + inset, y + inset, size, size, radius);
  } else {
    ctx.rect(x + inset, y + inset, size, size);
  }
}

function drawCell(ctx, x, y, color) {
  cellPath(ctx, x, y, 0.045, 0.17);
  ctx.fillStyle = color;
  ctx.fill();

  // a single soft vertical sheen reads better on warm tones than hard edges
  ctx.save();
  ctx.clip();
  const sheen = ctx.createLinearGradient(x, y, x, y + 1);
  sheen.addColorStop(0, "rgba(255,255,255,0.24)");
  sheen.addColorStop(0.55, "rgba(255,255,255,0.03)");
  sheen.addColorStop(1, "rgba(0,0,0,0.16)");
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, 1, 1);
  ctx.restore();
}

// The ghost is an outline rather than a wash — cleaner on a pale well.
function drawGhostCell(ctx, x, y, color) {
  ctx.save();
  ctx.globalAlpha = 0.42;
  cellPath(ctx, x, y, 0.12, 0.13);
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.075;
  ctx.stroke();
  ctx.restore();
}

function drawGrid() {
  context.strokeStyle = themeColors.grid;
  context.lineWidth = 0.025;
  for (let x = 1; x < COLS; x++) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, ROWS);
    context.stroke();
  }
  for (let y = 1; y < ROWS; y++) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(COLS, y);
    context.stroke();
  }
}

function drawMatrix(matrix, offset, color, ctx) {
  matrix.forEach((row, y) => {
    row.forEach((value, x) => {
      if (value) drawCell(ctx, x + offset.x, y + offset.y, color);
    });
  });
}

function drawGhost() {
  const distance = ghostDropDistance();
  if (distance === 0) return;
  const color = pieceColors[player.type];
  player.matrix.forEach((row, y) => {
    row.forEach((value, x) => {
      if (value) {
        drawGhostCell(context, x + player.pos.x, y + player.pos.y + distance, color);
      }
    });
  });
}

function draw() {
  context.fillStyle = themeColors.well;
  context.fillRect(0, 0, COLS, ROWS);
  drawGrid();

  board.forEach((row, y) => {
    row.forEach((cell, x) => {
      if (cell) drawCell(context, x, y, pieceColors[cell]);
    });
  });

  if (!gameOver) drawGhost();
  drawMatrix(player.matrix, player.pos, pieceColors[player.type], context);

  drawPreview(nextContext, nextPiece);
  drawPreview(holdContext, holdPiece);
}

function drawPreview(ctx, piece) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
  if (!piece) return;

  const matrix = piece.matrix;
  // trim empty rows/cols so every piece sits centred in the 4x4 preview
  const cells = [];
  matrix.forEach((row, y) => row.forEach((v, x) => { if (v) cells.push([x, y]); }));
  const minX = Math.min(...cells.map(c => c[0]));
  const maxX = Math.max(...cells.map(c => c[0]));
  const minY = Math.min(...cells.map(c => c[1]));
  const maxY = Math.max(...cells.map(c => c[1]));
  const offsetX = (4 - (maxX - minX + 1)) / 2 - minX;
  const offsetY = (4 - (maxY - minY + 1)) / 2 - minY;

  drawMatrix(matrix, { x: offsetX, y: offsetY }, pieceColors[piece.type], ctx);
}

/* ---------- game actions ---------- */

function resetLockTimer() {
  if (isGrounded() && lockResets < MAX_LOCK_RESETS) {
    lockCounter = 0;
    lockResets++;
  }
}

function playerMove(dir) {
  if (collide(board, player, dir, 0)) return false;
  player.pos.x += dir;
  resetLockTimer();
  return true;
}

function playerRotate(dir) {
  const original = player.matrix;
  const originalX = player.pos.x;
  const originalY = player.pos.y;
  player.matrix = rotateMatrix(player.matrix, dir);

  for (const [kx, ky] of KICKS) {
    player.pos.x = originalX + kx;
    player.pos.y = originalY + ky;
    if (!collide(board, player)) {
      resetLockTimer();
      return true;
    }
  }

  player.matrix = original;
  player.pos.x = originalX;
  player.pos.y = originalY;
  return false;
}

function softDrop() {
  if (collide(board, player, 0, 1)) return;
  player.pos.y++;
  score++;
  dropCounter = 0;
  updateStats();
}

function hardDrop() {
  const distance = ghostDropDistance();
  player.pos.y += distance;
  score += distance * 2;
  lockPiece();
}

function step() {
  if (!collide(board, player, 0, 1)) {
    player.pos.y++;
  }
  dropCounter = 0;
}

function lockPiece() {
  merge(board, player);
  clearLines();
  spawnPiece();
}

function clearLines() {
  let cleared = 0;

  for (let y = board.length - 1; y >= 0; y--) {
    if (board[y].every(cell => cell !== 0)) {
      board.splice(y, 1);
      board.unshift(Array(COLS).fill(0));
      y++;
      cleared++;
    }
  }

  if (cleared > 0) {
    lines += cleared;
    score += [0, 100, 300, 500, 800][cleared] * level;
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(80, 1000 - (level - 1) * 75);
  }
  updateStats();
}

function spawnPiece() {
  player = nextPiece;
  resetPiecePosition(player);
  nextPiece = createPiece();
  holdUsed = false;
  dropCounter = 0;
  lockCounter = 0;
  lockResets = 0;

  if (collide(board, player)) endGame();
}

function holdCurrent() {
  if (holdUsed || gameOver) return;
  const incoming = holdPiece;
  holdPiece = createPiece(player.type);

  if (incoming) {
    player = incoming;
  } else {
    player = nextPiece;
    nextPiece = createPiece();
  }

  resetPiecePosition(player);
  holdUsed = true;
  dropCounter = 0;
  lockCounter = 0;
  lockResets = 0;

  if (collide(board, player)) endGame();
}

function endGame() {
  gameOver = true;
  if (score > best) {
    best = score;
    saveBest(best);
    updateStats();
  }
  showOverlay("game over", "score " + score + " · press R to play again");
}

function togglePause(force) {
  if (gameOver) return;
  paused = force === undefined ? !paused : force;
  if (paused) {
    showOverlay("paused", "press P to resume");
  } else {
    hideOverlay();
  }
}

function updateStats() {
  scoreEl.textContent = score;
  bestEl.textContent = best;
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function showOverlay(title, note = "") {
  overlayTitle.textContent = title;
  overlayNote.textContent = note;
  overlay.classList.remove("hidden");
}

function hideOverlay() {
  overlay.classList.add("hidden");
}

/* ---------- loop ---------- */

function update(time = 0) {
  // lastTime is re-based on resume/restart so a long pause never
  // banks up delta and slams the piece down on the first frame back.
  const deltaTime = Math.max(0, Math.min(time - lastTime, 100));
  lastTime = time;

  if (!paused && !gameOver) {
    dropCounter += deltaTime;
    if (dropCounter >= dropInterval) step();

    if (isGrounded()) {
      lockCounter += deltaTime;
      if (lockCounter >= LOCK_DELAY) lockPiece();
    } else {
      lockCounter = 0;
      lockResets = 0;
    }
  }

  draw();
  requestAnimationFrame(update);
}

/* ---------- input ---------- */

const KEY_ACTIONS = {
  ArrowLeft: () => playerMove(-1),
  ArrowRight: () => playerMove(1),
  ArrowDown: softDrop,
  ArrowUp: () => playerRotate(1),
  x: () => playerRotate(1),
  X: () => playerRotate(1),
  z: () => playerRotate(-1),
  Z: () => playerRotate(-1),
  " ": hardDrop,
  c: holdCurrent,
  C: holdCurrent
};

const PREVENT_DEFAULT_KEYS = new Set([
  "ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", " ", "PageUp", "PageDown"
]);

document.addEventListener("keydown", event => {
  if (PREVENT_DEFAULT_KEYS.has(event.key)) event.preventDefault();

  if (event.key === "r" || event.key === "R") {
    restartGame();
    return;
  }
  if (event.key === "p" || event.key === "P") {
    togglePause();
    return;
  }
  if (paused || gameOver) return;

  const action = KEY_ACTIONS[event.key];
  if (action) action();
});

// Touch buttons. Left/right/soft-drop auto-repeat while held.
const TOUCH_ACTIONS = {
  left: () => playerMove(-1),
  right: () => playerMove(1),
  softDrop: softDrop,
  hardDrop: hardDrop,
  rotateCW: () => playerRotate(1),
  rotateCCW: () => playerRotate(-1),
  hold: holdCurrent,
  pause: () => togglePause()
};
const REPEATABLE = new Set(["left", "right", "softDrop"]);

document.querySelectorAll(".tbtn").forEach(btn => {
  const action = btn.dataset.action;
  let repeatTimer = null;
  let delayTimer = null;

  const fire = () => {
    if (action !== "pause" && (paused || gameOver)) return;
    TOUCH_ACTIONS[action]();
  };

  const stop = () => {
    clearTimeout(delayTimer);
    clearInterval(repeatTimer);
    delayTimer = repeatTimer = null;
  };

  btn.addEventListener("pointerdown", event => {
    event.preventDefault();
    btn.setPointerCapture(event.pointerId);
    fire();
    if (REPEATABLE.has(action)) {
      delayTimer = setTimeout(() => {
        repeatTimer = setInterval(fire, 60);
      }, 170);
    }
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach(type =>
    btn.addEventListener(type, stop)
  );
});

// Swipe / tap directly on the board.
let touchStart = null;
canvas.addEventListener("pointerdown", event => {
  if (event.pointerType === "mouse") return;   // mouse clicks on the board do nothing
  touchStart = { x: event.clientX, y: event.clientY, time: performance.now() };
});
canvas.addEventListener("pointerup", event => {
  if (!touchStart || paused || gameOver) { touchStart = null; return; }
  const dx = event.clientX - touchStart.x;
  const dy = event.clientY - touchStart.y;
  const elapsed = performance.now() - touchStart.time;
  const threshold = blockSize;

  if (Math.abs(dx) < threshold && Math.abs(dy) < threshold && elapsed < 300) {
    playerRotate(1);                       // tap = rotate
  } else if (Math.abs(dx) > Math.abs(dy)) {
    const steps = Math.trunc(dx / threshold);
    for (let i = 0; i < Math.abs(steps); i++) playerMove(Math.sign(steps));
  } else if (dy > threshold * 3) {
    hardDrop();                            // long swipe down = hard drop
  } else if (dy > threshold) {
    softDrop();
  }
  touchStart = null;
});

themeToggle.addEventListener("click", () => {
  setTheme(currentTheme() === "dark" ? "light" : "dark");
  themeToggle.blur();
});

restartBtn.addEventListener("click", () => {
  restartGame();
  restartBtn.blur();   // otherwise Space would re-trigger the button
});

overlay.addEventListener("click", () => {
  if (gameOver) restartGame();
  else if (paused) togglePause(false);
});

window.addEventListener("resize", resize);
window.addEventListener("orientationchange", resize);
window.addEventListener("blur", () => togglePause(true));

/* ---------- start ---------- */

function restartGame() {
  board = createBoard();
  refillBag();
  player = createPiece();
  nextPiece = createPiece();
  holdPiece = null;
  score = 0;
  lines = 0;
  level = 1;
  dropCounter = 0;
  dropInterval = 1000;
  lockCounter = 0;
  lockResets = 0;
  lastTime = performance.now();
  paused = false;
  gameOver = false;
  holdUsed = false;
  resetPiecePosition(player);
  updateStats();
  hideOverlay();
}

best = loadBest();
initTheme();
restartGame();
resize();
requestAnimationFrame(time => {
  lastTime = time;
  update(time);
});
