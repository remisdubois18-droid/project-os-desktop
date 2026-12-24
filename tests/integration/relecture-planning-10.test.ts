/**
 * Relecture d'ensemble, planning-10 — « Pourquoi cette date ? » passait sous silence un prédécesseur d'un autre projet et concluait « Aucun
 * lien ni contrainte ne la retient », quand la page « Dépendances » montrait le même lien en conflit. La fiche lit ici un vrai service
 * (SQLite temporaire) ; son client est branché dessus.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { findWorkflow } from '../../src/core/domain/method-model';
import { qualifiedRef } from '../../src/core/domain/qualified-ref';
import { bannedWordsIn, sentencesOf, wordCount } from '../../src/core/ui/lexique';
import { testEnv, type TestEnv } from '../helpers/backend';

const pont = vi.hoisted(() => ({ app: null as unknown as BackendApp, refuse: new Set<string>() }));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: (m: string, x: unknown) => (pont.refuse.has(m) ? Promise.reject(new Error('lecture en échec')) : pont.app.call(m as never, x as never)),
}));
// Chemin tenu dans une variable : le typage des essais (Node) ne suit pas le code d'interface, qui suppose le DOM.
const SECTION = '../../src/renderer/features/projects/ItemSchedulingSection';
const { readWhy } = (await import(/* @vite-ignore */ SECTION)) as { readWhy: (item: Item, def: MethodDefinition, items: readonly Item[]) => Promise<string[]> };

const CHOSEN = 'Aucun lien ni contrainte ne la retient : cette date a été choisie.';
let env: TestEnv;
let app: BackendApp;
let paie: string;
let support: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  pont.app = app;
  pont.refuse.clear();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  paie = (await app.call('projects.create', { name: 'Paie', methodKey: 'builtin.simple' })).id;
  support = (await app.call('projects.create', { name: 'Support', code: 'SUPP', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const action = (projectId: string, title: string, debut?: string, echeance?: string, more: Record<string, unknown> = {}) =>
  app.call('items.create', { projectId, typeKey: 'action', title, fields: { ...(debut ? { debut } : {}), ...(echeance ? { echeance } : {}) }, ...more });
const depends = (down: Item, up: Item) => app.call('links.create', { projectId: down.projectId, fromId: down.id, toId: up.id, kind: 'depends_on' });
const supp = (item: Item): string => qualifiedRef({ code: 'SUPP' }, item.ref);
/** Ce que la fiche de `item` répond, avec les éléments que la page du projet lui donne. */
async function why(item: Item): Promise<string[]> {
  const def = (await app.call('projects.get', { id: item.projectId })).method.definition;
  const items = await app.call('items.list', { projectId: item.projectId });
  const lines = await readWhy(items.find((i) => i.id === item.id)!, def, items);
  for (const l of lines) {
    expect(bannedWordsIn(l), l).toEqual([]);
    for (const s of sentencesOf(l)) expect(wordCount(s), s).toBeLessThanOrEqual(25);
  }
  return lines;
}

describe('planning-10 : prédécesseur d’un autre projet', () => {
  it('nommé avec sa référence, son titre, son projet et sa fin ; lien non tenu, comme la page « Dépendances »', async () => {
    const former = await action(paie, 'Former les équipes', '2026-12-28', '2026-12-30');
    const ouvrir = await action(support, 'Ouvrir l’assistance', '2026-12-21', '2026-12-29');
    await depends(former, ouvrir);
    const { edges } = await app.call('portfolio.dependencies', { today: '2026-12-07', projectId: paie });
    expect(edges[0]!.conflicts.map((c) => c.kind)).toEqual(['upstream_after_start']);
    expect(await why(former)).toEqual([`${supp(ouvrir)} « Ouvrir l’assistance » (projet Support), qui finit le 29/12/2026, demande 2 jours de travail de plus : ce lien n’est pas tenu.`]);
  });

  it('il décide de la date, ou laisse une marge ; compté sur les jours de la personne qui en a la charge', async () => {
    const former = await action(paie, 'Former les équipes', '2026-12-30', '2026-12-31');
    const ouvrir = await action(support, 'Ouvrir l’assistance', '2026-12-21', '2026-12-29');
    await depends(former, ouvrir);
    expect(await why(former)).toEqual([`${supp(ouvrir)} « Ouvrir l’assistance » (projet Support), qui finit le 29/12/2026, décide de cette date.`]);
    // Sa responsable est absente le mardi 29 : du lundi 28 au mercredi 30, aucun de ses jours de travail ne reste.
    await app.call('workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [{ from: '2026-12-29', to: '2026-12-29', part: 'day' }], worked: [] });
    await app.call('items.update', { id: ouvrir.id, rev: ouvrir.rev, fields: { echeance: '2026-12-28', responsable: 'Claire' } });
    expect(await why(former)).toEqual([`${supp(ouvrir)} « Ouvrir l’assistance » (projet Support), qui finit le 28/12/2026, décide de cette date.`]);
    await app.call('workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [], worked: [] });
    expect(await why(former)).toEqual([`${supp(ouvrir)} « Ouvrir l’assistance » (projet Support), qui finit le 28/12/2026, laisse 1 jour de travail de marge.`, CHOSEN]);
  });

  it('lien porté par la tâche parente', async () => {
    const lot = await action(paie, 'Lot formation');
    const former = await action(paie, 'Former les équipes', '2026-12-30', '2026-12-31', { parentId: lot.id });
    const ouvrir = await action(support, 'Ouvrir l’assistance', '2026-12-21', '2026-12-29');
    await depends(lot, ouvrir);
    expect(await why(former)).toEqual([`${supp(ouvrir)} « Ouvrir l’assistance » (projet Support), qui finit le 29/12/2026, par ${lot.ref}, décide de cette date.`]);
  });

  it('sans dates : dit, et la date a bien été choisie ; projet archivé : toujours lu', async () => {
    const former = await action(paie, 'Former les équipes', '2026-12-30', '2026-12-31');
    const ouvrir = await action(support, 'Ouvrir l’assistance');
    await depends(former, ouvrir);
    expect(await why(former)).toEqual([`${supp(ouvrir)} « Ouvrir l’assistance » (projet Support) n’a pas de dates : ce lien n’est pas compté.`, CHOSEN]);
    await app.call('items.update', { id: ouvrir.id, rev: ouvrir.rev, fields: { echeance: '2026-12-29' } });
    const { project } = await app.call('projects.get', { id: support });
    const closed = await app.call('projects.close', { id: support, rev: project.rev, kind: 'approved', comment: 'Terminé' });
    expect((await app.call('projects.archive', { id: support, rev: closed.rev })).status).toBe('archived');
    expect((await why(former))[0]).toContain('(projet Support), qui finit le 29/12/2026, décide');
  });
});

describe('planning-10 : prédécesseur supprimé ou non lisible', () => {
  it('supprimé dans ce projet : dit supprimé, jamais « d’un autre projet »', async () => {
    const avant = await action(paie, 'Préparer les salles', '2026-12-21', '2026-12-29');
    const former = await action(paie, 'Former les équipes', '2026-12-30', '2026-12-31');
    await depends(former, avant);
    await app.call('items.delete', { id: avant.id, rev: avant.rev });
    expect(await why(former)).toEqual([`${avant.ref} « Préparer les salles » est supprimé : ce lien n’est pas compté.`, CHOSEN]);
  });

  it('supprimé dans l’autre projet : dit supprimé, avec son projet', async () => {
    const ouvrir = await action(support, 'Ouvrir l’assistance', '2026-12-21', '2026-12-29');
    const former = await action(paie, 'Former les équipes', '2026-12-30', '2026-12-31');
    await depends(former, ouvrir);
    await app.call('items.delete', { id: ouvrir.id, rev: ouvrir.rev });
    expect(await why(former)).toEqual([`${supp(ouvrir)} « Ouvrir l’assistance » (projet Support) est supprimé : ce lien n’est pas compté.`, CHOSEN]);
  });

  it('absent de ce poste : ce que le lien en porte, ses dates inconnues, et la fiche ne conclut pas que la date a été choisie', async () => {
    const former = await action(paie, 'Former les équipes', '2026-12-30', '2026-12-31');
    const { db } = app.requireSession();
    const pose = (id: string, deleted: number | null) => {
      db.run(`INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES (?, ?, ?, ?, 'depends_on', '2026-12-01T00:00:00Z', 'Point')`, id, paie, former.id, `ailleurs-${id}`);
      if (deleted !== null)
        db.run(`INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at) VALUES (?, ?, 'projet-absent', 'B-12', 'Fournir le réseau', 'En cours', 'active', ?, '2026-12-01T00:00:00Z')`, id, `ailleurs-${id}`, deleted);
    };
    pose('l1', 0);
    expect(await why(former)).toEqual(['B-12 « Fournir le réseau » (non consultable ici) : ses dates ne sont pas connues.']);
    db.run(`DELETE FROM links WHERE id = 'l1'`);
    pose('l2', 1);
    expect(await why(former)).toEqual(['B-12 « Fournir le réseau » est supprimé : ce lien n’est pas compté.', CHOSEN]);
    db.run(`DELETE FROM links WHERE id = 'l2'`);
    pose('l3', null);
    expect(await why(former)).toEqual(['Un élément d’un autre projet (non consultable ici) : ses dates ne sont pas connues.']);
  });

  it('annulé : hors du planning, comme pour le recalcul', async () => {
    const avant = await action(paie, 'Préparer les salles', '2026-12-21', '2026-12-29');
    const former = await action(paie, 'Former les équipes', '2026-12-30', '2026-12-31');
    await depends(former, avant);
    const def = (await app.call('projects.get', { id: paie })).method.definition;
    const flow = findWorkflow(def, 'action')!;
    const cancelled = flow.states.find((s) => s.category === 'cancelled')!.key;
    app.requireSession().db.run('UPDATE items SET state = ? WHERE id = ?', cancelled, avant.id);
    expect(await why(former)).toEqual([`${avant.ref} « Préparer les salles » est annulé : ce lien n’est pas compté.`, CHOSEN]);
  });

  it('jours de travail non lus : l’écart n’est pas calculé, et la fiche ne dit pas « n’a pas de dates »', async () => {
    const avant = await action(paie, 'Préparer les salles', '2026-12-21', '2026-12-29');
    const former = await action(paie, 'Former les équipes', '2026-12-30', '2026-12-31');
    await depends(former, avant);
    pont.refuse.add('workcal.get');
    expect(await why(former)).toEqual([`${avant.ref} « Préparer les salles » n’a pas pu être comparé à cette date.`]);
  });
});
