// Inventaire (lecture seule) des fichiers d'essai et des cas `it(`/`test(` par zone : methods, studio, packs, workflow…
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const REPO = process.argv[2];
const TESTS = join(REPO, 'tests');
function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(test|spec)\.tsx?$/.test(f) ? [p] : [];
  });
}
const files = walk(TESTS);
const ZONES = {
  'core/studio (import)': /core\/studio\//,
  'core/methods (import)': /core\/methods\//,
  'features/studio (import)': /features\/studio\//,
  'modules/studio (import)': /modules\/studio\//,
  'method-validation (import)': /domain\/method-validation/,
  'conditions (import)': /domain\/conditions/,
  'workflow (import)': /domain\/workflow/,
  'phases (import)': /domain\/phases/,
  'packs (import core/packs ou modules/packs)': /(core|modules)\/packs/,
  'expressions (import)': /domain\/expressions/,
  'project-migration (import)': /project-migration|domain\/migration/,
};
const KEYWORDS = {
  'appel methods.* (texte)': /['"`]methods\.(createDraft|updateDraft|publish|importDefinition|deprecate|reinstate|deleteDraft|validate)/,
  'appel studio.* (texte)': /['"`]studio\.(exportPack|readPack|importPack)/,
  'appel packs.* (texte)': /['"`]packs\.(create|import|export|read|get|list)/,
  'migration de projet (projects.migrate…)': /projects\.(migrat|previewMigration|planMigration)|migrateProject|migrationPlan/,
};
const countCases = (t) => (t.match(/(^|\s)(it|test)(\.each\([^)]*\))?\s*\(/g) ?? []).length;
const out = {};
for (const [name, re] of [...Object.entries(ZONES), ...Object.entries(KEYWORDS)]) out[name] = { files: 0, cases: 0, byDir: {} };
let total = 0;
for (const f of files) {
  const t = readFileSync(f, 'utf8');
  total += countCases(t);
  const imports = (t.match(/from\s+['"][^'"]+['"]/g) ?? []).join('\n');
  const dir = relative(TESTS, f).split('/')[0];
  for (const [name, re] of Object.entries(ZONES)) {
    if (re.test(imports)) { out[name].files++; out[name].cases += countCases(t); out[name].byDir[dir] = (out[name].byDir[dir] ?? 0) + 1; }
  }
  for (const [name, re] of Object.entries(KEYWORDS)) {
    if (re.test(t)) { out[name].files++; out[name].cases += countCases(t); out[name].byDir[dir] = (out[name].byDir[dir] ?? 0) + 1; }
  }
}
console.log(`Fichiers d'essai : ${files.length}, cas it/test (approx.) : ${total}`);
for (const [k, v] of Object.entries(out)) console.log(`${k} : ${v.files} fichier(s), ~${v.cases} cas ; ${JSON.stringify(v.byDir)}`);
// Fichiers dont le nom évoque le studio / les méthodes
const named = files.map((f) => relative(REPO, f)).filter((f) => /stu-|studio|method|methode|pack|workflow|simulation|condition|guid|starter|trial|essai|migration/i.test(f));
console.log(`\nFichiers nommés studio/méthode/pack/workflow/migration : ${named.length}`);
for (const f of named) console.log(' ' + f);
