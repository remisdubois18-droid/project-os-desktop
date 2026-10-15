/**
 * CH-97 (SEC-B-16) — durée de vie bornée des jetons de compte, décision « mono-poste par compte » (un jeton par
 * compte suffit ; `expiresAt` + rotation). Couverture :
 *
 * - émission : `expiresAt` écrit dans `jetons-des-comptes.json` (format `v: 2`), durée par défaut 90 jours et
 *   réglable `POS_SYNC_TOKEN_TTL_DAYS` ;
 * - expiration : jeton servi avant l'échéance, refusé après `expiresAt + TOKEN_CLOCK_TOLERANCE_MS` (tolérance
 *   bornée ±2 min à l'horloge du point, horloge injectée — essai déterministe) avec motif `token_expired` ;
 * - rotation (`POST /v1/tokens/rotate`) : nouveau jeton à échéance ; ancien accepté pendant la grâce bornée
 *   (30 s), refusé après — jamais infinie ; révocation d'un sortant en grâce : mort immédiate ;
 * - compatibilité grand-père : un jeton émis avant cette version (pas d'`expiresAt`) reste valable, annoncé
 *   `never` au tirage, et sa rotation produit un jeton à échéance ; migration `v: 2` idempotente ;
 * - poste : échéance apprise par en-têtes (`x-pos-token-issued`, `x-pos-token-expires`) à l'inscription et au
 *   tirage ; renouvellement proactif dans le dernier quart de vie ; jeton grand-père remplacé une fois ;
 *   point sans route de rotation : synchronisation inchangée, une seule tentative ; jeton expiré : erreur
 *   normalisée, jamais de boucle silencieuse.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { GRANDFATHER_GRACE_MS, openPointWorkspace, PointAuthority, readTokenTtlMs, TOKEN_TTL_DEFAULT_MS } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { POS_TOKEN_EXPIRES_HEADER, TOKEN_CLOCK_TOLERANCE_MS } from '../../src/core/sync';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let server: Server | null = null;
const authorities: PointAuthority[] = [];

afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  for (const a of authorities.splice(0)) a.close();
  env?.cleanup();
});

function app(name: string): BackendApp {
  return env.makeApp({ secrets: new MemorySecretStore(), settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });
}

interface World {
  a: BackendApp;
  p: BackendApp;
  camille: { id: string };
  lou: { id: string };
  url: string;
  pointDir: string;
  authority: PointAuthority;
  tokCamille: string;
  tokLou: string;
  /** Horloge injectée du point (déterministe) : `value` est « maintenant » pour les décisions de jetons. */
  now: { value: number };
  http: (
    method: string,
    path: string,
    token: string,
    body?: unknown,
    headers?: Record<string, string>,
  ) => Promise<{ status: number; headers: Headers; json: Record<string, unknown> | null }>;
}

/** Espace d'équipe (Camille administratrice, Lou lectrice), point démarré sur l'archive, deux jetons émis. */
async function world(opts: { tokenTtlMs?: number; rotateGraceMs?: number } = {}): Promise<World> {
  env = testEnv();
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const reader = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await a.call('access.assign', { accountId: lou.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha.id } });
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  const now = { value: Date.now() };
  const authority = new PointAuthority(p, pointDir, undefined, {
    now: () => now.value,
    ...(opts.tokenTtlMs !== undefined ? { tokenTtlMs: opts.tokenTtlMs } : {}),
    ...(opts.rotateGraceMs !== undefined ? { rotateGraceMs: opts.rotateGraceMs } : {}),
  });
  authorities.push(authority);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const http = async (method: string, path: string, token: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(`${url}${path}`, { method, headers: { authorization: `Bearer ${token}`, ...headers }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    return { status: res.status, headers: res.headers, json: (await res.json().catch(() => null)) as Record<string, unknown> | null };
  };
  const issue = async (accountId: string) => (await http('POST', '/v1/tokens', BOOT, { accountId })).json!.token as string;
  const tokCamille = await issue(camille.id);
  const tokLou = await issue(lou.id);
  return { a, p, camille, lou, url, pointDir, authority, tokCamille, tokLou, now, http };
}

/** Fichier des jetons du point, lu ou écrit tel quel (entrées de l'ancien format simulées). */
function tokenFile(pointDir: string): { v?: number; tokens: { hash: string; accountId: string; issuedAt: string; revokedAt: string | null; expiresAt?: string }[]; nodes: unknown[] } {
  return JSON.parse(readFileSync(join(pointDir, 'jetons-des-comptes.json'), 'utf8'));
}

/** Une ligne `sync_state` du poste (clés propres au poste — écriture directe pour l'essai). */
function stateSet(a: BackendApp, key: string, value: string): void {
  a.requireSession().db.run('INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, value);
}
function stateGet(a: BackendApp, key: string): string | null {
  return a.requireSession().db.get<{ value: string }>('SELECT value FROM sync_state WHERE key = ?', key)?.value ?? null;
}

describe('CH-97 : émission et échéance des jetons de compte', () => {
  it('émission : le jeton écrit porte expiresAt = issuedAt + durée (90 jours par défaut), format v2, et il sert', async () => {
    const w = await world();
    const f = tokenFile(w.pointDir);
    expect(f.v).toBe(2);
    const actifs = f.tokens.filter((t) => t.accountId === w.camille.id && !t.revokedAt);
    expect(actifs).toHaveLength(1);
    const e = actifs[0]!;
    expect(typeof e.expiresAt).toBe('string');
    expect(Date.parse(e.expiresAt!) - Date.parse(e.issuedAt)).toBe(TOKEN_TTL_DEFAULT_MS);
    expect((await w.http('GET', '/v1/health', w.tokCamille)).status).toBe(200);
  });

  it('expiration : servi avant et jusqu’à l’échéance + tolérance, refusé ensuite avec reason token_expired', async () => {
    const w = await world({ tokenTtlMs: 10 * 60_000 });
    const health = () => w.http('GET', '/v1/health', w.tokCamille);
    expect((await health()).status).toBe(200);
    // À l'échéance exacte : tolérance bornée ±2 min absorbée — encore servi, jamais coupé sur la limite.
    w.now.value += 10 * 60_000;
    expect((await health()).status).toBe(200);
    // Échéance + 3 min : au-delà de la tolérance bornée — refusé, motif normalisé.
    w.now.value += 3 * 60_000;
    const r = await health();
    expect(r.status).toBe(403);
    expect(r.headers.get('x-pos-reason')).toBe('token_expired');
    expect(r.json!.reason).toBe('token_expired');
    expect(String(r.json!.message)).toMatch(/échéance/);
  });

  it('expiration : le motif est aussi rendu sur les autres routes (tirage, contenus)', async () => {
    const w = await world({ tokenTtlMs: 10 * 60_000 });
    w.now.value += 15 * 60_000;
    const pull = await w.http('GET', '/v1/ops?after=0', w.tokCamille);
    expect(pull.status).toBe(403);
    expect(pull.headers.get('x-pos-reason')).toBe('token_expired');
  });
});

describe('CH-97 : rotation du jeton par son titulaire', () => {
  it('rotate : nouveau jeton à échéance ; l’ancien vit jusqu’au premier emploi du neuf, puis 30 s de grâce', async () => {
    const w = await world({ tokenTtlMs: 10 * 60_000 });
    const r = await w.http('POST', '/v1/tokens/rotate', w.tokCamille, {});
    expect(r.status).toBe(200);
    const j = r.json!;
    expect(j.accountId).toBe(w.camille.id);
    expect(typeof j.token).toBe('string');
    expect(j.token).not.toBe(w.tokCamille);
    expect(typeof j.issuedAt).toBe('string');
    expect(typeof j.expiresAt).toBe('string');
    expect(Date.parse(j.expiresAt as string) - Date.parse(j.issuedAt as string)).toBe(10 * 60_000);
    const nouveau = j.token as string;
    // Rotation en deux temps (revue du 2026-10-14) : tant que le neuf n'a pas servi, l'ancien reste valable.
    w.now.value += 31_000;
    expect((await w.http('GET', '/v1/health', w.tokCamille)).status).toBe(200);
    // Premier emploi du neuf : il sert, avec sa propre échéance annoncée…
    const sante = await w.http('GET', '/v1/ops?after=0', nouveau);
    expect(sante.status).toBe(200);
    expect(sante.headers.get(POS_TOKEN_EXPIRES_HEADER)).toBe(j.expiresAt);
    // … et l'ancien n'a plus que la grâce bornée (requêtes en vol) : servi à 29 s, refusé à 31 s.
    w.now.value += 29_000;
    expect((await w.http('GET', '/v1/health', w.tokCamille)).status).toBe(200);
    w.now.value += 2_000;
    const old = await w.http('GET', '/v1/health', w.tokCamille);
    expect(old.status).toBe(403);
    expect(old.headers.get('x-pos-reason')).toBe('token_refused');
  });

  it('rotate : réponse perdue — l’accès n’est jamais coupé ; la rotation suivante révoque le successeur jamais employé', async () => {
    const w = await world();
    const perdu = (await w.http('POST', '/v1/tokens/rotate', w.tokCamille, {})).json!.token as string;
    // Le poste n'a jamais reçu (ou jamais enregistré) `perdu` : il continue avec l'ancien, bien après la grâce.
    w.now.value += 10 * 60_000;
    expect((await w.http('GET', '/v1/health', w.tokCamille)).status).toBe(200);
    // Nouvelle tentative de rotation : un seul successeur en attente à la fois.
    const second = (await w.http('POST', '/v1/tokens/rotate', w.tokCamille, {})).json!.token as string;
    expect((await w.http('GET', '/v1/health', perdu)).status).toBe(403);
    expect((await w.http('GET', '/v1/health', second)).status).toBe(200);
    // Le second employé : l'ancien entre en grâce puis meurt ; un seul jeton valable pour le compte.
    w.now.value += 31_000;
    expect((await w.http('GET', '/v1/health', w.tokCamille)).status).toBe(403);
    const f = tokenFile(w.pointDir);
    const now = w.now.value;
    const valides = f.tokens.filter((t) => t.accountId === w.camille.id && (t.revokedAt === null || Date.parse(t.revokedAt) > now));
    expect(valides).toHaveLength(1);
  });

  it('rotate : un jeton dont le successeur a déjà servi ne renouvelle plus rien (pas de second jeton valable)', async () => {
    const w = await world();
    const neuf = (await w.http('POST', '/v1/tokens/rotate', w.tokCamille, {})).json!.token as string;
    expect((await w.http('GET', '/v1/health', neuf)).status).toBe(200);
    // Encore dans sa grâce, l'ancien (par exemple volé) tente une rotation : refusée.
    const r = await w.http('POST', '/v1/tokens/rotate', w.tokCamille, {});
    expect(r.status).toBe(403);
    expect((await w.http('GET', '/v1/health', neuf)).status).toBe(200);
  });

  it('rotate : révocation du sortant pendant la grâce — mort immédiate, la grâce n’abrite pas une révocation', async () => {
    const w = await world();
    await w.http('POST', '/v1/tokens/rotate', w.tokCamille, {});
    // Encore dans sa grâce : servi.
    expect((await w.http('GET', '/v1/health', w.tokCamille)).status).toBe(200);
    // Révocation décidée par l'administrateur : tué sur-le-champ (les deux jetons du compte, d'ailleurs).
    expect((await w.http('POST', '/v1/tokens/revoke', BOOT, { accountId: w.camille.id })).status).toBe(200);
    const r = await w.http('GET', '/v1/health', w.tokCamille);
    expect(r.status).toBe(403);
    expect(r.headers.get('x-pos-reason')).toBe('token_refused');
  });

  it('rotate : jeton d’amorçage, jeton inconnu ou déjà refusé → 403, jamais de jeton émis', async () => {
    const w = await world();
    // Jeton d'amorçage : route de compte seulement.
    expect((await w.http('POST', '/v1/tokens/rotate', BOOT, {})).status).toBe(403);
    // Jeton inconnu : refus d'authentification.
    expect((await w.http('POST', '/v1/tokens/rotate', 'jeton-inconnu-0123456789abcdef00', {})).status).toBe(403);
    // Jeton révoqué : refus d'authentification, jamais de renouvellement.
    await w.http('POST', '/v1/tokens/revoke', BOOT, { accountId: w.camille.id });
    const r = await w.http('POST', '/v1/tokens/rotate', w.tokCamille, {});
    expect(r.status).toBe(403);
    // Jeton expiré : refus d'authentification (motif « token_expired »), jamais de renouvellement.
    w.now.value += TOKEN_TTL_DEFAULT_MS + 3 * 60_000;
    const r2 = await w.http('POST', '/v1/tokens/rotate', w.tokLou, {});
    expect(r2.status).toBe(403);
    expect(r2.headers.get('x-pos-reason')).toBe('token_expired');
  });

  it('émission administrative : le jeton sortant en grâce est révoqué sur-le-champ', async () => {
    const w = await world();
    await w.http('POST', '/v1/tokens/rotate', w.tokCamille, {});
    const neuf = (await w.http('POST', '/v1/tokens', BOOT, { accountId: w.camille.id })).json!.token as string;
    // L'émission révoque tout de suite, grâce comprise.
    const r = await w.http('GET', '/v1/health', w.tokCamille);
    expect(r.status).toBe(403);
    // Et le jeton précédent de la rotation est mort aussi.
    const f = tokenFile(w.pointDir);
    expect(f.tokens.filter((t) => t.accountId === w.camille.id && t.revokedAt === null)).toHaveLength(1);
    expect((await w.http('GET', '/v1/health', neuf)).status).toBe(200);
  });
});

describe('CH-97 : compatibilité des jetons existants (grand-père) et migration', () => {
  it('jeton sans expiresAt (format v1) : valable, annoncé « never » au tirage, rotation lui donne une échéance', async () => {
    const w = await world();
    const file = join(w.pointDir, 'jetons-des-comptes.json');
    const f = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
    // Fichier d'avant CH-97 : pas de version, aucune échéance.
    delete f['v'];
    for (const t of f['tokens'] as { expiresAt?: string }[]) delete t.expiresAt;
    writeFileSync(file, JSON.stringify(f));
    // Reste valable — compatibilité actée (les existants ne sont pas cassés).
    expect((await w.http('GET', '/v1/health', w.tokCamille)).status).toBe(200);
    const pull = await w.http('GET', '/v1/ops?after=0', w.tokCamille);
    expect(pull.status).toBe(200);
    expect(pull.headers.get(POS_TOKEN_EXPIRES_HEADER)).toBe('never');
    // Sa rotation produit un jeton à échéance.
    const rot = await w.http('POST', '/v1/tokens/rotate', w.tokCamille, {});
    expect(rot.status).toBe(200);
    expect(typeof rot.json!.expiresAt).toBe('string');
    // Migration déclarée et idempotente à l'ouverture du point : `v: 2` posé, entrées inchangées.
    const authority2 = new PointAuthority(w.p, w.pointDir);
    authorities.push(authority2);
    const f2 = tokenFile(w.pointDir);
    expect(f2.v).toBe(2);
    expect(f2.tokens.some((t) => t.expiresAt === undefined)).toBe(true); // entrées anciennes toujours sans échéance
  });

  it('décision 1B (2026-10-15) : date limite commune posée une fois à +90 jours ; jeton sans échéance refusé ensuite, jamais reculée', async () => {
    const w = await world();
    const file = join(w.pointDir, 'jetons-des-comptes.json');
    const f = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
    for (const t of f['tokens'] as { expiresAt?: string }[]) delete t.expiresAt;
    writeFileSync(file, JSON.stringify(f));
    // Démarrage du point : la date limite est posée à ce démarrage + 90 jours.
    const t0 = w.now.value;
    authorities.push(new PointAuthority(w.p, w.pointDir, undefined, { now: () => w.now.value }));
    const deadline = (tokenFile(w.pointDir) as { grandfatherUntil?: string }).grandfatherUntil!;
    expect(Date.parse(deadline)).toBe(t0 + GRANDFATHER_GRACE_MS);
    // Avant la limite (tolérance d'horloge comprise) : le jeton sans échéance sert.
    w.now.value = t0 + GRANDFATHER_GRACE_MS + TOKEN_CLOCK_TOLERANCE_MS - 1;
    expect((await w.http('GET', '/v1/health', w.tokLou)).status).toBe(200);
    // Un redémarrage ultérieur ne recule jamais la limite.
    authorities.push(new PointAuthority(w.p, w.pointDir, undefined, { now: () => w.now.value }));
    expect((tokenFile(w.pointDir) as { grandfatherUntil?: string }).grandfatherUntil).toBe(deadline);
    // Après la limite : refus, motif « échu » (le poste demande un nouveau jeton à l'administrateur).
    w.now.value = t0 + GRANDFATHER_GRACE_MS + TOKEN_CLOCK_TOLERANCE_MS;
    const refused = await w.http('GET', '/v1/health', w.tokLou);
    expect(refused.status).toBe(403);
    expect(w.authority.tokenDeniedReason(w.tokLou)).toBe('expired');
    // Un jeton émis avec échéance n'est pas concerné par la limite commune.
    const fresh = (await w.http('POST', '/v1/tokens', BOOT, { accountId: w.lou.id })).json!.token as string;
    expect((await w.http('GET', '/v1/health', fresh)).status).toBe(200);
  });
});

describe('CH-97 : réglage de la durée de vie', () => {
  it('POS_SYNC_TOKEN_TTL_DAYS : entier 1–3650 lu ; absent ou invalide → 90 jours, signalé', () => {
    const warnings: string[] = [];
    const warn = (m: string) => warnings.push(m);
    expect(readTokenTtlMs({} as NodeJS.ProcessEnv)).toBe(TOKEN_TTL_DEFAULT_MS);
    expect(readTokenTtlMs({ POS_SYNC_TOKEN_TTL_DAYS: '30' } as NodeJS.ProcessEnv)).toBe(30 * 24 * 3_600_000);
    expect(readTokenTtlMs({ POS_SYNC_TOKEN_TTL_DAYS: '1' } as NodeJS.ProcessEnv)).toBe(24 * 3_600_000);
    for (const bad of ['abc', '0', '5000', '1.5']) {
      warnings.length = 0;
      expect(readTokenTtlMs({ POS_SYNC_TOKEN_TTL_DAYS: bad } as NodeJS.ProcessEnv, warn)).toBe(TOKEN_TTL_DEFAULT_MS);
      expect(warnings).toHaveLength(1);
    }
  });
});

describe('CH-97 : renouvellement côté poste', () => {
  it('échéance apprise à l’inscription ; syncNow ne renouvelle rien loin de l’échéance', async () => {
    const w = await world();
    await w.a.call('sync.configure', { url: w.url, profile: 'poste' });
    await w.a.call('sync.setToken', { token: w.tokCamille });
    await w.a.call('sync.register');
    const exp = stateGet(w.a, 'token_expires_at');
    expect(exp !== null && Number.isFinite(Date.parse(exp))).toBe(true);
    const avant = tokenFile(w.pointDir).tokens.length;
    const r = (await w.a.call('sync.syncNow')) as { ok: boolean };
    expect(r.ok).toBe(true);
    // Aucune rotation : échéance à 90 jours, loin du dernier quart — aucun jeton émis au point.
    expect(tokenFile(w.pointDir).tokens.length).toBe(avant);
    const st = (await w.a.call('sync.status')) as { tokenExpiresAt?: string | null; tokenNeverExpires?: boolean };
    expect(st.tokenExpiresAt).toBe(exp);
    expect(st.tokenNeverExpires).toBe(false);
  });

  it('renouvellement proactif : reste < 25 % de la durée → nouveau jeton gardé, titulaire inchangé', async () => {
    const w = await world({ tokenTtlMs: 40 * 60_000 });
    await w.a.call('sync.configure', { url: w.url, profile: 'poste' });
    await w.a.call('sync.setToken', { token: w.tokCamille });
    await w.a.call('sync.register');
    // Échéance apprise placée dans la fenêtre de renouvellement : durée 40 min, reste 5 min (< 10 min).
    const t0 = Date.now();
    stateSet(w.a, 'token_issued_at', new Date(t0 - 35 * 60_000).toISOString());
    stateSet(w.a, 'token_expires_at', new Date(t0 + 5 * 60_000).toISOString());
    const r = (await w.a.call('sync.syncNow')) as { ok: boolean };
    expect(r.ok).toBe(true);
    // Un nouveau jeton a été émis au point (ancien en grâce + nouveau) et l'échéance apprise est la sienne.
    const f = tokenFile(w.pointDir);
    expect(f.tokens.filter((t) => t.accountId === w.camille.id)).toHaveLength(2);
    const exp2 = stateGet(w.a, 'token_expires_at');
    expect(exp2 !== null && Date.parse(exp2) > t0 + 30 * 60_000).toBe(true);
    // Titulaire du nœud : empreinte réécrite pour le nouveau jeton, même compte — toujours confirmé.
    const node = (await w.a.call('sync.node')) as { state: string; tokenAccountId?: string | null };
    expect(node.state).toBe('registered');
    expect(node.tokenAccountId).toBe(w.camille.id);
    // L'ancien jeton vit sa grâce mais le poste transporte le nouveau : un jeton révoqué/refusé l'aurait fait
    // échouer — second cycle sain sur le nouveau jeton.
    expect((await w.a.call('sync.syncNow')) as { ok: boolean }).toMatchObject({ ok: true });
  });

  it('jeton grand-père : « never » appris → renouvelé une fois, échéance désormais apprise', async () => {
    const w = await world();
    const file = join(w.pointDir, 'jetons-des-comptes.json');
    const f = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
    for (const t of f['tokens'] as { expiresAt?: string }[]) delete t.expiresAt;
    delete f['v'];
    writeFileSync(file, JSON.stringify(f));
    await w.a.call('sync.configure', { url: w.url, profile: 'poste' });
    await w.a.call('sync.setToken', { token: w.tokCamille });
    await w.a.call('sync.register');
    expect(stateGet(w.a, 'token_expires_at')).toBe('never');
    // Cycle suivant : rotation de mise à niveau du jeton sans échéance — une seule fois.
    expect((await w.a.call('sync.syncNow')) as { ok: boolean }).toMatchObject({ ok: true });
    const f2 = tokenFile(w.pointDir);
    expect(f2.tokens.filter((t) => t.accountId === w.camille.id)).toHaveLength(2);
    const exp2 = stateGet(w.a, 'token_expires_at');
    expect(exp2 !== null && Number.isFinite(Date.parse(exp2))).toBe(true);
    // Cycles suivants : plus rien à faire — le nouveau jeton est loin de son échéance.
    expect((await w.a.call('sync.syncNow')) as { ok: boolean }).toMatchObject({ ok: true });
    expect(tokenFile(w.pointDir).tokens.filter((t) => t.accountId === w.camille.id)).toHaveLength(2);
  });

  it('point sans route de rotation : synchronisation inchangée, une seule tentative puis marque', async () => {
    const w = await world();
    await w.a.call('sync.configure', { url: w.url, profile: 'poste' });
    await w.a.call('sync.setToken', { token: w.tokCamille });
    await w.a.call('sync.register');
    const t0 = Date.now();
    stateSet(w.a, 'token_issued_at', new Date(t0 - 95 * 24 * 3_600_000).toISOString());
    stateSet(w.a, 'token_expires_at', new Date(t0 + 60_000).toISOString());
    // Autorité sans `rotateToken` (point ancien ou factice) : le serveur répond 404 à la route.
    let rotateChecks = 0;
    const delegate = new Proxy(w.authority, {
      get: (t, k, r) => {
        if (k === 'rotateToken') {
          rotateChecks += 1;
          return undefined;
        }
        return Reflect.get(t, k, r);
      },
    });
    // Serveur remplacé sur le **même port** (l'adresse configurée du poste reste valable).
    const port = Number(w.url.split(':').at(-1));
    if (server) {
      server.closeAllConnections?.();
      await new Promise<void>((r) => server!.close(() => r()));
    }
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: delegate });
    server.keepAliveTimeout = 120_000;
    await new Promise<void>((r) => server!.listen(port, '127.0.0.1', () => r()));
    // syncNow : la tentative de renouvellement échoue en 404 — marque posée, cycle poursuivi normalement.
    expect((await w.a.call('sync.syncNow')) as { ok: boolean }).toMatchObject({ ok: true });
    expect(rotateChecks).toBe(1);
    expect(stateGet(w.a, 'token_rotate_unsupported')).toBe('1');
    // Cycle suivant : aucune nouvelle tentative — jamais un martèlement du point.
    expect((await w.a.call('sync.syncNow')) as { ok: boolean }).toMatchObject({ ok: true });
    expect(rotateChecks).toBe(1);
  });

  it('jeton expiré : syncNow échoue avec le message normalisé d’échéance, jamais de boucle silencieuse', async () => {
    const w = await world({ tokenTtlMs: 10 * 60_000 });
    await w.a.call('sync.configure', { url: w.url, profile: 'poste' });
    await w.a.call('sync.setToken', { token: w.tokCamille });
    await w.a.call('sync.register');
    // Horloge du point au-delà de l'échéance + tolérance : le jeton est refusé — le renouvellement même échoue
    // (403 propagé), le cycle s'arrête sur l'erreur normalisée, une seule fois.
    w.now.value += 20 * 60_000;
    const r = (await w.a.call('sync.syncNow')) as { ok: boolean; message: string };
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/arrivé à échéance/);
    // Ré-authentification normalisée aussi à l'essai de connexion.
    const t = (await w.a.call('sync.test')) as { ok: boolean; message: string };
    expect(t.ok).toBe(false);
    expect(t.message).toMatch(/arrivé à échéance/);
    // Un jeton neuf rendu par l'administrateur débloque le poste : ressaisie, cycle sain.
    const nouveau = (await w.http('POST', '/v1/tokens', BOOT, { accountId: w.camille.id })).json!.token as string;
    await w.a.call('sync.setToken', { token: nouveau });
    expect((await w.a.call('sync.syncNow')) as { ok: boolean }).toMatchObject({ ok: true });
  });
});
