const board = document.getElementById('puzzle-board');
const levelIndicator = document.getElementById('current-level');
const timerEl = document.getElementById('timer');
const overlay = document.getElementById('overlay');
const startBtn = document.getElementById('start-btn');
const modalTitle = document.getElementById('modal-title');
const modalDesc = document.getElementById('modal-desc');
const previewModal = document.getElementById('preview-modal');
const hintBtn = document.getElementById('hint-btn');
const restartBtn = document.getElementById('restart-btn');

// 关卡配置：定义每一关的网格大小 (3x3, 4x4, 5x5)
const levels = [
    { level: 1, grid: 3, label: "1 (简单 - 3x3)" },
    { level: 2, grid: 4, label: "2 (进阶 - 4x4)" },
    { level: 3, grid: 5, label: "3 (困难 - 5x5)" }
];

let currentLevelIndex = 0;
let gridSize = levels[currentLevelIndex].grid;
let pieces = [];
let correctOrder = [];
let timeElapsed = 0;
let timerInterval = null;
let selectedPosition = null;

// 游戏图片池
const playableImages = [
    'assets/images/clyde01.jpg',
    'assets/images/clyde02.jpg',
    'assets/images/clyde03.jpg',
    'assets/images/clyde04.jpg',
    'assets/images/clyde05.jpg',
    'assets/images/clyde06.jpg',
    'assets/images/clyde07.jpg'
];
let currentImage = playableImages[0];
let usePlaceholder = false;

// 初始化关卡
function initGame() {
    gridSize = levels[currentLevelIndex].grid;
    levelIndicator.innerText = levels[currentLevelIndex].label;

    // 随机选择当前关卡的拼图背景图片
    const randomIndex = Math.floor(Math.random() * playableImages.length);
    currentImage = playableImages[randomIndex];

    // 同步更新预览图
    const previewImg = document.getElementById('preview-img');
    if (previewImg) previewImg.src = currentImage;

    // 清空棋盘并设置网格流式布局
    board.innerHTML = '';
    board.style.gridTemplateColumns = `repeat(${gridSize}, 1fr)`;
    board.style.gridTemplateRows = `repeat(${gridSize}, 1fr)`;

    pieces = [];
    correctOrder = [];

    // 生成正确排序和碎片索引
    const totalPieces = gridSize * gridSize;
    for (let i = 0; i < totalPieces; i++) {
        correctOrder.push(i);
        pieces.push(i);
    }

    // 打乱顺序，确保打乱后的序列不等于原序列
    do {
        pieces.sort(() => Math.random() - 0.5);
    } while (isSolved());

    // 预加载/检验新选择的图片可用性，再渲染
    usePlaceholder = false;
    const testImg = new Image();
    testImg.src = currentImage;
    testImg.onload = () => {
        usePlaceholder = false;
        renderBoard();
    };
    testImg.onerror = () => {
        usePlaceholder = true;
        renderBoard();
    };

    renderBoard();
}

// 渲染拼图网格
function renderBoard() {
    board.innerHTML = '';
    const boardSize = board.clientWidth || 410; // 获取棋盘当前绝对像素宽度

    pieces.forEach((pieceIndex, currentPosition) => {
        const piece = document.createElement('div');
        piece.classList.add('puzzle-piece');
        piece.dataset.index = pieceIndex;
        piece.dataset.position = currentPosition;

        // 计算当前碎片在原图中的行列位置 (用于精确定位背景切片)
        const origRow = Math.floor(pieceIndex / gridSize);
        const origCol = pieceIndex % gridSize;

        // 计算该碎片背景图的偏移百分比
        const percentX = (origCol / (gridSize - 1)) * 100;
        const percentY = (origRow / (gridSize - 1)) * 100;

        if (!usePlaceholder) {
            piece.style.backgroundImage = `url('${currentImage}')`;
            piece.style.backgroundPosition = `${percentX}% ${percentY}%`;
            piece.style.backgroundSize = `${gridSize * 100}% ${gridSize * 100}%`;
        } else {
            // 没有图片时的数字颜色兜底
            piece.style.backgroundImage = 'none';
            piece.style.backgroundColor = `hsl(${(pieceIndex * 360) / (gridSize * gridSize)}, 70%, 60%)`;
            piece.innerHTML = `<span style="color:white; font-size:1.5rem; font-weight:bold; display:flex; justify-content:center; align-items:center; height:100%;">${pieceIndex + 1}</span>`;
        }

        // 启用拖拽交互属性
        // 启用拖拽与点击交互属性
        piece.draggable = true;
        piece.addEventListener('dragstart', handleDragStart);
        piece.addEventListener('dragover', handleDragOver);
        piece.addEventListener('dragenter', handleDragEnter);
        piece.addEventListener('drop', handleDrop);
        piece.addEventListener('click', handlePieceClick);

        // 移动端触屏支持
        piece.addEventListener('touchstart', handleTouchStart, { passive: false });
        piece.addEventListener('touchend', handleTouchEnd);

        board.appendChild(piece);
    });
}

// --- 拖拽与点击核心逻辑 ---
let draggedPosition = null;

function handleDragStart(e) {
    draggedPosition = this.dataset.position;
    e.dataTransfer.setData('text/plain', draggedPosition);
    clearSelection(); // 拖拽时清除点击选择状态
}

function handleDragOver(e) {
    e.preventDefault(); // 必须阻止默认行为才能触发 drop
}

function handleDragEnter(e) {
    e.preventDefault();
}

function handleDrop(e) {
    e.preventDefault();
    const targetPosition = this.dataset.position;
    const sourcePosition = e.dataTransfer.getData('text/plain') || draggedPosition;
    swapPieces(sourcePosition, targetPosition);
}

// --- 点击/轻触选中交换逻辑 ---
function handlePieceClick() {
    const currentPosition = this.dataset.position;

    if (selectedPosition === null) {
        // 第一步：选中
        selectedPosition = currentPosition;
        this.classList.add('selected');
    } else {
        // 第二步：如果点击的是同一个，取消选中
        if (selectedPosition === currentPosition) {
            this.classList.remove('selected');
            selectedPosition = null;
        } else {
            // 如果点击的是另一个，进行交换
            const prevSelectedEl = document.querySelector(`.puzzle-piece[data-position="${selectedPosition}"]`);
            if (prevSelectedEl) prevSelectedEl.classList.remove('selected');

            swapPieces(selectedPosition, currentPosition);
            selectedPosition = null;
        }
    }
}

function clearSelection() {
    if (selectedPosition !== null) {
        const prevSelectedEl = document.querySelector(`.puzzle-piece[data-position="${selectedPosition}"]`);
        if (prevSelectedEl) prevSelectedEl.classList.remove('selected');
        selectedPosition = null;
    }
}

// --- 移动端触屏兼容处理 ---
let touchStartPiece = null;
function handleTouchStart(e) {
    e.preventDefault();
    touchStartPiece = this;
    draggedPosition = this.dataset.position;
}

function handleTouchEnd(e) {
    if (!draggedPosition) return;
    const touch = e.changedTouches[0];
    // 找出手指松开时所在的元素
    const targetEl = document.elementFromPoint(touch.clientX, touch.clientY);

    if (targetEl && targetEl.classList.contains('puzzle-piece')) {
        const targetPosition = targetEl.dataset.position;
        if (draggedPosition === targetPosition) {
            // 如果是原地轻触，同样支持点击选中逻辑
            handlePieceClick.call(targetEl);
        } else {
            // 如果是拖动，执行交换
            swapPieces(draggedPosition, targetPosition);
            clearSelection();
        }
    }
    draggedPosition = null;
}

// 交换拼图块
function swapPieces(pos1, pos2) {
    if (pos1 === pos2 || pos1 === null || pos2 === null) return;

    // 交换数组中两个位置的数据
    let temp = pieces[pos1];
    pieces[pos1] = pieces[pos2];
    pieces[pos2] = temp;

    renderBoard();

    // 检查是否通关
    if (isSolved()) {
        setTimeout(handleWin, 300);
    }
}

// 判断是否拼图成功
function isSolved() {
    return pieces.every((val, index) => val === correctOrder[index]);
}

// 计时器
function startTimer() {
    clearInterval(timerInterval);
    timeElapsed = 0;
    timerInterval = setInterval(() => {
        timeElapsed++;
        const mins = String(Math.floor(timeElapsed / 60)).padStart(2, '0');
        const secs = String(timeElapsed % 60).padStart(2, '0');
        timerEl.innerText = `${mins}:${secs}`;
    }, 1000);
}

// 胜利处理逻辑
function handleWin() {
    clearInterval(timerInterval);

    const instructionsCard = document.getElementById('instructions-card');
    if (instructionsCard) instructionsCard.style.display = 'none';

    if (currentLevelIndex < levels.length - 1) {
        // 进入下一关
        currentLevelIndex++;
        modalTitle.innerText = "太棒了！🎉";
        modalDesc.innerText = `你成功还原了本关的 Clyde！\n用时: ${timerEl.innerText}\n\n准备好迎接下一关更难的挑战了吗？`;
        startBtn.innerText = "进入下一关";
        overlay.classList.add('visible');
    } else {
        // 完美通关
        modalTitle.innerText = "通关大满贯！🏆";
        modalDesc.innerText = `天呐！你完成了所有难度的拼图！\n你一定超级了解 Clyde！🐾`;
        startBtn.innerText = "再玩一次";
        currentLevelIndex = 0; // 重置回第一关
        overlay.classList.add('visible');
    }
}

// --- UI 按钮交互 ---
startBtn.addEventListener('click', () => {
    overlay.classList.remove('visible');
    const instructionsCard = document.getElementById('instructions-card');
    if (instructionsCard) instructionsCard.style.display = 'block';
    initGame();
    startTimer();
});

restartBtn.addEventListener('click', () => {
    initGame();
    startTimer();
});

// 查看原图控制
hintBtn.addEventListener('click', () => previewModal.classList.add('visible'));
previewModal.addEventListener('click', () => previewModal.classList.remove('visible'));

// 窗口尺寸改变时重新渲染确保背景图比例正确
window.addEventListener('resize', renderBoard);