/** montee-4 : la rubrique « Automatismes » dit aussi ce que le Kanban du projet fait déjà. Sur l'API réelle ; l'écran : `tests/unit-web/montee4-kanban-ecran.test.ts`. */
import { afterEach, describe, expect, it } from 'vitest';
import { kanbanAutomations } from '../../src/renderer/features/flows/kanban-automations';
import { monde, nettoyer } from '../helpers/automatismes';

afterEach(nettoyer);

describe('montee-4 — ce que le Kanban fait déjà', () => {
  it('règles, boutons et répétitions comptés, sans ceux qui sont archivés ; rien à dire quand tout est à zéro', async () => {
    const { app, p } = await monde();
    const def = (await app.call('methods.get', { key: p.methodKey, version: p.methodVersion })).definition;
    const viewKey = def.views.find((v) => v.kind === 'kanban')!.key;
    const lire = async () => kanbanAutomations(def, await app.call('automation.list', { projectId: p.id }), await app.call('rule.list', { projectId: p.id }));
    expect(await lire()).toBeNull();

    const bouton = (title: string) => app.call('automation.saveButton', { projectId: p.id, viewKey, scope: 'card', title, spec: { target: { kind: 'card' }, steps: [{ kind: 'done', done: true }] } });
    await bouton('Clore');
    const { buttons } = await bouton('Finir');
    const { rules } = await app.call('rule.create', { projectId: p.id, viewKey, name: 'Ranger', spec: { when: { kind: 'done' }, only: [], then: [{ kind: 'archive' }] } });
    expect(await lire()).toEqual({ text: 'Le Kanban de ce projet a aussi 1 règle et 2 boutons.', viewKey });

    await app.call('automation.archiveButton', { projectId: p.id, id: buttons[0]!.id });
    await app.call('rule.archive', { projectId: p.id, id: rules[0]!.id });
    expect((await lire())?.text).toBe('Le Kanban de ce projet a aussi 1 bouton.');
  });

  it('les trois à la fois, plusieurs tableaux, un tableau retiré de la méthode', () => {
    const live = { viewKey: 'k', archivedAt: null };
    const def = { views: [{ key: 'k', kind: 'kanban' }, { key: 'k2', kind: 'kanban' }, { key: 'l', kind: 'list' }] } as never;
    const say = (buttons: object[], due: object[], cards: object[], rules: object[]) => kanbanAutomations(def, { buttons, dueRepeats: due, cardRepeats: cards } as never, { rules } as never);
    expect(say([live, live], [live], [live, live], [live, live])?.text).toBe('Le Kanban de ce projet a aussi 2 règles, 2 boutons et 3 répétitions.');
    expect(say([{ ...live, viewKey: 'k2' }], [], [], [])?.viewKey).toBe('k2');
    expect(say([{ ...live, viewKey: 'parti' }], [], [], [{ ...live, archivedAt: '2026-12-01T00:00:00.000Z' }])).toBeNull();
  });
});
