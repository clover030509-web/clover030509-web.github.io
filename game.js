(function () {
  const GRID_SIZE = 20;
  const MOVE_MS = 120;
  const ENEMY_MIN_MS = 5000;
  const ENEMY_MAX_MS = 10000;
  const ENEMY_RESPAWN_DELAY = 3000;
  const STORAGE_KEY = 'clover-web-snake-high-score';
  const DIRECTIONS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  };
  const KEY_TO_DIR = {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    w: 'up',
    a: 'left',
    s: 'down',
    d: 'right',
    W: 'up',
    A: 'left',
    S: 'down',
    D: 'right',
  };

  function init(root) {
    if (!root) return;

    const canvas = root.querySelector('[data-snake-canvas]');
    const overlay = root.querySelector('[data-overlay]');
    const scoreEl = root.querySelector('[data-score]');
    const highScoreEl = root.querySelector('[data-high-score]');
    const statusEl = root.querySelector('[data-status]');
    const enemyCountEl = root.querySelector('[data-enemy-count]');
    const startBtn = root.querySelector('[data-action="start"]');
    const pauseBtn = root.querySelector('[data-action="pause"]');
    const restartBtn = root.querySelector('[data-action="restart"]');
    const directionButtons = root.querySelectorAll('[data-direction]');
    const stage = root.querySelector('.board-frame');
    const context = canvas.getContext('2d');

    let loopId = null;
    let respawnId = null;
    let resizeObserver = null;
    let devicePixelRatio = window.devicePixelRatio || 1;
    let boardPx = 480;

    const state = {
      started: false,
      paused: false,
      gameOver: false,
      score: 0,
      highScore: Number(localStorage.getItem(STORAGE_KEY) || 0),
      snake: [],
      direction: DIRECTIONS.right,
      queuedDirection: DIRECTIONS.right,
      food: null,
      enemies: [],
    };

    function randomInt(min, max) {
      return Math.floor(Math.random() * (max - min + 1)) + min;
    }

    function sameCell(a, b) {
      return a.x === b.x && a.y === b.y;
    }

    function cloneDir(direction) {
      return { x: direction.x, y: direction.y };
    }

    function isOpposite(next, current) {
      return next.x + current.x === 0 && next.y + current.y === 0;
    }

    function updateHud(message) {
      scoreEl.textContent = String(state.score);
      highScoreEl.textContent = String(state.highScore);
      statusEl.textContent = message;
      enemyCountEl.textContent = String(state.enemies.filter((enemy) => enemy.alive).length);
    }

    function setOverlay(message, hidden) {
      overlay.textContent = message;
      overlay.classList.toggle('is-hidden', hidden);
    }

    function saveHighScore() {
      localStorage.setItem(STORAGE_KEY, String(state.highScore));
    }

    function occupiedBySnake(cell) {
      return state.snake.some((segment) => sameCell(segment, cell));
    }

    function occupiedByEnemy(cell, enemyList = state.enemies) {
      return enemyList.some((enemy) => enemy.alive && sameCell(enemy, cell));
    }

    function occupiedByFood(cell) {
      return state.food && sameCell(state.food, cell);
    }

    function randomEmptyCell(enemyList = state.enemies) {
      for (let attempts = 0; attempts < 500; attempts += 1) {
        const candidate = {
          x: randomInt(0, GRID_SIZE - 1),
          y: randomInt(0, GRID_SIZE - 1),
        };
        if (!occupiedBySnake(candidate) && !occupiedByEnemy(candidate, enemyList) && !occupiedByFood(candidate)) {
          return candidate;
        }
      }
      return { x: 0, y: 0 };
    }

    function spawnFood(enemyList = state.enemies) {
      return randomEmptyCell(enemyList);
    }

    function createEnemy() {
      const dirs = Object.values(DIRECTIONS);
      return {
        x: 0,
        y: 0,
        direction: cloneDir(dirs[randomInt(0, dirs.length - 1)]),
        alive: true,
        fading: false,
        flashUntil: 0,
        moveAt: 0,
        expiresAt: Date.now() + randomInt(ENEMY_MIN_MS, ENEMY_MAX_MS),
      };
    }

    function spawnEnemies() {
      const enemies = [];
      while (enemies.length < 4) {
        const enemy = createEnemy();
        const cell = randomEmptyCell(enemies);
        enemy.x = cell.x;
        enemy.y = cell.y;
        if (!enemies.some((item) => sameCell(item, enemy))) {
          enemies.push(enemy);
        }
      }
      return enemies;
    }

    function cancelRespawn() {
      if (respawnId) {
        clearTimeout(respawnId);
        respawnId = null;
      }
    }

    function ensureRespawn() {
      const aliveCount = state.enemies.filter((enemy) => enemy.alive).length;
      if (aliveCount === 0 && !respawnId) {
        respawnId = setTimeout(() => {
          state.enemies = spawnEnemies();
          respawnId = null;
          updateHud(state.gameOver ? 'Game Over' : state.paused ? 'Paused' : 'Playing');
          render();
        }, ENEMY_RESPAWN_DELAY);
      }
    }

    function setBoardSize() {
      const width = stage.clientWidth - 28;
      const size = Math.max(280, Math.min(520, Math.floor(width)));
      boardPx = size;
      devicePixelRatio = window.devicePixelRatio || 1;
      canvas.width = Math.round(size * devicePixelRatio);
      canvas.height = Math.round(size * devicePixelRatio);
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
      context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      render();
    }

    function resetRound({ keepOverlay = false } = {}) {
      cancelRespawn();
      state.started = false;
      state.paused = false;
      state.gameOver = false;
      state.score = 0;
      state.direction = cloneDir(DIRECTIONS.right);
      state.queuedDirection = cloneDir(DIRECTIONS.right);
      state.snake = [
        { x: 8, y: 10 },
        { x: 7, y: 10 },
        { x: 6, y: 10 },
      ];
      state.enemies = spawnEnemies();
      state.food = spawnFood(state.enemies);
      if (!keepOverlay) {
        setOverlay('Press Start to begin.', false);
      }
      updateHud('Ready');
      render();
    }

    function clearLoop() {
      if (loopId) {
        clearInterval(loopId);
        loopId = null;
      }
    }

    function ensureLoop() {
      if (!loopId) {
        loopId = setInterval(tick, MOVE_MS);
      }
    }

    function startGame() {
      if (state.gameOver || !state.started) {
        resetRound({ keepOverlay: true });
        state.started = true;
      }
      state.paused = false;
      updateHud('Playing');
      setOverlay('Playing', true);
      ensureLoop();
      render();
    }

    function pauseGame() {
      if (!state.started || state.gameOver) return;
      state.paused = !state.paused;
      if (state.paused) {
        clearLoop();
        updateHud('Paused');
        setOverlay('Paused. Press Start or Pause to resume.', false);
      } else {
        updateHud('Playing');
        setOverlay('Playing', true);
        ensureLoop();
      }
      render();
    }

    function restartGame() {
      clearLoop();
      resetRound({ keepOverlay: true });
      state.started = true;
      state.paused = false;
      updateHud('Playing');
      setOverlay('Playing', true);
      ensureLoop();
      render();
    }

    function endGame() {
      state.gameOver = true;
      state.started = true;
      state.paused = false;
      clearLoop();
      if (state.score > state.highScore) {
        state.highScore = state.score;
        saveHighScore();
      }
      updateHud('Game Over');
      setOverlay('Game over. Press Restart.', false);
      render();
    }

    function queueDirection(name) {
      const next = DIRECTIONS[name];
      if (!next) return;
      const current = state.queuedDirection || state.direction;
      if (isOpposite(next, current)) return;
      state.queuedDirection = cloneDir(next);
    }

    function moveSnake() {
      state.direction = cloneDir(state.queuedDirection);
      const head = state.snake[0];
      const nextHead = {
        x: head.x + state.direction.x,
        y: head.y + state.direction.y,
      };

      if (nextHead.x < 0 || nextHead.x >= GRID_SIZE || nextHead.y < 0 || nextHead.y >= GRID_SIZE) {
        endGame();
        return;
      }

      if (state.snake.some((segment) => sameCell(segment, nextHead))) {
        endGame();
        return;
      }

      state.snake.unshift(nextHead);

      if (sameCell(nextHead, state.food)) {
        state.score += 10;
        state.food = spawnFood();
        if (state.score > state.highScore) {
          state.highScore = state.score;
          saveHighScore();
        }
      } else {
        state.snake.pop();
      }
    }

    function randomTurn(enemy) {
      const directions = Object.values(DIRECTIONS);
      const valid = directions.filter((dir) => {
        const nextX = enemy.x + dir.x;
        const nextY = enemy.y + dir.y;
        return nextX >= 0 && nextX < GRID_SIZE && nextY >= 0 && nextY < GRID_SIZE;
      });
      if (valid.length === 0) return;
      enemy.direction = cloneDir(valid[randomInt(0, valid.length - 1)]);
    }

    function killEnemy(enemy, reason) {
      if (!enemy.alive) return;
      enemy.alive = false;
      enemy.fading = true;
      enemy.flashUntil = Date.now() + (reason === 'collision' ? 500 : 420);
    }

    function updateEnemies() {
      const now = Date.now();

      state.enemies.forEach((enemy) => {
        if (enemy.alive) {
          if (now >= enemy.expiresAt) {
            killEnemy(enemy, 'timeout');
          } else if (now >= enemy.moveAt) {
            if (Math.random() < 0.35) {
              randomTurn(enemy);
            }

            const next = {
              x: enemy.x + enemy.direction.x,
              y: enemy.y + enemy.direction.y,
            };

            if (next.x < 0 || next.x >= GRID_SIZE || next.y < 0 || next.y >= GRID_SIZE) {
              randomTurn(enemy);
            } else {
              enemy.x = next.x;
              enemy.y = next.y;
            }

            enemy.moveAt = now + randomInt(160, 320);
          }

          const head = state.snake[0];
          if (head && sameCell(head, enemy)) {
            killEnemy(enemy, 'collision');
            state.score += 5;
            if (state.score > state.highScore) {
              state.highScore = state.score;
              saveHighScore();
            }
          }
        }
      });

      state.enemies = state.enemies.filter((enemy) => {
        if (enemy.alive) return true;
        return now < enemy.flashUntil;
      });

      ensureRespawn();
      updateHud(state.gameOver ? 'Game Over' : state.paused ? 'Paused' : state.started ? 'Playing' : 'Ready');
    }

    function tick() {
      if (!state.started || state.paused || state.gameOver) return;
      moveSnake();
      if (state.gameOver) return;
      updateEnemies();
      render();
      updateHud('Playing');
    }

    function drawCell(x, y, radius, fill, stroke = 'transparent') {
      const size = boardPx / GRID_SIZE;
      const inset = 3;
      const px = x * size + inset;
      const py = y * size + inset;
      const cellSize = size - inset * 2;
      context.beginPath();
      context.roundRect(px, py, cellSize, cellSize, radius);
      context.fillStyle = fill;
      context.fill();
      if (stroke !== 'transparent') {
        context.strokeStyle = stroke;
        context.lineWidth = 1;
        context.stroke();
      }
    }

    function renderBoard() {
      const size = boardPx / GRID_SIZE;
      context.clearRect(0, 0, boardPx, boardPx);

      const gradient = context.createLinearGradient(0, 0, boardPx, boardPx);
      gradient.addColorStop(0, '#fffaf5');
      gradient.addColorStop(1, '#f2eadf');
      context.fillStyle = gradient;
      context.fillRect(0, 0, boardPx, boardPx);

      context.strokeStyle = 'rgba(90, 102, 108, 0.08)';
      context.lineWidth = 1;
      for (let i = 0; i <= GRID_SIZE; i += 1) {
        const offset = i * size;
        context.beginPath();
        context.moveTo(offset, 0);
        context.lineTo(offset, boardPx);
        context.stroke();
        context.beginPath();
        context.moveTo(0, offset);
        context.lineTo(boardPx, offset);
        context.stroke();
      }
    }

    function render() {
      renderBoard();

      if (state.food) {
        drawCell(state.food.x, state.food.y, 999, '#efb39d', '#e09176');
      }

      state.enemies.forEach((enemy) => {
        const fading = !enemy.alive;
        const pulse = fading ? 0.55 : Math.max(0.5, Math.abs(Math.sin(Date.now() / 180)));
        const fill = fading ? `rgba(247, 189, 164, ${pulse})` : `rgba(132, 187, 173, ${0.9})`;
        const stroke = fading ? 'rgba(223, 141, 112, 0.8)' : 'rgba(79, 121, 111, 0.65)';
        drawCell(enemy.x, enemy.y, 14, fill, stroke);
      });

      state.snake.forEach((segment, index) => {
        const alpha = index === 0 ? 1 : Math.max(0.62, 1 - index * 0.08);
        const fill = index === 0
          ? `rgba(88, 137, 123, ${alpha})`
          : `rgba(147, 205, 189, ${alpha})`;
        const stroke = index === 0 ? 'rgba(55, 92, 84, 0.55)' : 'rgba(118, 170, 157, 0.35)';
        drawCell(segment.x, segment.y, 15, fill, stroke);
      });
    }

    function onKeydown(event) {
      if (KEY_TO_DIR[event.key]) {
        event.preventDefault();
        queueDirection(KEY_TO_DIR[event.key]);
        if (!state.started || state.gameOver) {
          startGame();
        }
      }

      if (event.key === ' ') {
        event.preventDefault();
        if (!state.started || state.gameOver) {
          startGame();
        } else {
          pauseGame();
        }
      }

      if (event.key === 'Enter') {
        event.preventDefault();
        if (state.gameOver) {
          restartGame();
        } else if (!state.started) {
          startGame();
        }
      }
    }

    startBtn?.addEventListener('click', startGame);
    pauseBtn?.addEventListener('click', pauseGame);
    restartBtn?.addEventListener('click', restartGame);

    directionButtons.forEach((button) => {
      const dir = button.getAttribute('data-direction');
      button.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        queueDirection(dir);
        if (!state.started || state.gameOver) {
          startGame();
        }
      });
    });

    window.addEventListener('keydown', onKeydown);
    window.addEventListener('resize', setBoardSize);

    if ('ResizeObserver' in window) {
      resizeObserver = new ResizeObserver(() => setBoardSize());
      resizeObserver.observe(stage);
    }

    resetRound();
    state.highScore = Number(localStorage.getItem(STORAGE_KEY) || 0);
    updateHud('Ready');
    setOverlay('Press Start to begin.', false);
    setBoardSize();

    root.addEventListener('pointerdown', () => {
      if (!state.started && !state.gameOver) {
        root.setAttribute('data-focused', 'true');
      }
    });

    window.addEventListener('beforeunload', () => {
      clearLoop();
      cancelRespawn();
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
    });
  }

  window.CloverSnakeGame = {
    init,
  };
})();
