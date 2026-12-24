/** Entrée dans l'équipe (D-533) : renoncer, ou annuler l'invitation, se sait de l'autre côté. Par le dossier partagé et par le petit serveur. */
import { afterEach, describe, expect, it } from 'vitest';
import { ana, dossier, equipeAssemblee, ordinateur, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import type { Place } from '../helpers/equipe-feuille';
import { ServeurEssai } from '../helpers/equipe-serveur';

equipeAssemblee();
let serveur: ServeurEssai | null = null;
afterEach(async () => {
  await serveur?.retire();
  serveur = null;
});

const invite = async (nom = 'Bo'): Promise<string> => {
  const { code } = await ana.call('team.invite', { who: { kind: 'new', name: nom, personId: null, admin: false } });
  await ana.echange();
  return code;
};
const demande = (o: Ordinateur, code: string, ou: Place) => o.call('team.join', { code, deviceLabel: `Poste ${o.nom}`, ...ou });
const vue = (o: Ordinateur) => o.call('team.overview');

describe.each(['dossier', 'serveur'])('par le %s', (par) => {
  const place = async (): Promise<Place> => {
    if (par === 'dossier') return { folderPath: dossier };
    serveur = await new ServeurEssai().demarre();
    await ana.call('team.movePlace', { serverAddress: await serveur.adresseNeuve() });
    await ana.echange();
    return { serverAddress: serveur.adresse() };
  };

  it('l’invité renonce : sa demande n’attend plus chez l’administrateur, qui ne peut plus faire entrer un ordinateur absent', async () => {
    const ou = await place();
    const bo = await ordinateur('Bo');
    const code = await invite();
    await demande(bo, code, ou);
    await tour(bo, ana, bo);
    const [recue] = (await ana.equipe()).requests;
    expect(await bo.call('team.cancelJoin')).toEqual({ kind: 'none' });
    await ana.echange();
    expect((await ana.equipe()).requests).toEqual([]);
    await expect(ana.call('team.answerRequest', { requestId: recue!.id, accept: true })).rejects.toThrow(/n’attend plus de réponse/);
    await ana.echange();
    // Le code ne sert plus, et l'écran le dit au lieu de faire attendre.
    await expect(demande(bo, code, ou)).rejects.toThrow(/déjà servi, ou l’invitation a été annulée/);
    await demande(bo, await invite(), ou);
    await tour(bo, ana);
    expect((await ana.equipe()).requests).toHaveLength(1);
  });

  it('invitation annulée pendant que la demande part : l’invité l’apprend au passage suivant', async () => {
    const ou = await place();
    const bo = await ordinateur('Bo');
    const code = await invite();
    await demande(bo, code, ou);
    await ana.call('team.cancelInvitation', { invitationId: (await ana.equipe()).invitations[0]!.id });
    await tour(ana, bo);
    expect(await vue(bo)).toMatchObject({ kind: 'joining', refused: expect.stringMatching(/annulée/) });
    expect((await ana.equipe()).invitations).toEqual([]);
  });
});
