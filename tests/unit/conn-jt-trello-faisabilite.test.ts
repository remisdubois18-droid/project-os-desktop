/**
 * Trello, étape de faisabilité (fiche CONN-JT, précisions du moment A) : **aucun connecteur Trello n'est écrit**. Ces essais
 * montrent pourquoi le descripteur v1 (`descriptor.ts`) et l'échange (`remote.ts`) ne savent pas porter l'authentification
 * de Trello, et fixent ce qui est demandé au propriétaire du contrat des connecteurs (CONN-M365, `connectors.ts`).
 *
 * Trello (API REST v1, `https://api.trello.com/1/…` ; [H] : documentation d'Atlassian non ouverte depuis la session) attend
 * **deux secrets** : une clé d'API (liée à un « Power-Up » de l'espace de travail) et un jeton de l'utilisateur, soit en
 * paramètres d'adresse `?key=…&token=…`, soit dans l'en-tête `Authorization: OAuth oauth_consumer_key="<clé>",
 * oauth_token="<jeton>"`. Aucune de ces deux formes n'entre dans le descripteur v1 :
 *
 * 1. le genre d'authentification est `bearer`, `basic` (ou `oauth2`, refusé) : ni Basic ni `Authorization: Bearer` ne sont lus
 *    par Trello [H] ;
 * 2. `Authorization` est interdit comme en-tête fixe et comme porteur du jeton (`tokenHeader`) ;
 * 3. la requête (`query`) est faite de chaînes fixes écrites dans le descripteur : la clé et le jeton y seraient en clair, hors
 *    du coffre, puis dans l'adresse de chaque requête (journaux) ;
 * 4. l'échange ne place qu'**un** secret, tel quel, dans un en-tête : jamais un en-tête composé de deux secrets.
 *
 * L'essai marqué `it.fails` est l'essai **rouge** demandé par la fiche : il décrit le descripteur Trello souhaité et échoue
 * tant que le contrat n'a pas de genre d'authentification adapté. Le jour où le contrat l'accepte, `it.fails` devient rouge
 * à son tour, et rappelle d'écrire le connecteur.
 */
import { describe, expect, it } from 'vitest';
import { parseDescriptor, resourceUrl, type RestSourceDescriptor } from '../../src/core/connectors/descriptor';
import { PROVIDED_DESCRIPTORS } from '../../src/core/connectors/descriptors/index';
import { CONNECTOR_CATALOG, connectorActivatable } from '../../src/core/connectors/catalog';

const KEY = 'cle-trello-FICTIVE-0000';
const TOKEN = 'jeton-trello-FICTIF-1111';

/** Base commune : cartes d'un tableau (`GET /1/boards/{board}/cards`), tableau JSON à la racine. */
const base = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'trello-board-cards',
  version: 1,
  label: 'Trello : cartes d’un tableau',
  family: 'Gestion de projet',
  baseUrl: { suggested: 'https://api.trello.com', hint: 'Adresse de l’API Trello.' },
  tokenHint: 'Clé d’API et jeton Trello.',
  resource: {
    path: '1/boards/{board}/cards',
    params: [{ key: 'board', label: 'Tableau Trello (identifiant)', pattern: '[A-Za-z0-9]{8,24}' }],
    query: { fields: 'name,idList,due,closed,dateLastActivity,labels' },
  },
  pagination: { kind: 'link-header', pageSize: 1000 },
  records: {
    at: '',
    id: '/id',
    columns: [
      { label: 'Titre', pointer: '/name', as: 'text' },
      { label: 'Liste', pointer: '/idList', as: 'text' },
      { label: 'Échéance', pointer: '/due', as: 'date' },
    ],
  },
  docsUrl: 'https://developer.atlassian.com/cloud/trello/rest/',
  checkedAgainst: 'aucune source lue (faisabilité seulement)',
} as const;

const refusal = (d: unknown): string => {
  try {
    parseDescriptor(d);
    return '';
  } catch (e) {
    return (e as Error).message;
  }
};

describe('Trello : faisabilité avec le descripteur v1 (aucun connecteur écrit)', () => {
  it('aucun descripteur Trello n’est fourni ; l’entrée du catalogue reste « conçue », jamais activable', () => {
    expect(PROVIDED_DESCRIPTORS.some((d) => d.id.startsWith('trello'))).toBe(false);
    expect(CONNECTOR_CATALOG.find((e) => e.id === 'trello')).toMatchObject({ status: 'designed', evidence: null });
    expect(connectorActivatable('trello')).toBe(false);
  });

  it('1. aucun genre d’authentification à deux secrets (clé et jeton) : refusé par le schéma', () => {
    expect(refusal({ ...base, auth: ['key-token'] })).toMatch(/^Descripteur de connecteur refusé : auth/);
    expect(refusal({ ...base, auth: ['oauth2'] })).toContain('« oauth2 » n’est pas encore traitée');
  });

  it('2. l’en-tête « Authorization: OAuth … » de Trello n’est ni un en-tête fixe ni un porteur de jeton permis', () => {
    expect(refusal({ ...base, auth: ['bearer'], headers: { Authorization: `OAuth oauth_consumer_key="${KEY}"` } })).toContain('En-tête interdit dans un descripteur');
    expect(refusal({ ...base, auth: ['bearer'], tokenHeader: 'Authorization' })).toContain('En-tête interdit pour porter le jeton');
  });

  it('3. clé et jeton en requête fixe : le schéma l’accepte, mais les secrets seraient dans le descripteur et dans l’adresse', () => {
    const leaky = parseDescriptor({ ...base, auth: ['bearer'], resource: { ...base.resource, query: { ...base.resource.query, key: KEY, token: TOKEN } } });
    const url = resourceUrl('https://api.trello.com', leaky, { params: { board: 'AbCdEfGh12' } });
    // Ce que l'on refuse d'écrire : les deux secrets en clair dans l'adresse de chaque requête, hors du coffre du poste.
    expect(url).toContain(`key=${KEY}`);
    expect(url).toContain(`token=${TOKEN}`);
    expect(JSON.stringify(leaky)).toContain(TOKEN);
  });

  it('4. un seul secret par connexion : un en-tête nommé reçoit le secret tel quel, sans forme composée', () => {
    // `tokenHeader` est un nom d'en-tête, jamais un gabarit : aucun champ ne décrit `OAuth oauth_consumer_key="…", oauth_token="…"`.
    const d = parseDescriptor({ ...base, auth: ['bearer'], tokenHeader: 'X-Trello-Token' }) as RestSourceDescriptor;
    expect(Object.keys(d)).not.toContain('tokenFormat');
    expect(() => parseDescriptor({ ...base, auth: ['bearer'], tokenHeader: 'X-Trello-Token', tokenFormat: 'OAuth oauth_consumer_key="{key}", oauth_token="{token}"' })).toThrow(/Descripteur de connecteur refusé/);
  });

  // Essai ROUGE (attendu en échec) : le descripteur Trello souhaité, avec un genre d'authentification « clé et jeton »
  // dont les deux secrets restent au coffre et partent dans l'en-tête `Authorization: OAuth …` composé par l'échange.
  it.fails('ROUGE : descripteur Trello souhaité (genre « key-token », deux secrets au coffre) accepté par le contrat', () => {
    const wanted = { ...base, auth: ['key-token'] };
    expect(parseDescriptor(wanted).auth).toEqual(['key-token']);
  });
});
