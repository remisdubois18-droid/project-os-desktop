/** D-1464 : retirer un compte bancaire d'un texte de facture n'en abîme plus les mots ni les autres numéros, et aucun compte ne reste. */
import { describe, expect, it } from 'vitest';
import { withoutBankAccount } from '../../src/core/procurement/bank-account';

const mod97 = (digits: string): number => [...digits].reduce((rest, d) => (rest * 10 + Number(d)) % 97, 0);
const values = (x: string): string => x.replace(/[A-Z]/g, (c) => String(parseInt(c, 36)));
const iban = (country: string, account: string): string => `${country}${String(98 - mod97(values(`${account}${country}00`))).padStart(2, '0')}${account}`;
let seed = 1464;
const roll = (n: number): number => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return Math.floor((seed / 2147483648) * n);
};
const digits = (n: number): string => Array.from({ length: n }, () => roll(10)).join('');
const pick = <T,>(list: readonly T[]): T => list[roll(list.length)]!;
const rib = (): string => {
  const start = digits(10);
  const account = digits(7) + pick(['A', 'M', 'Z', '4']) + digits(3);
  const plain = `${start}${account}`.replace(/[A-Z]/g, (c) => String(c < 'J' ? c.charCodeAt(0) - 64 : c < 'S' ? c.charCodeAt(0) - 73 : c.charCodeAt(0) - 81));
  return `${start}${account}${String(97 - mod97(`${plain}00`)).padStart(2, '0')}`;
};
const cut = (x: string, places: readonly number[], by: string): string => [...x].map((c, i) => (places.includes(i) ? by : '') + c).join('');
const fours = [4, 8, 12, 16, 20, 24, 28, 32];

describe('un texte ordinaire reste entier', () => {
  it('les deux textes relevés à l’audit', () => {
    for (const text of ['Commande 4500012086, livrée le 12/03/2027', 'Marché 2026100001, réf. CHANTIER 24']) expect(withoutBankAccount(text)).toBe(text);
  });
  it('20 000 textes de commande, de marché, de SIRET et de montant', () => {
    const date = () => `${String(1 + roll(28)).padStart(2, '0')}/${String(1 + roll(12)).padStart(2, '0')}/${2024 + roll(5)}`;
    const amount = () => `${roll(90) + 10} ${digits(3)},${digits(2)}`;
    const forms = [
      () => `Commande ${digits(10)}, livrée le ${date()}`,
      () => `Cde ${digits(10)} ${date()} ${digits(4)}`,
      () => `CDE${digits(10)} ${date()} ${digits(4)}`,
      () => `Bon de ${digits(10)} ${date()} ${amount()}`,
      () => `Marché ${digits(10)}, réf. CHANTIER ${digits(2)}`,
      () => `SIRET ${digits(14)} ${amount()} ${date()}`,
      () => `SIRET ${digits(3)} ${digits(3)} ${digits(3)} ${digits(5)} ${amount()} ${digits(4)}`,
      () => `Facture ${digits(8)} de ${digits(6)} ${digits(6)} ${date()}`,
      () => `SIRET ${digits(14)} ${digits(9)}`,
      () => `Commande ${digits(10)} ${digits(6)} ${digits(4)} pose`,
      () => `BON DE ${digits(10)} ${date()} ${amount()}`,
      () => `Tél. 01 ${digits(2)} ${digits(2)} ${digits(2)} ${digits(2)}, dossier ${digits(9)} ${digits(4)}`,
    ];
    const hurt = Array.from({ length: 20_000 }, () => pick(forms)()).filter((t) => withoutBankAccount(t) !== t);
    expect(hurt).toEqual([]);
  });
});

describe('aucun compte ne reste', () => {
  const written = (x: string): string => pick([x, cut(x, fours, ' '), cut(x, fours, '-'), cut(x, fours, ' - '), cut(x, fours, '\u202f'), cut(x, [2, ...fours], ' ')]);
  it('IBAN de plusieurs pays, écrit seul, collé, coupé, en minuscules', () => {
    const makers = [
      () => iban('FR', rib()),
      () => iban('DE', digits(18)),
      () => iban('BE', digits(12)),
      () => iban('ES', digits(20)),
      () => iban('IT', `X${digits(22)}`),
      () => iban('LU', digits(16)),
      () => iban('CH', digits(17)),
      () => iban('NL', `ABNA${digits(10)}`),
      () => iban('GB', `NWBK${digits(14)}`),
      () => iban('PT', digits(21)),
    ];
    for (let i = 0; i < 20_000; i++) {
      const account = written(pick(makers)());
      const said = pick([account, account.toLowerCase()]);
      const text = pick([`Lumen ${said}`, `Lumen, IBAN ${said} Paris`, `IBAN${said}`, `compte ${said}, merci`, `Réglé sur ${said}.`]);
      expect(withoutBankAccount(text).replace(/\D/g, ''), text).toBe('');
    }
    const [plain, spaced] = ['FR1420041010050500013M02606', 'FR14 20041 01005 0500013M026 06'];
    expect(withoutBankAccount(`compte${plain}`)).toBe('compte');
    expect(withoutBankAccount(`Compte ${spaced} de Lumen`)).toBe('Compte de Lumen');
  });
  it('RIB seul, coupé comme un RIB ou en groupes, et sous « RIB » dans n’importe quel découpage', () => {
    for (let i = 0; i < 5000; i++) {
      const x = rib();
      const usual = pick([x, cut(x, [5, 10, 21], ' '), cut(x, [5, 10, 21], '-'), cut(x, [5, 10, 15, 20], ' '), cut(x, [4, 8, 12, 16, 20], ' ')]);
      expect(withoutBankAccount(`Lumen ${usual} Paris`), usual).toBe('Lumen Paris');
      expect(withoutBankAccount(`RIB : ${cut(x, [3, 6, 9, 14], ' ')}`)).toBe('RIB : ');
    }
  });
  it('un compte écrit avec ses libellés, sur une ligne ou dans un tableau', () => {
    const [bank, desk, account, key] = ['20041', '01005', '0500013M026', '06'];
    for (const [text, kept] of [
      [`Banque ${bank} Guichet ${desk} Compte ${account} Clé ${key}. Merci`, 'Banque . Merci'],
      [`Code banque : ${bank}\nCode guichet : ${desk}\nN° de compte : 05000 13M02 6\nClé RIB : ${key}`, 'Code banque : '],
      [`ETABLISSEMENT ${bank} | AGENCE ${desk} | COMPTE ${account} | CLE ${key}`, 'ETABLISSEMENT '],
      [`Compte ${account} clé RIB ${key}, guichet ${desk}`, `, guichet ${desk}`],
      [`VIREMENTFR 14${bank}${desk}${account}${key}`, 'VIREMENT'],
    ] as const) expect(withoutBankAccount(text)).toBe(kept);
    const said = 'Compte client 4512, commande 20041 du 12/03/2027, clé 3 mm, banque d’accueil 2 m, guichet 01005';
    expect(withoutBankAccount(said)).toBe(said);
  });
  it('la lettre du compte à part, un mot de banque un peu avant, un pays coupé à sa façon', () => {
    const spaced = '20041 01005 0500013 M 026 06';
    for (const before of ['Virement : ', 'RIB n° ', 'Compte n° ', 'Compte bancaire : ', 'Lumen ']) expect(withoutBankAccount(`${before}${spaced}`)).toBe(before);
    const [es, gb, be, it, pt, ch] = [cut(iban('ES', digits(20)), [4, 8, 12, 14], ' '), cut(iban('GB', `NWBK${digits(14)}`), [4, 8, 10, 12, 14], ' '), cut(iban('BE', digits(12)), [4, 7, 14], ' '), cut(iban('IT', `X${digits(22)}`), [4, 5, 10, 15], ' '), cut(iban('PT', digits(21)), [4, 8, 12, 23], ' '), cut(iban('CH', digits(17)), [4, 9], ' ')];
    for (const x of [es, gb, be, it, pt, ch]) {
      for (const text of [`Compte${x}`, `compte${x!.toLowerCase()}`, `Lumen ${x}`, `Lumen ${x!.toLowerCase()}`, `Virement ${x!.slice(0, 2).toLowerCase()} ${x!.slice(2)}`]) expect(withoutBankAccount(text).replace(/\D/g, ''), text).toBe('');
    }
  });
});
