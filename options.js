// Options page: load/save the Azure OpenAI config, preferences, usage
// insights, connection test, and data clearing.

const endpointEl = document.getElementById("endpoint");
const modelEl = document.getElementById("model");
const apiKeyEl = document.getElementById("apiKey");
const form = document.getElementById("form");
const statusEl = document.getElementById("status");
const testBtn = document.getElementById("testBtn");
const toggleKey = document.getElementById("toggleKey");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");
const clearPinnedBtn = document.getElementById("clearPinnedBtn");
const historyStatus = document.getElementById("historyStatus");

const depthSeg = document.getElementById("depthSeg");
const themeSel = document.getElementById("theme");
const telemetryEl = document.getElementById("telemetry");
const insightsNote = document.getElementById("insightsNote");
const metricsGrid = document.getElementById("metricsGrid");
const resetMetricsBtn = document.getElementById("resetMetricsBtn");

const HISTORY_KEY = "eli5History";
const PINNED_KEY = "eli5Pinned";

const METRIC_LABELS = {
  explanations: "Explanations",
  contextLookups: "From right-click",
  typedLookups: "Typed lookups",
  reexplains: "Re-explains",
  followUps: "Follow-up questions",
  historyReuse: "Reopened from history",
  thumbsUp: "\ud83d\udc4d Helpful",
  thumbsDown: "\ud83d\udc4e Not helpful",
  pins: "Pinned to glossary",
  copies: "Copied",
  exports: "Exports",
  errors: "Errors"
};

function setStatus(el, message, kind) {
  el.textContent = message;
  el.className = `status ${kind}`;
  el.classList.remove("hidden");
}

async function load() {
  const cfg = await chrome.storage.local.get(["endpoint", "model", "apiKey"]);
  if (cfg.endpoint) endpointEl.value = cfg.endpoint;
  if (cfg.model) modelEl.value = cfg.model;
  if (cfg.apiKey) apiKeyEl.value = cfg.apiKey;

  const settings = await window.ELI5.getSettings();
  window.ELI5.applyTheme(settings.theme);
  setDepthUI(settings.depth);
  themeSel.value = settings.theme;
  telemetryEl.checked = !!settings.telemetry;
  await renderMetrics();
}

// ---- Preferences ----
function setDepthUI(depth) {
  depthSeg.querySelectorAll(".seg").forEach((b) =>
    b.classList.toggle("active", b.dataset.depth === depth)
  );
}

depthSeg.addEventListener("click", async (e) => {
  const btn = e.target.closest(".seg");
  if (!btn) return;
  setDepthUI(btn.dataset.depth);
  await window.ELI5.saveSettings({ depth: btn.dataset.depth });
});

themeSel.addEventListener("change", async () => {
  await window.ELI5.saveSettings({ theme: themeSel.value });
  window.ELI5.applyTheme(themeSel.value);
});

telemetryEl.addEventListener("change", async () => {
  await window.ELI5.saveSettings({ telemetry: telemetryEl.checked });
  await renderMetrics();
});

// ---- Usage insights ----
async function renderMetrics() {
  const settings = await window.ELI5.getSettings();
  if (!settings.telemetry) {
    insightsNote.classList.remove("hidden");
    metricsGrid.classList.add("hidden");
    resetMetricsBtn.classList.add("hidden");
    return;
  }

  const metrics = await window.ELI5.getMetrics();
  insightsNote.classList.add("hidden");
  metricsGrid.classList.remove("hidden");
  resetMetricsBtn.classList.remove("hidden");

  metricsGrid.innerHTML = "";
  Object.keys(METRIC_LABELS).forEach((key) => {
    const cell = document.createElement("div");
    cell.className = "metric";
    const num = document.createElement("div");
    num.className = "metric-num";
    num.textContent = metrics[key] || 0;
    const lbl = document.createElement("div");
    lbl.className = "metric-lbl";
    lbl.textContent = METRIC_LABELS[key];
    cell.appendChild(num);
    cell.appendChild(lbl);
    metricsGrid.appendChild(cell);
  });

  if (metrics.thumbsUp + metrics.thumbsDown > 0) {
    const rate = Math.round(
      (metrics.thumbsUp / (metrics.thumbsUp + metrics.thumbsDown)) * 100
    );
    const cell = document.createElement("div");
    cell.className = "metric";
    cell.innerHTML = `<div class="metric-num">${rate}%</div><div class="metric-lbl">Helpful rate</div>`;
    metricsGrid.appendChild(cell);
  }
}

resetMetricsBtn.addEventListener("click", async () => {
  await window.ELI5.resetMetrics();
  await renderMetrics();
  setStatus(historyStatus, "Usage insights reset.", "ok");
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  await chrome.storage.local.set({
    endpoint: endpointEl.value.trim(),
    model: modelEl.value.trim(),
    apiKey: apiKeyEl.value.trim()
  });
  setStatus(statusEl, "Saved. You can close this tab.", "ok");
});

toggleKey.addEventListener("click", () => {
  const showing = apiKeyEl.type === "text";
  apiKeyEl.type = showing ? "password" : "text";
  toggleKey.textContent = showing ? "Show" : "Hide";
});

testBtn.addEventListener("click", async () => {
  const endpoint = endpointEl.value.trim();
  const model = modelEl.value.trim();
  const apiKey = apiKeyEl.value.trim();

  if (!endpoint || !model || !apiKey) {
    setStatus(statusEl, "Please fill in all three fields first.", "err");
    return;
  }

  setStatus(statusEl, "Testing…", "info");
  testBtn.disabled = true;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": apiKey
      },
      body: JSON.stringify({
        model,
        input: [
          {
            role: "user",
            content: 'Reply with exactly the word "pong".'
          }
        ],
        stream: false
      })
    });

    if (!res.ok) {
      let detail = "";
      try {
        const j = await res.json();
        detail = (j.error && j.error.message) || JSON.stringify(j);
      } catch (_) {
        detail = await res.text().catch(() => "");
      }
      const f = window.ELI5.classifyError(res.status, res.statusText, detail);
      setStatus(statusEl, `${f.title}. ${f.message} ${f.hint}`.trim(), "err");
      return;
    }

    setStatus(statusEl, "Connection successful! Your settings look good.", "ok");
  } catch (err) {
    const f = window.ELI5.classifyError(0, "", err && err.message);
    setStatus(statusEl, `${f.title}. ${f.message} ${f.hint}`.trim(), "err");
  } finally {
    testBtn.disabled = false;
  }
});

clearHistoryBtn.addEventListener("click", async () => {
  await chrome.storage.local.set({ [HISTORY_KEY]: [] });
  setStatus(historyStatus, "Search history cleared.", "ok");
});

clearPinnedBtn.addEventListener("click", async () => {
  await chrome.storage.local.set({ [PINNED_KEY]: [] });
  setStatus(historyStatus, "Pinned glossary cleared.", "ok");
});

load();
