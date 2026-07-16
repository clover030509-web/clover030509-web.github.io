(function () {
  const STORAGE_KEY = 'clover-web-rainbow-high-score';
  const PLAYER_RADIUS = 16;
  const ENEMY_RADIUS = 12;
  const PLAYER_SPEED = 280;
  const ENEMY_MIN_MS = 5000;
  const ENEMY_MAX_MS = 10000;
  const ENEMY_RESPAWN_DELAY = 3000;
  const DIRECTIONS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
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

    let rafId = null;
    let respawnId = null;
    let resizeObserver = null;
    let lastFrame = performance.now();
    let boardSize = 480;

    const state = {
      started: false,
      paused: false,
      gameOver: false,
      elapsedMs: 0,
      highScore: Number(localStorage.getItem(STORAGE_KEY) || 0),
      player: { x: 0, y: 0, targetX: 0, targetY: 0 },
      enemies: [],
    };

    function clamp(value, min, max) {
      return Math.max(min, Math.min(max, value));
    }

    function randomInt(min, max) {
      return Math.floor(Math.random() * (max - min + 1)) + min;
    }

    function distance(a, b) {
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      return Math.hypot(dx, dy);
    }

    function setOverlay(message, hidden) {
      overlay.textContent = message;
      overlay.classList.toggle('is-hidden', hidden);
    }

    function updateHud(message) {
      const score = Math.floor(state.elapsedMs / 1000);
      scoreEl.textContent = String(score);
      highScoreEl.textContent = String(state.highScore);
      statusEl.textContent = message;
      enemyCountEl.textContent = String(state.enemies.filter((enemy) => enemy.alive).length);
    }

    function saveHighScore() {
      localStorage.setItem(STORAGE_KEY, String(state.highScore));
    }

    function createEnemy(now) {
      const dir = Object.values(DIRECTIONS)[randomInt(0, 3)];
      return {
        x: 0,
        y: 0,
        vx: dir.x * randomInt(65, 110),
        vy: dir.y * randomInt(65, 110),
        alive: true,
        fading: false,
        flashUntil: 0,
        moveAt: now + randomInt(160, 360),
        expiresAt: now + randomInt(ENEMY_MIN_MS, ENEMY_MAX_MS),
      };
    }

    function randomEmptyPoint(enemies = state.enemies) {
      for (let attempts = 0; attempts < 500; attempts += 1) {
        const candidate = {
          x: randomInt(ENEMY_RADIUS, boardSize - ENEMY_RADIUS),
          y: randomInt(ENEMY_RADIUS, boardSize - ENEMY_RADIUS),
        };
        const playerPoint = { x: state.player.x || boardSize / 2, y: state.player.y || boardSize / 2 };
        const tooCloseToPlayer = distance(candidate, playerPoint) < PLAYER_RADIUS + ENEMY_RADIUS + 24;
        const tooCloseToEnemy = enemies.some((enemy) => enemy.alive && distance(candidate, enemy) < ENEMY_RADIUS * 2 + 10);
        if (!tooCloseToPlayer && !tooCloseToEnemy) {
          return candidate;
        }
      }
      return { x: boardSize / 2, y: boardSize / 2 };
    }

    function spawnEnemies(now) {
      const enemies = [];
      while (enemies.length < 4) {
        const enemy = createEnemy(now);
        const point = randomEmptyPoint(enemies);
        enemy.x = point.x;
        enemy.y = point.y;
        enemies.push(enemy);
      }
      return enemies;
    }

    function cancelRespawn() {
      if (respawnId) {
        clearTimeout(respawnId);
        respawnId = null;
      }
    }

    function scheduleRespawn() {
      if (respawnId) return;
      if (state.enemies.some((enemy) => enemy.alive)) return;
      respawnId = setTimeout(() => {
        state.enemies = spawnEnemies(performance.now());
        respawnId = null;
        render();
        updateHud(state.gameOver ? '게임 종료' : '진행 중');
      }, ENEMY_RESPAWN_DELAY);
    }

    function setBoardSize() {
      const previousSize = boardSize;
      const width = stage.clientWidth - 28;
      const size = Math.max(280, Math.min(520, Math.floor(width)));
      boardSize = size;
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(size * ratio);
      canvas.height = Math.round(size * ratio);
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (previousSize && previousSize !== size) {
        const scale = size / previousSize;
        state.player.x *= scale;
        state.player.y *= scale;
        state.player.targetX *= scale;
        state.player.targetY *= scale;
        state.enemies.forEach((enemy) => {
          enemy.x *= scale;
          enemy.y *= scale;
        });
      }
      state.player.x = state.player.x || size / 2;
      state.player.y = state.player.y || size / 2;
      state.player.targetX = clamp(state.player.targetX || size / 2, PLAYER_RADIUS, size - PLAYER_RADIUS);
      state.player.targetY = clamp(state.player.targetY || size / 2, PLAYER_RADIUS, size - PLAYER_RADIUS);
      state.enemies.forEach((enemy) => {
        enemy.x = clamp(enemy.x, ENEMY_RADIUS, size - ENEMY_RADIUS);
        enemy.y = clamp(enemy.y, ENEMY_RADIUS, size - ENEMY_RADIUS);
      });
      render();
    }

    function resetRound({ keepOverlay = false } = {}) {
      cancelRespawn();
      state.started = false;
      state.paused = false;
      state.gameOver = false;
      state.elapsedMs = 0;
      state.player = {
        x: boardSize / 2,
        y: boardSize / 2,
        targetX: boardSize / 2,
        targetY: boardSize / 2,
      };
      state.enemies = spawnEnemies(performance.now());
      if (!keepOverlay) {
        setOverlay('시작 버튼을 눌러 게임을 시작하세요.', false);
      }
      updateHud('준비');
      render();
    }

    function clearLoop() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function ensureLoop() {
      if (!rafId) {
        lastFrame = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    }

    function movePlayer(dt) {
      const dx = state.player.targetX - state.player.x;
      const dy = state.player.targetY - state.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0) {
        const step = PLAYER_SPEED * dt;
        if (step >= dist) {
          state.player.x = state.player.targetX;
          state.player.y = state.player.targetY;
        } else {
          state.player.x += (dx / dist) * step;
          state.player.y += (dy / dist) * step;
        }
      }

      if (
        state.player.x - PLAYER_RADIUS <= 0 ||
        state.player.x + PLAYER_RADIUS >= boardSize ||
        state.player.y - PLAYER_RADIUS <= 0 ||
        state.player.y + PLAYER_RADIUS >= boardSize
      ) {
        endGame();
      }
    }

    function randomTurn(enemy) {
      const directions = Object.values(DIRECTIONS);
      const dir = directions[randomInt(0, directions.length - 1)];
      enemy.vx = dir.x * randomInt(60, 120);
      enemy.vy = dir.y * randomInt(60, 120);
    }

    function killEnemy(enemy, reason, now) {
      if (!enemy.alive) return;
      enemy.alive = false;
      enemy.fading = true;
      enemy.flashUntil = now + (reason === 'collision' ? 450 : 380);
    }

    function updateEnemies(dt, now) {
      state.enemies.forEach((enemy) => {
        if (!enemy.alive) return;

        if (now >= enemy.expiresAt) {
          killEnemy(enemy, 'timeout', now);
          return;
        }

        if (now >= enemy.moveAt) {
          randomTurn(enemy);
          enemy.moveAt = now + randomInt(160, 360);
        }

        enemy.x += enemy.vx * dt;
        enemy.y += enemy.vy * dt;

        if (enemy.x - ENEMY_RADIUS <= 0 || enemy.x + ENEMY_RADIUS >= boardSize) {
          enemy.vx *= -1;
          enemy.x = clamp(enemy.x, ENEMY_RADIUS, boardSize - ENEMY_RADIUS);
        }

        if (enemy.y - ENEMY_RADIUS <= 0 || enemy.y + ENEMY_RADIUS >= boardSize) {
          enemy.vy *= -1;
          enemy.y = clamp(enemy.y, ENEMY_RADIUS, boardSize - ENEMY_RADIUS);
        }

        if (distance(state.player, enemy) <= PLAYER_RADIUS + ENEMY_RADIUS - 2) {
          killEnemy(enemy, 'collision', now);
          endGame();
        }
      });

      state.enemies = state.enemies.filter((enemy) => enemy.alive || now < enemy.flashUntil);
      scheduleRespawn();
      updateHud(state.gameOver ? '게임 종료' : state.paused ? '일시정지' : state.started ? '진행 중' : '준비');
    }

    function drawPlayer() {
      const gradient = context.createLinearGradient(
        state.player.x - PLAYER_RADIUS,
        state.player.y - PLAYER_RADIUS,
        state.player.x + PLAYER_RADIUS,
        state.player.y + PLAYER_RADIUS
      );
      gradient.addColorStop(0, '#ff5f6d');
      gradient.addColorStop(0.18, '#ffb36b');
      gradient.addColorStop(0.36, '#ffe66d');
      gradient.addColorStop(0.54, '#7ee081');
      gradient.addColorStop(0.72, '#64b5f6');
      gradient.addColorStop(1, '#c084fc');

      context.beginPath();
      context.arc(state.player.x, state.player.y, PLAYER_RADIUS, 0, Math.PI * 2);
      context.fillStyle = gradient;
      context.fill();
      context.lineWidth = 2;
      context.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      context.stroke();
    }

    function drawEnemy(enemy, now) {
      const fading = !enemy.alive;
      const pulse = fading ? Math.max(0, (enemy.flashUntil - now) / 450) : 1;
      context.beginPath();
      context.arc(enemy.x, enemy.y, ENEMY_RADIUS, 0, Math.PI * 2);
      context.fillStyle = fading ? `rgba(247, 189, 164, ${pulse})` : 'rgba(164, 206, 194, 0.96)';
      context.fill();
      context.lineWidth = 1;
      context.strokeStyle = fading ? 'rgba(223, 141, 112, 0.8)' : 'rgba(79, 121, 111, 0.6)';
      context.stroke();
    }

    function renderBoard() {
      const gradient = context.createLinearGradient(0, 0, boardSize, boardSize);
      gradient.addColorStop(0, '#fffaf5');
      gradient.addColorStop(1, '#f2eadf');
      context.fillStyle = gradient;
      context.fillRect(0, 0, boardSize, boardSize);

      context.strokeStyle = 'rgba(90, 102, 108, 0.08)';
      context.lineWidth = 1;
      const step = boardSize / 20;
      for (let i = 0; i <= 20; i += 1) {
        const offset = i * step;
        context.beginPath();
        context.moveTo(offset, 0);
        context.lineTo(offset, boardSize);
        context.stroke();
        context.beginPath();
        context.moveTo(0, offset);
        context.lineTo(boardSize, offset);
        context.stroke();
      }
    }

    function render(now = performance.now()) {
      renderBoard();
      state.enemies.forEach((enemy) => drawEnemy(enemy, now));
      drawPlayer();
    }

    function endGame() {
      if (state.gameOver) return;
      state.gameOver = true;
      state.started = true;
      state.paused = false;
      clearLoop();
      if (Math.floor(state.elapsedMs / 1000) > state.highScore) {
        state.highScore = Math.floor(state.elapsedMs / 1000);
        saveHighScore();
      }
      setOverlay('게임 종료. 다시 시작을 눌러 주세요.', false);
      updateHud('게임 종료');
      render();
    }

    function startGame() {
      if (state.gameOver || !state.started) {
        resetRound({ keepOverlay: true });
        state.started = true;
      }
      state.paused = false;
      setOverlay('진행 중', true);
      updateHud('진행 중');
      ensureLoop();
      render();
    }

    function pauseGame() {
      if (!state.started || state.gameOver) return;
      state.paused = !state.paused;
      if (state.paused) {
        clearLoop();
        setOverlay('일시정지되었습니다. 시작 또는 일시정지 버튼을 눌러 이어서 플레이하세요.', false);
        updateHud('일시정지');
      } else {
        setOverlay('진행 중', true);
        updateHud('진행 중');
        ensureLoop();
      }
      render();
    }

    function restartGame() {
      clearLoop();
      resetRound({ keepOverlay: true });
      state.started = true;
      state.paused = false;
      setOverlay('진행 중', true);
      updateHud('진행 중');
      ensureLoop();
      render();
    }

    function setTargetFromClientPoint(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const x = ((clientX - rect.left) / rect.width) * boardSize;
      const y = ((clientY - rect.top) / rect.height) * boardSize;
      state.player.targetX = clamp(x, PLAYER_RADIUS, boardSize - PLAYER_RADIUS);
      state.player.targetY = clamp(y, PLAYER_RADIUS, boardSize - PLAYER_RADIUS);
    }

    function nudgeTarget(dx, dy) {
      state.player.targetX = clamp(state.player.targetX + dx, PLAYER_RADIUS, boardSize - PLAYER_RADIUS);
      state.player.targetY = clamp(state.player.targetY + dy, PLAYER_RADIUS, boardSize - PLAYER_RADIUS);
    }

    function onPointerMove(event) {
      event.preventDefault();
      setTargetFromClientPoint(event.clientX, event.clientY);
      if (!state.started || state.gameOver) {
        startGame();
      }
    }

    function onPointerDown(event) {
      event.preventDefault();
      setTargetFromClientPoint(event.clientX, event.clientY);
      if (!state.started || state.gameOver) {
        startGame();
      }
    }

    function onTouchStart(event) {
      const touch = event.touches[0];
      if (!touch) return;
      event.preventDefault();
      setTargetFromClientPoint(touch.clientX, touch.clientY);
      if (!state.started || state.gameOver) {
        startGame();
      }
    }

    function onKeydown(event) {
      const keyMap = {
        ArrowUp: [0, -32],
        ArrowDown: [0, 32],
        ArrowLeft: [-32, 0],
        ArrowRight: [32, 0],
        w: [0, -32],
        a: [-32, 0],
        s: [0, 32],
        d: [32, 0],
        W: [0, -32],
        A: [-32, 0],
        S: [0, 32],
        D: [32, 0],
      };

      if (event.key === ' ') {
        event.preventDefault();
        if (!state.started || state.gameOver) {
          startGame();
        } else {
          pauseGame();
        }
        return;
      }

      if (event.key === 'Enter') {
        event.preventDefault();
        if (state.gameOver) {
          restartGame();
        } else if (!state.started) {
          startGame();
        }
        return;
      }

      if (keyMap[event.key]) {
        event.preventDefault();
        nudgeTarget(keyMap[event.key][0], keyMap[event.key][1]);
        if (!state.started || state.gameOver) {
          startGame();
        }
      }
    }

    function tick(now) {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.032, (now - lastFrame) / 1000);
      lastFrame = now;

      if (!state.started || state.paused || state.gameOver) {
        render(now);
        return;
      }

      state.elapsedMs += dt * 1000;
      movePlayer(dt);
      updateEnemies(dt, now);
      const score = Math.floor(state.elapsedMs / 1000);
      if (score > state.highScore) {
        state.highScore = score;
        saveHighScore();
      }
      updateHud('진행 중');
      render(now);
    }

    startBtn?.addEventListener('click', startGame);
    pauseBtn?.addEventListener('click', pauseGame);
    restartBtn?.addEventListener('click', restartGame);

    directionButtons.forEach((button) => {
      const dir = button.getAttribute('data-direction');
      button.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        const delta = {
          up: [0, -36],
          down: [0, 36],
          left: [-36, 0],
          right: [36, 0],
        }[dir];
        if (delta) {
          nudgeTarget(delta[0], delta[1]);
        }
        if (!state.started || state.gameOver) {
          startGame();
        }
      });
    });

    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', (event) => {
      const touch = event.touches[0];
      if (!touch) return;
      event.preventDefault();
      setTargetFromClientPoint(touch.clientX, touch.clientY);
      if (!state.started || state.gameOver) {
        startGame();
      }
    }, { passive: false });

    window.addEventListener('keydown', onKeydown);
    window.addEventListener('resize', setBoardSize);

    if ('ResizeObserver' in window) {
      resizeObserver = new ResizeObserver(() => setBoardSize());
      resizeObserver.observe(stage);
    }

    resetRound();
    state.highScore = Number(localStorage.getItem(STORAGE_KEY) || 0);
    updateHud('준비');
    setOverlay('시작 버튼을 눌러 게임을 시작하세요.', false);
    setBoardSize();
    rafId = requestAnimationFrame(tick);

    window.addEventListener('beforeunload', () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
      }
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
