/**
 * EQUIPE-DROITS, S3a-2a, point 4 — profils d'exemple (D-276 réponse 1, D-277) : une constante du noyau, et le geste de
 * l'administrateur, qui est une suite d'appels `access.createRole` (aucune méthode nouvelle, aucune migration). Un nom déjà
 * pris : `CONFLICT`, l'exemple n'est pas ajouté et l'autre l'est ; refaire le geste n'ajoute que ce qui manque ; supprimé, un
 * exemple ne revient pas après redémarrage. Un poste, mode équipe, API réelles.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { EXAMPLE_PROFILES } from '../../src/core/access';
import { PosError } from '../../src/core/contracts/errors';
import { refused, rubricsOf, team, type Team } from './equipe-droits-s3a-monde';

let t: Team | undefined;
afterEach(() => {
  t?.env.cleanup();
  t = undefined;
});

/** Le geste « Ajouter les profils d'exemple », tel que l'écran le fera (S4) : un `access.createRole` par exemple. */
async function addExamples(team: Team): Promise<{ added: string[]; skipped: string[] }> {
  const added: string[] = [];
  const skipped: string[] = [];
  for (const example of EXAMPLE_PROFILES) {
    try {
      await team.app.call('access.createRole', { name: example.name, description: example.description, profile: example.profile });
      added.push(example.name);
    } catch (e) {
      if (!(e instanceof PosError) || e.code !== 'CONFLICT') throw e;
      skipped.push(example.name);
    }
  }
  return { added, skipped };
}
const rolesTable = (team: Team): string => JSON.stringify(team.db().all('SELECT * FROM access_roles ORDER BY id'));
const named = async (team: Team, name: string) => (await team.app.call('access.roles')).filter((r) => r.name === name);

describe('S3a-2a, point 4 : profils d’exemple ajoutés par un geste', () => {
  it('aucun exemple sans le geste ; le geste ajoute les deux ; le refaire n’ajoute rien ; ce sont des profils ordinaires', async () => {
    t = await team();
    for (const example of EXAMPLE_PROFILES) expect(await named(t, example.name)).toEqual([]);
    expect(await addExamples(t)).toEqual({ added: ['Contributeur', 'Contrôleur de budget'], skipped: [] });
    const [contributeur] = await named(t, 'Contributeur');
    const [controleur] = await named(t, 'Contrôleur de budget');
    expect(contributeur).toMatchObject({ profile: { cells: { taches: 'edit', risques: 'edit' } }, permissions: [], description: EXAMPLE_PROFILES[0]!.description });
    expect(controleur).toMatchObject({ profile: { cells: { budget: 'edit' } }, permissions: [] });
    const before = rolesTable(t);
    expect(await addExamples(t)).toEqual({ added: [], skipped: ['Contributeur', 'Contrôleur de budget'] });
    expect(rolesTable(t)).toBe(before);
    // Ordinaires : l'administratrice les change et les supprime comme les autres.
    const changed = await t.app.call('access.updateRole', { id: controleur!.id, rev: controleur!.rev, name: 'Contrôleuse de budget' });
    await t.app.call('access.deleteRole', { id: changed.id, rev: changed.rev });
    // Un exemple renommé ne compte plus pour son nom d'origine : le geste le rajoute.
    expect(await addExamples(t)).toEqual({ added: ['Contrôleur de budget'], skipped: ['Contributeur'] });
  }, 120_000);

  it('un rôle d’avant s’appelle déjà « Contributeur » : CONFLICT, il n’est ni changé ni remplacé ; l’autre exemple est ajouté', async () => {
    t = await team();
    const legacy = await t.app.call('access.createRole', { name: 'Contributeur', fromPreset: 'contributeur' });
    expect(legacy.profile).toBeUndefined();
    const row = () => JSON.stringify(t!.db().get('SELECT * FROM access_roles WHERE id = ?', legacy.id));
    const before = row();
    const e = await refused(t.app.call('access.createRole', { name: 'Contributeur', profile: EXAMPLE_PROFILES[0]!.profile }), 'CONFLICT');
    expect(e.message).toBe('Un rôle porte déjà le nom « Contributeur ».');
    expect(await addExamples(t)).toEqual({ added: ['Contrôleur de budget'], skipped: ['Contributeur'] });
    expect(row()).toBe(before);
    expect(await named(t, 'Contributeur')).toHaveLength(1);
  }, 120_000);

  it('supprimé, un exemple ne revient pas après redémarrage ; refaire le geste n’ajoute que ce qui manque', async () => {
    t = await team();
    await addExamples(t);
    const [controleur] = await named(t, 'Contrôleur de budget');
    await t.app.call('access.deleteRole', { id: controleur!.id, rev: controleur!.rev });
    await t.reopen();
    expect(await named(t, 'Contrôleur de budget')).toEqual([]);
    expect(await named(t, 'Contributeur')).toHaveLength(1);
    await t.reopen();
    expect(await named(t, 'Contrôleur de budget')).toEqual([]);
    expect(await addExamples(t)).toEqual({ added: ['Contrôleur de budget'], skipped: ['Contributeur'] });
    expect((await named(t, 'Contrôleur de budget'))[0]!.id).not.toBe(controleur!.id);
  }, 120_000);

  it('Marc donne l’exemple « Contributeur » à Paul sur Alpha : une tâche et un risque changés, pas le budget, rien de supprimé ; « Contrôleur de budget » : le budget seul', async () => {
    t = await team();
    const { alpha, task, risk, cost } = await rubricsOf(t);
    await t.as(t.admin.id);
    await addExamples(t);
    const [contributeur] = await named(t, 'Contributeur');
    const [controleur] = await named(t, 'Contrôleur de budget');
    const update = async (id: string, title: string) => t!.app.call('items.update', { id, rev: t!.db().get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', id)!.rev, title });
    const remove = async (id: string) => t!.app.call('items.delete', { id, rev: t!.db().get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', id)!.rev });
    await t.as(t.marc.id);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'profile', profileId: contributeur!.id });
    await t.as(t.paul.id);
    await update(task.id, 'Tâche changée');
    await update(risk.id, 'Risque changé');
    await refused(update(cost.id, 'Refusé'));
    for (const id of [task.id, risk.id, cost.id]) await refused(remove(id));
    await t.as(t.marc.id);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'profile', profileId: controleur!.id });
    await t.as(t.paul.id);
    await update(cost.id, 'Dépense changée');
    await refused(update(task.id, 'Refusé'));
    await refused(update(risk.id, 'Refusé'));
    for (const id of [task.id, risk.id, cost.id]) await refused(remove(id));
  }, 120_000);
});
