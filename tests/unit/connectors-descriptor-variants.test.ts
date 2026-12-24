/**
 * Contrat du descripteur pour une lecture à deux voies (CF-FINALISATION, tranche E7-0 ; note
 * `docs/conception/glpi-lecture-2026-12-05.md` § 4 et § 5 ; corrections 9 à 13 de la relecture ; D-284, D-285).
 *
 * Essais rouges d'abord, un ou plusieurs par règle :
 * - noms d'authentification **génériques**, identiques dans `WEBDAV_AUTHS` et l'énumération du descripteur, un libellé
 *   chacun (correction 10) ;
 * - bloc `session` (ouverture, en-tête du jeton rendu, fermeture) et bloc `oauth` (code d'autorisation seul), réservés
 *   aux descripteurs fournis avec l'application (correction 13), chemins relatifs sous la racine saisie, jamais
 *   `oauth` en http, jamais l'octroi par mot de passe ;
 * - genres de pagination `range-param` et `start-limit` (`Content-Range`, 206, faits corrigés de la relecture) ;
 * - `variants` résolues par une **fonction pure** en un descripteur plat validé par le schéma (correction 9), colonnes
 *   communes ;
 * - règle d'usage : authentification offerte par la variante, cohérente, « aucune » refusée pour une variante à session
 *   ou OAuth, genres pas encore traités par le moteur refusés (correction 11) ;
 * - descripteurs existants inchangés.
 *
 * Aucun serveur, aucun réseau : contrat seulement (aucun moteur, aucun descripteur d'outil dans cette tranche).
 */
import { describe, expect, it } from 'vitest';
import { WEBDAV_AUTHS, remoteConfigSchema } from '../../src/core/contracts/api/connectors';
import { CONNECTOR_MAX_ROWS } from '../../src/core/contracts/api/connectors';
import { AUTH_LABELS } from '../../src/core/connectors/auth-labels';
import {
  DESCRIPTOR_AUTHS,
  accessUrl,
  parseDescriptor,
  restSourceDescriptorSchema,
  type RestSourceDescriptor,
} from '../../src/core/connectors/descriptor';
import {
  descriptorForSource,
  parseVariantDescriptor,
  resolveVariant,
  type VariantSourceDescriptor,
} from '../../src/core/connectors/descriptor-variants';
import { PROVIDED_DESCRIPTORS } from '../../src/core/connectors/descriptors/index';
import { MAX_PAGES, acceptsPartialContent, firstPageUrl, nextPage, pagingState, parseContentRange, type PageStep } from '../../src/core/connectors/paging';
import { usageProblem, type UsageContext } from '../../src/backend/modules/connectors/usable';
import type { AvailableDescriptor } from '../../src/backend/modules/connectors/descriptor-source';

const message = (f: () => unknown): string => {
  try {
    f();
  } catch (e) {
    return (e as Error).message;
  }
  return '(accepté)';
};
const details = (f: () => unknown): string => {
  try {
    f();
  } catch (e) {
    const d = (e as { details?: { message: string }[] }).details ?? [];
    return d.map((x) => x.message).join(' | ');
  }
  return '(accepté)';
};
const FOURNI = { origin: 'fourni' } as const;

const COLUMNS_V2 = [
  { label: 'Titre', pointer: '/name', as: 'text' },
  { label: 'Statut', pointer: '/status/id', as: 'text' },
  { label: 'Ouvert le', pointer: '/date_creation', as: 'date' },
] as const;
const COLUMNS_HIST = [
  { label: 'Titre', pointer: '/name', as: 'text' },
  { label: 'Statut', pointer: '/status', as: 'text' },
  { label: 'Ouvert le', pointer: '/date', as: 'date' },
] as const;

/** Descripteur plat ordinaire (jeton), comme ceux d'aujourd'hui. */
const FLAT: RestSourceDescriptor = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'essai-plat',
  version: 1,
  label: 'Essai plat',
  family: 'Gestion de projet',
  baseUrl: { suggested: null, hint: 'Adresse' },
  auth: ['bearer'],
  tokenHint: 'Jeton',
  resource: { path: 'api/items', params: [], query: {} },
  pagination: { kind: 'link-header', pageSize: 100 },
  records: { at: '', id: '/id', columns: [{ label: 'Titre', pointer: '/title', as: 'text' }] },
  docsUrl: 'https://outil.exemple.test/docs',
  checkedAgainst: 'essai',
};

const SESSION = {
  open: { path: 'apirest.php/initSession/', scheme: 'user_token' },
  token: { pointer: '/session_token', header: 'Session-Token' },
  appTokenHeader: 'App-Token',
  close: { path: 'apirest.php/killSession/' },
} as const;

const OAUTH = {
  grant: 'authorization-code',
  authorizePath: 'api.php/authorize',
  tokenPath: 'api.php/token',
  scopes: ['api'],
  redirectPath: '/project-os-retour',
  clientAuth: 'secret-in-body',
} as const;

/** Descripteur plat à session (voie « historique » une fois résolue). */
const FLAT_SESSION = {
  ...FLAT,
  id: 'essai-session',
  auth: ['session-key'],
  resource: { path: 'apirest.php/Ticket/', params: [], query: { sort: 'id', order: 'ASC' } },
  pagination: { kind: 'range-param', pageSize: 100 },
  records: { at: '', id: '/id', columns: [...COLUMNS_HIST] },
  session: SESSION,
} as unknown as RestSourceDescriptor;

/** Descripteur plat à OAuth (voie « v2 » une fois résolue). */
const FLAT_OAUTH = {
  ...FLAT,
  id: 'essai-oauth',
  auth: ['oauth2'],
  resource: { path: 'api.php/v2/Assistance/Ticket', params: [], query: { sort: 'id:asc' } },
  pagination: { kind: 'start-limit', pageSize: 100 },
  records: { at: '', id: '/id', columns: [...COLUMNS_V2] },
  oauth: OAUTH,
} as unknown as RestSourceDescriptor;

/** Descripteur à deux voies. */
const VARIANTS = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'essai-voies',
  version: 1,
  label: 'Essai à deux voies',
  family: 'Gestion de projet',
  baseUrl: { suggested: null, hint: 'Adresse de l’outil, celle du navigateur' },
  docsUrl: 'https://outil.exemple.test/docs',
  checkedAgainst: 'essai',
  variants: {
    v2: {
      label: 'Connexion par la page de l’outil',
      auth: ['oauth2'],
      tokenHint: 'Identifiant et secret du client',
      resource: { path: 'api.php/v2/Assistance/Ticket', params: [], query: { sort: 'id:asc' } },
      pagination: { kind: 'start-limit', pageSize: 100 },
      records: { at: '', id: '/id', columns: [...COLUMNS_V2] },
      oauth: OAUTH,
    },
    historique: {
      label: 'Clé d’accès personnelle',
      auth: ['session-key'],
      tokenHint: 'Clé d’accès distant',
      resource: { path: 'apirest.php/Ticket/', params: [], query: { sort: 'id', order: 'ASC' } },
      pagination: { kind: 'range-param', pageSize: 100 },
      records: { at: '', id: '/id', columns: [...COLUMNS_HIST] },
      session: SESSION,
    },
  },
} as const;
const clone = (v: unknown): any => JSON.parse(JSON.stringify(v));

describe('noms d’authentification génériques (correction 10)', () => {
  it('`WEBDAV_AUTHS` : les quatre genres existants inchangés, puis « session-key » et « oauth2 »', () => {
    expect([...WEBDAV_AUTHS]).toEqual(['none', 'basic', 'bearer', 'key-token', 'session-key', 'oauth2']);
  });

  it('l’énumération du descripteur est `WEBDAV_AUTHS` sans « none », même ordre', () => {
    expect([...DESCRIPTOR_AUTHS]).toEqual(WEBDAV_AUTHS.filter((a) => a !== 'none'));
    for (const a of DESCRIPTOR_AUTHS) expect(restSourceDescriptorSchema.shape.auth.element.options).toContain(a);
    expect(restSourceDescriptorSchema.shape.auth.element.options.length).toBe(DESCRIPTOR_AUTHS.length);
  });

  it('aucun nom d’outil dans les noms d’authentification', () => {
    for (const a of WEBDAV_AUTHS) expect(a).not.toMatch(/glpi|redmine|gitlab|jira|github|trello|microsoft|openproject|azure/i);
  });

  it('un libellé par genre, libellés distincts', () => {
    expect(Object.keys(AUTH_LABELS).sort()).toEqual([...WEBDAV_AUTHS].sort());
    expect(AUTH_LABELS['session-key']).toBe('Clé d’accès personnelle (session ouverte à chaque lecture)');
    expect(AUTH_LABELS.oauth2).toBe('Connexion par la page de l’outil, dans le navigateur');
    expect(new Set(Object.values(AUTH_LABELS)).size).toBe(WEBDAV_AUTHS.length);
  });
});

describe('bloc `session` (voie historique)', () => {
  it('accepté pour un descripteur fourni avec l’application', () => {
    const d = parseDescriptor(FLAT_SESSION, FOURNI);
    expect(d.session).toEqual(SESSION);
    expect(d.auth).toEqual(['session-key']);
  });

  it('refusé sans l’origin « fourni » (descripteur de l’espace, ou origine inconnue)', () => {
    expect(message(() => parseDescriptor(FLAT_SESSION))).toContain('réservé aux connecteurs fournis avec l’application');
    expect(restSourceDescriptorSchema.safeParse(FLAT_SESSION).success).toBe(false);
  });

  it('« session-key » ⇔ bloc `session` ; un seul genre d’authentification avec une session', () => {
    expect(message(() => parseDescriptor({ ...FLAT, auth: ['session-key'] }, FOURNI))).toContain('« session-key » suppose un bloc « session »');
    expect(message(() => parseDescriptor({ ...FLAT_SESSION, auth: ['bearer'] }, FOURNI))).toContain('Un bloc « session » suppose l’authentification « session-key » seule');
    expect(message(() => parseDescriptor({ ...FLAT_SESSION, auth: ['session-key', 'bearer'] }, FOURNI))).toContain('« session-key » seule');
  });

  it('chemins relatifs, sous la racine saisie : ni « :// », ni « .. », ni « : », ni « / » en tête, ni requête', () => {
    for (const path of ['https://ailleurs.test/initSession', '//ailleurs.test/x', '../x', 'a/../../x', 'javascript:alert(1)', 'a:b/x', '/apirest.php/initSession', 'x?y=1', 'x#y', 'a b', 'a\\b', '%2e%2e/x', '']) {
      expect(message(() => parseDescriptor({ ...FLAT_SESSION, session: { ...SESSION, open: { ...SESSION.open, path } } }, FOURNI)), path).toMatch(/refusé : session\.open\.path/);
      expect(message(() => parseDescriptor({ ...FLAT_SESSION, session: { ...SESSION, close: { path } } }, FOURNI)), path).toMatch(/refusé : session\.close\.path/);
    }
  });

  it('ouverture : seul le schéma « user_token » est permis (jamais Basic avec un mot de passe)', () => {
    for (const scheme of ['Basic', 'Bearer', 'basic', 'user_token password', '']) {
      expect(message(() => parseDescriptor({ ...FLAT_SESSION, session: { ...SESSION, open: { ...SESSION.open, scheme } } }, FOURNI)), scheme).toMatch(/refusé : session\.open\.scheme/);
    }
  });

  it('fermeture obligatoire', () => {
    const { close: _close, ...without } = SESSION;
    expect(message(() => parseDescriptor({ ...FLAT_SESSION, session: without }, FOURNI))).toMatch(/refusé : session\.close/);
  });

  it('en-tête du jeton rendu et en-tête du jeton d’application : jamais un en-tête interdit ou de contrôle, jamais le même, jamais un en-tête fixe', () => {
    for (const header of ['Authorization', 'cookie', 'Host', 'Proxy-Authorization', 'Content-Type', 'Accept', 'User-Agent']) {
      expect(message(() => parseDescriptor({ ...FLAT_SESSION, session: { ...SESSION, token: { ...SESSION.token, header } } }, FOURNI)), header).toContain('session.token.header');
      expect(message(() => parseDescriptor({ ...FLAT_SESSION, session: { ...SESSION, appTokenHeader: header } }, FOURNI)), header).toContain('session.appTokenHeader');
    }
    expect(message(() => parseDescriptor({ ...FLAT_SESSION, session: { ...SESSION, appTokenHeader: 'session-token' } }, FOURNI))).toContain('session.appTokenHeader');
    expect(message(() => parseDescriptor({ ...FLAT_SESSION, headers: { 'Session-Token': 'x' } }, FOURNI))).toContain('session.token.header');
    expect(message(() => parseDescriptor({ ...FLAT_SESSION, headers: { 'App-Token': 'x' } }, FOURNI))).toContain('session.appTokenHeader');
    expect(message(() => parseDescriptor({ ...FLAT_SESSION, session: { ...SESSION, token: { ...SESSION.token, header: 'Session Token' } } }, FOURNI))).toContain('session.token.header');
    const { appTokenHeader: _a, ...noApp } = SESSION;
    expect(parseDescriptor({ ...FLAT_SESSION, session: noApp }, FOURNI).session?.appTokenHeader).toBeUndefined();
  });

  it('pointeur du jeton rendu : RFC 6901 borné', () => {
    expect(message(() => parseDescriptor({ ...FLAT_SESSION, session: { ...SESSION, token: { ...SESSION.token, pointer: 'session_token' } } }, FOURNI))).toContain('session.token.pointer');
  });

  it('clés inconnues refusées dans le bloc', () => {
    expect(message(() => parseDescriptor({ ...FLAT_SESSION, session: { ...SESSION, password: 'x' } }, FOURNI))).toMatch(/refusé : session/);
  });
});

describe('bloc `oauth` (voie v2 ; D-285 : code d’autorisation seul)', () => {
  it('accepté pour un descripteur fourni avec l’application', () => {
    expect(parseDescriptor(FLAT_OAUTH, FOURNI).oauth).toEqual(OAUTH);
  });

  it('refusé sans l’origine « fourni »', () => {
    expect(message(() => parseDescriptor(FLAT_OAUTH))).toContain('réservé aux connecteurs fournis avec l’application');
  });

  it('octroi par mot de passe interdit, et tout autre octroi', () => {
    for (const grant of ['password', 'client_credentials', 'implicit', 'refresh_token', 'Authorization-Code']) {
      const m = message(() => parseDescriptor({ ...FLAT_OAUTH, oauth: { ...OAUTH, grant } }, FOURNI));
      expect(m, grant).toContain('oauth.grant');
      expect(m, grant).toContain('octroi par mot de passe');
    }
  });

  it('« oauth2 » ⇔ bloc `oauth` ; « oauth2 » seul ; jamais avec une session', () => {
    // Attente historique (CONN-JT2) gardée : sans bloc, « oauth2 » reste non traité.
    expect(message(() => parseDescriptor({ ...FLAT, auth: ['oauth2'] }, FOURNI))).toContain('« oauth2 » n’est pas encore traitée');
    expect(message(() => parseDescriptor({ ...FLAT_OAUTH, auth: ['bearer'] }, FOURNI))).toContain('Un bloc « oauth » suppose l’authentification « oauth2 » seule');
    expect(message(() => parseDescriptor({ ...FLAT_OAUTH, auth: ['oauth2', 'bearer'] }, FOURNI))).toContain('« oauth2 » seule');
    expect(details(() => parseDescriptor({ ...FLAT_OAUTH, session: SESSION }, FOURNI))).toContain('Un descripteur porte un bloc « session » ou un bloc « oauth », jamais les deux');
  });

  it('jamais en http : adresse suggérée en https seulement', () => {
    expect(message(() => parseDescriptor({ ...FLAT_OAUTH, baseUrl: { suggested: 'http://outil.exemple.test/', hint: 'x' } }, FOURNI))).toContain('baseUrl.suggested');
    expect(parseDescriptor({ ...FLAT_OAUTH, baseUrl: { suggested: 'https://outil.exemple.test/', hint: 'x' } }, FOURNI).baseUrl.suggested).toBe('https://outil.exemple.test/');
  });

  it('points d’autorisation et de jetons : chemins relatifs sous la racine', () => {
    for (const path of ['https://idp.ailleurs.test/token', '//idp.ailleurs.test/token', '../token', '/api.php/token', 'x:y', 'api.php/token?client_secret=x']) {
      expect(message(() => parseDescriptor({ ...FLAT_OAUTH, oauth: { ...OAUTH, tokenPath: path } }, FOURNI)), path).toContain('oauth.tokenPath');
      expect(message(() => parseDescriptor({ ...FLAT_OAUTH, oauth: { ...OAUTH, authorizePath: path } }, FOURNI)), path).toContain('oauth.authorizePath');
    }
  });

  it('portées, chemin de retour et authentification du client bornés', () => {
    expect(message(() => parseDescriptor({ ...FLAT_OAUTH, oauth: { ...OAUTH, scopes: [] } }, FOURNI))).toContain('oauth.scopes');
    expect(message(() => parseDescriptor({ ...FLAT_OAUTH, oauth: { ...OAUTH, scopes: ['api offline'] } }, FOURNI))).toContain('oauth.scopes');
    for (const redirectPath of ['project-os', '//ailleurs.test/x', '/..', '/a?b', 'http://127.0.0.1/x', '/a/../b']) {
      expect(message(() => parseDescriptor({ ...FLAT_OAUTH, oauth: { ...OAUTH, redirectPath } }, FOURNI)), redirectPath).toContain('oauth.redirectPath');
    }
    expect(message(() => parseDescriptor({ ...FLAT_OAUTH, oauth: { ...OAUTH, clientAuth: 'secret-in-url' } }, FOURNI))).toContain('oauth.clientAuth');
    expect(message(() => parseDescriptor({ ...FLAT_OAUTH, oauth: { ...OAUTH, clientSecret: 'x' } }, FOURNI))).toMatch(/refusé : oauth/);
  });
});

describe('`accessUrl` : toute adresse reste sous l’origine et le chemin de base saisis', () => {
  it('chemin résolu sous la racine, chemin de base conservé', () => {
    expect(accessUrl('https://intranet.exemple.test/outil', 'apirest.php/initSession/')).toBe('https://intranet.exemple.test/outil/apirest.php/initSession/');
    expect(accessUrl('https://intranet.exemple.test/outil/', 'api.php/token')).toBe('https://intranet.exemple.test/outil/api.php/token');
    expect(accessUrl('https://outil.exemple.test', 'api.php/token')).toBe('https://outil.exemple.test/api.php/token');
  });

  it('refuse tout chemin qui sortirait de la racine ou changerait d’origine', () => {
    for (const path of ['https://ailleurs.test/x', '//ailleurs.test/x', '../x', 'a/../../x', '/x', 'x:y', '%2e%2e/x', 'a/%2E%2E/x', 'x?y', '']) {
      expect(message(() => accessUrl('https://intranet.exemple.test/outil/', path)), path).toContain('Adresse refusée');
    }
  });

  it('adresse saisie avec requête, fragment ou identifiants : refus ; adresse illisible : refus', () => {
    for (const base of ['https://intranet.exemple.test/outil?x=1', 'https://intranet.exemple.test/outil#x', 'https://moi:secret@intranet.exemple.test/outil/']) {
      expect(message(() => accessUrl(base, 'api.php/token')), base).toContain('Adresse refusée');
    }
    expect(message(() => accessUrl('pas une adresse', 'api.php/token'))).toContain('illisible');
  });
});

describe('pagination `range-param` et `start-limit` (Content-Range, 206)', () => {
  const RANGE = { kind: 'range-param', pageSize: 100 } as const;
  const START = { kind: 'start-limit', pageSize: 100 } as const;
  const H = (h: Record<string, string> = {}) => ({ get: (n: string) => h[n.toLowerCase()] ?? null });
  const BASE = 'https://outil.exemple.test/glpi/apirest.php/Ticket/?sort=id&order=ASC';

  it('acceptés par le schéma ; refusés avec un paramètre de pagination dans la requête ou un champ d’un autre genre', () => {
    expect(parseDescriptor({ ...FLAT, pagination: RANGE }).pagination.kind).toBe('range-param');
    expect(parseDescriptor({ ...FLAT, pagination: START }).pagination.kind).toBe('start-limit');
    expect(message(() => parseDescriptor({ ...FLAT, pagination: RANGE, resource: { ...FLAT.resource, query: { range: '0-10' } } }))).toContain('resource.query');
    expect(message(() => parseDescriptor({ ...FLAT, pagination: START, resource: { ...FLAT.resource, query: { Limit: '5' } } }))).toContain('resource.query');
    expect(message(() => parseDescriptor({ ...FLAT, pagination: START, resource: { ...FLAT.resource, query: { start: '5' } } }))).toContain('resource.query');
    for (const extra of [{ totalPointer: '/t' }, { offsetParam: 'o' }, { cursorParam: 'c' }, { cursorPointer: '/c' }, { nextLinkPointer: '/n' }, { fullPageIsNotEnd: true }]) {
      expect(message(() => parseDescriptor({ ...FLAT, pagination: { ...RANGE, ...extra } })), JSON.stringify(extra)).toContain('pagination');
    }
  });

  it('206 accepté pour ces deux genres seulement', () => {
    expect(acceptsPartialContent(RANGE)).toBe(true);
    expect(acceptsPartialContent(START)).toBe(true);
    for (const kind of ['link-header', 'next-page-header', 'offset-total', 'body-cursor', 'odata-next-link'] as const) expect(acceptsPartialContent({ kind, pageSize: 10 })).toBe(false);
  });

  it('première page : fenêtre toujours envoyée (sinon la préférence de la personne s’applique) ; autres genres inchangés', () => {
    expect(new URL(firstPageUrl(RANGE, BASE)).searchParams.get('range')).toBe('0-99');
    const s = new URL(firstPageUrl(START, BASE));
    expect([s.searchParams.get('start'), s.searchParams.get('limit')]).toEqual(['0', '100']);
    expect(firstPageUrl({ kind: 'link-header', pageSize: 10 }, BASE)).toBe(BASE);
  });

  it('`Content-Range` lu strictement', () => {
    expect(parseContentRange('0-99/250')).toEqual({ start: 0, end: 99, total: 250 });
    expect(parseContentRange(' 100-199/250 ')).toEqual({ start: 100, end: 199, total: 250 });
    expect(parseContentRange('0-99/99')).toEqual({ start: 0, end: 99, total: 99 });
    expect(parseContentRange('0--1/0')).toEqual({ start: 0, end: -1, total: 0 });
    for (const h of [null, '', 'abc', '0-99', '0-99/', '-1-5/10', '5-1/10', '0-99/abc', 'items 0-99/250', '0-99/*', '1e3-2/5', '0-99/250/1', '00000000000000000-1/2']) expect(parseContentRange(h), String(h)).toBeNull();
  });

  /** Lecture jouée contre un serveur en mémoire de `total` enregistrements. */
  function drive(p: typeof RANGE | typeof START, total: number, header: (start: number, n: number) => string | null = (s, n) => `${s}-${s + n - 1}/${total}`) {
    const first = firstPageUrl(p, BASE);
    const state = pagingState(first);
    const starts: number[] = [];
    let url = first;
    let last: PageStep;
    for (;;) {
      const u = new URL(url);
      const start = p.kind === 'range-param' ? Number(u.searchParams.get('range')!.split('-')[0]) : Number(u.searchParams.get('start'));
      starts.push(start);
      const n = Math.max(0, Math.min(p.pageSize, total - start));
      state.pages++;
      const h = header(start, n);
      last = nextPage(p, { url, headers: H(h === null ? {} : { 'content-range': h }), body: [], records: n }, state);
      if (last.kind !== 'next') break;
      url = last.url;
      if (starts.length > MAX_PAGES + 5) throw new Error('boucle sans fin');
    }
    return { starts, last };
  }

  it('trois pages, fin exacte ; jamais un début au-delà du total', () => {
    expect(drive(RANGE, 250)).toEqual({ starts: [0, 100, 200], last: { kind: 'end' } });
    expect(drive(START, 250)).toEqual({ starts: [0, 100, 200], last: { kind: 'end' } });
    expect(drive(RANGE, 200)).toEqual({ starts: [0, 100], last: { kind: 'end' } });
  });

  it('`range` de la page suivante : début et fin de la fenêtre ; `start-limit` : début et limite', () => {
    const s: PageStep = nextPage(RANGE, { url: firstPageUrl(RANGE, BASE), headers: H({ 'content-range': '0-99/250' }), body: [], records: 100 }, pagingState(firstPageUrl(RANGE, BASE)));
    expect(s.kind === 'next' && new URL(s.url).searchParams.get('range')).toBe('100-199');
    const t: PageStep = nextPage(START, { url: firstPageUrl(START, BASE), headers: H({ 'content-range': '0-99/250' }), body: [], records: 100 }, pagingState(firstPageUrl(START, BASE)));
    expect(t.kind === 'next' && [new URL(t.url).searchParams.get('start'), new URL(t.url).searchParams.get('limit')]).toEqual(['100', '100']);
  });

  it('v2 : fin calculée sur la limite (« 0-99/99 » lisible) ; 206 sur la dernière page sans suite', () => {
    expect(drive(START, 99, (s) => `${s}-${s + 99}/99`)).toEqual({ starts: [0], last: { kind: 'end' } });
    expect(drive(START, 150, (s) => `${s}-${s + 99}/150`)).toEqual({ starts: [0, 100], last: { kind: 'end' } });
  });

  it('page vide : fin, en-tête absent ou « 0--1/0 »', () => {
    expect(drive(RANGE, 0, () => null).last).toEqual({ kind: 'end' });
    expect(drive(RANGE, 0, () => '0--1/0').last).toEqual({ kind: 'end' });
  });

  it('en-tête illisible, absent ou incohérent avec des enregistrements : motif, jamais « fin »', () => {
    for (const h of [null, 'abc', '0--1/0', '5-104/250', '300-399/250']) {
      const r = drive(RANGE, 250, (s, n) => (s === 0 ? h : `${s}-${s + n - 1}/250`));
      expect(r.last.kind, String(h)).toBe('problem');
      expect(r.starts).toEqual([0]);
    }
  });

  it('fenêtre de la page lue illisible (adresse sans `range` ni `start`) : motif', () => {
    const s = nextPage(RANGE, { url: BASE, headers: H({ 'content-range': '0-99/250' }), body: [], records: 100 }, pagingState(BASE));
    expect(s.kind === 'problem' && s.reason).toContain('Fenêtre de la page lue illisible');
    const t = nextPage(START, { url: `${BASE}&start=x`, headers: H({ 'content-range': '0-99/250' }), body: [], records: 100 }, pagingState(BASE));
    expect(t.kind === 'problem' && t.reason).toContain('Fenêtre de la page lue illisible');
  });

  it(`total annoncé au-delà de ${CONNECTOR_MAX_ROWS} lignes : refus dès la première page`, () => {
    const r = drive(RANGE, CONNECTOR_MAX_ROWS + 1);
    expect(r.starts).toEqual([0]);
    expect(r.last.kind).toBe('problem');
    expect(r.last.kind === 'problem' && r.last.reason).toMatch(/5\s?000/u);
    expect(drive(RANGE, CONNECTOR_MAX_ROWS).starts.length).toBe(MAX_PAGES);
  });

  it('borne de pages et anti-rebouclage inchangés', () => {
    const small = { kind: 'range-param', pageSize: 1 } as const;
    const r = drive(small as never, 60);
    expect(r.starts.length).toBe(MAX_PAGES);
    expect(r.last.kind).toBe('problem');
  });
});

describe('variantes résolues par une fonction pure (correction 9)', () => {
  it('descripteur à deux voies accepté (fourni) ; chaque voie résolue en un descripteur plat valide', () => {
    const d = parseVariantDescriptor(VARIANTS, FOURNI);
    for (const key of ['v2', 'historique'] as const) {
      const flat = resolveVariant(d, key, FOURNI);
      expect(parseDescriptor(flat, FOURNI)).toEqual(flat);
      expect(flat.id).toBe('essai-voies');
      expect(flat.version).toBe(1);
      expect(flat.label).toBe('Essai à deux voies');
      expect(flat).not.toHaveProperty('variants');
      expect(flat.records.columns.map((c) => c.label)).toEqual(['Titre', 'Statut', 'Ouvert le']);
    }
    expect(resolveVariant(d, 'v2', FOURNI).oauth).toEqual(OAUTH);
    expect(resolveVariant(d, 'v2', FOURNI).session).toBeUndefined();
    expect(resolveVariant(d, 'historique', FOURNI).session).toEqual(SESSION);
    expect(resolveVariant(d, 'historique', FOURNI).records.columns[1]!.pointer).toBe('/status');
  });

  it('pure : entrée intacte (gelée), même résultat à chaque appel, résultat indépendant de l’entrée', () => {
    const frozen = clone(VARIANTS);
    const deepFreeze = (o: unknown): unknown => {
      if (o && typeof o === 'object') {
        for (const v of Object.values(o)) deepFreeze(v);
        Object.freeze(o);
      }
      return o;
    };
    deepFreeze(frozen);
    const d = frozen as unknown as VariantSourceDescriptor;
    const a = resolveVariant(d, 'historique', FOURNI);
    const b = resolveVariant(d, 'historique', FOURNI);
    expect(a).toEqual(b);
    expect(a).not.toBe(b);
    expect(frozen).toEqual(VARIANTS);
    (a.records.columns as { label: string }[]).push({ label: 'x' });
    expect(resolveVariant(d, 'historique', FOURNI).records.columns.length).toBe(3);
  });

  it('voie inconnue : refus lisible', () => {
    const d = parseVariantDescriptor(VARIANTS, FOURNI);
    expect(message(() => resolveVariant(d, 'v3', FOURNI))).toContain('Voie « v3 » inconnue');
    expect(message(() => resolveVariant(d, '__proto__', FOURNI))).toContain('inconnue');
    expect(message(() => resolveVariant(d, 'toString', FOURNI))).toContain('inconnue');
  });

  it('blocs `session`/`oauth` d’une voie : refusés sans l’origine « fourni », à la lecture comme à la résolution', () => {
    expect(message(() => parseVariantDescriptor(VARIANTS))).toContain('réservé aux connecteurs fournis avec l’application');
    const d = parseVariantDescriptor(VARIANTS, FOURNI);
    expect(message(() => resolveVariant(d, 'v2'))).toContain('réservé aux connecteurs fournis avec l’application');
  });

  it('une voie invalide est refusée avec son chemin', () => {
    const bad = clone(VARIANTS) as { variants: { historique: { session: { open: { path: string } } } } };
    bad.variants.historique.session.open.path = '../ailleurs';
    expect(message(() => parseVariantDescriptor(bad, FOURNI))).toMatch(/variants\.historique\.session\.open\.path/);
    const pw = clone(VARIANTS) as { variants: { v2: { oauth: { grant: string } } } };
    pw.variants.v2.oauth.grant = 'password';
    expect(message(() => parseVariantDescriptor(pw, FOURNI))).toMatch(/variants\.v2\.oauth\.grant/);
  });

  it('colonnes communes : même liste, même ordre, mêmes genres (les pointeurs diffèrent)', () => {
    const renamed = clone(VARIANTS) as { variants: { historique: { records: { columns: { label: string; as: string }[] } } } };
    renamed.variants.historique.records.columns[1]!.label = 'État';
    expect(message(() => parseVariantDescriptor(renamed, FOURNI))).toContain('mêmes colonnes');
    const swapped = clone(VARIANTS) as { variants: { historique: { records: { columns: unknown[] } } } };
    swapped.variants.historique.records.columns.reverse();
    expect(message(() => parseVariantDescriptor(swapped, FOURNI))).toContain('mêmes colonnes');
    const kind = clone(VARIANTS) as { variants: { historique: { records: { columns: { as: string }[] } } } };
    kind.variants.historique.records.columns[2]!.as = 'datetime';
    expect(message(() => parseVariantDescriptor(kind, FOURNI))).toContain('mêmes colonnes');
    const fewer = clone(VARIANTS) as { variants: { historique: { records: { columns: unknown[] } } } };
    fewer.variants.historique.records.columns.pop();
    expect(message(() => parseVariantDescriptor(fewer, FOURNI))).toContain('mêmes colonnes');
  });

  it('deux voies exactement ; clés de voie bornées ; libellé de voie obligatoire ; clés inconnues refusées', () => {
    const one = clone(VARIANTS) as { variants: Record<string, unknown> };
    delete one.variants.v2;
    expect(message(() => parseVariantDescriptor(one, FOURNI))).toContain('variants');
    const three = clone(VARIANTS) as { variants: Record<string, unknown> };
    three.variants.v3 = three.variants.v2;
    expect(message(() => parseVariantDescriptor(three, FOURNI))).toContain('variants');
    const badKey = clone(VARIANTS) as { variants: Record<string, unknown> };
    badKey.variants['V 2'] = badKey.variants.v2;
    delete badKey.variants.v2;
    expect(message(() => parseVariantDescriptor(badKey, FOURNI))).toContain('variants');
    const noLabel = clone(VARIANTS) as { variants: { v2: { label?: string } } };
    delete noLabel.variants.v2.label;
    expect(message(() => parseVariantDescriptor(noLabel, FOURNI))).toContain('variants.v2.label');
    expect(message(() => parseVariantDescriptor({ ...clone(VARIANTS), auth: ['bearer'] }, FOURNI))).toMatch(/refusé/);
    expect(message(() => parseVariantDescriptor({ ...clone(VARIANTS), write: {} }, FOURNI))).toContain('« write »');
    expect(message(() => parseVariantDescriptor('{', FOURNI))).toContain('JSON illisible');
  });

  it('un descripteur plat n’a pas de voies, un descripteur à voies n’est pas plat', () => {
    expect(message(() => parseDescriptor(VARIANTS, FOURNI))).toMatch(/refusé/);
    expect(message(() => parseVariantDescriptor(FLAT, FOURNI))).toMatch(/refusé/);
  });

  it('`descriptorForSource` : voie choisie par la connexion (`remote.source.variant`)', () => {
    const d = parseVariantDescriptor(VARIANTS, FOURNI);
    const src = (variant?: unknown) => ({ descriptor: 'essai-voies', version: 1, params: {}, ...(variant === undefined ? {} : { variant }) });
    const ok = descriptorForSource(d, src('historique'), 'fourni');
    expect(ok.problem).toBeNull();
    expect(ok.descriptor?.session).toEqual(SESSION);
    expect(descriptorForSource(d, src(), 'fourni').problem).toContain('Choisissez la voie');
    expect(descriptorForSource(d, src('v3'), 'fourni').problem).toContain('Voie « v3 » inconnue');
    expect(descriptorForSource(d, src(3), 'fourni').problem).toContain('Choisissez la voie');
    expect(descriptorForSource(d, 'x', 'fourni').problem).toContain('illisibles');
    expect(descriptorForSource(FLAT, src('v2'), 'fourni').problem).toContain('n’a qu’une voie');
    const flat = descriptorForSource(FLAT, src(), 'fourni');
    expect(flat).toEqual({ descriptor: FLAT, problem: null });
    expect(descriptorForSource(d, src('v2'), 'espace').problem).toContain('réservé aux connecteurs fournis avec l’application');
  });

  it('`remote.source.variant` : facultatif, forme d’une clé', () => {
    const remote = { kind: 'rest', url: 'https://outil.exemple.test/', auth: 'session-key', source: { descriptor: 'essai-voies', version: 1, params: {}, variant: 'historique' } };
    expect(remoteConfigSchema.parse(remote).source?.variant).toBe('historique');
    expect(remoteConfigSchema.safeParse({ ...remote, source: { ...remote.source, variant: 'V 2' } }).success).toBe(false);
    const { variant: _v, ...without } = remote.source;
    expect(remoteConfigSchema.parse({ ...remote, source: without }).source?.variant).toBeUndefined();
  });
});

describe('descripteurs existants inchangés (ajouts facultatifs)', () => {
  it('chaque descripteur fourni reste valide tel quel, avec ou sans l’origine « fourni »', () => {
    expect(PROVIDED_DESCRIPTORS.length).toBeGreaterThanOrEqual(10);
    // GLPI seul ouvre une session (D-347) ou une page de connexion (D-585) : essayé à part, `connectors-glpi*.test.ts`.
    for (const d of PROVIDED_DESCRIPTORS.filter((x) => !x.id.startsWith('glpi-tickets'))) {
      expect(parseDescriptor(d), d.id).toEqual(d);
      expect(parseDescriptor(d, FOURNI), d.id).toEqual(d);
      expect(d.session, d.id).toBeUndefined();
      expect(d.oauth, d.id).toBeUndefined();
      expect(descriptorForSource(d, { descriptor: d.id, version: d.version, params: {} }, 'fourni').descriptor, d.id).toBe(d);
    }
  });
});

describe('règle d’usage (correction 11)', () => {
  const sheet = { spreadsheet: { direction: 'incoming', fields: [] } };
  const variantCtx = (descriptor: unknown, origin = 'fourni'): UsageContext => ({
    activatable: () => true,
    entryOfDescriptor: () => 'essai',
    descriptorOf: () => ({ descriptor, entryId: 'essai', activatable: true, origin }) as unknown as AvailableDescriptor,
  });
  const ctx = variantCtx(parseVariantDescriptor(VARIANTS, FOURNI));
  const rest = (auth: unknown, variant?: string, url = 'https://outil.exemple.test/', extra: Record<string, unknown> = {}) =>
    usageProblem('spreadsheet', { kind: 'rest', url, auth, ...extra, source: { descriptor: 'essai-voies', version: 1, params: {}, ...(variant ? { variant } : {}) } }, sheet, ctx);

  it('voie absente ou inconnue : connexion inutilisable', () => {
    expect(rest('session-key')).toContain('Choisissez la voie');
    expect(rest('session-key', 'v3')).toContain('Voie « v3 » inconnue');
  });

  it('authentification non offerte par la voie : refus, avec les libellés', () => {
    expect(rest('oauth2', 'historique')).toContain('n’est pas offerte par ce connecteur');
    expect(rest('bearer', 'v2')).toContain('n’est pas offerte par ce connecteur');
    expect(rest('session-key', 'v2')).toContain('« Connexion par la page de l’outil, dans le navigateur »');
  });

  it('« aucune » refusée pour une voie à session ou OAuth', () => {
    expect(rest('none', 'historique')).toContain('« Aucune » ne vaut pas');
    expect(rest('none', 'v2', 'https://outil.exemple.test/')).toContain('« Aucune » ne vaut pas');
  });

  it('OAuth jamais en http, même avec l’accord explicite', () => {
    expect(rest('oauth2', 'v2', 'http://outil.exemple.test/', { allowInsecure: true })).toContain('https');
    expect(rest('none', 'v2', 'http://outil.exemple.test/')).toContain('https');
    // Ce poste seul (serveur simulé des essais) : rien ne passe sur le réseau. Un nom qui lui ressemble est refusé.
    expect(rest('oauth2', 'v2', 'http://127.0.0.1/')).toBeNull();
    expect(rest('oauth2', 'v2', 'http://127.0.0.1.exemple.test/')).toContain('https');
  });

  it('« session-key » traité depuis D-347, « oauth2 » depuis D-585', () => {
    expect(rest('session-key', 'historique')).toBeNull();
    expect(rest('oauth2', 'v2')).toBeNull();
  });

  it('blocs d’accès d’un descripteur qui ne serait pas fourni : refus', () => {
    const espace = variantCtx(parseVariantDescriptor(VARIANTS, FOURNI), 'espace');
    expect(usageProblem('spreadsheet', { kind: 'rest', url: 'https://outil.exemple.test/', auth: 'session-key', source: { descriptor: 'essai-voies', version: 1, params: {}, variant: 'historique' } }, sheet, espace)).toContain('réservé aux connecteurs fournis');
  });

  it('descripteur plat à session venu d’ailleurs que l’application : refus (seconde défense)', () => {
    const espace = variantCtx(FLAT_SESSION, 'espace');
    expect(usageProblem('spreadsheet', { kind: 'rest', url: 'https://outil.exemple.test/', auth: 'session-key', source: { descriptor: 'essai-session', version: 1, params: {} } }, sheet, espace)).toContain('réservé aux connecteurs fournis');
  });

  it('« session-key » et « oauth2 » jamais pour un fichier WebDAV ni un agenda', () => {
    const file = { spreadsheet: { fields: [] } };
    for (const auth of ['session-key', 'oauth2']) {
      expect(usageProblem('spreadsheet', { kind: 'webdav', url: 'https://dav.exemple.test/f.csv', auth }, file, ctx), auth).toContain('ne vaut que pour une source REST');
      expect(usageProblem('calendar', { kind: 'caldav', url: 'https://dav.exemple.test/cal/', auth }, { calendar: {} }, ctx), auth).toContain('ne vaut que pour une source REST');
    }
  });

  it('descripteur plat : une voie demandée est refusée ; sans voie, rien ne change', () => {
    const flatCtx = variantCtx(FLAT);
    const flat = (variant?: string) => usageProblem('spreadsheet', { kind: 'rest', url: 'https://outil.exemple.test/', auth: 'bearer', source: { descriptor: 'essai-plat', version: 1, params: {}, ...(variant ? { variant } : {}) } }, sheet, flatCtx);
    expect(flat('v2')).toContain('n’a qu’une voie');
    expect(flat()).toBeNull();
  });
});
