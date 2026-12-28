(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const levelNameEl = document.getElementById("level-name");
  const livesCounterEl = document.getElementById("lives-counter");
  const scoreCounterEl = document.getElementById("score-counter");
  const movesCounterEl = document.getElementById("moves-counter");
  const budStatusEl = document.getElementById("bud-status");
  const pauseOverlay = document.getElementById("pause-overlay");
  const gameoverOverlay = document.getElementById("gameover-overlay");
  const winOverlay = document.getElementById("win-overlay");
  const winTitleEl = document.getElementById("win-title");
  const winSubtitleEl = document.getElementById("win-subtitle");
  const guideOverlay = document.getElementById("guide-overlay");
  const menuOverlay = document.getElementById("menu-overlay");
  const settingsOverlay = document.getElementById("settings-overlay");

  const COLS = 10;
  const ROWS = 6;
  const TILE_SIZE = 80;
  const OFFSET_X = (canvas.width - COLS * TILE_SIZE) / 2;
  const OFFSET_Y = (canvas.height - ROWS * TILE_SIZE) / 2;

  // Directions: 0 = Right, 1 = Down, 2 = Left, 3 = Up
  const DX = [1, 0, -1, 0];
  const DY = [0, 1, 0, -1];

  const POLARIZATION_COLORS = {
    0: "#f4a261",   // Horizontal - Warm Gold
    45: "#ff7eb6",  // Diagonal + - Sakura Pink
    90: "#64dfdf",  // Vertical - Cyan Teal
    135: "#52b788"  // Diagonal - - Jade Green
  };

  // --- Audio (Web Audio API Zen Chimes) ---
  let soundEnabled = true;
  let showGrid = true;
  let audioCtx = null;

  function playTone(freq, duration = 0.14, type = "sine", gainVal = 0.08) {
    if (!soundEnabled) return;
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      audioCtx = new AudioContext();
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  }

  function playRotateSound() {
    playTone(520, 0.09, "triangle", 0.06);
  }

  function playBloomSound() {
    playTone(587.33, 0.25, "sine", 0.08);
    setTimeout(() => playTone(880, 0.35, "sine", 0.07), 90);
  }

  function playWinSound() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      setTimeout(() => playTone(f, 0.45, "sine", 0.08), i * 110);
    });
  }

  let lastStepSoundTime = 0;
  function playStepSound() {
    if (!soundEnabled || animTime - lastStepSoundTime < 260) return;
    lastStepSoundTime = animTime;
    playTone(180, 0.04, "sine", 0.025);
  }

  let musicStarted = false;
  function startAmbientMusic() {
    if (musicStarted) return;
    musicStarted = true;
    const pentatonic = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
    let step = 0;
    setInterval(() => {
      if (!soundEnabled || !document.hasFocus()) return;
      const freq = pentatonic[(step * 2 + (step % 3)) % pentatonic.length];
      playTone(freq, 1.4, "sine", 0.018);
      step++;
    }, 1800);
  }

  // --- Level Definitions ---
  // Tile types:
  // emitter: { type: 'emitter', dir: 0..3, angle: 0|45|90|135 }
  // polarizer: { type: 'polarizer', angle: 0|45|90|135, locked?: bool }
  // waveplate: { type: 'waveplate', shift: 45|90, locked?: bool }
  // mirror: { type: 'mirror', slash: '/' | '\\', locked?: bool }
  // splitter: { type: 'splitter', dir: 0..3 } (passes straight + turns 90 deg)
  // stone: { type: 'stone' }
  // bud: { type: 'bud', targetAngle: 0|45|90|135 }
  const LEVELS = [
    {
      name: "Level 1: Zen Garden",
      pot: { x: 8, y: 5 },
      tiles: [
        { x: 1, y: 2, type: "emitter", dir: 0, angle: 0 },
        { x: 4, y: 2, type: "polarizer", angle: 90 },
        { x: 7, y: 2, type: "bud", targetAngle: 0 }
      ]
    },
    {
      name: "Level 2: Crystal Terraces",
      pot: { x: 8, y: 5 },
      tiles: [
        { x: 1, y: 1, type: "emitter", dir: 0, angle: 0 },
        { x: 3, y: 1, type: "polarizer", angle: 90 },
        { x: 5, y: 1, type: "splitter", dir: 0 },
        { x: 7, y: 1, type: "waveplate", shift: 45 },
        { x: 8, y: 1, type: "bud", targetAngle: 45 },
        { x: 5, y: 3, type: "polarizer", angle: 0 },
        { x: 5, y: 4, type: "mirror", slash: "/" },
        { x: 3, y: 4, type: "polarizer", angle: 135 },
        { x: 2, y: 4, type: "bud", targetAngle: 90 },
        { x: 6, y: 3, type: "stone" }
      ]
    },
    {
      name: "Level 3: The Waveplate",
      pot: { x: 8, y: 5 },
      tiles: [
        { x: 1, y: 3, type: "emitter", dir: 0, angle: 0 },
        { x: 3, y: 3, type: "waveplate", shift: 45 },
        { x: 5, y: 3, type: "polarizer", angle: 135 },
        { x: 7, y: 3, type: "mirror", slash: "\\" },
        { x: 7, y: 1, type: "bud", targetAngle: 90 }
      ]
    },
    {
      name: "Level 4: Split Canopy",
      pot: { x: 5, y: 5 },
      tiles: [
        { x: 1, y: 2, type: "emitter", dir: 0, angle: 90 },
        { x: 4, y: 2, type: "splitter", dir: 0 },
        { x: 6, y: 2, type: "canopy", pruned: false },
        { x: 8, y: 2, type: "bud", targetAngle: 90 },
        { x: 4, y: 4, type: "waveplate", shift: 45 },
        { x: 4, y: 5, type: "stone" },
        { x: 6, y: 4, type: "mirror", slash: "/" },
        { x: 2, y: 4, type: "bud", targetAngle: 135 }
      ]
    },
    {
      name: "Level 5: Birefringent Roots",
      pot: { x: 8, y: 5 },
      tiles: [
        { x: 1, y: 1, type: "emitter", dir: 1, angle: 0 },
        { x: 1, y: 4, type: "mirror", slash: "/" },
        { x: 3, y: 4, type: "waveplate", shift: 45 },
        { x: 5, y: 4, type: "splitter", dir: 0 },
        { x: 8, y: 4, type: "bud", targetAngle: 45 },
        { x: 5, y: 2, type: "polarizer", angle: 90 },
        { x: 5, y: 1, type: "bud", targetAngle: 90 },
        { x: 3, y: 2, type: "stone" }
      ]
    },
    {
      name: "Level 6: Master's Polariscope",
      pot: { x: 8, y: 5 },
      tiles: [
        { x: 0, y: 2, type: "emitter", dir: 0, angle: 0 },
        { x: 2, y: 2, type: "splitter", dir: 0 },
        { x: 2, y: 4, type: "waveplate", shift: 45 },
        { x: 5, y: 4, type: "mirror", slash: "/" },
        { x: 5, y: 1, type: "polarizer", angle: 0 },
        { x: 8, y: 1, type: "bud", targetAngle: 45 },
        { x: 5, y: 2, type: "waveplate", shift: 45 },
        { x: 7, y: 2, type: "polarizer", angle: 135 },
        { x: 8, y: 2, type: "bud", targetAngle: 135 },
        { x: 4, y: 3, type: "stone" }
      ]
    }
  ];

  // --- Game State ---
  let currentLevelIdx = 0;
  let grid = [];
  let beams = [];
  let moves = 0;
  let score = 0;
  let lives = 3;
  let isPaused = false;
  let isGameOver = false;
  let undoStack = [];
  let cursor = { x: 0, y: 0 };
  let playerPos = { x: 0, y: 0 };
  let playerVel = { x: 0, y: 0 };
  let playerFacing = { x: 0, y: 1 };
  let walkPhase = 0;
  let isWalking = false;
  let keysPressed = new Set();
  let particles = [];
  let fireflies = Array.from({ length: 22 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    r: 1.2 + Math.random() * 2,
    speedX: (Math.random() - 0.5) * 0.25,
    speedY: (Math.random() - 0.5) * 0.2,
    phase: Math.random() * Math.PI * 2
  }));
  let levelWon = false;
  let animTime = 0;
  let gardenPhase = "red"; // "red" | "amber" | "cyan"
  let tutorialStep = 0; // 0: Move, 1: Rotate, 2: Align Stress Lines, 3: Bridge Activated
  let hazardFlash = 0;

  function cloneTiles(tiles) {
    return tiles.map(t => ({ ...t }));
  }

  function loadLevel(idx) {
    currentLevelIdx = (idx + LEVELS.length) % LEVELS.length;
    const lvl = LEVELS[currentLevelIdx];
    grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    for (const t of lvl.tiles) {
      grid[t.y][t.x] = { ...t, litAngle: null, bloomed: false, visualAngle: t.angle ?? 0 };
    }
    moves = 0;
    lives = 3;
    isPaused = false;
    isGameOver = false;
    undoStack = [];
    levelWon = false;
    tutorialStep = 0;
    CRYSTAL_BRIDGES[0].locked = true;
    CRYSTAL_BRIDGES[0].activation = 0;
    CRYSTAL_BRIDGES[2].locked = true;
    CRYSTAL_BRIDGES[2].activation = 0;
    syncBarriersToPhase();
    pauseOverlay.classList.add("hidden");
    gameoverOverlay.classList.add("hidden");
    winOverlay.classList.add("hidden");
    levelNameEl.textContent = lvl.name;
    updateMoves();
    recomputeOptics();
  }

  function updateMoves() {
    movesCounterEl.textContent = `Moves: ${moves}`;
    if (scoreCounterEl) scoreCounterEl.textContent = `Score: ${score}`;
    if (livesCounterEl) livesCounterEl.textContent = `Lives: ${"♥".repeat(Math.max(0, lives))}`;
  }

  function saveUndo() {
    const snapshot = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (grid[y][x]) snapshot.push({ ...grid[y][x] });
      }
    }
    undoStack.push({ tiles: snapshot, moves });
  }

  function undo() {
    if (undoStack.length === 0 || levelWon) return;
    const prev = undoStack.pop();
    grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    for (const t of prev.tiles) {
      grid[t.y][t.x] = { ...t };
    }
    moves = prev.moves;
    updateMoves();
    recomputeOptics();
  }

  function interact() {
    if (levelWon) return;

    const px = OFFSET_X + (playerPos.x + 0.5) * TILE_SIZE;
    const py = OFFSET_Y + (playerPos.y + 0.5) * TILE_SIZE;

    // 1. Check nearby locked crystal bridges
    for (const b of CRYSTAL_BRIDGES) {
      if (b.locked && Math.hypot(px - b.x, py - b.y) < 75) {
        b.locked = false;
        playBloomSound();
        const gx = (b.x - OFFSET_X) / TILE_SIZE - 0.5;
        const gy = (b.y - OFFSET_Y) / TILE_SIZE - 0.5;
        spawnPetals(gx, gy, "#64dfdf");
        return;
      }
    }

    // 2. Check nearby red/amber/cyan pathway barriers
    for (const rb of RED_BARRIERS) {
      if (rb.active && Math.hypot(px - rb.x, py - rb.y) < 60) {
        const gx = (rb.x - OFFSET_X) / TILE_SIZE - 0.5;
        const gy = (rb.y - OFFSET_Y) / TILE_SIZE - 0.5;
        if (rb.phase === "red") {
          rb.phase = "amber";
          playTone(520, 0.12, "sine", 0.08);
          spawnPetals(gx, gy, "#f4a261");
        } else if (rb.phase === "amber") {
          rb.phase = "cyan";
          playTone(620, 0.12, "sine", 0.08);
          spawnPetals(gx, gy, "#64dfdf");
        } else if (rb.phase === "cyan") {
          rb.phase = "open";
          rb.active = false;
          playTone(760, 0.15, "sine", 0.08);
          spawnPetals(gx, gy, "#64dfdf");
        }
        return;
      }
    }

    // 2. Check rotatable polariscope device / canopy / puzzle object at cursor
    const tile = grid[cursor.y]?.[cursor.x];
    if (tile && tile.type === "canopy" && !tile.pruned) {
      pruneCanopy(cursor.x, cursor.y);
      return;
    }
    if (isRotatable(tile)) {
      rotateTile(cursor.x, cursor.y);
    }
  }

  function pruneCanopy(x, y) {
    const tile = grid[y]?.[x];
    if (!tile || tile.type !== "canopy" || tile.pruned) return;
    saveUndo();
    tile.pruned = true;
    moves++;
    updateMoves();
    playTone(680, 0.08, "triangle", 0.07);
    spawnPetals(x, y, "#52b788");
    recomputeOptics();
  }

  function getInteractTarget() {
    const px = OFFSET_X + (playerPos.x + 0.5) * TILE_SIZE;
    const py = OFFSET_Y + (playerPos.y + 0.5) * TILE_SIZE;

    for (const b of CRYSTAL_BRIDGES) {
      if (b.locked && Math.hypot(px - b.x, py - b.y) < 75) {
        return { x: b.x, y: b.y - 24, label: "Unlock [E]" };
      }
    }

    for (const rb of RED_BARRIERS) {
      if (rb.active && Math.hypot(px - rb.x, py - rb.y) < 60) {
        const label =
          rb.phase === "red"
            ? "Phase to Amber [E]"
            : rb.phase === "amber"
              ? "Phase to Cyan [E]"
              : "Lower Barrier [E]";
        return { x: rb.x, y: rb.y - 28, label };
      }
    }

    const tile = grid[cursor.y]?.[cursor.x];
    if (tile && tile.type === "canopy" && !tile.pruned) {
      const tc = tileCenter(cursor.x, cursor.y);
      return { x: tc.x, y: tc.y - 34, label: "Prune [E]" };
    }
    if (isRotatable(tile)) {
      const tc = tileCenter(cursor.x, cursor.y);
      return { x: tc.x, y: tc.y - 34, label: "Rotate [E]" };
    }
    return null;
  }

  function isRotatable(tile) {
    if (!tile || tile.locked) return false;
    return ["polarizer", "waveplate", "mirror", "splitter"].includes(tile.type);
  }

  function rotateTile(x, y) {
    if (levelWon) return;
    const tile = grid[y]?.[x];
    if (!isRotatable(tile)) return;

    saveUndo();
    if (tile.type === "polarizer") {
      tile.angle = (tile.angle + 45) % 180;
    } else if (tile.type === "waveplate") {
      tile.shift = tile.shift === 45 ? 90 : 45;
    } else if (tile.type === "mirror") {
      tile.slash = tile.slash === "/" ? "\\" : "/";
    } else if (tile.type === "splitter") {
      tile.dir = (tile.dir + 1) % 4;
    }

    moves++;
    updateMoves();
    playRotateSound();
    recomputeOptics();
  }

  // --- Optics Simulation ---
  function recomputeOptics() {
    beams = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (grid[y][x]) {
          grid[y][x].litAngle = null;
        }
      }
    }

    const queue = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const t = grid[y][x];
        if (t && t.type === "emitter") {
          queue.push({ x, y, dir: t.dir, angle: t.angle });
        }
      }
    }

    const visited = new Set();
    let steps = 0;

    while (queue.length > 0 && steps < 200) {
      steps++;
      const ray = queue.shift();
      const key = `${ray.x},${ray.y},${ray.dir},${ray.angle}`;
      if (visited.has(key)) continue;
      visited.add(key);

      let cx = ray.x + DX[ray.dir];
      let cy = ray.y + DY[ray.dir];
      let segStart = { x: ray.x, y: ray.y };

      while (cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS) {
        const tile = grid[cy][cx];
        if (!tile) {
          cx += DX[ray.dir];
          cy += DY[ray.dir];
          continue;
        }

        // Hit a tile
        beams.push({
          x1: segStart.x,
          y1: segStart.y,
          x2: cx,
          y2: cy,
          angle: ray.angle
        });

        if (tile.type === "stone" || tile.type === "emitter") {
          break;
        }

        if (tile.type === "canopy") {
          if (!tile.pruned) {
            break; // Overgrown canopy blocks light until pruned
          }
          cx += DX[ray.dir];
          cy += DY[ray.dir];
          continue;
        }

        if (tile.type === "bud") {
          tile.litAngle = ray.angle;
          break;
        }

        if (tile.type === "polarizer") {
          const diff = Math.abs(ray.angle - tile.angle);
          if (diff === 90) {
            // Crossed polarizer blocks light
            tile.crossed = true;
            break;
          }
          tile.crossed = false;
          queue.push({ x: cx, y: cy, dir: ray.dir, angle: tile.angle });
          break;
        }

        if (tile.type === "waveplate") {
          const newAngle = (ray.angle + tile.shift) % 180;
          queue.push({ x: cx, y: cy, dir: ray.dir, angle: newAngle });
          break;
        }

        if (tile.type === "mirror") {
          // '/' : 0->3, 3->0, 1->2, 2->1
          // '\' : 0->1, 1->0, 2->3, 3->2
          let newDir;
          if (tile.slash === "/") {
            newDir = [3, 2, 1, 0][ray.dir];
          } else {
            newDir = [1, 0, 3, 2][ray.dir];
          }
          queue.push({ x: cx, y: cy, dir: newDir, angle: ray.angle });
          break;
        }

        if (tile.type === "splitter") {
          queue.push({ x: cx, y: cy, dir: ray.dir, angle: ray.angle });
          queue.push({ x: cx, y: cy, dir: (ray.dir + 1) % 4, angle: ray.angle });
          break;
        }

        break;
      }

      if (cx < 0 || cx >= COLS || cy < 0 || cy >= ROWS) {
        beams.push({
          x1: segStart.x,
          y1: segStart.y,
          x2: cx,
          y2: cy,
          angle: ray.angle
        });
      }
    }

    checkWinCondition();
  }

  function checkWinCondition() {
    let totalBuds = 0;
    let bloomedBuds = 0;

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const t = grid[y][x];
        if (t && t.type === "bud") {
          totalBuds++;
          const isBloomed = t.litAngle === t.targetAngle;
          if (isBloomed && !t.bloomed) {
            spawnPetals(x, y, POLARIZATION_COLORS[t.targetAngle]);
            playBloomSound();
            score += 100;
            updateMoves();
          }
          t.bloomed = isBloomed;
          if (isBloomed) bloomedBuds++;
        }
      }
    }

    budStatusEl.textContent = `Buds: ${bloomedBuds} / ${totalBuds}`;

    if (totalBuds > 0 && bloomedBuds === totalBuds && !levelWon) {
      levelWon = true;
      playWinSound();
      setTimeout(() => {
        if (currentLevelIdx === LEVELS.length - 1) {
          winTitleEl.textContent = "Master of the Polariscope!";
          winSubtitleEl.textContent = `You awakened all ${LEVELS.length} bonsai trees.`;
        } else {
          winTitleEl.textContent = "Bonsai Awakened";
          winSubtitleEl.textContent = `Completed in ${moves} moves.`;
        }
        winOverlay.classList.remove("hidden");
      }, 450);
    }
  }

  function spawnPetals(gx, gy, color) {
    const cx = OFFSET_X + (gx + 0.5) * TILE_SIZE;
    const cy = OFFSET_Y + (gy + 0.5) * TILE_SIZE;
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.6 + Math.random() * 2.2;
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 0.5,
        life: 1,
        decay: 0.012 + Math.random() * 0.015,
        size: 3 + Math.random() * 4,
        color
      });
    }
  }

  // --- Rendering ---
  function tileCenter(gx, gy) {
    return {
      x: OFFSET_X + (gx + 0.5) * TILE_SIZE,
      y: OFFSET_Y + (gy + 0.5) * TILE_SIZE
    };
  }

  const GARDEN_ROCKS = [
    { x: 64, y: 470, rx: 18, ry: 12 },
    { x: 88, y: 478, rx: 11, ry: 8 },
    { x: canvas.width - 70, y: 490, rx: 22, ry: 14 },
    { x: canvas.width - 102, y: 500, rx: 12, ry: 9 },
    { x: 75, y: 80, rx: 16, ry: 10 }
  ];

  const CRYSTAL_BRIDGES = [
    { x: 255, y: 505, w: 96, h: 20, rot: -0.04, col: "rgba(100, 223, 223, 0.28)", edge: "rgba(184, 245, 245, 0.65)", locked: true, activation: 0 },
    { x: canvas.width - 335, y: 515, w: 96, h: 20, rot: 0.05, col: "rgba(255, 126, 182, 0.22)", edge: "rgba(255, 180, 215, 0.55)", locked: false, activation: 1 },
    { x: canvas.width / 2, y: 538, w: 88, h: 18, rot: 0, col: "rgba(82, 183, 136, 0.25)", edge: "rgba(163, 228, 198, 0.6)", locked: true, activation: 0 }
  ];

  const RED_BARRIERS = [
    { x: 140, y: 514, w: 14, h: 38, barrierColor: "red", active: false, phase: "red", colorT: 0, alpha: 0 },
    { x: canvas.width - 182, y: 528, w: 14, h: 38, barrierColor: "amber", active: true, phase: "amber", colorT: 1, alpha: 1 },
    { x: 205, y: 508, w: 14, h: 38, barrierColor: "cyan", active: true, phase: "cyan", colorT: 2, alpha: 1 }
  ];

  const BRANCH_KNOTS = [
    { baseX: 310, baseY: 505, rangeX: 45, rangeY: 0, speed: 0.0022, phase: 0, x: 310, y: 505 },
    { baseX: canvas.width - 280, baseY: 480, rangeX: 0, rangeY: 36, speed: 0.0026, phase: 1.5, x: canvas.width - 280, y: 480 }
  ];

  function syncBarriersToPhase() {
    for (const rb of RED_BARRIERS) {
      rb.active = rb.barrierColor !== gardenPhase;
      rb.phase = rb.barrierColor;
    }
  }

  function drawGardenBackground() {
    ctx.save();

    // Multi-terrace stepped garden layers with stone rims
    const terraces = [
      { x: 110, y: canvas.height - 35, rx: 240, ry: 95, rot: -0.08, fill: "rgba(20, 44, 34, 0.72)", rim: "rgba(82, 183, 136, 0.25)" },
      { x: canvas.width - 130, y: canvas.height - 25, rx: 260, ry: 105, rot: 0.06, fill: "rgba(24, 52, 40, 0.75)", rim: "rgba(100, 223, 223, 0.22)" },
      { x: 140, y: 75, rx: 195, ry: 70, rot: 0.05, fill: "rgba(18, 40, 32, 0.65)", rim: "rgba(82, 183, 136, 0.2)" },
      { x: canvas.width - 110, y: 65, rx: 210, ry: 78, rot: -0.1, fill: "rgba(22, 48, 38, 0.68)", rim: "rgba(255, 126, 182, 0.18)" }
    ];
    for (const t of terraces) {
      ctx.fillStyle = t.fill;
      ctx.strokeStyle = t.rim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(t.x, t.y, t.rx, t.ry, t.rot, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Elevated platforms
    const platforms = [
      { x: 34, y: 430, w: 120, h: 46 },
      { x: canvas.width - 165, y: 440, w: 130, h: 48 }
    ];
    for (const p of platforms) {
      ctx.fillStyle = "rgba(10, 14, 18, 0.55)";
      ctx.beginPath();
      ctx.roundRect(p.x + 4, p.y + 8, p.w, p.h, 10);
      ctx.fill();

      ctx.fillStyle = "#1f352e";
      ctx.strokeStyle = "rgba(100, 223, 223, 0.32)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.w, p.h, 10);
      ctx.fill();
      ctx.stroke();
    }

    // Check if polariscope filters are aligned
    let totalPolarizers = 0;
    let alignedPolarizers = 0;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const t = grid[y]?.[x];
        if (t && t.type === "polarizer") {
          totalPolarizers++;
          if (!t.crossed) alignedPolarizers++;
        }
      }
    }
    const filtersAligned = alignedPolarizers > 0;
    const allFiltersAligned = totalPolarizers > 0 && alignedPolarizers === totalPolarizers;

    // Activate crystal bridges when all polariscope filters are aligned
    if (allFiltersAligned) {
      for (const b of CRYSTAL_BRIDGES) {
        if (b.locked) {
          b.locked = false;
          playBloomSound();
          const gx = (b.x - OFFSET_X) / TILE_SIZE - 0.5;
          const gy = (b.y - OFFSET_Y) / TILE_SIZE - 0.5;
          spawnPetals(gx, gy, "#64dfdf");
        }
        b.activation = Math.min(1, (b.activation ?? 0) + 0.04);
      }
    }

    // Crystal bridges spanning between terraces
    for (const b of CRYSTAL_BRIDGES) {
      const act = b.locked ? 0 : (b.activation ?? 1);
      const pulse = act > 0 ? 0.5 + 0.5 * Math.sin(animTime * 0.004) : 0;

      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      ctx.shadowColor = b.locked ? "rgba(244, 162, 97, 0.4)" : b.edge;
      ctx.shadowBlur = b.locked ? 6 : 12 + pulse * 10 * act;
      ctx.fillStyle = b.locked ? "rgba(80, 90, 105, 0.45)" : b.col;
      ctx.strokeStyle = b.locked ? "rgba(244, 162, 97, 0.75)" : b.edge;
      ctx.lineWidth = b.locked ? 1.5 : 1.5 + 0.8 * act;
      ctx.beginPath();
      ctx.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, 6);
      ctx.fill();
      ctx.stroke();

      // Glowing stress lines inside transparent crystal bridges when filters are aligned
      if (filtersAligned) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(-b.w / 2 + 2, -b.h / 2 + 2, b.w - 4, b.h - 4, 4);
        ctx.clip();

        ctx.shadowColor = allFiltersAligned ? "#64dfdf" : "#f4a261";
        ctx.shadowBlur = allFiltersAligned ? 12 : 4;
        ctx.lineWidth = allFiltersAligned ? 1.8 : 1.2;
        const warp = allFiltersAligned ? 0 : Math.sin(animTime * 0.008) * 6;
        for (let s = -1; s <= 1; s++) {
          ctx.strokeStyle = allFiltersAligned
            ? (s === 0 ? "rgba(255, 126, 182, 0.95)" : "rgba(100, 223, 223, 0.9)")
            : "rgba(244, 162, 97, 0.5)";
          ctx.beginPath();
          ctx.moveTo(-b.w / 2, s * 4);
          ctx.bezierCurveTo(-b.w / 6, s * 4 - 5 + warp, b.w / 6, s * 4 + 5 - warp, b.w / 2, s * 4);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (b.locked) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#f4a261";
        ctx.font = "11px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("🔒", 0, 0);
      }
      ctx.restore();
    }

    // Clearly visible wooden stepping pathway
    const planks = [
      { x: 56, y: 530, w: 48, h: 16, a: -0.14 },
      { x: 112, y: 518, w: 48, h: 16, a: -0.07 },
      { x: 168, y: 510, w: 48, h: 16, a: 0.01 },
      { x: canvas.width - 210, y: 525, w: 48, h: 16, a: 0.06 },
      { x: canvas.width - 154, y: 532, w: 48, h: 16, a: 0.02 }
    ];
    for (const p of planks) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      ctx.fillStyle = "#5c402c";
      ctx.strokeStyle = "#8a6245";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-p.w / 2, -p.h / 2, p.w, p.h, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Red -> Amber -> Cyan colour barriers on garden pathways with smooth transitions
    for (const rb of RED_BARRIERS) {
      const targetT = rb.phase === "red" ? 0 : rb.phase === "amber" ? 1 : 2;
      rb.colorT += (targetT - rb.colorT) * 0.1;
      const targetAlpha = rb.active ? 1 : 0;
      rb.alpha += (targetAlpha - rb.alpha) * 0.12;
      if (rb.alpha < 0.02) continue;

      let r, g, b;
      if (rb.colorT <= 1) {
        const t = rb.colorT;
        r = Math.round(255 + (244 - 255) * t);
        g = Math.round(77 + (162 - 77) * t);
        b = Math.round(109 + (97 - 109) * t);
      } else {
        const t = rb.colorT - 1;
        r = Math.round(244 + (100 - 244) * t);
        g = Math.round(162 + (223 - 162) * t);
        b = Math.round(97 + (223 - 97) * t);
      }
      const strokeCol = `rgba(${r}, ${g}, ${b}, ${rb.alpha.toFixed(2)})`;
      const fillCol = `rgba(${r}, ${g}, ${b}, ${(0.35 * rb.alpha).toFixed(2)})`;

      ctx.save();
      ctx.shadowColor = strokeCol;
      ctx.shadowBlur = 14 * rb.alpha;
      ctx.fillStyle = fillCol;
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(rb.x - rb.w / 2, rb.y - rb.h / 2, rb.w, rb.h, 5);
      ctx.fill();
      ctx.stroke();

      // Inner phase core dot for clear visual feedback
      ctx.fillStyle = strokeCol;
      ctx.beginPath();
      ctx.arc(rb.x, rb.y, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Decorative garden rocks
    for (const r of GARDEN_ROCKS) {
      ctx.fillStyle = "#2b353b";
      ctx.strokeStyle = "#4f5f69";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.rx, r.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Miniature bonsai decorations: stone lantern & fern tufts
    ctx.fillStyle = "#3a454d";
    ctx.fillRect(62, 412, 16, 18);
    ctx.fillStyle = "#f4a261";
    ctx.fillRect(66, 416, 8, 8);
    ctx.beginPath();
    ctx.moveTo(56, 412);
    ctx.lineTo(70, 400);
    ctx.lineTo(84, 412);
    ctx.closePath();
    ctx.fillStyle = "#495761";
    ctx.fill();

    const plants = [
      { x: 42, y: 505 },
      { x: 265, y: 540 },
      { x: canvas.width - 52, y: 465 },
      { x: canvas.width - 45, y: 78 }
    ];
    for (const pl of plants) {
      ctx.strokeStyle = "rgba(82, 183, 136, 0.65)";
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(pl.x, pl.y);
        ctx.quadraticCurveTo(pl.x + i * 5, pl.y - 12, pl.x + i * 9, pl.y - 18 + Math.abs(i) * 2);
        ctx.stroke();
      }
    }

    // Peaceful magical fireflies
    for (const f of fireflies) {
      f.x = (f.x + f.speedX + canvas.width) % canvas.width;
      f.y = (f.y + f.speedY + canvas.height) % canvas.height;
      const glow = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(animTime * 0.002 + f.phase));
      ctx.fillStyle = `rgba(180, 245, 220, ${glow.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawBonsaiBranches() {
    const lvl = LEVELS[currentLevelIdx];
    const pot = tileCenter(lvl.pot.x, lvl.pot.y);

    // Draw subtle bonsai pot at pot position
    ctx.save();
    ctx.fillStyle = "#2b211c";
    ctx.strokeStyle = "#544138";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(pot.x - 28, pot.y + 8, 56, 22, 6);
    ctx.fill();
    ctx.stroke();

    // Draw organic branches to each bud
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const t = grid[y][x];
        if (t && t.type === "bud") {
          const b = tileCenter(x, y);
          ctx.beginPath();
          ctx.moveTo(pot.x, pot.y + 8);
          const cpX = (pot.x + b.x) / 2 + 25;
          const cpY = (pot.y + b.y) / 2 - 20;
          ctx.quadraticCurveTo(cpX, cpY, b.x, b.y);
          ctx.strokeStyle = t.bloomed ? "rgba(138, 108, 86, 0.7)" : "rgba(100, 82, 70, 0.45)";
          ctx.lineWidth = 6;
          ctx.lineCap = "round";
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  function drawGrid() {
    ctx.save();
    if (showGrid) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
      ctx.lineWidth = 1;
      for (let x = 0; x <= COLS; x++) {
        const px = OFFSET_X + x * TILE_SIZE;
        ctx.beginPath();
        ctx.moveTo(px, OFFSET_Y);
        ctx.lineTo(px, OFFSET_Y + ROWS * TILE_SIZE);
        ctx.stroke();
      }
      for (let y = 0; y <= ROWS; y++) {
        const py = OFFSET_Y + y * TILE_SIZE;
        ctx.beginPath();
        ctx.moveTo(OFFSET_X, py);
        ctx.lineTo(OFFSET_X + COLS * TILE_SIZE, py);
        ctx.stroke();
      }
    }

    // Keyboard cursor highlight
    const curX = OFFSET_X + cursor.x * TILE_SIZE;
    const curY = OFFSET_Y + cursor.y * TILE_SIZE;
    ctx.strokeStyle = "rgba(100, 223, 223, 0.35)";
    ctx.lineWidth = 2;
    ctx.strokeRect(curX + 2, curY + 2, TILE_SIZE - 4, TILE_SIZE - 4);
    ctx.restore();
  }

  function drawBeams() {
    for (const b of beams) {
      const p1 = tileCenter(b.x1, b.y1);
      const p2 = tileCenter(b.x2, b.y2);
      const color = POLARIZATION_COLORS[b.angle] || "#ffffff";

      ctx.save();
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 14;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      // Polarization tick marks along the beam
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy);
      const count = Math.floor(len / 28);
      const rad = (b.angle * Math.PI) / 180;
      const tx = Math.cos(rad) * 7;
      const ty = Math.sin(rad) * 7;

      ctx.shadowBlur = 0;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.85;
      for (let i = 1; i <= count; i++) {
        const t = (i / (count + 1) + (animTime * 0.0004) % 1) % 1;
        const mx = p1.x + dx * t;
        const my = p1.y + dy * t;
        ctx.beginPath();
        ctx.moveTo(mx - tx, my - ty);
        ctx.lineTo(mx + tx, my + ty);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawTiles() {
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const t = grid[y][x];
        if (!t) continue;
        const c = tileCenter(x, y);
        ctx.save();
        ctx.translate(c.x, c.y);

        if (t.type === "emitter") {
          const col = POLARIZATION_COLORS[t.angle];
          ctx.fillStyle = "#1f2a35";
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, 22, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Direction arrow
          ctx.rotate((t.dir * Math.PI) / 2);
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(14, 0);
          ctx.lineTo(4, -7);
          ctx.lineTo(4, 7);
          ctx.closePath();
          ctx.fill();
        } else if (t.type === "polarizer") {
          // Smoothly interpolate visualAngle toward target angle
          if (t.visualAngle === undefined) t.visualAngle = t.angle;
          let diff = ((t.angle - t.visualAngle + 540) % 360) - 180;
          if (Math.abs(diff) < 0.2) t.visualAngle = t.angle;
          else t.visualAngle = (t.visualAngle + diff * 0.22 + 360) % 360;

          const col = POLARIZATION_COLORS[t.angle];
          // Outer graduated polariscope ring
          ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, 27, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = t.crossed ? "rgba(20, 24, 30, 0.95)" : "rgba(30, 42, 54, 0.9)";
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, 22, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Polarization axis lines using smooth visualAngle
          ctx.rotate((t.visualAngle * Math.PI) / 180);
          ctx.strokeStyle = col;
          ctx.lineWidth = 2;
          for (let offset = -10; offset <= 10; offset += 10) {
            ctx.beginPath();
            ctx.moveTo(-15, offset);
            ctx.lineTo(15, offset);
            ctx.stroke();
          }

          // Visual feedback ring for correct (aligned) vs incorrect (crossed) alignment
          if (t.crossed) {
            ctx.strokeStyle = "rgba(255, 77, 109, 0.85)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(-7, -7);
            ctx.lineTo(7, 7);
            ctx.moveTo(7, -7);
            ctx.lineTo(-7, 7);
            ctx.stroke();
          } else {
            ctx.strokeStyle = "rgba(82, 183, 136, 0.65)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, 0, 29, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Hidden stress lines revealed around active polarizers
          ctx.rotate((-t.visualAngle * Math.PI) / 180);
          const stressAlpha = t.crossed ? 0.12 : 0.42;
          ctx.strokeStyle = `rgba(184, 245, 245, ${stressAlpha})`;
          ctx.lineWidth = 1.1;
          for (let s = -1; s <= 1; s += 2) {
            ctx.beginPath();
            ctx.arc(s * 8, 0, 14, -0.7, 0.7);
            ctx.stroke();
          }
        } else if (t.type === "canopy") {
          if (!t.pruned) {
            ctx.fillStyle = "#1f4d36";
            ctx.strokeStyle = "#52b788";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(-8, -4, 14, 0, Math.PI * 2);
            ctx.arc(8, -2, 13, 0, Math.PI * 2);
            ctx.arc(0, 7, 13, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else {
            ctx.strokeStyle = "rgba(82, 183, 136, 0.35)";
            ctx.setLineDash([4, 4]);
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(0, 0, 18, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        } else if (t.type === "waveplate") {
          ctx.fillStyle = "rgba(40, 32, 58, 0.9)";
          ctx.strokeStyle = "#b892ff";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.roundRect(-22, -22, 44, 44, 8);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = "#e0c3fc";
          ctx.font = "bold 12px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(`+${t.shift}°`, 0, 0);
        } else if (t.type === "mirror") {
          ctx.strokeStyle = "#a8dadc";
          ctx.lineWidth = 5;
          ctx.lineCap = "round";
          ctx.beginPath();
          if (t.slash === "/") {
            ctx.moveTo(-18, 18);
            ctx.lineTo(18, -18);
          } else {
            ctx.moveTo(-18, -18);
            ctx.lineTo(18, 18);
          }
          ctx.stroke();
        } else if (t.type === "splitter") {
          ctx.fillStyle = "rgba(28, 46, 56, 0.9)";
          ctx.strokeStyle = "#64dfdf";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, -22);
          ctx.lineTo(22, 0);
          ctx.lineTo(0, 22);
          ctx.lineTo(-22, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (t.type === "stone") {
          ctx.fillStyle = "#2b3138";
          ctx.strokeStyle = "#495057";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 2, 22, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (t.type === "bud") {
          const targetCol = POLARIZATION_COLORS[t.targetAngle];
          const pulse = t.bloomed ? 4 * Math.sin(animTime * 0.005) : 0;

          if (t.bloomed) {
            ctx.shadowColor = targetCol;
            ctx.shadowBlur = 18;
          }

          ctx.fillStyle = t.bloomed ? targetCol : "#1c242b";
          ctx.strokeStyle = targetCol;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, 20 + pulse * 0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.shadowBlur = 0;
          ctx.fillStyle = t.bloomed ? "#0b0f14" : targetCol;
          ctx.font = "bold 12px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(`${t.targetAngle}°`, 0, 0);
        }

        ctx.restore();
      }
    }
  }

  function canMoveTo(gx, gy) {
    // 1. Garden boundaries
    if (gx < -0.8 || gx > COLS - 0.2 || gy < -0.6 || gy > ROWS - 0.2) {
      return false;
    }

    const px = OFFSET_X + (gx + 0.5) * TILE_SIZE;
    const py = OFFSET_Y + (gy + 0.5) * TILE_SIZE;
    const playerRadius = 14;

    // 2. Solid grid obstacles (stones)
    const tx = Math.round(gx);
    const ty = Math.round(gy);
    if (tx >= 0 && tx < COLS && ty >= 0 && ty < ROWS) {
      const tile = grid[ty][tx];
      if (tile && tile.type === "stone") {
        const tc = tileCenter(tx, ty);
        if (Math.hypot(px - tc.x, py - tc.y) < playerRadius + 22) {
          return false;
        }
      }
    }

    // 3. Decorative garden rocks
    for (const r of GARDEN_ROCKS) {
      const dx = (px - r.x) / (r.rx + playerRadius * 0.7);
      const dy = (py - r.y) / (r.ry + playerRadius * 0.7);
      if (dx * dx + dy * dy < 1) {
        return false;
      }
    }

    // 4. Locked bridges
    for (const b of CRYSTAL_BRIDGES) {
      if (!b.locked) continue;
      if (
        px > b.x - b.w / 2 - playerRadius &&
        px < b.x + b.w / 2 + playerRadius &&
        py > b.y - b.h / 2 - playerRadius &&
        py < b.y + b.h / 2 + playerRadius
      ) {
        return false;
      }
    }

    // 5. Active red pathway barriers
    for (const rb of RED_BARRIERS) {
      if (!rb.active) continue;
      if (
        px > rb.x - rb.w / 2 - playerRadius &&
        px < rb.x + rb.w / 2 + playerRadius &&
        py > rb.y - rb.h / 2 - playerRadius &&
        py < rb.y + rb.h / 2 + playerRadius
      ) {
        return false;
      }
    }

    return true;
  }

  function updatePlayerMovement() {
    if (isPaused || isGameOver) return;
    let ix = 0;
    let iy = 0;
    if (keysPressed.has("ArrowUp") || keysPressed.has("w") || keysPressed.has("W")) iy -= 1;
    if (keysPressed.has("ArrowDown") || keysPressed.has("s") || keysPressed.has("S")) iy += 1;
    if (keysPressed.has("ArrowLeft") || keysPressed.has("a") || keysPressed.has("A")) ix -= 1;
    if (keysPressed.has("ArrowRight") || keysPressed.has("d") || keysPressed.has("D")) ix += 1;

    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy);
      const speed = 0.068;
      const targetVx = (ix / len) * speed;
      const targetVy = (iy / len) * speed;
      playerVel.x += (targetVx - playerVel.x) * 0.25;
      playerVel.y += (targetVy - playerVel.y) * 0.25;
      playerFacing.x += (ix / len - playerFacing.x) * 0.22;
      playerFacing.y += (iy / len - playerFacing.y) * 0.22;
      isWalking = true;
      walkPhase += 0.24;
      playStepSound();
    } else {
      playerVel.x *= 0.72;
      playerVel.y *= 0.72;
      isWalking = Math.hypot(playerVel.x, playerVel.y) > 0.005;
      if (isWalking) walkPhase += 0.14;
    }

    if (Math.abs(playerVel.x) > 0.0005 || Math.abs(playerVel.y) > 0.0005) {
      const nextX = playerPos.x + playerVel.x;
      if (canMoveTo(nextX, playerPos.y)) {
        playerPos.x = nextX;
      } else {
        playerVel.x = 0;
      }

      const nextY = playerPos.y + playerVel.y;
      if (canMoveTo(playerPos.x, nextY)) {
        playerPos.y = nextY;
      } else {
        playerVel.y = 0;
      }

      const gx = Math.round(playerPos.x);
      const gy = Math.round(playerPos.y);
      if (gx >= 0 && gx < COLS && gy >= 0 && gy < ROWS) {
        cursor = { x: gx, y: gy };
      }
    }
  }

  function drawPlayerCharacter() {
    updatePlayerMovement();

    const c = tileCenter(playerPos.x, playerPos.y);
    const stride = isWalking ? Math.abs(Math.sin(walkPhase)) * 3.5 : 0;
    const idleBob = isWalking ? 0 : Math.sin(animTime * 0.004) * 1.8;
    const tilt = isWalking ? Math.sin(walkPhase) * 0.08 : 0;
    const px = c.x;
    const py = c.y - 6 - stride + idleBob;

    ctx.save();

    // Soft ground shadow (scales slightly with stride)
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + 18, 15 - stride * 0.4, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Alternating stepping feet
    const leftFootY = c.y + 16 - (isWalking ? Math.max(0, Math.sin(walkPhase)) * 4 : 0);
    const rightFootY = c.y + 16 - (isWalking ? Math.max(0, -Math.sin(walkPhase)) * 4 : 0);
    ctx.fillStyle = "#1b3b36";
    ctx.beginPath();
    ctx.ellipse(px - 4.5, leftFootY, 3.2, 2.2, 0, 0, Math.PI * 2);
    ctx.ellipse(px + 4.5, rightFootY, 3.2, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(px, py);
    ctx.rotate(tilt);

    // Subtle spirit aura
    ctx.shadowColor = "rgba(100, 223, 223, 0.6)";
    ctx.shadowBlur = 12;

    // Cloak / body
    ctx.fillStyle = "#2b6e63";
    ctx.strokeStyle = "#8ce0d0";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-11, 18);
    ctx.quadraticCurveTo(-9, 2, 0, 0);
    ctx.quadraticCurveTo(9, 2, 11, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#fce7d2";
    ctx.beginPath();
    ctx.arc(0, -3, 7.5, 0, Math.PI * 2);
    ctx.fill();

    // Directional eyes
    const eyeOffsetX = playerFacing.x * 2.2;
    const eyeOffsetY = playerFacing.y * 1.4;
    if (playerFacing.y > -0.65) {
      ctx.fillStyle = "#1d2d35";
      ctx.beginPath();
      ctx.arc(-2.4 + eyeOffsetX, -3 + eyeOffsetY, 1.3, 0, Math.PI * 2);
      ctx.arc(2.4 + eyeOffsetX, -3 + eyeOffsetY, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wide lotus-leaf / bamboo hat
    ctx.fillStyle = "#3d8b6b";
    ctx.strokeStyle = "#a3e4c6";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, -9, 15, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tiny sakura blossom on hat
    ctx.fillStyle = "#ff7eb6";
    ctx.beginPath();
    ctx.arc(6, -12, 3, 0, Math.PI * 2);
    ctx.fill();

    // Floating Polariscope Crystal Lantern (follows facing direction)
    const lx = 13 + playerFacing.x * 3;
    const ly = 4 + playerFacing.y * 2 + Math.sin(animTime * 0.007) * 2;
    ctx.shadowColor = "#f4a261";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "#f4a261";
    ctx.beginPath();
    ctx.moveTo(lx, ly - 5);
    ctx.lineTo(lx + 4, ly);
    ctx.lineTo(lx, ly + 5);
    ctx.lineTo(lx - 4, ly);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function updateAndDrawBranchKnots() {
    const px = OFFSET_X + (playerPos.x + 0.5) * TILE_SIZE;
    const py = OFFSET_Y + (playerPos.y + 0.5) * TILE_SIZE;

    for (const k of BRANCH_KNOTS) {
      k.x = k.baseX + Math.sin(animTime * k.speed + k.phase) * k.rangeX;
      k.y = k.baseY + Math.sin(animTime * k.speed + k.phase) * k.rangeY;

      // Hazard collision with player
      if (!levelWon && !isPaused && !isGameOver && Math.hypot(px - k.x, py - k.y) < 26) {
        playTone(220, 0.2, "sawtooth", 0.08);
        spawnPetals(playerPos.x, playerPos.y, "#ff4d6d");
        hazardFlash = 1;
        lives--;
        updateMoves();
        playerPos = { x: 0, y: 0 };
        playerVel = { x: 0, y: 0 };
        cursor = { x: 0, y: 0 };
        if (lives <= 0) {
          isGameOver = true;
          gameoverOverlay.classList.remove("hidden");
        }
      }

      ctx.save();
      ctx.translate(k.x, k.y);
      ctx.rotate(animTime * 0.002 + k.phase);
      ctx.shadowColor = "rgba(255, 77, 109, 0.65)";
      ctx.shadowBlur = 10;

      // Gnarled branch-knot body
      ctx.fillStyle = "#3b241c";
      ctx.strokeStyle = "#ff4d6d";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const r = i % 2 === 0 ? 15 : 10;
        const vx = Math.cos(a) * r;
        const vy = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing hazard core
      ctx.fillStyle = "#ff4d6d";
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawInteractPrompt() {
    const target = getInteractTarget();
    if (!target || levelWon) return;

    ctx.save();
    ctx.font = "bold 11px sans-serif";
    const textW = ctx.measureText(target.label).width;
    const pw = textW + 14;
    const ph = 20;

    ctx.fillStyle = "rgba(14, 19, 24, 0.88)";
    ctx.strokeStyle = "rgba(100, 223, 223, 0.65)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(target.x - pw / 2, target.y - ph / 2, pw, ph, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#e8edf2";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(target.label, target.x, target.y);
    ctx.restore();
  }

  function drawTutorialBanner() {
    if (currentLevelIdx !== 0 || levelWon) return;

    // Advance tutorial steps based on player actions
    if (tutorialStep === 0 && isWalking) {
      tutorialStep = 1;
    } else if (tutorialStep === 1 && moves > 0) {
      tutorialStep = 2;
    } else if (tutorialStep === 2) {
      const p = grid[2]?.[4];
      if (p && p.type === "polarizer" && !p.crossed) {
        tutorialStep = 3;
      }
    }

    const messages = [
      "Step 1/4: Move around the garden using WASD or Arrow keys.",
      "Step 2/4: Stand on or click the Polarizer lens and press E / Space to rotate it.",
      "Step 3/4: Rotate the Polarizer to 0° to align the hidden stress lines.",
      "Step 4/4: Crystal Bridge activated! The bonsai bud is awakening."
    ];
    const text = messages[tutorialStep];
    if (!text) return;

    ctx.save();
    ctx.font = "600 13px sans-serif";
    const w = ctx.measureText(text).width + 32;
    const h = 32;
    const x = (canvas.width - w) / 2;
    const y = 14;

    ctx.fillStyle = "rgba(14, 19, 24, 0.88)";
    ctx.strokeStyle = "rgba(100, 223, 223, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#e8edf2";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, canvas.width / 2, y + h / 2);
    ctx.restore();
  }

  function updateAndDrawParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= p.decay;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function render(time) {
    animTime = time;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Subtle radial stage glow
    const grad = ctx.createRadialGradient(
      canvas.width / 2,
      canvas.height / 2,
      40,
      canvas.width / 2,
      canvas.height / 2,
      460
    );
    grad.addColorStop(0, "#131b24");
    grad.addColorStop(1, "#0a0e13");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    drawGardenBackground();
    drawBonsaiBranches();
    drawGrid();
    drawBeams();
    drawTiles();
    updateAndDrawBranchKnots();
    drawPlayerCharacter();
    drawInteractPrompt();
    drawTutorialBanner();
    updateAndDrawParticles();

    if (hazardFlash > 0.01) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 77, 109, ${(hazardFlash * 0.65).toFixed(2)})`;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
      ctx.restore();
      hazardFlash *= 0.88;
    }

    requestAnimationFrame(render);
  }

  // --- Input Handling ---
  canvas.addEventListener("click", (e) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const mx = (e.clientX - rect.left) * scaleX;
    const my = (e.clientY - rect.top) * scaleY;

    const gx = Math.floor((mx - OFFSET_X) / TILE_SIZE);
    const gy = Math.floor((my - OFFSET_Y) / TILE_SIZE);
    if (gx >= 0 && gx < COLS && gy >= 0 && gy < ROWS) {
      cursor = { x: gx, y: gy };
      playerPos = { x: gx, y: gy };
      const clicked = grid[gy]?.[gx];
      if (clicked && clicked.type === "canopy" && !clicked.pruned) {
        pruneCanopy(gx, gy);
      } else {
        rotateTile(gx, gy);
      }
    }
  });

  window.addEventListener("keydown", (e) => {
    if (!guideOverlay.classList.contains("hidden")) {
      if (e.key === "Escape") guideOverlay.classList.add("hidden");
      return;
    }

    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "W", "a", "A", "s", "S", "d", "D"].includes(e.key)) {
      e.preventDefault();
      keysPressed.add(e.key);
      return;
    }

    switch (e.key) {
      case " ":
      case "Enter":
      case "e":
      case "E":
        e.preventDefault();
        interact();
        break;
      case "q":
      case "Q":
        gardenPhase = gardenPhase === "red" ? "amber" : gardenPhase === "amber" ? "cyan" : "red";
        syncBarriersToPhase();
        playTone(gardenPhase === "red" ? 440 : gardenPhase === "amber" ? 554 : 659, 0.14, "sine", 0.08);
        break;
      case "z":
      case "Z":
        undo();
        break;
      case "p":
      case "P":
      case "Escape":
        if (!levelWon && !isGameOver && menuOverlay.classList.contains("hidden")) {
          isPaused = !isPaused;
          pauseOverlay.classList.toggle("hidden", !isPaused);
        }
        break;
      case "r":
      case "R":
        loadLevel(currentLevelIdx);
        break;
    }
  });

  window.addEventListener("keyup", (e) => {
    keysPressed.delete(e.key);
  });

  // --- HUD Buttons ---
  document.getElementById("btn-prev").addEventListener("click", () => loadLevel(currentLevelIdx - 1));
  document.getElementById("btn-next").addEventListener("click", () => loadLevel(currentLevelIdx + 1));
  document.getElementById("btn-undo").addEventListener("click", undo);
  document.getElementById("btn-reset").addEventListener("click", () => loadLevel(currentLevelIdx));
  document.getElementById("btn-replay").addEventListener("click", () => loadLevel(currentLevelIdx));
  document.getElementById("btn-next-level").addEventListener("click", () => loadLevel(currentLevelIdx + 1));

  document.getElementById("btn-guide").addEventListener("click", () => {
    guideOverlay.classList.remove("hidden");
  });
  document.getElementById("btn-close-guide").addEventListener("click", () => {
    guideOverlay.classList.add("hidden");
  });

  const soundBtn = document.getElementById("btn-sound");
  const settingSound = document.getElementById("setting-sound");
  const settingGrid = document.getElementById("setting-grid");

  function syncSoundUI() {
    soundBtn.textContent = soundEnabled ? "🔊" : "🔇";
    if (settingSound) settingSound.checked = soundEnabled;
  }

  soundBtn.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    syncSoundUI();
  });

  if (settingSound) {
    settingSound.addEventListener("change", () => {
      soundEnabled = settingSound.checked;
      syncSoundUI();
    });
  }

  if (settingGrid) {
    settingGrid.addEventListener("change", () => {
      showGrid = settingGrid.checked;
    });
  }

  document.getElementById("btn-pause").addEventListener("click", () => {
    if (levelWon || isGameOver) return;
    isPaused = !isPaused;
    pauseOverlay.classList.toggle("hidden", !isPaused);
  });
  document.getElementById("btn-resume").addEventListener("click", () => {
    isPaused = false;
    pauseOverlay.classList.add("hidden");
  });
  document.getElementById("btn-pause-restart").addEventListener("click", () => loadLevel(currentLevelIdx));
  document.getElementById("btn-pause-menu").addEventListener("click", () => {
    isPaused = false;
    pauseOverlay.classList.add("hidden");
    menuOverlay.classList.remove("hidden");
  });
  document.getElementById("btn-gameover-restart").addEventListener("click", () => loadLevel(currentLevelIdx));
  document.getElementById("btn-gameover-menu").addEventListener("click", () => {
    isGameOver = false;
    gameoverOverlay.classList.add("hidden");
    menuOverlay.classList.remove("hidden");
  });

  document.getElementById("btn-menu").addEventListener("click", () => {
    menuOverlay.classList.remove("hidden");
  });
  document.getElementById("btn-play").addEventListener("click", () => {
    menuOverlay.classList.add("hidden");
    startAmbientMusic();
  });
  document.getElementById("btn-instructions").addEventListener("click", () => {
    guideOverlay.classList.remove("hidden");
  });
  document.getElementById("btn-settings").addEventListener("click", () => {
    settingsOverlay.classList.remove("hidden");
  });
  document.getElementById("btn-close-settings").addEventListener("click", () => {
    settingsOverlay.classList.add("hidden");
  });

  // Start
  loadLevel(0);
  requestAnimationFrame(render);
})();
