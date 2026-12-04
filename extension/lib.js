// What the extension does with the analyses of zeyrek-wasm's analyzeSentences, kept
// apart from the browser so that Node can test it.

/** Whether a token is a word, with at least one letter, and not punctuation or a number. */
export function isWord(token) {
  return /\p{L}/u.test(token);
}

/** The word of the sentences at a string index of their text, or null. */
export function wordAt(sentences, index) {
  for (const sentence of sentences) {
    if (index < sentence.start || index >= sentence.end) continue;
    for (const word of sentence.words) {
      if (word.start <= index && index < word.end) return word;
    }
  }
  return null;
}

/** The analyses of a word without repeats, the most likely one first. */
export function distinctAnalyses(word) {
  const seen = new Set();
  return [word.best, ...word.analyses].filter((parse) => {
    if (seen.has(parse.formatted)) return false;
    seen.add(parse.formatted);
    return true;
  });
}

const lower = (text) => text.toLocaleLowerCase("tr");

/**
 * The lemmas of the words of the sentences, from each word's most likely analysis:
 * each lemma with its part of speech, how many words have it, and the forms they're
 * written in, most frequent first. `unknown` has the words without analyses.
 */
export function lemmaCounts(sentences) {
  const lemmas = new Map();
  const unknown = new Map();
  for (const sentence of sentences) {
    for (const { word, best } of sentence.words) {
      if (!isWord(word)) continue;
      if (best.lemma === "Unk") {
        unknown.set(lower(word), (unknown.get(lower(word)) ?? 0) + 1);
        continue;
      }
      const key = `${best.lemma}\t${best.pos}`;
      let entry = lemmas.get(key);
      if (!entry) {
        entry = { lemma: best.lemma, pos: best.pos, count: 0, forms: new Map() };
        lemmas.set(key, entry);
      }
      entry.count += 1;
      entry.forms.set(lower(word), (entry.forms.get(lower(word)) ?? 0) + 1);
    }
  }
  const byCount = (name) => (a, b) => b.count - a.count || a[name].localeCompare(b[name], "tr");
  const counted = (counts) =>
    [...counts].map(([word, count]) => ({ word, count })).sort(byCount("word"));
  return {
    lemmas: [...lemmas.values()]
      .map((entry) => ({ ...entry, forms: counted(entry.forms) }))
      .sort(byCount("lemma")),
    unknown: counted(unknown),
  };
}
