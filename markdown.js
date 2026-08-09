// Minimal, XSS-safe Markdown renderer.
// Strategy: escape ALL HTML first, then apply formatting on the escaped text.
// Because raw "<", ">", "\"" are already turned into entities, any injected
// markup from the model output cannot break out into real HTML/attributes.

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Inline formatting: code, links, bold, italic. Input is already escaped.
function renderInline(text) {
  // Inline code `...`
  text = text.replace(/`([^`]+)`/g, (_m, code) => `<code>${code}</code>`);

  // Links [label](url) — only allow http(s) URLs.
  text = text.replace(
    /\[([^\]]+)\]\(([^)\s]+)\)/g,
    (match, label, url) => {
      // url is already HTML-escaped; validate protocol on the escaped string.
      if (!/^https?:\/\//i.test(url)) return match;
      return `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    }
  );

  // Bold **text**
  text = text.replace(/\*\*([^*]+)\*\*/g, (_m, t) => `<strong>${t}</strong>`);

  // Italic *text* (avoid matching bold leftovers)
  text = text.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, (_m, pre, t) => `${pre}<em>${t}</em>`);

  return text;
}

function renderMarkdown(md) {
  const escaped = escapeHtml(md);
  const lines = escaped.split(/\r?\n/);

  const html = [];
  let listOpen = false;
  let paragraph = [];

  const flushParagraph = () => {
    if (paragraph.length) {
      html.push(`<p>${renderInline(paragraph.join(" "))}</p>`);
      paragraph = [];
    }
  };
  const closeList = () => {
    if (listOpen) {
      html.push("</ul>");
      listOpen = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();

    // Headings
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      flushParagraph();
      closeList();
      const level = Math.min(heading[1].length, 6);
      html.push(`<h${level}>${renderInline(heading[2].trim())}</h${level}>`);
      continue;
    }

    // List items
    const listItem = /^\s*[-*+]\s+(.*)$/.exec(line);
    if (listItem) {
      flushParagraph();
      if (!listOpen) {
        html.push("<ul>");
        listOpen = true;
      }
      html.push(`<li>${renderInline(listItem[1].trim())}</li>`);
      continue;
    }

    // Numbered list items -> keep as paragraph-style lines
    if (line.trim() === "") {
      flushParagraph();
      closeList();
      continue;
    }

    // Regular text line -> accumulate into a paragraph
    closeList();
    paragraph.push(line.trim());
  }

  flushParagraph();
  closeList();

  return html.join("\n");
}

// Expose for the side panel.
window.renderMarkdown = renderMarkdown;
