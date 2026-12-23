// Divides a headline between a few labels.
const wide = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
/** About how wide a text is in the headline face, in em. */
export const widthOf = (text: string) => [...text].reduce((sum, sign) => sum + (wide.test(sign) ? 1 : /\p{Script=Cyrillic}/u.test(sign) ? 0.41 : /\p{Lu}/u.test(sign) ? 0.4 : /[\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Arabic}]/u.test(sign) ? 0.44 : 0.33), 0);

/** The words of a text. Chinese and Japanese have no spaces, so the browser is asked. */
function wordsOf(text: string, language: string): { words: string[]; joint: string } {
  if (/\s/.test(text.trim())) return { words: text.trim().split(/\s+/), joint: " " };
  if (typeof Intl.Segmenter === "undefined") return { words: [text], joint: "" };
  const words: string[] = [];
  for (const { segment, isWordLike } of new Intl.Segmenter(language, { granularity: "word" }).segment(text)) {
    // Full stops and small particles stay with the word before them.
    if (words.length && (!isWordLike || /^\p{Script=Hiragana}{1,2}$/u.test(segment))) words[words.length - 1] += segment;
    else words.push(segment);
  }
  return { words, joint: "" };
}

/** Splits a headline into a few labels of about the same width. */
export function split(text: string, count: number, language = "en"): string[] {
  const { words, joint } = wordsOf(text, language);
  const pieces = Math.min(count, words.length);
  let best: string[] = [text];
  let widest = Number.POSITIVE_INFINITY;
  const search = (from: number, left: number, lines: string[]) => {
    if (left === 1) {
      const all = [...lines, words.slice(from).join(joint)];
      const width = Math.max(...all.map(widthOf));
      if (width < widest - 1e-9) [best, widest] = [all, width];
      return;
    }
    for (let to = from + 1; to <= words.length - left + 1; to += 1) search(to, left - 1, [...lines, words.slice(from, to).join(joint)]);
  };
  if (words.length <= 24) search(0, pieces, []);
  return best;
}
