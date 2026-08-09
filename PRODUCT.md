# ELI5 — Product Brief

*Understand anything on the web, at the depth you need, without leaving the page.*

---

## Executive summary

Readers constantly hit unfamiliar words and jargon online and pay a “tab tax” to look them up — breaking focus and landing on answers that are either too shallow or too dense. **ELI5** is a browser extension that explains any selected term *in place*: a five‑year‑old‑simple summary **and** the real technical detail, streamed into a side panel. Users can dial the depth, ask follow‑ups, rate answers, and pin explanations into a personal glossary. It runs on each user's **own** Azure OpenAI model, so credentials and content stay local. The result is comprehension without context‑switching — and a lightweight learning surface that turns one‑off lookups into lasting vocabulary.

---

## Press release

**FOR IMMEDIATE RELEASE**

**ELI5 turns every confusing word on the web into an instant, right‑sized explanation — without leaving the page.**

Today we're introducing ELI5, a browser extension that makes the entire web easier to understand. Select any word, phrase, or acronym, right‑click, and ELI5 streams a clear explanation into a side panel — from a simple, analogy‑led summary to the precise technical truth, with reputable links. Readers choose the depth (Simpler, Standard, or Deeper), ask natural follow‑up questions, and pin the best explanations into a personal glossary they can export anytime.

Unlike tools that route your reading through their servers, ELI5 connects to your **own** AI model and keeps your key on your device. There's no account and no backend — install it, add your model, and start understanding.

“The best learning tools disappear into the moment,” said the ELI5 team. “We wanted to remove the tax you pay every time you stop, open a tab, and search. With ELI5 the explanation comes to you — at the level you actually need — and stays out of the way.”

ELI5 is available now as an unpacked Chromium extension.

---

## 1. Problem

While reading online — articles, docs, dashboards, code — people repeatedly meet terms they don't know. The default fix is to leave the page and search, which breaks flow and returns answers at the wrong altitude: too basic for an expert, too dense for a newcomer. **Readers lack a fast, in‑context way to understand unfamiliar terms at the depth they need — without leaving the page.**

---

## 2. Personas

**Priya — The Curious Learner**
- Reads widely outside her expertise and is building vocabulary in new domains.
- Wants simple, analogy‑led explanations she can picture — and a way to revisit past lookups.
- Frustration: most explanations assume the jargon she's trying to learn.

**Sam — The Technical IC**
- Reads docs, RFCs, and acronym‑dense material.
- Wants the accurate technical explanation plus sources — and to ask follow‑ups without opening five tabs.
- Frustration: “dumbed‑down” answers waste time; deep dives cost momentum.

**Alex — The Privacy‑Conscious Professional**
- Handles sensitive material and won't send it to third‑party services.
- Wants to use their own model and keep credentials local.
- Frustration: most AI tools route data through a vendor's servers.

---

## 3. User stories

- *As Priya,* I select a word and get a simple, analogy‑led explanation — then pin it to a glossary I can revisit and export.
- *As Sam,* the same lookup shows precise technical detail and links, and I can ask follow‑ups (or go *Deeper*) in context.
- *As Alex,* I connect my own AI model and keep my key on my machine, so nothing routes through a third party.

---

## 4. What it does

| Capability | What it does | Serves |
|---|---|---|
| Right‑click / type to explain | Explain selected text, or type a term directly | All |
| Five‑section answer | Simple → Technical → Examples → Notes → Learn more | Priya + Sam |
| Depth control | Re‑explain at *Simpler*, *Standard*, or *Deeper* | All |
| Follow‑up questions | Preset chips + free text, with full conversation context | Sam + Priya |
| Smart analogies | Analogy only when it aids understanding; proper nouns stay accurate | Priya + Sam |
| Pin & glossary + export | Build a personal glossary; export to Markdown / CSV | Priya |
| Feedback (👍/👎) & copy | Rate answers; copy as Markdown | All |
| Bring‑your‑own‑model, local key | Own Azure OpenAI endpoint; credentials never leave the device | Alex |
| Guided onboarding & clear errors | 4‑step setup; friendly, actionable error messages | All |
| Theme + opt‑in local insights | System/dark/light; private usage counts, off by default | All |
| Streaming + XSS‑safe rendering | Word‑by‑word answers; escaped HTML, `http(s)` links only | All |

---

## 5. User experience

**Design principles**
- **In‑context, not in‑the‑way.** The side panel keeps the source page visible; you read and learn side‑by‑side.
- **Right altitude, every time.** One answer serves both "just tell me simply" and "give me the real detail," so users don't have to choose the depth up front.
- **Honesty over cuteness.** Analogies are used only when they *aid* understanding; for a book title or proper noun, the tool answers plainly and correctly instead of forcing a metaphor.
- **Instant and alive.** The panel opens on the same click as the request (preserving the browser's user‑gesture requirement), and streaming makes the wait feel productive.
- **Low commitment.** No account, no backend — install, add your model, go.

**Key flow**
1. Highlight text → right‑click → **ELI5** (or type a term in the panel).
2. The panel opens immediately and streams the five‑section answer.
3. Adjust depth, ask a follow‑up, rate it, or **pin** it to your glossary.
4. Reopen or export past lookups anytime.

---

## 6. Success metrics

**Activation**
- % of installs that complete model configuration (first successful explanation).
- Time‑to‑first‑explanation after install.

**Engagement**
- Explanations per active user per week.
- Follow‑ups per explanation (depth of engagement).
- Ratio of context‑menu vs. typed lookups; glossary reuse rate.

**Quality / satisfaction**
- 👍/👎 helpful rate per explanation (now measured directly, opt‑in and local).
- Re‑explain and depth‑change rate (proxy for "the first altitude wasn't right").
- Pins per active user (which answers are worth keeping).

**Retention**
- W1 / W4 retention of configured users.

---

## 7. Impact

- **Reduced context switching.** Lookups happen in‑page, preserving reading flow and cutting the tab‑hopping tax.
- **Comprehension at both ends.** Non‑experts get an accessible on‑ramp; experts get technical accuracy and sources — from a single action.
- **Privacy as a differentiator.** A bring‑your‑own‑model, local‑credential design appeals to privacy‑conscious and enterprise‑adjacent users who can't send data to shared services.
- **Reusable learning surface.** History turns one‑off lookups into a lightweight personal glossary.

---

## 8. Learnings

**Product**
- *Depth is a spectrum, not a setting.* The winning move was to deliver simple *and* technical in one response rather than making users pick — it removed a decision and satisfied opposite personas simultaneously.
- *Forced analogies backfire.* Early versions always led with a kid‑style analogy; for proper nouns (e.g., a book title) this produced cute‑but‑wrong answers. The fix — analogies only when they genuinely aid understanding — improved trust. **Accuracy beats charm.**
- *Meet users where the friction is.* Adding a type‑to‑explain box captured intent that selection‑only missed (things heard, not read).
- *Memory creates stickiness.* A simple last‑10 history quietly turned a utility into a habit and a personal glossary.

**Technical / UX**
- *Respect platform constraints.* The side panel must be opened synchronously within the user's click gesture; awaiting storage first silently broke "open on click." Small platform rules can make or break the core experience.
- *Perceived performance matters.* Streaming tokens made responses feel fast even before completion.
- *Trust is designed in.* Local‑only credentials and an XSS‑safe renderer were product features, not just engineering hygiene.

**If continued**
- Add an inline (in‑page popover) mode for even lighter lookups.
- Sync the glossary across devices for signed‑in users.
- Use opt‑in feedback signals to auto‑tune prompts per user.
