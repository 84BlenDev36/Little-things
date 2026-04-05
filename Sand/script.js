const canvas = document.getElementById('sandCanvas');
const ctx = canvas.getContext('2d');
const colorInput = document.getElementById('sandColor');
const colorBtn = document.getElementById('colorBtn');
const eraserBtn = document.getElementById('eraserBtn');
const brushSizeInput = document.getElementById('brushSize');
const pixelSizeInput = document.getElementById('pixelSize');
const brushSizeVal = document.getElementById('brushSizeVal');
const pixelSizeVal = document.getElementById('pixelSizeVal');
const clearBtn = document.getElementById('clearBtn');
const cursor = document.querySelector('.custom-cursor');

// Element buttons
const sandBtn = document.getElementById('sandBtn');
const waterBtn = document.getElementById('waterBtn');
const wallBtn = document.getElementById('wallBtn');

// Color picker elements
const overlay = document.getElementById('colorPickerOverlay');
const colorGrid = document.querySelector('.color-grid');
const hexInput = document.getElementById('hexInput');
const closePicker = document.getElementById('closePicker');

let cols, rows;
let pixelSize = parseInt(pixelSizeInput.value);

// Performance: Use TypedArrays for type and color
// Color stored as Uint32 (0xRRGGBB)
let typeGrid, colorGrid_data;
let frameParity = 0;

let isDrawing = false;
let isErasing = false;
let selectedType = 1; // 1: Sand, 2: Water, 3: Wall
let selectedColor = '#ffeb3b';
let selectedColorInt = 0xffeb3b;

// Mouse tracking
let mouseX = 0, mouseY = 0, lastX = 0, lastY = 0;
let currentCursorX = 0, currentCursorY = 0;

const COLORS = [
    '#ffeb3b', '#ff9800', '#f44336', '#e91e63', '#9c27b0', '#673ab7',
    '#3f51b5', '#2196f3', '#03a9f4', '#00bcd4', '#009688', '#4caf50',
    '#8bc34a', '#cddc39', '#ffeb3b', '#ffc107', '#ff5722', '#795548',
    '#9e9e9e', '#607d8b', '#ffffff', '#000000', '#333333', '#facc15'
];

function initGrid() {
    const parent = canvas.parentElement;
    const containerWidth = parent.clientWidth;
    const containerHeight = parent.clientHeight;

    cols = Math.floor(containerWidth / pixelSize);
    rows = Math.floor(containerHeight / pixelSize);

    canvas.width = cols * pixelSize;
    canvas.height = rows * pixelSize;

    typeGrid = new Uint8Array(cols * rows);
    colorGrid_data = new Uint32Array(cols * rows);

    pixelSizeVal.innerText = pixelSize;
}

window.addEventListener('resize', initGrid);

function hexToInt(hex) {
    return parseInt(hex.replace('#', ''), 16);
}

function intToHex(int) {
    return '#' + int.toString(16).padStart(6, '0');
}

function getIndex(x, y) {
    return x + y * cols;
}

function draw() {
    // Fill background
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Batch rendering
    const imageData = ctx.createImageData(canvas.width, canvas.height);
    const data = new Uint32Array(imageData.data.buffer);

    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            let idx = getIndex(x, y);
            let type = typeGrid[idx] & 127; // Mask out parity bit for render
            if (type !== 0) {
                let color = colorGrid_data[idx];
                let r = (color >> 16) & 255;
                let g = (color >> 8) & 255;
                let b = color & 255;
                let pixelColor = (255 << 24) | (b << 16) | (g << 8) | r;

                // Fill the block of pixelSize x pixelSize
                for (let py = 0; py < pixelSize; py++) {
                    for (let px = 0; px < pixelSize; px++) {
                        let targetIdx = (x * pixelSize + px) + (y * pixelSize + py) * canvas.width;
                        data[targetIdx] = pixelColor;
                    }
                }
            }
        }
    }
    ctx.putImageData(imageData, 0, 0);

    // Multiple updates per frame
    for (let i = 0; i < 2; i++) {
        updatePhysics();
    }

    if (isDrawing) {
        handleDrawing();
    }

    requestAnimationFrame(draw);
}

function updatePhysics() {
    frameParity = frameParity === 0 ? 128 : 0;
    let processLeftToRight = Math.random() < 0.5;

    for (let y = rows - 1; y >= 0; y--) {
        for (let i = 0; i < cols; i++) {
            let x = processLeftToRight ? i : (cols - 1 - i);
            let idx = getIndex(x, y);

            let rawType = typeGrid[idx];
            if (rawType === 0) continue;

            let pBit = rawType & 128;
            if (pBit === frameParity) continue; // Already processed this sub-frame

            let type = rawType & 15; // Extract type strictly
            let color = colorGrid_data[idx];

            if (type === 3 || y === rows - 1) { // Solid or Floor bounds
                typeGrid[idx] = rawType ^ 128; // Update parity, keep everything else
                continue;
            }

            // 1. Direct Down
            let belowIdx = getIndex(x, y + 1);
            if (typeGrid[belowIdx] === 0) {
                // Keep the exact same properties, just update parity
                typeGrid[belowIdx] = (rawType & ~128) | frameParity;
                colorGrid_data[belowIdx] = color;
                typeGrid[idx] = 0;
                continue;
            }

            let moved = false;

            if (type === 1) { // Sand Gravity
                let tryFirst = Math.random() < 0.5 ? 1 : -1;
                let dirs = [tryFirst, -tryFirst];
                for (let d = 0; d < 2; d++) {
                    let cx = x + dirs[d];
                    if (cx >= 0 && cx < cols) {
                        let dIdx = getIndex(cx, y + 1);
                        if (typeGrid[dIdx] === 0) {
                            typeGrid[dIdx] = type | frameParity; // Sand has no momentum
                            colorGrid_data[dIdx] = color;
                            typeGrid[idx] = 0;
                            moved = true;
                            break;
                        }
                    }
                }
                if (moved) continue;
            }
            else if (type === 2) { // Water Fluidity & Momentum
                // Fetch direction from bit 64: 0 = left (-1), 64 = right (1)
                let waterDir = (rawType & 64) ? 1 : -1;
                let dirs = [waterDir, -waterDir];

                // Diagonals Flow
                for (let d = 0; d < 2; d++) {
                    let cx = x + dirs[d];
                    if (cx >= 0 && cx < cols) {
                        let dIdx = getIndex(cx, y + 1);
                        if (typeGrid[dIdx] === 0) {
                            let newDirBit = (dirs[d] === 1) ? 64 : 0;
                            typeGrid[dIdx] = type | newDirBit | frameParity;
                            colorGrid_data[dIdx] = color;
                            typeGrid[idx] = 0;
                            moved = true;
                            break;
                        }
                    }
                }
                if (moved) continue;

                // Horizontal Flow (Momentum based)
                for (let d = 0; d < 2; d++) {
                    let cx = x + dirs[d];
                    if (cx >= 0 && cx < cols) {
                        let hIdx = getIndex(cx, y);
                        // Prevent flowing over non-empty cells horizontally
                        if (typeGrid[hIdx] === 0) {
                            let newDirBit = (dirs[d] === 1) ? 64 : 0;
                            typeGrid[hIdx] = type | newDirBit | frameParity;
                            colorGrid_data[hIdx] = color;
                            typeGrid[idx] = 0;
                            moved = true;
                            break;
                        }
                    }
                }
                if (moved) continue;
            }

            // 4. Default: Stay Put if blocked
            typeGrid[idx] = rawType ^ 128; // Keep original direction, just toggle parity
        }
    }
}



function handleDrawing() {
    let brushSize = parseInt(brushSizeInput.value);
    let rect = canvas.getBoundingClientRect();

    let x1 = Math.floor((lastX - rect.left) / pixelSize);
    let y1 = Math.floor((lastY - rect.top) / pixelSize);
    let x2 = Math.floor((mouseX - rect.left) / pixelSize);
    let y2 = Math.floor((mouseY - rect.top) / pixelSize);

    // Interpolate between mouse points for homogenous drawing
    let dist = Math.hypot(x2 - x1, y2 - y1);
    let steps = Math.max(1, Math.floor(dist * 2));
    for (let s = 0; s <= steps; s++) {
        let x = Math.floor(x1 + (x2 - x1) * (s / steps));
        let y = Math.floor(y1 + (y2 - y1) * (s / steps));

        for (let i = -brushSize; i <= brushSize; i++) {
            for (let j = -brushSize; j <= brushSize; j++) {
                if (i * i + j * j <= brushSize * brushSize) {
                    let c = x + i;
                    let r = y + j;
                    if (c >= 0 && c < cols && r >= 0 && r < rows) {
                        let idx = getIndex(c, r);
                        if (isErasing) {
                            typeGrid[idx] = 0;
                        } else if ((typeGrid[idx] & 15) === 0 || selectedType === 3) {
                            // Assign random direction (0 or 64) for fluid momentum
                            let randDir = Math.random() < 0.5 ? 64 : 0;
                            typeGrid[idx] = selectedType | randDir | frameParity;

                            // Add slight noise to color for natural feel if selectedType is Sand or Solid
                            let color = selectedColorInt;
                            if (selectedType !== 2) {
                                let noise = (Math.random() - 0.5) * 20;
                                let R = Math.max(0, Math.min(255, ((color >> 16) & 255) + noise));
                                let G = Math.max(0, Math.min(255, ((color >> 8) & 255) + noise));
                                let B = Math.max(0, Math.min(255, (color & 255) + noise));
                                color = (R << 16) | (G << 8) | B;
                            }
                            colorGrid_data[idx] = color;
                        }
                    }
                }
            }
        }
    }

    lastX = mouseX;
    lastY = mouseY;
}

// UI & Initialization
function initColorPicker() {
    COLORS.forEach(color => {
        const swatch = document.createElement('div');
        swatch.className = 'color-swatch';
        swatch.style.backgroundColor = color;
        if (color === selectedColor) swatch.classList.add('active');

        swatch.onclick = () => {
            document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('active'));
            swatch.classList.add('active');
            selectedColor = color;
            selectedColorInt = hexToInt(color);
            hexInput.value = color;
            updateColorBtn();
        };
        colorGrid.appendChild(swatch);
    });

    hexInput.onchange = () => {
        let val = hexInput.value;
        if (/^#[0-9A-F]{6}$/i.test(val)) {
            selectedColor = val;
            selectedColorInt = hexToInt(val);
            updateColorBtn();
        }
    };
}

function updateColorBtn() {
    colorBtn.style.borderLeft = `4px solid ${selectedColor}`;
}

function updateCursor() {
    currentCursorX += (mouseX - currentCursorX) * 0.15;
    currentCursorY += (mouseY - currentCursorY) * 0.15;
    cursor.style.left = `${currentCursorX}px`;
    cursor.style.top = `${currentCursorY}px`;
    requestAnimationFrame(updateCursor);
}
updateCursor();

window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
});

canvas.addEventListener('mousedown', (e) => {
    isDrawing = true;
    lastX = e.clientX;
    lastY = e.clientY;
});
window.addEventListener('mouseup', () => isDrawing = false);

[sandBtn, waterBtn, wallBtn].forEach(btn => {
    btn.onclick = () => {
        isErasing = false;
        eraserBtn.classList.remove('active');
        [sandBtn, waterBtn, wallBtn].forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        selectedType = parseInt(btn.dataset.type);
    };
});

eraserBtn.onclick = () => {
    isErasing = true;
    eraserBtn.classList.add('active');
    [sandBtn, waterBtn, wallBtn].forEach(b => b.classList.remove('active'));
};

colorBtn.onclick = () => overlay.style.display = 'flex';
closePicker.onclick = () => overlay.style.display = 'none';

pixelSizeInput.onchange = () => {
    pixelSize = parseInt(pixelSizeInput.value);
    pixelSizeVal.innerText = pixelSize;
    initGrid();
};

brushSizeInput.oninput = () => brushSizeVal.innerText = brushSizeInput.value;

clearBtn.onclick = () => {
    typeGrid.fill(0);
    colorGrid_data.fill(0);
};

initGrid();
initColorPicker();
updateColorBtn();
draw();

window.addEventListener('contextmenu', e => e.preventDefault());
