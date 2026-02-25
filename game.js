const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const lengthEl = document.getElementById("length");
const finalScoreEl = document.getElementById("finalScore");
const gameOverEl = document.getElementById("gameOver");
const restartBtn = document.getElementById("restartBtn");
const boostBtn = document.getElementById("boostBtn");
const joystickBase = document.getElementById("joystickBase");
const joystickKnob = document.getElementById("joystickKnob");

const world = { width: 2400, height: 2400 };
const foodCount = 260;
const botCount = 6;

let state;
let foods;
let bots;
let camera;
let lastTime = 0;
let running = true;

const input = {
  angle: 0,
  force: 0,
  boost: false,
};

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const rand = (min, max) => min + Math.random() * (max - min);

function createWorm({ x, y, color, isBot = false }) {
  const segments = [];
  const segmentRadius = 10;
  const segmentDistance = 9;
  for (let i = 0; i < 12; i += 1) {
    segments.push({ x: x - i * segmentDistance, y, radius: segmentRadius });
  }

  return {
    isBot,
    color,
    glow: color,
    head: segments[0],
    segments,
    angle: rand(0, Math.PI * 2),
    turnSpeed: isBot ? 2.2 : 3.6,
    baseSpeed: isBot ? 90 : 120,
    speed: isBot ? 90 : 120,
    targetLength: segments.length,
    alive: true,
    decisionCooldown: rand(0.1, 0.8),
    targetAngle: rand(0, Math.PI * 2),
    score: 0,
  };
}

function init() {
  resize();
  running = true;

  state = {
    player: createWorm({ x: world.width / 2, y: world.height / 2, color: "#5cff7a" }),
  };

  foods = Array.from({ length: foodCount }, () => ({
    x: rand(20, world.width - 20),
    y: rand(20, world.height - 20),
    radius: rand(3.8, 6.8),
    color: `hsl(${Math.floor(rand(0, 360))} 100% 62%)`,
  }));

  bots = Array.from({ length: botCount }, (_, i) =>
    createWorm({
      x: rand(120, world.width - 120),
      y: rand(120, world.height - 120),
      color: `hsl(${(i * 57) % 360} 92% 61%)`,
      isBot: true,
    }),
  );

  camera = { x: state.player.head.x, y: state.player.head.y };
  gameOverEl.classList.add("hidden");
  updateHud();
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function normalizeAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

function moveWorm(worm, dt, targetAngle, boost) {
  const diff = normalizeAngle(targetAngle - worm.angle);
  worm.angle += clamp(diff, -worm.turnSpeed * dt, worm.turnSpeed * dt);

  const speedBoost = boost ? 1.55 : 1;
  worm.speed = worm.baseSpeed * speedBoost;

  worm.head.x += Math.cos(worm.angle) * worm.speed * dt;
  worm.head.y += Math.sin(worm.angle) * worm.speed * dt;

  worm.head.x = clamp(worm.head.x, 10, world.width - 10);
  worm.head.y = clamp(worm.head.y, 10, world.height - 10);

  for (let i = 1; i < worm.segments.length; i += 1) {
    const prev = worm.segments[i - 1];
    const seg = worm.segments[i];
    const dx = prev.x - seg.x;
    const dy = prev.y - seg.y;
    const dist = Math.hypot(dx, dy) || 1;
    const desired = 9;
    const pull = (dist - desired) * 0.92;
    seg.x += (dx / dist) * pull;
    seg.y += (dy / dist) * pull;
  }

  while (worm.segments.length < worm.targetLength) {
    const tail = worm.segments[worm.segments.length - 1];
    worm.segments.push({ x: tail.x, y: tail.y, radius: 10 });
  }
}

function updateBots(dt) {
  for (const bot of bots) {
    if (!bot.alive) continue;

    bot.decisionCooldown -= dt;
    if (bot.decisionCooldown <= 0) {
      bot.decisionCooldown = rand(0.35, 1.1);

      const nearestFood = foods.reduce(
        (best, f) => {
          const d = Math.hypot(f.x - bot.head.x, f.y - bot.head.y);
          return d < best.dist ? { dist: d, angle: Math.atan2(f.y - bot.head.y, f.x - bot.head.x) } : best;
        },
        { dist: Infinity, angle: bot.targetAngle },
      );

      bot.targetAngle = nearestFood.angle + rand(-0.2, 0.2);
    }

    moveWorm(bot, dt, bot.targetAngle, Math.random() < 0.09);
  }
}

function consumeFood(worm) {
  for (let i = foods.length - 1; i >= 0; i -= 1) {
    const food = foods[i];
    const dx = food.x - worm.head.x;
    const dy = food.y - worm.head.y;
    if (dx * dx + dy * dy <= (food.radius + 10) ** 2) {
      foods.splice(i, 1);
      foods.push({
        x: rand(20, world.width - 20),
        y: rand(20, world.height - 20),
        radius: rand(3.8, 6.8),
        color: `hsl(${Math.floor(rand(0, 360))} 100% 62%)`,
      });
      worm.targetLength += 1;
      if (!worm.isBot) {
        worm.score += 10;
      }
    }
  }
}

function headHitsBody(head, worm, skip = 5) {
  for (let i = skip; i < worm.segments.length; i += 1) {
    const seg = worm.segments[i];
    if ((head.x - seg.x) ** 2 + (head.y - seg.y) ** 2 < (head.radius + seg.radius - 1) ** 2) {
      return true;
    }
  }
  return false;
}

function resolveWormVsWorm(a, b) {
  if (!a.alive || !b.alive) return;
  if (headHitsBody(a.head, b)) {
    a.alive = false;
    b.targetLength += Math.max(4, Math.floor(a.segments.length * 0.33));
    if (!b.isBot) b.score += 200;
  }
}

function update(dt) {
  const player = state.player;
  if (!player.alive || !running) return;

  const targetAngle = input.force > 0.01 ? input.angle : player.angle;
  moveWorm(player, dt, targetAngle, input.boost);

  updateBots(dt);

  consumeFood(player);
  bots.forEach(consumeFood);

  if (headHitsBody(player.head, player, 7)) {
    player.alive = false;
  }

  for (const bot of bots) {
    if (!bot.alive) continue;
    if (headHitsBody(bot.head, bot, 7)) bot.alive = false;
    resolveWormVsWorm(player, bot);
    resolveWormVsWorm(bot, player);

    for (const other of bots) {
      if (bot !== other) resolveWormVsWorm(bot, other);
    }
  }

  if (!player.alive) {
    running = false;
    finalScoreEl.textContent = String(player.score);
    gameOverEl.classList.remove("hidden");
  }

  camera.x += (player.head.x - camera.x) * 0.15;
  camera.y += (player.head.y - camera.y) * 0.15;

  updateHud();
}

function drawBackground() {
  const spacing = 70;
  const offsetX = -camera.x % spacing;
  const offsetY = -camera.y % spacing;

  ctx.fillStyle = "#080a1e";
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);

  ctx.strokeStyle = "rgba(255,255,255,0.04)";
  ctx.lineWidth = 1;
  for (let x = offsetX; x < window.innerWidth; x += spacing) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, window.innerHeight);
    ctx.stroke();
  }
  for (let y = offsetY; y < window.innerHeight; y += spacing) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(window.innerWidth, y);
    ctx.stroke();
  }
}

function worldToScreen(x, y) {
  return {
    x: x - camera.x + window.innerWidth / 2,
    y: y - camera.y + window.innerHeight / 2,
  };
}

function drawFoods() {
  for (const food of foods) {
    const p = worldToScreen(food.x, food.y);
    ctx.beginPath();
    ctx.fillStyle = food.color;
    ctx.shadowColor = food.color;
    ctx.shadowBlur = 10;
    ctx.arc(p.x, p.y, food.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
}

function drawWorm(worm) {
  if (!worm.alive) return;

  for (let i = worm.segments.length - 1; i >= 0; i -= 1) {
    const seg = worm.segments[i];
    const p = worldToScreen(seg.x, seg.y);
    const scale = 1 - i / (worm.segments.length * 1.5);
    ctx.beginPath();
    ctx.fillStyle = worm.color;
    ctx.shadowColor = worm.glow;
    ctx.shadowBlur = 16;
    ctx.arc(p.x, p.y, 8 + scale * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const head = worldToScreen(worm.head.x, worm.head.y);
  const eyeOffset = 4;
  ctx.shadowBlur = 0;

  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(head.x + eyeOffset, head.y - 3, 2.2, 0, Math.PI * 2);
  ctx.arc(head.x + eyeOffset, head.y + 3, 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#0c0d16";
  ctx.beginPath();
  ctx.arc(head.x + eyeOffset + 0.8, head.y - 3, 1.1, 0, Math.PI * 2);
  ctx.arc(head.x + eyeOffset + 0.8, head.y + 3, 1.1, 0, Math.PI * 2);
  ctx.fill();
}

function render() {
  drawBackground();
  drawFoods();
  bots.forEach(drawWorm);
  drawWorm(state.player);
}

function frame(timestamp) {
  const dt = clamp((timestamp - lastTime) / 1000, 0, 0.03);
  lastTime = timestamp;

  update(dt);
  render();

  requestAnimationFrame(frame);
}

function updateHud() {
  scoreEl.textContent = String(state.player.score);
  lengthEl.textContent = String(state.player.segments.length);
}

function bindJoystick() {
  const baseRect = () => joystickBase.getBoundingClientRect();

  function setKnobFromPoint(clientX, clientY) {
    const rect = baseRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const dx = clientX - centerX;
    const dy = clientY - centerY;
    const max = rect.width * 0.33;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, max);
    const angle = Math.atan2(dy, dx);

    const x = Math.cos(angle) * clampedDist;
    const y = Math.sin(angle) * clampedDist;

    joystickKnob.style.transform = `translate(${x}px, ${y}px)`;

    input.angle = angle;
    input.force = clampedDist / max;
  }

  function resetKnob() {
    joystickKnob.style.transform = "translate(0, 0)";
    input.force = 0;
  }

  let activePointer = null;

  joystickBase.addEventListener("pointerdown", (e) => {
    activePointer = e.pointerId;
    joystickBase.setPointerCapture(e.pointerId);
    setKnobFromPoint(e.clientX, e.clientY);
  });

  joystickBase.addEventListener("pointermove", (e) => {
    if (e.pointerId !== activePointer) return;
    setKnobFromPoint(e.clientX, e.clientY);
  });

  joystickBase.addEventListener("pointerup", (e) => {
    if (e.pointerId !== activePointer) return;
    activePointer = null;
    resetKnob();
  });

  joystickBase.addEventListener("pointercancel", resetKnob);
}

function bindBoost() {
  const setBoost = (value) => {
    input.boost = value;
    boostBtn.classList.toggle("active", value);
  };

  boostBtn.addEventListener("pointerdown", () => setBoost(true));
  boostBtn.addEventListener("pointerup", () => setBoost(false));
  boostBtn.addEventListener("pointerleave", () => setBoost(false));
  boostBtn.addEventListener("pointercancel", () => setBoost(false));
}

restartBtn.addEventListener("click", () => {
  init();
});

window.addEventListener("resize", resize);

bindJoystick();
bindBoost();
init();
requestAnimationFrame((t) => {
  lastTime = t;
  requestAnimationFrame(frame);
});
