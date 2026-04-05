const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreElement = document.getElementById('scoreValue');
const messageElement = document.getElementById('message');

// Audio
const levelUpSound = new Audio('Level up.mp3');
const gameOverSound = new Audio('Game_Over_Snake.mp3');
const bgMusic = new Audio('Bg_Snake.mp3');
bgMusic.loop = true;
bgMusic.volume = 0.5;

// Configuration
const THICKNESS = 2;
const APPLE_RADIUS = 3;
const SEGMENT_GAP = 5;
const BASE_SPEED = 3.5;
const WORLD_SIZE = 6000;
const INITIAL_SEGMENTS = 30;
const APPLE_COUNT = 10;

class Snake {
    constructor(x, y, length, speed, color, isPlayer = false) {
        this.segments = [];
        for (let i = 0; i < length; i++) {
            this.segments.push({ x: x - i * SEGMENT_GAP, y: y });
        }
        this.speed = speed;
        this.color = color;
        this.isPlayer = isPlayer;
        this.direction = { x: speed, y: 0 };
        this.nextDirection = { x: speed, y: 0 };
        this.thickness = isPlayer ? THICKNESS : THICKNESS;
        this.alive = true;
        this.growRemaining = 0;
        this.turnTimer = 0;
        this.type = 'normal'; // 'yellow', 'orange', 'pink'
    }

    update() {
        if (!this.alive) return;

        // AI for non-player snakes
        if (!this.isPlayer) {
            if (this.type === 'pink') {
                this.turnTimer--;
                if (this.turnTimer <= 0) {
                    const dirs = [{ x: this.speed, y: 0 }, { x: -this.speed, y: 0 }, { x: 0, y: this.speed }, { x: 0, y: -this.speed }];
                    const newDir = dirs[Math.floor(Math.random() * dirs.length)];
                    if (newDir.x !== -this.direction.x && newDir.y !== -this.direction.y) {
                        this.direction = newDir;
                        this.turnTimer = 20 + Math.random() * 40;
                    }
                }
            }
            // Yellow and Orange just go straight
        } else {
            this.direction = { ...this.nextDirection };
        }

        const head = this.segments[0];
        const newHead = { x: head.x + this.direction.x, y: head.y + this.direction.y };

        this.segments.unshift(newHead);
        if (this.growRemaining > 0) {
            this.growRemaining--;
        } else {
            this.segments.pop();
        }

        // Out of world bounds
        if (newHead.x < 0 || newHead.x > WORLD_SIZE || newHead.y < 0 || newHead.y > WORLD_SIZE) {
            this.alive = false;
        }
    }

    draw(ctx, camera) {
        if (this.segments.length < 2) return;

        ctx.shadowBlur = this.isPlayer ? 10 : 15;
        ctx.shadowColor = this.color;
        ctx.strokeStyle = this.color;
        ctx.lineWidth = this.thickness;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        ctx.beginPath();
        ctx.moveTo(this.segments[0].x, this.segments[0].y);
        for (let i = 1; i < this.segments.length; i++) {
            ctx.lineTo(this.segments[i].x, this.segments[i].y);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
    }
}

// State
let player;
let enemies = [];
let apples = [];
let level = 1;
let score = 0;
let isStarted = false;
let gameOver = false;
let time = 0;

let nearestApple = null;
let camera = { x: 0, y: 0, zoom: 1, targetZoom: 1 };

function resize() {
    canvas.width = window.innerWidth * window.devicePixelRatio;
    canvas.height = window.innerHeight * window.devicePixelRatio;
}
window.addEventListener('resize', resize);
resize();

function init() {
    level = 1;
    score = 0;
    scoreElement.textContent = level;

    player = new Snake(WORLD_SIZE / 2, WORLD_SIZE / 2, INITIAL_SEGMENTS, BASE_SPEED, '#00f3ff', true);
    enemies = [];
    spawnApples();

    gameOver = false;
    isStarted = false;
    messageElement.classList.remove('hidden');
    messageElement.innerHTML = "PRESS SPACE TO START";

    camera.x = WORLD_SIZE / 2;
    camera.y = WORLD_SIZE / 2;
    camera.zoom = 1;
}

function spawnApples() {
    apples = [];
    // Just 5 apples scattered at large distances
    for (let i = 0; i < APPLE_COUNT; i++) {
        spawnSingleApple();
    }
}

function spawnSingleApple() {
    // Ensure large distance: pick random and check? Or just random in a big world is already "large distance"
    const padding = 500;
    apples.push({
        x: padding + Math.random() * (WORLD_SIZE - padding * 2),
        y: padding + Math.random() * (WORLD_SIZE - padding * 2)
    });
}

function spawnEnemy(type) {
    let x, y, dir;
    const side = Math.floor(Math.random() * 4);
    const offset = Math.random() * 2000 - 1000;

    // Position enemies near player's screen but outside
    const viewWidth = (canvas.width / window.devicePixelRatio) / camera.zoom;
    const viewHeight = (canvas.height / window.devicePixelRatio) / camera.zoom;

    switch (side) {
        case 0: // Top
            x = camera.x + offset; y = camera.y - viewHeight / 2 - 200; dir = { x: 0, y: 1 }; break;
        case 1: // Bottom
            x = camera.x + offset; y = camera.y + viewHeight / 2 + 200; dir = { x: 0, y: -1 }; break;
        case 2: // Left
            x = camera.x - viewWidth / 2 - 200; y = camera.y + offset; dir = { x: 1, y: 0 }; break;
        case 3: // Right
            x = camera.x + viewWidth / 2 + 200; y = camera.y + offset; dir = { x: -1, y: 0 }; break;
    }

    const speedScale = 1 + (level * 0.05);

    let enemy;
    if (type === 'yellow') {
        enemy = new Snake(x, y, 100, player.speed * 0.9 * speedScale, '#ffff00');
        enemy.type = 'yellow';
    } else if (type === 'orange') {
        enemy = new Snake(x, y, player.segments.length * 6, (player.speed / 3) * speedScale, '#ff9900');
        enemy.thickness = THICKNESS * 4;
        enemy.type = 'orange';
    } else if (type === 'pink') {
        enemy = new Snake(x, y, player.segments.length, player.speed * speedScale, '#ff00ff');
        enemy.type = 'pink';
        enemy.turnTimer = 30;
    } else if (type === 'blue') {
        enemy = new Snake(x, y, player.segments.length / 2, player.speed * 1.2 * speedScale, '#0033cc');
        enemy.type = 'blue';
    } else if (type === 'green') {
        enemy = new Snake(x, y, player.segments.length, player.speed * speedScale, '#00ff00');
        enemy.type = 'green';
        // Pick a truly diagonal direction
        const dx = Math.random() < 0.5 ? 1 : -1;
        const dy = Math.random() < 0.5 ? 1 : -1;
        const diagSpeed = enemy.speed / Math.sqrt(2);
        dir = { x: dx, y: dy };
        enemy.direction = { x: dx * diagSpeed, y: dy * diagSpeed };
    }

    if (type !== 'green') {
        enemy.direction = { x: dir.x * enemy.speed, y: dir.y * enemy.speed };
    }
    enemies.push(enemy);
}

window.addEventListener('keydown', (e) => {
    if (!isStarted && e.code === 'Space') {
        isStarted = true;
        messageElement.classList.add('hidden');
        bgMusic.play().catch(() => { });
        return;
    }
    if (gameOver && e.code === 'Space') { init(); return; }

    const s = player.speed;
    switch (e.key.toLowerCase()) {
        case 'arrowup': case 'w': if (player.direction.y === 0) player.nextDirection = { x: 0, y: -s }; break;
        case 'arrowdown': case 's': if (player.direction.y === 0) player.nextDirection = { x: 0, y: s }; break;
        case 'arrowleft': case 'a': if (player.direction.x === 0) player.nextDirection = { x: -s, y: 0 }; break;
        case 'arrowright': case 'd': if (player.direction.x === 0) player.nextDirection = { x: s, y: 0 }; break;
    }
});

function update() {
    if (!isStarted || gameOver) return;

    time += 0.016;

    // Progression
    player.speed = BASE_SPEED + level * 0.2;
    player.update();

    const head = player.segments[0];

    // Self Collision removed by user request


    // World Bounds
    if (head.x < 0 || head.x > WORLD_SIZE || head.y < 0 || head.y > WORLD_SIZE) {
        endGame();
    }

    // Apple Collision
    let nearestDist = Infinity;
    nearestApple = null;
    for (let i = apples.length - 1; i >= 0; i--) {
        const dist = Math.hypot(head.x - apples[i].x, head.y - apples[i].y);
        if (dist < nearestDist) {
            nearestDist = dist;
            nearestApple = apples[i];
        }
        if (dist < APPLE_RADIUS + THICKNESS + 15) {
            level++;
            scoreElement.textContent = level;
            apples.splice(i, 1);
            spawnSingleApple();
            player.growRemaining += Math.max(2, 12 - Math.floor(level / 2));

            levelUpSound.currentTime = 0;
            levelUpSound.play();

            // Check for enemy spawns on level up
            if (level === 3) spawnEnemy('yellow');
            if (level === 7) spawnEnemy('orange');
            if (level === 10) {
                for (let k = 0; k < 10; k++) spawnEnemy('pink');
            }
        }
    }

    // Enemy handling
    for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        e.update();

        // Player vs Enemy body collision
        for (let seg of e.segments) {
            if (Math.hypot(head.x - seg.x, head.y - seg.y) < (THICKNESS + (e.thickness || 0))) {
                // If head vs head, player eats enemy head?
                if (seg === e.segments[0]) {
                    if (e.type === 'yellow') level += 10;
                    else if (e.type === 'orange') level += 5;
                    else level += 2;
                    scoreElement.textContent = level;
                    e.alive = false;
                } else {
                    endGame();
                }
            }
        }

        // Despawn logic (completely out of view)
        const viewWidth = (canvas.width / window.devicePixelRatio) / camera.zoom;
        const viewHeight = (canvas.height / window.devicePixelRatio) / camera.zoom;
        const outOfView = e.segments.every(seg =>
            Math.abs(seg.x - camera.x) > viewWidth / 2 + 1000 ||
            Math.abs(seg.y - camera.y) > viewHeight / 2 + 1000
        );

        if (!e.alive || outOfView) {
            enemies.splice(i, 1);
        }
    }

    // Spawn more enemies if level is high
    const spawnChance = 0.005 + (level * 0.002);
    if (level >= 3 && Math.random() < spawnChance) {
        if (level >= 18 && Math.random() < 0.3) spawnEnemy('green');
        else if (level >= 15 && Math.random() < 0.6) spawnEnemy('blue');
        else if (level >= 10 && enemies.length < 5) spawnEnemy('pink');
        else if (level >= 7 && enemies.length < 5) spawnEnemy('orange');
        else if (enemies.length < 15) spawnEnemy('yellow');
    }

    // Camera follow
    camera.x += (head.x - camera.x) * 0.1;
    camera.y += (head.y - camera.y) * 0.1;

    const zoomFactor = Math.max(0, 1 - (nearestDist / 1000));
    camera.targetZoom = 1.0 + 3.0 * (zoomFactor * zoomFactor);
    camera.zoom += (camera.targetZoom - camera.zoom) * 0.05;
}

function endGame() {
    bgMusic.pause();
    bgMusic.currentTime = 0;
    gameOverSound.currentTime = 0;
    gameOverSound.play();
    gameOver = true;
    messageElement.classList.remove('hidden');
    messageElement.innerHTML = `LEVEL ${level}<br><span style="font-size: 0.6em; opacity: 0.6">SPACE TO RESTART</span>`;
}

function draw() {
    canvas.width = window.innerWidth * window.devicePixelRatio;
    canvas.height = window.innerHeight * window.devicePixelRatio;
    const viewWidth = canvas.width / window.devicePixelRatio;
    const viewHeight = canvas.height / window.devicePixelRatio;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    ctx.translate(viewWidth / 2, viewHeight / 2);

    // Harmonic Rotation
    ctx.rotate(Math.sin(time * 1.5) * 0.03);

    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);

    drawGrid();

    // Draw Apples
    ctx.shadowBlur = 15;
    ctx.shadowColor = '#ff3366';
    ctx.fillStyle = '#ff3366';
    apples.forEach(a => {
        ctx.beginPath();
        ctx.arc(a.x, a.y, APPLE_RADIUS, 0, Math.PI * 2);
        ctx.fill();
    });
    ctx.shadowBlur = 0;

    // Draw Enemies
    enemies.forEach(e => e.draw(ctx, camera));

    // Draw Player
    if (player) {
        player.draw(ctx, camera);

        // Draw Indicator Arrow towards nearest apple
        if (nearestApple && !gameOver) {
            const head = player.segments[0];
            const angle = Math.atan2(nearestApple.y - head.y, nearestApple.x - head.x);
            const uiDist = 50 / camera.zoom; // Keep it at a consistent distance relative to screen

            ctx.save();
            ctx.translate(head.x, head.y);
            ctx.rotate(angle);

            ctx.beginPath();
            ctx.moveTo(uiDist, 0);
            ctx.lineTo(uiDist - 10, -5);
            ctx.lineTo(uiDist - 10, 5);
            ctx.closePath();

            ctx.fillStyle = 'rgba(255, 51, 102, 0.6)';
            ctx.shadowBlur = 10;
            ctx.shadowColor = '#ff3366';
            ctx.fill();
            ctx.restore();
        }
    }
}

function drawGrid() {
    const gridSize = 400;
    ctx.strokeStyle = `rgba(255, 255, 255, 0.03)`;
    ctx.lineWidth = 0.5;
    const startX = Math.floor((camera.x - (canvas.width / 2) / camera.zoom) / gridSize) * gridSize;
    const endX = Math.ceil((camera.x + (canvas.width / 2) / camera.zoom) / gridSize) * gridSize;
    const startY = Math.floor((camera.y - (canvas.height / 2) / camera.zoom) / gridSize) * gridSize;
    const endY = Math.ceil((camera.y + (canvas.height / 2) / camera.zoom) / gridSize) * gridSize;

    ctx.beginPath();
    for (let x = Math.max(0, startX); x <= Math.min(WORLD_SIZE, endX); x += gridSize) {
        ctx.moveTo(x, Math.max(0, startY)); ctx.lineTo(x, Math.min(WORLD_SIZE, endY));
    }
    for (let y = Math.max(0, startY); y <= Math.min(WORLD_SIZE, endY); y += gridSize) {
        ctx.moveTo(Math.max(0, startX), y); ctx.lineTo(Math.min(WORLD_SIZE, endX), y);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0, 0, WORLD_SIZE, WORLD_SIZE);
}

function gameLoop() {
    update();
    draw();
    requestAnimationFrame(gameLoop);
}

init();
gameLoop();
