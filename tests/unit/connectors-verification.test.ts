/**
 * CF-V, partie code (fiche `connecteurs-familles` §3.3) : attribut de vérification et libellé qualifié des connecteurs.
 * Chaque cas V-1 à V-5 et chaque contrôle de `verificationComplete` a un défaut nommé qui le rend rouge (D1 à D23 de la
 * fiche, §3.3 ; plus E1 à E5 et E7 de la relecture 5, défaut M1 : sous-cas V-3 (l) à (p) et V-5 (d) ; plus N1 à N5, N11 de
 * la relecture 1 de la construction et F1 à F3 des finitions 1 : sous-cas V-3 (q) à (x) et V-6 ; plus G1 à G5 de la relecture 2,
 * défaut M2, et leurs équivalents H4, H4b, H5 pour la date de la recette humaine (cf-CF-V2) : V-2 (b), V-2 (c) et sous-cas
 * V-3 (y) à (ae)). Aucune entrée du catalogue
 * de la version ne reçoit l'attribut (D-CF-1 : pas de recette réelle) : les essais injectent leurs entrées.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  CONNECTOR_CATALOG,
  OFFICE_FILE_ENTRIES,
  connectorStatusLabel,
  verificationComplete,
  type ConnectorCatalogDescriptor,
  type ConnectorLabelInput,
  type ConnectorVerification,
} from '../../src/core/connectors/catalog';

const COMPLETE: ConnectorVerification = {
  date: '2026-11-02',
  run: '39000000000',
  head: '97025fc0',
  e2e: ['tests/e2e/connectors.spec.ts'],
  platform: 'windows',
  basis: 'serveur simulé',
};
const RECIPE = { date: '2026-11-05', by: 'Marc (recette humaine, Windows 11)' };
const TESTED_NETWORK = 'à essayer avec votre compte';
const TESTED_FILE = 'à essayer sur ce poste';

function testEntry(over: Partial<ConnectorCatalogDescriptor>): ConnectorCatalogDescriptor {
  return {
    id: 'essai-reseau',
    label: 'Essai réseau',
    family: 'Fichiers',
    standard: 'essai',
    transport: 'network',
    capabilities: [],
    status: 'simulated',
    evidence: 'tests/integration/connectors-essai.test.ts',
    ...over,
  };
}
function versionEntry(id: string): ConnectorCatalogDescriptor {
  const d = CONNECTOR_CATALOG.find((c) => c.id === id);
  if (!d) throw new Error(`entrée absente du catalogue : ${id}`);
  return d;
}
/** Une valeur hors du type (pour un sous-cas de forme) : l'attribut vient d'un fichier écrit à la main. */
function loose(v: Record<string, unknown> | null): ConnectorVerification {
  return v as unknown as ConnectorVerification;
}

// V-2
const NETWORK_OK = testEntry({ verification: COMPLETE });
// Relecture 2, défaut M2 (G1, G2) : bornes écrites de la tête, 7 (empreinte courte par défaut de git) et 40 (empreinte complète).
const HEAD_7 = testEntry({ verification: { ...COMPLETE, head: '97025fc' } });
const HEAD_40 = testEntry({ verification: { ...COMPLETE, head: '97025fc0'.repeat(5) } });
// V-3 : un sous-cas par contrôle ; chacun garde le reste complet.
const V3: [string, ConnectorLabelInput][] = [
  ['(a) sans run', testEntry({ verification: loose({ ...COMPLETE, run: undefined }) })],
  ['(b) run non numérique', testEntry({ verification: { ...COMPLETE, run: '39000000000a' } })],
  ['(c) date mal formée', testEntry({ verification: { ...COMPLETE, date: '02/11/2026' } })],
  ['(d) date invalide', testEntry({ verification: { ...COMPLETE, date: '2026-02-30' } })],
  ['(e) tête non hexadécimale', testEntry({ verification: { ...COMPLETE, head: 'zzzzzzz' } })],
  ['(f) tête trop courte', testEntry({ verification: { ...COMPLETE, head: 'abc12' } })],
  ['(g) aucun e2e', testEntry({ verification: { ...COMPLETE, e2e: [] } })],
  ['(h) e2e de mauvaise forme', testEntry({ verification: { ...COMPLETE, e2e: ['providers'] } })],
  ['(i) plateforme autre', testEntry({ verification: loose({ ...COMPLETE, platform: 'linux' }) })],
  ['(j) recette humaine incomplète hors fichier Office', testEntry({ verification: { ...COMPLETE, humanRecipe: { date: '2026-11-05', by: ' ' } } })],
  ['(k) entrée sans identifiant', { status: 'simulated', transport: 'network', verification: COMPLETE }],
  // Relecture 5, défaut M1 : une propriété écrite de la forme par sous-cas (E1 à E5).
  ['(l) tête en majuscules', testEntry({ verification: { ...COMPLETE, head: 'ABCDEF1' } })],
  ['(m) tête de plus de 40 caractères', testEntry({ verification: { ...COMPLETE, head: 'a'.repeat(41) } })],
  ['(n) deux e2e dont un mal formé', testEntry({ verification: { ...COMPLETE, e2e: ['tests/e2e/connectors.spec.ts', 'providers'] } })],
  ['(o) run sans chiffre en tête', testEntry({ verification: { ...COMPLETE, run: 'a39000000000' } })],
  ['(p) recette humaine de date invalide hors fichier Office', testEntry({ verification: { ...COMPLETE, humanRecipe: { date: '2026-02-30', by: RECIPE.by } } })],
  // Relecture 1 de la construction, défaut M1 : ancres et forme écrites (N1 à N5, plus F1 pour l'ancre de début de la date).
  ['(q) e2e suivi d’un suffixe', testEntry({ verification: { ...COMPLETE, e2e: ['tests/e2e/connectors.spec.ts.bak'] } })],
  ['(r) e2e précédé d’un préfixe', testEntry({ verification: { ...COMPLETE, e2e: ['x/tests/e2e/connectors.spec.ts'] } })],
  ['(s) e2e qui remonte d’un dossier', testEntry({ verification: { ...COMPLETE, e2e: ['tests/e2e/../connectors.spec.ts'] } })],
  ['(t) date suivie d’un suffixe', testEntry({ verification: { ...COMPLETE, date: '2026-11-02x' } })],
  ['(u) date précédée d’un préfixe', testEntry({ verification: { ...COMPLETE, date: 'x2026-11-02' } })],
  ['(v) identifiant vide', testEntry({ id: '', verification: COMPLETE })],
  // Relecture 1, information I2 (F2, F3) : `null`, hors du type, est refusé sans exception (le catalogue servi calcule chaque libellé).
  ['(w) attribut null', testEntry({ verification: loose(null) })],
  ['(x) recette humaine null hors fichier Office', testEntry({ verification: loose({ ...COMPLETE, humanRecipe: null }) })],
  // Relecture 2, défaut M2 (cf-CF-V2) : bornes de la tête et nombre de chiffres de la date (G3 à G5) ; mêmes formes pour la date
  // de la recette humaine (H4, H4b, H5). La tête de 41 caractères est le sous-cas (m).
  ['(y) tête de 6 caractères', testEntry({ verification: { ...COMPLETE, head: '913bed' } })],
  ['(z) date au mois d’un chiffre', testEntry({ verification: { ...COMPLETE, date: '2026-1-02' } })],
  ['(aa) date au jour d’un chiffre', testEntry({ verification: { ...COMPLETE, date: '2026-11-2' } })],
  ['(ab) date à l’année de cinq chiffres', testEntry({ verification: { ...COMPLETE, date: '20260-11-02' } })],
  ['(ac) recette humaine au mois d’un chiffre hors fichier Office', testEntry({ verification: { ...COMPLETE, humanRecipe: { date: '2026-1-05', by: RECIPE.by } } })],
  ['(ad) recette humaine au jour d’un chiffre hors fichier Office', testEntry({ verification: { ...COMPLETE, humanRecipe: { date: '2026-11-5', by: RECIPE.by } } })],
  ['(ae) recette humaine à l’année de cinq chiffres hors fichier Office', testEntry({ verification: { ...COMPLETE, humanRecipe: { date: '20260-11-05', by: RECIPE.by } } })],
  // Relecture de cf-CF-V2, M1 : trois chiffres au mois ou à l'année (défauts X1, X2).
  ['(af) date au mois de trois chiffres', testEntry({ verification: { ...COMPLETE, date: '2026-011-02' } })],
  ['(ag) date à l’année de trois chiffres', testEntry({ verification: { ...COMPLETE, date: '202-11-02' } })],
];
// V-4
const SHEET = versionEntry('file-spreadsheet');
const WEBDAV = versionEntry('webdav');
const SHEET_V: ConnectorVerification = { ...COMPLETE, basis: 'tests du dépôt' };
const V4_NO_RECIPE = [
  { ...SHEET, verification: SHEET_V },
  { ...WEBDAV, verification: COMPLETE },
];
const V4_RECIPE = [
  { ...SHEET, verification: { ...SHEET_V, humanRecipe: RECIPE } },
  { ...WEBDAV, verification: { ...COMPLETE, humanRecipe: RECIPE } },
];
const V4_CROSSED = [
  { ...SHEET, verification: { ...COMPLETE, humanRecipe: RECIPE } },
  { ...WEBDAV, verification: { ...SHEET_V, humanRecipe: RECIPE } },
];
const V4_EMPTY_AUTHOR = [
  { ...SHEET, verification: { ...SHEET_V, humanRecipe: { date: '2026-11-05', by: '' } } },
  { ...WEBDAV, verification: { ...COMPLETE, humanRecipe: { date: '2026-11-05', by: '' } } },
];
const V4_BAD_RECIPE_DATE = [
  { ...SHEET, verification: { ...SHEET_V, humanRecipe: { date: '2026-02-30', by: RECIPE.by } } },
  { ...WEBDAV, verification: { ...COMPLETE, humanRecipe: { date: '2026-02-30', by: RECIPE.by } } },
];
// V-5
const DESIGNED = testEntry({ id: 'essai-concu', status: 'designed', evidence: null, verification: { ...COMPLETE, humanRecipe: RECIPE } });
// Relecture 5, défaut M1 (E7) : l'état « verified » est celui des fournisseurs ; l'attribut n'y change rien.
const VERIFIED = testEntry({ id: 'essai-verifie', status: 'verified', verification: { ...COMPLETE, humanRecipe: RECIPE } });

describe('CF-V : attribut de vérification et libellé qualifié', () => {
  it('V-1 : catalogue de la version : aucune entrée ne porte l’attribut ; libellés d’aujourd’hui, entrée par entrée', () => {
    expect(CONNECTOR_CATALOG.filter((d) => d.verification !== undefined).map((d) => d.id)).toEqual([]);
    expect(CONNECTOR_CATALOG.map((d) => [d.id, connectorStatusLabel(d)])).toEqual([
      ['file-spreadsheet', TESTED_FILE],
      ['file-calendar', TESTED_FILE],
      ['webdav', TESTED_NETWORK],
      ['webdav-documents', TESTED_NETWORK],
      ['caldav', TESTED_NETWORK],
      ['imap-smtp', TESTED_NETWORK],
      ['carddav', 'conçu'],
      ['ldap', 'conçu'],
      ['microsoft-graph', TESTED_NETWORK],
      ['google', TESTED_NETWORK],
      ['jira', TESTED_NETWORK],
      ['jira-jql', TESTED_NETWORK],
      ['trello', TESTED_NETWORK],
      ['trello-lists', TESTED_NETWORK],
      ['trello-boards', TESTED_NETWORK],
      ['github-gitlab', 'conçu'],
      ['github', TESTED_NETWORK],
      ['gitlab', TESTED_NETWORK],
      ['confluence-notion', 'conçu'],
      ['redmine', TESTED_NETWORK],
      ['glpi', TESTED_NETWORK],
      ['glpi-connexion', TESTED_NETWORK],
      ['openproject', TESTED_NETWORK],
      ['azure-devops-server', TESTED_NETWORK],
      ...['jira-data-center', 'azure-devops-services', 'asana', 'todoist'].map((t) => [t, TESTED_NETWORK]),
      ...['teams', 'slack', 'mattermost', 'rocketchat', 'googlechat', 'discord', 'webhook'].map((t) => [`canal-${t}`, TESTED_NETWORK]),
    ]);
    expect(OFFICE_FILE_ENTRIES).toEqual(['file-spreadsheet', 'webdav']);
  });

  it('V-2 : entrée d’essai réseau avec attribut complet : libellé qualifié exact', () => {
    expect(verificationComplete(NETWORK_OK)).toBe(true);
    expect(connectorStatusLabel(NETWORK_OK)).toBe('vérifié (serveur simulé, application assemblée, recette Windows du 2026-11-02, exécution 39000000000)');
  });
  it('V-2 (b) : tête de 7 caractères (borne basse) : libellé qualifié exact', () => {
    expect(HEAD_7.verification?.head).toHaveLength(7);
    expect(verificationComplete(HEAD_7)).toBe(true);
    expect(connectorStatusLabel(HEAD_7)).toBe('vérifié (serveur simulé, application assemblée, recette Windows du 2026-11-02, exécution 39000000000)');
  });
  it('V-2 (c) : tête de 40 caractères (borne haute) : libellé qualifié exact', () => {
    expect(HEAD_40.verification?.head).toHaveLength(40);
    expect(verificationComplete(HEAD_40)).toBe(true);
    expect(connectorStatusLabel(HEAD_40)).toBe('vérifié (serveur simulé, application assemblée, recette Windows du 2026-11-02, exécution 39000000000)');
  });

  describe('V-3 : un contrôle par sous-cas ; un attribut incomplet ou mal formé garde le libellé d’aujourd’hui', () => {
    for (const [name, d] of V3) {
      it(name, () => {
        expect(verificationComplete(d)).toBe(false);
        expect(connectorStatusLabel(d)).toBe(TESTED_NETWORK);
      });
    }
  });

  it('V-4 (a) : fichiers Office avec attribut complet sans recette humaine : libellés d’aujourd’hui', () => {
    expect(V4_NO_RECIPE.map(connectorStatusLabel)).toEqual([TESTED_FILE, TESTED_NETWORK]);
  });
  it('V-4 (b) : avec recette humaine : libellés qualifiés exacts, base selon le transport', () => {
    expect(V4_RECIPE.map(connectorStatusLabel)).toEqual([
      'vérifié (tests du dépôt, application assemblée, recette Windows du 2026-11-02, exécution 39000000000, recette humaine du 2026-11-05)',
      'vérifié (serveur simulé, application assemblée, recette Windows du 2026-11-02, exécution 39000000000, recette humaine du 2026-11-05)',
    ]);
  });
  it('V-4 (c) : base qui ne correspond pas au transport : libellés d’aujourd’hui', () => {
    expect(V4_CROSSED.map(connectorStatusLabel)).toEqual([TESTED_FILE, TESTED_NETWORK]);
  });
  it('V-4 (d) : auteur de la recette humaine vide : libellés d’aujourd’hui', () => {
    expect(V4_EMPTY_AUTHOR.map(connectorStatusLabel)).toEqual([TESTED_FILE, TESTED_NETWORK]);
  });
  it('V-4 (e) : date de la recette humaine invalide : libellés d’aujourd’hui', () => {
    expect(V4_BAD_RECIPE_DATE.map(connectorStatusLabel)).toEqual([TESTED_FILE, TESTED_NETWORK]);
  });

  it('V-5 (a) : entrée d’essai « conçue » avec attribut complet : « conçu »', () => {
    expect(verificationComplete(DESIGNED)).toBe(false);
    expect(connectorStatusLabel(DESIGNED)).toBe('conçu');
  });
  it('V-5 (b) : entrée conçue du catalogue (carddav) qui porte l’attribut : non activable, « conçu »', async () => {
    vi.resetModules();
    vi.doMock('../../src/core/connectors/catalog/carddav', async (importOriginal) => {
      const real = await importOriginal<typeof import('../../src/core/connectors/catalog/carddav')>();
      return { carddavEntries: real.carddavEntries.map((e) => ({ ...e, verification: { ...COMPLETE, humanRecipe: RECIPE } })) };
    });
    try {
      const m = await import('../../src/core/connectors/catalog');
      const d = m.CONNECTOR_CATALOG.find((c) => c.id === 'carddav');
      expect(d?.status).toBe('designed');
      expect(d?.verification).toEqual({ ...COMPLETE, humanRecipe: RECIPE }); // témoin : l'attribut est bien posé
      expect(m.connectorActivatable('carddav')).toBe(false);
      expect(d && m.connectorStatusLabel(d)).toBe('conçu');
    } finally {
      vi.doUnmock('../../src/core/connectors/catalog/carddav');
      vi.resetModules();
    }
  });
  it('V-5 (c) : aucun libellé ne contient « compte réel » (catalogue de la version et toutes les entrées d’essai de V-2 à V-5 (a) ; V-5 (d) porte l’état des fournisseurs)', () => {
    const all: ConnectorLabelInput[] = [...CONNECTOR_CATALOG, NETWORK_OK, HEAD_7, HEAD_40, ...V3.map(([, d]) => d), ...V4_NO_RECIPE, ...V4_RECIPE, ...V4_CROSSED, ...V4_EMPTY_AUTHOR, ...V4_BAD_RECIPE_DATE, DESIGNED];
    expect(all.map(connectorStatusLabel).filter((l) => l.includes('compte réel'))).toEqual([]);
  });
  it('V-5 (d) : entrée d’essai « verified » (état des fournisseurs) avec attribut complet : non qualifiée, libellé du fournisseur', () => {
    expect(verificationComplete(VERIFIED)).toBe(false);
    expect(connectorStatusLabel(VERIFIED)).toBe('vérifié sur un compte réel');
  });

  // Relecture 1 de la construction, information I1 (N11) : le catalogue servi (`connectors.catalog`) transmet l'attribut au libellé.
  it('V-6 : catalogue servi, entrée testée du catalogue (caldav) qui porte l’attribut : libellé qualifié exact, attribut transmis, activation inchangée', async () => {
    vi.resetModules();
    vi.doMock('../../src/core/connectors/catalog/caldav', async (importOriginal) => {
      const real = await importOriginal<typeof import('../../src/core/connectors/catalog/caldav')>();
      return { caldavEntries: real.caldavEntries.map((e) => ({ ...e, verification: COMPLETE })) };
    });
    try {
      const svc = await import('../../src/backend/modules/connectors/service-support');
      const served = svc.connectorCatalog();
      const e = served.find((c) => c.id === 'caldav');
      expect(e?.verification).toEqual(COMPLETE); // témoin : l'attribut est bien posé et transmis
      expect(e?.statusLabel).toBe('vérifié (serveur simulé, application assemblée, recette Windows du 2026-11-02, exécution 39000000000)');
      expect(e?.activatable).toBe(true);
      expect(served.filter((c) => c.verification !== undefined).map((c) => c.id)).toEqual(['caldav']);
    } finally {
      vi.doUnmock('../../src/core/connectors/catalog/caldav');
      vi.resetModules();
    }
  });
});
