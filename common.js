// common.js — shared settings, opt-in metrics, theming, depth presets, and
// human-readable error classification. Loaded by both the side panel and the
// options page (exposes a small `window.ELI5` namespace).

(function () {
  const SETTINGS_KEY = "eli5Settings";
  const METRICS_KEY = "eli5Metrics";

  const DEFAULT_SETTINGS = {
    depth: "standard", // "simpler" | "standard" | "deeper"
    theme: "system", // "system" | "dark" | "light"
    telemetry: false // opt-in, local-only usage insights
  };

  const DEPTH_LABELS = {
    simpler: "Simpler",
    standard: "Standard",
    deeper: "Deeper"
  };

  // Injected into the system prompt to steer reading level.
  const DEPTH_DIRECTIVE = {
    simpler:
      "Audience: a curious 10-year-old. Use very short sentences and everyday words. Always lead the simple section with a friendly, concrete analogy. Keep technical depth minimal and avoid jargon everywhere.",
    standard:
      "Audience: a general adult reader. Balance approachability with accuracy. Use an analogy in the simple section only when the term is genuinely complex or abstract.",
    deeper:
      "Audience: a knowledgeable reader who wants depth. Use precise terminology, explain the underlying mechanisms, trade-offs, and edge cases. Keep the simple section brief, but make the technical section thorough."
  };

  async function getSettings() {
    const data = await chrome.storage.local.get(SETTINGS_KEY);
    return Object.assign({}, DEFAULT_SETTINGS, data[SETTINGS_KEY] || {});
  }

  async function saveSettings(partial) {
    const current = await getSettings();
    const next = Object.assign({}, current, partial);
    await chrome.storage.local.set({ [SETTINGS_KEY]: next });
    return next;
  }

  const DEFAULT_METRICS = {
    explanations: 0,
    typedLookups: 0,
    contextLookups: 0,
    followUps: 0,
    thumbsUp: 0,
    thumbsDown: 0,
    reexplains: 0,
    historyReuse: 0,
    copies: 0,
    pins: 0,
    exports: 0,
    errors: 0,
    firstUsedTs: 0,
    lastUsedTs: 0
  };

  async function getMetrics() {
    const data = await chrome.storage.local.get(METRICS_KEY);
    return Object.assign({}, DEFAULT_METRICS, data[METRICS_KEY] || {});
  }

  // Increment a metric — but only if the user opted in. This is the single
  // gate that keeps usage insights local and opt-in.
  async function bumpMetric(name, n = 1) {
    const settings = await getSettings();
    if (!settings.telemetry) return;
    const metrics = await getMetrics();
    if (typeof metrics[name] !== "number") metrics[name] = 0;
    metrics[name] += n;
    const now = Date.now();
    if (!metrics.firstUsedTs) metrics.firstUsedTs = now;
    metrics.lastUsedTs = now;
    await chrome.storage.local.set({ [METRICS_KEY]: metrics });
  }

  async function resetMetrics() {
    await chrome.storage.local.set({
      [METRICS_KEY]: Object.assign({}, DEFAULT_METRICS)
    });
  }

  // Map an HTTP status / error into a friendly {title, message, hint}.
  function classifyError(status, statusText, detail) {
    const text = (detail || "").toString();
    const d = text.toLowerCase();

    if (!status) {
      return {
        title: "Can't reach your model",
        message: "The request didn't get a response.",
        hint: "Check your internet connection and that your endpoint URL is correct and reachable."
      };
    }
    if (status === 401 || status === 403) {
      return {
        title: "Authentication failed",
        message: "Your API key was rejected by Azure.",
        hint: "Open Settings and re-check the API key. Make sure it belongs to the same Azure resource as your endpoint."
      };
    }
    if (status === 404) {
      return {
        title: "Model or endpoint not found",
        message: "Azure couldn't find that deployment or path.",
        hint: "Check the deployment/model name, and that the endpoint URL includes /openai/responses and a valid api-version."
      };
    }
    if (status === 429) {
      return {
        title: "Rate limit reached",
        message: "Requests are coming in too fast, or your deployment is out of quota.",
        hint: "Wait a few seconds and try again, or raise the quota for your deployment in Azure."
      };
    }
    if (status === 400) {
      let hint = "Check the deployment name and the api-version in your endpoint URL.";
      if (d.includes("api-version")) {
        hint = "The api-version in your endpoint URL may be unsupported. Try a current Responses API version.";
      }
      return {
        title: "Request was rejected",
        message: text || "The model rejected the request.",
        hint
      };
    }
    if (status >= 500) {
      return {
        title: "Azure had a problem",
        message: `The service returned ${status} ${statusText || ""}`.trim() + ".",
        hint: "This is usually temporary. Wait a moment and try again."
      };
    }
    return {
      title: "Something went wrong",
      message:
        `${status} ${statusText || ""}`.trim() +
        (text ? ` — ${text}` : ""),
      hint: "Try again. If it keeps happening, re-check your Settings."
    };
  }

  // Apply a theme by toggling a data-theme attribute. "system" removes the
  // attribute so the prefers-color-scheme media query takes over.
  function applyTheme(theme) {
    const root = document.documentElement;
    if (theme === "light" || theme === "dark") {
      root.setAttribute("data-theme", theme);
    } else {
      root.removeAttribute("data-theme");
    }
  }

  window.ELI5 = {
    DEFAULT_SETTINGS,
    DEPTH_LABELS,
    DEPTH_DIRECTIVE,
    getSettings,
    saveSettings,
    getMetrics,
    bumpMetric,
    resetMetrics,
    classifyError,
    applyTheme
  };
})();
