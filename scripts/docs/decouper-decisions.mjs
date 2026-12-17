// Découpe le registre des décisions (D-381, constat ARCH-N04 de l'audit du 2026-12-16) : chaque ligne de tableau de
// docs/DECISIONS.md qui porte une décision (identifiant « D-… ») ou qui dépasse 400 caractères est recopiée, sans
// réécriture, dans docs/decisions/<identifiant>.md (une section par colonne) ; dans le registre, elle est remplacée par
// une ligne courte : l'identifiant, le début de la décision et un lien vers le détail.
// Usage : node scripts/docs/decouper-decisions.mjs [--verifier]
// Sans option, le registre et les fichiers sont réécrits ; une ligne déjà découpée (lien « détail ») n'est pas touchée,
// on peut donc relancer après l'ajout d'une décision. --verifier n'écrit rien et sort en erreur s'il reste à découper.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const registre = join(racine, 'docs', 'DECISIONS.md');
const dossier = join(racine, 'docs', 'decisions');
const verifier = process.argv.includes('--verifier');
const LONGUEUR_COURTE = 400;
const RESUME = 220;

/** Cellules d'une ligne de tableau : coupe sur « | » hors des passages `code` et hors « \| ». */
export function cellules(ligne) {
  const out = [];
  let cur = '';
  let code = false;
  for (let i = 1; i < ligne.length; i += 1) {
    const c = ligne[i];
    if (c === '`') code = !code;
    if (c === '\\' && ligne[i + 1] === '|') {
      cur += '\\|';
      i += 1;
      continue;
    }
    if (c === '|' && !code) {
      out.push(cur);
      cur = '';
      continue;
    }
    cur += c;
  }
  if (cur.trim()) out.push(cur);
  return out.map((t) => t.trim());
}

/** Début lisible d'une cellule : le premier passage en gras s'il ouvre la cellule, sinon la première phrase, borné. */
export function resume(texte) {
  let r = texte;
  const gras = /^\*\*(.+?)\*\*/.exec(texte);
  if (gras) r = gras[1];
  else {
    const fin = texte.search(/[.;](\s|$)/);
    if (fin > 0) r = texte.slice(0, fin);
  }
  r = r.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  if (r.length > RESUME) {
    const coupe = r.lastIndexOf(' ', RESUME);
    r = `${r.slice(0, coupe > 80 ? coupe : RESUME)} …`;
  }
  // Un passage `code` ou ** laissé ouvert par la coupe casserait le tableau ou la mise en forme.
  if ((r.match(/`/g) ?? []).length % 2) r = r.replace(/`/g, '');
  return r.replace(/\*\*/g, '').replace(/\|/g, '/');
}

const lignes = readFileSync(registre, 'utf8').split('\n');
let titre2 = '';
let titre3 = '';
let entete = [];
let ecrits = 0;
const vus = new Set();
const sortie = lignes.map((ligne, rang) => {
  if (ligne.startsWith('## ')) [titre2, titre3] = [ligne.slice(3).trim(), ''];
  if (ligne.startsWith('### ')) titre3 = ligne.slice(4).trim();
  if (!ligne.startsWith('|')) {
    entete = [];
    return ligne;
  }
  if (/^\|[\s:|-]+\|?$/.test(ligne)) return ligne;
  const cs = cellules(ligne);
  // Une ligne de tableau sans en-tête au-dessus (ligne de décision collée à un paragraphe) prend l'en-tête du registre.
  const suivante = lignes[rang + 1] ?? '';
  if (entete.length === 0 && /^\|[\s:|-]+\|?$/.test(suivante)) {
    entete = cs;
    return ligne;
  }
  if (entete.length === 0) entete = ['ID', 'Décision', 'Conséquence'];
  const id = cs[0];
  if (!/^[A-Za-z][\w-]*$/.test(id ?? '') || ['ID', 'Id', 'Code'].includes(id)) return ligne;
  if (ligne.includes('](decisions/')) return ligne;
  if (!id.startsWith('D-') && ligne.length <= LONGUEUR_COURTE) return ligne;
  if (vus.has(id)) throw new Error(`Identifiant en double dans le registre : ${id}`);
  vus.add(id);
  // Garde : les cellules recollées redonnent la ligne d'origine (aucun texte perdu par la coupe).
  const sansBord = (t) => t.replace(/[\s|]/g, '');
  if (sansBord(cs.join('')) !== sansBord(ligne)) throw new Error(`Coupe incertaine pour ${id} : à vérifier à la main.`);
  const fichier = `${id}.md`;
  const sections = cs.slice(1).map((texte, i) => `## ${entete[i + 1] || `Colonne ${i + 2}`}\n\n${texte || '—'}\n`);
  const lieu = titre3 ? `${titre2} › ${titre3}` : titre2;
  const detail = `# ${id}\n\nDétail recopié tel quel du [registre des décisions](../DECISIONS.md), section « ${lieu} ».\n\n${sections.join('\n')}`;
  if (!verifier) {
    mkdirSync(dossier, { recursive: true });
    if (!existsSync(join(dossier, fichier)) || readFileSync(join(dossier, fichier), 'utf8') !== detail) writeFileSync(join(dossier, fichier), detail);
  }
  ecrits += 1;
  const lien = `[détail](decisions/${fichier})`;
  // Cellule courte (une date, un mot) : gardée ; longue : son début. Le lien s'ajoute à la dernière cellule.
  const courtes = cs.slice(1).map((t) => (t.length <= 80 ? t : resume(t)));
  if (courtes.length === 0) courtes.push('');
  courtes[courtes.length - 1] = `${courtes[courtes.length - 1]} ${lien}`.trim();
  return `| ${id} | ${courtes.join(' | ')} |`;
});

if (verifier) {
  if (ecrits) {
    console.error(`docs/DECISIONS.md : ${ecrits} ligne(s) à découper ; lancer node scripts/docs/decouper-decisions.mjs`);
    process.exit(1);
  }
  console.log('docs/DECISIONS.md : registre découpé.');
} else {
  writeFileSync(registre, sortie.join('\n'));
  console.log(`docs/DECISIONS.md : ${ecrits} ligne(s) découpée(s) dans docs/decisions/.`);
}
