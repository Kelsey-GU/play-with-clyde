const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// UI 元素
const scoreEl = document.getElementById('score');
const livesEl = document.getElementById('lives');
const overlay = document.getElementById('overlay');
const startBtn = document.getElementById('start-btn');
const gameTitle = document.getElementById('game-title');
const gameDesc = document.getElementById('game-desc');

// 游戏状态
let score = 0;
let lives = 3;
let gameOver = true;
let items = [];
let particles = [];
let floatingTexts = [];
let spawnTimer = 0;
let spawnRate = 60; // 每隔多少帧生成一个物品
let gameSpeed = 1.2; // 初始下落速度 (由1.8进一步减慢至1.2，体验更温和)

// 适配画布分辨率
function resizeCanvas() {
    canvas.width = canvas.parentElement.clientWidth;
    canvas.height = canvas.parentElement.clientHeight;
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

// --- 资源加载与动态抠图处理 ---
let processedDog = null;
let processedTreat = null;
let processedPoison = null;

let assetsLoaded = 0;
let usePlaceholders = true;

// 像素级自动去白底背景抠图处理函数
function processImage(img, callback) {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const tempCtx = canvas.getContext('2d');
    tempCtx.drawImage(img, 0, 0);

    try {
        const imgData = tempCtx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imgData.data;

        // 对接近白色的像素进行透明处理 (r,g,b > 240)
        for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            if (r > 240 && g > 240 && b > 240) {
                data[i + 3] = 0; // alpha 透明度设为 0
            }
        }
        tempCtx.putImageData(imgData, 0, 0);
        callback(canvas);
    } catch (e) {
        // 本地 file:// 双击打开可能会触发 CORS 限制，此时优雅降级直接使用原图，保证绝对可用
        console.warn("自动像素抠图受限，已降级使用原图渲染: ", e);
        callback(img);
    }
}

function checkAssetsLoaded() {
    assetsLoaded++;
    if (assetsLoaded === 3) {
        usePlaceholders = false;
    }
}

const dogImg = new Image();
dogImg.src = 'assets/clyde.png';
dogImg.onload = () => {
    processImage(dogImg, (result) => {
        processedDog = result;
        checkAssetsLoaded();
    });
};

const treatImg = new Image();
treatImg.src = 'assets/treat.png';
treatImg.onload = () => {
    processImage(treatImg, (result) => {
        processedTreat = result;
        checkAssetsLoaded();
    });
};

const poisonImg = new Image();
poisonImg.src = 'assets/poison.png';
poisonImg.onload = () => {
    processImage(poisonImg, (result) => {
        processedPoison = result;
        checkAssetsLoaded();
    });
};

// 如果加载失败，启用兜底方块
dogImg.onerror = treatImg.onerror = poisonImg.onerror = () => {
    usePlaceholders = true;
};

// 狗狗（玩家）属性
const dog = {
    x: canvas.width / 2 - 75,
    y: canvas.height - 170, // 稍微上移以配合进一步变大的可爱狗狗，避免被边缘遮挡
    width: 150,             // 狗狗尺寸从120放大到150，超级可爱大胖狗
    height: 150,            // 狗狗尺寸从120放大到150
    targetX: canvas.width / 2 - 75
};

// --- 输入控制 (支持电脑键盘和手机触屏) ---
function handleMove(e) {
    if (gameOver) return;
    let clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const rect = canvas.getBoundingClientRect();
    dog.targetX = (clientX - rect.left) - dog.width / 2;
}
window.addEventListener('mousemove', handleMove);
window.addEventListener('touchmove', handleMove, { passive: true });

window.addEventListener('keydown', (e) => {
    if (gameOver) return;
    if (e.key === 'ArrowLeft') dog.targetX -= 40;
    if (e.key === 'ArrowRight') dog.targetX += 40;
});

// --- 视觉反馈粒子特效类 ---
class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 6;
        this.vy = (Math.random() - 0.5) * 6 - 3;
        this.radius = Math.random() * 4 + 2;
        this.alpha = 1;
        this.decay = Math.random() * 0.03 + 0.02;
        this.color = color;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vy += 0.1; // 重力效果
        this.alpha -= this.decay;
    }

    draw() {
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

// --- 飘字特效类 ---
class FloatingText {
    constructor(x, y, text, color) {
        this.x = x;
        this.y = y;
        this.text = text;
        this.color = color;
        this.alpha = 1;
        this.vy = -1.5;
    }

    update() {
        this.y += this.vy;
        this.alpha -= 0.02;
    }

    draw() {
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.font = 'bold 22px "Fredoka", sans-serif';
        ctx.fillStyle = this.color;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
        ctx.shadowBlur = 4;
        ctx.textAlign = 'center';
        ctx.fillText(this.text, this.x, this.y);
        ctx.restore();
    }
}

// Spawns visual feedback particles
function createExplosion(x, y, color) {
    for (let i = 0; i < 12; i++) {
        particles.push(new Particle(x, y, color));
    }
}

// --- 游戏下落物体类 ---
class FallingItem {
    constructor() {
        this.width = 45; // 稍微变大，更清晰可爱
        this.height = 45;
        this.x = Math.random() * (canvas.width - this.width);
        this.y = -this.height;
        this.type = Math.random() > 0.2 ? 'treat' : 'poison'; // 80% 几率是牛排，难度降低，巧克力只占20%
        // 略微调小速度随机扰动范围，让牛排下落轨迹更容易预判
        this.speed = gameSpeed + Math.random() * 0.5;
    }

    update() {
        this.y += this.speed;
    }

    draw() {
        if (!usePlaceholders) {
            const img = this.type === 'treat' ? processedTreat : processedPoison;
            if (img) {
                ctx.drawImage(img, this.x, this.y, this.width, this.height);
            }
        } else {
            // 兜底彩色圆球
            ctx.fillStyle = this.type === 'treat' ? '#ffd32a' : '#ee5253';
            ctx.beginPath();
            ctx.arc(this.x + this.width / 2, this.y + this.height / 2, this.width / 2, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

// 碰撞检测 (狗狗边界为圆形且面积占图片一半，食物只作为一个中心点)
function checkCollision(dog, item) {
    // 狗狗的中心点
    const dogCenterX = dog.x + dog.width / 2;
    const dogCenterY = dog.y + dog.height / 2;

    // 食物中心点 (食物视为一个点)
    const foodX = item.x + item.width / 2;
    const foodY = item.y + item.height / 2;

    // 狗狗边界为圆形且面积占图片面积一半：pi * r^2 = 0.5 * (width * height)
    // 因为狗狗是正方形，r^2 = (width^2) / (2 * pi)
    const radiusSquared = (dog.width * dog.width) / (2 * Math.PI);

    // 计算食物点到狗狗圆心的距离平方
    const dx = foodX - dogCenterX;
    const dy = foodY - dogCenterY;
    const distanceSquared = (dx * dx) + (dy * dy);

    // 如果距离平方小于半径平方，则发生碰撞
    return distanceSquared < radiusSquared;
}



// --- 核心游戏循环 ---
function gameLoop() {
    if (gameOver) return;

    // 清空画布并保持透明底色，以便透出底部的可爱网页背景图
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 1. 平滑移动狗狗
    dog.x += (dog.targetX - dog.x) * 0.22;
    if (dog.x < 0) dog.x = 0;
    if (dog.x > canvas.width - dog.width) dog.x = canvas.width - dog.width;

    // 绘制角色狗狗
    if (!usePlaceholders && processedDog) {
        ctx.drawImage(processedDog, dog.x, dog.y, dog.width, dog.height);
    } else {
        // 兜底画一个圆润的彩色狗头
        ctx.fillStyle = '#ff9f43';
        ctx.fillRect(dog.x, dog.y + 40, dog.width, dog.height - 40);
        ctx.fillStyle = '#f39c12';
        ctx.beginPath();
        ctx.arc(dog.x + dog.width / 2, dog.y + 40, 40, 0, Math.PI * 2);
        ctx.fill();
    }

    // 2. 生成物体
    spawnTimer++;
    if (spawnTimer >= spawnRate) {
        items.push(new FallingItem());
        spawnTimer = 0;

        // 难度递增放缓：每 15 个牛排才提升一次难度，速度增幅减至 0.05，最低生成间隔锁定在 35 帧，对新手极其友好
        if (score > 0 && score % 15 === 0 && spawnRate > 35) {
            spawnRate -= 1;
            gameSpeed += 0.05;
        }
    }

    // 3. 更新并绘制下落物体
    for (let i = items.length - 1; i >= 0; i--) {
        let item = items[i];
        item.update();
        item.draw();

        // 碰撞（接住）检测
        if (checkCollision(dog, item)) {
            const centerX = item.x + item.width / 2;
            const centerY = item.y + item.height / 2;

            if (item.type === 'treat') {
                score += 1;
                scoreEl.innerText = score;
                // 金色小星星粒子效果
                createExplosion(centerX, centerY, '#ffd32a');
                // "+1" 飘字特效
                floatingTexts.push(new FloatingText(centerX, item.y - 10, '+1', '#ffd32a'));
            } else {
                lives -= 1;
                updateLivesUI();
                // 红色警示粒子效果
                createExplosion(centerX, centerY, '#ee5253');
                // "-1 HP 😭" 飘字特效
                floatingTexts.push(new FloatingText(centerX, item.y - 10, '-1 HP 😭', '#ee5253'));
            }
            items.splice(i, 1);
            continue;
        }

        // 越界删除
        if (item.y > canvas.height) {
            items.splice(i, 1);
        }
    }

    // 4. 更新并绘制粒子系统
    for (let i = particles.length - 1; i >= 0; i--) {
        particles[i].update();
        particles[i].draw();
        if (particles[i].alpha <= 0) {
            particles.splice(i, 1);
        }
    }

    // 5. 更新并绘制飘字特效
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
        floatingTexts[i].update();
        floatingTexts[i].draw();
        if (floatingTexts[i].alpha <= 0) {
            floatingTexts.splice(i, 1);
        }
    }

    // 6. 检查生命值
    if (lives <= 0) {
        endGame();
        return;
    }

    requestAnimationFrame(gameLoop);
}

function updateLivesUI() {
    livesEl.innerText = '❤️'.repeat(Math.max(0, lives));
}

function startGame() {
    score = 0;
    lives = 3;
    items = [];
    particles = [];
    floatingTexts = [];
    spawnRate = 60;
    gameSpeed = 1.2; // 重置初始速度
    gameOver = false;
    scoreEl.innerText = score;
    updateLivesUI();
    overlay.classList.remove('visible');
    dog.x = canvas.width / 2 - dog.width / 2;
    dog.targetX = dog.x;
    gameLoop();
}

function endGame() {
    gameOver = true;
    overlay.classList.add('visible');
    gameTitle.innerText = '游戏结束 😭';
    gameDesc.innerHTML = `你帮狗子接到了 <span style="color:#ffd32a;font-size:1.6rem;font-weight:700">${score}</span> 块美味牛排！<br>可惜误食了巧克力，快去催吐洗胃！`;
    startBtn.innerText = '再来一次';
}

startBtn.addEventListener('click', startGame);