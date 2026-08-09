// Side panel logic: reads the pending request, calls the Azure OpenAI
// Responses API with streaming, and renders the result.

const els = {
  emptyState: document.getElementById("emptyState"),
  needsConfig: document.getElementById("needsConfig"),
  errorState: document.getElementById("errorState"),
  errorTitle: document.getElementById("errorTitle"),
  errorText: document.getElementById("errorText"),
  errorHint: document.getElementById("errorHint"),
  resultState: document.getElementById("resultState"),
  loading: document.getElementById("loading"),
  content: document.getElementById("content"),
  followups: document.getElementById("followups"),
  answerBar: document.getElementById("answerBar"),
  thumbUp: document.getElementById("thumbUp"),
  thumbDown: document.getElementById("thumbDown"),
  copyBtn: document.getElementById("copyBtn"),
  pinBtn: document.getElementById("pinBtn"),
  followBar: document.getElementById("followBar"),
  followChips: document.getElementById("followChips"),
  followInput: document.getElementById("followInput"),
  followSendBtn: document.getElementById("followSendBtn"),
  termBar: document.getElementById("termBar"),
  termText: document.getElementById("termText"),
  reexplainBtn: document.getElementById("reexplainBtn"),
  retryBtn: document.getElementById("retryBtn"),
  settingsBtn: document.getElementById("settingsBtn"),
  openOptionsBtn: document.getElementById("openOptionsBtn"),
  historyBtn: document.getElementById("historyBtn"),
  historyState: document.getElementById("historyState"),
  historyList: document.getElementById("historyList"),
  historyEmpty: document.getElementById("historyEmpty"),
  pinnedList: document.getElementById("pinnedList"),
  pinnedEmpty: document.getElementById("pinnedEmpty"),
  clearHistoryBtn: document.getElementById("clearHistoryBtn"),
  exportMdBtn: document.getElementById("exportMdBtn"),
  exportCsvBtn: document.getElementById("exportCsvBtn"),
  depthSeg: document.getElementById("depthSeg"),
  searchInput: document.getElementById("searchInput"),
  searchBtn: document.getElementById("searchBtn")
};

const HISTORY_KEY = "eli5History";
const PINNED_KEY = "eli5Pinned";
const HISTORY_LIMIT = 10;

// Current conversation state:
// { term, pageTitle, pageUrl, id, depth, messages, fullText }
let state = null;
let inFlightController = null;

const BASE_SYSTEM_PROMPT = `You are "ELI5", a friendly explainer. A user selected a word or phrase on a web page and wants to understand it.

Respond ONLY in Markdown using EXACTLY these five sections, in this order, with these exact headings:

## 1. Simple explanation
Explain it in the simplest, most accurate way possible. Accuracy comes first — never distort the truth to fit an analogy.
- If the term is a complex, abstract, or technical concept (e.g. "TCP handshake", "inflation", "blockchain"), lead with a vivid everyday analogy a five-year-old already knows ("Imagine…", "It's like…"), then connect it back to what the real thing is.
- If the term is simple, concrete, or a proper noun (e.g. a book, song, place, person, or common object), just say plainly and correctly what it is in one or two short sentences. Do NOT force an analogy, and do NOT over-explain.
- Always use warm, plain language with no jargon. Keep it short — 1-3 sentences is ideal.

## 2. Detailed / Technical explanation
A precise, accurate explanation for someone who wants the real details. Use correct terminology.

## 3. Examples
2-4 concrete examples or analogies as a bullet list.

## 4. Notes
Interesting, surprising, or useful facts about the term as a bullet list.

## 5. Learn more
3-5 reputable links as a bullet list of Markdown links, e.g. "- [Wikipedia: Topic](https://en.wikipedia.org/wiki/Topic)". Prefer Wikipedia, official documentation, and well-known authoritative sources. Only include real, well-known URLs; never invent URLs.

Keep the whole answer concise and skimmable. Do not add any sections beyond these five.`;

// Fold the selected reading level into the system prompt.
function buildSystemPrompt(depth) {
  const directive =
    (window.ELI5 && window.ELI5.DEPTH_DIRECTIVE[depth]) || "";
  return directive
    ? `${BASE_SYSTEM_PROMPT}\n\nAudience & depth:\n${directive}`
    : BASE_SYSTEM_PROMPT;
}

function showOnly(el) {
  [
    els.emptyState,
    els.needsConfig,
    els.errorState,
    els.resultState,
    els.historyState
  ].forEach((s) => s.classList.add("hidden"));
  if (el) el.classList.remove("hidden");
}

function showError(friendly) {
  els.errorTitle.textContent = friendly.title || "Something went wrong";
  els.errorText.textContent = friendly.message || "";
  els.errorHint.textContent = friendly.hint || "";
  showOnly(els.errorState);
}

async function getConfig() {
  const cfg = await chrome.storage.local.get([
    "endpoint",
    "model",
    "apiKey"
  ]);
  return cfg;
}

function isConfigValid(cfg) {
  return (
    cfg &&
    typeof cfg.endpoint === "string" &&
    cfg.endpoint.trim() &&
    typeof cfg.model === "string" &&
    cfg.model.trim() &&
    typeof cfg.apiKey === "string" &&
    cfg.apiKey.trim()
  );
}

// Build the Responses API request body from a full message list.
function buildBody(cfg, messages, stream) {
  return {
    model: cfg.model.trim(),
    input: messages,
    stream: !!stream
  };
}

// Compose the initial user message, folding in page context for disambiguation.
function userMessageForTerm(term, pageTitle, pageUrl) {
  const contextBits = [];
  if (pageTitle) contextBits.push(`Page title: ${pageTitle}`);
  if (pageUrl) contextBits.push(`Page URL: ${pageUrl}`);
  const context = contextBits.length
    ? `\n\nContext (to help disambiguate, may be ignored if irrelevant):\n${contextBits.join(
        "\n"
      )}`
    : "";
  return {
    role: "user",
    content: `Explain this selected word or phrase: "${term}".${context}`
  };
}

// Parse one SSE event block and return the text delta (or "").
function extractDelta(eventBlock) {
  const lines = eventBlock.split(/\r?\n/);
  let out = "";
  for (const line of lines) {
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") continue;
    let json;
    try {
      json = JSON.parse(data);
    } catch (_) {
      continue;
    }
    const type = json.type || "";
    if (type === "response.output_text.delta" && typeof json.delta === "string") {
      out += json.delta;
    } else if (type === "error" || type === "response.failed") {
      const msg =
        (json.error && json.error.message) ||
        (json.response && json.response.error && json.response.error.message) ||
        "The model reported an error.";
      throw new Error(msg);
    }
  }
  return out;
}

// Core streaming for one assistant turn. onFirstToken() fires when the first
// token arrives; onText(accumulated) fires as tokens stream in. On failure it
// throws an Error carrying a `.friendly` {title,message,hint} payload.
async function streamTurn(messages, onFirstToken, onText) {
  const cfg = await getConfig();

  if (inFlightController) inFlightController.abort();
  inFlightController = new AbortController();
  const signal = inFlightController.signal;

  let res;
  try {
    res = await fetch(cfg.endpoint.trim(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": cfg.apiKey.trim()
      },
      body: JSON.stringify(buildBody(cfg, messages, true)),
      signal
    });
  } catch (err) {
    if (err && err.name === "AbortError") throw err;
    const friendly = window.ELI5.classifyError(0, "", err && err.message);
    const e = new Error(friendly.message);
    e.friendly = friendly;
    throw e;
  }

  if (!res.ok) {
    let detail = "";
    try {
      const j = await res.json();
      detail = (j.error && j.error.message) || JSON.stringify(j);
    } catch (_) {
      detail = await res.text().catch(() => "");
    }
    const friendly = window.ELI5.classifyError(res.status, res.statusText, detail);
    const e = new Error(friendly.message);
    e.friendly = friendly;
    throw e;
  }
  if (!res.body) {
    const friendly = window.ELI5.classifyError(0, "", "No response stream.");
    const e = new Error(friendly.message);
    e.friendly = friendly;
    throw e;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let turnText = "";
  let first = true;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let idx;
    while ((idx = buffer.indexOf("\n\n")) !== -1) {
      const block = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      const delta = extractDelta(block);
      if (delta) {
        if (first) {
          first = false;
          if (onFirstToken) onFirstToken();
        }
        turnText += delta;
        onText(turnText);
      }
    }
  }

  if (buffer.trim()) {
    const delta = extractDelta(buffer);
    if (delta) {
      turnText += delta;
      onText(turnText);
    }
  }

  if (!turnText.trim()) {
    const friendly = {
      title: "Empty response",
      message: "The model returned nothing.",
      hint: "Check your deployment name and the api-version in your endpoint URL."
    };
    const e = new Error(friendly.message);
    e.friendly = friendly;
    throw e;
  }

  return turnText;
}

async function explain(request) {
  const settings = await window.ELI5.getSettings();
  const depth = request.depth || settings.depth || "standard";
  state = {
    term: request.term,
    pageTitle: request.pageTitle || "",
    pageUrl: request.pageUrl || "",
    id: request.id,
    depth,
    messages: null,
    fullText: ""
  };

  const cfg = await getConfig();
  if (!isConfigValid(cfg)) {
    showOnly(els.needsConfig);
    return;
  }

  // Prepare the result view.
  els.termBar.classList.remove("hidden");
  els.termText.textContent = request.term;
  els.termText.title = request.term;
  if (els.searchInput) els.searchInput.value = request.term;
  setDepthUI(depth);
  showOnly(els.resultState);
  els.followups.innerHTML = "";
  els.answerBar.classList.add("hidden");
  els.followBar.classList.add("hidden");
  resetFeedbackUI();
  els.content.innerHTML = "";
  els.loading.classList.remove("hidden");

  const messages = [
    { role: "system", content: buildSystemPrompt(depth) },
    userMessageForTerm(request.term, request.pageTitle, request.pageUrl)
  ];

  const render = (text) => {
    els.content.innerHTML =
      window.renderMarkdown(text) + '<span class="cursor"></span>';
  };

  try {
    const fullText = await streamTurn(
      messages,
      () => els.loading.classList.add("hidden"),
      render
    );
    els.loading.classList.add("hidden");
    els.content.innerHTML = window.renderMarkdown(fullText);

    state.fullText = fullText;
    state.messages = [...messages, { role: "assistant", content: fullText }];

    await saveToHistory(request.term, fullText, depth);
    await refreshPinState();
    els.answerBar.classList.remove("hidden");
    els.followBar.classList.remove("hidden");

    window.ELI5.bumpMetric("explanations");
    if (request.source === "typed") window.ELI5.bumpMetric("typedLookups");
    else if (request.source === "context") window.ELI5.bumpMetric("contextLookups");
    else if (request.source === "reexplain") window.ELI5.bumpMetric("reexplains");
  } catch (err) {
    els.loading.classList.add("hidden");
    if (err && err.name === "AbortError") return;
    window.ELI5.bumpMetric("errors");
    showError(
      err && err.friendly
        ? err.friendly
        : {
            title: "Something went wrong",
            message: err && err.message ? err.message : String(err),
            hint: ""
          }
    );
  }
}

// Load the current/pending request from session storage.
async function loadPending() {
  const { eli5Request } = await chrome.storage.session.get("eli5Request");
  if (eli5Request && eli5Request.term) {
    explain(eli5Request);
  } else {
    // Show empty or needs-config depending on settings.
    const cfg = await getConfig();
    showOnly(isConfigValid(cfg) ? els.emptyState : els.needsConfig);
  }
}

// React to new selections and live setting changes while the panel is open.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "session") {
    const change = changes.eli5Request;
    if (change && change.newValue) {
      const req = change.newValue;
      if (!state || state.id !== req.id) explain(req);
    }
    return;
  }
  if (area === "local" && changes.eli5Settings) {
    const s = changes.eli5Settings.newValue || {};
    window.ELI5.applyTheme(s.theme || "system");
    if (s.depth) setDepthUI(s.depth);
  }
});

// ---- Depth control ----
function setDepthUI(depth) {
  if (!els.depthSeg) return;
  els.depthSeg.querySelectorAll(".seg").forEach((b) =>
    b.classList.toggle("active", b.dataset.depth === depth)
  );
}

els.depthSeg.addEventListener("click", async (e) => {
  const btn = e.target.closest(".seg");
  if (!btn) return;
  const depth = btn.dataset.depth;
  setDepthUI(depth);
  await window.ELI5.saveSettings({ depth });
  if (state && state.term) {
    explain({
      term: state.term,
      pageTitle: state.pageTitle || "",
      pageUrl: state.pageUrl || "",
      id: Date.now(),
      depth,
      source: "reexplain"
    });
  }
});

// ---- Follow-up questions ----
function setFollowBusy(busy) {
  els.followSendBtn.disabled = busy;
  els.followInput.disabled = busy;
  els.followChips.querySelectorAll(".chip").forEach((c) => (c.disabled = busy));
}

async function askFollowUp(text) {
  if (!state || !state.messages) return;
  const q = (text || "").trim();
  if (!q) return;

  const block = document.createElement("div");
  block.className = "followup";
  const qEl = document.createElement("div");
  qEl.className = "fu-q";
  qEl.textContent = q;
  const aEl = document.createElement("div");
  aEl.className = "fu-a content";
  aEl.innerHTML = '<span class="mini-loading">Thinking\u2026</span>';
  block.appendChild(qEl);
  block.appendChild(aEl);
  els.followups.appendChild(block);
  block.scrollIntoView({ behavior: "smooth", block: "nearest" });

  els.followInput.value = "";
  setFollowBusy(true);

  const messages = [...state.messages, { role: "user", content: q }];
  const render = (t) => {
    aEl.innerHTML = window.renderMarkdown(t) + '<span class="cursor"></span>';
  };

  try {
    const answer = await streamTurn(messages, null, render);
    aEl.innerHTML = window.renderMarkdown(answer);
    state.messages = [...messages, { role: "assistant", content: answer }];
    window.ELI5.bumpMetric("followUps");
  } catch (err) {
    if (err && err.name === "AbortError") {
      block.remove();
      return;
    }
    const f = err && err.friendly ? err.friendly : { message: err && err.message };
    aEl.innerHTML =
      '<p class="fu-error">' +
      (f.title ? f.title + ": " : "") +
      (f.message || "Something went wrong.") +
      (f.hint ? " " + f.hint : "") +
      "</p>";
    window.ELI5.bumpMetric("errors");
  } finally {
    setFollowBusy(false);
  }
}

// ---- Feedback ----
function resetFeedbackUI() {
  els.thumbUp.classList.remove("active");
  els.thumbDown.classList.remove("active");
}

async function setFeedback(rating) {
  resetFeedbackUI();
  if (rating > 0) els.thumbUp.classList.add("active");
  else els.thumbDown.classList.add("active");
  if (state && state.term) await updateHistoryRating(state.term, rating);
  window.ELI5.bumpMetric(rating > 0 ? "thumbsUp" : "thumbsDown");
}

// ---- Copy ----
function flashBtn(btn, text) {
  const prev = btn.dataset.label || btn.textContent;
  btn.dataset.label = prev;
  btn.textContent = text;
  setTimeout(() => {
    btn.textContent = btn.dataset.label;
  }, 1200);
}

async function copyAnswer() {
  if (!state || !state.fullText) return;
  try {
    await navigator.clipboard.writeText(state.fullText);
    flashBtn(els.copyBtn, "\u2713 Copied");
    window.ELI5.bumpMetric("copies");
  } catch (_) {
    flashBtn(els.copyBtn, "Copy failed");
  }
}

// ---- Search history (last 10, stored in chrome.storage.local) ----
async function getHistory() {
  const data = await chrome.storage.local.get(HISTORY_KEY);
  return Array.isArray(data[HISTORY_KEY]) ? data[HISTORY_KEY] : [];
}

async function saveToHistory(term, response, depth) {
  const history = await getHistory();
  const prev = history.find(
    (h) => (h.term || "").toLowerCase() === term.toLowerCase()
  );
  const filtered = history.filter((h) => h !== prev);
  filtered.unshift({
    term,
    response,
    depth,
    rating: prev ? prev.rating || 0 : 0,
    ts: Date.now()
  });
  await chrome.storage.local.set({ [HISTORY_KEY]: filtered.slice(0, HISTORY_LIMIT) });
}

async function updateHistoryRating(term, rating) {
  const history = await getHistory();
  const item = history.find(
    (h) => (h.term || "").toLowerCase() === term.toLowerCase()
  );
  if (item) {
    item.rating = rating;
    await chrome.storage.local.set({ [HISTORY_KEY]: history });
  }
}

async function clearHistory() {
  await chrome.storage.local.set({ [HISTORY_KEY]: [] });
  await renderHistory();
}

// ---- Pinned glossary ----
async function getPinned() {
  const data = await chrome.storage.local.get(PINNED_KEY);
  return Array.isArray(data[PINNED_KEY]) ? data[PINNED_KEY] : [];
}

async function isPinned(term) {
  const pinned = await getPinned();
  return pinned.some((p) => (p.term || "").toLowerCase() === term.toLowerCase());
}

async function refreshPinState() {
  const pinned = state ? await isPinned(state.term) : false;
  els.pinBtn.classList.toggle("active", pinned);
  els.pinBtn.textContent = pinned ? "\ud83d\udccc Pinned" : "\ud83d\udccc Pin";
}

async function togglePin() {
  if (!state || !state.fullText) return;
  const pinned = await getPinned();
  const existing = pinned.find(
    (p) => (p.term || "").toLowerCase() === state.term.toLowerCase()
  );
  let next;
  if (existing) {
    next = pinned.filter((p) => p !== existing);
  } else {
    next = [
      { term: state.term, response: state.fullText, depth: state.depth, ts: Date.now() },
      ...pinned
    ];
    window.ELI5.bumpMetric("pins");
  }
  await chrome.storage.local.set({ [PINNED_KEY]: next });
  await refreshPinState();
}

async function unpin(term) {
  const pinned = await getPinned();
  const next = pinned.filter(
    (p) => (p.term || "").toLowerCase() !== term.toLowerCase()
  );
  await chrome.storage.local.set({ [PINNED_KEY]: next });
}

// ---- Export ----
function csvCell(v) {
  const s = String(v == null ? "" : v);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function download(filename, text, mime) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportGlossary(format) {
  const [pinned, history] = await Promise.all([getPinned(), getHistory()]);
  const seen = new Set();
  const all = [];
  [...pinned.map((p) => ({ ...p, pinned: true })), ...history].forEach((it) => {
    const key = (it.term || "").toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    all.push(it);
  });
  if (!all.length) return;

  if (format === "csv") {
    const rows = [["term", "pinned", "date", "explanation"]];
    all.forEach((it) =>
      rows.push([
        it.term,
        it.pinned ? "yes" : "no",
        new Date(it.ts).toISOString(),
        (it.response || "").replace(/\s+/g, " ").trim()
      ])
    );
    const csv = rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
    download("eli5-glossary.csv", csv, "text/csv");
  } else {
    let md = `# ELI5 Glossary\n\n_Exported ${new Date().toLocaleString()}_\n\n`;
    all.forEach((it) => {
      md += `## ${it.term}${it.pinned ? " \ud83d\udccc" : ""}\n\n${it.response}\n\n---\n\n`;
    });
    download("eli5-glossary.md", md, "text/markdown");
  }
  window.ELI5.bumpMetric("exports");
}

// ---- History / glossary rendering ----
function formatTime(ts) {
  try {
    return new Date(ts).toLocaleString();
  } catch (_) {
    return "";
  }
}

function makeHistoryLi(item, opts) {
  const li = document.createElement("li");
  li.className = "history-item";

  const main = document.createElement("div");
  main.className = "h-main";

  const term = document.createElement("div");
  term.className = "h-term";
  term.textContent = item.term;

  const meta = document.createElement("div");
  meta.className = "h-meta";
  const badge = item.rating === 1 ? " \u00b7 \ud83d\udc4d" : item.rating === -1 ? " \u00b7 \ud83d\udc4e" : "";
  meta.textContent = formatTime(item.ts) + badge;

  main.appendChild(term);
  main.appendChild(meta);
  main.addEventListener("click", () => showHistoryItem(item));
  li.appendChild(main);

  if (opts && opts.unpin) {
    const btn = document.createElement("button");
    btn.className = "ghost-btn";
    btn.title = "Unpin";
    btn.textContent = "\u2715";
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      await unpin(item.term);
      await renderHistory();
      await refreshPinState();
    });
    li.appendChild(btn);
  }
  return li;
}

async function renderHistory() {
  const [history, pinned] = await Promise.all([getHistory(), getPinned()]);

  els.pinnedList.innerHTML = "";
  els.historyList.innerHTML = "";

  if (pinned.length) {
    els.pinnedEmpty.classList.add("hidden");
    pinned.forEach((it) => els.pinnedList.appendChild(makeHistoryLi(it, { unpin: true })));
  } else {
    els.pinnedEmpty.classList.remove("hidden");
  }

  if (history.length) {
    els.historyEmpty.classList.add("hidden");
    history.forEach((it) => els.historyList.appendChild(makeHistoryLi(it)));
  } else {
    els.historyEmpty.classList.remove("hidden");
  }
}

async function showHistoryItem(item) {
  const settings = await window.ELI5.getSettings();
  const depth = item.depth || settings.depth || "standard";

  state = {
    term: item.term,
    pageTitle: "",
    pageUrl: "",
    id: Date.now(),
    depth,
    fullText: item.response,
    messages: [
      { role: "system", content: buildSystemPrompt(depth) },
      userMessageForTerm(item.term, "", ""),
      { role: "assistant", content: item.response }
    ]
  };

  els.termBar.classList.remove("hidden");
  els.termText.textContent = item.term;
  els.termText.title = item.term;
  if (els.searchInput) els.searchInput.value = item.term;
  setDepthUI(depth);
  showOnly(els.resultState);
  els.loading.classList.add("hidden");
  els.followups.innerHTML = "";
  els.content.innerHTML = window.renderMarkdown(item.response);

  resetFeedbackUI();
  if (item.rating === 1) els.thumbUp.classList.add("active");
  else if (item.rating === -1) els.thumbDown.classList.add("active");

  await refreshPinState();
  els.answerBar.classList.remove("hidden");
  els.followBar.classList.remove("hidden");
  window.ELI5.bumpMetric("historyReuse");
}

async function toggleHistory() {
  if (!els.historyState.classList.contains("hidden")) {
    // Already showing history -> go back to the current result/empty view.
    loadPending();
    return;
  }
  await renderHistory();
  els.termBar.classList.add("hidden");
  showOnly(els.historyState);
}

// ---- Init + wiring ----
async function initSettings() {
  const s = await window.ELI5.getSettings();
  window.ELI5.applyTheme(s.theme);
  setDepthUI(s.depth);
}

els.settingsBtn.addEventListener("click", () => chrome.runtime.openOptionsPage());
els.openOptionsBtn.addEventListener("click", () => chrome.runtime.openOptionsPage());
els.historyBtn.addEventListener("click", toggleHistory);
els.clearHistoryBtn.addEventListener("click", clearHistory);
els.exportMdBtn.addEventListener("click", () => exportGlossary("md"));
els.exportCsvBtn.addEventListener("click", () => exportGlossary("csv"));

els.reexplainBtn.addEventListener("click", () => {
  if (state && state.term)
    explain({
      term: state.term,
      pageTitle: state.pageTitle || "",
      pageUrl: state.pageUrl || "",
      id: Date.now(),
      depth: state.depth,
      source: "reexplain"
    });
});
els.retryBtn.addEventListener("click", () => {
  if (state && state.term)
    explain({
      term: state.term,
      pageTitle: state.pageTitle || "",
      pageUrl: state.pageUrl || "",
      id: Date.now(),
      depth: state.depth,
      source: "reexplain"
    });
  else loadPending();
});

els.thumbUp.addEventListener("click", () => setFeedback(1));
els.thumbDown.addEventListener("click", () => setFeedback(-1));
els.copyBtn.addEventListener("click", copyAnswer);
els.pinBtn.addEventListener("click", togglePin);

els.followChips.addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (chip && !chip.disabled) askFollowUp(chip.dataset.follow);
});
els.followSendBtn.addEventListener("click", () => askFollowUp(els.followInput.value));
els.followInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    askFollowUp(els.followInput.value);
  }
});

// Manual search from the input box.
function submitSearch() {
  const term = els.searchInput.value.trim();
  if (!term) {
    els.searchInput.focus();
    return;
  }
  explain({ term, pageTitle: "", pageUrl: "", id: Date.now(), source: "typed" });
}

els.searchBtn.addEventListener("click", submitSearch);
els.searchInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    submitSearch();
  }
});

initSettings();
loadPending();
