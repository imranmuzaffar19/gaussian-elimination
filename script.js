// --- [ JAVASCRIPT/SCRIPT.JS CONTENT STARTS HERE ] ---

// --- GLOBAL CONFIG & STATE ---
const API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=";
// NOTE: Using the new API key and stable model identifier.
const API_KEY = "AIzaSyCcdEn0LGTqzBHU0GtFgNGqLPxh7mQkm_Y"; 

const EPSILON = 1e-9; // Tolerance for floating point comparisons
let initialMatrixAState = [];
let lastOperation = { name: 'Initialization', matrix: [], details: 'Initial state of Matrix A.' };

// State for Step-by-Step Elimination
let eliminationState = {
    matrix: [],
    mode: null,          
    pivotRow: 0,
    pivotCol: 0,
    currentPhase: 'FIND_PIVOT',
    targetRowIndex: 0,
    log: [] 
};

// --- UTILITY FUNCTIONS ---

// Helper to format a matrix for logging/output
function formatMatrix(matrix) {
    if (!matrix || matrix.length === 0) return '[]';
    return matrix.map(row => 
        `[ ${row.map(val => (Math.round(val * 10000) / 10000).toFixed(4)).join(' , ')} ]`
    ).join('\n');
}

// Log an operation to the history sidebar
function logStep(operationDesc, matrixState, details) {
    const logElement = document.getElementById('stepLog');
    const timestamp = new Date().toLocaleTimeString();
    
    lastOperation.name = operationDesc;
    lastOperation.matrix = JSON.parse(JSON.stringify(matrixState));
    lastOperation.details = details;

    const logEntry = `[${timestamp}] ${operationDesc}\n${details}\n${formatMatrix(matrixState)}\n---\n`;
    logElement.textContent = logEntry + logElement.textContent;
}

function clearLog() {
    document.getElementById('stepLog').textContent = "Log cleared.";
}

// --- MATRIX CORE FUNCTIONS ---

// Helper function to read a matrix from the HTML grid
function getMatrix(id) {
    const matrixId = id === 'A' ? 'matrixAContainer' : 'matrixBContainer';
    const container = document.getElementById(matrixId);
    const rows = parseInt(document.getElementById(`rows${id}`).value);
    const cols = parseInt(document.getElementById(`cols${id}`).value);
    const matrix = [];
    
    if (rows === 0 || cols === 0) return [];
    
    const inputs = container.querySelectorAll('input.matrix-input');
    
    if (inputs.length !== rows * cols) {
        console.warn(`Matrix read mismatch for ${id}. Rerendering...`);
    }
    
    for (let i = 0; i < rows; i++) {
        matrix[i] = [];
        for (let j = 0; j < cols; j++) {
            const input = container.querySelector(`input[data-row="${i}"][data-col="${j}"][data-matrix="${id}"]`);
            matrix[i][j] = parseFloat(input?.value) || 0;
        }
    }
    return matrix;
}

// Renders a matrix array into the specified HTML container, using divs for display or inputs for editing
function renderMatrix(id, matrix, isEditable = true, highlights = {}) {
    const container = document.getElementById(`matrix${id}Container`);
    if (!container || !matrix || matrix.length === 0) return;

    const rows = matrix.length;
    const cols = matrix[0] ? matrix[0].length : 0;
    const isAug = (id === 'A' || id === 'G' || id === 'J') && document.getElementById('isAugmented')?.checked;
    const augmentedCol = isAug ? cols - 1 : -1;

    let html = `
        <div class="flex items-center justify-center matrix">
            <span class="text-3xl sm:text-4xl pr-1 text-gray-400 font-light">[</span>
            <table class="border-collapse table-fixed">
                <tbody>
    `;

    for (let i = 0; i < rows; i++) {
        html += `<tr>`;
        for (let j = 0; j < cols; j++) {
            const value = (Math.round(matrix[i][j] * 10000) / 10000).toString();
            const isAugmentedLine = j === augmentedCol ? 'augmented-line' : '';
            
            let highlightClass = highlights[`${i},${j}`] || '';

            html += `<td class="p-1">`;
            
            if (isEditable) {
                html += `
                    <input type="number" step="0.01" value="${value}" 
                           data-row="${i}" data-col="${j}" data-matrix="${id}" 
                           class="matrix-input ${isAugmentedLine}" 
                           onchange="updateMatrixState('${id}')">
                `;
            } else {
                html += `
                    <div class="matrix-cell flex items-center justify-center ${isAugmentedLine} ${highlightClass} rounded-md">${value}</div>
                `;
            }
            html += `</td>`;
        }
        html += `</tr>`;
    }

    html += `
                </tbody>
            </table>
            <span class="text-3xl sm:text-4xl pl-1 text-gray-400 font-light">]</span>
        </div>
    `;

    container.innerHTML = html;
    
    if (id === 'A' && isEditable) {
        initialMatrixAState = getMatrix('A');
        updateRowOperationSelectors(rows);
    }
}

// Function to update the row/col dimension inputs and re-render the matrices
function updateMatrixDimensions(type) {
    const rows = parseInt(document.getElementById(`rows${type}`).value) || 1;
    const cols = parseInt(document.getElementById(`cols${type}`).value) || 1;
    
    document.getElementById(`rows${type}`).value = Math.max(1, Math.min(5, rows));
    document.getElementById(`cols${type}`).value = Math.max(1, Math.min(5, cols));

    let existingMatrix = getMatrix(type);
    let newMatrix = Array(rows).fill(0).map((_, i) => 
        Array(cols).fill(0).map((_, j) => existingMatrix[i]?.[j] !== undefined ? existingMatrix[i][j] : 1)
    );
    
    renderMatrix(type, newMatrix, true);
    
    if (type === 'A') {
        document.getElementById('rowsB').value = cols;
        let existingB = getMatrix('B');
        let newB = Array(cols).fill(0).map((_, i) => 
            Array(existingB[0]?.length || 3).fill(0).map((_, j) => existingB[i]?.[j] !== undefined ? existingB[i][j] : 1)
        );
        renderMatrix('B', newB, true);
    } 
    
    const currentRowsB = parseInt(document.getElementById('rowsB').value);
    const currentColsB = parseInt(document.getElementById('colsB').value);
    
    const rowsBDisplay = document.getElementById('rowsBDisplay');
    const colsBDisplay = document.getElementById('colsBDisplay');

    if (rowsBDisplay) rowsBDisplay.textContent = currentRowsB;
    if (colsBDisplay) colsBDisplay.textContent = currentColsB;
}

function randomizeMatrix(type) {
    const rows = parseInt(document.getElementById(`rows${type}`).value);
    const cols = parseInt(document.getElementById(`cols${type}`).value);
    const randomMatrix = Array(rows).fill(0).map(() => 
        Array(cols).fill(0).map(() => Math.floor(Math.random() * 10) - 5) // Integers from -5 to 4
    ); 
    renderMatrix(type, randomMatrix, true);
    if (type === 'A') {
        initialMatrixAState = JSON.parse(JSON.stringify(randomMatrix));
        logStep('Matrix A Randomization', randomMatrix, 'Generated a new random matrix for A.');
    }
}

function resetMatrixA() {
    renderMatrix('A', initialMatrixAState, true);
    document.getElementById('output').textContent = "Matrix A reset to initial state.";
    logStep('Reset Operation', initialMatrixAState, 'Matrix A restored to its original values.');
}

function updateMatrixState(type) {
    if (type === 'A') {
        initialMatrixAState = getMatrix('A'); 
    }
}

// Utility to populate row selectors based on Matrix A rows
function updateRowOperationSelectors(rows) {
    const selectors = [
        'row1_swap', 'row2_swap', 'row_scale', 'row_scale_dest', 'row_add_src', 'row_add_dest', 'row_add_dest_final'
    ];
    selectors.forEach(id => {
        const select = document.getElementById(id);
        if (select) {
            const currentValue = parseInt(select.value) || 0; 
            select.innerHTML = '';
            for (let i = 0; i < rows; i++) {
                const option = document.createElement('option');
                option.value = i;
                option.textContent = i + 1;
                select.appendChild(option);
            }
            select.value = Math.min(currentValue, rows - 1) || 0;
        }
    });
}

// Initialize matrices and selectors on load
window.onload = () => {
    updateMatrixDimensions('A'); 
    updateMatrixDimensions('B');
    randomizeMatrix('A'); 
};


// --- CORE OPERATIONS ---

function multiplyMatrices() {
    const A = getMatrix('A');
    const B = getMatrix('B');
    let R = A.length; 
    let C = B[0]?.length; 
    let N = A[0]?.length; 

    let output = document.getElementById('output');
    let matrixCContainer = document.getElementById('matrixCContainer');
    output.textContent = '';
    matrixCContainer.innerHTML = '';
    
    if (R === 0 || C === 0 || N === 0) {
        output.textContent = `ERROR: Matrices cannot be empty. Define dimensions in the input section.`;
        return;
    }

    if (N !== B.length) {
        output.textContent = `ERROR: Cannot multiply. Matrix A (R x N) has N=${N} columns, but Matrix B (N x C) has R=${B.length} rows. Mismatch in inner dimensions.`;
        return;
    }

    const C_matrix = Array(R).fill(0).map(() => Array(C).fill(0));
    
    output.textContent += '--- Matrix Multiplication A x B (Step-by-Step) ---\n';
    
    for (let i = 0; i < R; i++) {
        for (let j = 0; j < C; j++) {
            let sum = 0;
            let step = `C[${i+1}, ${j+1}] = `;
            let calculation = '';
            for (let k = 0; k < N; k++) {
                const term = A[i][k] * B[k][j];
                sum += term;
                calculation += `(${A[i][k].toFixed(2)} * ${B[k][j].toFixed(2)})`;
                if (k < N - 1) calculation += ' + ';
            }
            C_matrix[i][j] = sum;
            step += calculation + ` = ${sum.toFixed(4)}\n`;
            output.textContent += step;
        }
    }
    
    matrixCContainer.innerHTML = `
        <h3 class="text-lg font-medium mb-3 text-gray-700">Result C = A * B</h3>
        <pre class="bg-white p-3 rounded border border-blue-300">${formatMatrix(C_matrix)}</pre>
    `;
    logStep('Matrix Multiplication', C_matrix, 'Calculated C = A x B. See details above.');
}

// --- MANUAL ELEMENTARY ROW OPERATIONS (EROs) ---

function applyERO(operationDesc, details) {
    const A = getMatrix('A');
    renderMatrix('A', A, true);
    document.getElementById('output').textContent = `Applied operation: ${operationDesc}\nDetails:\n${details}`;
    logStep(operationDesc, A, details);
}

function setMatrixInputValues(id, matrix) {
    const container = document.getElementById(`matrix${id}Container`);
    const rows = matrix.length;
    const cols = matrix[0] ? matrix[0].length : 0;
    
    for (let i = 0; i < rows; i++) {
        for (let j = 0; j < cols; j++) {
            const input = container.querySelector(`input[data-row="${i}"][data-col="${j}"][data-matrix="${id}"]`);
            if (input) {
                input.value = (Math.round(matrix[i][j] * 10000) / 10000).toString();
            }
        }
    }
    if (id === 'A') {
        initialMatrixAState = getMatrix('A');
    }
}

// 1. Swap R_i <-> R_j
function swapRows() {
    const i = parseInt(document.getElementById('row1_swap').value); 
    const j = parseInt(document.getElementById('row2_swap').value); 
    const A = getMatrix('A'); 
    
    if (i === j || i < 0 || j < 0 || i >= A.length || j >= A.length) {
        document.getElementById('output').textContent = "ERROR: Invalid row indices for swap.";
        return;
    }

    let A_prev = JSON.parse(JSON.stringify(A));

    [A[i], A[j]] = [A[j], A[i]]; 
    
    setMatrixInputValues('A', A);
    const operationDesc = `Swap R${i+1} <-> R${j+1}`;
    applyERO(operationDesc, `Swapped Row ${i+1} and Row ${j+1}.`);
}

// 2. Scale cR_i -> R_i
function scaleRow() {
    const c = parseFloat(document.getElementById('scalar').value);
    const i = parseInt(document.getElementById('row_scale').value); 
    const A = getMatrix('A'); 

    if (isNaN(c) || i < 0 || i >= A.length) {
        document.getElementById('output').textContent = "ERROR: Invalid scalar or row index.";
        return;
    }

    let details = `R${i+1} <- ${c.toFixed(4)} * R${i+1}:\n`;
    for (let col = 0; col < A[i].length; col++) {
        const oldValue = A[i][col];
        A[i][col] *= c;
        details += `C${col+1}: (${c.toFixed(4)} * ${oldValue.toFixed(4)}) = ${A[i][col].toFixed(4)}\n`;
    }

    setMatrixInputValues('A', A);
    const operationDesc = `Scale ${c.toFixed(4)}R${i+1} -> R${i+1}`;
    applyERO(operationDesc, details);
}

// 3. Add cR_i + R_j -> R_j
function addScaledRow() {
    const c = parseFloat(document.getElementById('scalar_add').value);
    const i = parseInt(document.getElementById('row_add_src').value); 
    const j = parseInt(document.getElementById('row_add_dest').value); 
    const dest_final = parseInt(document.getElementById('row_add_dest_final').value); 
    
    const A = getMatrix('A'); 

    if (j !== dest_final) {
        document.getElementById('output').textContent = "ERROR: The destination row (R_j) and the final destination row must be the same index (R_j <- ... + R_j).";
        return;
    }
    if (isNaN(c) || i < 0 || j < 0 || i >= A.length || j >= A.length) {
        document.getElementById('output').textContent = "ERROR: Invalid scalar or row index.";
        return;
    }
    
    let details = `R${j+1} <- ${c.toFixed(4)} * R${i+1} + R${j+1}:\n`;
    for (let col = 0; col < A[j].length; col++) {
        const term = c * A[i][col];
        const oldValue = A[j][col];
        A[j][col] += term;
        details += `C${col+1}: ${oldValue.toFixed(4)} + (${c.toFixed(4)} * ${A[i][col].toFixed(4)}) = ${A[j][col].toFixed(4)}\n`;
    }

    setMatrixInputValues('A', A);
    const operationDesc = `Add ${c.toFixed(4)}R${i+1} + R${j+1} -> R${j+1}`;
    applyERO(operationDesc, details);
}


// --- AUTOMATED ELIMINATION LOGIC (STEP-BY-STEP) ---

function runElimination(mode) {
    initEliminationState(mode);
}

function initEliminationState(mode) {
    const A = getMatrix('A');

    eliminationState.matrix = JSON.parse(JSON.stringify(A));
    eliminationState.mode = mode;
    eliminationState.pivotRow = 0;
    eliminationState.pivotCol = 0;
    eliminationState.currentPhase = 'FIND_PIVOT';
    eliminationState.targetRowIndex = 0;
    eliminationState.log = [];

    const isJordan = mode === 'gaussJordan';
    const statusElement = document.getElementById(isJordan ? 'jordanStatus' : 'gaussianStatus');
    const logElement = document.getElementById(isJordan ? 'jordanLog' : 'gaussianLog');
    const containerId = isJordan ? 'J' : 'G';
    
    logElement.innerHTML = `<p class="text-gray-500">Operation Log:</p>`;
    statusElement.textContent = `Starting ${isJordan ? 'Gauss-Jordan (RREF)' : 'Gaussian (REF)'} Elimination. Click "Next Step" to begin.`;
    document.getElementById('output').textContent = `Starting elimination... Click 'Next Step' to begin.`;

    renderMatrix(containerId, eliminationState.matrix, false, {});
    
    const initDesc = `Starting ${isJordan ? 'Gauss-Jordan (RREF)' : 'Gaussian (REF)'} elimination on copy of Matrix A.`;
    logStep(initDesc, A, 'Initial state copied.');
    
    document.getElementById(isJordan ? 'jordanExplainBtn' : 'gaussianExplainBtn').disabled = true;
}

function findNextPivot(A, startRow, startCol) {
    let rows = A.length;
    let cols = A[0].length;
    
    let nextPivotCol = startCol;
    while (nextPivotCol < cols) {
        let bestRow = -1;
        for (let r = startRow; r < rows; r++) {
            if (Math.abs(A[r][nextPivotCol]) > EPSILON) {
                if (bestRow === -1 || Math.abs(A[r][nextPivotCol]) > Math.abs(A[bestRow][nextPivotCol])) {
                    bestRow = r;
                }
            }
        }
        
        if (bestRow !== -1) {
            return { row: bestRow, col: nextPivotCol };
        }
        nextPivotCol++;
    }
    return { row: -1, col: -1 }; 
}

function takeNextEliminationStep(mode) {
    const A = eliminationState.matrix;
    const rows = A.length;
    const cols = A[0]?.length || 0;
    const isJordan = mode === 'gaussJordan';
    
    const statusElement = document.getElementById(isJordan ? 'jordanStatus' : 'gaussianStatus');
    const logElement = document.getElementById(isJordan ? 'jordanLog' : 'gaussianLog');
    const containerId = isJordan ? 'J' : 'G';
    const highlightTargetClass = isJordan ? 'highlight-target-j' : 'highlight-target-g';

    if (A.length === 0 || eliminationState.mode !== mode) {
        initEliminationState(mode);
        takeNextEliminationStep(mode);
        return;
    }

    let stepDescription = "";
    let highlights = {};
    let matrixChanged = false;
    let operationLogMessage = "";
    
    document.getElementById(isJordan ? 'jordanExplainBtn' : 'gaussianExplainBtn').disabled = false;

    if (eliminationState.pivotRow >= rows || eliminationState.pivotCol >= cols) {
        statusElement.textContent = `COMPLETED! Matrix is now in ${isJordan ? 'RREF' : 'REF'}.`;
        return;
    }

    // --- PHASE CONTROL ---
    
    if (eliminationState.currentPhase === 'FIND_PIVOT') {
        const { row: bestRow, col: nextPivotCol } = findNextPivot(A, eliminationState.pivotRow, eliminationState.pivotCol);
        
        if (bestRow === -1) {
            eliminationState.pivotRow = rows; 
            eliminationState.pivotCol = cols;
            statusElement.textContent = `COMPLETED! Matrix is now in ${isJordan ? 'RREF' : 'REF'}.`;
            renderMatrix(containerId, A, false);
            return;
        }

        eliminationState.pivotCol = nextPivotCol;
        
        if (bestRow !== eliminationState.pivotRow) {
            [A[eliminationState.pivotRow], A[bestRow]] = [A[bestRow], A[eliminationState.pivotRow]];
            operationLogMessage = `Swap R${eliminationState.pivotRow + 1} <-> R${bestRow + 1}`;
            stepDescription = `Swap R${eliminationState.pivotRow + 1} and R${bestRow + 1} to move the largest pivot into position.`;
            matrixChanged = true;
            
            eliminationState.currentPhase = 'NORMALIZE'; 
        } else {
            stepDescription = `Pivot found at R${eliminationState.pivotRow + 1}, C${eliminationState.pivotCol + 1}. Next, normalize it to 1.`;
            eliminationState.currentPhase = 'NORMALIZE';
        }
        highlights[`${eliminationState.pivotRow},${eliminationState.pivotCol}`] = 'highlight-pivot';

    } else if (eliminationState.currentPhase === 'NORMALIZE') {
        let pivotVal = A[eliminationState.pivotRow][eliminationState.pivotCol];
        
        if (Math.abs(pivotVal - 1.0) > EPSILON) {
            let scaleFactor = 1 / pivotVal;
            operationLogMessage = `R${eliminationState.pivotRow + 1} <- (1/${pivotVal.toFixed(4)}) * R${eliminationState.pivotRow + 1}`;
            stepDescription = `Normalize pivot: ${operationLogMessage}`;
            
            for (let j = eliminationState.pivotCol; j < cols; j++) {
                A[eliminationState.pivotRow][j] *= scaleFactor;
            }
            matrixChanged = true;
        } else {
            stepDescription = `Pivot at R${eliminationState.pivotRow + 1}, C${eliminationState.pivotCol + 1} is already 1.`;
        }
        
        highlights[`${eliminationState.pivotRow},${elimINATIONState.pivotCol}`] = 'highlight-pivot';

        eliminationState.currentPhase = 'ELIMINATE_BELOW';
        eliminationState.targetRowIndex = eliminationState.pivotRow + 1; 

    } else if (eliminationState.currentPhase === 'ELIMINATE_BELOW' || eliminationState.currentPhase === 'ELIMINATE_ABOVE') {
        
        const isBelow = eliminationState.currentPhase === 'ELIMINATE_BELOW';
        const startRow = isBelow ? eliminationState.pivotRow + 1 : 0;
        const endRow = isBelow ? rows : eliminationState.pivotRow;
        
        let targetRow = -1;
        
        for (let r = startRow; r < endRow; r++) {
            if (isBelow) {
                if (r >= eliminationState.pivotRow + 1 && Math.abs(A[r][eliminationState.pivotCol]) > EPSILON) {
                    targetRow = r;
                    break;
                }
            } else {
                if (r < eliminationState.pivotRow && Math.abs(A[r][eliminationState.pivotCol]) > EPSILON) {
                    targetRow = r;
                    break;
                }
            }
        }
        
        if (targetRow !== -1) {
            let factor = -A[targetRow][eliminationState.pivotCol];
            operationLogMessage = `R${targetRow + 1} <- ${factor.toFixed(4)} * R${eliminationState.pivotRow + 1} + R${targetRow + 1}`;
            stepDescription = `Eliminate entry at R${targetRow + 1}, C${eliminationState.pivotCol + 1}: ${operationLogMessage}`;
            
            for (let j = eliminationState.pivotCol; j < cols; j++) {
                A[targetRow][j] += factor * A[eliminationState.pivotRow][j];
            }
            
            matrixChanged = true;
            highlights[`${eliminationState.pivotRow},${eliminationState.pivotCol}`] = 'highlight-pivot';
            highlights[`${targetRow},${eliminationState.pivotCol}`] = highlightTargetClass;
        } else {
            if (isBelow) {
                if (isJordan) {
                    eliminationState.currentPhase = 'ELIMINATE_ABOVE';
                    stepDescription = `Finished eliminating below R${eliminationState.pivotRow + 1}. Starting elimination above for RREF.`;
                } else {
                    eliminationState.pivotRow++;
                    eliminationState.pivotCol++;
                    eliminationState.currentPhase = 'FIND_PIVOT';
                    stepDescription = `Forward elimination complete for this column. Moving to next pivot search (R${eliminationState.pivotRow + 1}, C${eliminationState.pivotCol + 1}).`;
                }
            } else {
                eliminationState.pivotRow++;
                eliminationState.pivotCol++;
                eliminationState.currentPhase = 'FIND_PIVOT';
                stepDescription = `Backwards elimination complete for C${eliminationState.pivotCol}. Moving to next pivot search (R${eliminationState.pivotRow + 1}, C${eliminationState.pivotCol + 1}).`;
            }
        }
    }

    // --- Update UI & Log ---
    if (operationLogMessage) {
        const logEntry = `Step: ${stepDescription}`;
        logElement.textContent = logEntry + '\n\n' + formatMatrix(A) + '\n---\n' + logElement.textContent;
    }
    
    if (eliminationState.currentPhase !== 'FIND_PIVOT' && eliminationState.pivotRow < rows) {
        highlights[`${eliminationState.pivotRow},${eliminationState.pivotCol}`] = 'highlight-pivot';
    }

    statusElement.textContent = `Current Pivot: R${eliminationState.pivotRow + 1}, C${eliminationState.pivotCol + 1} | Phase: ${eliminationState.currentPhase}`;
    
    renderMatrix(containerId, A, false, highlights);
    document.getElementById('output').textContent = stepDescription;
}

// --- GEMINI API INTEGRATION ---

async function callGeminiApi(systemPrompt, userQuery, boxId, maxRetries = 5) {
    const box = document.getElementById(boxId);
    
    box.innerHTML = `<div class="loading-dots"><div class="dot"></div><div class="dot"></div><div class="dot"></div></div>`;

    // CORRECTION: Simple, robust payload structure to fix 400 Bad Request
    const payload = {
        contents: [
            // System instruction goes here
            { role: "user", parts: [{ text: systemPrompt + "\n\nUser Query: " + userQuery }] }
        ]
    };
    
    for (let attempt = 0; attempt < maxRetries; attempt++) {
        try {
            const response = await fetch(API_URL + API_KEY, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            // Handle non-200 status codes
            if (response.status !== 200) {
                const errorBody = await response.json();
                console.error("Gemini API Status Error:", response.status, errorBody);
                return `API Error ${response.status}: Failed to process request. Check console for details.`;
            }

            const result = await response.json();
            const text = result.candidates?.[0]?.content?.parts?.[0]?.text || "Sorry, I couldn't generate an explanation. Please try again.";
            
            return text;

        } catch (error) {
            console.error(`Gemini API Fetch Error (Attempt ${attempt + 1}):`, error);
        }
    }
    return "The connection to the explanation service failed after multiple retries. Check the console for details.";
}

function showExplanation(explanationText, boxId = 'geminiExplanationBox') {
    const box = document.getElementById(boxId);
    box.innerHTML = `<strong>🤖 Gemini Explainer:</strong><br>${explanationText}`;
}

async function explainMultiplicationResult() {
    const A = getMatrix('A');
    const B = getMatrix('B');

    const systemPrompt = "You are an expert linear algebra tutor. Provide a concise, friendly explanation suitable for a high school student.";
    const userQuery = `Explain the concept of matrix multiplication (A x B). Why must A's columns match B's rows? Show the calculation for the result element in the first row, last column.
    Matrix A: ${formatMatrix(A)}
    Matrix B: ${formatMatrix(B)}`;
    
    const explanation = await callGeminiApi(systemPrompt, userQuery, 'geminiExplanationBox');
    showExplanation(explanation);
}

async function explainRREF() {
    const currentMatrix = formatMatrix(getMatrix('A'));
    const systemPrompt = "You are an expert linear algebra tutor. Provide a concise, friendly explanation suitable for a high school student.";
    const userQuery = `Explain what the Reduced Row Echelon Form (RREF) is, the rules for leading 1s and zero columns, and why it's the final form for solving systems of linear equations. Current Matrix A for reference:\n${currentMatrix}`;
    
    const explanation = await callGeminiApi(systemPrompt, userQuery, 'geminiExplanationBox');
    showExplanation(explanation);
}

async function explainLastOperation() {
    if (lastOperation.name === 'Initialization') {
        showExplanation("Please perform a manual row operation (Swap, Scale, or Add Scaled Row) first before asking for a step explanation!");
        return;
    }

    const currentMatrix = getMatrix('A');
    const previousMatrix = lastOperation.matrix;
    
    const systemPrompt = "You are an expert linear algebra tutor. Provide a concise, friendly explanation suitable for a high school student.";
    const userQuery = `Explain the purpose and effect of the operation '${lastOperation.name}' on a matrix. Why would a user choose to perform this particular Elementary Row Operation in the context of Gaussian or Gauss-Jordan elimination?
    The matrix state *before* this operation was:\n${formatMatrix(previousMatrix)}\nThe matrix state *after* this operation is:\n${formatMatrix(currentMatrix)}`;
    
    const explanation = await callGeminiApi(systemPrompt, userQuery, 'geminiExplanationBox');
    showExplanation(explanation);
}

async function explainEliminationStep(mode) {
    const logElement = document.getElementById(mode === 'gaussian' ? 'gaussianLog' : 'jordanLog');
    const logs = logElement.textContent.split('\n---\n');
    const lastLogEntry = logs.length > 1 ? logs[0] : (logs[0].includes("Step:") ? logs[0] : null);

    if (!lastLogEntry || lastLogEntry.includes("Starting elimination")) {
        showExplanation("Please take a step first before asking for an explanation!", 'geminiExplanationBox');
        return;
    }

    const operation = lastLogEntry.split('\n')[0].replace("Step: ", "");

    const matrixLines = lastLogEntry.split('\n').slice(2);
    const matrixText = matrixLines.filter(line => line.startsWith('[')).join('\n');
    
    const systemPrompt = "You are an expert linear algebra tutor. Focus only on the step provided and its immediate purpose in the elimination algorithm (finding pivot, normalizing, or eliminating entries).";
    const userQuery = `Explain the row operation: '${operation}'. Why was this step necessary at this point in the ${mode === 'gaussian' ? 'Gaussian Elimination (to REF)' : 'Gauss-Jordan Elimination (to RREF)'} process?
    The matrix state immediately after this operation was:\n${matrixText}`;

    const explanation = await callGeminiApi(systemPrompt, userQuery, mode === 'gaussian' ? 'gaussianExplanation' : 'jordanExplanation');
    
    const boxId = mode === 'gaussian' ? 'gaussianExplanation' : 'jordanExplanation';
    showExplanation(explanation, boxId);
    document.getElementById(boxId).classList.remove('hidden');
}

async function askGemini() {
    const questionBox = document.getElementById('questionBox');
    const userQuery = questionBox.value;
    
    if (!userQuery) {
        showExplanation("Please type your question into the box before clicking 'Send Question'.", 'geminiExplanationBox');
        return;
    }
    
    questionBox.value = ''; 
    
    const currentMatrix = getMatrix('A');
    const systemPrompt = "You are a knowledgeable and helpful linear algebra assistant. Answer the user's question clearly and concisely.";
    const queryWithContext = `User's Question: "${userQuery}". You can reference the current state of their matrix (Matrix A) in your answer if relevant. Current Matrix A:\n${formatMatrix(currentMatrix)}`;
    
    const explanation = await callGeminiApi(systemPrompt, queryWithContext, 'geminiExplanationBox');
    showExplanation(explanation);
}