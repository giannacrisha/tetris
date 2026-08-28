const canvas = document.getElementById("tetris");
const context = canvas.getContext("2d");
const nextCanvas = document.getElementById("next");
const nextContext = nextCanvas.getContext("2d");

const scoreEl = document.getElementById("score");
const linesEl = document.getElementById("lines");
const levelEl = document.getElementById("level");
const restartBtn = document.getElementById("restartBtn");
const overlay = document.getElementById("overlay");
const overlayText = document.getElementById("overlayText");

const COLS = 10;
const ROWS = 20;
const BLOCK_SIZE = 30;
const NEXT_BLOCK_SIZE = 24;

context.scale(BLOCK_SIZE, BLOCK_SIZE);
nextContext.scale(NEXT_BLOCK_SIZE, NEXT_BLOCK_SIZE);

const COLORS = {
  I: "#38bdf8",
  O: "#facc15",
  T: "#c084fc",
  S: "#4ade80",
  Z: "#f87171",
  J: "#60a5fa",
  L: "#fb923c"
};

const SHAPES = {
  I: [
    [0,0,0,0],
    [1,1,1,1],
    [0,0,0,0],
    [0,0,0,0]
  ],
  O: [
    [1,1],
    [1,1]
  ],
  T: [
    [0,1,0],
    [1,1,1],
    [0,0,0]
  ],
  S: [
    [0,1,1],
    [1,1,0],
    [0,0,0]
  ],
  Z: [
    [1,1,0],
    [0,1,1],
    [0,0,0]
  ],
  J: [
    [1,0,0],
    [1,1,1],
    [0,0,0]
  ],
  L: [
    [0,0,1],
    [1,1,1],
    [0,0,0]
  ]
};

function createBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
}

function randomPieceType() {
  const pieces = Object.keys(SHAPES);
  return pieces[Math.floor(Math.random() * pieces.length)];
}

function createPiece(type = randomPieceType()) {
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

function drawCell(ctx, x, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 0.05;
  ctx.strokeRect(x, y, 1, 1);
}

function drawMatrix(matrix, offset, color, ctx = context) {
  matrix.forEach((row, y) => {
    row.forEach((value, x) => {
      if (value) {
        drawCell(ctx, x + offset.x, y + offset.y, color);
      }
    });
  });
}

function drawBoard() {
  context.fillStyle = "#0b1020";
  context.fillRect(0, 0, COLS, ROWS);

  board.forEach((row, y) => {
    row.forEach((cell, x) => {
      if (cell) {
        drawCell(context, x, y, cell);
      }
    });
  });

  drawMatrix(player.matrix, player.pos, COLORS[player.type]);
}

function drawNextPiece() {
  nextContext.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  nextContext.fillStyle = "#0b1020";
  nextContext.fillRect(0, 0, nextCanvas.width, nextCanvas.height);

  const matrix = nextPiece.matrix;
  const offsetX = Math.floor((4 - matrix[0].length) / 2);
  const offsetY = Math.floor((4 - matrix.length) / 2);

  drawMatrix(matrix, { x: offsetX, y: offsetY }, COLORS[nextPiece.type], nextContext);
}

function collide(board, piece) {
  const { matrix, pos } = piece;
  for (let y = 0; y < matrix.length; y++) {
    for (let x = 0; x < matrix[y].length; x++) {
      if (
        matrix[y][x] &&
        (
          board[y + pos.y] === undefined ||
          board[y + pos.y][x + pos.x] === undefined ||
          board[y + pos.y][x + pos.x]
        )
      ) {
        return true;
      }
    }
  }
  return false;
}

function merge(board, piece) {
  piece.matrix.forEach((row, y) => {
    row.forEach((value, x) => {
      if (value) {
        board[y + piece.pos.y][x + piece.pos.x] = COLORS[piece.type];
      }
    });
  });
}

function rotate(matrix) {
  return matrix[0].map((_, i) => matrix.map(row => row[i]).reverse());
}

function playerRotate() {
  const original = player.matrix;
  const rotated = rotate(player.matrix);
  const originalX = player.pos.x;
  let offset = 1;

  player.matrix = rotated;

  while (collide(board, player)) {
    player.pos.x += offset;
    offset = -(offset + (offset > 0 ? 1 : -1));
    if (Math.abs(offset) > player.matrix[0].length) {
      player.matrix = original;
      player.pos.x = originalX;
      return;
    }
  }
}

function clearLines() {
  let linesClearedNow = 0;

  outer: for (let y = board.length - 1; y >= 0; y--) {
    for (let x = 0; x < COLS; x++) {
      if (!board[y][x]) {
        continue outer;
      }
    }

    const row = board.splice(y, 1)[0].fill(0);
    board.unshift(row);
    y++;
    linesClearedNow++;
  }

  if (linesClearedNow > 0) {
    lines += linesClearedNow;
    score += [0, 100, 300, 500, 800][linesClearedNow] * level;
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(100, 1000 - (level - 1) * 80);
    updateStats();
  }
}

function playerDrop() {
  player.pos.y++;
  if (collide(board, player)) {
    player.pos.y--;
    merge(board, player);
    clearLines();
    spawnNextPiece();
    if (collide(board, player)) {
      gameOver = true;
      showOverlay("Game Over<br/>Press Restart");
    }
  }
  dropCounter = 0;
}

function hardDrop() {
  while (!collide(board, player)) {
    player.pos.y++;
  }
  player.pos.y--;
  playerDrop();
}

function playerMove(dir) {
  player.pos.x += dir;
  if (collide(board, player)) {
    player.pos.x -= dir;
  }
}

function spawnNextPiece() {
  player = nextPiece;
  resetPiecePosition(player);
  nextPiece = createPiece();
  drawNextPiece();
}

function updateStats() {
  scoreEl.textContent = score;
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function showOverlay(message) {
  overlayText.innerHTML = message;
  overlay.classList.remove("hidden");
}

function hideOverlay() {
  overlay.classList.add("hidden");
}

let board = createBoard();
let player = createPiece();
let nextPiece = createPiece();
let score = 0;
let lines = 0;
let level = 1;
let dropCounter = 0;
let dropInterval = 1000;
let lastTime = 0;
let paused = false;
let gameOver = false;

resetPiecePosition(player);
drawNextPiece();
updateStats();

function update(time = 0) {
  if (paused || gameOver) {
    drawBoard();
    requestAnimationFrame(update);
    return;
  }

  const deltaTime = time - lastTime;
  lastTime = time;
  dropCounter += deltaTime;

  if (dropCounter > dropInterval) {
    playerDrop();
  }

  drawBoard();
  requestAnimationFrame(update);
}

document.addEventListener("keydown", event => {
  if (gameOver) return;

  if (event.key === "p" || event.key === "P") {
    paused = !paused;
    if (paused) {
      showOverlay("Paused");
    } else {
      hideOverlay();
    }
    return;
  }

  if (paused) return;

  if (event.key === "ArrowLeft") {
    playerMove(-1);
  } else if (event.key === "ArrowRight") {
    playerMove(1);
  } else if (event.key === "ArrowDown") {
    playerDrop();
  } else if (event.key === "ArrowUp") {
    playerRotate();
  } else if (event.key === " ") {
    hardDrop();
  }
});

restartBtn.addEventListener("click", restartGame);

function restartGame() {
  board = createBoard();
  player = createPiece();
  nextPiece = createPiece();
  score = 0;
  lines = 0;
  level = 1;
  dropCounter = 0;
  dropInterval = 1000;
  lastTime = 0;
  paused = false;
  gameOver = false;
  resetPiecePosition(player);
  drawNextPiece();
  updateStats();
  hideOverlay();
}

update();