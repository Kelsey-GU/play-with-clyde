/* ==========================================================================
   Play with Clyde - Unified Game Logic Controller
   ========================================================================== */

// --- 全局路由控制 ---
let activeScreen = 'menu';

function showScreen(screenId) {
    const prevScreen = activeScreen;

    // 离开上一关时进行生命周期清理
    if (prevScreen === 'catch') {
        CatchTreatGame.cleanup();
    } else if (prevScreen === 'puzzle') {
        PuzzleGame.cleanup();
    }

    activeScreen = screenId;

    // 清理所有的可视类，启动出场/进场动画
    document.querySelectorAll('.screen').forEach(el => {
        el.classList.remove('visible');
    });

    const targetEl = document.getElementById(`${screenId}-screen`) || document.getElementById(`${screenId}-game-screen`);
    if (targetEl) {
        targetEl.classList.add('visible');
    }

    // 进入新屏幕后的微调
    if (screenId === 'catch') {
        CatchTreatGame.init();
    } else if (screenId === 'puzzle') {
        PuzzleGame.init();
    }
}

// 绑定导航事件
document.addEventListener('DOMContentLoaded', () => {
    // 菜单卡片点击/按钮点击进入游戏
    document.querySelector('.play-catch-btn').addEventListener('click', () => showScreen('catch'));
    document.getElementById('card-catch').addEventListener('click', (e) => {
        if (!e.target.classList.contains('play-btn-grad')) {
            showScreen('catch');
        }
    });

    document.querySelector('.play-puzzle-btn').addEventListener('click', () => showScreen('puzzle'));
    document.getElementById('card-puzzle').addEventListener('click', (e) => {
        if (!e.target.classList.contains('play-btn-grad')) {
            showScreen('puzzle');
        }
    });

    // 返回菜单按钮绑定
    document.getElementById('catch-back-btn').addEventListener('click', () => showScreen('menu'));
    document.getElementById('puzzle-back-btn').addEventListener('click', () => showScreen('menu'));
});


/* ==========================================================================
   1. 接零食游戏模块 (CatchTreatGame Scope)
   ========================================================================== */
const CatchTreatGame = {
    canvas: null,
    ctx: null,
    scoreEl: null,
    livesEl: null,
    overlay: null,
    startBtn: null,
    gameTitle: null,
    gameDesc: null,

    score: 0,
    lives: 3,
    gameOver: true,
    items: [],
    particles: [],
    floatingTexts: [],
    spawnTimer: 0,
    spawnRate: 60,
    gameSpeed: 1.2,
    animationFrameId: null,

    // 图像资源
    dogImg: null,
    treatImg: null,
    poisonImg: null,
    processedDog: null,
    processedTreat: null,
    processedPoison: null,
    assetsLoaded: 0,
    usePlaceholders: true,

    // 玩家数据
    dog: {
        x: 150,
        y: 500,
        width: 130,
        height: 130,
        targetX: 150
    },

    // 状态初始化标志，防重复监听
    initialized: false,

    init() {
        this.canvas = document.getElementById('catch-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.scoreEl = document.getElementById('catch-score');
        this.livesEl = document.getElementById('catch-lives');
        this.overlay = document.getElementById('catch-overlay');
        this.startBtn = document.getElementById('catch-start-btn');
        this.gameTitle = document.getElementById('catch-game-title');
        this.gameDesc = document.getElementById('catch-game-desc');

        // 重新设置画布宽高
        this.resizeCanvas();

        // 预加载资产 (只加载一次)
        if (!this.dogImg) {
            this.preloadAssets();
        }

        // 绑定输入逻辑 (仅绑定一次)
        if (!this.initialized) {
            this.bindControls();
            this.initialized = true;
        }

        // 呈现初始 UI 状态
        this.gameOver = true;
        this.overlay.classList.add('visible');
        this.gameTitle.innerText = '接住牛排！';
        this.gameDesc.innerHTML = '左右移动狗狗，接住美味牛排，躲避危险的巧克力！';
        this.startBtn.innerText = '开始游戏';
    },

    preloadAssets() {
        this.dogImg = new Image();
        this.dogImg.src = 'clyde-catch-treat/assets/clyde.png';
        this.dogImg.onload = () => {
            this.processImage(this.dogImg, (result) => {
                this.processedDog = result;
                this.checkAssetsLoaded();
            });
        };

        this.treatImg = new Image();
        this.treatImg.src = 'clyde-catch-treat/assets/treat.png';
        this.treatImg.onload = () => {
            this.processImage(this.treatImg, (result) => {
                this.processedTreat = result;
                this.checkAssetsLoaded();
            });
        };

        this.poisonImg = new Image();
        this.poisonImg.src = 'clyde-catch-treat/assets/poison.png';
        this.poisonImg.onload = () => {
            this.processImage(this.poisonImg, (result) => {
                this.processedPoison = result;
                this.checkAssetsLoaded();
            });
        };

        this.dogImg.onerror = this.treatImg.onerror = this.poisonImg.onerror = () => {
            this.usePlaceholders = true;
        };
    },

    checkAssetsLoaded() {
        this.assetsLoaded++;
        if (this.assetsLoaded === 3) {
            this.usePlaceholders = false;
        }
    },

    // 图像去白底过滤逻辑
    processImage(img, callback) {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const tempCtx = c.getContext('2d');
        tempCtx.drawImage(img, 0, 0);

        try {
            const imgData = tempCtx.getImageData(0, 0, c.width, c.height);
            const data = imgData.data;
            for (let i = 0; i < data.length; i += 4) {
                const r = data[i];
                const g = data[i + 1];
                const b = data[i + 2];
                if (r > 240 && g > 240 && b > 240) {
                    data[i + 3] = 0; // 白底透明化
                }
            }
            tempCtx.putImageData(imgData, 0, 0);
            callback(c);
        } catch (e) {
            console.warn("去色透明处理受限，降级采用原图:", e);
            callback(img);
        }
    },

    resizeCanvas() {
        if (!this.canvas) return;
        this.canvas.width = this.canvas.parentElement.clientWidth;
        this.canvas.height = this.canvas.parentElement.clientHeight;

        // 校准角色尺寸及坐标
        this.dog.width = Math.min(140, this.canvas.width * 0.32);
        this.dog.height = this.dog.width;
        this.dog.x = this.canvas.width / 2 - this.dog.width / 2;
        this.dog.targetX = this.dog.x;
        this.dog.y = this.canvas.height - this.dog.height - 20;
    },

    bindControls() {
        const handleMove = (e) => {
            if (activeScreen !== 'catch' || this.gameOver) return;
            let clientX = e.touches ? e.touches[0].clientX : e.clientX;
            const rect = this.canvas.getBoundingClientRect();
            this.dog.targetX = (clientX - rect.left) - this.dog.width / 2;
        };

        window.addEventListener('mousemove', handleMove);
        window.addEventListener('touchmove', handleMove, { passive: true });

        window.addEventListener('keydown', (e) => {
            if (activeScreen !== 'catch' || this.gameOver) return;
            if (e.key === 'ArrowLeft') this.dog.targetX -= 45;
            if (e.key === 'ArrowRight') this.dog.targetX += 45;
        });

        window.addEventListener('resize', () => {
            if (activeScreen === 'catch') {
                this.resizeCanvas();
            }
        });

        this.startBtn.addEventListener('click', () => this.startGame());
    },

    startGame() {
        this.score = 0;
        this.lives = 3;
        this.items = [];
        this.particles = [];
        this.floatingTexts = [];
        this.spawnRate = 60;
        this.gameSpeed = 1.2;
        this.gameOver = false;

        this.scoreEl.innerText = this.score;
        this.updateLivesUI();
        this.overlay.classList.remove('visible');

        // 重定位狗狗
        this.resizeCanvas();

        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
        }
        this.gameLoop();
    },

    updateLivesUI() {
        this.livesEl.innerText = '❤️'.repeat(Math.max(0, this.lives));
    },

    gameLoop() {
        if (this.gameOver) return;

        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // 1. 平滑补间追踪
        this.dog.x += (this.dog.targetX - this.dog.x) * 0.22;
        if (this.dog.x < 0) this.dog.x = 0;
        if (this.dog.x > this.canvas.width - this.dog.width) {
            this.dog.x = this.canvas.width - this.dog.width;
        }

        // 2. 渲染主角狗狗
        if (!this.usePlaceholders && this.processedDog) {
            this.ctx.drawImage(this.processedDog, this.dog.x, this.dog.y, this.dog.width, this.dog.height);
        } else {
            // 圆润色彩块兜底
            this.ctx.fillStyle = '#ff9f43';
            this.ctx.fillRect(this.dog.x, this.dog.y + 30, this.dog.width, this.dog.height - 30);
            this.ctx.fillStyle = '#f39c12';
            this.ctx.beginPath();
            this.ctx.arc(this.dog.x + this.dog.width / 2, this.dog.y + 30, this.dog.width * 0.35, 0, Math.PI * 2);
            this.ctx.fill();
        }

        // 3. 产生物品
        this.spawnTimer++;
        if (this.spawnTimer >= this.spawnRate) {
            this.items.push(this.createFallingItem());
            this.spawnTimer = 0;

            // 渐变阶梯式递增难度
            if (this.score > 0 && this.score % 15 === 0 && this.spawnRate > 35) {
                this.spawnRate -= 1;
                this.gameSpeed += 0.05;
            }
        }

        // 4. 更新物体状态及物理碰撞
        for (let i = this.items.length - 1; i >= 0; i--) {
            let item = this.items[i];
            item.y += item.speed;

            // 绘制下落物品
            if (!this.usePlaceholders) {
                const img = item.type === 'treat' ? this.processedTreat : this.processedPoison;
                if (img) {
                    this.ctx.drawImage(img, item.x, item.y, item.width, item.height);
                }
            } else {
                this.ctx.fillStyle = item.type === 'treat' ? '#ffd32a' : '#ee5253';
                this.ctx.beginPath();
                this.ctx.arc(item.x + item.width / 2, item.y + item.height / 2, item.width / 2, 0, Math.PI * 2);
                this.ctx.fill();
            }

            // 碰撞检测 (AABB)
            if (this.checkCollision(this.dog, item)) {
                const centerX = item.x + item.width / 2;
                const centerY = item.y + item.height / 2;

                if (item.type === 'treat') {
                    this.score += 1;
                    this.scoreEl.innerText = this.score;
                    this.createExplosion(centerX, centerY, '#ffd32a');
                    this.createFloatingText(centerX, item.y - 10, '+1', '#ffd32a');
                } else {
                    this.lives -= 1;
                    this.updateLivesUI();
                    this.createExplosion(centerX, centerY, '#ee5253');
                    this.createFloatingText(centerX, item.y - 10, '-1 HP 😭', '#ee5253');
                }
                this.items.splice(i, 1);
                continue;
            }

            // 超出边界抛弃
            if (item.y > this.canvas.height) {
                this.items.splice(i, 1);
            }
        }

        // 5. 更新并绘制粒子烟花效果
        for (let i = this.particles.length - 1; i >= 0; i--) {
            let p = this.particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.1; // 假重力
            p.alpha -= p.decay;

            if (p.alpha <= 0) {
                this.particles.splice(i, 1);
                continue;
            }

            this.ctx.save();
            this.ctx.globalAlpha = p.alpha;
            this.ctx.fillStyle = p.color;
            this.ctx.beginPath();
            this.ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.restore();
        }

        // 6. 更新并绘制飘字特效
        for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
            let ft = this.floatingTexts[i];
            ft.y += ft.vy;
            ft.alpha -= 0.02;

            if (ft.alpha <= 0) {
                this.floatingTexts.splice(i, 1);
                continue;
            }

            this.ctx.save();
            this.ctx.globalAlpha = ft.alpha;
            this.ctx.font = 'bold 20px "Fredoka", sans-serif';
            this.ctx.fillStyle = ft.color;
            this.ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
            this.ctx.shadowBlur = 4;
            this.ctx.textAlign = 'center';
            this.ctx.fillText(ft.text, ft.x, ft.y);
            this.ctx.restore();
        }

        // 生命判断
        if (this.lives <= 0) {
            this.endGame();
            return;
        }

        this.animationFrameId = requestAnimationFrame(() => this.gameLoop());
    },

    createFallingItem() {
        const size = Math.min(45, this.canvas.width * 0.11);
        return {
            x: Math.random() * (this.canvas.width - size),
            y: -size,
            width: size,
            height: size,
            type: Math.random() > 0.22 ? 'treat' : 'poison', // 巧克力占22%，友好度提升
            speed: this.gameSpeed + Math.random() * 0.6
        };
    },

    checkCollision(dog, item) {
        // 狗狗的中心点
        const dogCenterX = dog.x + dog.width / 2;
        const dogCenterY = dog.y + dog.height / 2;

        // 食物中心点 (食物视为一个点)
        const foodX = item.x + item.width / 2;
        const foodY = item.y + item.height / 2;

        // 狗狗边界为圆形且面积占图片面积一半：pi * r^2 = 0.5 * (width * height)
        // 矩形为正方形时，r^2 = (width^2) / (2 * pi)
        const radiusSquared = (dog.width * dog.width) / (2 * Math.PI);

        // 计算食物点到狗狗中心的距离平方
        const dx = foodX - dogCenterX;
        const dy = foodY - dogCenterY;
        const distanceSquared = (dx * dx) + (dy * dy);

        // 如果距离平方小于半径平方，则发生碰撞
        return distanceSquared < radiusSquared;
    },



    createExplosion(x, y, color) {
        for (let i = 0; i < 10; i++) {
            this.particles.push({
                x, y,
                vx: (Math.random() - 0.5) * 5,
                vy: (Math.random() - 0.5) * 5 - 2,
                radius: Math.random() * 3.5 + 1.5,
                alpha: 1,
                decay: Math.random() * 0.03 + 0.02,
                color
            });
        }
    },

    createFloatingText(x, y, text, color) {
        this.floatingTexts.push({
            x, y, text, color,
            alpha: 1,
            vy: -1.2
        });
    },

    endGame() {
        this.gameOver = true;
        this.overlay.classList.add('visible');
        this.gameTitle.innerText = '游戏结束 😭';
        this.gameDesc.innerHTML = `你帮狗子接到了 <span style="color:#ffd32a;font-size:1.6rem;font-weight:700">${this.score}</span> 块美味牛排！<br>可惜误食了巧克力，快去洗胃催吐！`;
        this.startBtn.innerText = '再来一次';
    },

    // 释放资源、清理循环，彻底消除残留行为
    cleanup() {
        this.gameOver = true;
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }
        if (this.ctx && this.canvas) {
            this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        }
        this.items = [];
        this.particles = [];
        this.floatingTexts = [];
    }
};


/* ==========================================================================
   2. 拼图游戏模块 (PuzzleGame Scope)
   ========================================================================== */
const PuzzleGame = {
    board: null,
    levelIndicator: null,
    timerEl: null,
    overlay: null,
    startBtn: null,
    modalTitle: null,
    modalDesc: null,
    previewModal: null,
    hintBtn: null,
    restartBtn: null,

    levels: [
        { level: 1, grid: 3, label: "1 (简单 - 3x3)" },
        { level: 2, grid: 4, label: "2 (进阶 - 4x4)" },
        { level: 3, grid: 5, label: "3 (困难 - 5x5)" }
    ],

    currentLevelIndex: 0,
    gridSize: 3,
    pieces: [],
    correctOrder: [],
    timeElapsed: 0,
    timerInterval: null,
    selectedPosition: null,

    playableImages: [
        'clyde-puzzle/assets/images/clyde01.jpg',
        'clyde-puzzle/assets/images/clyde02.jpg',
        'clyde-puzzle/assets/images/clyde03.jpg',
        'clyde-puzzle/assets/images/clyde04.jpg',
        'clyde-puzzle/assets/images/clyde05.jpg',
        'clyde-puzzle/assets/images/clyde06.jpg',
        'clyde-puzzle/assets/images/clyde07.jpg'
    ],
    currentImage: '',
    usePlaceholder: false,
    initialized: false,

    // 拖拽缓冲数据
    draggedPosition: null,
    touchStartPiece: null,

    init() {
        this.board = document.getElementById('puzzle-board');
        this.levelIndicator = document.getElementById('puzzle-current-level');
        this.timerEl = document.getElementById('puzzle-timer');
        this.overlay = document.getElementById('puzzle-overlay');
        this.startBtn = document.getElementById('puzzle-start-btn');
        this.modalTitle = document.getElementById('puzzle-modal-title');
        this.modalDesc = document.getElementById('puzzle-modal-desc');
        this.previewModal = document.getElementById('puzzle-preview-modal');
        this.hintBtn = document.getElementById('puzzle-hint-btn');
        this.restartBtn = document.getElementById('puzzle-restart-btn');

        // 单次事件处理绑定
        if (!this.initialized) {
            this.bindEvents();
            this.initialized = true;
        }

        // 默认显示欢迎弹层
        this.overlay.classList.add('visible');
        document.getElementById('puzzle-instructions-card').style.display = 'block';
        this.modalTitle.innerText = "Clyde 拼图游戏";
        this.modalDesc.innerText = "将打乱的拼图碎片拖拽或点击交换，还原 Clyde 的可爱模样吧！";
        this.startBtn.innerText = "开始游戏";

        this.currentLevelIndex = 0;
        this.gridSize = this.levels[this.currentLevelIndex].grid;
        this.levelIndicator.innerText = this.levels[this.currentLevelIndex].label;

        // 加载默认拼图原图
        this.currentImage = this.playableImages[0];
        const previewImg = document.getElementById('puzzle-preview-img');
        if (previewImg) previewImg.src = this.currentImage;
    },

    bindEvents() {
        this.startBtn.addEventListener('click', () => {
            this.overlay.classList.remove('visible');
            document.getElementById('puzzle-instructions-card').style.display = 'block';
            this.initGameLevel();
            this.startTimer();
        });

        this.restartBtn.addEventListener('click', () => {
            this.initGameLevel();
            this.startTimer();
        });

        // 预览卡浮层
        this.hintBtn.addEventListener('click', () => this.previewModal.classList.add('visible'));
        this.previewModal.addEventListener('click', () => this.previewModal.classList.remove('visible'));

        window.addEventListener('resize', () => {
            if (activeScreen === 'puzzle' && this.pieces.length > 0) {
                this.renderBoard();
            }
        });
    },

    initGameLevel() {
        this.gridSize = this.levels[this.currentLevelIndex].grid;
        this.levelIndicator.innerText = this.levels[this.currentLevelIndex].label;

        // 随机挑选图片池中的可爱照片
        const randomIndex = Math.floor(Math.random() * this.playableImages.length);
        this.currentImage = this.playableImages[randomIndex];

        const previewImg = document.getElementById('puzzle-preview-img');
        if (previewImg) previewImg.src = this.currentImage;

        // 配置样式网格
        this.board.innerHTML = '';
        this.board.style.gridTemplateColumns = `repeat(${this.gridSize}, 1fr)`;
        this.board.style.gridTemplateRows = `repeat(${this.gridSize}, 1fr)`;

        this.pieces = [];
        this.correctOrder = [];

        // 生成图块序列
        const totalPieces = this.gridSize * this.gridSize;
        for (let i = 0; i < totalPieces; i++) {
            this.correctOrder.push(i);
            this.pieces.push(i);
        }

        // 洗牌算法，洗至与原图不匹配为止
        do {
            this.pieces.sort(() => Math.random() - 0.5);
        } while (this.isSolved());

        // 检验图片源连接状态
        this.usePlaceholder = false;
        const testImg = new Image();
        testImg.src = this.currentImage;
        testImg.onload = () => {
            this.usePlaceholder = false;
            this.renderBoard();
        };
        testImg.onerror = () => {
            this.usePlaceholder = true;
            this.renderBoard();
        };

        this.renderBoard();
    },

    renderBoard() {
        if (!this.board) return;
        this.board.innerHTML = '';

        this.pieces.forEach((pieceIndex, currentPosition) => {
            const piece = document.createElement('div');
            piece.classList.add('puzzle-piece');
            piece.dataset.index = pieceIndex;
            piece.dataset.position = currentPosition;

            // 切图位置偏移百分比换算
            const origRow = Math.floor(pieceIndex / this.gridSize);
            const origCol = pieceIndex % this.gridSize;

            const percentX = (origCol / (this.gridSize - 1)) * 100;
            const percentY = (origRow / (this.gridSize - 1)) * 100;

            if (!this.usePlaceholder) {
                piece.style.backgroundImage = `url('${this.currentImage}')`;
                piece.style.backgroundPosition = `${percentX}% ${percentY}%`;
                piece.style.backgroundSize = `${this.gridSize * 100}% ${this.gridSize * 100}%`;
            } else {
                piece.style.backgroundImage = 'none';
                piece.style.backgroundColor = `hsl(${(pieceIndex * 360) / (this.gridSize * this.gridSize)}, 70%, 55%)`;
                piece.innerHTML = `<span style="color:white; font-size:1.4rem; font-weight:bold; display:flex; justify-content:center; align-items:center; height:100%;">${pieceIndex + 1}</span>`;
            }

            // PC 拖放接口挂载
            piece.draggable = true;
            piece.addEventListener('dragstart', (e) => this.handleDragStart(e, piece));
            piece.addEventListener('dragover', (e) => e.preventDefault());
            piece.addEventListener('drop', (e) => this.handleDrop(e, piece));
            piece.addEventListener('click', () => this.handlePieceClick(piece));

            // Mobile 触摸感知接口挂载
            piece.addEventListener('touchstart', (e) => this.handleTouchStart(e, piece), { passive: false });
            piece.addEventListener('touchend', (e) => this.handleTouchEnd(e));

            this.board.appendChild(piece);
        });
    },

    handleDragStart(e, pieceEl) {
        this.draggedPosition = pieceEl.dataset.position;
        e.dataTransfer.setData('text/plain', this.draggedPosition);
        this.clearSelection(); // 消除之前点击的状态标记
    },

    handleDrop(e, pieceEl) {
        e.preventDefault();
        const targetPosition = pieceEl.dataset.position;
        const sourcePosition = e.dataTransfer.getData('text/plain') || this.draggedPosition;
        this.swapPieces(sourcePosition, targetPosition);
    },

    handlePieceClick(pieceEl) {
        const currentPosition = pieceEl.dataset.position;

        if (this.selectedPosition === null) {
            // 首次按下，高亮标志选中
            this.selectedPosition = currentPosition;
            pieceEl.classList.add('selected');
        } else {
            // 反选撤销
            if (this.selectedPosition === currentPosition) {
                pieceEl.classList.remove('selected');
                this.selectedPosition = null;
            } else {
                // 执行第二次匹配，交换两者
                const prevEl = this.board.querySelector(`.puzzle-piece[data-position="${this.selectedPosition}"]`);
                if (prevEl) prevEl.classList.remove('selected');

                this.swapPieces(this.selectedPosition, currentPosition);
                this.selectedPosition = null;
            }
        }
    },

    clearSelection() {
        if (this.selectedPosition !== null) {
            const prevEl = this.board.querySelector(`.puzzle-piece[data-position="${this.selectedPosition}"]`);
            if (prevEl) prevEl.classList.remove('selected');
            this.selectedPosition = null;
        }
    },

    handleTouchStart(e, pieceEl) {
        e.preventDefault();
        this.touchStartPiece = pieceEl;
        this.draggedPosition = pieceEl.dataset.position;
    },

    handleTouchEnd(e) {
        if (!this.draggedPosition) return;
        const touch = e.changedTouches[0];
        // 检测释放触点处坐标对应的 DOM
        const targetEl = document.elementFromPoint(touch.clientX, touch.clientY);

        if (targetEl && targetEl.classList.contains('puzzle-piece')) {
            const targetPosition = targetEl.dataset.position;
            if (this.draggedPosition === targetPosition) {
                // 短轻触转化为点击事件
                this.handlePieceClick(targetEl);
            } else {
                // 拖移性划过，激活拼块位置交互
                this.swapPieces(this.draggedPosition, targetPosition);
                this.clearSelection();
            }
        }
        this.draggedPosition = null;
    },

    swapPieces(pos1, pos2) {
        if (pos1 === pos2 || pos1 === null || pos2 === null) return;

        // 索引互换
        const temp = this.pieces[pos1];
        this.pieces[pos1] = this.pieces[pos2];
        this.pieces[pos2] = temp;

        this.renderBoard();

        // 胜出状态检测
        if (this.isSolved()) {
            setTimeout(() => this.handleWin(), 320);
        }
    },

    isSolved() {
        return this.pieces.every((val, index) => val === this.correctOrder[index]);
    },

    startTimer() {
        clearInterval(this.timerInterval);
        this.timeElapsed = 0;
        this.timerEl.innerText = "00:00";
        this.timerInterval = setInterval(() => {
            this.timeElapsed++;
            const mins = String(Math.floor(this.timeElapsed / 60)).padStart(2, '0');
            const secs = String(this.timeElapsed % 60).padStart(2, '0');
            this.timerEl.innerText = `${mins}:${secs}`;
        }, 1000);
    },

    handleWin() {
        clearInterval(this.timerInterval);
        document.getElementById('puzzle-instructions-card').style.display = 'none';

        if (this.currentLevelIndex < this.levels.length - 1) {
            // 通关晋级
            this.currentLevelIndex++;
            this.modalTitle.innerText = "太棒了！🎉";
            this.modalDesc.innerText = `你已成功还原了本关的 Clyde！\n用时：${this.timerEl.innerText}\n\n准备好迎接下一关更难的挑战了吗？`;
            this.startBtn.innerText = "进入下一关";
            this.overlay.classList.add('visible');
        } else {
            // 终极完美大通关
            this.modalTitle.innerText = "通关大满贯！🏆";
            this.modalDesc.innerText = `天呐！你完成了所有强度的拼图挑战！\n你一定超级了解和宠爱 Clyde 吧！🐾`;
            this.startBtn.innerText = "再玩一次";
            this.currentLevelIndex = 0;
            this.overlay.classList.add('visible');
        }
    },

    // 生命周期垃圾清理
    cleanup() {
        clearInterval(this.timerInterval);
        this.timerInterval = null;
        this.clearSelection();
        this.pieces = [];
        if (this.board) {
            this.board.innerHTML = '';
        }
    }
};
