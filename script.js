// State variables
let currentInput = '0';
let expressionArr = [];
let memory = 0;
let isDarkTheme = true;
let isScientific = false;
let isDegree = true;
let history = [];
let evaluated = false;

// DOM Elements
const displayResult = document.getElementById('result');
const displayExpression = document.getElementById('expression');
const memIndicator = document.getElementById('memory-indicator');
const historyList = document.getElementById('history-list');
const scientificKeys = document.getElementById('scientific-keys');
const toggleScientificBtn = document.getElementById('toggle-scientific');
const toggleAngleBtn = document.getElementById('toggle-angle');

// Vibrate helper (mobile)
const vibrate = () => {
    if (navigator.vibrate) navigator.vibrate(20);
};

// Initialization
function init() {
    loadSettings();
    loadHistory();
    updateDisplay();
    attachEventListeners();
}

function loadSettings() {
    const theme = localStorage.getItem('calc_theme');
    if (theme === 'light') toggleTheme(false);

    const mem = localStorage.getItem('calc_memory');
    if (mem) {
        memory = parseFloat(mem);
        if (memory !== 0) memIndicator.classList.remove('hidden');
    }
}

function toggleTheme(manualToggle = true) {
    if (manualToggle) {
        isDarkTheme = !isDarkTheme;
    } else {
        isDarkTheme = localStorage.getItem('calc_theme') !== 'light';
    }
    
    document.body.className = isDarkTheme ? 'dark-theme' : 'light-theme';
    const themeBtn = document.getElementById('btn-theme');
    themeBtn.innerHTML = isDarkTheme ? '<i class="fa-solid fa-sun"></i>' : '<i class="fa-solid fa-moon"></i>';
    localStorage.setItem('calc_theme', isDarkTheme ? 'dark' : 'light');
}

// Display formatting
function formatNumber(numStr) {
    if (numStr === 'Error' || numStr === 'Infinity' || numStr === '-Infinity' || numStr === 'NaN') return numStr;
    const parts = numStr.toString().split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
}

function updateDisplay() {
    displayResult.textContent = formatNumber(currentInput);
    displayExpression.textContent = expressionArr.join(' ');
    // Handle very long expressions/results overflow gracefully via CSS (word-break)
}

// History
function saveHistory() {
    localStorage.setItem('calc_history', JSON.stringify(history));
}

function loadHistory() {
    const saved = localStorage.getItem('calc_history');
    if (saved) {
        history = JSON.parse(saved);
        renderHistory();
    }
}

function addToHistory(expr, res) {
    const item = {
        expression: expr.join(' '),
        result: res,
        time: new Date().toLocaleTimeString()
    };
    history.unshift(item);
    if (history.length > 50) history.pop(); // Keep last 50
    saveHistory();
    renderHistory();
}

function renderHistory() {
    historyList.innerHTML = '';
    history.forEach(item => {
        const div = document.createElement('div');
        div.className = 'history-item';
        div.innerHTML = `
            <div class="hist-time">${item.time}</div>
            <div class="hist-expr">${item.expression} =</div>
            <div class="hist-res">${formatNumber(item.result)}</div>
        `;
        div.onclick = () => {
            currentInput = item.result.toString();
            expressionArr = [];
            evaluated = true;
            updateDisplay();
        };
        historyList.appendChild(div);
    });
}

function clearHistory() {
    history = [];
    saveHistory();
    renderHistory();
}

// Math Parser & Evaluator (Safe without eval)
function evaluateExpression() {
    if (expressionArr.length === 0 && currentInput === '0') return;
    
    // Auto-close parentheses and append current input if applicable
    let exprToEval = [...expressionArr];
    if (currentInput !== '') {
        exprToEval.push(currentInput);
    }

    try {
        let result = calculate(exprToEval);
        
        // Handle floating point precision
        if (typeof result === 'number') {
            result = parseFloat(result.toFixed(10)).toString();
        }

        if (result === 'NaN' || result === 'Infinity' || result === '-Infinity') {
            currentInput = 'Error';
        } else {
            addToHistory(exprToEval, result);
            currentInput = result;
        }
        
    } catch (e) {
        currentInput = 'Error';
    }
    
    expressionArr = [];
    evaluated = true;
    updateDisplay();
}

// Custom parser to safely evaluate math
function calculate(tokens) {
    // 1. Resolve scientific functions and constants
    const resolvedTokens = [];
    for (let i = 0; i < tokens.length; i++) {
        let t = tokens[i];
        if (t === 'π') t = Math.PI.toString();
        else if (t === 'e') t = Math.E.toString();
        resolvedTokens.push(t);
    }

    // Since parsing a full tokenized string with scientific functions and parentheses requires a complex Shunting Yard,
    // and eval is strictly forbidden, we'll implement a basic custom evaluator.
    // To simplify for this scope while keeping it robust, we will convert to RPN.

    // Helper: precedence
    const precedence = { '+': 1, '-': 1, '×': 2, '÷': 2, '^': 3, '%': 2 };
    const rightAssoc = { '^': true };

    let output = [];
    let operators = [];

    const isNum = (val) => !isNaN(parseFloat(val)) && isFinite(val);

    for (let i = 0; i < resolvedTokens.length; i++) {
        let token = resolvedTokens[i];
        
        if (isNum(token)) {
            output.push(parseFloat(token));
        } else if (token in precedence) {
            while (operators.length > 0 && 
                   operators[operators.length - 1] !== '(' &&
                   (precedence[operators[operators.length - 1]] > precedence[token] || 
                   (precedence[operators[operators.length - 1]] === precedence[token] && !rightAssoc[token]))) {
                output.push(operators.pop());
            }
            operators.push(token);
        } else if (token === '(') {
            operators.push(token);
        } else if (token === ')') {
            while (operators.length > 0 && operators[operators.length - 1] !== '(') {
                output.push(operators.pop());
            }
            if (operators.length > 0 && operators[operators.length - 1] === '(') {
                operators.pop(); // Pop '('
            }
            // Check if there's a function before '('
            if (operators.length > 0 && !precedence[operators[operators.length-1]] && operators[operators.length-1] !== '(') {
                output.push(operators.pop());
            }
        } else {
            // Functions (sin, cos, log, etc)
            operators.push(token);
        }
    }

    while (operators.length > 0) {
        output.push(operators.pop());
    }

    // Evaluate RPN
    let stack = [];
    for (let i = 0; i < output.length; i++) {
        let token = output[i];
        if (typeof token === 'number') {
            stack.push(token);
        } else {
            if (token in precedence) {
                if (stack.length < 2) throw "Invalid";
                let b = stack.pop();
                let a = stack.pop();
                let res;
                switch (token) {
                    case '+': res = a + b; break;
                    case '-': res = a - b; break;
                    case '×': res = a * b; break;
                    case '÷': 
                        if (b === 0) throw "DivByZero";
                        res = a / b; break;
                    case '^': res = Math.pow(a, b); break;
                    case '%': res = a * (b / 100); break;
                }
                stack.push(res);
            } else {
                // Unary functions
                if (stack.length < 1) throw "Invalid";
                let a = stack.pop();
                let res;
                let angle = isDegree ? a * (Math.PI / 180) : a;
                switch (token) {
                    case 'sin': res = Math.sin(angle); break;
                    case 'cos': res = Math.cos(angle); break;
                    case 'tan': res = Math.tan(angle); break;
                    case 'asin': res = isDegree ? Math.asin(a) * (180 / Math.PI) : Math.asin(a); break;
                    case 'acos': res = isDegree ? Math.acos(a) * (180 / Math.PI) : Math.acos(a); break;
                    case 'atan': res = isDegree ? Math.atan(a) * (180 / Math.PI) : Math.atan(a); break;
                    case 'log': res = Math.log10(a); break;
                    case 'ln': res = Math.log(a); break;
                    case 'sqrt': if(a<0) throw "Invalid"; res = Math.sqrt(a); break;
                    case 'sqr': res = Math.pow(a, 2); break;
                    case 'cube': res = Math.pow(a, 3); break;
                    case 'inv': if(a===0) throw "DivZero"; res = 1 / a; break;
                    case 'fact': res = factorial(a); break;
                }
                stack.push(res);
            }
        }
    }

    if (stack.length !== 1) throw "Invalid";
    return stack[0];
}

function factorial(n) {
    if (n < 0 || !Number.isInteger(n)) throw "Invalid";
    if (n === 0 || n === 1) return 1;
    let res = 1;
    for (let i = 2; i <= n; i++) res *= i;
    return res;
}

// Input Handling
function handleNumber(num) {
    if (evaluated) {
        currentInput = num === '.' ? '0.' : num;
        evaluated = false;
    } else {
        if (currentInput === '0' && num !== '.') {
            currentInput = num;
        } else if (currentInput === 'Error') {
            currentInput = num === '.' ? '0.' : num;
        } else {
            if (num === '.' && currentInput.includes('.')) return;
            currentInput += num;
        }
    }
    updateDisplay();
}

function handleOperator(op) {
    if (currentInput === 'Error') return;
    
    if (evaluated) {
        expressionArr = [currentInput, op];
        currentInput = '';
        evaluated = false;
    } else {
        if (currentInput === '' && expressionArr.length > 0) {
            // Change last operator
            let last = expressionArr[expressionArr.length - 1];
            if (['+', '-', '×', '÷', '^', '%'].includes(last)) {
                expressionArr[expressionArr.length - 1] = op;
            }
        } else {
            expressionArr.push(currentInput, op);
            currentInput = '';
        }
    }
    updateDisplay();
}

function handleAction(action) {
    switch (action) {
        case 'clear':
            currentInput = '0';
            expressionArr = [];
            evaluated = false;
            break;
        case 'delete':
            if (evaluated || currentInput === 'Error') {
                currentInput = '0';
                evaluated = false;
            } else {
                currentInput = currentInput.slice(0, -1);
                if (currentInput === '' || currentInput === '-') currentInput = '0';
            }
            break;
        case 'sign':
            if (currentInput !== '0' && currentInput !== 'Error') {
                if (currentInput.startsWith('-')) {
                    currentInput = currentInput.substring(1);
                } else {
                    currentInput = '-' + currentInput;
                }
            }
            break;
        case 'percent':
            handleOperator('%');
            break;
        case 'calculate':
            evaluateExpression();
            break;
    }
    updateDisplay();
}

function handleScientific(func) {
    if (currentInput === 'Error') return;
    
    // Immediate calculation functions
    const immediate = ['sqrt', 'sqr', 'cube', 'inv', 'fact'];
    
    if (immediate.includes(func)) {
        if (currentInput !== '') {
            expressionArr.push(func, '(', currentInput, ')');
            evaluateExpression();
        }
    } else if (func === 'pi') {
        currentInput = Math.PI.toString();
        evaluated = true;
    } else if (func === 'e') {
        currentInput = Math.E.toString();
        evaluated = true;
    } else if (func === '(' || func === ')') {
        if (func === '(') {
            if (currentInput !== '' && currentInput !== '0') {
                expressionArr.push(currentInput, '×', '(');
                currentInput = '';
            } else {
                expressionArr.push('(');
            }
        } else {
            if (currentInput !== '') expressionArr.push(currentInput);
            expressionArr.push(')');
            currentInput = '';
        }
    } else if (func === 'pow') {
        handleOperator('^');
    } else {
        // sin, cos, etc
        expressionArr.push(func, '(');
        if(currentInput !== '0' && currentInput !== '') {
            expressionArr.push(currentInput);
            currentInput = '';
        }
    }
    updateDisplay();
}

function handleMemory(action) {
    let val = parseFloat(currentInput);
    if (isNaN(val)) return;

    switch (action) {
        case 'MC':
            memory = 0;
            memIndicator.classList.add('hidden');
            break;
        case 'MR':
            currentInput = memory.toString();
            evaluated = true;
            break;
        case 'M+':
            memory += val;
            memIndicator.classList.remove('hidden');
            evaluated = true;
            break;
        case 'M-':
            memory -= val;
            memIndicator.classList.remove('hidden');
            evaluated = true;
            break;
        case 'MS':
            memory = val;
            memIndicator.classList.remove('hidden');
            evaluated = true;
            break;
    }
    localStorage.setItem('calc_memory', memory.toString());
    updateDisplay();
}

// Event Listeners Setup
function attachEventListeners() {
    // Keypad Clicks
    document.querySelectorAll('.num-btn').forEach(btn => {
        btn.addEventListener('click', (e) => { vibrate(); handleNumber(e.target.dataset.num); });
    });
    
    document.querySelectorAll('.op-btn').forEach(btn => {
        btn.addEventListener('click', (e) => { vibrate(); handleOperator(e.target.dataset.op); });
    });

    document.querySelectorAll('.action-btn').forEach(btn => {
        btn.addEventListener('click', (e) => { vibrate(); handleAction(e.target.dataset.action); });
    });

    document.querySelector('.eq-btn').addEventListener('click', () => { vibrate(); handleAction('calculate'); });

    document.querySelectorAll('.sci-btn').forEach(btn => {
        btn.addEventListener('click', (e) => { vibrate(); handleScientific(e.target.dataset.sci); });
    });

    document.querySelectorAll('.mem-btn').forEach(btn => {
        btn.addEventListener('click', (e) => { vibrate(); handleMemory(e.target.dataset.mem); });
    });

    // Top Controls
    document.getElementById('btn-theme').addEventListener('click', () => toggleTheme(true));
    
    document.getElementById('btn-clear-history').addEventListener('click', clearHistory);

    toggleScientificBtn.addEventListener('click', () => {
        isScientific = !isScientific;
        scientificKeys.classList.toggle('hidden');
        toggleAngleBtn.classList.toggle('hidden');
        toggleScientificBtn.classList.toggle('active');
    });

    toggleAngleBtn.addEventListener('click', () => {
        isDegree = !isDegree;
        toggleAngleBtn.textContent = isDegree ? 'DEG' : 'RAD';
    });

    // Modals
    const modalShortcuts = document.getElementById('modal-shortcuts');
    const modalAbout = document.getElementById('modal-about');

    document.getElementById('btn-shortcuts').addEventListener('click', () => modalShortcuts.classList.remove('hidden'));
    document.getElementById('btn-about').addEventListener('click', () => modalAbout.classList.remove('hidden'));

    document.querySelectorAll('.btn-close').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.target.closest('.modal-overlay').classList.add('hidden');
        });
    });

    // Keyboard support
    window.addEventListener('keydown', handleKeyboard);

    // Copy Result
    document.getElementById('btn-copy')?.addEventListener('click', () => {
        navigator.clipboard.writeText(currentInput).then(() => {
            const btn = document.getElementById('btn-copy');
            const originalHTML = btn.innerHTML;
            btn.innerHTML = '<i class="fa-solid fa-check"></i> Copied';
            setTimeout(() => { btn.innerHTML = originalHTML; }, 2000);
        });
    });
}

function handleKeyboard(e) {
    if (e.key >= '0' && e.key <= '9' || e.key === '.') handleNumber(e.key);
    else if (e.key === '+' || e.key === '-') handleOperator(e.key);
    else if (e.key === '*' || e.key === 'x') handleOperator('×');
    else if (e.key === '/') handleOperator('÷');
    else if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); handleAction('calculate'); }
    else if (e.key === 'Backspace') handleAction('delete');
    else if (e.key === 'Escape') handleAction('clear');
    else if (e.key === '(' || e.key === ')') handleScientific(e.key);
    else if (e.key === '^') handleScientific('pow');
    else if (e.key === '!') handleScientific('fact');
    else if (e.key.toLowerCase() === 'p') handleScientific('pi');
    else if (e.key.toLowerCase() === 'e') handleScientific('e');
}

// Start
init();
