/**
 * T11a (D-66, D-69) — « le Kanban ne fait jamais avancer le projet » pour les boutons : appuyer des boutons (déplacer, « Terminé », étiquette,
 * échéance, responsable, commentaire, archiver, créer une carte depuis un modèle) ne change **ni l'étape d'une carte, ni la phase, ni la fiche du
 * projet, ni aucun nombre du cockpit, du portefeuille, de la charge ou de la clôture**. Seul +1 carte est écrit, quand un bouton crée une carte.
 * Un autre projet (à étapes) ne bouge pas du tout. On ne vérifie que ce que le lot change (aucun total de tout le produit). Horloge injectée.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ButtonSpec } from '../../src/core/domain/automation-steps';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { ALL, press, saveButton, setup, TODAY } from './t11-exec-montage';
import type { TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const withoutActivity = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(withoutActivity);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'lastActivity').map(([k, x]) => [k, withoutActivity(x)]));
  return v;
};

/** Ce que le projet calcule, hors Journal, hors cartes elles-mêmes (leurs champs, rangs et marques bougent légitimement). */
async function survey(app: BackendApp, ids: string[]) {
  const out: Record<string, unknown> = {};
  out.overview = withoutActivity(await app.call('portfolio.overview', { today: TODAY }));
  out.dependencies = await app.call('portfolio.dependencies', { today: TODAY });
  for (const id of ids) {
    const detail = await app.call('projects.get', { id });
    out[`project:${id}`] = detail.project;
    out[`workload:${id}`] = await app.call('finance.workload', { projectId: id });
    out[`closure:${id}`] = await app.call('projects.closureOverview', { id });
  }
  return JSON.parse(JSON.stringify(out)) as Record<string, unknown>;
}

describe('T11a : les boutons ne font pas avancer le projet', () => {
  it('toute la liste des gestes sur 5 cartes : étape, phase, titre, type intacts ; fiche du projet, portefeuille, charge, clôture identiques ; l’autre projet ne bouge pas', async () => {
    const w = await setup(5);
    env = w.env;
    const other = await w.app.call('projects.create', { name: 'À étapes', methodKey: 'builtin.simple' });
    const otherCard = (await w.app.call('items.create', { projectId: other.id, typeKey: 'action', title: 'Étape', fields: { echeance: '2026-10-02' } }))!;
    const ids = [w.projectId, other.id];
    const was = await survey(w.app, ids);
    const itemsBefore = await w.app.call('items.list', { projectId: w.projectId });
    const otherBefore = JSON.stringify(await w.app.call('items.list', { projectId: other.id }));
    // « Prochaine action » montre la date et le responsable de la carte elle-même (ses propres champs, que le bouton a changés) : seule cette ligne est mise de côté ;
    // les compteurs (avancement, retards, blocages, décisions, jalon, réunion) doivent être identiques.
    const cockpitOf = async (items: typeof itemsBefore) => {
      const { nextAction, ...counters } = computeCockpit((await w.app.call('projects.get', { id: w.projectId })).method.definition, items, TODAY);
      return JSON.stringify({ ...counters, nextActionId: nextAction?.id ?? null });
    };
    const cockpitBefore = await cockpitOf(itemsBefore);
    const spec: ButtonSpec = {
      target: { kind: 'column', column: w.todo, doneOnly: false },
      steps: [{ kind: 'move', column: w.doing }, { kind: 'done', done: true }, { kind: 'label', mode: 'add', name: 'Semaine close' }, { kind: 'due', days: 10 }, { kind: 'assignee', who: 'me' }, { kind: 'comment', text: 'Pris en compte' }],
    };
    const button = await saveButton(w.app, w.projectId, 'board', 'Tout faire', spec);
    const r = await press(w.app, w.projectId, button, spec, null);
    expect(r).toMatchObject({ status: 'done', touched: 5 });
    const archive: ButtonSpec = { target: { kind: 'column', column: w.doing, doneOnly: true }, steps: [{ kind: 'archive' }] };
    const archiveButton = await saveButton(w.app, w.projectId, 'board', 'Archiver', archive);
    expect((await press(w.app, w.projectId, archiveButton, archive, null)).touched).toBe(5);
    const now = await survey(w.app, ids);
    expect(now).toEqual(was);
    const itemsAfter = await w.app.call('items.list', { projectId: w.projectId });
    expect(itemsAfter).toHaveLength(itemsBefore.length);
    for (const i of itemsAfter) {
      const b = itemsBefore.find((x) => x.id === i.id)!;
      expect([i.state, i.phase, i.typeKey, i.title, i.ref, i.deletedAt, i.origin]).toEqual([b.state, b.phase, b.typeKey, b.title, b.ref, b.deletedAt, b.origin]);
    }
    expect(await cockpitOf(itemsAfter)).toBe(cockpitBefore);
    expect(JSON.stringify(await w.app.call('items.list', { projectId: other.id }))).toBe(otherBefore);
    void otherCard;
  }, 300_000);

  it('un bouton ne s’applique jamais à une carte à étapes : l’aperçu la dit « suit les étapes de la méthode », rien n’est écrit', async () => {
    const w = await setup(1);
    env = w.env;
    // Un projet « Tableau fourni » n'a pas d'étapes ; on prend un projet à étapes dont le type est dans une vue Kanban.
    const fixed = await w.app.call('projects.create', { name: 'À étapes', methodKey: 'builtin.simple' });
    const def = (await w.app.call('projects.get', { id: fixed.id })).method.definition;
    const view = def.views.find((v) => v.kind === 'kanban');
    if (!view) return; // la méthode fournie n'a pas de vue Kanban : rien à prouver ici (le noyau des gestes refuse déjà la carte à étapes, voir t11-gestes)
    const card = (await w.app.call('items.create', { projectId: fixed.id, typeKey: view.typeKeys[0]!, title: 'Carte à étapes', fields: {} }))!;
    const { readButtonContext, previewOf } = await import('../../src/renderer/features/projects/views/automation-run');
    const ctx = await readButtonContext((m, p) => (w.app.call as (m: string, p: unknown) => Promise<unknown>)(m, p), { projectId: fixed.id, viewKey: view.key, def, me: 'Moi', read: { labels: true, done: true, templates: true } });
    const plan = previewOf(ctx, { target: { kind: 'card' }, steps: [{ kind: 'done', done: true }] }, card.id, ALL, TODAY);
    expect(plan.willDo).toEqual([]);
    expect(plan.notTouched[0]?.why).toBe('la carte suit les étapes de la méthode');
  }, 300_000);

  it('créer une carte depuis un modèle : +1 carte et rien d’autre (aucune étape, aucune clôture, aucun autre projet)', async () => {
    const w = await setup(2);
    env = w.env;
    const tpl = await w.app.call('board.saveTemplate', { projectId: w.projectId, typeKey: 'action', title: 'Point', fields: {}, labelNames: [], entries: [] });
    const was = await survey(w.app, [w.projectId]);
    const count = (await w.app.call('items.list', { projectId: w.projectId })).length;
    const spec: ButtonSpec = { target: { kind: 'new', template: tpl.id, column: w.todo }, steps: [] };
    const button = await saveButton(w.app, w.projectId, 'board', 'Nouveau', spec);
    expect((await press(w.app, w.projectId, button, spec, null)).created).toBe(1);
    expect((await w.app.call('items.list', { projectId: w.projectId })).length).toBe(count + 1);
    const now = await survey(w.app, [w.projectId]);
    expect(now).toEqual(was);
  }, 300_000);
});
