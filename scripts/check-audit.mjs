// Vulnérabilités connues (SEC-N13, audit du 2026-12-16, D-414) : `npm audit` ne doit rien signaler d'élevé ou de critique,
// et chaque vulnérabilité modérée ou faible doit figurer, avec sa raison et sa date, dans
// docs/exploitation/VULNERABILITES_EXCEPTIONS.md. Une exception que `npm audit` ne signale plus fait aussi échouer le
// contrôle (à retirer). `--rapport <fichier.json>` lit un rapport `npm audit --json` déjà écrit (essais du script).
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LISTE = join(racine, 'docs', 'exploitation', 'VULNERABILITES_EXCEPTIONS.md');
const iRapport = process.argv.indexOf('--rapport');
const iListe = process.argv.indexOf('--liste');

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
const exceptions = new Set(
  readFileSync(iListe > 0 ? process.argv[iListe + 1] : LISTE, 'utf8')
    .split('\n')
    .map((l) => /^\|\s*(GHSA-[0-9a-z-]+)\s*\|/i.exec(l)?.[1])
    .filter(Boolean),
);

const ecarts = [];
for (const [id, a] of avis) {
  if (a.gravite === 'high' || a.gravite === 'critical') ecarts.push(`${id} (${a.paquet}) : gravité ${a.gravite}, jamais acceptée : mettre à jour le composant`);
  else if (!exceptions.has(id)) ecarts.push(`${id} (${a.paquet}) : gravité ${a.gravite}, absente de docs/exploitation/VULNERABILITES_EXCEPTIONS.md : corriger, ou l'y inscrire avec sa raison et sa date`);
}
for (const id of exceptions) if (!avis.has(id)) ecarts.push(`${id} : plus signalée par npm audit : retirer sa ligne de docs/exploitation/VULNERABILITES_EXCEPTIONS.md`);

if (ecarts.length > 0) {
  console.error(`Vulnérabilités connues : ${ecarts.length} écart(s).\n- ${ecarts.join('\n- ')}`);
  process.exit(1);
}
console.log(`Vulnérabilités connues : ${avis.size} avis signalé(s), tous dans la liste des exceptions datées ; aucun élevé ni critique.`);
