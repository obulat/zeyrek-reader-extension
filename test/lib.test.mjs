import assert from "node:assert/strict";
import { test } from "node:test";

import { distinctAnalyses, isWord, lemmaCounts, wordAt } from "../extension/lib.js";

const parse = (lemma, pos, formatted = `[${lemma}:${pos}]`) => ({
  lemma,
  pos,
  morphemes: [pos],
  formatted,
});

const word = (text, start, best, analyses = [best]) => ({
  word: text,
  start,
  end: start + text.length,
  best,
  analyses,
});

// "Kitap okudum. Kitaplar!" with made-up analyses.
const sentences = [
  {
    text: "Kitap okudum.",
    start: 0,
    end: 13,
    words: [
      word("Kitap", 0, parse("kitap", "Noun")),
      word("okudum", 6, parse("okumak", "Verb")),
      word(".", 12, parse(".", "Punc")),
    ],
  },
  {
    text: "Kitaplar! Xyzq",
    start: 14,
    end: 28,
    words: [
      word("Kitaplar", 14, parse("kitap", "Noun")),
      word("!", 22, parse("!", "Punc")),
      word("Xyzq", 24, parse("Unk", "Unk")),
    ],
  },
];

test("isWord needs a letter", () => {
  assert.deepEqual(["kitap", "İstanbul'a", ".", "1923", "—"].map(isWord), [true, true, false, false, false]);
});

test("wordAt finds the word at an index", () => {
  assert.equal(wordAt(sentences, 0).word, "Kitap");
  assert.equal(wordAt(sentences, 11).word, "okudum");
  assert.equal(wordAt(sentences, 16).word, "Kitaplar");
});

test("wordAt is null between words and past the text", () => {
  assert.equal(wordAt(sentences, 5), null);
  assert.equal(wordAt(sentences, 13), null);
  assert.equal(wordAt(sentences, 100), null);
});

test("distinctAnalyses puts the best first and drops repeats", () => {
  const noun = parse("yüz", "Noun");
  const verb = parse("yüzmek", "Verb");
  assert.deepEqual(distinctAnalyses(word("yüz", 0, verb, [noun, verb, noun])), [verb, noun]);
});

test("lemmaCounts counts lemmas and their lowercased forms, and the unknown words", () => {
  assert.deepEqual(lemmaCounts(sentences), {
    lemmas: [
      {
        lemma: "kitap",
        pos: "Noun",
        count: 2,
        forms: [
          { word: "kitap", count: 1 },
          { word: "kitaplar", count: 1 },
        ],
      },
      { lemma: "okumak", pos: "Verb", count: 1, forms: [{ word: "okudum", count: 1 }] },
    ],
    unknown: [{ word: "xyzq", count: 1 }],
  });
});

test("lemmaCounts lowercases with Turkish rules", () => {
  const capital = [{ text: "", start: 0, end: 5, words: [word("IŞIK", 0, parse("ışık", "Noun"))] }];
  assert.equal(lemmaCounts(capital).lemmas[0].forms[0].word, "ışık");
});
