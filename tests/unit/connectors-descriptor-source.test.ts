/**
 * Source des descripteurs du service (fiche `connecteurs-familles` §2.4 et §3.2, CF1a, point 7) : `availableDescriptors`
 * ne rend un descripteur fourni que si une entrée du catalogue porte **son identifiant et sa version**, et
 * `usageContextFor` (contexte par défaut de `ConnectorService` dans le produit) lit cette seule liste. Les essais du moteur
 * injectent leur propre contexte d'usage ; ce fichier est donc le seul à exécuter `descriptor-source.ts` avec un
 * descripteur (relecture 2, défaut 5). `PROVIDED_DESCRIPTORS` étant vide en CF1a, le catalogue et la liste des
 * descripteurs fournis sont remplacés par `vi.mock` (`vi.hoisted`), comme R-11 d le fait côté écran.
 */
import { describe, expect, it, vi } from 'vitest';
import type { RestSourceDescriptor } from '../../src/core/connectors/descriptor';

const ctl = vi.hoisted(() => ({ version: 2, status: 'designed' as 'designed' | 'tested' }));
const D = vi.hoisted(
  (): RestSourceDescriptor => ({
    format: 'project-os/connector-descriptor',
    formatVersion: 1,
    id: 'essai-tickets',
    version: 2,
    label: 'Tickets d’essai',
    family: 'Gestion de projet',
    baseUrl: { suggested: null, hint: 'Adresse de l’API' },
    auth: ['bearer'],
    tokenHint: 'Jeton',
    resource: { path: 'projets/{projet}/tickets', params: [{ key: 'projet', label: 'Projet', pattern: '[a-z]+' }], query: {} },
    pagination: { kind: 'link-header', pageSize: 100 },
    records: { at: '', id: '/id', columns: [{ label: 'Titre', pointer: '/title', as: 'text' }] },
    docsUrl: 'https://outil.exemple.test/docs',
    checkedAgainst: 'essai',
  }),
);
vi.mock('../../src/core/connectors/descriptors/index', () => ({ PROVIDED_DESCRIPTORS: [D] }));
vi.mock('../../src/core/connectors/catalog', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/core/connectors/catalog')>();
  const entry = {
    ...real.CONNECTOR_CATALOG[0]!,
    id: 'essai-rest',
    get status() {
      return ctl.status;
    },
    get descriptor() {
      return { id: 'essai-tickets', version: ctl.version };
    },
  };
  const catalog = [...real.CONNECTOR_CATALOG, entry];
  return { ...real, CONNECTOR_CATALOG: catalog, connectorActivatable: (id: string) => (id === 'essai-rest' ? ctl.status === 'tested' : real.connectorActivatable(id)) };
});

import { availableDescriptors, usageContextFor } from '../../src/backend/modules/connectors/descriptor-source';

describe('descripteurs disponibles du service (§3.2, CF1a, point 7 ; relecture 2, défaut 5)', () => {
  it('même identifiant et même version → rendu, avec son entrée ; version différente → rien (ni descripteur, ni entrée)', () => {
    ctl.version = 2;
    ctl.status = 'designed';
    expect(availableDescriptors(null).map((a) => [a.entryId, a.descriptor.id, a.descriptor.version, a.activatable, a.origin])).toEqual([['essai-rest', 'essai-tickets', 2, false, 'fourni']]);
    expect(usageContextFor(null).entryOfDescriptor('essai-tickets')).toBe('essai-rest');
    expect(usageContextFor(null).descriptorOf?.('essai-tickets')?.descriptor).toBe(D);
    ctl.version = 1;
    expect(availableDescriptors(null)).toEqual([]);
    expect(usageContextFor(null).descriptorOf?.('essai-tickets')).toBeNull();
    expect(usageContextFor(null).entryOfDescriptor('essai-tickets')).toBeNull();
  });

  it('`activatable` lu de l’entrée du catalogue (état testé), pour la liste comme pour le contexte de la règle', () => {
    ctl.version = 2;
    ctl.status = 'tested';
    expect(availableDescriptors(null).map((a) => a.activatable)).toEqual([true]);
    expect(usageContextFor(null).activatable('essai-rest')).toBe(true);
    ctl.status = 'designed';
    expect(usageContextFor(null).activatable('essai-rest')).toBe(false);
  });
});
