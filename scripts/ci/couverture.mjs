// EFC-14 (audit du 21/12/2026) : part du code exercée par les essais, publiée par dossier, SANS seuil bloquant pour
// commencer (un plancher par dossier viendra une fois les chiffres connus). Lit le résumé de Vitest (couverture v8,
// `--coverage.reporter=json-summary`, fichier coverage/coverage-summary.json) et écrit un tableau par dossier de src/
// (deux niveaux : src/backend/modules, src/renderer/features…) dans le journal et dans le résumé du passage GitHub.
//
//   node scripts/ci/couverture.mjs [coverage/coverage-summary.json]
import { appendFileSync, readFileSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const CLES = ['lines', 'statements', 'functions', 'branches'];

/** Dossier de regroupement d'un fichier : deux niveaux sous src/ (« src/main » pour un fichier à ce niveau). */
export function dossierDe(fichier) {
  const parts = fichier.split('/');
  const i = parts.indexOf('src');
  if (i < 0) return 'autre';
  const reste = parts.slice(i + 1, -1);
  return ['src', ...reste.slice(0, 2)].join('/');
}

/**
 * Totaux par dossier à partir du résumé de Vitest (`{ total, "<chemin absolu>": { lines: { total, covered }, … } }`).
 * @returns {Map<string, Record<string, { total: number, covered: number }>>}
 */
export function parDossier(resume, racine = process.cwd()) {
  const out = new Map();
  for (const [f, v] of Object.entries(resume)) {
    if (f === 'total') continue;
    const d = dossierDe(relative(racine, f).split(sep).join('/'));
    const acc = out.get(d) ?? Object.fromEntries(CLES.map((k) => [k, { total: 0, covered: 0 }]));
    for (const k of CLES) {
      acc[k].total += v[k]?.total ?? 0;
      acc[k].covered += v[k]?.covered ?? 0;
    }
    out.set(d, acc);
  }
  return out;
}

const taux = ({ total, covered }) => (total ? `${((100 * covered) / total).toFixed(1)} %` : '—');

/** Tableau Markdown, dossiers triés par nom, ligne « Total » en tête. */
export function tableau(resume, racine = process.cwd()) {
  const lignes = ['| Dossier | Lignes | Fonctions | Branches |', '|---|---:|---:|---:|'];
  if (resume.total) lignes.push(`| **Total** | ${taux(resume.total.lines)} | ${taux(resume.total.functions)} | ${taux(resume.total.branches)} |`);
  for (const [d, v] of [...parDossier(resume, racine)].sort(([a], [b]) => (a < b ? -1 : 1))) lignes.push(`| ${d} | ${taux(v.lines)} | ${taux(v.functions)} | ${taux(v.branches)} |`);
  return `${lignes.join('\n')}\n`;
}

/** Ce que le relevé compte : sans cette phrase, un dossier éprouvé par les essais d'intégration paraît presque nu. */
export const PORTEE = 'Essais unitaires seulement. Les essais d’intégration, qui éprouvent la partie locale (`src/backend`), ne sont pas comptés.';

const isMain = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const fichier = process.argv[2] ?? 'coverage/coverage-summary.json';
  const texte = `### Couverture des essais unitaires (EFC-14, sans seuil)\n\n${PORTEE}\n\n${tableau(JSON.parse(readFileSync(fichier, 'utf8')))}`;
  console.log(texte);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${texte}\n`);
}
