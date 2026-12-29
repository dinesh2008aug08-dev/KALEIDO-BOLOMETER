// KALEIDO BOLOMETER - 2D HTML5 Canvas Game
// Setup: Canvas configuration, game dimensions, and delta-time rendering loop.

(() => {
  "use strict";

  // -----------------------------
  // 1. Canvas & Game Dimensions
  // -----------------------------
  const GAME_WIDTH = 900;
  const GAME_HEIGHT = 600;
  const CENTER_X = GAME_WIDTH / 2;
  const CENTER_Y = GAME_HEIGHT / 2;
  const RING_RADIUS = 195;
  const SYMMETRY = 8; // Kaleidoscopic reflection axes

  const SPECTRUM = [
    { name: "CYAN", color: "#22f3ff", glow: "rgba(34, 243, 255, 0.55)" },
    { name: "MAGENTA", color: "#ff2ea6", glow: "rgba(255, 46, 166, 0.55)" },
    { name: "AMBER", color: "#ffbe2e", glow: "rgba(255, 190, 46, 0.55)" },
  ];

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  function configureCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = GAME_WIDTH * dpr;
    canvas.height = GAME_HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  configureCanvas();
  window.addEventListener("resize", configureCanvas);

  // -----------------------------
  // 2. DOM HUD Elements
  // -----------------------------
  const scoreEl = document.getElementById("scoreVal");
  const comboEl = document.getElementById("comboVal");
  const fluxEl = document.getElementById("fluxVal");
  const bestEl = document.getElementById("bestVal");
  const hudLevelVal = document.getElementById("hudLevelVal");
  const heatVal = document.getElementById("heatVal");
  const remVal = document.getElementById("remVal");
  const angleVal = document.getElementById("angleVal");
  const alertMeterFill = document.getElementById("alertMeterFill");
  const alertStateVal = document.getElementById("alertStateVal");
  const timerMeterFill = document.getElementById("timerMeterFill");
  const timerVal = document.getElementById("timerVal");
  const pauseBtn = document.getElementById("pauseBtn");
  const hudRestartBtn = document.getElementById("hudRestartBtn");
  const finalScoreEl = document.getElementById("finalScoreVal");
  const hudDot = document.getElementById("hudDot");
  const menuOverlay = document.getElementById("menuOverlay");
  const gameOverOverlay = document.getElementById("gameOverOverlay");
  const startBtn = document.getElementById("startBtn");
  const levelBtn = document.getElementById("levelBtn");
  const instructionsBtn = document.getElementById("instructionsBtn");
  const exitBtn = document.getElementById("exitBtn");
  const instructionsBackBtn = document.getElementById("instructionsBackBtn");
  const levelBackBtn = document.getElementById("levelBackBtn");
  const exitBackBtn = document.getElementById("exitBackBtn");
  const mainMenuPanel = document.getElementById("mainMenuPanel");
  const instructionsPanel = document.getElementById("instructionsPanel");
  const levelPanel = document.getElementById("levelPanel");
  const exitPanel = document.getElementById("exitPanel");
  const selectedLevelLabel = document.getElementById("selectedLevelLabel");
  const level2Card = document.getElementById("level2Card");
  const level2Badge = document.getElementById("level2Badge");
  const levelCards = Array.from(document.querySelectorAll(".level-card"));
  const restartBtn = document.getElementById("restartBtn");
  const filterChips = Array.from(document.querySelectorAll(".filter-chip"));

  const LEVELS = [
    { name: "I · PRISM NAVE", baseSpeed: 88, spawnInterval: 1.35, minSpawn: 0.62, goal: 100, dual: false },
    { name: "II · TWIN SANCTUM", baseSpeed: 112, spawnInterval: 1.25, minSpawn: 0.56, goal: 250, dual: true },
  ];
  let selectedLevel = 0;
  let level2Unlocked = localStorage.getItem("kaleido_bolometer_l2") === "1";

  function syncLevelLocks() {
    if (!level2Card) return;
    level2Card.disabled = !level2Unlocked;
    level2Card.classList.toggle("locked", !level2Unlocked);
    if (level2Badge) {
      level2Badge.textContent = level2Unlocked ? "UNLOCKED" : "🔒 LOCKED";
    }
  }
  syncLevelLocks();

  function showMenuPanel(panel) {
    [mainMenuPanel, instructionsPanel, levelPanel, exitPanel].forEach((p) => {
      p.classList.toggle("hidden", p !== panel);
    });
  }

  // -----------------------------
  // 2b. Procedural Web Audio SFX & Ambient Music
  // -----------------------------
  let audioCtx = null;
  let musicOsc = null;
  let musicGain = null;

  function ensureAudio() {
    if (audioCtx) return audioCtx;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    audioCtx = new AudioContextClass();
    return audioCtx;
  }

  function startAmbientMusic() {
    const ac = ensureAudio();
    if (!ac || musicOsc) return;
    if (ac.state === "suspended") ac.resume();
    musicOsc = ac.createOscillator();
    musicGain = ac.createGain();
    musicOsc.type = "sine";
    musicOsc.frequency.value = 110; // Deep calm A2 chamber drone
    musicGain.gain.value = 0.025;
    musicOsc.connect(musicGain);
    musicGain.connect(ac.destination);
    musicOsc.start();
  }

  function playTone(freq, duration = 0.12, type = "sine", vol = 0.06) {
    const ac = ensureAudio();
    if (!ac) return;
    if (ac.state === "suspended") ac.resume();
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    gain.gain.setValueAtTime(vol, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + duration);
  }

  // -----------------------------
  // 3. Game State
  // -----------------------------
  const STATE = {
    MENU: "MENU",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    LEVEL_COMPLETE: "LEVEL_COMPLETE",
    GAME_OVER: "GAME_OVER",
  };

  let gameState = STATE.MENU;
  let isPaused = false;
  let score = 0;
  let bestScore = Number(localStorage.getItem("kaleido_bolometer_best") || 0);
  let combo = 1;
  let flux = 100;
  let elapsed = 0;
  let levelTimer = 90; // Level 2 countdown timer in seconds
  let spawnTimer = 0;
  let screenShake = 0;

  // Player bolometer aperture
  const player = {
    angle: -Math.PI / 2,
    arcSpan: 0.62, // radians
    filterIndex: 0,
    rotateSpeed: 3.4,
  };

  const keys = {
    left: false,
    right: false,
    up: false,
    down: false,
  };

  // Interactive aiming cursor & selectable symmetry shard state
  const cursor = {
    x: CENTER_X,
    y: CENTER_Y - RING_RADIUS,
    speed: 320,
    visible: true,
  };
  let selectedShardIndex = 0;
  let shardPulseTimer = 0;
  let devicePing = null; // { x, y, r, maxR, alpha }
  // Individual mirror rotation angles for each of the 8 symmetry shards
  const shardAngles = Array.from({ length: SYMMETRY }, (_, i) => (Math.PI * 2 * i) / SYMMETRY);

  // Central walkway sound-sensitive sentry for Level 2
  const patrol = {
    x: CENTER_X,
    y: CENTER_Y,
    radius: 24,
    speed: 115,
    dir: 1,
    alertLevel: 0, // 0..100
    state: "PATROL", // PATROL | SUSPICIOUS | ALERT
  };

  function raiseSentryAlert(amount) {
    if (selectedLevel !== 1 || gameState !== STATE.PLAYING) return;
    patrol.alertLevel = Math.min(100, patrol.alertLevel + amount);
  }

  let photons = [];
  let particles = [];

  // Ambient floating dust motes / arcane embers
  const motes = Array.from({ length: 42 }, () => ({
    x: Math.random() * GAME_WIDTH,
    y: Math.random() * GAME_HEIGHT,
    r: 0.8 + Math.random() * 1.9,
    vy: -6 - Math.random() * 12,
    drift: Math.random() * Math.PI * 2,
    alpha: 0.15 + Math.random() * 0.35,
  }));

  // Hidden thermal fissures / heat sources tucked around the chamber edge
  const heatSources = [
    { x: 118, y: 120, phase: 0.0, radius: 95, detected: false, label: "VENT A" },
    { x: 782, y: 132, phase: 1.9, radius: 95, detected: false, label: "VENT B" },
    { x: 108, y: 486, phase: 3.1, radius: 110, detected: false, label: "VENT C" },
    { x: 796, y: 478, phase: 4.4, radius: 110, detected: false, label: "VENT D" },
    { x: 450, y: 558, phase: 2.6, radius: 140, detected: false, label: "CORE E" },
  ];

  bestEl.textContent = String(bestScore);

  // -----------------------------
  // 4. Helpers & Controls
  // -----------------------------
  function normalizeAngle(a) {
    let res = a % (Math.PI * 2);
    if (res > Math.PI) res -= Math.PI * 2;
    if (res < -Math.PI) res += Math.PI * 2;
    return res;
  }

  function setFilter(index) {
    player.filterIndex = (index + SPECTRUM.length) % SPECTRUM.length;
    const spec = SPECTRUM[player.filterIndex];
    hudDot.style.background = spec.color;
    hudDot.style.boxShadow = `0 0 12px ${spec.color}`;
    filterChips.forEach((chip, i) => {
      chip.classList.toggle("active", i === player.filterIndex);
    });
  }

  function cycleFilter() {
    setFilter(player.filterIndex + 1);
  }

  function updateHUD() {
    scoreEl.textContent = String(score);
    comboEl.textContent = `x${combo}`;
    fluxEl.textContent = `${Math.max(0, Math.round(flux))}%`;
    bestEl.textContent = String(bestScore);

    if (hudLevelVal) hudLevelVal.textContent = LEVELS[selectedLevel].name;

    const active = getActiveHeatSources();
    const detectedCount = active.filter((hs) => hs.detected).length;
    if (heatVal) heatVal.textContent = `${detectedCount}/${active.length}`;
    if (remVal) remVal.textContent = String(Math.max(0, active.length - detectedCount));

    if (angleVal) {
      const deg = Math.round(((shardAngles[selectedShardIndex] * 180) / Math.PI + 360) % 360);
      angleVal.textContent = `${deg}°`;
    }

    if (alertMeterFill && alertStateVal) {
      alertMeterFill.style.width = `${Math.round(patrol.alertLevel)}%`;
      alertStateVal.textContent = selectedLevel === 1 ? patrol.state : "CALM";
    }

    if (timerMeterFill && timerVal) {
      if (selectedLevel === 1) {
        const mins = Math.floor(levelTimer / 60);
        const secs = String(Math.floor(levelTimer % 60)).padStart(2, "0");
        timerVal.textContent = `${mins}:${secs}`;
        timerMeterFill.style.width = `${Math.max(0, (levelTimer / 90) * 100)}%`;
      } else {
        timerVal.textContent = "∞";
        timerMeterFill.style.width = "100%";
      }
    }
  }

  function spawnPhoton() {
    const lvl = LEVELS[selectedLevel];
    const colorIndex = Math.floor(Math.random() * SPECTRUM.length);
    const angle = Math.random() * Math.PI * 2;
    const speed = lvl.baseSpeed + Math.min(elapsed * 2.4, 150) + Math.random() * 25;
    photons.push({
      angle,
      radius: 18,
      speed,
      colorIndex,
      size: 11 + Math.random() * 4,
      spin: (Math.random() - 0.5) * 3,
      rotation: Math.random() * Math.PI * 2,
    });

    // Level 2: dual-target harmonic pair
    if (lvl.dual) {
      photons.push({
        angle: angle + Math.PI + (Math.random() - 0.5) * 0.45,
        radius: 18,
        speed: speed * 0.94,
        colorIndex: (colorIndex + 1 + Math.floor(Math.random() * 2)) % SPECTRUM.length,
        size: 11 + Math.random() * 3,
        spin: (Math.random() - 0.5) * 3,
        rotation: Math.random() * Math.PI * 2,
      });
    }
  }

  function emitBurst(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.35;
      const spd = 60 + Math.random() * 170;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        size: 2.5 + Math.random() * 3,
        color,
      });
    }
  }

  function getActiveHeatSources() {
    return selectedLevel === 0 ? [heatSources[0]] : heatSources;
  }

  function resetShardAlignment() {
    const spread = selectedLevel === 1 ? 0.55 : 0.35;
    for (let i = 0; i < SYMMETRY; i++) {
      const base = (Math.PI * 2 * i) / SYMMETRY;
      const offset = (i % 2 === 0 ? 1 : -1) * (spread * (0.6 + Math.random() * 0.6));
      shardAngles[i] = base + offset;
    }
    heatSources.forEach((hs) => {
      hs.detected = false;
    });
    patrol.alertLevel = 0;
    patrol.state = "PATROL";
    patrol.y = CENTER_Y;
    patrol.dir = 1;
    isPaused = false;
    if (pauseBtn) pauseBtn.textContent = "PAUSE";
  }

  function startGame() {
    gameState = STATE.PLAYING;
    score = 0;
    combo = 1;
    flux = 100;
    elapsed = 0;
    levelTimer = 90;
    spawnTimer = 0.4;
    screenShake = 0;
    photons = [];
    particles = [];
    resetShardAlignment();
    startAmbientMusic();
    playTone(440, 0.18, "triangle", 0.07);
    setFilter(0);
    updateHUD();
    menuOverlay.classList.add("hidden");
    gameOverOverlay.classList.add("hidden");
  }

  function completeLevel() {
    gameState = STATE.LEVEL_COMPLETE;
    if (selectedLevel === 0 && !level2Unlocked) {
      level2Unlocked = true;
      localStorage.setItem("kaleido_bolometer_l2", "1");
      syncLevelLocks();
    }
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem("kaleido_bolometer_best", String(bestScore));
    }
    finalScoreEl.textContent = String(score);
    const h2 = gameOverOverlay.querySelector("h2");
    const sub = gameOverOverlay.querySelector(".subtitle");
    if (h2) h2.textContent = "STAGE COMPLETE";
    if (sub) {
      sub.textContent =
        selectedLevel === 0
          ? "Level II · Twin Sanctum unlocked!"
          : "All thermal targets detected.";
    }
    updateHUD();
    gameOverOverlay.classList.remove("hidden");
  }

  function endGame(reason = "Thermal flux depleted.") {
    gameState = STATE.GAME_OVER;
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem("kaleido_bolometer_best", String(bestScore));
    }
    finalScoreEl.textContent = String(score);
    const h2 = gameOverOverlay.querySelector("h2");
    const sub = gameOverOverlay.querySelector(".subtitle");
    if (h2) h2.textContent = "OVERHEAT";
    if (sub) sub.textContent = reason;
    updateHUD();
    gameOverOverlay.classList.remove("hidden");
  }

  // Input listeners
  window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = true;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = true;
    if (e.code === "ArrowUp" || e.code === "KeyW") keys.up = true;
    if (e.code === "ArrowDown" || e.code === "KeyS") keys.down = true;

    if (gameState === STATE.PLAYING) {
      if (e.code === "KeyQ") {
        selectedShardIndex = (selectedShardIndex - 1 + SYMMETRY) % SYMMETRY;
        shardPulseTimer = 0.5;
      }
      if (e.code === "KeyE" || e.code === "Tab") {
        e.preventDefault();
        selectedShardIndex = (selectedShardIndex + 1) % SYMMETRY;
        shardPulseTimer = 0.5;
      }
      if (e.code === "KeyF") {
        triggerBolometerPing(cursor.x, cursor.y);
      }
      if (e.code === "KeyZ" || e.code === "BracketLeft") {
        shardAngles[selectedShardIndex] -= 0.14;
        shardPulseTimer = 0.35;
        raiseSentryAlert(6);
      }
      if (e.code === "KeyX" || e.code === "KeyR" || e.code === "BracketRight") {
        shardAngles[selectedShardIndex] += 0.14;
        shardPulseTimer = 0.35;
        raiseSentryAlert(6);
      }
    }

    if (e.code === "Space") {
      e.preventDefault();
      if (gameState === STATE.PLAYING) {
        cycleFilter();
      } else {
        startGame();
      }
    }

    if (e.code === "Digit1") setFilter(0);
    if (e.code === "Digit2") setFilter(1);
    if (e.code === "Digit3") setFilter(2);

    if (e.code === "Enter" && gameState !== STATE.PLAYING) {
      startGame();
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = false;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = false;
    if (e.code === "ArrowUp" || e.code === "KeyW") keys.up = false;
    if (e.code === "ArrowDown" || e.code === "KeyS") keys.down = false;
  });

  function triggerBolometerPing(x, y) {
    devicePing = { x, y, r: 10, maxR: 130, alpha: 0.9 };
    emitBurst(x, y, SPECTRUM[player.filterIndex].color, 10);
  }

  function getShardPosition(index) {
    const a = (Math.PI * 2 * index) / SYMMETRY + elapsed * 0.07;
    const dist = 112 + Math.sin(elapsed * 1.6 + index * 0.8) * 10;
    return {
      x: CENTER_X + Math.cos(a) * dist,
      y: CENTER_Y + Math.sin(a) * dist,
      angle: a,
    };
  }

  canvas.addEventListener("pointermove", (e) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = GAME_WIDTH / rect.width;
    const scaleY = GAME_HEIGHT / rect.height;
    cursor.x = (e.clientX - rect.left) * scaleX;
    cursor.y = (e.clientY - rect.top) * scaleY;
    if (gameState !== STATE.PLAYING) return;
    player.angle = Math.atan2(cursor.y - CENTER_Y, cursor.x - CENTER_X);
  });

  canvas.addEventListener("pointerdown", () => {
    if (gameState !== STATE.PLAYING) return;

    // Check if clicking near any symmetry shard to select it
    for (let i = 0; i < SYMMETRY; i++) {
      const pos = getShardPosition(i);
      const dx = cursor.x - pos.x;
      const dy = cursor.y - pos.y;
      if (Math.hypot(dx, dy) < 22) {
        selectedShardIndex = i;
        shardPulseTimer = 0.65;
        triggerBolometerPing(pos.x, pos.y);
        return;
      }
    }

    // Check if clicking near center emitter or active bolometer device
    const distCenter = Math.hypot(cursor.x - CENTER_X, cursor.y - CENTER_Y);
    if (distCenter < 42) {
      triggerBolometerPing(CENTER_X, CENTER_Y);
      cycleFilter();
      return;
    }

    cycleFilter();
    triggerBolometerPing(cursor.x, cursor.y);
  });

  filterChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      setFilter(Number(chip.dataset.index));
    });
  });

  startBtn.addEventListener("click", startGame);
  restartBtn.addEventListener("click", startGame);
  if (pauseBtn) {
    pauseBtn.addEventListener("click", () => {
      if (gameState === STATE.PLAYING) {
        gameState = STATE.PAUSED;
        isPaused = true;
        pauseBtn.textContent = "RESUME";
      } else if (gameState === STATE.PAUSED) {
        gameState = STATE.PLAYING;
        isPaused = false;
        pauseBtn.textContent = "PAUSE";
      }
    });
  }
  if (hudRestartBtn) {
    hudRestartBtn.addEventListener("click", () => {
      isPaused = false;
      if (pauseBtn) pauseBtn.textContent = "PAUSE";
      startGame();
    });
  }
  instructionsBtn.addEventListener("click", () => showMenuPanel(instructionsPanel));
  instructionsBackBtn.addEventListener("click", () => showMenuPanel(mainMenuPanel));
  levelBtn.addEventListener("click", () => showMenuPanel(levelPanel));
  levelBackBtn.addEventListener("click", () => showMenuPanel(mainMenuPanel));
  exitBtn.addEventListener("click", () => showMenuPanel(exitPanel));
  exitBackBtn.addEventListener("click", () => showMenuPanel(mainMenuPanel));

  levelCards.forEach((card) => {
    card.addEventListener("click", () => {
      const idx = Number(card.dataset.level);
      if (idx === 1 && !level2Unlocked) return;
      selectedLevel = idx;
      selectedLevelLabel.textContent = LEVELS[selectedLevel].name;
      levelCards.forEach((c, i) => c.classList.toggle("active", i === selectedLevel));
    });
  });

  // -----------------------------
  // 5. Update Step (Fixed-Feel Delta Time)
  // -----------------------------
  function update(dt) {
    if (isPaused && gameState === STATE.PLAYING) return;
    elapsed += dt;

    if (screenShake > 0) {
      screenShake = Math.max(0, screenShake - dt * 28);
    }

    // Level 2: update sound-sensitive walkway sentry & stage timer
    if (selectedLevel === 1) {
      levelTimer = Math.max(0, levelTimer - dt);
      if (levelTimer <= 0) {
        endGame("Stage timer expired.");
        return;
      }

      // Natural alert decay when player stays quiet
      patrol.alertLevel = Math.max(0, patrol.alertLevel - 10 * dt);

      if (patrol.alertLevel >= 100) {
        endGame("Sentry alert reached maximum!");
        return;
      }

      if (patrol.alertLevel >= 75) {
        patrol.state = "ALERT";
      } else if (patrol.alertLevel >= 35) {
        patrol.state = "SUSPICIOUS";
      } else {
        patrol.state = "PATROL";
      }

      const speedMult = patrol.state === "ALERT" ? 1.85 : patrol.state === "SUSPICIOUS" ? 1.35 : 1;
      patrol.y += patrol.speed * speedMult * patrol.dir * dt;
      if (patrol.y > GAME_HEIGHT - 90) {
        patrol.y = GAME_HEIGHT - 90;
        patrol.dir = -1;
      } else if (patrol.y < 90) {
        patrol.y = 90;
        patrol.dir = 1;
      }

      const pd = Math.hypot(cursor.x - patrol.x, cursor.y - patrol.y);
      if (pd < patrol.radius + 14) {
        raiseSentryAlert(26 * dt);
        flux = Math.max(0, flux - (patrol.state === "ALERT" ? 22 : 12) * dt);
        screenShake = Math.max(screenShake, 2.5);
        updateHUD();
        if (flux <= 0) {
          endGame();
          return;
        }
      }
    }

    // Update ambient dust motes
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      m.y += m.vy * dt;
      m.x += Math.sin(elapsed * 0.7 + m.drift) * 6 * dt;
      if (m.y < -8) {
        m.y = GAME_HEIGHT + 8;
        m.x = Math.random() * GAME_WIDTH;
      }
    }

    // Update particles in all states for ambient polish
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    if (gameState !== STATE.PLAYING) {
      player.angle += dt * 0.45;
      return;
    }

    // Keyboard rotation & aiming cursor movement
    if (keys.left) {
      player.angle -= player.rotateSpeed * dt;
      cursor.x = Math.max(24, cursor.x - cursor.speed * dt);
    }
    if (keys.right) {
      player.angle += player.rotateSpeed * dt;
      cursor.x = Math.min(GAME_WIDTH - 24, cursor.x + cursor.speed * dt);
    }
    if (keys.up) cursor.y = Math.max(24, cursor.y - cursor.speed * dt);
    if (keys.down) cursor.y = Math.min(GAME_HEIGHT - 24, cursor.y + cursor.speed * dt);

    if (shardPulseTimer > 0) {
      shardPulseTimer = Math.max(0, shardPulseTimer - dt);
    }
    if (devicePing) {
      devicePing.r += 240 * dt;
      devicePing.alpha -= dt * 1.6;
      if (devicePing.alpha <= 0 || devicePing.r >= devicePing.maxR) {
        devicePing = null;
      }
    }

    // Spawn photons progressively faster
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      const lvl = LEVELS[selectedLevel];
      spawnPhoton();
      const interval = Math.max(lvl.minSpawn, lvl.spawnInterval - elapsed * 0.015);
      spawnTimer = interval;
    }

    // Update photons & check aperture capture
    for (let i = photons.length - 1; i >= 0; i--) {
      const ph = photons[i];
      ph.radius += ph.speed * dt;
      ph.rotation += ph.spin * dt;

      const hitWindow = Math.abs(ph.radius - RING_RADIUS) < 16;
      if (hitWindow) {
        const diff = Math.abs(normalizeAngle(ph.angle - player.angle));
        if (diff <= player.arcSpan / 2) {
          const px = CENTER_X + Math.cos(ph.angle) * RING_RADIUS;
          const py = CENTER_Y + Math.sin(ph.angle) * RING_RADIUS;
          const spec = SPECTRUM[ph.colorIndex];

          if (ph.colorIndex === player.filterIndex) {
            score += 10 * combo;
            combo = Math.min(combo + 1, 12);
            flux = Math.min(100, flux + 4);
            emitBurst(px, py, spec.color, 16);

            // Unlock Level 2 once Level 1 goal is reached
            if (selectedLevel === 0 && !level2Unlocked && score >= LEVELS[0].goal) {
              level2Unlocked = true;
              localStorage.setItem("kaleido_bolometer_l2", "1");
              syncLevelLocks();
            }
          } else {
            combo = 1;
            flux -= 16;
            screenShake = 8;
            emitBurst(px, py, "#ff4d5a", 18);
          }

          photons.splice(i, 1);
          updateHUD();

          if (flux <= 0) {
            endGame();
            return;
          }
          continue;
        }
      }

      // Escaped beyond the sensor ring (no flux penalty in Level 1 tutorial)
      if (ph.radius > RING_RADIUS + 46) {
        combo = 1;
        if (selectedLevel !== 0) {
          flux -= 8;
          screenShake = 4;
        }
        photons.splice(i, 1);
        updateHUD();

        if (flux <= 0) {
          endGame();
          return;
        }
      }
    }
  }

  // -----------------------------
  // 6. Render Step
  // -----------------------------
  function drawChamberBackground() {
    // Deep vaulted obsidian-indigo atmosphere
    const bgGrad = ctx.createRadialGradient(
      CENTER_X,
      CENTER_Y - 12,
      30,
      CENTER_X,
      CENTER_Y,
      540
    );
    bgGrad.addColorStop(0, "#161430");
    bgGrad.addColorStop(0.5, "#0b0b1a");
    bgGrad.addColorStop(1, "#04040a");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Soft drifting atmospheric chamber fog
    const fogX = CENTER_X + Math.sin(elapsed * 0.25) * 90;
    const fogY = CENTER_Y + 80 + Math.cos(elapsed * 0.18) * 35;
    const fog = ctx.createRadialGradient(fogX, fogY, 40, fogX, fogY, 380);
    fog.addColorStop(0, "rgba(120, 140, 210, 0.07)");
    fog.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = fog;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Subtle hidden heat sources glowing behind the masonry
    heatSources.forEach((hs) => {
      const pulse = 0.55 + Math.sin(elapsed * 0.9 + hs.phase) * 0.45;
      const r = hs.radius * (0.88 + pulse * 0.16);
      const hg = ctx.createRadialGradient(hs.x, hs.y, 4, hs.x, hs.y, r);
      hg.addColorStop(0, `rgba(255, 118, 42, ${0.14 * pulse})`);
      hg.addColorStop(0.45, `rgba(195, 58, 36, ${0.07 * pulse})`);
      hg.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(hs.x, hs.y, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawAncientArchitecture() {
    ctx.save();

    // Pointed gothic vaulting arches framing the chamber
    ctx.strokeStyle = "rgba(180, 175, 220, 0.08)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(40, GAME_HEIGHT);
    ctx.quadraticCurveTo(95, 120, CENTER_X, 18);
    ctx.quadraticCurveTo(GAME_WIDTH - 95, 120, GAME_WIDTH - 40, GAME_HEIGHT);
    ctx.stroke();

    // Outer flanking carved stone pillars
    const pillars = [
      { x: 0, w: 68 },
      { x: 96, w: 28 },
      { x: GAME_WIDTH - 124, w: 28 },
      { x: GAME_WIDTH - 68, w: 68 },
    ];
    pillars.forEach((p, idx) => {
      const pg = ctx.createLinearGradient(p.x, 0, p.x + p.w, 0);
      pg.addColorStop(0, "#05050b");
      pg.addColorStop(0.5, idx === 0 || idx === 3 ? "#131324" : "#0e0f1e");
      pg.addColorStop(1, "#05050b");
      ctx.fillStyle = pg;
      ctx.fillRect(p.x, 0, p.w, GAME_HEIGHT);

      // Subtle stone seam lines
      ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
      ctx.lineWidth = 1;
      for (let y = 64; y < GAME_HEIGHT; y += 72) {
        ctx.beginPath();
        ctx.moveTo(p.x, y);
        ctx.lineTo(p.x + p.w, y);
        ctx.stroke();
      }
    });

    // Subtle stone dais floor lines below the rose window
    ctx.strokeStyle = "rgba(190, 185, 230, 0.06)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(68, 535);
    ctx.lineTo(GAME_WIDTH - 68, 535);
    ctx.stroke();

    // Subtle guided tutorial banner in Level 1
    if (selectedLevel === 0) {
      const done = heatSources[0].detected;
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = "rgba(10, 12, 26, 0.78)";
      ctx.strokeStyle = done ? "rgba(94, 255, 184, 0.55)" : "rgba(255, 190, 46, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(CENTER_X - 245, GAME_HEIGHT - 46, 490, 30, 15);
      ctx.fill();
      ctx.stroke();
      ctx.font = "600 11.5px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = done ? "#8cffcb" : "#ffe6a8";
      ctx.fillText(
        done
          ? "Heat source detected! Reach 100 pts to unlock Level II · Twin Sanctum"
          : "TUTORIAL: Click/Q/E to select a shard · Z/X/R to aim the beam at VENT A",
        CENTER_X,
        GAME_HEIGHT - 27
      );
      ctx.restore();
    }

    ctx.restore();
  }

  function drawStainedGlassRoseWindow() {
    const spec = SPECTRUM[player.filterIndex];
    const petalCount = 12;
    const glassColors = [
      "rgba(34, 243, 255, 0.14)",
      "rgba(138, 92, 255, 0.16)",
      "rgba(255, 46, 166, 0.13)",
      "rgba(255, 190, 46, 0.13)",
    ];

    ctx.save();
    ctx.translate(CENTER_X, CENTER_Y);

    // Backlight halo behind the rose window
    const halo = ctx.createRadialGradient(0, 0, 20, 0, 0, RING_RADIUS + 85);
    halo.addColorStop(0, "rgba(110, 120, 255, 0.16)");
    halo.addColorStop(0.65, "rgba(40, 32, 90, 0.08)");
    halo.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, RING_RADIUS + 85, 0, Math.PI * 2);
    ctx.fill();

    // Slowly rotating stained-glass petals
    ctx.save();
    ctx.rotate(elapsed * 0.04);
    for (let i = 0; i < petalCount; i++) {
      const a = (Math.PI * 2 * i) / petalCount;
      ctx.save();
      ctx.rotate(a);

      // Outer lancet petal
      ctx.fillStyle = glassColors[i % glassColors.length];
      ctx.beginPath();
      ctx.moveTo(46, 0);
      ctx.quadraticCurveTo(122, -26, RING_RADIUS - 14, 0);
      ctx.quadraticCurveTo(122, 26, 46, 0);
      ctx.closePath();
      ctx.fill();

      // Inner geometric jewel diamond inlay
      ctx.fillStyle = glassColors[(i + 2) % glassColors.length];
      ctx.beginPath();
      ctx.moveTo(78, 0);
      ctx.lineTo(106, -12);
      ctx.lineTo(134, 0);
      ctx.lineTo(106, 12);
      ctx.closePath();
      ctx.fill();

      // Dark leaded mullion border
      ctx.strokeStyle = "rgba(14, 14, 28, 0.9)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Outer trefoil medallion
      ctx.fillStyle = glassColors[(i + 1) % glassColors.length];
      ctx.beginPath();
      ctx.arc(RING_RADIUS - 32, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 224, 165, 0.24)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Fine golden tracery divider line
      ctx.strokeStyle = "rgba(255, 224, 165, 0.16)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(46, 0);
      ctx.lineTo(RING_RADIUS - 14, 0);
      ctx.stroke();

      ctx.restore();
    }
    ctx.restore();

    // Radial symmetry spokes & glowing symmetry shards
    for (let i = 0; i < SYMMETRY; i++) {
      const a = (Math.PI * 2 * i) / SYMMETRY + elapsed * 0.07;
      ctx.save();
      ctx.rotate(a);

      ctx.strokeStyle = "rgba(195, 190, 255, 0.08)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(RING_RADIUS + 62, 0);
      ctx.stroke();

      // Glowing symmetry shard floating on each axis
      const dist = 112 + Math.sin(elapsed * 1.6 + i * 0.8) * 10;
      const shardAlpha = 0.25 + 0.18 * Math.sin(elapsed * 2.2 + i);
      ctx.fillStyle = spec.color;
      ctx.globalAlpha = shardAlpha;
      ctx.beginPath();
      ctx.moveTo(dist - 12, 0);
      ctx.lineTo(dist, -6);
      ctx.lineTo(dist + 16, 0);
      ctx.lineTo(dist, 6);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      // Highlight the selected symmetry shard
      if (i === selectedShardIndex && gameState === STATE.PLAYING) {
        ctx.strokeStyle = "#ffbe2e";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(dist + 2, 0, 14 + shardPulseTimer * 10, 0, Math.PI * 2);
        ctx.stroke();

        // Resonant beam back to the core
        ctx.strokeStyle = "rgba(255, 190, 46, 0.32)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(dist - 12, 0);
        ctx.stroke();
      }

      ctx.restore();
    }

    // Concentric leaded stone & brass calibration rings
    [48, 118, RING_RADIUS, RING_RADIUS + 46].forEach((r, idx) => {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle =
        idx === 2
          ? "rgba(232, 212, 175, 0.28)"
          : "rgba(190, 185, 230, 0.1)";
      ctx.lineWidth = idx === 2 ? 2.2 : 1;
      ctx.stroke();
    });

    // Central emitter core
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.38, spec.color);
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fill();

    // Subtle guided tutorial banner in Level 1
    if (selectedLevel === 0) {
      const done = heatSources[0].detected;
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = "rgba(10, 12, 26, 0.78)";
      ctx.strokeStyle = done ? "rgba(94, 255, 184, 0.55)" : "rgba(255, 190, 46, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(CENTER_X - 245, GAME_HEIGHT - 46, 490, 30, 15);
      ctx.fill();
      ctx.stroke();
      ctx.font = "600 11.5px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = done ? "#8cffcb" : "#ffe6a8";
      ctx.fillText(
        done
          ? "Heat source detected! Reach 100 pts to unlock Level II · Twin Sanctum"
          : "TUTORIAL: Click/Q/E to select a shard · Z/X/R to aim the beam at VENT A",
        CENTER_X,
        GAME_HEIGHT - 27
      );
      ctx.restore();
    }

    ctx.restore();
  }

  function drawAmbientMotes() {
    motes.forEach((m) => {
      ctx.globalAlpha = m.alpha;
      ctx.fillStyle = m.y > 420 ? "#ff9f5a" : "#c8d6ff";
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  function drawKaleidoscopeBackdrop() {
    drawChamberBackground();
    drawStainedGlassRoseWindow();
    drawAncientArchitecture();
    drawAmbientMotes();
  }

  function drawPhotons() {
    photons.forEach((ph) => {
      const spec = SPECTRUM[ph.colorIndex];
      const x = CENTER_X + Math.cos(ph.angle) * ph.radius;
      const y = CENTER_Y + Math.sin(ph.angle) * ph.radius;

      // Draw faint kaleidoscopic echo around the ring
      for (let s = 1; s < 4; s++) {
        const ea = ph.angle + (Math.PI * 2 * s) / 4;
        const ex = CENTER_X + Math.cos(ea) * ph.radius;
        const ey = CENTER_Y + Math.sin(ea) * ph.radius;
        ctx.fillStyle = spec.color;
        ctx.globalAlpha = 0.09;
        ctx.beginPath();
        ctx.arc(ex, ey, ph.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Main photon shard
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ph.rotation);
      ctx.shadowColor = spec.color;
      ctx.shadowBlur = 16;
      ctx.fillStyle = spec.color;
      ctx.beginPath();
      ctx.moveTo(0, -ph.size);
      ctx.lineTo(ph.size * 0.85, 0);
      ctx.lineTo(0, ph.size);
      ctx.lineTo(-ph.size * 0.85, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, 0, ph.size * 0.28, 0, Math.PI * 2);
      ctx.fill();
      // Highlight the selected symmetry shard
      if (i === selectedShardIndex && gameState === STATE.PLAYING) {
        ctx.strokeStyle = "#ffbe2e";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(dist + 2, 0, 14 + shardPulseTimer * 10, 0, Math.PI * 2);
        ctx.stroke();

        // Resonant beam back to the core
        ctx.strokeStyle = "rgba(255, 190, 46, 0.32)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(dist - 12, 0);
        ctx.stroke();
      }

      ctx.restore();
    });
  }

  function drawBolometerAperture() {
    const spec = SPECTRUM[player.filterIndex];
    const start = player.angle - player.arcSpan / 2;
    const end = player.angle + player.arcSpan / 2;

    ctx.save();
    ctx.translate(CENTER_X, CENTER_Y);

    // Outer glow arc
    ctx.shadowColor = spec.color;
    ctx.shadowBlur = 22;
    ctx.strokeStyle = spec.color;
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, RING_RADIUS, start, end);
    ctx.stroke();

    // Inner white filament
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, RING_RADIUS, start + 0.04, end - 0.04);
    ctx.stroke();

    // Subtle guided tutorial banner in Level 1
    if (selectedLevel === 0) {
      const done = heatSources[0].detected;
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = "rgba(10, 12, 26, 0.78)";
      ctx.strokeStyle = done ? "rgba(94, 255, 184, 0.55)" : "rgba(255, 190, 46, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(CENTER_X - 245, GAME_HEIGHT - 46, 490, 30, 15);
      ctx.fill();
      ctx.stroke();
      ctx.font = "600 11.5px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = done ? "#8cffcb" : "#ffe6a8";
      ctx.fillText(
        done
          ? "Heat source detected! Reach 100 pts to unlock Level II · Twin Sanctum"
          : "TUTORIAL: Click/Q/E to select a shard · Z/X/R to aim the beam at VENT A",
        CENTER_X,
        GAME_HEIGHT - 27
      );
      ctx.restore();
    }

    ctx.restore();
  }

  function drawParticles() {
    particles.forEach((p) => {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  function drawScanningBeam() {
    if (gameState !== STATE.PLAYING) return;
    const spec = SPECTRUM[player.filterIndex];
    const MAX_BOUNCES = 4;
    const MAX_SEG_LEN = 420;

    let originX = CENTER_X;
    let originY = CENTER_Y;
    let currentShard = selectedShardIndex;
    let shard = getShardPosition(currentShard);

    // First incident segment: core -> selected symmetry shard
    let dirX = shard.x - originX;
    let dirY = shard.y - originY;
    const firstLen = Math.hypot(dirX, dirY) || 1;
    dirX /= firstLen;
    dirY /= firstLen;

    ctx.save();
    ctx.shadowColor = spec.color;
    ctx.shadowBlur = 12;
    ctx.strokeStyle = spec.color;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.lineTo(shard.x, shard.y);
    ctx.stroke();

    // Multi-bounce reflection loop across mirror shards and heat receivers
    const visited = new Set([currentShard]);
    originX = shard.x;
    originY = shard.y;

    for (let bounce = 0; bounce < MAX_BOUNCES; bounce++) {
      const mAngle = shardAngles[currentShard];
      // Mirror surface normal perpendicular to shard angle
      const nx = -Math.sin(mAngle);
      const ny = Math.cos(mAngle);
      const dot = dirX * nx + dirY * ny;
      dirX = dirX - 2 * dot * nx;
      dirY = dirY - 2 * dot * ny;
      const dLen = Math.hypot(dirX, dirY) || 1;
      dirX /= dLen;
      dirY /= dLen;

      // Find nearest unvisited mirror shard along the reflected ray
      let nextShard = -1;
      let bestT = MAX_SEG_LEN;
      for (let i = 0; i < SYMMETRY; i++) {
        if (visited.has(i)) continue;
        const p = getShardPosition(i);
        const vx = p.x - originX;
        const vy = p.y - originY;
        const t = vx * dirX + vy * dirY;
        if (t > 12 && t < bestT) {
          const perp = Math.abs(vx * -dirY + vy * dirX);
          if (perp < 22) {
            bestT = t;
            nextShard = i;
          }
        }
      }

      const endX = originX + dirX * bestT;
      const endY = originY + dirY * bestT;

      // Draw reflected beam segment
      ctx.setLineDash(bounce === 0 ? [7, 5] : [4, 4]);
      ctx.strokeStyle = bounce === 0 ? "#ffbe2e" : "#ff8c3a";
      ctx.globalAlpha = Math.max(0.35, 0.8 - bounce * 0.14);
      ctx.lineWidth = Math.max(1.2, 2.2 - bounce * 0.25);
      ctx.beginPath();
      ctx.moveTo(originX, originY);
      ctx.lineTo(endX, endY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Directional arrowhead along the segment
      const arrowDist = Math.min(bestT * 0.55, 110);
      const ax = originX + dirX * arrowDist;
      const ay = originY + dirY * arrowDist;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(Math.atan2(dirY, dirX));
      ctx.fillStyle = bounce === 0 ? "#ffbe2e" : "#ff8c3a";
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-5, -4.5);
      ctx.lineTo(-5, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Check active heat receivers illuminated by this reflected segment
      getActiveHeatSources().forEach((hs) => {
        const vx = hs.x - originX;
        const vy = hs.y - originY;
        const proj = vx * dirX + vy * dirY;
        if (proj > 0 && proj < bestT) {
          const perp = Math.abs(vx * -dirY + vy * dirX);
          if (perp < 38) {
            if (!hs.detected) {
              hs.detected = true;
              score += 50;
              updateHUD();
              emitBurst(hs.x, hs.y, "#ff8c3a", 20);
              const active = getActiveHeatSources();
              if (active.every((s) => s.detected)) {
                completeLevel();
              }
            }
            ctx.strokeStyle = "#ff8c3a";
            ctx.globalAlpha = 0.9;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(hs.x, hs.y, 26 + Math.sin(elapsed * 8) * 3, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      });

      if (nextShard === -1) break;
      visited.add(nextShard);
      originX = endX;
      originY = endY;
      currentShard = nextShard;

      // Reflection flash at bounce point
      ctx.fillStyle = "#ffffff";
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(originX, originY, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw persistent glowing indicators for all detected heat sources
    heatSources.forEach((hs) => {
      if (!hs.detected) return;
      const pulse = 18 + Math.sin(elapsed * 4 + hs.phase) * 4;
      ctx.save();
      ctx.translate(hs.x, hs.y);
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = "#ff9f45";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#ffbe55";
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = "bold 10px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffd9a0";
      ctx.fillText(hs.label, 0, -pulse - 6);
      ctx.restore();
    });

    // Shard mirror angle readout + alignment status indicator
    const idealAngle = (Math.PI * 2 * selectedShardIndex) / SYMMETRY;
    const misalignment = Math.abs(normalizeAngle(shardAngles[selectedShardIndex] - idealAngle));
    const isAligned = misalignment < 0.16;
    const deg = Math.round(((shardAngles[selectedShardIndex] * 180) / Math.PI + 360) % 360);
    ctx.globalAlpha = 0.95;
    ctx.font = "bold 11px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = isAligned ? "#5effb8" : "#ffe08a";
    ctx.fillText(isAligned ? `${deg}° ALIGNED` : `${deg}° SKEWED`, shard.x + 14, shard.y - 12);

    // Subtle guided tutorial banner in Level 1
    if (selectedLevel === 0) {
      const done = heatSources[0].detected;
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = "rgba(10, 12, 26, 0.78)";
      ctx.strokeStyle = done ? "rgba(94, 255, 184, 0.55)" : "rgba(255, 190, 46, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(CENTER_X - 245, GAME_HEIGHT - 46, 490, 30, 15);
      ctx.fill();
      ctx.stroke();
      ctx.font = "600 11.5px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = done ? "#8cffcb" : "#ffe6a8";
      ctx.fillText(
        done
          ? "Heat source detected! Reach 100 pts to unlock Level II · Twin Sanctum"
          : "TUTORIAL: Click/Q/E to select a shard · Z/X/R to aim the beam at VENT A",
        CENTER_X,
        GAME_HEIGHT - 27
      );
      ctx.restore();
    }

    ctx.restore();
  }

  function drawAimingCursor() {
    if (gameState !== STATE.PLAYING || !cursor.visible) return;
    const spec = SPECTRUM[player.filterIndex];
    ctx.save();
    ctx.translate(cursor.x, cursor.y);
    ctx.strokeStyle = spec.color;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(-5, 0);
    ctx.moveTo(5, 0);
    ctx.lineTo(14, 0);
    ctx.moveTo(0, -14);
    ctx.lineTo(0, -5);
    ctx.moveTo(0, 5);
    ctx.lineTo(0, 14);
    ctx.stroke();
    // Subtle guided tutorial banner in Level 1
    if (selectedLevel === 0) {
      const done = heatSources[0].detected;
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = "rgba(10, 12, 26, 0.78)";
      ctx.strokeStyle = done ? "rgba(94, 255, 184, 0.55)" : "rgba(255, 190, 46, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(CENTER_X - 245, GAME_HEIGHT - 46, 490, 30, 15);
      ctx.fill();
      ctx.stroke();
      ctx.font = "600 11.5px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = done ? "#8cffcb" : "#ffe6a8";
      ctx.fillText(
        done
          ? "Heat source detected! Reach 100 pts to unlock Level II · Twin Sanctum"
          : "TUTORIAL: Click/Q/E to select a shard · Z/X/R to aim the beam at VENT A",
        CENTER_X,
        GAME_HEIGHT - 27
      );
      ctx.restore();
    }

    ctx.restore();
  }

  function drawLevel2SplitWalkway() {
    if (selectedLevel !== 1 || gameState !== STATE.PLAYING) return;
    const laneLeft = CENTER_X - 58;
    const laneRight = CENTER_X + 58;

    ctx.save();
    // Shaded central patrol corridor
    ctx.fillStyle = "rgba(255, 46, 99, 0.06)";
    ctx.fillRect(laneLeft, 0, laneRight - laneLeft, GAME_HEIGHT);

    // Split lane dashed divider rails
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = "rgba(255, 77, 90, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(laneLeft, 0);
    ctx.lineTo(laneLeft, GAME_HEIGHT);
    ctx.moveTo(laneRight, 0);
    ctx.lineTo(laneRight, GAME_HEIGHT);
    ctx.stroke();
    ctx.setLineDash([]);

    // Patrol sentry orb colored by detection state
    const sentryColor =
      patrol.state === "ALERT"
        ? "#ff2e4d"
        : patrol.state === "SUSPICIOUS"
        ? "#ff9f2e"
        : "#7ea8ff";

    const pg = ctx.createRadialGradient(patrol.x, patrol.y, 4, patrol.x, patrol.y, patrol.radius + 16);
    pg.addColorStop(0, "#ffffff");
    pg.addColorStop(0.4, sentryColor);
    pg.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(patrol.x, patrol.y, patrol.radius + 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = sentryColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(patrol.x, patrol.y, patrol.radius, 0, Math.PI * 2);
    ctx.stroke();

    // State label & alert meter bar below the sentry
    ctx.font = "700 9.5px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = sentryColor;
    ctx.fillText(patrol.state, patrol.x, patrol.y + patrol.radius + 13);

    const barW = 54;
    const barX = patrol.x - barW / 2;
    const barY = patrol.y + patrol.radius + 17;
    ctx.fillStyle = "rgba(10, 12, 26, 0.85)";
    ctx.fillRect(barX, barY, barW, 5);
    ctx.fillStyle = sentryColor;
    ctx.fillRect(barX, barY, barW * (patrol.alertLevel / 100), 5);

    // Detected heat-target counter, stage timer & alert indicator pill
    const detectedCount = heatSources.filter((hs) => hs.detected).length;
    const mins = Math.floor(levelTimer / 60);
    const secs = String(Math.floor(levelTimer % 60)).padStart(2, "0");
    ctx.fillStyle = "rgba(10, 12, 26, 0.86)";
    ctx.strokeStyle =
      patrol.state === "ALERT"
        ? "rgba(255, 46, 77, 0.7)"
        : "rgba(255, 190, 46, 0.45)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(CENTER_X - 185, 16, 370, 26, 13);
    ctx.fill();
    ctx.stroke();
    ctx.font = "700 11px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = levelTimer <= 15 ? "#ff7a8a" : "#ffe08a";
    ctx.fillText(
      `TARGETS: ${detectedCount}/${heatSources.length}   ·   TIME: ${mins}:${secs}   ·   ALERT: ${patrol.state}`,
      CENTER_X,
      33
    );

    ctx.restore();
  }

  function drawDevicePing() {
    if (!devicePing) return;
    ctx.save();
    ctx.strokeStyle = SPECTRUM[player.filterIndex].color;
    ctx.globalAlpha = Math.max(0, devicePing.alpha);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(devicePing.x, devicePing.y, devicePing.r, 0, Math.PI * 2);
    ctx.stroke();
    // Subtle guided tutorial banner in Level 1
    if (selectedLevel === 0) {
      const done = heatSources[0].detected;
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = "rgba(10, 12, 26, 0.78)";
      ctx.strokeStyle = done ? "rgba(94, 255, 184, 0.55)" : "rgba(255, 190, 46, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(CENTER_X - 245, GAME_HEIGHT - 46, 490, 30, 15);
      ctx.fill();
      ctx.stroke();
      ctx.font = "600 11.5px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = done ? "#8cffcb" : "#ffe6a8";
      ctx.fillText(
        done
          ? "Heat source detected! Reach 100 pts to unlock Level II · Twin Sanctum"
          : "TUTORIAL: Click/Q/E to select a shard · Z/X/R to aim the beam at VENT A",
        CENTER_X,
        GAME_HEIGHT - 27
      );
      ctx.restore();
    }

    ctx.restore();
  }

  function render() {
    ctx.save();
    ctx.fillStyle = "#05060d";
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    if (screenShake > 0) {
      const dx = (Math.random() - 0.5) * screenShake;
      const dy = (Math.random() - 0.5) * screenShake;
      ctx.translate(dx, dy);
    }

    drawKaleidoscopeBackdrop();
    drawLevel2SplitWalkway();
    drawScanningBeam();
    drawDevicePing();
    drawPhotons();
    drawBolometerAperture();
    drawParticles();
    drawAimingCursor();

    // Subtle guided tutorial banner in Level 1
    if (selectedLevel === 0) {
      const done = heatSources[0].detected;
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = "rgba(10, 12, 26, 0.78)";
      ctx.strokeStyle = done ? "rgba(94, 255, 184, 0.55)" : "rgba(255, 190, 46, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(CENTER_X - 245, GAME_HEIGHT - 46, 490, 30, 15);
      ctx.fill();
      ctx.stroke();
      ctx.font = "600 11.5px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = done ? "#8cffcb" : "#ffe6a8";
      ctx.fillText(
        done
          ? "Heat source detected! Reach 100 pts to unlock Level II · Twin Sanctum"
          : "TUTORIAL: Click/Q/E to select a shard · Z/X/R to aim the beam at VENT A",
        CENTER_X,
        GAME_HEIGHT - 27
      );
      ctx.restore();
    }

    ctx.restore();
  }

  // -----------------------------
  // 7. Main Rendering Loop
  // -----------------------------
  let lastTime = performance.now();

  function gameLoop(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
  }

  setFilter(0);
  updateHUD();
  requestAnimationFrame(gameLoop);
})();
