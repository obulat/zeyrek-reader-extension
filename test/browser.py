# /// script
# requires-python = ">=3.10"
# dependencies = ["playwright"]
# ///
"""Loads the built extension in Playwright's Chromium, Shift-hovers words of a Turkish
page, and opens the popup on it.

    scripts/build.sh
    uvx playwright install chromium
    uv run test/browser.py [--screenshots DIR]
"""

import argparse
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

EXTENSION = Path(__file__).resolve().parent.parent / "extension"
URL = "https://turkce.test/"
PAGE = """<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Deneme</title>
<style>body { font: 20px/1.6 Georgia, serif; max-width: 640px; margin: 40px auto }</style>
</head><body>
<h1>Kitaplar ve okurlar</h1>
<p>Kitaplarımızı <a href="#">okuyamadıklarından</a> çok üzüldüler. Çocuklar bahçede
elmaları yediler.</p>
<p>Yüzmeyi sevdiğimiz için her yaz denize gidiyoruz. 📚 Kitapçılar da kalabalıktı.</p>
</body></html>"""

# The center of the first occurrence of a word in the page.
WORD_CENTER = """(word) => {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode()); ) {
    const index = node.data.indexOf(word);
    if (index < 0) continue;
    const range = document.createRange();
    range.setStart(node, index);
    range.setEnd(node, index + word.length);
    const rect = range.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  }
}"""

# The popup lists the words of the active tab. Opened as a tab itself, it's the active
# tab, so it's given the page's tab instead.
OTHER_TAB = """
const query = chrome.tabs.query.bind(chrome.tabs);
chrome.tabs.query = async () => {
  const self = await chrome.tabs.getCurrent();
  return (await query({})).filter((tab) => tab.id !== self.id);
};
"""


def main(screenshots: Path | None) -> None:
    with sync_playwright() as playwright:
        context = playwright.chromium.launch_persistent_context(
            tempfile.mkdtemp(),
            channel="chromium",
            headless=True,
            args=[
                f"--disable-extensions-except={EXTENSION}",
                f"--load-extension={EXTENSION}",
            ],
            viewport={"width": 900, "height": 600},
        )
        context.route(
            f"{URL}**",
            lambda route: route.fulfill(body=PAGE, content_type="text/html; charset=utf-8"),
        )
        worker = (
            context.service_workers[0]
            if context.service_workers
            else context.wait_for_event("serviceworker")
        )
        for blank in context.pages:
            blank.close()

        page = context.new_page()
        errors = []
        page.on("console", lambda message: message.type == "error" and errors.append(message.text))
        page.goto(URL)

        tooltip = page.locator("zeyrek-reader-tooltip .tip")
        for word, lemma in [
            ("okuyamadıklarından", "okumak"),
            ("Kitaplarımızı", "kitap"),
            ("sevdiğimiz", "sevmek"),
        ]:
            center = page.evaluate(WORD_CENTER, word)
            page.mouse.move(10, 10)
            page.keyboard.down("Shift")
            page.mouse.move(center["x"], center["y"])
            tooltip.wait_for(state="visible", timeout=10_000)
            assert tooltip.locator(".word").inner_text() == word
            assert tooltip.locator(".lemma").inner_text().startswith(lemma)
            if screenshots:
                page.screenshot(path=screenshots / f"hover-{lemma}.png")
            page.keyboard.up("Shift")
            page.keyboard.press("Escape")
            assert not tooltip.is_visible()
        print("hover: ok")

        popup = context.new_page()
        popup.set_viewport_size({"width": 404, "height": 600})
        popup.add_init_script(OTHER_TAB)
        popup.goto(f"chrome-extension://{worker.url.split('/')[2]}/popup.html")
        popup.wait_for_selector("#lemmas li", timeout=10_000)
        assert popup.locator("#lemmas li .lemma").first.inner_text() == "kitap"
        if screenshots:
            popup.screenshot(path=screenshots / "popup.png")
        popup.fill("#filter", "elma")
        assert popup.locator("#lemmas li:visible .lemma").all_inner_texts() == ["elma"]
        print("popup: ok")

        assert not errors, errors
        context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--screenshots", type=Path, help="Where to save screenshots")
    main(parser.parse_args().screenshots)
