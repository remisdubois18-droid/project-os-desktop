/**
 * Aucune donnée bancaire dans Project OS (D-1333) : retire d'un texte les IBAN et les RIB français. Pays, forme et clé de contrôle doivent tous
 * tomber juste, pour laisser entiers les numéros de facture et de commande. Un compte se reconnaît collé à un mot ou coupé par des séparateurs.
 *
 * Un texte ordinaire tombe juste une fois sur cent (D-1464) : les lettres du pays ne se prennent donc pas à la fin d'un mot suivi d'un espace
 * (« Commande 4500… » n'est pas un compte allemand), et un RIB ne se coupe pas n'importe où (un SIRET suivi d'un montant n'en est pas un).
 */

/** Forme du compte de chaque pays après sa clé (registre ISO 13616) : `n` chiffres, `a` lettres, `c` les deux. */
const FORMS: ReadonlyMap<string, { length: number; form: RegExp }> = new Map(
  (
    'AD 8n12c, AE 19n, AL 8n16c, AT 16n, AZ 4a20c, BA 16n, BE 12n, BG 4a6n8c, BH 4a14c, BI 23n, BR 8c15n2c, BY 4c4n16c, CH 5n12c, CR 18n, CY 8n16c, CZ 20n, DE 18n, DJ 23n, ' +
    'DK 14n, DO 4c20n, EE 16n, EG 25n, ES 20n, FI 14n, FK 2a12n, FO 14n, FR 10n11c2n, GB 4a14n, GE 2a16n, GI 4a15c, GL 14n, GR 7n16c, GT 24c, HN 4a20n, HR 17n, HU 24n, ' +
    'IE 4a14n, IL 19n, IQ 4a15n, IS 22n, IT 1a10n12c, JO 4a4n18c, KW 4a22c, KZ 3n13c, LB 4n20c, LC 4a24c, LI 5n12c, LT 16n, LU 3n13c, LV 4a13c, LY 21n, MC 10n11c2n, ' +
    'MD 20c, ME 18n, MK 3n10c2n, MN 16n, MR 23n, MT 4a5n18c, MU 4a19n3a, NI 4a20n, NL 4a10n, NO 11n, OM 3n16c, PK 4a16c, PL 24n, PS 4a21c, PT 21n, QA 4a21c, RO 4a16c, ' +
    'RS 18n, RU 14n15c, SA 2n18c, SC 4a20n3a, SD 14n, SE 20n, SI 15n, SK 20n, SM 1a10n12c, SO 19n, ST 21n, SV 4a20n, TL 19n, TN 20n, TR 6n16c, UA 6n19c, VA 18n, VG 4a16n, ' +
    'XK 16n, YE 4a4n18c'
  )
    .split(', ')
    .map((x) => {
      const parts = [...x.slice(3).matchAll(/(\d+)([nac])/g)].map((m) => ({ n: Number(m[1]), of: { n: '\\d', a: '[A-Z]', c: '[A-Z0-9]' }[m[2] as 'n' | 'a' | 'c'] }));
      return [x.slice(0, 2), { length: 4 + parts.reduce((n, p) => n + p.n, 0), form: new RegExp(`^[A-Z]{2}\\d{2}${parts.map((p) => `${p.of}{${p.n}}`).join('')}$`) }] as const;
    }),
);
const RIB = /^\d{10}[A-Z0-9]{11}\d{2}$/;
const RIB_LENGTH = 23;
/** Où un RIB se coupe : banque, guichet, compte et clé, ou groupes de cinq ; sinon, groupes de quatre. */
const RIB_CUTS = new Set([5, 10, 15, 20, 21]);
/** Signes admis entre deux caractères d'un compte : « FR14 - 2004 ». */
const MAX_GAP = 3;
const LETTER = /[\p{L}\p{M}\p{N}]/u;

const mod97 = (digits: string): number => [...digits].reduce((rest, d) => (rest * 10 + Number(d)) % 97, 0);
const ibanOk = (x: string, form: RegExp): boolean => form.test(x) && mod97((x.slice(4) + x.slice(0, 4)).replace(/[A-Z]/g, (c) => String(parseInt(c, 36)))) === 1;
/** Les lettres d'un RIB valent 1 à 9, en recommençant à J et 2 à S. */
const ribOk = (x: string): boolean => RIB.test(x) && mod97(x.replace(/[A-Z]/g, (c) => String(c < 'J' ? c.charCodeAt(0) - 64 : c < 'S' ? c.charCodeAt(0) - 73 : c.charCodeAt(0) - 81))) === 0;

export function withoutBankAccount(text: string): string {
  // Caractères utiles et leur place ; une écriture pleine chasse compte comme la lettre ordinaire.
  const chars: string[] = [];
  const places: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!.normalize('NFKC').toUpperCase();
    if (/^[A-Z0-9]$/.test(c)) {
      chars.push(c);
      places.push(i);
    }
  }
  const apart = (k: number): boolean => places[k]! - places[k - 1]! > 1;
  /** Un compte écrit d'ici, ses places coupées en `cuts` ; « é » entre deux caractères est une lettre d'un mot, pas un séparateur. */
  const taken = (start: number, length: number): { written: string; cuts: number[] } | null => {
    if (start + length > chars.length) return null;
    const cuts: number[] = [];
    for (let k = start + 1; k < start + length; k++) {
      if (!apart(k)) continue;
      const gap = text.slice(places[k - 1]! + 1, places[k]);
      if (gap.length > MAX_GAP || LETTER.test(gap)) return null;
      cuts.push(k - start);
    }
    return { written: chars.slice(start, start + length).join(''), cuts };
  };
  const after = (k: number, words: readonly string[]): boolean => words.some((w) => chars.slice(Math.max(0, k - w.length), k).join('') === w);
  /**
   * Les lettres du pays suivent « IBAN », ou commencent un mot. Au milieu d'un mot (« compteFR14… »), ou en minuscules et suivies d'un espace
   * (« de 4500… »), le compte doit en plus se couper comme un compte.
   */
  const opens = (k: number, cuts: readonly number[]): boolean => {
    if (after(k, ['IBAN'])) return true;
    const inside = LETTER.test(text[places[k]! - 1] ?? ' ');
    if (!inside && (!apart(k + 2) || /^\p{Lu}$/u.test(text[places[k]!]!))) return true;
    const french = ['FR', 'MC'].includes(`${chars[k]}${chars[k + 1]}`);
    return !(inside && apart(k + 2)) && cuts.every((c) => c === 2 || c % 4 === 0 || (french && RIB_CUTS.has(c - 4)));
  };
  const usual = (cuts: readonly number[]): boolean => cuts.every((c) => RIB_CUTS.has(c)) || cuts.every((c) => c % 4 === 0);
  const digit = (k: number): boolean => /\d/.test(chars[k] ?? '');
  /** Le chiffre d'à côté est collé : c'est un nombre plus long, pas un RIB. */
  const longer = (a: number, b: number): boolean => digit(a) && digit(b) && places[b]! - places[a]! === 1;
  let out = '';
  let from = 0;
  for (let k = 0; k < chars.length; k++) {
    let length = 0;
    const country = FORMS.get(`${chars[k]}${chars[k + 1]}`);
    if (country) {
      const found = taken(k, country.length);
      if (found !== null && opens(k, found.cuts) && ibanOk(found.written, country.form)) length = country.length;
    } else if (digit(k) && !longer(k - 1, k) && !longer(k + RIB_LENGTH - 1, k + RIB_LENGTH)) {
      const found = taken(k, RIB_LENGTH);
      if (found !== null && ribOk(found.written) && (usual(found.cuts) || after(k, ['RIB', 'COMPTE']))) length = RIB_LENGTH;
    }
    if (length === 0) continue;
    out += text.slice(from, places[k]);
    from = places[k + length - 1]! + 1;
    k += length - 1;
  }
  return from === 0 ? text : (out + text.slice(from)).replace(/ {2,}/g, ' ');
}
