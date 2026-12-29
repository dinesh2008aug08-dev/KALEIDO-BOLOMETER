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
  const finalScoreEl = document.getElementById("finalScoreVal");
  const hudDot = document.getElementById("hudDot");
  const menuOverlay = document.getElementById("menuOverlay");
  const gameOverOverlay = document.getElementById("gameOverOverlay");
  const startBtn = document.getElementById("startBtn");
  const restartBtn = document.getElementById("restartBtn");
  const filterChips = Array.from(document.querySelectorAll(".filter-chip"));

  // -----------------------------
  // 3. Game State
  // -----------------------------
  const STATE = {
    MENU: "MENU",
    PLAYING: "PLAYING",
    GAME_OVER: "GAME_OVER",
  };

  let gameState = STATE.MENU;
  let score = 0;
  let bestScore = Number(localStorage.getItem("kaleido_bolometer_best") || 0);
  let combo = 1;
  let flux = 100;
  let elapsed = 0;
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
  };

  let photons = [];
  let particles = [];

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
  }

  function spawnPhoton() {
    const colorIndex = Math.floor(Math.random() * SPECTRUM.length);
    const angle = Math.random() * Math.PI * 2;
    const speed = 95 + Math.min(elapsed * 2.4, 150) + Math.random() * 25;
    photons.push({
      angle,
      radius: 18,
      speed,
      colorIndex,
      size: 11 + Math.random() * 4,
      spin: (Math.random() - 0.5) * 3,
      rotation: Math.random() * Math.PI * 2,
    });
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

  function startGame() {
    gameState = STATE.PLAYING;
    score = 0;
    combo = 1;
    flux = 100;
    elapsed = 0;
    spawnTimer = 0.4;
    screenShake = 0;
    photons = [];
    particles = [];
    setFilter(0);
    updateHUD();
    menuOverlay.classList.add("hidden");
    gameOverOverlay.classList.add("hidden");
  }

  function endGame() {
    gameState = STATE.GAME_OVER;
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem("kaleido_bolometer_best", String(bestScore));
    }
    finalScoreEl.textContent = String(score);
    updateHUD();
    gameOverOverlay.classList.remove("hidden");
  }

  // Input listeners
  window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = true;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = true;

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
  });

  canvas.addEventListener("pointermove", (e) => {
    if (gameState !== STATE.PLAYING) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = GAME_WIDTH / rect.width;
    const scaleY = GAME_HEIGHT / rect.height;
    const mx = (e.clientX - rect.left) * scaleX;
    const my = (e.clientY - rect.top) * scaleY;
    player.angle = Math.atan2(my - CENTER_Y, mx - CENTER_X);
  });

  canvas.addEventListener("pointerdown", () => {
    if (gameState === STATE.PLAYING) {
      cycleFilter();
    }
  });

  filterChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      setFilter(Number(chip.dataset.index));
    });
  });

  startBtn.addEventListener("click", startGame);
  restartBtn.addEventListener("click", startGame);

  // -----------------------------
  // 5. Update Step (Fixed-Feel Delta Time)
  // -----------------------------
  function update(dt) {
    elapsed += dt;

    if (screenShake > 0) {
      screenShake = Math.max(0, screenShake - dt * 28);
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

    // Keyboard rotation
    if (keys.left) player.angle -= player.rotateSpeed * dt;
    if (keys.right) player.angle += player.rotateSpeed * dt;

    // Spawn photons progressively faster
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnPhoton();
      const interval = Math.max(0.45, 1.25 - elapsed * 0.015);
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

      // Escaped beyond the sensor ring
      if (ph.radius > RING_RADIUS + 46) {
        combo = 1;
        flux -= 8;
        screenShake = 4;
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
  function drawKaleidoscopeBackdrop() {
    ctx.save();
    ctx.translate(CENTER_X, CENTER_Y);

    // Radial spokes
    for (let i = 0; i < SYMMETRY; i++) {
      const a = (Math.PI * 2 * i) / SYMMETRY + elapsed * 0.08;
      ctx.save();
      ctx.rotate(a);
      ctx.strokeStyle = "rgba(130, 150, 255, 0.08)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(RING_RADIUS + 95, 0);
      ctx.stroke();

      // Subtle mirrored diamond motif
      const pulse = 80 + Math.sin(elapsed * 1.4 + i) * 14;
      ctx.strokeStyle = "rgba(34, 243, 255, 0.07)";
      ctx.beginPath();
      ctx.moveTo(pulse, 0);
      ctx.lineTo(pulse + 24, 18);
      ctx.lineTo(pulse + 48, 0);
      ctx.lineTo(pulse + 24, -18);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    // Concentric calibration rings
    [60, 125, RING_RADIUS, RING_RADIUS + 46].forEach((r, idx) => {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle =
        idx === 2 ? "rgba(255, 255, 255, 0.18)" : "rgba(255, 255, 255, 0.06)";
      ctx.lineWidth = idx === 2 ? 2 : 1;
      ctx.stroke();
    });

    // Central emitter core
    const spec = SPECTRUM[player.filterIndex];
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 32);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.4, spec.color);
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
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
    drawPhotons();
    drawBolometerAperture();
    drawParticles();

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
