/**
 * Aucune donnée bancaire dans Project OS (D-1333) : retire d'un texte les IBAN et les RIB français. Un compte se reconnaît à sa longueur et à sa clé de
 * contrôle, seul, collé à un mot, coupé par des séparateurs ou écrit avec ses libellés (« Banque… Guichet… Compte… Clé… »).
 *
 * Un texte ordinaire tombe juste une fois sur cent : « Commande 4500012086, livrée le 12/03/2027 » finit par « de 45… », comme un compte allemand
 * (D-1464). Dans le doute, la suite est retirée ; elle ne reste que si quelque chose montre qu'elle n'est pas un compte : la fin d'un mot, une date, un
 * montant, un SIRET. Un mot de banque juste devant lève cette exception.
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
/** Où un RIB se coupe : banque, guichet, compte et clé, avec ou sans sa lettre à part, ou groupes de cinq. */
const RIB_CUTS = new Set([5, 10, 15, 17, 18, 20, 21]);
/** Signes admis entre deux caractères d'un compte : « FR14 - 2004 ». */
const MAX_GAP = 3;
const LETTER = /[\p{L}\p{M}]/u;
/** Mot de banque juste devant : « RIB n° », « Compte bancaire : ». */
const BANK_NEAR = /(?:iban|\brib|\bbic|\bswift|\bcomptes?|\bbanques?|\bbancaires?|\bvirement|\bdomiciliation)[^\p{L}\p{N}]{0,4}(?:(?:n|no|num[ée]ro|sur|de|du|le|la|au|bancaire|client)\b[^\p{L}\p{N}]{0,4}){0,3}$/iu;
/** Le mot auquel le compte est collé : « compteFR14… ». */
const BANK_WORD = /(?:iban|rib|bic|swift|comptes?|banques?|bancaires?)$/i;
/** Ce qu'aucun compte ne contient : une date, un montant à virgule, une suite de phrase. */
const ORDINARY = /(?<!\d)(?:0[1-9]|[12]\d|3[01])(?:([/.-])(?:0[1-9]|1[0-2])\1(?:20)|\/(?:0[1-9]|1[0-2])\/)\d{2}(?!\d)|(?<!\d)20\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])(?!\d)|\d,\d|,\s/;
const COMPANY_NUMBER = /\bSIRE[NT]\b[^\p{L}\p{N}]{0,4}(?:n[°ºo]?[^\p{L}\p{N}]{0,3})?$/iu;

/** Libellés d'un relevé d'identité bancaire, écrits entre ses morceaux ; « de », « n° » et « code » les accompagnent. */
const LABEL = /(?<!\p{L})(?:(?:code|n[°ºo]?|num[ée]ro|de|du|la)[^\p{L}\p{N}]{0,3})*(?:banques?|[ée]tablissement|guichet|agence|comptes?|cl[ée]|rib)(?!\p{L})/giu;
/** Numéro de compte suivi de sa clé, quel que soit l'ordre du reste. */
const LABELLED = /(?<!\p{L})compte[^\p{L}\p{N}]{0,6}(?:n[°ºo]?[^\p{L}\p{N}]{0,3})?[A-Z\d](?:[ .-]?[A-Z\d]){10}[^\p{L}\p{N}]{0,6}cl[ée](?:[^\p{L}\p{N}]{0,3}rib)?[^\p{L}\p{N}]{0,6}\d{2}(?!\d)/giu;
/** Un libellé est bien entre les morceaux. */
const LETTERED = /(?<!\p{L})(?:guichet|agence|compte|cl[ée])(?!\p{L})/iu;
/** Entre deux morceaux d'un compte écrit avec ses libellés : une ligne ou une case de tableau. */
const LABEL_GAP = 60;

const mod97 = (digits: string): number => [...digits].reduce((rest, d) => (rest * 10 + Number(d)) % 97, 0);
const ibanOk = (x: string): boolean => /^[A-Z]{2}\d{2}/.test(x) && mod97((x.slice(4) + x.slice(0, 4)).replace(/[A-Z]/g, (c) => String(parseInt(c, 36)))) === 1;
/** Les lettres d'un RIB valent 1 à 9, en recommençant à J et 2 à S. */
const ribOk = (x: string): boolean => RIB.test(x) && mod97(x.replace(/[A-Z]/g, (c) => String(c < 'J' ? c.charCodeAt(0) - 64 : c < 'S' ? c.charCodeAt(0) - 73 : c.charCodeAt(0) - 81))) === 0;

interface Found {
  /** Le compte, sans ses séparateurs. */
  account: string;
  /** Places où il est coupé. */
  cuts: readonly number[];
  /** Le compte tel qu'écrit, et ce qui le précède. */
  raw: string;
  before: string;
}

/** Groupes réguliers : tous de la même taille, le dernier plus court. */
const even = (cuts: readonly number[]): boolean => [3, 4, 5, 6].some((n) => cuts.every((c, i) => c === n * (i + 1)));

/** Une suite à la clé juste qui n'est pourtant pas un compte ; le pays, seul ou suivi de sa clé, peut être coupé du reste. */
function ordinaryIban({ account, cuts, raw, before }: Found, form: RegExp): boolean {
  const spaced = cuts[0] === 2;
  const rest = spaced ? cuts.slice(1) : cuts;
  // La clé à part, puis des groupes de quatre : l'écriture d'un compte.
  if (rest[0] === 4 && rest.every((c) => c % 4 === 0)) return false;
  // « Commande 45… », « CDE17… » : les lettres du pays finissent un mot, écrit de la même façon.
  const last = before.at(-1) ?? ' ';
  const inWord = LETTER.test(last) && /\p{Lu}/u.test(last) === /\p{Lu}/u.test(raw[0]!) && !BANK_WORD.test(before);
  if (!inWord && BANK_NEAR.test(before)) return false;
  const lower = /\p{Ll}/u.test(raw[0]!);
  const keyApart = cuts.includes(4);
  return (inWord && rest.length > 0 && !keyApart) || ORDINARY.test(raw) || (lower && spaced && rest.length > 0 && !keyApart) || ((inWord || spaced) && !form.test(account));
}

function ordinaryRib({ cuts, raw, before }: Found): boolean {
  if (cuts.every((c) => RIB_CUTS.has(c)) || [5, 10, 21].every((c) => cuts.includes(c)) || even(cuts) || BANK_NEAR.test(before) || BANK_WORD.test(before)) return false;
  return ORDINARY.test(raw) || COMPANY_NUMBER.test(before);
}

export function withoutBankAccount(text: string): string {
  const plain = withoutAccounts(text, false);
  return withoutAccounts(plain, true).replace(LABELLED, '');
}

/** `labelled` : les libellés ne comptent pas, et seul un RIB coupé par eux est cherché. */
function withoutAccounts(text: string, labelled: boolean): string {
  const labels = labelled ? [...text.matchAll(LABEL)].map((m) => [m.index, m.index + m[0].length] as const) : [];
  if (labelled && labels.length === 0) return text;
  // Caractères utiles et leur place ; une écriture pleine chasse compte comme la lettre ordinaire.
  const chars: string[] = [];
  const places: number[] = [];
  let label = 0;
  for (let i = 0; i < text.length; i++) {
    while (label < labels.length && labels[label]![1] <= i) label++;
    if (label < labels.length && labels[label]![0] <= i) continue;
    const c = text[i]!.normalize('NFKC').toUpperCase();
    if (/^[A-Z0-9]$/.test(c)) {
      chars.push(c);
      places.push(i);
    }
  }
  /** Ce qui est écrit d'ici ; « é » entre deux caractères est une lettre d'un mot, pas un séparateur. */
  const taken = (start: number, length: number): Found | null => {
    if (start + length > chars.length) return null;
    const cuts: number[] = [];
    for (let k = start + 1; k < start + length; k++) {
      if (places[k]! - places[k - 1]! === 1) continue;
      const gap = text.slice(places[k - 1]! + 1, places[k]);
      if (labelled ? gap.length > LABEL_GAP || LETTER.test(gap.replace(LABEL, '')) : gap.length > MAX_GAP || LETTER.test(gap)) return null;
      cuts.push(k - start);
    }
    return { account: chars.slice(start, start + length).join(''), cuts, raw: text.slice(places[start], places[start + length - 1]! + 1), before: text.slice(Math.max(0, places[start]! - 40), places[start]) };
  };
  const digit = (k: number): boolean => /\d/.test(chars[k] ?? '');
  /** Le chiffre d'à côté est collé : c'est un nombre plus long, pas un RIB. */
  const longer = (a: number, b: number): boolean => digit(a) && digit(b) && places[b]! - places[a]! === 1;
  let out = '';
  let from = 0;
  for (let k = 0; k < chars.length; k++) {
    let length = 0;
    const country = labelled ? undefined : FORMS.get(`${chars[k]}${chars[k + 1]}`);
    if (country) {
      const found = taken(k, country.length);
      if (found && ibanOk(found.account) && !ordinaryIban(found, country.form)) length = country.length;
    } else if (digit(k) && !longer(k - 1, k) && !longer(k + RIB_LENGTH - 1, k + RIB_LENGTH)) {
      const found = taken(k, RIB_LENGTH);
      if (found && ribOk(found.account) && (labelled ? LETTERED.test(found.raw) : !ordinaryRib(found))) length = RIB_LENGTH;
    }
    if (length === 0) continue;
    out += text.slice(from, places[k]);
    from = places[k + length - 1]! + 1;
    k += length - 1;
  }
  return from === 0 ? text : (out + text.slice(from)).replace(/ {2,}/g, ' ');
}
