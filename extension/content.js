// On Turkish pages, shows the analyses of the word under the pointer while Shift is
// held, and gives the popup the page's text. The analyzer runs in the background.

(() => {
  // Text the background analyzes at once: a block of the page, or the page for the popup.
  const MAX_BLOCK = 10_000;
  const MAX_PAGE = 200_000;
  const SKIPPED = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA"]);

  let hoverEnabled = true;
  chrome.storage.local.get({ hover: true }).then(({ hover }) => (hoverEnabled = hover));
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.hover) hoverEnabled = changes.hover.newValue;
    if (!hoverEnabled) hide();
  });

  // Whether the page is in Turkish, from its lang attribute or else from its text.
  let turkish;
  function isTurkish() {
    turkish ??= (async () => {
      const lang = document.documentElement.lang.toLowerCase();
      if (lang === "tr" || lang.startsWith("tr-")) return true;
      const sample = (document.body?.innerText ?? "").slice(0, 5000);
      if (!sample.trim()) return false;
      const { languages } = await chrome.i18n.detectLanguage(sample);
      return languages.some(({ language, percentage }) => language === "tr" && percentage >= 50);
    })();
    return turkish;
  }

  async function send(message) {
    const response = await chrome.runtime.sendMessage(message);
    if (response?.error) throw new Error(response.error);
    return response?.result;
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "page") return false;
    isTurkish().then((turkish) =>
      sendResponse({ turkish, text: (document.body?.innerText ?? "").slice(0, MAX_PAGE) }),
    );
    return true;
  });

  // The text node and offset under a point of the window.
  function caretAt(x, y) {
    if (document.caretPositionFromPoint) {
      const position = document.caretPositionFromPoint(x, y);
      return position && { node: position.offsetNode, offset: position.offset };
    }
    const range = document.caretRangeFromPoint?.(x, y);
    return range && { node: range.startContainer, offset: range.startOffset };
  }

  // The nearest ancestor of a node that isn't laid out inline, such as a paragraph.
  function blockOf(node) {
    let element = node.parentElement;
    while (element && element !== document.body) {
      if (!getComputedStyle(element).display.startsWith("inline")) return element;
      element = element.parentElement;
    }
    return document.body;
  }

  // The text of a block, the index of a text node's offset in it, and where each of
  // its text nodes starts. Sentences that run across links and other inline elements
  // are then analyzed whole. A long block is just the one text node.
  function blockText(node, offset) {
    const walker = document.createTreeWalker(blockOf(node), NodeFilter.SHOW_TEXT, {
      acceptNode: (text) =>
        SKIPPED.has(text.parentElement?.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    const nodes = [];
    let text = "";
    let index = -1;
    for (let current = walker.nextNode(); current; current = walker.nextNode()) {
      if (current === node) index = text.length + offset;
      nodes.push({ node: current, start: text.length });
      text += current.data;
      if (text.length > MAX_BLOCK) return { text: node.data, index: offset, nodes: [{ node, start: 0 }] };
    }
    return { text, index, nodes };
  }

  // The range of the page of text[start, end) of a block.
  function rangeOf(nodes, start, end) {
    const position = (index) => {
      const at = nodes.findLast((entry) => entry.start <= index);
      return [at.node, Math.min(index - at.start, at.node.data.length)];
    };
    const range = document.createRange();
    range.setStart(...position(start));
    range.setEnd(...position(end));
    return range;
  }

  const contains = (rect, x, y) =>
    x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;

  // The tooltip, in a shadow root so that the page's styles don't reach it.
  let host;
  let shownRect;

  function tooltip() {
    if (host) return host.shadowRoot.querySelector(".tip");
    host = document.createElement("zeyrek-reader-tooltip");
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `<style>
      .tip { position: fixed; z-index: 2147483647; max-width: 360px; padding: 8px 10px;
        background: #fffdf7; color: #1d1b16; border: 1px solid #d8d0bd; border-radius: 6px;
        box-shadow: 0 4px 16px rgb(0 0 0 / 0.15); font: 14px/1.4 system-ui, sans-serif; }
      .tip[hidden] { display: none; }
      .word { color: #6b6455; font-size: 12px; }
      .lemma { font-size: 18px; font-weight: 600; }
      .pos { color: #8a5a00; font-size: 12px; margin-left: 6px; }
      .morphemes { font-family: ui-monospace, monospace; font-size: 12px; color: #4a453a; }
      .others { margin-top: 6px; padding-top: 6px; border-top: 1px solid #ece5d3; }
      .others div { font-size: 12px; color: #4a453a; }
    </style><div class="tip" hidden></div>`;
    document.documentElement.append(host);
    return root.querySelector(".tip");
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  }

  // Shows a word's analyses, the most likely one first, below or above its rect.
  function show(word, rect) {
    const tip = tooltip();
    const [best, ...others] = word.analyses;
    const known = best.lemma !== "Unk";
    const lemma = element("div", "lemma", known ? best.lemma : "?");
    tip.replaceChildren(element("div", "word", word.word), lemma);
    if (known) {
      lemma.append(element("span", "pos", best.pos));
      tip.append(element("div", "morphemes", best.morphemes.join(" + ")));
    }
    if (others.length) {
      const list = element("div", "others", "");
      for (const parse of others) {
        list.append(element("div", "", `${parse.lemma} (${parse.pos}): ${parse.morphemes.join(" + ")}`));
      }
      tip.append(list);
    }
    tip.hidden = false;
    const below = rect.bottom + 6;
    tip.style.left = `${Math.max(4, Math.min(rect.left, innerWidth - tip.offsetWidth - 4))}px`;
    tip.style.top = `${below + tip.offsetHeight < innerHeight ? below : rect.top - tip.offsetHeight - 6}px`;
    shownRect = rect;
  }

  function hide() {
    if (host) tooltip().hidden = true;
    shownRect = undefined;
  }

  let pending;

  async function lookUp(x, y) {
    const caret = caretAt(x, y);
    if (!caret || caret.node.nodeType !== Node.TEXT_NODE || host?.contains(caret.node)) return;
    if (!(await isTurkish())) return;
    const { text, index, nodes } = blockText(caret.node, caret.offset);
    if (index < 0) return;
    const word = await send({ type: "wordAt", text, index });
    if (!word) return;
    const rect = rangeOf(nodes, word.start, word.end).getBoundingClientRect();
    if (!contains(rect, x, y)) return;
    const same = shownRect && rect.left === shownRect.left && rect.top === shownRect.top;
    if (!same) show(word, rect);
  }

  document.addEventListener(
    "mousemove",
    (event) => {
      if (!hoverEnabled) return;
      if (!event.shiftKey) {
        if (shownRect && !contains(shownRect, event.clientX, event.clientY)) {
          const tip = tooltip().getBoundingClientRect();
          if (!contains(tip, event.clientX, event.clientY)) hide();
        }
        return;
      }
      if (pending) return;
      pending = requestAnimationFrame(() => {
        pending = undefined;
        lookUp(event.clientX, event.clientY).catch(() => {});
      });
    },
    { passive: true },
  );
  document.addEventListener("keydown", (event) => event.key === "Escape" && hide());
  addEventListener("scroll", hide, { passive: true, capture: true });
})();
