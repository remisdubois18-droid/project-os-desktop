// Vulnérabilités connues (SEC-N13, audit du 2026-12-16, D-426) : `npm audit` ne doit rien signaler d'élevé ou de critique,
// et chaque vulnérabilité modérée ou faible doit figurer, avec sa raison et sa date, dans
// docs/exploitation/VULNERABILITES_EXCEPTIONS.md. Une exception que `npm audit` ne signale plus fait aussi échouer le
// contrôle (à retirer), de même qu'une exception dont la date « À revoir le » est absente, illisible ou dépassée.
// `--rapport <fichier.json>` lit un rapport `npm audit --json` déjà écrit (essais du script).
// Composants livrés hors npm (audit du 18/12/2026, chantier S3, FAB-06) : docs/exploitation/COMPOSANTS_HORS_NPM.md doit
// les lister à la version livrée, avec une revue datée d'au plus un mois (scripts/composants-hors-npm.mjs) ;
// `--composants <fichier.md>` lit une autre liste (essais).
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ecartsListe, LISTE as LISTE_COMPOSANTS } from './composants-hors-npm.mjs';

const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LISTE = join(racine, 'docs', 'exploitation', 'VULNERABILITES_EXCEPTIONS.md');
const iRapport = process.argv.indexOf('--rapport');
const iListe = process.argv.indexOf('--liste');
const iComposants = process.argv.indexOf('--composants');

let texte;
if (iRapport > 0) texte = readFileSync(process.argv[iRapport + 1], 'utf8');
else {
  const r = spawnSync('npm', ['audit', '--json'], { cwd: racine, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, shell: process.platform === 'win32' });
  texte = r.stdout;
}
let rapport;
try {
  rapport = JSON.parse(texte);
} catch {
  console.error('Vulnérabilités connues : rapport de npm audit illisible (réseau ?).');
  process.exit(2);
}
if (rapport.error) {
  console.error(`Vulnérabilités connues : npm audit a échoué (${rapport.error.summary ?? rapport.error.code ?? 'erreur'}).`);
  process.exit(2);
}

/** Avis signalés (identifiant GHSA → gravité, paquet). */
const avis = new Map();
for (const [paquet, v] of Object.entries(rapport.vulnerabilities ?? {})) {
  for (const via of v.via ?? []) {
    if (typeof via !== 'object' || !via.url) continue;
    const id = via.url.split('/').pop();
    avis.set(id, { gravite: via.severity ?? v.severity, paquet: `${paquet} ${via.range ?? ''}`.trim() });
  }
}
/** Cellules d'une ligne de tableau Markdown (`| a | b |` → ['a', 'b']). */
const cellules = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
const lignes = readFileSync(iListe > 0 ? process.argv[iListe + 1] : LISTE, 'utf8').split('\n');
// Colonne « À revoir le » repérée par son en-tête ; sans en-tête, la dernière colonne.
const entete = lignes.find((l) => l.trim().startsWith('|') && /À revoir le/i.test(l));
const iRevoir = entete ? cellules(entete).findIndex((c) => /^À revoir le$/i.test(c)) : -1;
/** Exceptions listées (identifiant GHSA → date de revue écrite, ou chaîne vide). */
const exceptions = new Map();
for (const l of lignes) {
  const id = /^\|\s*(GHSA-[0-9a-z-]+)\s*\|/i.exec(l)?.[1];
  if (!id) continue;
  const c = cellules(l);
  exceptions.set(id, (iRevoir >= 0 ? c[iRevoir] : c[c.length - 1]) ?? '');
}
// Date du jour, locale, au format AAAA-MM-JJ (comparable comme une chaîne).
const maintenant = new Date();
const aujourdhui = [maintenant.getFullYear(), String(maintenant.getMonth() + 1).padStart(2, '0'), String(maintenant.getDate()).padStart(2, '0')].join('-');
const dateValide = (d) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = Date.parse(`${d}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
};

const ecarts = [];
for (const [id, revoir] of exceptions) {
  if (!dateValide(revoir)) ecarts.push(`${id} : date « À revoir le » absente ou illisible (attendu AAAA-MM-JJ) dans docs/exploitation/VULNERABILITES_EXCEPTIONS.md`);
  else if (revoir < aujourdhui) ecarts.push(`${id} : date de revue dépassée (${revoir}) : réexaminer l'exception, puis la retirer ou repousser sa date avec sa raison`);
}
for (const [id, a] of avis) {
  if (a.gravite === 'high' || a.gravite === 'critical') ecarts.push(`${id} (${a.paquet}) : gravité ${a.gravite}, jamais acceptée : mettre à jour le composant`);
  else if (!exceptions.has(id)) ecarts.push(`${id} (${a.paquet}) : gravité ${a.gravite}, absente de docs/exploitation/VULNERABILITES_EXCEPTIONS.md : corriger, ou l'y inscrire avec sa raison et sa date`);
}
for (const id of exceptions.keys()) if (!avis.has(id)) ecarts.push(`${id} : plus signalée par npm audit : retirer sa ligne de docs/exploitation/VULNERABILITES_EXCEPTIONS.md`);

const ecartsComposants = ecartsListe(readFileSync(iComposants > 0 ? process.argv[iComposants + 1] : LISTE_COMPOSANTS, 'utf8'));
for (const e of ecartsComposants) ecarts.push(`composant hors npm — ${e}`);

if (ecarts.length > 0) {
  console.error(`Vulnérabilités connues : ${ecarts.length} écart(s).\n- ${ecarts.join('\n- ')}`);
  process.exit(1);
}
console.log(`Vulnérabilités connues : ${avis.size} avis signalé(s), tous dans la liste des exceptions datées ; aucun élevé ni critique. Composants hors npm : liste à jour et revue datée.`);
