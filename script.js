// 糖果颜色键列表（允许重复使用）
const COLORS = ["red", "blue", "yellow", "purple", "pink", "orange"];

// 游戏状态
let secret = [];          // 隐藏序列（长度 4）
let currentGuess = new Array(4).fill(null); // 当前猜测（通过“槽位选择”填入）
let history = [];         // 历史记录：{ guess:[], correctPosition: n, correctColor: m }
let round = 1;            // 当前轮次（从 1 开始）
let gameOver = false;     // 游戏是否结束
let selectedIndex = null; // 当前选择的槽位索引（0-3）
let allowDuplicates = false; // 是否允许隐藏答案包含重复颜色（默认不含重复）
let explainedGreen = false;
let explainedGray = false;

// DOM 引用
const slotsEl = document.getElementById("guess-slots");
const paletteEl = document.getElementById("palette");
const historyEl = document.getElementById("history");
const historyEmpty = document.getElementById("history-empty");
const messageEl = document.getElementById("message");
const btnClear = document.getElementById("btn-clear");
const btnGo = document.getElementById("btn-go");
const btnRestart = document.getElementById("btn-restart");
const toggleDup = document.getElementById("toggle-duplicates");
const switchText = document.getElementById("switch-text");
const roundBadge = document.getElementById("round-badge");
const modal = document.getElementById("victory-modal");
const modalSummary = document.getElementById("modal-summary");
const modalAnalysis = document.getElementById("modal-analysis");
const modalClose = document.getElementById("modal-close");
const modalRestart = document.getElementById("modal-restart");
const btnShowAnalysis = document.getElementById("btn-analysis");

/**
 * 生成隐藏序列（4 长度）
 * allowDup = true 时允许颜色重复；否则从颜色集中不重复抽取
 */
function generateSecret(allowDup) {
  if (allowDup) {
    const result = [];
    for (let i = 0; i < 4; i++) {
      const idx = Math.floor(Math.random() * COLORS.length);
      result.push(COLORS[idx]);
    }
    return result;
  } else {
    const pool = COLORS.slice();
    // 洗牌
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 4);
  }
}

/**
 * 根据当前状态渲染 4 个槽位，并允许选择槽位
 */
function renderSlots() {
  slotsEl.innerHTML = "";
  for (let i = 0; i < 4; i++) {
    const slot = document.createElement("div");
    slot.className = "slot";
    if (i === selectedIndex) slot.classList.add("selected");
    const color = currentGuess[i];
    if (color) {
      slot.classList.add("filled");
      const dot = document.createElement("div");
      dot.className = `candy ${color}`;
      slot.appendChild(dot);
    }
    slot.dataset.index = String(i);
    slot.addEventListener("click", () => {
      if (gameOver) return;
      selectedIndex = i;
      messageEl.textContent = "";
      renderSlots();
      updateControls();
    });
    slotsEl.appendChild(slot);
  }
  updateControls();
}

/**
 * 处理颜色按钮点击：填入“已选择的槽位”
 */
function onPickColor(color) {
  if (gameOver) return;
  if (selectedIndex === null) {
    messageEl.textContent = "请先点击槽位选择位置";
    return;
  }
  currentGuess[selectedIndex] = color;
  renderSlots();
}

/**
 * 清除当前选中槽位
 */
function clearSelected() {
  if (gameOver) return;
  if (selectedIndex === null) return;
  if (currentGuess[selectedIndex] == null) return;
  currentGuess[selectedIndex] = null;
  renderSlots();
}

/**
 * 计算反馈（绿点与灰点）
 * 优先计算：颜色+位置正确（绿点）
 * 然后计算：颜色正确但位置错误（灰点）
 * 每个糖果仅匹配一次
 */
function checkGuess(guess, solution) {
  let correctPosition = 0; // 🟢
  let correctColor = 0;    // ⚪

  const guessCopy = guess.slice();
  const secretCopy = solution.slice();

  // 第一步：位置 + 颜色完全匹配（标记为 null）
  for (let i = 0; i < 4; i++) {
    if (guessCopy[i] === secretCopy[i]) {
      correctPosition++;
      guessCopy[i] = null;
      secretCopy[i] = null;
    }
  }

  // 第二步：颜色正确但位置错误
  for (let i = 0; i < 4; i++) {
    const g = guessCopy[i];
    if (g === null) continue;
    const idx = secretCopy.indexOf(g);
    if (idx !== -1) {
      correctColor++;
      // 标记此颜色已使用
      secretCopy[idx] = null;
      guessCopy[i] = null;
    }
  }

  return { correctPosition, correctColor };
}

/**
 * 更新轮次角标
 */
function updateRoundBadge() {
  if (!roundBadge) return;
  roundBadge.textContent = `第 ${round} 轮`;
  roundBadge.classList.remove("bump");
  // 强制重排以触发动画
  void roundBadge.offsetWidth;
  roundBadge.classList.add("bump");
}

/**
 * 渲染历史记录区域
 */
function renderHistory() {
  historyEl.innerHTML = "";
  // 控制空状态提示
  if (historyEmpty) {
    historyEmpty.classList.toggle("hidden", history.length > 0);
  }
  history.forEach((rec, i) => {
    const row = document.createElement("div");
    row.className = "record";

    const left = document.createElement("div");
    left.className = "left";
    const badge = document.createElement("span");
    badge.className = "badge";
    badge.textContent = `第 ${i + 1} 轮`;
    left.appendChild(badge);

    const guessBox = document.createElement("div");
    guessBox.className = "guess";
    rec.guess.forEach(c => {
      const candy = document.createElement("div");
      candy.className = `candy ${c}`;
      guessBox.appendChild(candy);
    });
    left.appendChild(guessBox);

    const fb = document.createElement("div");
    fb.className = "feedback";
    // 绿点（位置正确）
    for (let g = 0; g < rec.correctPosition; g++) {
      const dot = document.createElement("span");
      dot.className = "dot green";
      dot.title = "颜色和位置正确";
      fb.appendChild(dot);
    }
    // 灰点（颜色正确，位置错误）
    for (let w = 0; w < rec.correctColor; w++) {
      const dot = document.createElement("span");
      dot.className = "dot gray";
      dot.title = "颜色正确但位置错误";
      fb.appendChild(dot);
    }

    row.appendChild(left);
    row.appendChild(fb);
    historyEl.appendChild(row);

    if (rec.correctPosition > 0 && !explainedGreen) {
      const legend = document.createElement("div");
      legend.className = "legend";
      legend.textContent = "🟢 表示颜色与位置都正确。";
      historyEl.appendChild(legend);
      explainedGreen = true;
    }
    if (rec.correctColor > 0 && !explainedGray) {
      const legend = document.createElement("div");
      legend.className = "legend";
      legend.textContent = "⚪ 表示颜色正确但位置错误。";
      historyEl.appendChild(legend);
      explainedGray = true;
    }
  });
}

/**
 * 判断是否胜利（4 个绿点）
 */
function checkWin({ correctPosition }) {
  return correctPosition === 4;
}

/**
 * 生成游戏逻辑分析（结束时调用）
 * 返回 HTML 元素
 */
function analyzeGame(records) {
  const wrap = document.createElement("div");

  const total = records.length;
  // 百分位估计（越少轮数越高）
  const percentTable = [0, 99, 95, 90, 80, 70, 60, 50, 42, 36, 30];
  let percentile = total < percentTable.length
    ? percentTable[total]
    : Math.max(8, 72 - (total - 5) * 6); // 简单衰减

  const line1 = document.createElement("div");
  line1.className = "line";
  line1.textContent = `总猜测轮数：${total}；你的表现击败了约 ${Math.round(percentile)}% 的玩家。`;
  wrap.appendChild(line1);

  // 逻辑漏洞提示（仅在存在问题时展示）
  const advice = document.createElement("div");
  advice.className = "line";

  const tips = [];
  // 1) 是否存在重复尝试（完全相同的组合）
  const seen = new Map();
  let duplicateCount = 0;
  for (const r of records) {
    const key = r.guess.join("-");
    seen.set(key, (seen.get(key) || 0) + 1);
  }
  for (const [, cnt] of seen) {
    if (cnt > 1) duplicateCount += cnt - 1;
  }
  if (duplicateCount > 0) {
    tips.push("存在重复尝试，可以更系统地排除可能性。");
  }

  // 2) 信息量评估：平均唯一颜色数偏低
  const uniqueCounts = records.map(r => new Set(r.guess).size);
  const avgUnique = uniqueCounts.reduce((a,b)=>a+b,0) / uniqueCounts.length;
  if (avgUnique < 3) {
    tips.push("某些猜测信息量较低，可以尝试更多颜色组合。");
  }

  // 3) 收敛性：前半段与后半段的匹配数量比较
  const score = (r) => r.correctPosition + r.correctColor;
  const half = Math.floor(records.length / 2) || 1;
  const firstAvg = records.slice(0, half).reduce((a,r)=>a+score(r),0) / half;
  const lastAvg = records.slice(-half).reduce((a,r)=>a+score(r),0) / half;
  if (lastAvg > firstAvg) {
    tips.push("推理策略较好，逐步缩小了可能范围。");
  }

  if (tips.length > 0) {
    advice.textContent = "分析提示： " + tips.join(" ");
    wrap.appendChild(advice);
  }

  return wrap;
}

/**
 * 提交当前猜测
 */
function submitGuess() {
  if (gameOver) return;
  const guess = currentGuess.slice();
  // 检查是否填满 4 个槽位
  if (guess.some(v => v == null)) {
    messageEl.textContent = "请先填满 4 个槽位";
    return;
  }
  const result = checkGuess(guess, secret);
  history.push({
    guess: guess,
    correctPosition: result.correctPosition,
    correctColor: result.correctColor
  });
  renderHistory();

  if (checkWin(result)) {
    gameOver = true;
    messageEl.textContent = `恭喜你破解了糖果密码！使用轮数：${round}`;
    const report = analyzeGame(history);
    modalSummary.textContent = `使用轮数：${round}`;
    modalAnalysis.innerHTML = "";
    modalAnalysis.appendChild(report);
    openModal();
    // 禁用操作
    setPaletteEnabled(false);
    btnGo.disabled = true;
    btnClear.disabled = true;
  } else {
    round += 1;
    messageEl.textContent = `已提交第 ${round - 1} 轮，继续推理吧！`;
    currentGuess = new Array(4).fill(null);
    selectedIndex = null;
    updateRoundBadge();
    renderSlots();
  }
}

/**
 * 启用/禁用颜色选择区
 */
function setPaletteEnabled(enabled) {
  paletteEl.querySelectorAll(".candy-btn").forEach(btn => {
    btn.disabled = !enabled;
  });
}

/**
 * 更新按钮状态
 */
function updateControls() {
  const filled = currentGuess.filter(v => v != null).length;
  btnGo.disabled = filled !== 4 || gameOver;
  btnClear.disabled = selectedIndex == null || currentGuess[selectedIndex] == null || gameOver;
}

/**
 * 重新开始游戏（重置所有状态）
 */
function restartGame() {
  gameOver = false;
  round = 1;
  history = [];
  currentGuess = new Array(4).fill(null);
  selectedIndex = null;
  secret = generateSecret(allowDuplicates);
  explainedGreen = false;
  explainedGray = false;
  closeModal();
  messageEl.textContent = "";
  updateRoundBadge();
  renderSlots();
  renderHistory();
  setPaletteEnabled(true);
  if (btnShowAnalysis) btnShowAnalysis.classList.add("hidden");
}

function openModal() {
  if (!modal) return;
  modal.classList.add("open");
  modal.classList.remove("hidden");
}
function closeModal() {
  if (!modal) return;
  modal.classList.remove("open");
  modal.classList.add("hidden");
  if (gameOver && btnShowAnalysis) {
    btnShowAnalysis.classList.remove("hidden");
  }
}

/**
 * 初始化
 */
function init() {
  // 渲染 4 个空槽位
  updateRoundBadge();
  renderSlots();
  // 绑定颜色选择
  paletteEl.addEventListener("click", (e) => {
    const btn = e.target.closest(".candy-btn");
    if (!btn) return;
    onPickColor(btn.dataset.color);
  });
  // 绑定按钮
  btnClear.addEventListener("click", clearSelected);
  btnGo.addEventListener("click", submitGuess);
  btnRestart.addEventListener("click", restartGame);
  if (modalClose) modalClose.addEventListener("click", closeModal);
  if (modalRestart) modalRestart.addEventListener("click", () => {
    restartGame();
    closeModal();
  });
  if (btnShowAnalysis) btnShowAnalysis.addEventListener("click", openModal);
  toggleDup.addEventListener("click", () => {
    allowDuplicates = !allowDuplicates;
    toggleDup.classList.toggle("on", allowDuplicates);
    toggleDup.setAttribute("aria-pressed", String(allowDuplicates));
    switchText.textContent = allowDuplicates ? "是" : "否";
    // 切换规则立即生效并重开一局
    restartGame();
    messageEl.textContent = "规则已更新，已开始新一局";
  });

  // 生成隐藏序列
  toggleDup.classList.toggle("on", allowDuplicates);
  toggleDup.setAttribute("aria-pressed", String(allowDuplicates));
  switchText.textContent = allowDuplicates ? "是" : "否";
  secret = generateSecret(allowDuplicates);
}

// 页面加载完成后启动
window.addEventListener("DOMContentLoaded", init);
