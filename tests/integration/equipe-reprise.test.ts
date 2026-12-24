/** D-548 : un partage arrêté puis repris, avec d'autres droits qu'avant. Vraie équipe, vrai dossier partagé. */
import { describe, expect, it } from 'vitest';
import { ana, equipeAssemblee, membre, profil, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const partage = async (projet: string, qui: string, nom: string) => ana.call('team.shareProject', { projectId: projet, access: [{ memberId: qui, access: { kind: 'profile', profileId: (await profil(nom)).id } }] });
const cree = (o: Ordinateur, projectId: string, typeKey: string, title: string) => o.call('items.create', { projectId, typeKey, title });

/** Partage arrêté ; chacun écrit de son côté ; partage repris avec ce profil pour Bo. */
async function reprise(nom: string) {
  const { bo, projet } = await projetPartage();
  const lui = (await membre(bo)).id;
  await ana.call('team.unshareProject', { projectId: projet });
  await tour(ana, bo);
  await cree(ana, projet, 'risque', 'Humidité des locaux');
  await cree(bo, projet, 'risque', 'Clé perdue');
  await cree(bo, projet, 'action', 'Pendant l’arrêt');
  await partage(projet, lui, nom);
  await tour(ana, bo, ana, bo);
  return { bo, projet, lui };
}
const averifier = async (o: Ordinateur) => JSON.stringify(await o.call('team.review', {}));

describe('partage arrêté puis repris', () => {
  it('avec les mêmes droits : tout se réunit', async () => {
    const { bo, projet } = await reprise('Modification');
    for (const o of [ana, bo]) expect(await o.fiches(projet), o.nom).toEqual(['Clé perdue', 'Humidité des locaux', 'Pendant l’arrêt', 'Écrire le cahier des charges']);
  }, 90_000);

  it('en Lecture : la copie se relie, et ce qui a été écrit pendant l’arrêt va dans « À vérifier »', async () => {
    const { bo, projet, lui } = await reprise('Lecture');
    for (const o of [ana, bo]) expect(await o.fiches(projet), o.nom).toEqual(['Humidité des locaux', 'Écrire le cahier des charges']);
    expect(await averifier(bo)).toContain('Pendant l’arrêt');
    await cree(ana, projet, 'action', 'Après la reprise');
    await tour(ana, bo);
    expect(await bo.fiches(projet)).toContain('Après la reprise');
    // Le droit rendu, ce qui s'écrit ensuite repart.
    await ana.call('team.setAccess', { projectId: projet, memberId: lui, access: { kind: 'profile', profileId: (await profil('Modification')).id } });
    await tour(ana, bo);
    await cree(bo, projet, 'action', 'De nouveau');
    await tour(bo, ana, bo);
    expect(await ana.fiches(projet)).toEqual(await bo.fiches(projet));
    expect(await ana.fiches(projet)).toContain('De nouveau');
  }, 90_000);

  it('un geste refusé ne laisse aucune ligne au Journal des autres', async () => {
    const { bo, projet } = await projetPartage();
    const lui = (await membre(bo)).id;
    await ana.call('team.setAccess', { projectId: projet, memberId: lui, access: { kind: 'profile', profileId: (await profil('Suppression')).id } });
    const risque = await cree(ana, projet, 'risque', 'Clé perdue');
    await ana.call('team.saveProfile', { profileId: null, name: 'Suppression des risques', cells: { risques: 'delete' } });
    await tour(ana, bo);
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo);
    await bo.call('projects.update', { id: projet, rev: bo.s.projects.get(projet).rev, name: 'Renommé par Bo' });
    await bo.call('items.delete', { id: risque.id, rev: (await bo.call('items.get', { id: risque.id })).rev });
    await bo.call('trash.purge', { projectId: projet, targets: [{ kind: 'item', id: risque.id }] });
    await partage(projet, lui, 'Suppression des risques');
    await tour(ana, bo, ana, bo);
    for (const o of [ana, bo]) {
      expect(o.s.projects.get(projet).name, o.nom).toBe('Site public');
      expect(await o.fiches(projet), o.nom).toEqual(['Clé perdue', 'Écrire le cahier des charges']);
      expect(JSON.stringify(o.s.db.all('SELECT data, changes FROM events WHERE project_id = ?', projet)), o.nom).not.toMatch(/Renommé par Bo|Suppression définitive/);
    }
  }, 90_000);

  it('avec une partie des droits : ce qu’ils permettent part, le reste va dans « À vérifier »', async () => {
    await ana.call('team.saveProfile', { profileId: null, name: 'Suivi des risques', cells: { risques: 'edit' } });
    const { bo, projet } = await reprise('Suivi des risques');
    for (const o of [ana, bo]) expect(await o.fiches(projet), o.nom).toEqual(['Clé perdue', 'Humidité des locaux', 'Écrire le cahier des charges']);
    expect(await averifier(bo)).toContain('Pendant l’arrêt');
  }, 90_000);
});
