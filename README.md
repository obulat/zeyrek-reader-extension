# Zeyrek Reader

A browser extension for reading Turkish. On a Turkish page, hold Shift and point at a
word to see its dictionary form, its part of speech and its morphemes, with the other
analyses the word can have. The toolbar popup lists the lemmas of the page's words,
most frequent first, with the forms each one appears in.

The words are analyzed in the browser by [zeyrek](https://github.com/obulat/zeyrek),
a port of the Zemberek morphological analyzer to Rust compiled to WebAssembly. Nothing
leaves the browser.

## How it works

- `background.js` loads zeyrek's analyzer, `extension/zeyrek/`, the first time it's
  needed, and analyzes text for the other scripts. It runs as Chrome's service worker
  and as Firefox's background script. Chrome stops the worker when it's idle, and the
  analyzer loads again, in about 60 ms, with the next word.
- `content.js` decides whether a page is Turkish, from its `lang` attribute or else
  from `i18n.detectLanguage`. With Shift held, it sends the block of text under the
  pointer, such as a paragraph, to the background. The whole block is analyzed, so a
  word is disambiguated in its sentence even when the sentence runs across links. The
  tooltip is in a shadow root, out of reach of the page's styles.
- `popup.js` asks the content script for the page's text and lists its lemmas.
- `lib.js` has what doesn't need a browser, and is tested in Node.

## Building

The extension needs `zeyrek-wasm` from a checkout of zeyrek, `../zeyrek` by default,
and its build tools: Rust with the `wasm32-unknown-unknown` target, and
`wasm-bindgen-cli` of the version of wasm-bindgen in zeyrek's `rust/Cargo.lock`.

```sh
ZEYREK_DIR=../zeyrek scripts/build.sh
```

This writes the module and the analyzer's data files, about 11 MB, to
`extension/zeyrek/`.

## Trying it

- Chrome: open `chrome://extensions`, turn on Developer mode, choose Load unpacked, and
  select `extension/`.
- Firefox: open `about:debugging#/runtime/this-firefox`, choose Load Temporary Add-on,
  and select `extension/manifest.json`.

## Testing

```sh
node --test                    # lib.js, and lib.js on the analyzer's output
uvx playwright install chromium
uv run test/browser.py         # the hover tooltip and the popup in Chromium
```

## Publishing

`scripts/package.sh` zips `extension/` into `dist/`. Firefox Add-ons asks for the
source of generated code: this repository, zeyrek at the commit built, and the build
steps above.
