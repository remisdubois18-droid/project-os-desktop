/**
 * Aucune donnée bancaire dans Project OS (D-1333) : retire d'un texte les IBAN et les RIB français. Pays, longueur et clé de contrôle doivent tous
 * tomber juste, pour laisser entiers les numéros de facture et de commande. Un compte se reconnaît collé à un mot ou coupé par des séparateurs.
 */

/** Longueur de l'IBAN de chaque pays (registre ISO 13616). */
const LENGTHS: ReadonlyMap<string, number> = new Map(
  (
    'NO15 BE16 DK18 FI18 FK18 FO18 GL18 NL18 SD18 MK19 SI19 AT20 BA20 EE20 KZ20 LT20 LU20 MN20 XK20 CH21 HR21 LI21 LV21 BG22 BH22 CR22 DE22 GB22 GE22 IE22 ME22 RS22 VA22 ' +
    'AE23 GI23 IL23 IQ23 OM23 SO23 TL23 AD24 CZ24 ES24 MD24 PK24 RO24 SA24 SE24 SK24 TN24 VG24 LY25 PT25 ST25 IS26 TR26 BI27 DJ27 FR27 GR27 IT27 MC27 MR27 SM27 ' +
    'AL28 AZ28 BY28 CY28 DO28 GT28 HN28 HU28 LB28 NI28 PL28 SV28 BR29 EG29 PS29 QA29 UA29 JO30 KW30 MU30 YE30 MT31 SC31 LC32 RU33'
  )
    .split(' ')
    .map((x) => [x.slice(0, 2), Number(x.slice(2))]),
);
const RIB = /^\d{10}[A-Z0-9]{11}\d{2}$/;
const RIB_LENGTH = 23;
/** Signes admis entre deux caractères d'un compte : « FR14 - 2004 ». */
const MAX_GAP = 3;

const mod97 = (digits: string): number => [...digits].reduce((rest, d) => (rest * 10 + Number(d)) % 97, 0);
const ibanOk = (x: string): boolean => /^[A-Z]{2}\d{2}/.test(x) && mod97((x.slice(4) + x.slice(0, 4)).replace(/[A-Z]/g, (c) => String(parseInt(c, 36)))) === 1;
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
  const taken = (start: number, length: number): string | null => {
    if (start + length > chars.length) return null;
    for (let k = start + 1; k < start + length; k++) if (places[k]! - places[k - 1]! - 1 > MAX_GAP) return null;
    return chars.slice(start, start + length).join('');
  };
  const digit = (k: number): boolean => /\d/.test(chars[k] ?? '');
  /** Le chiffre d'à côté est collé : c'est un nombre plus long, pas un RIB. */
  const longer = (a: number, b: number): boolean => digit(a) && digit(b) && places[b]! - places[a]! === 1;
  let out = '';
  let from = 0;
  for (let k = 0; k < chars.length; k++) {
    let length = LENGTHS.get(`${chars[k]}${chars[k + 1]}`) ?? 0;
    if (length > 0) {
      const found = taken(k, length);
      if (found === null || !ibanOk(found)) length = 0;
    } else if (digit(k) && !longer(k - 1, k) && !longer(k + RIB_LENGTH - 1, k + RIB_LENGTH)) {
      const found = taken(k, RIB_LENGTH);
      if (found !== null && ribOk(found)) length = RIB_LENGTH;
    }
    if (length === 0) continue;
    out += text.slice(from, places[k]);
    from = places[k + length - 1]! + 1;
    k += length - 1;
  }
  return from === 0 ? text : (out + text.slice(from)).replace(/ {2,}/g, ' ');
}
