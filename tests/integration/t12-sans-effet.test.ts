/**
 * T12a (D-66, D-69) — « le Kanban ne fait jamais avancer le projet » pour les règles : exécuter chaque action (ranger, étiquette, Terminé, commentaire, archiver)
 * ne change **ni l'étape d'une carte, ni la phase, ni la fiche du projet, ni aucun nombre du cockpit, du portefeuille, de la charge ou de la clôture** ; une
 * règle ne change jamais l'échéance ni le responsable (la valeur d'avant et d'après des champs de date et de personne sont identiques) ; l'autre projet (à étapes) ne
 * bouge pas. On ne vérifie que ce que le lot change (aucun total de tout le produit). Horloge injectée ; aucun jour courant.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { addRule, fire, setup, type RulesWorld } from './t12-montage';

let w: RulesWorld | undefined;
afterEach(() => {
  w?.env.cleanup();
  w = undefined;
});
const TODAY = '2026-03-10';
const withoutActivity = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(withoutActivity);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'lastActivity').map(([k, x]) => [k, withoutActivity(x)]));
  return v;
};
async function survey(app: BackendApp, ids: string[]) {
  const out: Record<string, unknown> = {};
  out.overview = withoutActivity(await app.call('portfolio.overview', { today: TODAY }));
  out.dependencies = await app.call('portfolio.dependencies', { today: TODAY });
  for (const id of ids) {
    out[`project:${id}`] = (await app.call('projects.get', { id })).project;
    out[`workload:${id}`] = await app.call('finance.workload', { projectId: id });
    out[`closure:${id}`] = await app.call('projects.closureOverview', { id });
  }
  return JSON.parse(JSON.stringify(out)) as Record<string, unknown>;
}

describe('T12a : les règles ne font pas avancer le projet', () => {
  it('toutes les actions sur 4 cartes : étape, phase, titre, type, échéance, responsable intacts ; fiche du projet, portefeuille, charge, clôture identiques ; l’autre projet ne bouge pas', async () => {
    w = await setup(4);
    const other = await w.app.call('projects.create', { name: 'À étapes', methodKey: 'builtin.simple' });
    await w.app.call('items.create', { projectId: other.id, typeKey: 'action', title: 'Étape', fields: { echeance: '2026-10-02' } });
    for (const i of w.items) await w.app.call('items.update', { id: i.id, rev: (await w.app.call('items.get', { id: i.id })).rev, fields: { echeance: '2026-03-20', responsable: 'Nina' } });
    const ids = [w.projectId, other.id];
    const was = await survey(w.app, ids);
    const itemsBefore = await w.app.call('items.list', { projectId: w.projectId });
    const otherBefore = JSON.stringify(await w.app.call('items.list', { projectId: other.id }));
    const cockpitOf = async (items: typeof itemsBefore) => {
      const { nextAction, ...counters } = computeCockpit((await w!.app.call('projects.get', { id: w!.projectId })).method.definition, items, TODAY);
      return JSON.stringify({ ...counters, nextActionId: nextAction?.id ?? null });
    };
    const cockpitBefore = await cockpitOf(itemsBefore);
    await addRule(w.app, w.projectId, 'Tout', { when: { kind: 'done' }, only: [], then: [{ kind: 'move', column: w.fait }, { kind: 'label', mode: 'add', label: w.semaine }, { kind: 'comment', text: 'Pris en compte' }] });
    await addRule(w.app, w.projectId, 'Archive', { when: { kind: 'arrives', column: w.fait }, only: [{ kind: 'label', label: w.semaine, has: true }], then: [{ kind: 'done', done: true }, { kind: 'archive' }] });
    for (const i of w.items.slice(0, 3)) {
      await w.app.call('board.setDone', { itemId: i.id, done: true });
      expect((await fire(w, { kind: 'card.done', itemId: i.id })).outcomes.some((o) => o.status === 'done')).toBe(true);
    }
    // une carte archivée par la règle d'arrivée : on le provoque par un rangement de la personne
    await w.app.call('board.placeCard', { itemId: w.items[3]!.id, viewKey: 'kanban', columnId: w.fait });
    await w.app.call('label.attach', { itemId: w.items[3]!.id, labelId: w.semaine });
    await fire(w, { kind: 'card.moved', itemId: w.items[3]!.id });
    const now = await survey(w.app, ids);
    expect(now).toEqual(was);
    const itemsAfter = await w.app.call('items.list', { projectId: w.projectId });
    expect(itemsAfter).toHaveLength(itemsBefore.length);
    for (const i of itemsAfter) {
      const b = itemsBefore.find((x) => x.id === i.id)!;
      expect([i.state, i.phase, i.typeKey, i.title, i.ref, i.deletedAt, i.origin]).toEqual([b.state, b.phase, b.typeKey, b.title, b.ref, b.deletedAt, b.origin]);
      expect([i.fields.echeance, i.fields.responsable], 'jamais l’échéance ni le responsable').toEqual(['2026-03-20', 'Nina']);
      expect(i.rev).toBe(b.rev); // aucune écriture de la fiche de la carte elle-même
    }
    expect(await cockpitOf(itemsAfter)).toBe(cockpitBefore);
    expect(JSON.stringify(await w.app.call('items.list', { projectId: other.id }))).toBe(otherBefore);
  }, 300_000);

  it('statique : aucune action de règle n’appelle `items.update`, `items.transition`, `projects.*` ni `finance.*` (échéance, responsable, étape)', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('src/renderer/features/projects/views/rules-run.ts', 'utf8');
    const methods = [...new Set([...src.matchAll(/'((?:board|label|comment|rule|items|projects|finance|phases|automation)\.[A-Za-z]+)'/g)].map((m) => m[1]!))].sort();
    expect(methods).toEqual(['board.archiveCards', 'board.placeCard', 'board.setDone', 'comment.add', 'label.attach', 'label.detach', 'rule.begin', 'rule.finish', 'rule.skip'].sort());
  });
});
