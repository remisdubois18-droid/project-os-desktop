// Synthèse de la campagne complémentaire Linux : relit les rapports JSON de Vitest et de Playwright d'un dossier
// (récursivement) et confronte chaque essai attendu de `manifeste.json` à son statut réel. Un essai ignoré, absent ou en
// échec rend la sortie 1 : aucun « skipped » n'est compté comme exécuté.
// Usage : node scripts/campagne/synthese.mjs <dossier des rapports> [fichier Markdown de sortie]
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [dir, outFile] = process.argv.slice(2);
if (!dir) {
  console.error('Usage : node scripts/campagne/synthese.mjs <dossier des rapports> [sortie.md]');
  process.exit(2);
}
const manifest = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'manifeste.json'), 'utf8'));

const files = [];
const walk = (d) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (n.endsWith('.json')) files.push(p);
  }
};
walk(dir);

const norm = (f) => f.replace(/\\/g, '/').replace(/^.*?(tests\/)/, '$1');
/** Statuts observés par essai : `fichier::nom` → liste de { statut, rapport }. */
const seen = new Map();
const note = (file, name, status, report) => {
  const k = `${norm(file)}::${name}`;
  if (!seen.has(k)) seen.set(k, []);
  seen.get(k).push({ status, report });
};
const pwSuite = (s, file, titles, report) => {
  const f = s.file ?? file;
  for (const spec of s.specs ?? []) {
    for (const t of spec.tests ?? []) {
      const last = t.results?.[t.results.length - 1];
      const status = t.status === 'skipped' || last?.status === 'skipped' ? 'skipped' : last?.status === 'passed' ? 'passed' : last ? 'failed' : 'skipped';
      note(`tests/e2e/${f}`, [...titles, spec.title].join(' > '), status, report);
    }
  }
  for (const c of s.suites ?? []) pwSuite(c, f, c.title && !c.title.endsWith('.ts') ? [...titles, c.title] : titles, report);
};
for (const p of files) {
  let d;
  try {
    d = JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    continue;
  }
  const report = p.slice(dir.length).replace(/^[\\/]/, '');
  if (Array.isArray(d.testResults)) {
    for (const r of d.testResults) for (const t of r.assertionResults ?? []) note(r.name, [...t.ancestorTitles, t.title].join(' > '), t.status, report);
  } else if (Array.isArray(d.suites) && d.config) {
    for (const s of d.suites) pwSuite(s, s.file, [], report);
  }
}

/** Un essai est réussi s'il a réussi dans au moins un passage et n'a échoué dans aucun. */
const verdict = (obs) => {
  if (!obs?.length) return 'ABSENT';
  if (obs.some((o) => o.status === 'failed')) return 'FAIL';
  if (obs.some((o) => o.status === 'passed')) return 'PASS';
  return 'SKIP';
};

const lines = ['| Famille | Attendus | Exécutés | PASS | FAIL | SKIP restant | Absents |', '|---|---:|---:|---:|---:|---:|---:|'];
const detail = [];
const total = { a: 0, x: 0, p: 0, f: 0, s: 0, m: 0 };
for (const fam of Object.values(manifest)) {
  const c = { a: 0, x: 0, p: 0, f: 0, s: 0, m: 0 };
  detail.push('', `### ${fam.label}${fam.note ? ` (${fam.note})` : ''}`, '', '| Essai | Verdict | Passages |', '|---|---|---|');
  for (const t of fam.attendus) {
    const obs = seen.get(`${t.fichier}::${t.nom}`);
    const v = verdict(obs);
    c.a++;
    if (v === 'PASS') (c.x++, c.p++);
    else if (v === 'FAIL') (c.x++, c.f++);
    else if (v === 'SKIP') c.s++;
    else c.m++;
    const runs = (obs ?? []).map((o) => `${o.report} : ${o.status}`).join(' ; ') || '—';
    detail.push(`| \`${t.fichier}\` › ${t.nom.replace(/\|/g, '\\|')} | ${v} | ${runs.replace(/\|/g, '\\|')} |`);
  }
  lines.push(`| ${fam.label} | ${c.a} | ${c.x} | ${c.p} | ${c.f} | ${c.s} | ${c.m} |`);
  for (const k of Object.keys(total)) total[k] += c[k];
}
lines.push(`| **TOTAL** | **${total.a}** | **${total.x}** | **${total.p}** | **${total.f}** | **${total.s}** | **${total.m}** |`);
const md = ['## Campagne complémentaire Linux — synthèse', '', ...lines, '', `Rapports lus : ${files.length}.`, ...detail, ''].join('\n');
console.log(md);
if (outFile) writeFileSync(outFile, md);
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, md, { flag: 'a' });
process.exit(total.f || total.s || total.m ? 1 : 0);
