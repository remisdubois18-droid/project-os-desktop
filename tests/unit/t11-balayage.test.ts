/**
 * T11a — balayage statique (D-66, D-69, D-112) : le module `automations`, le noyau des gestes et la suite d'exécution **n'importent ni
 * n'appellent** `items.transition`, `projects.close`, `phases.*`, `risks.*`, `items.delete` ; aucune exécution de code libre (`eval`, `new Function`,
 * `vm`, `child_process`, `import()` dynamique, `setInterval`/`setTimeout` de fond) ; les extensions n'ont aucun accès à `automation.*`.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildRules } from '../../src/core/access/catalog';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';

// `fileURLToPath` : sous Windows, `.pathname` rend `/D:/a/…`, que `join` transforme en `\D:\a\…` (introuvable). Sous Linux : même chaîne.
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8');
const filesIn = (dir: string): string[] => readdirSync(join(ROOT, dir)).filter((f) => f.endsWith('.ts')).map((f) => `${dir}/${f}`);
const SCANNED = [
  ...filesIn('src/backend/modules/automations'),
  'src/core/domain/automation-steps.ts',
  'src/core/domain/automation-events.ts',
  'src/core/domain/automation-limits.ts',
  'src/core/contracts/api/automations.ts',
  'src/renderer/features/projects/views/automation-run.ts',
  'src/renderer/features/projects/views/automation-undo.ts',
  'src/renderer/features/projects/views/automation-events.ts',
  'src/renderer/features/projects/views/use-automations.ts',
  // T11b
  'src/core/domain/automation-dates.ts',
  'src/renderer/features/projects/views/automation-due.ts',
  'src/renderer/features/projects/views/automation-due-messages.ts',
  // T11c
  'src/core/domain/automation-repeat.ts',
  'src/renderer/features/projects/views/automation-open.ts',
  'src/renderer/features/projects/views/automation-repeat-messages.ts',
  'src/renderer/features/projects/views/use-open-repeats.ts',
  'src/renderer/features/projects/views/use-due-repeat.ts',
];
/** Sans les commentaires : le balayage juge le code, pas les phrases qui disent ce que le code ne fait pas. */
const code = (rel: string): string => read(rel).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('T11a : ce que les boutons ne font jamais', () => {
  it.each(SCANNED)('%s ne nomme aucune méthode qui change l’étape, le projet, les risques ou la suppression', (rel) => {
    const src = code(rel);
    for (const m of ['items.transition', 'projects.close', 'projects.reopen', 'projects.archive', 'projects.delete', 'projects.update', 'phases.', 'risks.', 'items.delete', 'baselines.', 'milestones.']) expect(src.includes(m), `${rel} : ${m}`).toBe(false);
  });
  it.each(SCANNED)('%s n’exécute aucun code libre et ne lance aucune minuterie de fond', (rel) => {
    const src = code(rel);
    expect(src, rel).not.toMatch(/\beval\s*\(|new\s+Function|\bFunction\s*\(|node:vm|child_process|\bimport\s*\(|setInterval|setTimeout|requestIdleCallback|Worker\(/);
  });
  it('seuls les gestes du menu fermé sont exécutés : la suite appelle exactement ces méthodes (et les méthodes automation.*)', () => {
    const run = code('src/renderer/features/projects/views/automation-run.ts') + code('src/renderer/features/projects/views/automation-undo.ts');
    const called = new Set([...run.matchAll(/call\(\s*(?:step\.mode === 'add' \? '([a-z.A-Z]+)' : '([a-z.A-Z]+)'|ch\.before \? '([a-z.A-Z]+)' : '([a-z.A-Z]+)'|'([a-zA-Z]+\.[a-zA-Z]+)')/g)].flatMap((m) => m.slice(1).filter(Boolean) as string[]));
    const allowed = new Set(['board.get', 'board.getArchive', 'board.getDone', 'board.getTemplates', 'items.list', 'items.get', 'items.update', 'items.create', 'label.get', 'label.attach', 'label.detach', 'board.placeCard', 'board.setDone', 'board.archiveCards', 'board.restoreCards', 'comment.add', 'automation.beginRun', 'automation.finishRun', 'automation.markUndone']);
    for (const m of called) expect(allowed.has(m), `méthode appelée hors du menu fermé : ${m}`).toBe(true);
    expect(called.size).toBeGreaterThan(10);
  });
  it('les extensions n’ont aucun accès à automation.* : aucune méthode du module n’est dans les permissions d’extension', () => {
    const rules = buildRules(API_MODULE_PARAMS);
    const methods = [...rules.keys()].filter((m) => m.startsWith('automation.'));
    expect(methods).toHaveLength(12); // T11a : huit ; T11b : `automation.setDueRepeat` ; T11c : `saveRepeat`, `archiveRepeat`, `restoreRepeat`
    const extensionSrc = filesIn('src/backend/modules/extensions').map((f) => read(f)).join('\n') + filesIn('src/core/extensions').map((f) => read(f)).join('\n');
    expect(extensionSrc).not.toMatch(/automation\./);
  });
});
