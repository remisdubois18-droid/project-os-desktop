/** D-548 : les copies d'un projet partagé sur un ordinateur. Vraie équipe, vrai dossier partagé. */
import { describe, expect, it } from 'vitest';
import { dropCopy, removeNotedFiles } from '../../src/backend/modules/team/changes/copies';
import { ana, equipeAssemblee, membre, profil, projetPartage, renomme, tour } from '../helpers/equipe-assemblee';

equipeAssemblee();

describe('retirer une copie de cet ordinateur', () => {
  it('ne retire rien chez les autres ; reçu de nouveau, le projet revient entier et s’échange', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Bo' });
    await tour(bo, ana);
    const lui = (await membre(bo)).id;
    await ana.call('team.setAccess', { projectId: projet, memberId: lui, access: { kind: 'none' } });
    await tour(ana, bo);
    bo.marque();
    dropCopy(bo.s, projet);
    removeNotedFiles(bo.s);
    expect(await bo.call('projects.list')).toEqual([]);
    await tour(bo, ana, bo);
    expect(await ana.fiches(projet)).toEqual(['De Bo', 'Écrire le cahier des charges']);

    await ana.call('team.setAccess', { projectId: projet, memberId: lui, access: { kind: 'profile', profileId: (await profil('Modification')).id } });
    await tour(ana, bo, ana, bo);
    expect(await bo.fiches(projet)).toEqual(['De Bo', 'Écrire le cahier des charges']);
    await renomme(bo, fiche, 'Repris par Bo');
    await tour(bo, ana, bo);
    for (const o of [ana, bo]) expect(await o.fiches(projet), o.nom).toEqual(['De Bo', 'Repris par Bo']);
  }, 90_000);
});
