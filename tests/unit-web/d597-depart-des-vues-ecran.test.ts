/** D-597 à l'écran : la condition d'une vue s'ajoute au filtre, « Tout montrer » tient la session. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { Condition, MethodDefinition, ViewDef } from '../../src/core/contracts/method';
import { startOptions, viewShows } from '../../src/core/domain/view-start';
import { exportSentences } from '../../src/renderer/features/documents/export-scope';
import { runPaste } from '../../src/renderer/features/projects/views/card-copy-run';
import { writeChanges } from '../../src/renderer/features/projects/views/kanban-grid';
import { clearNavSessionsForTests, conditionLifted, liftCondition, rememberViewOptions, viewOptions } from '../../src/renderer/features/projects/projectNavAdapter';
import { applyFilter, EMPTY_FILTER, hiddenCardCount, hiddenCount, type FilterEnv } from '../../src/renderer/features/projects/views/kanban-filter';

const def = {
  key: 'm',
  name: 'Méthode',
  version: '1.0.0',
  phases: [{ key: 'p1', label: 'Cadrage' }],
  workflows: [{ key: 'w', label: 'Suivi', initial: 'ouvert', states: [{ key: 'ouvert', label: 'Ouvert', category: 'todo' }, { key: 'clos', label: 'Clos', category: 'done' }] }],
  objectTypes: [
    {
      key: 'risque', label: 'Risque', pluralLabel: 'Risques', refPrefix: 'R', traits: ['risk'], workflow: 'w', roles: { assignee: 'qui', due: 'fin' },
      fields: [
        { key: 'niveau', label: 'Niveau', type: 'enum', options: [{ key: 'fort', label: 'Fort' }, { key: 'faible', label: 'Faible' }] },
        { key: 'themes', label: 'Thèmes', type: 'multienum', options: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }] },
        { key: 'qui', label: 'Pilote', type: 'person' },
        { key: 'fin', label: 'Échéance', type: 'date' },
        { key: 'note', label: 'Note', type: 'number' },
      ],
    },
  ],
  projectFields: [],
  views: [],
  modules: {},
} as unknown as MethodDefinition;
const FORT: Condition = { op: 'eq', field: 'niveau', value: 'fort' };
const list = (over: Partial<ViewDef> = {}): ViewDef => ({ key: 'v', label: 'Risques', kind: 'list', typeKeys: ['risque'], ...over });
const item = (id: string, fields: Record<string, unknown> = {}, over: Partial<Item> = {}): Item => ({ id, ref: `R-${id}`, title: `Risque ${id}`, typeKey: 'risque', state: 'ouvert', phase: null, fields, deletedAt: null, ...over }) as Item;

describe('à l’écran', () => {
  const cards = [item('1', { niveau: 'fort' }), item('2', { niveau: 'faible' }), item('3', { niveau: 'fort' })];
  const env: FilterEnv = { labelIdsOf: () => [], personOf: () => null, dueOf: () => null, late: new Set(), today: '2026-12-24', onlyIf: (c) => viewShows(def, { showWhen: FORT }, c as Item, '2026-12-24') };

  it('la condition cache même sans filtre ; le compte du filtre ne la mélange pas', () => {
    expect(applyFilter(cards, EMPTY_FILTER, env).map((c) => c.id)).toEqual(['1', '3']);
    expect(hiddenCount(cards, EMPTY_FILTER, env)).toBe(0);
    const text = { ...EMPTY_FILTER, text: 'Risque 1' };
    expect(applyFilter(cards, text, env).map((c) => c.id)).toEqual(['1']);
    expect(hiddenCount(cards, text, env)).toBe(1);
    expect(hiddenCardCount([{ cards }], text, env)).toBe(1);
  });

  it('« Tout montrer » tient la session, par vue ; le choix de la personne passe devant le départ', () => {
    clearNavSessionsForTests();
    liftCondition('p', 'v', true);
    expect([conditionLifted('p', 'v'), conditionLifted('p', 'autre')]).toEqual([true, false]);
    liftCondition('p', 'v', false);
    expect(conditionLifted('p', 'v')).toBe(false);
    const start = startOptions(def, list({ sort: { key: 'fin', dir: 'desc' } }));
    expect(viewOptions('p', 'v', ['ref', 'fin'], start).options.sort).toEqual({ key: 'fin', dir: -1 });
    rememberViewOptions('p', 'v', { query: '', hideClosed: false, sort: { key: 'ref', dir: 1 } });
    expect(viewOptions('p', 'v', ['ref', 'fin'], start).options.sort).toEqual({ key: 'ref', dir: 1 });
  });

  it('l’export nomme la condition de la vue quand elle seule cache des lignes', () => {
    const scope = { total: 5, shownIds: ['1', '2'], filterActive: true, archived: 0 };
    const none = { query: false, hideClosed: false };
    expect(exportSentences({ ...scope, byView: true }, none)).toMatchObject({
      headline: 'La vue a une condition : la liste montre 2 lignes sur 5.',
      all: 'Toutes les lignes de la liste (5), sans la condition de la vue',
      shown: 'Seulement ce qui est affiché (2), avec la condition de la vue',
    });
    expect(exportSentences(scope, none).headline).toContain('Un filtre est actif');
  });

  it('les cartes collées reçoivent ce que la vue exige ; sans condition, l’appel ne change pas', async () => {
    const seen: unknown[] = [];
    const call = (async (_m: string, input: unknown) => (seen.push(input), item('9'))) as never;
    const target = { projectId: 'p', typeKey: 'risque', viewKey: 'v' };
    await runPaste(call, { ...target, fields: { niveau: 'fort' } }, ['Un'], () => false);
    await runPaste(call, { ...target, fields: {} }, ['Deux'], () => false);
    expect(seen).toEqual([{ projectId: 'p', typeKey: 'risque', title: 'Un', fields: { niveau: 'fort' } }, { projectId: 'p', typeKey: 'risque', title: 'Deux' }]);
  });

  it('écrire un changement de groupe rend la carte telle qu’elle est après', async () => {
    const call = (async (_m: string, input: { fields: Record<string, unknown> }) => item('1', input.fields, { rev: 2 })) as never;
    expect((await writeChanges(call, item('1', { niveau: 'fort' }), [{ fields: { niveau: 'faible' } }])).fields).toEqual({ niveau: 'faible' });
  });
});
