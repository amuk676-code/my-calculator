(function () {
  "use strict";

  const expressionEl = document.getElementById("expression");
  const resultEl = document.getElementById("result");
  const historyEl = document.getElementById("history");
  const statusEl = document.getElementById("status");
  const keys = document.querySelector(".calculator");

  const operators = new Set(["+", "-", "×", "÷"]);
  const precedence = { "+": 1, "-": 1, "×": 2, "÷": 2 };
  const historyKey = "my-calculator-history";

  let expression = "";
  let current = "0";
  let justEvaluated = false;
  let waitingForNumber = true;
  let history = loadHistory();

  function render() {
    expressionEl.textContent = formatExpression(expression) || "\u00a0";
    resultEl.textContent = formatDisplayNumber(current);
    renderHistory();
  }

  function renderHistory() {
    historyEl.innerHTML = "";
    if (!history.length) {
      const empty = document.createElement("li");
      empty.innerHTML = '<span class="history-expression">まだ履歴はありません</span><span class="history-result">=</span>';
      historyEl.appendChild(empty);
      return;
    }

    history.slice(0, 8).forEach((item, index) => {
      const li = document.createElement("li");
      const content = document.createElement("button");
      const exp = document.createElement("span");
      const res = document.createElement("span");
      const remove = document.createElement("button");

      content.type = "button";
      content.className = "history-content";
      exp.className = "history-expression";
      res.className = "history-result";
      exp.textContent = formatExpression(item.expression);
      res.textContent = item.result;
      content.append(exp, res);
      content.addEventListener("click", () => {
        current = item.result.replace(/,/g, "");
        expression = "";
        justEvaluated = true;
        waitingForNumber = true;
        render();
      });

      remove.type = "button";
      remove.className = "history-delete";
      remove.setAttribute("aria-label", `${formatExpression(item.expression)} の履歴を削除`);
      remove.textContent = "×";
      remove.addEventListener("click", () => {
        history.splice(index, 1);
        saveHistory();
        flash("履歴を1件消しました");
        render();
      });

      li.append(content, remove);
      historyEl.appendChild(li);
    });
  }

  function loadHistory() {
    try {
      return JSON.parse(localStorage.getItem(historyKey)) || [];
    } catch {
      return [];
    }
  }

  function saveHistory() {
    localStorage.setItem(historyKey, JSON.stringify(history.slice(0, 20)));
  }

  function flash(message) {
    statusEl.textContent = message;
    window.clearTimeout(flash.timer);
    flash.timer = window.setTimeout(() => {
      statusEl.textContent = "";
    }, 1600);
  }

  function normalizeNumber(value) {
    if (!Number.isFinite(value)) {
      throw new Error("計算できません");
    }

    const rounded = Math.round((value + Number.EPSILON) * 10000000000) / 10000000000;
    return new Intl.NumberFormat("ja-JP", {
      maximumFractionDigits: 10
    }).format(rounded);
  }

  function formatDisplayNumber(value) {
    if (value === "Error") return value;

    const text = String(value);
    const sign = text.startsWith("-") ? "-" : "";
    const unsigned = sign ? text.slice(1) : text;
    const [integerPart, decimalPart] = unsigned.split(".");
    const groupedInteger = integerPart.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ",") || "0";

    if (decimalPart !== undefined) {
      return `${sign}${groupedInteger}.${decimalPart}`;
    }
    return `${sign}${groupedInteger}`;
  }

  function formatExpression(source) {
    if (/[^0-9.,+\-×÷]/.test(source)) {
      return source.replace(/-?\d[\d,]*(?:\.\d+)?/g, (number) => formatDisplayNumber(number.replace(/,/g, "")));
    }

    let formatted = "";
    let number = "";

    for (let index = 0; index < source.length; index += 1) {
      const char = source[index];
      const previous = source[index - 1];
      const unaryMinus = char === "-" && (index === 0 || operators.has(previous));

      if (/\d|\./.test(char) || unaryMinus) {
        number += char;
        continue;
      }

      if (operators.has(char)) {
        formatted += number ? formatDisplayNumber(number) : "";
        formatted += char;
        number = "";
      }
    }

    return formatted + (number ? formatDisplayNumber(number) : "");
  }

  function inputValue(value) {
    if (/^\d+$/.test(value)) {
      if (justEvaluated) {
        expression = "";
        current = value === "00" ? "0" : value;
        justEvaluated = false;
        waitingForNumber = false;
        render();
        return;
      }
      current = current === "0" ? (value === "00" ? "0" : value) : current + value;
      waitingForNumber = false;
      render();
      return;
    }

    if (value === ".") {
      if (justEvaluated) {
        expression = "";
        current = "0.";
        justEvaluated = false;
        waitingForNumber = false;
      } else if (!current.includes(".")) {
        current += ".";
        waitingForNumber = false;
      }
      render();
      return;
    }

    if (operators.has(value)) {
      if (justEvaluated) {
        expression = current.replace(/,/g, "") + value;
        justEvaluated = false;
      } else if (operators.has(expression.slice(-1)) && waitingForNumber) {
        expression = expression.slice(0, -1) + value;
      } else {
        expression += current + value;
      }
      current = "0";
      waitingForNumber = true;
      render();
    }
  }

  function runAction(action) {
    if (action === "clear") {
      expression = "";
      current = "0";
      justEvaluated = false;
      waitingForNumber = true;
    }

    if (action === "backspace") {
      if (justEvaluated) {
        expression = "";
        current = "0";
        justEvaluated = false;
        waitingForNumber = true;
      } else {
        current = current.length > 1 ? current.slice(0, -1) : "0";
        waitingForNumber = false;
      }
    }

    if (action === "sign") {
      current = current.startsWith("-") ? current.slice(1) : "-" + current;
      waitingForNumber = false;
    }

    if (action === "percent") {
      current = normalizeNumber(Number(current.replace(/,/g, "")) / 100);
      justEvaluated = true;
      waitingForNumber = true;
    }

    if (action === "tax-in") {
      applyQuickCalculation("税込", 1.1);
    }

    if (action === "tax-out") {
      applyQuickCalculation("税抜", 1 / 1.1);
    }

    if (action === "equals") {
      evaluateExpression();
    }

    if (action === "copy") {
      copyResult();
    }

    if (action === "clear-history") {
      history = [];
      saveHistory();
      flash("履歴を消しました");
    }

    render();
  }

  function applyQuickCalculation(label, multiplier) {
    const before = current.replace(/,/g, "");
    const result = normalizeNumber(Number(before) * multiplier);
    current = result;
    expression = `${label}: ${before}`;
    addHistory(expression, result);
    justEvaluated = true;
    waitingForNumber = true;
  }

  function evaluateExpression() {
    const fullExpression = operators.has(expression.slice(-1))
      ? expression + current
      : expression || current;

    try {
      const result = normalizeNumber(calculate(fullExpression));
      current = result;
      expression = fullExpression;
      addHistory(fullExpression, result);
      justEvaluated = true;
      waitingForNumber = true;
    } catch (error) {
      current = "Error";
      expression = "";
      justEvaluated = true;
      waitingForNumber = true;
      flash(error.message);
    }
  }

  function addHistory(historyExpression, result) {
    history.unshift({
      expression: historyExpression,
      result
    });
    history = history.slice(0, 20);
    saveHistory();
  }

  async function copyResult() {
    try {
      await navigator.clipboard.writeText(current);
      flash("コピーしました");
    } catch {
      flash("コピーできませんでした");
    }
  }

  function calculate(source) {
    const tokens = tokenize(source.replace(/,/g, ""));
    const output = [];
    const stack = [];

    tokens.forEach((token) => {
      if (typeof token === "number") {
        output.push(token);
        return;
      }

      while (
        stack.length &&
        precedence[stack[stack.length - 1]] >= precedence[token]
      ) {
        output.push(stack.pop());
      }
      stack.push(token);
    });

    while (stack.length) {
      output.push(stack.pop());
    }

    const values = [];
    output.forEach((token) => {
      if (typeof token === "number") {
        values.push(token);
        return;
      }

      const right = values.pop();
      const left = values.pop();
      if (left === undefined || right === undefined) {
        throw new Error("式を確認してください");
      }

      if (token === "+") values.push(left + right);
      if (token === "-") values.push(left - right);
      if (token === "×") values.push(left * right);
      if (token === "÷") {
        if (right === 0) throw new Error("0では割れません");
        values.push(left / right);
      }
    });

    if (values.length !== 1) {
      throw new Error("式を確認してください");
    }
    return values[0];
  }

  function tokenize(source) {
    const tokens = [];
    let number = "";

    for (let index = 0; index < source.length; index += 1) {
      const char = source[index];
      const previous = source[index - 1];
      const isUnaryMinus = char === "-" && (index === 0 || operators.has(previous));

      if (/\d|\./.test(char) || isUnaryMinus) {
        number += char;
        continue;
      }

      if (operators.has(char)) {
        pushNumber(number, tokens);
        number = "";
        tokens.push(char);
      }
    }

    pushNumber(number, tokens);
    return tokens;
  }

  function pushNumber(value, tokens) {
    if (!value) return;
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      throw new Error("数字を確認してください");
    }
    tokens.push(parsed);
  }

  keys.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;

    if (button.dataset.value) {
      inputValue(button.dataset.value);
    }

    if (button.dataset.action) {
      runAction(button.dataset.action);
    }
  });

  document.addEventListener("keydown", (event) => {
    const keyMap = {
      "*": "×",
      "/": "÷",
      Enter: "equals",
      "=": "equals",
      Backspace: "backspace",
      Escape: "clear"
    };

    if (event.key === "0" && event.shiftKey) {
      inputValue("00");
      return;
    }

    if (/^\d$/.test(event.key) || [".", "+", "-"].includes(event.key)) {
      inputValue(event.key);
      return;
    }

    const mapped = keyMap[event.key];
    if (!mapped) return;

    event.preventDefault();
    if (operators.has(mapped)) inputValue(mapped);
    else runAction(mapped);
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
  }

  render();
})();
