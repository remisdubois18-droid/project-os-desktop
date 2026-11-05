/**
 * T12a — logique de l'écran « Règles automatiques », sans .tsx ni jsdom : entrée du menu (jamais la clôture du projet : la clé a sa branche), libellé calculé
 * « (en pause) », brouillon ↔ règle (aller-retour, valeurs incomplètes refusées par le noyau, jamais l'échéance ni le responsable), phrase d'une règle « à corriger »
 * qui nomme ce qui manque, aucun stockage navigateur. Le focus, le clavier et l'instance réutilisée sont prouvés par l'e2e `t12-regles`.
 * Note honnête : écrits dans la même passe que le code.
 */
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

describe('T12a : entrée du menu du tableau', () => {
  it('libellés statique et calculé « en pause »', () => {
    expect(BOARD_ENTRY.rules).toBe(RULES_ENTRY);
    expect(RULES_ENTRY).toBe('Règles automatiques…');
    expect(RULES_ENTRY_PAUSED).toBe('Règles automatiques (en pause)…');
  });
  it('« Règles automatiques… » seulement si le compte lit les règles et hors copie reçue ; offerte même projet clos', () => {
    expect(boardMenuEntries({ ...base, canRules: true })).toContain('rules');
    expect(boardMenuEntries({ ...base })).not.toContain('rules');
    expect(boardMenuEntries({ ...base, canRules: true, copy: true })).not.toContain('rules');
    expect(boardMenuEntries({ ...base, canRules: true, status: 'closed', canClose: false, canReopen: true })).toContain('rules');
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
      const draft = toDraft({ id: 'x', viewKey: 'kanban', name: 'R', spec: (checked as unknown as { value: never }).value, enabled: true, position: 1, archivedAt: null, createdAt: '2026-01-01T00:00:00.000Z', problem: null });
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
});
