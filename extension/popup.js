// Lists the lemmas of the words of the page in the active tab, most frequent first.

const $ = (selector) => document.querySelector(selector);

const hover = $("#hover");
chrome.storage.local.get({ hover: true }).then((settings) => (hover.checked = settings.hover));
hover.addEventListener("change", () => chrome.storage.local.set({ hover: hover.checked }));

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function render({ lemmas, unknown }) {
  const words = lemmas.reduce((sum, { count }) => sum + count, 0);
  $("#status").textContent = `${lemmas.length} lemmas of ${words} words`;
  const items = lemmas.map(({ lemma, pos, count, forms }) => {
    const item = element("li", "", "");
    item.append(
      element("span", "lemma", lemma),
      element("span", "pos", pos),
      element("span", "count", count),
      element("div", "forms", forms.map(({ word, count }) => `${word} ${count}`).join(", ")),
    );
    item.dataset.search = [lemma, ...forms.map(({ word }) => word)].join(" ").toLocaleLowerCase("tr");
    return item;
  });
  $("#lemmas").replaceChildren(...items);

  const filter = $("#filter");
  filter.hidden = false;
  filter.addEventListener("input", () => {
    const query = filter.value.toLocaleLowerCase("tr");
    for (const item of items) item.hidden = !item.dataset.search.includes(query);
  });

  if (unknown.length) {
    $("#unknown").hidden = false;
    $("#unknown summary").textContent = `${unknown.length} words without analyses`;
    $("#unknown p").textContent = unknown.map(({ word, count }) => `${word} ${count}`).join(", ");
  }
}

async function analyze(text) {
  $("#status").textContent = "Analyzing…";
  $("#anyway").hidden = true;
  const response = await chrome.runtime.sendMessage({ type: "lemmas", text });
  if (response?.error) throw new Error(response.error);
  render(response.result);
}

async function main() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let page;
  try {
    page = await chrome.tabs.sendMessage(tab.id, { type: "page" });
  } catch {
    $("#status").textContent = "The extension can't read this page.";
    return;
  }
  if (page.turkish) return analyze(page.text);
  $("#status").textContent = "This page doesn't look Turkish.";
  $("#anyway").hidden = false;
  $("#anyway").addEventListener("click", () => analyze(page.text).catch(showError));
}

function showError(error) {
  $("#status").textContent = `Couldn't analyze the page: ${error.message}`;
}

main().catch(showError);
