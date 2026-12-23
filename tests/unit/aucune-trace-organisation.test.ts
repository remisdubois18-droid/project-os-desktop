/**
 * Aucune trace d'une ville ni d'une autre organisation réelle dans le dépôt, qui est public (demande du propriétaire du
 * 2026-12-23) : application, méthodes fournies, guide, documentation, essais et scripts. Les mots interdits sont gardés ici
 * sous forme d'empreintes, pour que la garde ne les écrive pas elle-même. Dans un exemple, écrire « Exempleville »,
 * « 01234 », « Société Exemple », ou un téléphone en 04 65 71 (tranche réservée aux exemples).
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
/** Empreintes de mots entiers, sans accent ni majuscule : un nom de ville, un mot d’organisation, un code postal. */
const FORBIDDEN = new Set([
  'a18420d8a8d987640c3605ebf7979c0f7a283a6d1eb1283584303f6b65bdedb6',
  'cf700c67d88ebd2fb3258c6175d125d8b14535a1256763cfb4dce1a508277ad3',
  '642b1811200dd00171dc36305d78bade07052497ea499379fcd3e803e11ee3a4',
]);
const TEXT = /\.(ts|tsx|mts|cts|js|mjs|cjs|css|html|json|md|txt|csv|ics|xml|svg|yml|yaml|sh|ps1|nsh|py|java)$/i;
const SKIPPED = new Set(['node_modules', 'vendor']);
/** Liste de mots du dictionnaire de la clé de secours : y retirer un mot changerait toutes les clés. */
const DICTIONARY = 'src/backend/workspace/recovery-words.ts';

function* textFiles(dir: string): Generator<string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (!SKIPPED.has(e.name)) yield* textFiles(join(dir, e.name));
    } else if (e.isFile() && TEXT.test(e.name)) yield join(dir, e.name);
  }
}

const verdicts = new Map<string, boolean>();
function forbidden(word: string): boolean {
  let bad = verdicts.get(word);
  if (bad === undefined) verdicts.set(word, (bad = FORBIDDEN.has(createHash('sha256').update(word).digest('hex'))));
  return bad;
}
const words = (text: string): string[] => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[a-z]+|\d{5}/g) ?? [];

describe('aucune trace d’une organisation réelle', () => {
  it('aucun fichier du dépôt n’écrit un mot interdit, ni dans son nom ni dans son texte', () => {
    const files = [
      ...['src', 'docs', 'tests', 'scripts', 'resources', 'build', '.github'].flatMap((d) => [...textFiles(join(ROOT, d))]),
      ...readdirSync(ROOT, { withFileTypes: true }).filter((e) => e.isFile() && TEXT.test(e.name)).map((e) => join(ROOT, e.name)),
    ].map((f) => relative(ROOT, f).split(sep).join('/'));
    expect(files.length).toBeGreaterThan(3000);
    const found = files.filter((f) => f !== DICTIONARY && words(`${f}\n${readFileSync(join(ROOT, f), 'utf8')}`).some(forbidden));
    expect(found).toEqual([]);
  });
});
