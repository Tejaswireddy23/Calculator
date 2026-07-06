const expressionDisplay = document.getElementById("expressionDisplay");
const resultDisplay = document.getElementById("resultDisplay");
const statusMessage = document.getElementById("statusMessage");
const calculatorCard = document.querySelector(".calculator-card");
const historyPanel = document.getElementById("historyPanel");
const historyList = document.getElementById("historyList");
const emptyHistory = document.getElementById("emptyHistory");
const themeToggle = document.getElementById("themeToggle");
const historyToggle = document.getElementById("historyToggle");
const modeToggle = document.getElementById("modeToggle");
const copyResult = document.getElementById("copyResult");
const clearHistoryButton = document.getElementById("clearHistory");

const HISTORY_KEY = "glasscalc-history";
const THEME_KEY = "glasscalc-theme";
const MEMORY_KEY = "glasscalc-memory";
const MAX_HISTORY = 30;

let expression = "";
let lastResult = "0";
let hasResult = false;
let justCalculated = false;
let memory = Number(localStorage.getItem(MEMORY_KEY) || 0);
let history = loadHistory();

const functions = new Set(["sin", "cos", "tan", "log", "ln", "sqrt"]);
const constants = { "π": Math.PI, e: Math.E };

// Operator metadata drives the shunting-yard parser and keeps evaluation away from eval().
const operators = {
  "+": { precedence: 2, associativity: "left", args: 2, fn: (a, b) => a + b },
  "-": { precedence: 2, associativity: "left", args: 2, fn: (a, b) => a - b },
  "*": { precedence: 3, associativity: "left", args: 2, fn: (a, b) => a * b },
  "/": {
    precedence: 3,
    associativity: "left",
    args: 2,
    fn: (a, b) => {
      if (b === 0) throw new Error("Cannot divide by zero");
      return a / b;
    }
  },
  "^": { precedence: 4, associativity: "right", args: 2, fn: (a, b) => Math.pow(a, b) },
  "u-": { precedence: 5, associativity: "right", args: 1, fn: (a) => -a },
  "!": { precedence: 6, associativity: "left", args: 1, postfix: true, fn: factorial }
};

initialise();

function initialise() {
  const savedTheme = localStorage.getItem(THEME_KEY);
  if (savedTheme === "light") document.body.classList.add("light");
  updateThemeButton();
  renderHistory();
  updateDisplay();

  document.querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", createRipple);
  });

  document.getElementById("calculatorKeys").addEventListener("click", handleButtonClick);
  document.querySelector(".memory-row").addEventListener("click", handleButtonClick);
  document.addEventListener("keydown", handleKeyboard);

  themeToggle.addEventListener("click", toggleTheme);
  historyToggle.addEventListener("click", toggleHistory);
  modeToggle.addEventListener("click", toggleScientificMode);
  copyResult.addEventListener("click", copyCurrentResult);
  clearHistoryButton.addEventListener("click", clearHistory);
}

function handleButtonClick(event) {
  const button = event.target.closest("button");
  if (!button) return;

  const token = button.dataset.token;
  const action = button.dataset.action;
  if (token) appendToken(token);
  if (action) runAction(action);
}

function handleKeyboard(event) {
  const keyMap = {
    Enter: "equals",
    "=": "equals",
    Backspace: "delete",
    Escape: "clear",
    "*": "×",
    "/": "÷",
    "-": "−"
  };

  if (/^[0-9.]$/.test(event.key) || ["+", "(", ")", "^", "%"].includes(event.key)) {
    event.preventDefault();
    event.key === "%" ? runAction("percent") : appendToken(event.key);
    return;
  }

  if (["*", "/", "-"].includes(event.key)) {
    event.preventDefault();
    appendToken(keyMap[event.key]);
    return;
  }

  if (keyMap[event.key]) {
    event.preventDefault();
    const mapped = keyMap[event.key];
    mapped.length === 1 ? appendToken(mapped) : runAction(mapped);
  }
}

function appendToken(rawToken) {
  clearStatus();
  const token = normaliseToken(rawToken);

  if (justCalculated) {
    if (isOperator(token)) {
      expression = String(parseDisplayedNumber(lastResult));
    } else {
      expression = "";
      hasResult = false;
    }
    justCalculated = false;
  }

  const last = expression.slice(-1);

  if (functions.has(token.replace("(", ""))) {
    expression += needsMultiplicationBefore(token) ? `*${token}` : token;
    return updateDisplay();
  }

  if (token in constants) {
    expression += needsMultiplicationBefore(token) ? `*${token}` : token;
    return updateDisplay();
  }

  if (token === ".") {
    appendDecimal();
    return updateDisplay();
  }

  if (isOperator(token)) {
    appendOperator(token, last);
    return updateDisplay();
  }

  if (token === "(") {
    expression += needsMultiplicationBefore(token) ? "*(" : "(";
    return updateDisplay();
  }

  if (token === ")") {
    if (canCloseParenthesis()) expression += ")";
    return updateDisplay();
  }

  if (/^\d$/.test(token)) {
    expression += needsMultiplicationBefore(token) ? `*${token}` : token;
    return updateDisplay();
  }
}

function runAction(action) {
  clearStatus();
  if (!["equals", "memory-clear", "memory-recall", "memory-add", "memory-subtract", "memory-store"].includes(action)) {
    justCalculated = false;
  }
  const actionMap = {
    clear: clearAll,
    delete: deleteLast,
    equals: calculate,
    percent: applyPercent,
    "plus-minus": toggleSign,
    "power-two": () => wrapLastValue("^2"),
    "power-three": () => wrapLastValue("^3"),
    factorial: () => wrapLastValue("!"),
    random: insertRandom,
    "memory-clear": clearMemory,
    "memory-recall": recallMemory,
    "memory-add": () => updateMemory(1),
    "memory-subtract": () => updateMemory(-1),
    "memory-store": storeMemory
  };
  actionMap[action]?.();
}

function appendDecimal() {
  const current = getLastNumber();
  if (!current || /[+\-*/^(]$/.test(expression)) {
    expression += "0.";
  } else if (!current.includes(".")) {
    expression += ".";
  }
}

function appendOperator(token, last) {
  if (!expression && token === "-") {
    expression = "-";
    return;
  }

  if (!expression) return;

  if (isOperator(normaliseToken(last))) {
    expression = token === "-" ? expression + token : expression.slice(0, -1) + token;
    return;
  }

  if (last === "(" && token === "-") {
    expression += "-";
    return;
  }

  if (last !== ".") expression += token;
}

function calculate() {
  if (!expression) return;

  try {
    const value = evaluateExpression(expression);
    if (!Number.isFinite(value)) throw new Error("Invalid calculation");
    const formatted = formatNumber(value);
    const displayExpression = toDisplayExpression(expression);
    lastResult = formatted;
    hasResult = true;
    justCalculated = true;
    addHistory(displayExpression, formatted);
    expression = String(trimFloat(value));
    updateDisplay(displayExpression, formatted);
  } catch (error) {
    showError(error.message || "Invalid expression");
  }
}

function evaluateExpression(input) {
  const tokens = tokenize(input);
  const rpn = toRpn(tokens);
  return evaluateRpn(rpn);
}

// Split a display expression into safe, known tokens only.
function tokenize(input) {
  const tokens = [];
  let index = 0;

  while (index < input.length) {
    const char = input[index];
    if (char === " ") {
      index += 1;
      continue;
    }

    if (/\d|\./.test(char)) {
      let number = char;
      index += 1;
      while (index < input.length && /[\d.]/.test(input[index])) {
        number += input[index];
        index += 1;
      }
      if ((number.match(/\./g) || []).length > 1) throw new Error("Invalid decimal number");
      tokens.push({ type: "number", value: Number(number) });
      continue;
    }

    const word = input.slice(index).match(/^(sin|cos|tan|log|ln|sqrt)/);
    if (word) {
      tokens.push({ type: "function", value: word[0] });
      index += word[0].length;
      continue;
    }

    if (char in constants) {
      tokens.push({ type: "number", value: constants[char] });
      index += 1;
      continue;
    }

    if ("+-*/^!()".includes(char)) {
      tokens.push({ type: char === "(" || char === ")" ? "paren" : "operator", value: char });
      index += 1;
      continue;
    }

    throw new Error("Unsupported input");
  }

  return tokens;
}

function toRpn(tokens) {
  const output = [];
  const stack = [];
  let previous = null;

  tokens.forEach((token) => {
    if (token.type === "number") {
      output.push(token);
    } else if (token.type === "function") {
      stack.push(token);
    } else if (token.type === "operator") {
      const value = token.value === "-" && (!previous || previous.type === "operator" || previous.value === "(") ? "u-" : token.value;
      const current = operators[value];
      while (stack.length) {
        const top = stack[stack.length - 1];
        const topOperator = operators[top.value];
        if (!topOperator) break;
        const shouldPop = current.associativity === "left"
          ? current.precedence <= topOperator.precedence
          : current.precedence < topOperator.precedence;
        if (!shouldPop) break;
        output.push(stack.pop());
      }
      stack.push({ type: "operator", value });
    } else if (token.value === "(") {
      stack.push(token);
    } else if (token.value === ")") {
      while (stack.length && stack[stack.length - 1].value !== "(") output.push(stack.pop());
      if (!stack.length) throw new Error("Mismatched parentheses");
      stack.pop();
      if (stack.length && stack[stack.length - 1].type === "function") output.push(stack.pop());
    }
    previous = token;
  });

  while (stack.length) {
    const item = stack.pop();
    if (item.value === "(" || item.value === ")") throw new Error("Mismatched parentheses");
    output.push(item);
  }

  return output;
}

function evaluateRpn(tokens) {
  const stack = [];

  tokens.forEach((token) => {
    if (token.type === "number") {
      stack.push(token.value);
      return;
    }

    if (token.type === "function") {
      const value = stack.pop();
      if (value === undefined) throw new Error("Missing function value");
      stack.push(runFunction(token.value, value));
      return;
    }

    const operator = operators[token.value];
    if (!operator) throw new Error("Unknown operator");
    if (stack.length < operator.args) throw new Error("Incomplete expression");
    const args = stack.splice(-operator.args);
    stack.push(operator.fn(...args));
  });

  if (stack.length !== 1) throw new Error("Invalid expression");
  return stack[0];
}

function runFunction(name, value) {
  if (name === "sqrt" && value < 0) throw new Error("Square root needs a non-negative value");
  if ((name === "log" || name === "ln") && value <= 0) throw new Error("Log needs a positive value");
  const fn = {
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    log: Math.log10,
    ln: Math.log,
    sqrt: Math.sqrt
  }[name];
  return fn(value);
}

function factorial(value) {
  if (!Number.isInteger(value) || value < 0 || value > 170) {
    throw new Error("Factorial needs an integer from 0 to 170");
  }
  let total = 1;
  for (let i = 2; i <= value; i += 1) total *= i;
  return total;
}

function applyPercent() {
  if (!expression) return;
  wrapLastValue("/100");
}

function toggleSign() {
  if (!expression) {
    expression = "-";
  } else {
    const range = findLastValueRange();
    if (!range) return;
    const value = expression.slice(range.start, range.end);
    expression = expression.slice(0, range.start) + `(-${value})` + expression.slice(range.end);
  }
  updateDisplay();
}

function wrapLastValue(suffix) {
  const range = findLastValueRange();
  if (!range) return;
  const value = expression.slice(range.start, range.end);
  expression = expression.slice(0, range.start) + `(${value})${suffix}` + expression.slice(range.end);
  updateDisplay();
}

function insertRandom() {
  const value = trimFloat(Math.random());
  expression += needsMultiplicationBefore(String(value)) ? `*${value}` : String(value);
  updateDisplay();
}

function findLastValueRange() {
  if (!expression) return null;
  let end = expression.length;
  let start = end - 1;

  if (expression[end - 1] === ")") {
    let depth = 0;
    for (; start >= 0; start -= 1) {
      if (expression[start] === ")") depth += 1;
      if (expression[start] === "(") depth -= 1;
      if (depth === 0) break;
    }
    return start >= 0 ? { start, end } : null;
  }

  while (start >= 0 && /[\d.πe]/.test(expression[start])) start -= 1;
  start += 1;
  return start < end ? { start, end } : null;
}

function clearAll() {
  expression = "";
  lastResult = "0";
  hasResult = false;
  justCalculated = false;
  updateDisplay();
}

function deleteLast() {
  expression = expression.slice(0, -1);
  updateDisplay();
}

function clearMemory() {
  memory = 0;
  localStorage.setItem(MEMORY_KEY, "0");
  showStatus("Memory cleared");
}

function recallMemory() {
  const value = String(trimFloat(memory));
  if (justCalculated) {
    expression = "";
    hasResult = false;
    justCalculated = false;
  }
  expression += needsMultiplicationBefore(value) ? `*${value}` : value;
  updateDisplay();
}

function storeMemory() {
  memory = parseDisplayedNumber(lastResult);
  localStorage.setItem(MEMORY_KEY, String(memory));
  showStatus("Stored in memory");
}

function updateMemory(direction) {
  memory += parseDisplayedNumber(lastResult) * direction;
  localStorage.setItem(MEMORY_KEY, String(memory));
  showStatus("Memory updated");
}

async function copyCurrentResult() {
  try {
    await navigator.clipboard.writeText(resultDisplay.textContent);
    showStatus("Copied");
  } catch {
    showError("Copy unavailable");
  }
}

function toggleTheme() {
  document.body.classList.toggle("light");
  localStorage.setItem(THEME_KEY, document.body.classList.contains("light") ? "light" : "dark");
  updateThemeButton();
}

function toggleHistory() {
  historyPanel.classList.toggle("open");
  const isOpen = historyPanel.classList.contains("open");
  historyToggle.setAttribute("aria-expanded", String(isOpen));
}

function toggleScientificMode() {
  calculatorCard.classList.toggle("scientific");
  const isScientific = calculatorCard.classList.contains("scientific");
  modeToggle.setAttribute("aria-pressed", String(isScientific));
}

function addHistory(source, result) {
  history = [{ expression: source, result, time: Date.now() }, ...history].slice(0, MAX_HISTORY);
  saveHistory();
  renderHistory();
}

function renderHistory() {
  historyList.innerHTML = "";
  emptyHistory.hidden = history.length > 0;

  history.forEach((item) => {
    const row = document.createElement("li");
    const button = document.createElement("button");
    const expressionText = document.createElement("span");
    const resultText = document.createElement("span");

    button.type = "button";
    button.className = "history-item";
    button.setAttribute("aria-label", `Use result ${item.result}`);
    expressionText.className = "history-expression";
    resultText.className = "history-result";
    expressionText.textContent = item.expression;
    resultText.textContent = item.result;

    button.append(expressionText, resultText);
    button.addEventListener("click", () => {
      expression = item.result.replace(/,/g, "");
      lastResult = item.result;
      updateDisplay();
    });
    row.appendChild(button);
    historyList.appendChild(row);
  });
}

function clearHistory() {
  history = [];
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    showError("Could not clear saved history");
  }
  renderHistory();
}

function saveHistory() {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch {
    showError("Could not save history");
  }
}

function loadHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function updateDisplay(expressionOverride, resultOverride) {
  expressionDisplay.textContent = expressionOverride || toDisplayExpression(expression) || "0";
  resultDisplay.textContent = resultOverride || (hasResult ? lastResult : "0");
  resultDisplay.classList.toggle("compact", resultDisplay.textContent.length > 13);
}

function showError(message) {
  statusMessage.textContent = message;
  resultDisplay.textContent = "Error";
  resultDisplay.classList.remove("compact");
}

function showStatus(message) {
  statusMessage.textContent = message;
}

function clearStatus() {
  statusMessage.textContent = "";
}

function updateThemeButton() {
  const isLight = document.body.classList.contains("light");
  themeToggle.textContent = isLight ? "☀" : "☾";
  themeToggle.setAttribute("aria-label", isLight ? "Switch to dark theme" : "Switch to light theme");
}

function createRipple(event) {
  const button = event.currentTarget;
  const rect = button.getBoundingClientRect();
  const ripple = document.createElement("span");
  const size = Math.max(rect.width, rect.height);
  ripple.className = "ripple";
  ripple.style.width = `${size}px`;
  ripple.style.height = `${size}px`;
  ripple.style.left = `${event.clientX - rect.left}px`;
  ripple.style.top = `${event.clientY - rect.top}px`;
  button.appendChild(ripple);
  ripple.addEventListener("animationend", () => ripple.remove());
}

function normaliseToken(token) {
  return token.replace("×", "*").replace("÷", "/").replace("−", "-");
}

function toDisplayExpression(value) {
  return value
    .replace(/\*/g, "×")
    .replace(/\//g, "÷")
    .replace(/-/g, "−")
    .replace(/sqrt/g, "√")
    .replace(/\^2/g, "²")
    .replace(/\^3/g, "³");
}

function isOperator(token) {
  return ["+", "-", "*", "/", "^"].includes(token);
}

function needsMultiplicationBefore(token) {
  if (!expression) return false;
  const last = expression.slice(-1);
  const nextIsGroupedValue = token === "(" || token in constants || functions.has(token.replace("(", ""));
  const nextContinuesNumber = /^\d$/.test(token) && /[\d.]$/.test(last);
  if (nextContinuesNumber) return false;
  return nextIsGroupedValue && /[\d.)πe!]$/.test(last);
}

function canCloseParenthesis() {
  const opens = (expression.match(/\(/g) || []).length;
  const closes = (expression.match(/\)/g) || []).length;
  return opens > closes && !/[+\-*/^(]$/.test(expression);
}

function getLastNumber() {
  return expression.match(/(\d+\.?\d*|\.\d+)$/)?.[0] || "";
}

function formatNumber(value) {
  const clean = trimFloat(value);
  if (Math.abs(clean) >= 1e12 || (Math.abs(clean) > 0 && Math.abs(clean) < 1e-8)) {
    return clean.toExponential(8).replace(/\.?0+e/, "e");
  }
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 10
  }).format(clean);
}

function trimFloat(value) {
  return Number.parseFloat(Number(value).toPrecision(12));
}

function parseDisplayedNumber(value) {
  const number = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(number) ? number : 0;
}
