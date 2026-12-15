/**
 * D-347 (US-042, GLPI) : ajouts facultatifs du contrat du descripteur et forme du secret « clé d'accès personnelle ».
 * - `columns[].labels` : libellé d'une valeur codée (texte seulement) ; valeur inconnue laissée telle quelle ;
 * - `records.absentIfZero` : liste absente lue comme vide **seulement** si l'outil dit 0 ;
 * - `errorCodes` : codes et textes bornés ;
 * - pagination `Content-Range` : page plus courte que la fenêtre → motif (R4) ;
 * - `session-key.ts` : rangement, refus sans valeur, masquage de chaque partie.
 */
import { describe, expect, it } from 'vitest';
import { parseDescriptor, recordsOfPage, type RestSourceDescriptor } from '../../src/core/connectors/descriptor';
import { GLPI_DESCRIPTOR } from '../../src/core/connectors/descriptors/glpi';
import { secretsToMask } from '../../src/core/connectors/key-token';
import { nextPage, pagingState } from '../../src/core/connectors/paging';
import { packSessionKey, sessionKeyOf, sessionKeyPartsProblem, sessionTokenOf, unpackSessionKey } from '../../src/core/connectors/session-key';

const BASE: RestSourceDescriptor = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'essai',
  version: 1,
  label: 'Essai',
  family: 'Gestion de projet',
  baseUrl: { suggested: null, hint: '' },
  auth: ['bearer'],
  tokenHint: '',
  resource: { path: 'liste', params: [], query: {} },
  pagination: { kind: 'range-param', pageSize: 2 },
  records: { at: '/data', id: '/id', columns: [{ label: 'Statut', pointer: '/s', as: 'text', labels: { '1': 'Nouveau', '6': 'Clos' } }] },
  docsUrl: '',
  checkedAgainst: '',
};
const message = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as Error).message;
  }
  return '';
};

describe('libellés de valeur, liste absente, codes d’erreur', () => {
  it('valeur codée (nombre ou texte) remplacée par son libellé ; valeur inconnue gardée', () => {
    const d = parseDescriptor(BASE);
    const page = recordsOfPage(d, { data: [{ id: 1, s: 1 }, { id: 2, s: '6' }, { id: 3, s: 9 }, { id: 4 }] }, []);
    expect(page.rows).toEqual([['1', 'Nouveau'], ['2', 'Clos'], ['3', '9'], ['4', '']]);
  });

  it('libellés refusés hors d’une colonne « text », ou vides, ou trop nombreux', () => {
    expect(message(() => parseDescriptor({ ...BASE, records: { ...BASE.records, columns: [{ label: 'D', pointer: '/d', as: 'date', labels: { '1': 'x' } }] } }))).toContain('ne valent que pour une colonne « text »');
    expect(message(() => parseDescriptor({ ...BASE, records: { ...BASE.records, columns: [{ label: 'S', pointer: '/s', as: 'text', labels: {} }] } }))).toContain('De 1 à 60 libellés');
    const many = Object.fromEntries(Array.from({ length: 61 }, (_, i) => [String(i), 'x']));
    expect(message(() => parseDescriptor({ ...BASE, records: { ...BASE.records, columns: [{ label: 'S', pointer: '/s', as: 'text', labels: many }] } }))).toContain('De 1 à 60 libellés');
  });

  it('liste absente : vide seulement si le pointeur désigne le nombre 0 ; sinon refus (jamais « plus rien dans l’outil »)', () => {
    const d = parseDescriptor({ ...BASE, records: { ...BASE.records, absentIfZero: '/total' } });
    expect(recordsOfPage(d, { total: 0 }, []).rows).toEqual([]);
    for (const body of [{ total: '0' }, { total: 3 }, {}, { total: null }, ['ERROR', 'x']]) expect(() => recordsOfPage(d, body, []), JSON.stringify(body)).toThrow(/aucune liste/);
    expect(() => recordsOfPage(parseDescriptor(BASE), { total: 0 }, [])).toThrow(/aucune liste/);
  });

  it('codes d’erreur : majuscules seulement, texte sur une ligne, 40 au plus', () => {
    expect(parseDescriptor({ ...BASE, errorCodes: { pointer: '/0', messages: { ERROR_X: 'Texte.' } } }).errorCodes).toEqual({ pointer: '/0', messages: { ERROR_X: 'Texte.' } });
    expect(message(() => parseDescriptor({ ...BASE, errorCodes: { pointer: '/0', messages: { 'error-x': 'Texte.' } } }))).toContain('errorCodes.messages.error-x');
    expect(message(() => parseDescriptor({ ...BASE, errorCodes: { pointer: '/0', messages: { ERROR_X: 'a\nb' } } }))).toContain('une seule ligne');
  });

  it('page plus courte que la fenêtre demandée : motif, jamais un saut', () => {
    const d = parseDescriptor({ ...BASE, pagination: { kind: 'range-param', pageSize: 50 } });
    const headers = (cr: string) => ({ get: (n: string) => (n === 'content-range' ? cr : null) });
    const url = 'https://outil.test/liste?range=0-49';
    expect(nextPage(d.pagination, { url, headers: headers('0-49/120'), body: {}, records: 49 }, pagingState(url))).toMatchObject({ kind: 'problem', reason: expect.stringContaining('moins d’enregistrements') });
    expect(nextPage(d.pagination, { url, headers: headers('0-49/120'), body: {}, records: 50 }, pagingState(url))).toEqual({ kind: 'next', url: 'https://outil.test/liste?range=50-99' });
    // Dernière page complète (20 sur 20 restants) : fin.
    const last = 'https://outil.test/liste?range=100-149';
    expect(nextPage(d.pagination, { url: last, headers: headers('100-119/120'), body: {}, records: 20 }, pagingState(last))).toEqual({ kind: 'end' });
    expect(nextPage(d.pagination, { url: last, headers: headers('100-119/120'), body: {}, records: 19 }, pagingState(last)).kind).toBe('problem');
  });

  it('le descripteur GLPI est un descripteur fourni valide, à session, sans jeton dans une adresse', () => {
    expect(parseDescriptor(GLPI_DESCRIPTOR, { origin: 'fourni' })).toEqual(GLPI_DESCRIPTOR);
    expect(GLPI_DESCRIPTOR.auth).toEqual(['session-key']);
    expect(JSON.stringify(GLPI_DESCRIPTOR.resource)).not.toMatch(/token|session/i);
  });
});

describe('secret « clé d’accès personnelle »', () => {
  it('rangé en une valeur ; relu ; autre forme → null', () => {
    expect(unpackSessionKey(packSessionKey('cle-1234', null))).toEqual({ key: 'cle-1234', appToken: null });
    expect(unpackSessionKey(packSessionKey('cle-1234', 'appli-99'))).toEqual({ key: 'cle-1234', appToken: 'appli-99' });
    for (const v of [null, 'cle-simple', '{"form":"project-os/key-token","v":1,"apiKey":"a","token":"b"}', '{"form":"project-os/session-key","v":2,"key":"x"}', '{"form":"project-os/session-key","v":1,"key":"x","appToken":5}']) expect(unpackSessionKey(v)).toBeNull();
  });

  it('refus sans jamais citer la valeur', () => {
    expect(sessionKeyPartsProblem('abc', null)).toContain('moins de 4 caractères');
    expect(sessionKeyPartsProblem('cle 1234', null)).toContain('ne peut pas être envoyé');
    expect(sessionKeyPartsProblem('cle-1234', 'é-appli')).toContain('Le jeton d’application');
    expect(sessionKeyPartsProblem('cle-1234', null)).toBeNull();
    expect(message(() => sessionKeyOf(null))).toContain('Aucune clé d’accès');
    const wrong = message(() => sessionKeyOf('valeur-SECRETE-brute'));
    expect(wrong).toContain('n’a pas la forme « clé d’accès personnelle »');
    expect(wrong).not.toContain('valeur-SECRETE-brute');
  });

  it('masquage : chaque partie, jamais la valeur rangée entière', () => {
    expect(secretsToMask(packSessionKey('cle-1234', 'appli-99'))).toEqual(['cle-1234', 'appli-99']);
    expect(secretsToMask(packSessionKey('cle-1234', null))).toEqual(['cle-1234']);
  });

  it('jeton de session : 8 à 1 024 caractères ASCII visibles, sinon refusé', () => {
    expect(sessionTokenOf('abcdefgh')).toBe('abcdefgh');
    expect(sessionTokenOf('b'.repeat(400))).toBe('b'.repeat(400));
    for (const v of ['court', 'a'.repeat(1025), 'abc defgh', 'abcdéfgh', 12345678, null, undefined, {}]) expect(sessionTokenOf(v)).toBeNull();
  });
});
