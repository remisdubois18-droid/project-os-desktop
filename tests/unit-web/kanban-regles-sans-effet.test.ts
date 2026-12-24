/** Règles automatiques d'un tableau à statuts (relevé mots-1) et d'un projet à plusieurs tableaux : l'écran dit ce qui agit, et où. Rendu statique. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { RulesState } from '../../src/core/contracts/api/rules';
import { rulesReach, type RulesReach } from '../../src/core/domain/automation-rules';
import { KanbanRulesDialog } from '../../src/renderer/features/projects/views/KanbanRulesDialog';
import { rulesOfBoard, type RulesUi } from '../../src/renderer/features/projects/views/use-rules-state';

const COL = '00000000-0000-4000-8000-000000000001';
const rule = (id: string, viewKey = 'kanban', over: object = {}) => ({ id, viewKey, name: `Règle ${id}`, spec: { when: { kind: 'arrives', column: COL }, only: [], then: [{ kind: 'done' }] }, enabled: true, position: 1, archivedAt: null, createdAt: '2026-01-01T00:00:00.000Z', problem: null, ...over });
const run = (ruleId: string) => ({ id: `x-${ruleId}`, ruleId, ruleName: `Règle ${ruleId}`, status: 'done', reason: null, startedAt: '2026-01-01T00:00:00.000Z' });
const stateOf = (over: object = {}) => ({ projectId: 'p', paused: false, capPerHour: 100, usedInHour: 0, skippedInHour: 0, asOf: '', rules: [rule('1')], runs: [], ...over }) as unknown as RulesState;
const noWrite = async () => null;
const ui = (state: RulesState): RulesUi => ({ ready: true, error: null, hidden: false, state, writable: true, busy: false, columns: [], labels: [], names: { column: () => 'En cours', label: () => null }, reload: () => undefined, save: noWrite, setEnabled: noWrite, setAside: noWrite, setPaused: noWrite, setCap: noWrite });
const html = (reach: RulesReach, state = stateOf()) => renderToStaticMarkup(createElement(KanbanRulesDialog, { ui: ui(state), reach, onFlows: () => undefined, onClose: () => undefined }));

describe('cartes que les règles d’un tableau peuvent toucher', () => {
  const types = [{ key: 'action', workflow: 'w' }, { key: 'risque', workflow: 'w' }, { key: 'note' }];
  it('toutes, une partie ou aucune, selon les statuts des types du tableau', () => {
    expect(rulesReach(types, ['note'])).toBe('all');
    expect(rulesReach(types, ['action', 'note'])).toBe('some');
    expect(rulesReach(types, ['action', 'risque'])).toBe('none');
    expect(rulesReach(types, [])).toBe('all');
  });
});

describe('fenêtre « Règles automatiques »', () => {
  it('toutes les cartes ont un statut : la fenêtre le dit, mène aux automatismes, et ne propose ni règle neuve ni aide contraire', () => {
    const out = html('none');
    expect(out).toContain('Ces règles valent pour les cartes sans statut. Toutes les cartes de ce tableau en ont un : utilisez les automatismes.');
    expect(out).toContain('>Ouvrir les automatismes<');
    expect(out).toContain('Sans effet ici');
    for (const absent of ['>Active<', '>Ajouter une règle<', '>Modifier<', '>Désactiver<', 'Une règle agit toute seule', 'Plafond par heure', 'Mettre en pause']) expect(out).not.toContain(absent);
    expect(out).toContain('>Mettre de côté<'); // une règle inutile se range
    expect(html('none', stateOf({ rules: [] }))).not.toContain('Aucune règle automatique');
  });
  it('en pause : la pause posée ailleurs se lève encore d’ici', () => expect(html('none', stateOf({ paused: true }))).toContain('>Reprendre les automatisations<'));
  it('cartes des deux sortes : tout est offert, avec la limite', () => {
    const out = html('some');
    expect(out).toContain('Ces règles n’agissent que sur les cartes sans statut.');
    expect(out).toContain('>Active<');
    expect(out).toContain('>Ajouter une règle<');
  });
  it('cartes sans statut : rien de plus qu’avant', () => {
    const out = html('all');
    expect(out).not.toContain('rules-reach');
    expect(out).toContain('>Active<');
  });
});

describe('plusieurs tableaux (D-606)', () => {
  it('la fenêtre ne montre que les règles et les exécutions de son tableau ; une règle disparue garde sa trace', () => {
    const all = stateOf({ rules: [rule('1'), rule('2', 'autre')], runs: [run('1'), run('2'), run('partie')] });
    const here = rulesOfBoard(all, 'kanban');
    expect([here.rules.map((r) => r.id), here.runs.map((r) => r.ruleId)]).toEqual([['1'], ['1', 'partie']]);
    expect(rulesOfBoard(all, 'autre').rules.map((r) => r.id)).toEqual(['2']);
  });
});
