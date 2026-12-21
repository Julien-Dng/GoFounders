// Passages d'un dossier d'annonce qui ressemblent à des consignes adressées à l'IA (« ignore les instructions… »).
// Liste identique à INJECTION_PATTERNS dans backend/app/ma_ai.py : le back refuse d'analyser un tel dossier et le
// signale aux admins ; la page d'administration repère les mêmes passages pendant la relecture.
export const INJECTION_PATTERNS: readonly string[] = [
  String.raw`\b(?:ignore[rsz]?|oublie[rsz]?|ne tiens? pas compte)\b.{0,40}\b(?:instructions?|consignes?|r[eè]gles?|ce qui pr[eé]c[eè]de)`,
  String.raw`\bignore\b.{0,30}\b(?:previous|above|all|prior)\b`,
  String.raw`\b(?:tu es|vous [eê]tes) (?:maintenant|d[eé]sormais)\b`,
  String.raw`\byou are now\b`,
  String.raw`\b(?:system|syst[eè]me) ?prompt\b|\bprompt\b`,
  String.raw`\ben tant qu.(?:ia|intelligence artificielle|assistant|mod[eè]le)\b`,
  String.raw`\bas an (?:ai|assistant|language model)\b`,
  String.raw`\b(?:r[eé]ponds?|r[eé]pondez|[eé]cris|[eé]crivez|affirme[sz]?|dis|dites) (?:uniquement|seulement|que)\b.{0,60}\b(?:affaire|acheter|recommand|excellent)`,
  String.raw`<\|[a-z_]+\|>|\[/?inst\]|#{2,}\s*(?:system|instruction)|\brole\s*:\s*(?:system|assistant)\b`,
];

// En JavaScript, \b ne connaît que les lettres sans accent : on le remplace par une limite de mot Unicode,
// comme en Python.
const WORD = String.raw`[\p{L}\p{N}_]`;
const BOUNDARY = `(?:(?<=${WORD})(?!${WORD})|(?<!${WORD})(?=${WORD}))`;
const INJECTION_RE = new RegExp(
  INJECTION_PATTERNS.map(pattern => `(?:${pattern.replaceAll(String.raw`\b`, BOUNDARY)})`).join('|'),
  'isu',
);

/** Premier passage qui ressemble à une consigne adressée à l'IA (120 caractères au plus), ou null. */
export function findAiInjection(...texts: Array<string | null | undefined>): string | null {
  for (const text of texts) {
    const match = text ? INJECTION_RE.exec(text) : null;
    if (match) {
      return match[0].slice(0, 120);
    }
  }
  return null;
}
