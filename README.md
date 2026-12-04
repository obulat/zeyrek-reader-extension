# Zeyrek Reader

A browser extension for reading Turkish. On a Turkish page, hold <kbd>Shift</kbd> and
point at a word to see its dictionary form, part of speech and morphemes, with the
other analyses the word can have. The toolbar popup lists the lemmas of the page's
words, most frequent first, with the forms each one appears in.

<p align="center">
  <img src="docs/hover.png" alt="A Turkish article with a tooltip over the word Çocukluğumuzda, showing the lemma çocukluk, Noun, and the morphemes Noun + A3sg + P1pl + Loc, with three other possible analyses below" width="620">
</p>

<p align="center">
  <img src="docs/popup.png" alt="The toolbar popup listing 47 lemmas of 52 words: kitap 4 times, as kitapçılar, kitapla and kitapları, then bir, sokak, ara, aramak and more" width="360">
</p>

The words are analyzed in the browser by [zeyrek](https://github.com/obulat/zeyrek),
a Turkish morphological analyzer ported from
[Zemberek](https://github.com/ahmetaa/zemberek-nlp), in Rust compiled to WebAssembly.
Each word is analyzed in its sentence, and the most likely analysis comes first.
Nothing leaves the browser. The extension reads the pages you open, so that it can
analyze them, which is why the browser says it can read your data on all websites; it
sends nothing anywhere and keeps only its one setting.

## Installing

Download `zeyrek-reader-<version>.zip` from the
[latest release](https://github.com/obulat/zeyrek-reader-extension/releases/latest).

- **Chrome, Edge and other Chromium browsers:** unzip it, open `chrome://extensions`,
  turn on Developer mode, choose **Load unpacked**, and select the unzipped folder.
- **Firefox 121 or later:** open `about:debugging#/runtime/this-firefox`, choose
  **Load Temporary Add-on**, and select the zip. Firefox removes temporary add-ons when
  it restarts.

The extension isn't in the Chrome Web Store or on Firefox Add-ons yet.

## Using it

- Hold <kbd>Shift</kbd> and move the pointer over a word. <kbd>Esc</kbd>, scrolling or
  moving away hides the tooltip. The popup has a switch to turn this off.
- Open the popup from the toolbar to see the page's lemmas. Type in its filter to find
  a lemma or a form.
- A page counts as Turkish when its `lang` attribute says so, or else when the
  browser's language detection does. On other pages the popup offers to analyze the
  page anyway.

The tooltip shows Zemberek's morpheme names: `A3pl` is plural, `P1pl` "our", `Acc`
accusative, `Loc` locative, and so on. zeyrek's documentation
[lists them all](https://obulat.github.io/zeyrek/latest/tags.html).

## How it works

- `background.js` loads zeyrek's analyzer, from `extension/zeyrek/`, the first time
  it's needed, and analyzes text for the other scripts. It runs as Chrome's service
  worker and as Firefox's background script. Chrome stops the worker when it's idle,
  and the analyzer loads again, in about 60 ms, with the next word.
- `content.js` decides whether a page is Turkish. With <kbd>Shift</kbd> held, it sends
  the block of text under the pointer, such as a paragraph, to the background, so a
  word is analyzed in its sentence even when the sentence runs across links. The
  tooltip is in a shadow root, out of reach of the page's styles.
- `popup.js` asks the content script for the page's text and lists its lemmas.
- `lib.js` has the code that doesn't need a browser, and is tested in Node.

## Building

The analyzer comes from `zeyrek-wasm` in a checkout of zeyrek, `../zeyrek` by default.
Until [Add zeyrek-wasm, the analyzer for JavaScript through WebAssembly - #133](https://github.com/obulat/zeyrek/pull/133)
is merged, check out its `wasm-extension` branch. Building needs Rust with the
`wasm32-unknown-unknown` target, `wasm-bindgen-cli` of the version of `wasm-bindgen`
in zeyrek's `rust/Cargo.lock`, and Node.

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --locked --version <version>
ZEYREK_DIR=../zeyrek scripts/build.sh   # writes extension/zeyrek/, about 11 MB
npm test
scripts/package.sh                      # zips extension/ into dist/
```

Then load `extension/` as above.

## License

The extension's code is under the [MIT license](LICENSE). The analyzer and its data
are zeyrek's, under the MIT license, and Zemberek's, under the Apache License 2.0;
their license files are in `extension/zeyrek/` of a build.
