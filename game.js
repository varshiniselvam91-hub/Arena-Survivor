// ============================================================================
// Arena Survivor - Top-Down 2D Survival Game
// Pure HTML5 Canvas + Vanilla JavaScript (runs directly via index.html)
// ============================================================================

// --- Canvas & DOM Elements --------------------------------------------------
const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const hpText = document.getElementById("hp-text");
const hpBar = document.getElementById("hp-bar");
const xpText = document.getElementById("xp-text");
const xpBar = document.getElementById("xp-bar");
const levelText = document.getElementById("level-text");
const scoreText = document.getElementById("score-text");
const timeText = document.getElementById("time-text");

const startScreen = document.getElementById("start-screen");
const levelUpScreen = document.getElementById("levelup-screen");
const gameOverScreen = document.getElementById("gameover-screen");

const startButton = document.getElementById("start-button");
const restartButton = document.getElementById("restart-button");
const upgradeChoicesContainer = document.getElementById("upgrade-choices");

const startHighScoreEl = document.getElementById("start-high-score");
const gameOverHighScoreEl = document.getElementById("gameover-high-score");
const finalScoreEl = document.getElementById("final-score");
const finalTimeEl = document.getElementById("final-time");
const newRecordBadge = document.getElementById("new-record-badge");

// --- Constants & Configuration ----------------------------------------------
const ARENA_WIDTH = canvas.width;
const ARENA_HEIGHT = canvas.height;
const HIGH_SCORE_STORAGE_KEY = "arenaSurvivorHighScore";

// Base stats for a fresh run
const INITIAL_PLAYER_STATS = {
  radius: 16,
  speed: 220,         // pixels per second
  maxHealth: 100,
  fireInterval: 0.5,  // shoots every 0.5 seconds by default
  bulletDamage: 20,
  bulletSpeed: 480,
  bulletCount: 1,
  pickupRadius: 55
};

// Upgrade pool shown on level up (3 random distinct options are picked)
const UPGRADES = [
  {
    id: "faster_shooting",
    tag: "Fire Rate",
    title: "Rapid Fire",
    description: "Shoot 18% faster at the nearest enemy.",
    apply(player) {
      player.fireInterval = Math.max(0.12, player.fireInterval * 0.82);
    }
  },
  {
    id: "more_damage",
    tag: "Power",
    title: "Heavy Rounds",
    description: "Increase bullet damage by +10.",
    apply(player) {
      player.bulletDamage += 10;
    }
  },
  {
    id: "faster_movement",
    tag: "Mobility",
    title: "Quick Feet",
    description: "Increase movement speed by +30.",
    apply(player) {
      player.speed += 30;
    }
  },
  {
    id: "more_health",
    tag: "Vitality",
    title: "Hearty Boost",
    description: "Gain +20 max HP and heal 35 HP.",
    apply(player) {
      player.maxHealth += 20;
      player.health = Math.min(player.maxHealth, player.health + 35);
    }
  },
  {
    id: "extra_bullet",
    tag: "Multishot",
    title: "Extra Bullet",
    description: "Fire +1 additional bullet per volley.",
    apply(player) {
      player.bulletCount += 1;
    }
  }
];

// Enemy types: normal walkers, fast runners, and big tough brutes
const ENEMY_TYPES = {
  normal: {
    radius: 14,
    baseSpeed: 85,
    baseHealth: 20,
    damage: 14,
    score: 10,
    gemChance: 0.7,
    xpValue: 1,
    color: "#fb7185",
    outline: "#be123c"
  },
  fast: {
    radius: 11,
    baseSpeed: 132,
    baseHealth: 15,
    damage: 10,
    score: 15,
    gemChance: 0.65,
    xpValue: 1,
    color: "#f59e0b",
    outline: "#b45309"
  },
  brute: {
    radius: 24,
    baseSpeed: 56,
    baseHealth: 75,
    damage: 25,
    score: 35,
    gemChance: 1.0,
    xpValue: 3,
    color: "#a855f7",
    outline: "#6b21a8"
  }
};

// --- Game State -------------------------------------------------------------
const keysPressed = new Set();

let gameState = "start"; // "start" | "playing" | "levelup" | "gameover"
let lastFrameTime = 0;

let player = null;
let enemies = [];
let bullets = [];
let gems = [];
let particles = [];

let score = 0;
let highScore = loadHighScore();
let survivalTime = 0;
let level = 1;
let xp = 0;
let xpToNextLevel = 5;

let shootTimer = 0;
let spawnTimer = 0;

// --- High Score Storage Helpers ---------------------------------------------
function loadHighScore() {
  try {
    const saved = localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
    const parsed = Number.parseInt(saved, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch (err) {
    // Fallback if storage is disabled
    return 0;
  }
}

function saveHighScore(newScore) {
  try {
    localStorage.setItem(HIGH_SCORE_STORAGE_KEY, String(newScore));
  } catch (err) {
    // Ignore storage write errors gracefully
  }
}

// --- Initialization & Reset -------------------------------------------------
function createPlayer() {
  return {
    x: ARENA_WIDTH / 2,
    y: ARENA_HEIGHT / 2,
    radius: INITIAL_PLAYER_STATS.radius,
    speed: INITIAL_PLAYER_STATS.speed,
    health: INITIAL_PLAYER_STATS.maxHealth,
    maxHealth: INITIAL_PLAYER_STATS.maxHealth,
    fireInterval: INITIAL_PLAYER_STATS.fireInterval,
    bulletDamage: INITIAL_PLAYER_STATS.bulletDamage,
    bulletSpeed: INITIAL_PLAYER_STATS.bulletSpeed,
    bulletCount: INITIAL_PLAYER_STATS.bulletCount,
    pickupRadius: INITIAL_PLAYER_STATS.pickupRadius,
    invulnTimer: 0, // Brief grace period after taking contact damage
    aimAngle: 0
  };
}

function resetGame() {
  player = createPlayer();
  enemies = [];
  bullets = [];
  gems = [];
  particles = [];

  score = 0;
  survivalTime = 0;
  level = 1;
  xp = 0;
  xpToNextLevel = 5;

  shootTimer = 0;
  spawnTimer = 0.6;
  keysPressed.clear();

  updateHUD();
}

function startGame() {
  resetGame();
  gameState = "playing";
  startScreen.classList.add("hidden");
  levelUpScreen.classList.add("hidden");
  gameOverScreen.classList.add("hidden");
}

// --- Input Handling ---------------------------------------------------------
const MOVEMENT_KEYS = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD",
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"
]);

window.addEventListener("keydown", (event) => {
  if (MOVEMENT_KEYS.has(event.code)) {
    event.preventDefault();
    keysPressed.add(event.code);
  }
});

window.addEventListener("keyup", (event) => {
  keysPressed.delete(event.code);
});

window.addEventListener("blur", () => {
  // Prevent stuck movement keys if the browser tab loses focus
  keysPressed.clear();
});

startButton.addEventListener("click", startGame);
restartButton.addEventListener("click", startGame);

// --- Utility Helpers --------------------------------------------------------
function formatTime(seconds) {
  const totalSeconds = Math.floor(seconds);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function spawnParticles(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 140;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 2 + Math.random() * 3,
      life: 0.25 + Math.random() * 0.25,
      maxLife: 0.5,
      color
    });
  }
}

// --- Spawning & Combat Logic ------------------------------------------------
function spawnEnemy() {
  // Choose enemy type based on survival time so tougher foes appear more often later
  const roll = Math.random();
  let typeKey = "normal";
  const bruteChance = Math.min(0.28, 0.06 + survivalTime * 0.0022);
  const fastChance = Math.min(0.32, 0.1 + survivalTime * 0.002);

  if (roll < bruteChance) {
    typeKey = "brute";
  } else if (roll < bruteChance + fastChance) {
    typeKey = "fast";
  }

  const template = ENEMY_TYPES[typeKey];

  // Pick a random edge (0: top, 1: right, 2: bottom, 3: left) just outside the arena
  const edge = Math.floor(Math.random() * 4);
  const margin = template.radius + 8;
  let x = 0;
  let y = 0;

  if (edge === 0) {
    x = Math.random() * ARENA_WIDTH;
    y = -margin;
  } else if (edge === 1) {
    x = ARENA_WIDTH + margin;
    y = Math.random() * ARENA_HEIGHT;
  } else if (edge === 2) {
    x = Math.random() * ARENA_WIDTH;
    y = ARENA_HEIGHT + margin;
  } else {
    x = -margin;
    y = Math.random() * ARENA_HEIGHT;
  }

  // Enemies slowly become faster and slightly tougher as time passes
  const speedScale = 1 + Math.min(1.4, survivalTime * 0.009);
  const healthScale = 1 + Math.floor(survivalTime / 45) * 0.25;

  enemies.push({
    type: typeKey,
    x,
    y,
    radius: template.radius,
    speed: template.baseSpeed * speedScale,
    health: Math.round(template.baseHealth * healthScale),
    maxHealth: Math.round(template.baseHealth * healthScale),
    damage: template.damage,
    score: template.score,
    gemChance: template.gemChance,
    xpValue: template.xpValue,
    color: template.color,
    outline: template.outline,
    hitFlash: 0
  });
}

function findNearestEnemy() {
  let nearest = null;
  let nearestDist = Infinity;

  for (const enemy of enemies) {
    const dist = distance(player.x, player.y, enemy.x, enemy.y);
    if (dist < nearestDist) {
      nearestDist = dist;
      nearest = enemy;
    }
  }

  return nearest;
}

function fireAutoAttack() {
  const target = findNearestEnemy();
  if (!target) {
    return;
  }

  const baseAngle = Math.atan2(target.y - player.y, target.x - player.x);
  player.aimAngle = baseAngle;

  // Spread bullets evenly in a small fan if the player has Extra Bullet upgrades
  const count = player.bulletCount;
  const spreadStep = 0.16; // radians (~9 degrees) between bullets
  const startOffset = -((count - 1) * spreadStep) / 2;

  for (let i = 0; i < count; i++) {
    const angle = baseAngle + startOffset + i * spreadStep;
    bullets.push({
      x: player.x + Math.cos(angle) * (player.radius + 4),
      y: player.y + Math.sin(angle) * (player.radius + 4),
      vx: Math.cos(angle) * player.bulletSpeed,
      vy: Math.sin(angle) * player.bulletSpeed,
      radius: 5,
      damage: player.bulletDamage
    });
  }
}

// --- Level-Up System --------------------------------------------------------
function pickRandomUpgrades(count) {
  const pool = [...UPGRADES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

function openLevelUpMenu() {
  gameState = "levelup";
  keysPressed.clear();
  upgradeChoicesContainer.innerHTML = "";

  const choices = pickRandomUpgrades(3);

  for (const upgrade of choices) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "upgrade-btn";
    button.innerHTML = `
      <span class="upgrade-tag">${upgrade.tag}</span>
      <span class="upgrade-title">${upgrade.title}</span>
      <span class="upgrade-desc">${upgrade.description}</span>
    `;

    button.addEventListener("click", () => {
      upgrade.apply(player);
      levelUpScreen.classList.add("hidden");
      updateHUD();

      // If leftover XP is still enough for another level, show another choice
      if (xp >= xpToNextLevel) {
        triggerNextLevel();
      } else {
        gameState = "playing";
      }
    });

    upgradeChoicesContainer.appendChild(button);
  }

  levelUpScreen.classList.remove("hidden");
}

function triggerNextLevel() {
  xp -= xpToNextLevel;
  level += 1;
  xpToNextLevel = Math.round(xpToNextLevel * 1.35 + 2);
  updateHUD();
  openLevelUpMenu();
}

// --- Game Over & HUD Updates ------------------------------------------------
function triggerGameOver() {
  gameState = "gameover";
  keysPressed.clear();

  let isNewRecord = false;
  if (score > highScore) {
    highScore = score;
    saveHighScore(highScore);
    isNewRecord = true;
  }

  finalScoreEl.textContent = String(score);
  finalTimeEl.textContent = formatTime(survivalTime);
  gameOverHighScoreEl.textContent = String(highScore);
  startHighScoreEl.textContent = String(highScore);
  newRecordBadge.classList.toggle("hidden", !isNewRecord);

  gameOverScreen.classList.remove("hidden");
}

function updateHUD() {
  if (!player) {
    return;
  }

  const hpPercent = Math.max(0, (player.health / player.maxHealth) * 100);
  const xpPercent = Math.min(100, (xp / xpToNextLevel) * 100);

  hpText.textContent = `${Math.ceil(player.health)} / ${player.maxHealth}`;
  hpBar.style.width = `${hpPercent}%`;

  xpText.textContent = `${xp} / ${xpToNextLevel}`;
  xpBar.style.width = `${xpPercent}%`;

  levelText.textContent = String(level);
  scoreText.textContent = String(score);
  timeText.textContent = formatTime(survivalTime);
}

// --- Frame Update (60 FPS target using deltaTime) ---------------------------
function update(dt) {
  if (gameState !== "playing") {
    return;
  }

  survivalTime += dt;

  // 1. Player movement (WASD or Arrow keys, normalized for diagonal speed)
  let moveX = 0;
  let moveY = 0;

  if (keysPressed.has("KeyW") || keysPressed.has("ArrowUp")) moveY -= 1;
  if (keysPressed.has("KeyS") || keysPressed.has("ArrowDown")) moveY += 1;
  if (keysPressed.has("KeyA") || keysPressed.has("ArrowLeft")) moveX -= 1;
  if (keysPressed.has("KeyD") || keysPressed.has("ArrowRight")) moveX += 1;

  if (moveX !== 0 || moveY !== 0) {
    const length = Math.hypot(moveX, moveY);
    moveX /= length;
    moveY /= length;

    player.x += moveX * player.speed * dt;
    player.y += moveY * player.speed * dt;

    // Keep player inside the fixed arena bounds
    player.x = clamp(player.x, player.radius, ARENA_WIDTH - player.radius);
    player.y = clamp(player.y, player.radius, ARENA_HEIGHT - player.radius);
  }

  if (player.invulnTimer > 0) {
    player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  }

  // 2. Auto-shooting every fireInterval seconds (0.5s base)
  shootTimer += dt;
  if (shootTimer >= player.fireInterval && enemies.length > 0) {
    shootTimer = 0;
    fireAutoAttack();
  }

  // 3. Enemy spawning (spawn rate accelerates over time)
  const currentSpawnInterval = Math.max(0.28, 1.35 - survivalTime * 0.012);
  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnTimer = currentSpawnInterval;
    spawnEnemy();
  }

  // 4. Move bullets and check collisions with enemies
  for (let i = bullets.length - 1; i >= 0; i--) {
    const bullet = bullets[i];
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;

    // Remove bullets that leave the arena
    if (
      bullet.x < -20 ||
      bullet.x > ARENA_WIDTH + 20 ||
      bullet.y < -20 ||
      bullet.y > ARENA_HEIGHT + 20
    ) {
      bullets.splice(i, 1);
      continue;
    }

    // Check collision against enemies
    for (let j = enemies.length - 1; j >= 0; j--) {
      const enemy = enemies[j];
      if (distance(bullet.x, bullet.y, enemy.x, enemy.y) <= bullet.radius + enemy.radius) {
        enemy.health -= bullet.damage;
        enemy.hitFlash = 0.08;
        spawnParticles(bullet.x, bullet.y, "#fde047", 4);
        bullets.splice(i, 1);

        if (enemy.health <= 0) {
          score += enemy.score;
          spawnParticles(enemy.x, enemy.y, enemy.color, 10);

          // Enemies sometimes drop an XP gem
          if (Math.random() < enemy.gemChance) {
            gems.push({
              x: enemy.x,
              y: enemy.y,
              radius: enemy.xpValue > 1 ? 8 : 6,
              value: enemy.xpValue,
              bobOffset: Math.random() * Math.PI * 2
            });
          }

          enemies.splice(j, 1);
        }
        break;
      }
    }
  }

  // 5. Move enemies toward the player and check contact damage
  for (const enemy of enemies) {
    const angle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
    enemy.x += Math.cos(angle) * enemy.speed * dt;
    enemy.y += Math.sin(angle) * enemy.speed * dt;

    if (enemy.hitFlash > 0) {
      enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
    }

    // Check player collision
    const hitDist = player.radius + enemy.radius;
    if (distance(player.x, player.y, enemy.x, enemy.y) < hitDist && player.invulnTimer <= 0) {
      player.health = Math.max(0, player.health - enemy.damage);
      player.invulnTimer = 0.45; // Short grace period so contact doesn't drain instantly
      spawnParticles(player.x, player.y, "#ef4444", 8);

      if (player.health <= 0) {
        updateHUD();
        triggerGameOver();
        return;
      }
    }
  }

  // 6. XP gem attraction and collection
  for (let i = gems.length - 1; i >= 0; i--) {
    const gem = gems[i];
    const distToPlayer = distance(player.x, player.y, gem.x, gem.y);

    // Pull gems gently toward the player when nearby
    if (distToPlayer < player.pickupRadius) {
      const pullAngle = Math.atan2(player.y - gem.y, player.x - gem.x);
      const pullSpeed = 290;
      gem.x += Math.cos(pullAngle) * pullSpeed * dt;
      gem.y += Math.sin(pullAngle) * pullSpeed * dt;
    }

    if (distToPlayer <= player.radius + gem.radius + 4) {
      xp += gem.value;
      score += 2;
      spawnParticles(gem.x, gem.y, "#4ade80", 5);
      gems.splice(i, 1);

      if (xp >= xpToNextLevel) {
        triggerNextLevel();
        return;
      }
    }
  }

  // 7. Update hit/death particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
    }
  }

  updateHUD();
}

// --- Rendering --------------------------------------------------------------
function drawArenaBackground() {
  ctx.fillStyle = "#0c1326";
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  // Subtle tile grid so movement across the arena feels clear
  const gridSize = 45;
  ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
  ctx.lineWidth = 1;

  ctx.beginPath();
  for (let x = gridSize; x < ARENA_WIDTH; x += gridSize) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, ARENA_HEIGHT);
  }
  for (let y = gridSize; y < ARENA_HEIGHT; y += gridSize) {
    ctx.moveTo(0, y);
    ctx.lineTo(ARENA_WIDTH, y);
  }
  ctx.stroke();
}

function drawGems() {
  for (const gem of gems) {
    const pulse = Math.sin(survivalTime * 6 + gem.bobOffset) * 1.5;
    const size = gem.radius + pulse * 0.4;

    ctx.save();
    ctx.translate(gem.x, gem.y);
    ctx.fillStyle = gem.value > 1 ? "#22d3ee" : "#4ade80";
    ctx.strokeStyle = "#ecfeff";
    ctx.lineWidth = 1.5;

    // Draw a glowing diamond shape
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.78, 0);
    ctx.lineTo(0, size);
    ctx.lineTo(-size * 0.78, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawBullets() {
  for (const bullet of bullets) {
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, bullet.radius, 0, Math.PI * 2);
    ctx.fillStyle = "#facc15";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, bullet.radius * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = "#fef9c3";
    ctx.fill();
  }
}

function drawEnemies() {
  for (const enemy of enemies) {
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
    ctx.fillStyle = enemy.hitFlash > 0 ? "#ffffff" : enemy.color;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = enemy.outline;
    ctx.stroke();

    // Small health bar above damaged tough enemies
    if (enemy.health < enemy.maxHealth) {
      const barWidth = enemy.radius * 2;
      const barHeight = 4;
      const barX = enemy.x - barWidth / 2;
      const barY = enemy.y - enemy.radius - 9;

      ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
      ctx.fillRect(barX, barY, barWidth, barHeight);

      ctx.fillStyle = "#4ade80";
      ctx.fillRect(barX, barY, barWidth * (enemy.health / enemy.maxHealth), barHeight);
    }
  }
}

function drawPlayer() {
  if (!player) {
    return;
  }

  // Blink slightly during post-hit grace period
  if (player.invulnTimer > 0 && Math.floor(player.invulnTimer * 20) % 2 === 0) {
    ctx.globalAlpha = 0.55;
  }

  // Soft outer glow
  ctx.beginPath();
  ctx.arc(player.x, player.y, player.radius + 5, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(56, 189, 248, 0.18)";
  ctx.fill();

  // Main player circle
  ctx.beginPath();
  ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
  ctx.fillStyle = "#38bdf8";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#e0f2fe";
  ctx.stroke();

  // Small turret dot showing aim direction
  const dotX = player.x + Math.cos(player.aimAngle) * (player.radius - 3);
  const dotY = player.y + Math.sin(player.aimAngle) * (player.radius - 3);
  ctx.beginPath();
  ctx.arc(dotX, dotY, 4, 0, Math.PI * 2);
  ctx.fillStyle = "#facc15";
  ctx.fill();

  ctx.globalAlpha = 1;
}

function drawParticles() {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function render() {
  drawArenaBackground();
  drawGems();
  drawParticles();
  drawBullets();
  drawEnemies();
  drawPlayer();
}

// --- Main Animation Loop ----------------------------------------------------
function gameLoop(timestamp) {
  if (!lastFrameTime) {
    lastFrameTime = timestamp;
  }

  // Clamp deltaTime so pausing or switching tabs doesn't create huge jumps
  const deltaTime = Math.min(0.05, (timestamp - lastFrameTime) / 1000);
  lastFrameTime = timestamp;

  update(deltaTime);
  render();

  requestAnimationFrame(gameLoop);
}

// --- Startup ----------------------------------------------------------------
startHighScoreEl.textContent = String(highScore);
gameOverHighScoreEl.textContent = String(highScore);
resetGame();
requestAnimationFrame(gameLoop);
