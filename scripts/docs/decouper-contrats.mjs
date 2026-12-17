// Découpe docs/CONTRACTS.md (D-381, constat ARCH-N04 de l'audit du 2026-12-16), sans réécrire le texte :
// - le § 8 « Journal des contrats » va dans docs/contrats/journal-AAAA-MM.md, un fichier par mois ;
// - le § 9 (partage par empreinte, réplication, dossiers de fichiers : en grande partie le mode équipe retiré, D-312 et
//   D-313) va dans docs/contrats/partage-N.md, coupé aux titres pour rester sous 140 Ko par fichier, sauf le § 9.1
//   « Règles communes », toujours cité pour les frontières entre modules, qui reste dans CONTRACTS.md.
// Usage (une fois) : node scripts/docs/decouper-contrats.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const source = join(racine, 'docs', 'CONTRACTS.md');
const dossier = join(racine, 'docs', 'contrats');
const MAX = 140 * 1024;
const lignes = readFileSync(source, 'utf8').split('\n');
const debut8 = lignes.findIndex((l) => l.startsWith('## 8. '));
const debut9 = lignes.findIndex((l) => l.startsWith('## 9. '));
const debut91 = lignes.findIndex((l) => l.startsWith('### 9.1 '));
const debut92 = lignes.findIndex((l) => l.startsWith('### 9.2 '));
const fin = lignes.findIndex((l, i) => i > debut9 && l.startsWith('## '));
if ([debut8, debut9, debut91, debut92].some((i) => i < 0) || fin >= 0) throw new Error('CONTRACTS.md : structure inattendue, rien n’est écrit.');
mkdirSync(dossier, { recursive: true });
const octets = (t) => Buffer.byteLength(t, 'utf8');

// § 8 : en-tête du tableau, puis une ligne par changement datée « | AAAA-MM-JJ | ».
const journal = lignes.slice(debut8 + 1, debut9);
const enTete = journal.filter((l) => l.startsWith('|')).slice(0, 2);
const parMois = new Map();
const horsTableau = [];
for (const l of journal) {
  const m = /^\| (\d{4}-\d{2})-\d{2} /.exec(l);
  if (m) parMois.set(m[1], [...(parMois.get(m[1]) ?? []), l]);
  else if (!enTete.includes(l) && l.trim()) horsTableau.push(l);
}
const mois = [...parMois.keys()].sort();
for (const m of mois) {
  writeFileSync(join(dossier, `journal-${m}.md`), `# Journal des contrats — ${m}\n\nPartie du § 8 de [CONTRACTS.md](../CONTRACTS.md), déplacée telle quelle le 2026-12-17 (D-381).\n\n${[...enTete, ...parMois.get(m)].join('\n')}\n`);
}

// § 9.2 et suivants : coupés aux titres, sinon au début d'un paragraphe, d'une puce ou d'une ligne de tableau, sous MAX.
const partage = lignes.slice(debut92);
const morceaux = [];
let cur = [];
const titre = (l) => /^#{3,4} /.test(l);
for (const l of partage) {
  const taille = octets(cur.join('\n'));
  const debutDeBloc = l.trim() === '' || /^(\s*[-*] |\s*\d+\. |\| )/.test(l);
  if (cur.length && ((titre(l) && taille > MAX * 0.6) || (debutDeBloc && taille > MAX * 0.8) || taille > MAX)) {
    morceaux.push(cur);
    cur = [];
  }
  cur.push(l);
}
if (cur.length) morceaux.push(cur);
morceaux.forEach((m, i) => {
  const note = `# Contrats — partage par empreinte, réplication, dossiers de fichiers (partie ${i + 1} sur ${morceaux.length})\n\nSuite du § 9 de [CONTRACTS.md](../CONTRACTS.md) (§ 9.2 et suivants), déplacée telle quelle le 2026-12-17 (D-381). Ces sections décrivent en grande partie le **travail en équipe, retiré de la V1** (D-312, D-313) : à lire comme historique, sauf ce qui porte sur un seul poste.\n\n`;
  writeFileSync(join(dossier, `partage-${i + 1}.md`), `${note}${m.join('\n')}\n`);
});

const liensJournal = mois.map((m) => `[${m}](contrats/journal-${m}.md)`).join(', ');
const liensPartage = morceaux.map((_, i) => `[partie ${i + 1}](contrats/partage-${i + 1}.md)`).join(', ');
const reste = [
  ...lignes.slice(0, debut8 + 1),
  '',
  `Le journal est rangé par mois dans \`docs/contrats/\` (D-381) : ${liensJournal}. Tout changement de contrat ajoute sa ligne au fichier du mois en cours.`,
  ...(horsTableau.length ? ['', ...horsTableau] : []),
  '',
  ...lignes.slice(debut9, debut92),
  `### 9.2 et suivantes\n\nDéplacées dans \`docs/contrats/\` (D-381), sans changement de texte : ${liensPartage}. Elles décrivent surtout le travail en équipe, retiré de la V1 (D-312, D-313).`,
  '',
];
writeFileSync(source, reste.join('\n'));
console.log(`CONTRACTS.md : journal en ${mois.length} mois, § 9.2 et suivants en ${morceaux.length} partie(s).`);
