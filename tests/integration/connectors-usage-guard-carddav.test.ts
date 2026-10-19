/**
 * Règle d'usage des connexions, genre « carddav » (contacts CardDAV) — tranche CF0 de la fiche `connecteurs-familles`
 * (§2.18). Ce genre n'est pas traité par cette version : création refusée avec son motif, connexion rangée refusée
 * partout, avant toute requête. Un fichier par genre : CF3 (lecture CardDAV, entrée « carddav » rendue activable)
 * inverse **ce seul fichier** (création permise une fois l'entrée activable), sans toucher ceux des autres genres.
 */
import { describe, expect, it } from 'vitest';
import { SOURCE_CONFIG, expectRefusedEverywhere, storeSource, useGuardEnvironment, webdavConnection } from './connectors-usage-guard-commun';

const g = useGuardEnvironment();
const KIND = 'carddav';
const MOTIVE = /^Le connecteur « carddav » n’est pas encore testé : il ne peut pas être utilisé\./;

describe('genre « carddav » non traité par cette version', () => {
  it('création refusée avec son motif (forme admise par le contrat), rien n’est rangé ni envoyé', async () => {
    await expect(
      g.app.call('connectors.create', {
        projectId: g.projectId,
        kind: 'spreadsheet',
        label: 'Contacts',
        remote: { kind: KIND, url: `${g.dav.url}/dav/contacts/`, auth: 'basic', username: 'alice' },
        spreadsheet: { ...SOURCE_CONFIG, direction: 'incoming' },
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(MOTIVE) });
    expect(await g.app.call('connectors.list', { projectId: g.projectId })).toEqual([]);
    expect(g.dav.log).toEqual([]);
  });

  it('connexion rangée (forme entrante plausible) : refusée partout, 0 requête, fichier intact ; retrait permis', async () => {
    const id = await webdavConnection(g);
    storeSource(g, id, KIND);
    await expectRefusedEverywhere(g, id, MOTIVE);
  });
});
