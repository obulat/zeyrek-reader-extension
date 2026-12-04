// lib.js on the analyses of zeyrek-wasm, once scripts/build.sh has built it.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { distinctAnalyses, lemmaCounts, wordAt } from "../extension/lib.js";

const zeyrek = new URL("../extension/zeyrek/", import.meta.url);
const built = existsSync(new URL("zeyrek_wasm_bg.wasm", zeyrek));

async function analyzer() {
  const { initSync, MorphAnalyzer, resourceFiles } = await import(new URL("zeyrek_wasm.js", zeyrek));
  initSync({ module: readFileSync(new URL("zeyrek_wasm_bg.wasm", zeyrek)) });
  const files = {};
  for (const [name, path] of Object.entries(resourceFiles())) {
    files[name] = new Uint8Array(readFileSync(new URL(`resources/${path}`, zeyrek)));
  }
  return new MorphAnalyzer(files);
}

test("the words of a Turkish text and their lemmas", { skip: !built && "not built" }, async () => {
  const text = "Kitaplarımızı okuyamadıklarından üzüldüler. Kitap 📚 okumayı severiz.";
  const sentences = (await analyzer()).analyzeSentences(text);

  const word = wordAt(sentences, text.indexOf("okumayı") + 2);
  assert.equal(word.word, "okumayı");
  assert.equal(distinctAnalyses(word)[0].lemma, "okumak");

  const { lemmas } = lemmaCounts(sentences);
  const kitap = lemmas.find(({ lemma }) => lemma === "kitap");
  assert.deepEqual(kitap.forms.map(({ word }) => word), ["kitap", "kitaplarımızı"]);
  assert.ok(lemmas.some(({ lemma }) => lemma === "sevmek"));
});
