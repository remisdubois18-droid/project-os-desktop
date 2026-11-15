/**
 * T12a — balayage statique (D-66, D-69, D-112) : toute méthode d'écriture de T12 figure dans l'inventaire de la garde de prêt (F3B) et dans le classement de
 * récupération (`RECOVERY_FIELDS`), a sa règle de droit au catalogue ; le module, le noyau des règles et la suite d'exécution n'importent ni n'appellent
 * `items.transition`, `projects.*`, `phases.*`, `items.update` (échéance, responsable) ni la suppression ; aucune exécution de code libre, aucune minuterie de fond
 * (« rien ne tourne application fermée ») ; les extensions n'ont aucun accès à `rule.*`.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildRules } from '../../src/core/access/catalog';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { RECOVERY_FIELDS } from '../../src/backend/modules/sync/recovery-fields';

// `fileURLToPath` : sous Windows, `.pathname` rend `/D:/a/…`, que `join` transforme en `\D:\a\…` (introuvable). Sous Linux : même chaîne.
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8');
const filesIn = (dir: string): string[] => readdirSync(join(ROOT, dir)).filter((f) => f.endsWith('.ts')).map((f) => `${dir}/${f}`);
const code = (rel: string): string => read(rel).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const SCANNED = [
  ...filesIn('src/backend/modules/rules'),
  'src/core/domain/automation-rules.ts',
  'src/core/domain/automation-rule-text.ts',
  'src/core/contracts/api/rules.ts',
  'src/renderer/features/projects/views/rules-run.ts',
  'src/renderer/features/projects/views/rules-events.ts',
  'src/renderer/features/projects/views/use-rules-engine.ts',
  'src/renderer/features/projects/views/rules-due.ts',
  'src/renderer/features/projects/views/rules-due-messages.ts',
];
const METHODS = Object.keys(API_MODULE_PARAMS.rule!).sort();

describe('T12 : aucune méthode cachée', () => {
  it('le module expose exactement ses méthodes, chacune avec une règle de droit au catalogue', () => {
    expect(METHODS).toEqual(['rule.archive', 'rule.begin', 'rule.claimFired', 'rule.create', 'rule.finish', 'rule.list', 'rule.listFired', 'rule.restore', 'rule.setCap', 'rule.skip', 'rule.update']);
    const rules = buildRules(API_MODULE_PARAMS);
    for (const m of METHODS) expect(rules.get(m)?.status, m).toBe('precise');
  });
  it('chaque méthode d’écriture est classée pour la récupération et figure dans l’inventaire de la garde de prêt', () => {
    const rules = buildRules(API_MODULE_PARAMS);
    const inventory = read('tests/integration/f3b-garde-inventaire.test.ts');
    for (const m of METHODS) {
      if (rules.get(m)!.nature === 'read') continue;
      expect(Object.prototype.hasOwnProperty.call(RECOVERY_FIELDS, m), `récupération : ${m}`).toBe(true);
      expect(inventory.includes(`'${m}'`), `inventaire F3B : ${m}`).toBe(true);
    }
  });
  it.each(SCANNED)('%s ne nomme aucune méthode qui change l’étape, le projet, la suppression ou l’échéance', (rel) => {
    const src = code(rel);
    for (const m of ['items.transition', 'items.update', 'items.delete', 'projects.', 'phases.', 'risks.', 'baselines.', 'milestones.', 'finance.']) expect(new RegExp(`['"\`]${m.replace('.', '\\.')}`).test(src), `${rel} nomme la méthode ${m}`).toBe(false);
  });
  it.each(SCANNED)('%s n’exécute aucun code libre et ne lance aucune minuterie de fond', (rel) => {
    expect(code(rel), rel).not.toMatch(/\beval\s*\(|new\s+Function|\bFunction\s*\(|node:vm|child_process|\bimport\s*\(|setInterval|setTimeout|requestIdleCallback|Worker\(/);
  });
  it('les extensions n’ont aucun accès à rule.*', () => {
    const extensionSrc = filesIn('src/backend/modules/extensions').map((f) => read(f)).join('\n') + filesIn('src/core/extensions').map((f) => read(f)).join('\n');
    expect(extensionSrc).not.toMatch(/['"`]rule\./);
  });
});
