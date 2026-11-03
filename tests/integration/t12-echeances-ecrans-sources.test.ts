/**
 * T12c (leçon 8) — les promesses faites sur les règles d'échéance tiennent dans le code source : « quand vous ouvrez l'application » (un pilote d'écran, un seul
 * minuteur d'écran arrêté au démontage, aucun minuteur du processus principal), « une fois par carte et par échéance » (la marque est réclamée avant tout geste),
 * « ne touche jamais l'échéance » (aucune méthode qui écrit la fiche), « ne réveille aucune règle » (aucun événement publié). Le pilote est monté une fois.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (f: string) => readFileSync(`src/renderer/features/projects/views/${f}`, 'utf8');

describe('T12c : les promesses tiennent dans le code', () => {
  it('« quand vous ouvrez l’application » : un pilote d’écran, un seul minuteur d’écran (le jour qui change), arrêté au démontage, aucun minuteur du processus principal ni tâche de fond', () => {
    const hook = read('use-due-rules.ts');
    expect((hook.match(/setInterval\(/g) ?? []).length).toBe(1);
    expect(hook).toContain('clearInterval(id)');
    expect(hook).not.toMatch(/setTimeout|requestIdleCallback|Worker\(|child_process|node:|ipcRenderer|shell\./);
    expect(hook).toContain('60_000');
    expect(read('rules-due.ts')).not.toMatch(/setInterval|setTimeout|Date\.now|new Date\(/); // le jour est toujours passé, jamais lu ici
    expect(hook).toMatch(/gate\.once\(o\.projectId, /); // un tour par projet, par compte et par jour
    expect(hook).toMatch(/if \(day === lastDay\) return;/); // rien n'est appelé tant que le jour est le même
  });
  it('« une fois par carte et par échéance » : la marque est réclamée avant tout geste, avec l’échéance de la carte et le seuil dans la clé', () => {
    const run = read('rules-due.ts');
    expect(run.indexOf("'rule.claimFired'")).toBeLessThan(run.indexOf("'rule.begin'"));
    expect(run).toContain('dueFireKey(spec.when, due)');
  });
  it('« ne touche jamais l’échéance » : aucune méthode d’écriture de la fiche, du responsable ni de l’étape dans le pilote ni dans la suite', () => {
    for (const f of ['rules-due.ts', 'use-due-rules.ts']) expect(read(f), f).not.toMatch(/['"`](items\.(update|transition|delete)|projects\.|phases\.)/);
  });
  it('« ne réveille aucune autre règle » : la suite ne publie aucun événement', () => {
    for (const f of ['rules-due.ts', 'use-due-rules.ts']) expect(read(f), f).not.toMatch(/publishCardEvent|automation-events|subscribeCardEvents/);
  });
  it('le pilote est monté une fois dans la vue du tableau, hors copie partielle, sans bouton ni ligne ajoutés', () => {
    const view = readFileSync('src/renderer/features/projects/views/KanbanView.tsx', 'utf8');
    expect((view.match(/useDueRules\(/g) ?? []).length).toBe(1);
    expect(view).toMatch(/useDueRules\(\{[^}]*active: !copy/);
  });
});
