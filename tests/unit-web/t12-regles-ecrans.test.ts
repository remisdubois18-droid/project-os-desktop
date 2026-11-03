/**
 * T12a — logique de l'écran « Règles automatiques », sans .tsx ni jsdom : entrée du menu (jamais la clôture du projet : la clé a sa branche), libellé calculé
 * « (en pause) », brouillon ↔ règle (aller-retour, valeurs incomplètes refusées par le noyau, jamais l'échéance ni le responsable), phrase d'une règle « à corriger »
 * qui nomme ce qui manque, aucun stockage navigateur. Le focus, le clavier et l'instance réutilisée sont prouvés par l'e2e `t12-regles`.
 * Note honnête : écrits dans la même passe que le code.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { boardMenuEntries, type BoardMenuState } from '../../src/core/domain/board-menu';
import { ruleSentence } from '../../src/core/domain/automation-rule-text';
import { validateRuleSpec } from '../../src/core/domain/automation-rules';
import { BOARD_ENTRY } from '../../src/renderer/features/projects/views/kanban-menu-messages';
import { RULES_ENTRY, RULES_ENTRY_PAUSED } from '../../src/renderer/features/projects/views/kanban-rules-messages';
import { toDraft, toSpec, type Draft } from '../../src/renderer/features/projects/views/rules-draft';

const C = '00000000-0000-4000-8000-000000000001';
const D = '00000000-0000-4000-8000-000000000002';
const L = '00000000-0000-4000-8000-0000000000a1';
const base: BoardMenuState = { status: 'active', canColumns: false, copy: false, canLabels: false, canClose: true, canReopen: false };
const src = (f: string): string => readFileSync(`src/renderer/features/projects/views/${f}`, 'utf8');

describe('T12a : entrée du menu du tableau', () => {
  it('« Règles automatiques… » seulement si le compte lit les règles et hors copie reçue ; offerte même projet clos', () => {
    expect(boardMenuEntries({ ...base, canRules: true })).toContain('rules');
    expect(boardMenuEntries({ ...base })).not.toContain('rules');
    expect(boardMenuEntries({ ...base, canRules: true, copy: true })).not.toContain('rules');
    expect(boardMenuEntries({ ...base, canRules: true, status: 'closed', canClose: false, canReopen: true })).toContain('rules');
  });
  it('libellé statique et libellé calculé « en pause »', () => {
    expect(BOARD_ENTRY.rules).toBe(RULES_ENTRY);
    expect(RULES_ENTRY).toBe('Règles automatiques…');
    expect(RULES_ENTRY_PAUSED).toBe('Règles automatiques (en pause)…');
    expect(src('KanbanBoardMenu.tsx')).toContain("k === 'rules' && rulesPaused === true ? RULES_ENTRY_PAUSED");
  });
  it('choisir l’entrée n’ouvre jamais la clôture : la clé `rules` a sa branche avant la clôture dans `onBoardEntry`', () => {
    const view = src('KanbanView.tsx');
    const onEntry = view.slice(view.indexOf('const onBoardEntry'));
    const rules = onEntry.indexOf("key === 'rules'");
    const closure = onEntry.indexOf('closure.start(key)');
    expect(rules).toBeGreaterThan(0);
    expect(rules).toBeLessThan(closure);
    expect(onEntry.slice(rules, rules + 60)).toContain('setRulesOpen(true)');
  });
  it('aucun bouton ajouté au tableau : la fenêtre n’est montée que par l’entrée du menu', () => {
    const view = src('KanbanView.tsx');
    expect(view.match(/<KanbanRulesDialog/g)!.length).toBe(1); // un seul montage
    expect(view.match(/setRulesOpen\(true\)/g)!.length).toBe(1);
  });
});

describe('T12a : brouillon ↔ règle', () => {
  it('aller-retour pour chaque déclencheur, condition et action', () => {
    const specs = [
      { when: { kind: 'arrives', column: C }, only: [{ kind: 'column', column: D, is: false }, { kind: 'notDone' }], then: [{ kind: 'move', column: D }, { kind: 'done', done: false }, { kind: 'archive' }] },
      { when: { kind: 'labelAdded', label: L }, only: [{ kind: 'label', label: L, has: true }], then: [{ kind: 'label', mode: 'remove', label: L }, { kind: 'comment', text: 'Vu' }] },
      { when: { kind: 'done' }, only: [], then: [{ kind: 'label', mode: 'add', label: L }, { kind: 'done', done: true }] },
    ];
    for (const s of specs) {
      const checked = validateRuleSpec(s);
      expect(checked.ok).toBe(true);
      const draft = toDraft({ id: 'x', viewKey: 'kanban', name: 'R', spec: (checked as { value: never }).value, enabled: true, position: 1, archivedAt: null, problem: null });
      expect(validateRuleSpec(toSpec(draft))).toEqual({ ok: true, value: s });
    }
  });
  it('nouvelle règle : une action « cocher Terminé » par défaut ; choix incomplet refusé par le noyau (jamais enregistré)', () => {
    const fresh = toDraft(null);
    expect(fresh.then).toHaveLength(1);
    const incomplete: Draft = { ...fresh, when: { kind: 'arrives', ref: '' } };
    expect(validateRuleSpec(toSpec(incomplete)).ok).toBe(false);
  });
  it('le brouillon ne propose ni échéance, ni responsable, ni étape', async () => {
    const { THEN_CHOICES } = await import('../../src/core/domain/automation-rule-text');
    expect(THEN_CHOICES.map((c) => c.kind).sort()).toEqual(['archive', 'comment', 'done-off', 'done-on', 'label-add', 'label-remove', 'move']);
  });
});

describe('T12a : règle « à corriger »', () => {
  it('la phrase nomme la colonne ou l’étiquette qui existe encore et dit « disparue » pour celle qui manque', () => {
    const names = { column: (id: string) => (id === C ? 'À faire' : null), label: () => null };
    const s = ruleSentence({ when: { kind: 'arrives', column: C }, only: [], then: [{ kind: 'label', mode: 'add', label: L }] }, names);
    expect(s).toBe('Quand une carte arrive dans « À faire », alors poser l’étiquette une étiquette disparue');
    expect(ruleSentence({ when: { kind: 'arrives', column: D }, only: [], then: [{ kind: 'done', done: true }] }, names)).toContain('une colonne disparue');
  });
  it('l’état « À corriger » est relié à la règle par `aria-describedby` (leçon 5)', () => {
    const dialog = src('KanbanRulesDialog.tsx');
    expect(dialog).toContain('aria-describedby={st === \'fix\' ? `rule-fix-${rule.id}` : undefined}');
    expect(dialog).toContain('id={`rule-fix-${rule.id}`}');
  });
});

describe('T12a : conventions des écrans', () => {
  const FILES = ['KanbanRulesDialog.tsx', 'KanbanRuleEditor.tsx', 'use-rules-state.ts', 'use-rules-engine.ts', 'rules-run.ts', 'rules-events.ts', 'rules-draft.ts', 'kanban-rules-messages.ts'];
  it.each(FILES)('%s : aucun stockage navigateur, aucun appel de droit autre que la lecture sans trace', (f) => {
    const code = src(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    expect(code).not.toMatch(/localStorage|sessionStorage|indexedDB/);
    expect(code).not.toMatch(/\bsetInterval\b|\bsetTimeout\b/);
  });
  it('un seul lecteur de droits par chargement et par événement (`readProjectRights`), jamais un appel pour voir', () => {
    expect(src('use-rules-state.ts').match(/readProjectRights\(/g)!.length).toBe(1);
    expect(src('use-rules-engine.ts').match(/readProjectRights\(/g)!.length).toBe(1);
    expect(src('use-rules-state.ts')).toContain("if (!ok('rule.list') || !ok('board.get')) return EMPTY");
  });
});
