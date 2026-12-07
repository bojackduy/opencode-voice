// Transcript cleanup and whisper-hallucination detection.

/**
 * Remove whisper annotations and normalize spacing. Strips anything in
 * [brackets] or (parens) - [BLANK_AUDIO], [Music], (music), (laughs),
 * timestamp prefixes - plus music notes, then collapses whitespace.
 */
export function cleanTranscript(text: string): string {
  return text
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[♪♫♬]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Phrases whisper "hears" on silence/noise (YouTube outros, EN + VI).
// Entries are pre-normalized (lowercase, no diacritics, đ -> d).
const KNOWN_HALLUCINATIONS = [
  "hay subscribe cho kenh ghien mi go",
  "hay subscribe cho kenh",
  "subscribe cho kenh ghien mi go",
  "dang ky kenh",
  "cam on cac ban da xem",
  "alo alo nghe toi noi gi khong",
  "alo alo nghe toi noi gi",
  "thank you",
  "thank you for watching",
  "thanks for watching",
  "please subscribe",
  "subscribe to my channel",
  "like and subscribe",
  "you",
];

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Real words needed beside an outro phrase before the transcript counts as speech. */
const MIN_REAL_WORDS = 8;

/** A long outro phrase, or "subscribe" together with "channel", in this sentence. */
function hasOutroPhrase(t: string): boolean {
  if (KNOWN_HALLUCINATIONS.some((k) => k.split(" ").length >= 3 && t.includes(k))) return true;
  return /subscribe/.test(t) && /(kenh|channel|ghien)/.test(t);
}

/**
 * True when the transcript is empty or looks like a whisper hallucination.
 * Short entries ("you", "thank you") only match the WHOLE transcript. An
 * outro phrase is judged per sentence: whisper adds one on trailing silence,
 * and real talk says "subscribe" and "channel" too, so it drops the
 * transcript only when little else was said beside it.
 */
export function isLikelyHallucination(text: string): boolean {
  const t = normalize(text);
  if (!t) return true;
  if (KNOWN_HALLUCINATIONS.includes(t)) return true;
  // Very short outputs on silence that mention outro words.
  if (t.split(" ").length <= 3 && /subscribe|kenh|watching/.test(t)) return true;
  let outro = false;
  let realWords = 0;
  for (const sentence of text.split(/(?<=[.!?…])\s+/)) {
    const s = normalize(sentence);
    if (!s) continue;
    if (hasOutroPhrase(s)) outro = true;
    else realWords += s.split(" ").length;
  }
  return outro && realWords < MIN_REAL_WORDS;
}
