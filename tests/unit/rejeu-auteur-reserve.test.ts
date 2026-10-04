/**
 * EC56-6 : l'auteur d'historique distinct d'un rejeu (`ReplayRequest.actorId` / `actorName`, EC-56) n'est posé que par
 * le module `sync`, pour ce poste, et n'est jamais repris d'une opération reçue. Contrôle statique de chaque appel
 * `.replay(…)` du produit : l'argument est un objet écrit champ par champ (aucune recopie `{ ...op }`), sauf les deux
 * relais qui transmettent la requête telle quelle (port de capture et module `sync`) ; `actorId` / `actorName` n'y
 * figurent que dans `src/backend/modules/sync/service.ts`. Un nouvel emploi demande une décision de la coordination.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Seul fichier qui peut poser un auteur distinct (réalignement sur le point, K-16). */
const AUTHOR_ALLOWED = new Set(['src/backend/modules/sync/service.ts']);
/** Relais qui transmettent la requête reçue, sans la construire : `(op) => ….replay(op)`. */
const FORWARDERS = new Set(['src/backend/app/backend-app.ts', 'src/backend/modules/sync/index.ts']);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}

/** Code sans commentaires (même règle que `session-recorded-as.test.ts`). */
const code = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');

/** Arguments de chaque appel `.replay(` : texte entre la parenthèse ouvrante et sa fermante. */
function replayArguments(text: string): string[] {
  const out: string[] = [];
  const re = /\.replay\(/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    let depth = 1;
    let i = m.index + m[0].length;
    const start = i;
    for (; i < text.length && depth > 0; i++) {
      if (text[i] === '(') depth++;
      else if (text[i] === ')') depth--;
    }
    out.push(text.slice(start, i - 1).trim());
  }
  return out;
}

/** Vrai si l'objet recopie un autre objet à son premier niveau (`{ id, ...op }`) ; `params: { ...x }` est permis. */
function topLevelSpread(arg: string): boolean {
  let depth = 0;
  for (let i = 0; i < arg.length; i++) {
    const c = arg[i];
    if (c === '{' || c === '(' || c === '[') depth++;
    else if (c === '}' || c === ')' || c === ']') depth--;
    else if (depth === 1 && arg.startsWith('...', i)) return true;
  }
  return false;
}

describe('auteur d’historique distinct réservé au module sync (EC-56, EC56-6)', () => {
  const calls = files('src').flatMap((f) => {
    const rel = f.split('\\').join('/');
    return replayArguments(code(f)).map((arg) => ({ file: rel, arg }));
  });

  it('les appels de rejeu existent (garde du contrôle lui-même)', () => {
    expect(calls.some((c) => c.file === 'src/backend/modules/sync/service.ts')).toBe(true);
    expect(calls.some((c) => c.file === 'src/backend/sync-server/authority.ts')).toBe(true);
  });

  it('chaque requête est écrite champ par champ, sauf dans les deux relais', () => {
    const wrong = calls.filter((c) => (FORWARDERS.has(c.file) ? c.arg !== 'op' : !/^\{/.test(c.arg) || topLevelSpread(c.arg)));
    expect(wrong).toEqual([]);
  });

  it('actorId et actorName ne sont posés que par sync/service.ts', () => {
    const wrong = calls.filter((c) => /\bactor(Id|Name)\b/.test(c.arg) && !AUTHOR_ALLOWED.has(c.file));
    expect(wrong).toEqual([]);
  });
});
