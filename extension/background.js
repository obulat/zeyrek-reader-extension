// Runs zeyrek's analyzer for the content script and the popup. Chrome stops this
// worker when it's idle, so the analyzer is loaded again with the first message after.

import init, { MorphAnalyzer, resourceFiles } from "./zeyrek/zeyrek_wasm.js";
import { distinctAnalyses, lemmaCounts, wordAt } from "./lib.js";

let analyzer;

async function loadAnalyzer() {
  await init({ module_or_path: chrome.runtime.getURL("zeyrek/zeyrek_wasm_bg.wasm") });
  const files = {};
  await Promise.all(
    Object.entries(resourceFiles()).map(async ([name, path]) => {
      const response = await fetch(chrome.runtime.getURL(`zeyrek/resources/${path}`));
      files[name] = new Uint8Array(await response.arrayBuffer());
    }),
  );
  return new MorphAnalyzer(files);
}

// The analyses of the texts analyzed last, as a block of a page is hovered word by word.
const recent = new Map();
const RECENT_TEXTS = 20;

async function analyze(text) {
  let sentences = recent.get(text);
  if (sentences) {
    recent.delete(text);
  } else {
    analyzer ??= loadAnalyzer().catch((error) => {
      analyzer = undefined;
      throw error;
    });
    sentences = (await analyzer).analyzeSentences(text);
    if (recent.size === RECENT_TEXTS) recent.delete(recent.keys().next().value);
  }
  recent.set(text, sentences);
  return sentences;
}

const handlers = {
  // The word at a string index of a text, with its analyses without repeats, the
  // most likely one first.
  async wordAt({ text, index }) {
    const word = wordAt(await analyze(text), index);
    return word && { ...word, analyses: distinctAnalyses(word) };
  },
  // The lemmas of the words of a text.
  async lemmas({ text }) {
    return lemmaCounts(await analyze(text));
  },
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const handler = handlers[message?.type];
  if (!handler) return false;
  handler(message).then(
    (result) => sendResponse({ result }),
    (error) => sendResponse({ error: String(error) }),
  );
  return true;
});
