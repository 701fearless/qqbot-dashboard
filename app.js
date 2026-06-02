(async function () {
  const resp = await fetch("data.json");
  if (!resp.ok) {
    document.body.innerHTML = "<p style='text-align:center;padding:40px;color:#999'>data.json 未找到，请先运行导出。</p>";
    return;
  }
  const data = await resp.json();

  // Export time
  document.getElementById("export-time").textContent =
    "数据更新于 " + new Date(data.exportedAt).toLocaleString("zh-CN");

  // Overview
  document.getElementById("active-plans-count").textContent = data.plans.active.length;
  document.getElementById("completed-plans-count").textContent = data.plans.completed.length;
  document.getElementById("monthly-expense").textContent = "¥" + data.finance.monthlySummary.totalExpense.toFixed(0);

  if (data.emotions.length > 0) {
    const avg = data.emotions.reduce((s, e) => s + e.stress_level, 0) / data.emotions.length;
    document.getElementById("stress-level").textContent = avg.toFixed(1) + "/5";
  } else {
    document.getElementById("stress-level").textContent = "-";
  }

  // Plans
  const allPlans = data.plans.active;
  const levelLabels = { long: "长期", short: "短期", month: "月度", week: "每周" };

  function renderPlans(level) {
    const filtered = level === "all" ? allPlans : allPlans.filter((p) => p.level === level);
    const container = document.getElementById("plans-list");
    if (filtered.length === 0) {
      container.innerHTML = '<p style="color:#9ca3af;font-size:0.85rem">暂无计划</p>';
      return;
    }
    container.innerHTML = filtered
      .map(
        (p) => `
      <div class="plan-item">
        <span class="plan-level ${p.level}">${levelLabels[p.level] || p.level}</span>
        <span class="plan-title">${esc(p.title)}</span>
        <div class="plan-progress"><div class="plan-progress-fill" style="width:${p.progress}%"></div></div>
        <span class="plan-pct">${p.progress}%</span>
      </div>`,
      )
      .join("");
  }

  renderPlans("all");
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      renderPlans(tab.dataset.level);
    });
  });

  // Finance overview
  const fm = data.finance.monthlySummary;
  document.getElementById("fin-expense").textContent = "¥" + fm.totalExpense.toFixed(2);
  document.getElementById("fin-income").textContent = "¥" + fm.totalIncome.toFixed(2);
  const balEl = document.getElementById("fin-balance");
  balEl.textContent = (fm.balance >= 0 ? "+" : "") + "¥" + fm.balance.toFixed(2);
  balEl.style.color = fm.balance >= 0 ? "var(--green)" : "var(--red)";

  // Category chart
  const catChart = document.getElementById("category-chart");
  const colors = ["#6366f1", "#3b82f6", "#22c55e", "#eab308", "#ef4444", "#ec4899", "#8b5cf6", "#f97316", "#14b8a6", "#64748b"];
  if (fm.categoryBreakdown.length > 0) {
    catChart.innerHTML = fm.categoryBreakdown
      .map(
        (c, i) => `
      <div class="bar-item">
        <span class="bar-label">${esc(c.category)}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${c.percentage}%;background:${colors[i % colors.length]}"></div></div>
        <span class="bar-value">¥${c.total.toFixed(0)} (${c.percentage}%)</span>
      </div>`,
      )
      .join("");
  } else {
    catChart.innerHTML = '<p style="color:#9ca3af;font-size:0.85rem">暂无数据</p>';
  }

  // Daily spending chart (last 7 days)
  const dailyCanvas = document.getElementById("daily-chart");
  const dailyCtx = dailyCanvas.getContext("2d");
  const last7 = getLast7DaysSpending(data.finance.monthlyRecords);
  drawLineChart(dailyCtx, dailyCanvas, last7.labels, last7.values, "#6366f1");

  // Finance table
  const tbody = document.querySelector("#finance-table tbody");
  const recentRecords = data.finance.monthlyRecords.slice(0, 20);
  if (recentRecords.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="color:#9ca3af">暂无记录</td></tr>';
  } else {
    tbody.innerHTML = recentRecords
      .map(
        (r) => `
      <tr>
        <td>${r.date}</td>
        <td style="color:${r.type === "expense" ? "var(--red)" : "var(--green)"}">${r.type === "expense" ? "支出" : "收入"}</td>
        <td>${esc(r.category)}</td>
        <td>${esc(r.description || "-")}</td>
        <td>¥${Number(r.amount).toFixed(2)}</td>
      </tr>`,
      )
      .join("");
  }

  // Stress chart
  const stressCanvas = document.getElementById("stress-chart");
  const stressCtx = stressCanvas.getContext("2d");
  if (data.emotions.length > 0) {
    const sorted = [...data.emotions].sort((a, b) => a.created_at.localeCompare(b.created_at));
    const labels = sorted.map((e) => e.created_at.slice(5, 10));
    const values = sorted.map((e) => e.stress_level);
    drawLineChart(stressCtx, stressCanvas, labels, values, "#ef4444", 5);
  }

  // Mood distribution
  const moodChart = document.getElementById("mood-distribution");
  if (data.emotions.length > 0) {
    const moodCounts = {};
    data.emotions.forEach((e) => {
      moodCounts[e.mood] = (moodCounts[e.mood] || 0) + 1;
    });
    const total = data.emotions.length;
    const sorted = Object.entries(moodCounts).sort((a, b) => b[1] - a[1]);
    moodChart.innerHTML = sorted
      .map(
        ([mood, count], i) => `
      <div class="bar-item">
        <span class="bar-label">${esc(mood)}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${((count / total) * 100).toFixed(0)}%;background:${colors[i % colors.length]}"></div></div>
        <span class="bar-value">${count}次 (${((count / total) * 100).toFixed(0)}%)</span>
      </div>`,
      )
      .join("");
  } else {
    moodChart.innerHTML = '<p style="color:#9ca3af;font-size:0.85rem">暂无数据</p>';
  }

  // Sleep chart
  const sleepCanvas = document.getElementById("sleep-chart");
  const sleepCtx = sleepCanvas.getContext("2d");
  const sleepData = data.health.filter((h) => h.category === "睡眠");
  if (sleepData.length > 0) {
    const sorted = [...sleepData].sort((a, b) => a.created_at.localeCompare(b.created_at));
    const labels = sorted.map((h) => h.created_at.slice(5, 10));
    const values = sorted.map((h) => parseFloat(h.value) || 0);
    drawLineChart(sleepCtx, sleepCanvas, labels, values, "#3b82f6");
  }

  // Exercise list
  const exerciseList = document.getElementById("exercise-list");
  const exerciseData = data.health.filter((h) => h.category === "运动").slice(0, 10);
  if (exerciseData.length > 0) {
    exerciseList.innerHTML = exerciseData
      .map((h) => `<div class="entry">${h.created_at.slice(0, 10)} — ${esc(h.value)}</div>`)
      .join("");
  } else {
    exerciseList.innerHTML = '<p style="color:#9ca3af;font-size:0.85rem">暂无记录</p>';
  }

  // Reviews
  const reviewsList = document.getElementById("reviews-list");
  if (data.reviews.length === 0) {
    reviewsList.innerHTML = '<p style="color:#9ca3af;font-size:0.85rem">暂无复盘记录</p>';
  } else {
    reviewsList.innerHTML = data.reviews
      .slice(0, 10)
      .map((r) => {
        const fields = [];
        if (r.progress_note) fields.push(`<div class="review-field"><strong>进展：</strong>${esc(r.progress_note)}</div>`);
        if (r.focus) fields.push(`<div class="review-field"><strong>重点：</strong>${esc(r.focus)}</div>`);
        if (r.blockers) fields.push(`<div class="review-field"><strong>卡点：</strong>${esc(r.blockers)}</div>`);
        if (r.next_step) fields.push(`<div class="review-field"><strong>下一步：</strong>${esc(r.next_step)}</div>`);
        return `
        <div class="review-item">
          <div class="review-date">${r.created_at.slice(0, 10)} · ${r.review_type === "weekly" ? "周复盘" : "日复盘"}</div>
          ${fields.join("") || '<span style="color:#9ca3af">无结构化内容</span>'}
        </div>`;
      })
      .join("");
  }

  // --- Helpers ---

  function esc(str) {
    const el = document.createElement("span");
    el.textContent = str;
    return el.innerHTML;
  }

  function getLast7DaysSpending(records) {
    const dayMap = {};
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      dayMap[key] = 0;
    }
    for (const r of records) {
      if (r.type === "expense" && r.date in dayMap) {
        dayMap[r.date] += Number(r.amount);
      }
    }
    return {
      labels: Object.keys(dayMap).map((d) => d.slice(5)),
      values: Object.values(dayMap),
    };
  }

  function drawLineChart(ctx, canvas, labels, values, color, maxY) {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight || 200;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);

    const pad = { top: 20, right: 20, bottom: 30, left: 45 };
    const cw = w - pad.left - pad.right;
    const ch = h - pad.top - pad.bottom;

    if (values.length === 0) return;

    const max = maxY || Math.max(...values, 1) * 1.1;
    const stepX = values.length > 1 ? cw / (values.length - 1) : cw / 2;

    ctx.strokeStyle = "#2a2d3a";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = pad.top + (ch / 4) * i;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + cw, y);
      ctx.stroke();
    }

    // Labels
    ctx.fillStyle = "#9ca3af";
    ctx.font = "11px sans-serif";
    ctx.textAlign = "center";
    const step = Math.max(1, Math.floor(labels.length / 7));
    for (let i = 0; i < labels.length; i += step) {
      ctx.fillText(labels[i], pad.left + stepX * i, h - 5);
    }

    ctx.textAlign = "right";
    for (let i = 0; i <= 4; i++) {
      const val = (max - (max / 4) * i).toFixed(max >= 10 ? 0 : 1);
      ctx.fillText(val, pad.left - 5, pad.top + (ch / 4) * i + 4);
    }

    // Line
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (let i = 0; i < values.length; i++) {
      const x = pad.left + stepX * i;
      const y = pad.top + ch - (values[i] / max) * ch;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Dots
    ctx.fillStyle = color;
    for (let i = 0; i < values.length; i++) {
      const x = pad.left + stepX * i;
      const y = pad.top + ch - (values[i] / max) * ch;
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
})();
