/**
 * CONN-JT2, relance 1 (UC-39) : essais purs des corrections de la relecture adverse.
 * 1. Drapeau de pagination « une page pleine sans page suivante n'est pas une fin sûre » (D-JT2-2) : refus au plafond,
 *    fin juste en dessous ; sans le drapeau, comportement inchangé.
 * 3. Une seule liste des libellés d'authentification (`auth-labels.ts`), lue par la règle d'usage et par le formulaire.
 * 4. Requête JQL ajoutée : apostrophe entre guillemets doubles et « border by » admis ; `ORDER BY` et parenthèses non
 *    équilibrées toujours refusés ; motif sous le plafond de 200 caractères.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { AUTH_LABELS } from '../../src/core/connectors/auth-labels';
import { WEBDAV_AUTHS } from '../../src/core/contracts/api/connectors';
import { parseDescriptor, sourceValuesProblem, type DescriptorPagination } from '../../src/core/connectors/descriptor';
import { PROVIDED_DESCRIPTORS } from '../../src/core/connectors/descriptors/index';
import { JIRA_JQL_DESCRIPTOR, JQL_ADDED } from '../../src/core/connectors/descriptors/jira';
import { nextPage, pagingState } from '../../src/core/connectors/paging';

const read = (path: string) => readFileSync(fileURLToPath(new URL(`../../${path}`, import.meta.url)), 'utf8');
const usableSource = read('src/backend/modules/connectors/usable.ts');
const connectionFormSource = read('src/renderer/features/connectors/ConnectionForm.tsx');

const URL_1 = 'https://api.trello.test/1/boards/abc/cards';
const headers = (link?: string) => ({ get: (n: string) => (n.toLowerCase() === 'link' ? link ?? null : null) });
const step = (p: DescriptorPagination, records: number, link?: string) => nextPage(p, { url: URL_1, headers: headers(link), body: [], records }, { ...pagingState(URL_1), pages: 1 });

describe('pagination : une page pleine sans page suivante n’est pas une fin sûre (D-JT2-2)', () => {
  const flagged: DescriptorPagination = { kind: 'link-header', pageSize: 1000, fullPageIsNotEnd: true };
  const plain: DescriptorPagination = { kind: 'link-header', pageSize: 1000 };

  it('au plafond, sans page suivante : refus lisible qui cite le plafond, jamais « fin »', () => {
    expect(step(flagged, 1000)).toEqual({
      kind: 'problem',
      reason: 'La source a rendu le plafond de 1\u202f000 enregistrements sans annoncer de page suivante : la lecture est peut-être incomplète. Lecture arrêtée, rien n’est conclu ni écrit.',
    });
    expect(step(flagged, 1001).kind).toBe('problem');
  });

  it('juste en dessous du plafond : fin ordinaire ; page vide : fin', () => {
    expect(step(flagged, 999)).toEqual({ kind: 'end' });
    expect(step(flagged, 0)).toEqual({ kind: 'end' });
  });

  it('au plafond avec une page suivante annoncée : la lecture continue', () => {
    expect(step(flagged, 1000, '<https://api.trello.test/1/boards/abc/cards?page=2>; rel="next"')).toEqual({ kind: 'next', url: 'https://api.trello.test/1/boards/abc/cards?page=2' });
  });

  it('sans le drapeau (GitLab, Redmine et les autres) : une page pleine sans page suivante reste une fin', () => {
    expect(step(plain, 1000)).toEqual({ kind: 'end' });
    expect(step({ ...plain, fullPageIsNotEnd: false }, 1000)).toEqual({ kind: 'end' });
    expect(step({ kind: 'body-cursor', pageSize: 100, cursorPointer: '/nextPageToken' }, 100)).toEqual({ kind: 'end' });
  });

  it('le drapeau est porté par les trois descripteurs Trello, et par eux seuls ; les descripteurs fournis restent valides', () => {
    const withFlag = PROVIDED_DESCRIPTORS.filter((d) => d.pagination.fullPageIsNotEnd === true).map((d) => d.id).sort();
    expect(withFlag).toEqual(['trello-board-cards', 'trello-board-lists', 'trello-boards']);
    for (const d of PROVIDED_DESCRIPTORS) expect(parseDescriptor(d, { origin: 'fourni' }).id, d.id).toBe(d.id);
  });

  it('le drapeau est un booléen facultatif du descripteur : toute autre valeur est refusée', () => {
    const cards = PROVIDED_DESCRIPTORS.find((d) => d.id === 'trello-board-cards')!;
    expect(() => parseDescriptor({ ...cards, pagination: { ...cards.pagination, fullPageIsNotEnd: 'oui' } })).toThrow();
  });
});

describe('libellés d’authentification : une seule liste (CH-12)', () => {
  it('un libellé par authentification du contrat', () => {
    expect(Object.keys(AUTH_LABELS).sort()).toEqual([...WEBDAV_AUTHS].sort());
    expect(AUTH_LABELS).toEqual({
      basic: 'Identifiant et mot de passe d’application',
      bearer: 'Jeton',
      none: 'Aucune',
      'key-token': 'Clé d’API et jeton',
      // CF-FINALISATION E7-0 : genres génériques ajoutés.
      'session-key': 'Clé d’accès personnelle (session ouverte à chaque lecture)',
      oauth2: 'Connexion par la page de l’outil, dans le navigateur',
    });
  });

  it('la règle d’usage et le formulaire lisent cette liste et n’en écrivent plus aucune', () => {
    for (const [name, source] of [['usable.ts', usableSource], ['ConnectionForm.tsx', connectionFormSource]] as const) {
      expect(source, name).toMatch(/import \{[^}]*\bAUTH_LABELS\b[^}]*\} from '[^']*core\/connectors\/auth-labels'/);
      expect(source, name).not.toMatch(/mot de passe d’application’?', bearer|bearer: 'Jeton'|AUTH_NAMES/);
    }
  });
});

describe('requête JQL ajoutée au projet (JQL_ADDED)', () => {
  const problem = (requete: string) => sourceValuesProblem(JIRA_JQL_DESCRIPTOR, { descriptor: 'jira-cloud-issues-jql', version: 1, params: { projet: 'INTRA', requete } });

  it('apostrophe entre guillemets doubles, et un mot qui finit par « order » suivi de « by » : admis', () => {
    for (const ok of ['summary ~ "l\'intranet"', 'summary ~ "border by"', 'labels = border AND summary ~ "by"', 'status = "Livré" AND (labels = "d\'essai" OR labels = reorder)']) expect(problem(ok), ok).toBeNull();
  });

  it('ORDER BY (toute casse, espaces multiples, entre guillemets aussi) : refusé', () => {
    for (const ko of ['status = "Livré" ORDER BY created DESC', 'status = "Livré" order  by created', 'summary ~ "x" Order\tBy key', 'summary ~ "order by"', 'ORDER BY created']) expect(problem(ko), ko).toContain('hors de la forme attendue');
  });

  it('parenthèses non équilibrées, apostrophe ou barre oblique inverse hors guillemets, parenthèse entre guillemets : refusés', () => {
    for (const ko of ['status = "Livré") OR (project = AUTRE', '(status = "Livré"', 'summary ~ "a(" ) OR project = AUTRE OR ( summary ~ ")b"', "summary ~ 'intranet'", 'summary ~ "a\\"b"', 'summary ~ "a" \\ b', '((((status = Ouvert))))']) {
      expect(problem(ko), ko).toContain('hors de la forme attendue');
    }
  });

  it('le motif tient sous le plafond de 200 caractères et reste un descripteur valide', () => {
    expect(JQL_ADDED.length).toBeLessThanOrEqual(200);
    expect(parseDescriptor(JIRA_JQL_DESCRIPTOR).id).toBe('jira-cloud-issues-jql');
  });
});
