/**
 * Règle 5 de la règle d'usage (tranche CF0 de la fiche `connecteurs-familles`, §2.18) : une entrée de catalogue absente
 * ou non activable (« conçue ») refuse la connexion, à la création comme pour une connexion déjà rangée — l'« effet de
 * bord bienvenu » du §2.18 : une entrée qui redevient « conçue » arrête aussi les connexions existantes. Le catalogue de
 * la version garde `webdav` activable ; l'essai passe donc par le paramètre `UsageContext` du constructeur de
 * `ConnectorService`, avec un contexte où l'entrée `webdav` peut être rendue non activable, dans l'application réelle et
 * contre le serveur WebDAV simulé local qui enregistre chaque requête.
 */
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { connectorActivatable } from '../../src/core/connectors/catalog';
import { PATH, SOURCE_CONFIG, expectRefusedEverywhere, useGuardEnvironment, webdavConnection } from './connectors-usage-guard-commun';

/** Entrée `webdav` rendue « conçue » (non activable) pendant l'essai ; les autres entrées suivent le catalogue. */
let webdavDesigned = false;
const g = useGuardEnvironment({
  usage: { activatable: (entry) => !(entry === 'webdav' && webdavDesigned) && connectorActivatable(entry), entryOfDescriptor: () => null },
});
const MOTIVE = /^Ce connecteur n’est pas encore testé : il ne peut pas être utilisé\. Rien n’est lu ni écrit\.$/;
const PROJECT_MASTERED = { ...SOURCE_CONFIG, fields: SOURCE_CONFIG.fields.map((f) => ({ ...f, master: 'project' as const })) };

beforeEach(() => {
  webdavDesigned = false;
});

describe('règle d’usage, règle 5 : entrée de catalogue non activable', () => {
  it('témoin : le catalogue de la version garde l’entrée `webdav` activable', () => {
    expect(connectorActivatable('webdav')).toBe(true);
  });

  it('création d’une connexion WebDAV refusée avec son motif quand l’entrée est « conçue » : rien n’est rangé ni envoyé', async () => {
    webdavDesigned = true;
    await expect(
      g.app.call('connectors.create', {
        projectId: g.projectId,
        kind: 'spreadsheet',
        label: 'Suivi sur le serveur',
        remote: { kind: 'webdav', url: `${g.dav.url}${PATH}`, auth: 'basic', username: 'alice' },
        spreadsheet: PROJECT_MASTERED,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(MOTIVE) });
    expect(await g.app.call('connectors.list', { projectId: g.projectId })).toEqual([]);
    expect(g.dav.log).toEqual([]);
  });

  it('connexion WebDAV rangée puis entrée redevenue « conçue » : refusée partout, 0 requête ; lire, secret et retrait permis', async () => {
    const id = await webdavConnection(g);
    const a = await g.app.call('connectors.analyse', { id });
    const sync = await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint });
    webdavDesigned = true;
    await expectRefusedEverywhere(g, id, MOTIVE, { syncId: sync.id });
  });

  it('témoin : avec la seule entrée `webdav` « conçue », un tableur local reste utilisable', async () => {
    webdavDesigned = true;
    const local = await g.app.call('connectors.create', { projectId: g.projectId, kind: 'spreadsheet', label: 'Local', filePath: join(g.env.root, 'local.csv'), spreadsheet: PROJECT_MASTERED });
    const b = await g.app.call('connectors.analyse', { id: local.id });
    expect(b.problems).toEqual([]);
    expect((await g.app.call('connectors.apply', { id: local.id, fingerprint: b.fingerprint })).outcome).toBe('applied');
  });
});
