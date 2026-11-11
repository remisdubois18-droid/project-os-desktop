#!/usr/bin/env node
// SM-27 — réécriture des TEXTES AFFICHÉS « phase » → « étape » (jamais un identifiant, un commentaire, du SQL, un jeton {{…}} ni une expression ${…}).
// Usage : node scripts/sm27-reecrire.mjs [--appliquer]. Sans option : liste seulement (essai à blanc).
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const appliquer = process.argv.includes('--appliquer');
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(n) && !/\.d\.ts$/.test(n) ? [p] : []; });
const GELE = (f) => /^src\/core\/(contracts|methods\/builtin)\//.test(f) || /^src\/core\/methods\/library\/.*-\d+\.0\.0\.ts$/.test(f) || /migrations\.ts$/.test(f);
const SQL = /\b(SELECT|INSERT|UPDATE|ALTER|CREATE|DELETE|PRAGMA)\b.*\b(FROM|INTO|SET|TABLE|WHERE|VALUES)\b/;
// Fichiers où « Phase » est un nom lu par une machine (en-tête d’import, clé de colonne) : relus à la main, jamais réécrits ici.
const A_LA_MAIN = new Set(['src/core/imports/mapping.ts', 'src/core/imports/plan.ts', 'src/core/connectors/values.ts', 'src/backend/modules/providers/context-pack.ts']);
const mask = (s) => s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`\\])\/\/.*$/gm, (m, a) => a + ' '.repeat(m.length - a.length));
function reecrire(t) {
  // découpe en morceaux hors ${…} et {{…}}
  return t.split(/(\$\{[^}]*\}|\{\{[^}]*\}\})/).map((part, i) => i % 2 ? part : part
    .replace(/\b([Ll])a phase\b/g, '$1’étape').replace(/\b([Ll])a phases\b/g, '$1es étapes')
    .replace(/\bde phase(s?)\b/g, 'd’étape$1').replace(/\bDe phase(s?)\b/g, 'D’étape$1')
    .replace(/\bPhases\b/g, 'Étapes').replace(/\bphases\b/g, 'étapes').replace(/\bPhase\b/g, 'Étape').replace(/\bphase\b/g, 'étape')).join('');
}
let total = 0;
for (const f of walk('src')) {
  if (GELE(f) || A_LA_MAIN.has(f)) continue;
  const src = readFileSync(f, 'utf8'); const m = mask(src); let out = ''; let last = 0; let n = 0;
  const re = /(['"`])((?:\\.|(?!\1)[^\\\n])*)\1|>([^<>{}=;\n]*[A-Za-zÀ-ÿ][^<>{}=;\n]*)</g;
  for (const x of m.matchAll(re)) {
    const body = x[2] ?? x[3]; if (body === undefined || !/\bphases?\b/i.test(body)) continue;
    if (x[2] !== undefined && !/\s/.test(body) && !/^[A-ZÀ-Ý]/.test(body)) continue;
    if (SQL.test(body) || /\bphase-|_phase|phase_|\bphase\.|\.phase\b/.test(body)) continue;
    const orig = src.slice(x.index, x.index + x[0].length); const bodyStart = x.index + x[0].indexOf(body, x[2] !== undefined ? 1 : 1);
    const nb = reecrire(body); if (nb === body) continue;
    out += src.slice(last, bodyStart) + nb; last = bodyStart + body.length; n++;
    console.log(`${f}:${src.slice(0, x.index).split('\n').length}\t${body.trim().slice(0, 90)}\t→\t${nb.trim().slice(0, 90)}`);
  }
  if (n && appliquer) writeFileSync(f, out + src.slice(last));
  total += n;
}
console.log(`# ${total} textes ${appliquer ? 'réécrits' : 'à réécrire (essai à blanc)'}`);
