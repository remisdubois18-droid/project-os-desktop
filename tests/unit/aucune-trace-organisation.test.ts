/**
 * Aucune trace d'une organisation réelle ni d'un lieu réel dans le dépôt, qui est public (demandes du propriétaire du
 * 2026-12-23 et du 2027-01-01) : application, méthodes fournies, guide, documentation, essais et scripts. La garde vérifie
 * que les adresses et les téléphones donnés en exemple sont ceux réservés aux exemples. Dans un exemple, écrire
 * « 01234 Exempleville », « Société Exemple », ou un téléphone en 04 65 71 (tranche réservée aux exemples).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
/** Un code postal suivi d'un nom de ville : seuls ces couples d'exemple sont admis. */
const ADDRESS = /(?<![\d.,+-])\d{5}[ \u00a0\u202f]\p{Lu}\p{Ll}{2,}/gu;
const ADDRESSES = new Set(['01234 Exempleville', '01230 Exemplebourg', '01000 Ville', '75000 Exemple', '99100 Exempleville', '06000 Nice', '44600 Saint']);
/** Un téléphone fixe écrit par paires, en France ou depuis l'étranger ; les numéros en 01 ne disent rien d'une ville. */
const PHONE = /(?<![\d.,+-])(?:0|(?:\+|00)33[ .\u00a0]?(?:\(0\)[ .\u00a0]?)?)[1-5](?:[ .\u00a0\u202f]\d{2}){4}(?![\d.,]?\d)/g;
const EXAMPLE_PHONE = /^(?:46571|1)/;
const TEXT = /\.(ts|tsx|mts|cts|js|mjs|cjs|css|html|json|md|txt|csv|ics|xml|svg|yml|yaml|sh|ps1|nsh|py|java)$/i;
const SKIPPED = new Set(['node_modules', 'vendor']);
function* textFiles(dir: string): Generator<string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (!SKIPPED.has(e.name)) yield* textFiles(join(dir, e.name));
    } else if (e.isFile() && TEXT.test(e.name)) yield join(dir, e.name);
  }
}

const national = (phone: string): string => phone.replace(/^(?:\+|00)33/, '').replace(/\D/g, '').replace(/^0/, '');
/** Ce qui, dans un texte, ressemble à une adresse ou à un téléphone réels. */
function traces(text: string): string[] {
  return [
    ...(text.match(ADDRESS) ?? []).filter((a) => !ADDRESSES.has(a)),
    ...(text.match(PHONE) ?? []).filter((p) => !EXAMPLE_PHONE.test(national(p))),
  ];
}

describe('aucune trace d’une organisation réelle', () => {
  it('la garde voit une adresse et un téléphone hors des exemples', () => {
    const [code, ville] = ['98765', 'Villebidon'];
    expect(traces(`3 rue des Lilas, ${code} ${ville}`)).toEqual([`${code} ${ville}`]);
    for (const debut of ['02', '+33 2', '+33 (0)2', '0033 2']) expect(traces(`Tél. ${debut}${' 11'.repeat(4)}.`), debut).toHaveLength(1);
    expect(traces('3 rue des Lilas, 01234 Exempleville, 04 65 71 00 01 ou +33 4 65 71 00 01')).toEqual([]);
  });

  it('aucun fichier du dépôt n’écrit une adresse ou un téléphone qui ne soit pas un exemple', () => {
    const files = [
      ...['src', 'docs', 'tests', 'scripts', 'resources', 'build', '.github'].flatMap((d) => [...textFiles(join(ROOT, d))]),
      ...readdirSync(ROOT, { withFileTypes: true }).filter((e) => e.isFile() && TEXT.test(e.name)).map((e) => join(ROOT, e.name)),
    ].map((f) => relative(ROOT, f).split(sep).join('/'));
    expect(files.length).toBeGreaterThan(3000);
    const found = files.flatMap((f) => traces(`${f}\n${readFileSync(join(ROOT, f), 'utf8')}`).map((t) => `${f} : ${t}`));
    expect(found).toEqual([]);
  });
});
