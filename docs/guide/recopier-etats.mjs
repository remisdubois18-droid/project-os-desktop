// Recopie la colonne « État » de docs/STATUS.md dans docs/guide/etats.md (D-380, DOC-N02).
// Usage : node docs/guide/recopier-etats.mjs
// À lancer quand une PR change l'état d'un cas d'usage dans STATUS.md : verifier-guide.mjs échoue tant que les deux
// tableaux diffèrent. Seule la colonne « État » des lignes existantes est réécrite ; un UC nouveau ou retiré est signalé
// (son chapitre est à choisir à la main).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const guide = dirname(fileURLToPath(import.meta.url));
const status = readFileSync(resolve(guide, '..', 'STATUS.md'), 'utf8');
const cheminEtats = join(guide, 'etats.md');
const etats = readFileSync(cheminEtats, 'utf8');

const source = new Map();
for (const ligne of status.split(/\r?\n/)) {
  const m = /^\| (UC-\d+) \| [^|]* \| ([^|]*) \|/.exec(ligne);
  if (m) source.set(m[1], m[2].trim());
}
const vus = new Set();
let changes = 0;
const sortie = etats.split('\n').map((ligne) => {
  const m = /^(\| (UC-\d+) \| [^|]* \| )([^|]*)( \|.*)$/.exec(ligne);
  if (!m || !source.has(m[2])) return ligne;
  vus.add(m[2]);
  if (m[3].trim() === source.get(m[2])) return ligne;
  changes += 1;
  return `${m[1]}${source.get(m[2])}${m[4]}`;
});
writeFileSync(cheminEtats, sortie.join('\n'));
const manquants = [...source.keys()].filter((uc) => !vus.has(uc));
console.log(`etats.md : ${changes} état(s) recopié(s)${manquants.length ? ` ; à ajouter à la main : ${manquants.join(', ')}` : ''}.`);
if (manquants.length) process.exitCode = 1;
