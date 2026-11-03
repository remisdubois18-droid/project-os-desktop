/**
 * T12c (leçon 8) — chaque promesse faite à la personne sur les règles d'échéance est vraie. « Les règles d'échéance agissent quand vous ouvrez l'application, une
 * fois par carte » : comparée au code (un pilote d'écran, un tour par projet et par jour, la marque de l'échéance), jamais à un minuteur du processus principal.
 * Mots simples : pas de « déclencheur », « événement », « workflow ». Phrases exactes. Aucun titre de carte dans les phrases du tour.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as due from '../../src/renderer/features/projects/views/rules-due-messages';
import * as m from '../../src/renderer/features/projects/views/kanban-rules-messages';
import { WHEN_CHOICES } from '../../src/core/domain/automation-rule-text';

const read = (f: string) => readFileSync(`src/renderer/features/projects/views/${f}`, 'utf8');

describe('T12c : phrases', () => {
  it('phrases du tour, exactes, sans titre de carte', () => {
    expect(due.dueActed(1)).toBe('Une règle d’échéance a agi sur 1 carte.');
    expect(due.dueActed(3)).toBe('Des règles d’échéance ont agi sur 3 cartes.');
    expect(due.duePartial(1)).toBe('1 règle d’échéance n’a agi qu’en partie.');
    expect(due.duePartial(2)).toBe('2 règles d’échéance n’ont agi qu’en partie.');
    expect(due.dueBlocked(1, due.DUE_PAUSED)).toBe('Règles d’échéance non appliquées sur 1 carte : les automatisations sont en pause.');
    expect(due.dueBlocked(4, due.DUE_LENT)).toBe('Règles d’échéance non appliquées sur 4 cartes : le projet est prêté depuis ce poste, les règles d’échéance reprendront quand il sera rendu.');
    expect(due.dueDenied(2)).toBe('Règles d’échéance sans effet sur 2 cartes : vos droits ne le permettent pas.');
    expect(due.DUE_CAP).toBe('Plafond de règles atteint : les cartes restantes seront traitées demain, à l’ouverture.');
  });
  it('aucun jargon', () => {
    expect(JSON.stringify({ ...due, d: [due.dueActed(2), due.dueBlocked(2, due.DUE_RIGHTS)] })).not.toMatch(/déclencheur|trigger|webhook|workflow|événement/i);
    expect(JSON.stringify(m)).not.toMatch(/déclencheur|trigger|webhook|workflow|événement/i);
    for (const c of WHEN_CHOICES) expect(c.label).not.toMatch(/déclencheur|trigger|événement|workflow/i);
  });
  it('l’aide dit que les règles d’échéance agissent à l’ouverture, une fois par carte et par échéance, et ne touchent pas à l’échéance', () => {
    const help = m.RULES_HELP.join(' ');
    expect(help).toContain('Une règle d’échéance agit, elle, quand vous ouvrez l’application.');
    expect(help).toContain('Une règle d’échéance agit une seule fois par carte et par échéance : si l’échéance de la carte change, elle peut agir de nouveau. Elle ne touche jamais l’échéance elle-même.');
    expect(help).toContain('Rien ne tourne quand l’application est fermée, et rien ne part de cet ordinateur.');
    expect(m.DUE_EDITOR_NOTE).toBe('Cette règle agit quand vous ouvrez l’application, une fois par carte et par échéance. Elle ne touche pas aux cartes sans échéance, ni à celles qui suivent des étapes.');
  });
});

describe('T12c : les promesses tiennent dans le code', () => {
  it('« quand vous ouvrez l’application » : un pilote d’écran, un seul minuteur d’écran (le jour qui change), arrêté au démontage, aucun minuteur du processus principal ni tâche de fond', () => {
    const hook = read('use-due-rules.ts');
    expect((hook.match(/setInterval\(/g) ?? []).length).toBe(1);
    expect(hook).toContain('clearInterval(id)');
    expect(hook).not.toMatch(/setTimeout|requestIdleCallback|Worker\(|child_process|node:|ipcRenderer|shell\./);
    expect(hook).toContain('60_000');
    expect(read('rules-due.ts')).not.toMatch(/setInterval|setTimeout|Date\.now|new Date\(/); // le jour est toujours passé, jamais lu ici
    expect(hook).toMatch(/gate\.begin\(o\.projectId, day\)/); // un tour par projet et par jour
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
