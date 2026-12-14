# ELI5 — Explain Like I'm Five

A Chromium (Chrome/Edge) browser extension that turns any word or phrase on a web page into a clear, friendly explanation. Select text, right‑click **ELI5**, and an AI‑generated explanation streams into a side panel — from a five‑year‑old‑friendly summary all the way to the technical details.

Powered by your own Azure OpenAI (Microsoft Foundry) model, so your data and API key stay under your control.

![ELI5's side panel next to an article, explaining the term OAuth in five sections from a simple analogy to technical detail.](docs/screenshots/cover.webp)

![A full browser window with an admin guide on the left and the ELI5 side panel explaining OAuth on the right.](docs/screenshots/in-context.webp)
<sub>The explanation sits next to what you’re reading, not in a new tab.</sub>

The case study: [ananddeshpande.in/projects/eli5](https://ananddeshpande.in/projects/eli5/)

---

## Features

- **Right‑click to explain** — Select any text on a page, right‑click, and choose `ELI5: Explain "…"`.
- **Auto‑opening side panel** — The panel opens instantly on click and streams the answer word‑by‑word.
- **Type‑to‑explain** — Don't want to select text? Type any word or term directly into the search box in the panel.
- **Five structured sections** for every explanation:
  1. **Simple explanation** — plain language; uses a kid‑friendly analogy *only* when the term is complex or technical, otherwise a short, direct answer.
  2. **Detailed / Technical explanation** — the accurate, real‑terminology version.
  3. **Examples** — concrete examples or analogies.
  4. **Notes** — interesting or surprising facts.
  5. **Learn more** — reputable links (Wikipedia, official docs, etc.).
- **Depth control (Simpler / Standard / Deeper)** — Pick the reading level per answer, or set a default. Changing depth instantly re‑explains the current term.
- **Follow‑up questions** — Keep the conversation going with preset chips (*Explain more*, *Another analogy*, *Why it matters*, *Simpler*) or a free‑text box. Follow‑ups remember the full context.
- **Thumbs‑up / thumbs‑down feedback** — Rate any answer; the rating is remembered with the history entry.
- **Copy** — Copy the full answer as Markdown with one click.
- **Pin & glossary** — Pin explanations to build a personal glossary that never expires, and **export** the whole glossary + history to **Markdown** or **CSV**.
- **Guided onboarding & human‑readable errors** — A 4‑step setup guide on the Options page, and friendly, actionable error messages (auth, not‑found, rate‑limit, network, …) instead of raw status codes.
- **Dark / light theme** — Follows your system by default, with explicit Dark or Light overrides.
- **Search history** — Remembers your last 10 lookups with one‑click re‑explain and a **Clear history** option.
- **Opt‑in local usage insights** — Optionally count how you use ELI5 (explanations, follow‑ups, helpful rate, …) shown on the Options page. **Off by default and never leaves your device.**
- **Bring your own model** — Each user connects to their own Azure OpenAI endpoint, deployment, and API key.
- **Privacy‑first** — Your endpoint and key are stored locally in the browser (`chrome.storage.local`) and are sent only to your configured Azure endpoint.
- **Safe rendering** — Markdown is rendered with an XSS‑safe renderer (HTML is escaped; only `http(s)` links are allowed).

---

## How it works

```
┌──────────────┐   right-click / type    ┌──────────────┐   Responses API (SSE)   ┌───────────────────┐
│  Web page    │ ──────────────────────► │  Side panel  │ ──────────────────────► │  Azure OpenAI     │
│  selection   │                         │  (sidepanel) │ ◄────────────────────── │  (your model)     │
└──────────────┘                         └──────────────┘   streamed tokens        └───────────────────┘
        ▲                                       │
        │  context menu click (background.js)   │  renders 5 sections + saves to history
        └───────────────────────────────────────┘
```

1. **`background.js`** (service worker) creates the right‑click menu and, on click, opens the side panel *synchronously* (to preserve the user gesture) and stashes the selected term in `chrome.storage.session`.
2. **`sidepanel.js`** reads the pending request (on load and via a `storage.onChanged` listener), builds the request, and calls the Azure OpenAI **Responses API** with `stream: true`.
3. The server‑sent events are parsed for `response.output_text.delta` events and rendered incrementally into the panel.
4. Successful explanations are saved to the last‑10 **history** list in `chrome.storage.local`.

---

## Project structure

| File | Purpose |
|------|---------|
| `manifest.json` | MV3 manifest — permissions, background worker, side panel, options page, icons. |
| `background.js` | Service worker: context menu + opens the side panel and passes the term. |
| `common.js` | Shared `window.ELI5` module: settings, opt‑in metrics, depth presets, theming, and human‑readable error classification. |
| `sidepanel.html` / `sidepanel.css` / `sidepanel.js` | The side panel UI, styling, streaming logic, follow‑ups, feedback, pin/glossary, export, and search box. |
| `options.html` / `options.css` / `options.js` | Settings page: endpoint / model / API key, onboarding, preferences (depth/theme/insights), usage insights, and data clearing. |
| `markdown.js` | Minimal XSS‑safe Markdown → HTML renderer. |
| `icons/` | Extension icons (16 / 48 / 128 px lightbulb design). |

---

## Prerequisites

- A Chromium‑based browser (Google Chrome or Microsoft Edge).
- An **Azure OpenAI** (Microsoft Foundry) resource with a deployed model that supports the **Responses API**, and:
  - The resource **endpoint** (e.g. `https://<your-resource>.cognitiveservices.azure.com/openai/responses?api-version=2025-04-01-preview`)
  - The **deployment / model name** (e.g. `gpt-5.4-nano`)
  - An **API key** for the resource

---

## Setup

### 1. Load the extension

1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode** (top‑right).
3. Click **Load unpacked** and select this project folder (the one containing `manifest.json`).
4. The **ELI5** lightbulb icon appears in your toolbar.

### 2. Configure your model

1. Right‑click the ELI5 icon → **Options** (or click the ⚙ in the side panel).
2. Enter your:
   - **Endpoint** (full Responses API URL)
   - **Model** (deployment name)
   - **API key**
3. Click **Test connection** to verify, then **Save**.

Your settings are stored locally in the browser and never leave your machine except in calls to your own Azure endpoint.

---

## Usage

**From a page selection**
1. Highlight a word or phrase on any web page.
2. Right‑click → `ELI5: Explain "…"`.
3. The side panel opens and streams the explanation.

**From the search box**
1. Open the side panel (click the toolbar icon).
2. Type a word or term in the search box and click **Explain** (or press Enter).

**History & glossary**
- Click the ◷ history icon to see your **pinned glossary** and last 10 lookups.
- Click any item to reopen it (follow‑ups still work from reopened items).
- **Pin** an answer to keep it in your glossary; **Export .md** / **Export .csv** to download everything.
- Use **Clear history** / **Clear pinned glossary** (also on the Options page) to remove saved data.

**Depth & follow‑ups**
- Use the **Simpler · Standard · Deeper** control in the panel to re‑explain at a different level; set the default on the Options page.
- After an answer, tap a follow‑up chip or type your own question to dig deeper in context.

---

## Privacy & security

- **Local storage only** — Your endpoint, model, and API key live in `chrome.storage.local` on your device.
- **Direct to your endpoint** — Requests go only to the Azure endpoint you configure (allowed hosts: `*.cognitiveservices.azure.com`, `*.openai.azure.com`).
- **No third‑party servers** — There is no intermediary backend; the extension talks straight to your Azure resource.
- **XSS‑safe output** — Model output is escaped and rendered through a restricted Markdown renderer that only permits `http(s)` links.

> Note: Because this is a client‑side extension, the API key is readable by anyone with access to your browser profile. Use a key scoped to this purpose and rotate it if needed.

---

## Configuration reference

| Setting | Example | Where stored |
|---------|---------|--------------|
| Endpoint | `https://<resource>.cognitiveservices.azure.com/openai/responses?api-version=2025-04-01-preview` | `chrome.storage.local` → `endpoint` |
| Model | `gpt-5.4-nano` | `chrome.storage.local` → `model` |
| API key | `••••••••` (sent as `api-key` header) | `chrome.storage.local` → `apiKey` |
| History | last 10 terms + answers + rating | `chrome.storage.local` → `eli5History` |
| Pinned glossary | pinned terms + answers | `chrome.storage.local` → `eli5Pinned` |
| Preferences | depth, theme, insights opt‑in | `chrome.storage.local` → `eli5Settings` |
| Usage insights | local aggregate counts (opt‑in) | `chrome.storage.local` → `eli5Metrics` |

---

## Troubleshooting

- **Panel doesn't open on right‑click** — Reload the extension at `chrome://extensions` (this reloads the service worker).
- **"Almost ready" / needs config** — Open Options and fill in endpoint, model, and API key; use **Test connection**.
- **401 / 403 errors** — Check the API key and that the endpoint region/resource matches the key.
- **Empty or stalled response** — Verify the deployment name and that the model supports the Responses API version in the URL.

---

## License

Provided as‑is for personal and portfolio use.
