/**
 * Valeurs reçues d'une source entrante (UC-39, D-CF-12 = B2, S1 ; tranche CF-Ta de la fiche `connecteurs-familles`, §3.5) :
 * la trace ne garde aucune valeur reçue ; la base des liens les garde en empreinte HMAC-SHA-256 sous une clé propre à la
 * connexion, rangée au coffre du poste ; le planificateur compare des empreintes ; chaque état du coffre a son issue
 * (verrouillé, hors service, clé illisible, coffre illisible, clé présente mais qui n'est pas celle des liens — T-5 e et
 * T-5 f, avec le `VaultManager` du produit), jamais une comparaison silencieuse. Hors des sources
 * (tableur local, fichier WebDAV, agenda ICS entrant), rien ne change et le marqueur `hmac1:` n'est jamais lu (T-6 c) ; le
 * genre d'une connexion déjà synchronisée ne passe ni de source à fichier ni de fichier à source (T-7).
 *
 * Coffre de l'essai : les classes du produit, sans remplacer `get` ni `set` — `DelegatingSecretStore` autour d'un
 * `MemorySecretStore`, dont le coffre actif est changé comme en session (`AppVaultSecretStore` créé puis verrouillé,
 * `refusedSecrets()`, `FileSecretStore` dont le déchiffrement échoue, fichier de coffre corrompu).
 * Source : serveur REST simulé, profil générique, descripteur injecté comme dans `connectors-rest.test.ts` (aucune entrée
 * de source n'est activable dans la version).
 */
import { createHmac } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FileSecretStore, MemorySecretStore, type SecretCipher } from '../../src/backend/app/secrets';
import { AppVaultSecretStore, DelegatingSecretStore, VaultManager, refusedSecrets } from '../../src/backend/app/vault';
import { ConnectorService } from '../../src/backend/modules/connectors/service';
import type { UsageContext } from '../../src/backend/modules/connectors/usable';
import type { SyncChoices } from '../../src/core/contracts/api/connectors';
import { PosError } from '../../src/core/contracts/errors';
import { connectorActivatable } from '../../src/core/connectors/catalog';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { sourceCreateRequest } from '../../src/renderer/features/connectors/sources/source-choice';
import { GENERIC_DESCRIPTOR, GENERIC_PROJECT, genericIssues } from '../helpers/simulated/rest-profiles/generique';
import { useGuardEnvironment } from './connectors-usage-guard-commun';

const ENTRY = 'essai-rest';
const usage: UsageContext = {
  activatable: (entry) => (entry === ENTRY ? true : connectorActivatable(entry)),
  entryOfDescriptor: (id) => (id === GENERIC_DESCRIPTOR.id ? ENTRY : null),
  descriptorOf: (id) => (id === GENERIC_DESCRIPTOR.id ? { descriptor: GENERIC_DESCRIPTOR, entryId: ENTRY, activatable: true, origin: 'fourni' } : null),
};
let vault: DelegatingSecretStore;
const g = useGuardEnvironment({ usage, rest: true, secrets: () => (vault = new DelegatingSecretStore(new MemorySecretStore())) });
const TOKEN = 'jeton-essai-4242';
const SENT = 'SENTINELLE-7f3a';
const HMAC_TITLE = 'hmac1:note de réunion';
afterEach(() => vi.restoreAllMocks());

async function createSource(opts: { auth?: 'bearer' | 'none'; token?: boolean; label?: string; projet?: string } = {}): Promise<string> {
  const auth = opts.auth ?? 'bearer';
  if (auth === 'bearer') g.rest!.set({ auth: `bearer:${TOKEN}`, pageSize: 50 });
  const c = await g.app.call(
    'connectors.create',
    sourceCreateRequest({
      projectId: g.projectId,
      label: opts.label ?? 'Tickets',
      typeKey: 'action',
      kind: 'rest',
      url: g.rest!.base,
      auth,
      source: { descriptor: GENERIC_DESCRIPTOR.id, version: 1, params: { projet: opts.projet ?? GENERIC_PROJECT } },
      fields: [
        { target: 'title', column: 'Titre' },
        { target: 'state', column: 'Statut' },
      ],
      valueMappings: { state: { opened: 'a_faire', closed: 'terminee' } },
    }),
  );
  if (auth === 'bearer' && opts.token !== false) await g.app.call('connectors.setSecret', { id: c.id, secret: TOKEN });
  return c.id;
}
const db = () => g.context.requireSession().db;
const bases = (id: string) => db().all<{ base: string }>('SELECT base FROM connector_links WHERE connection_id = ? ORDER BY entry_key', id).map((l) => l.base);
const hashedOnly = (id: string) =>
  bases(id).length > 0 && bases(id).every((b) => Object.values(JSON.parse(b) as Record<string, unknown>).every((v) => typeof v === 'string' && /^hmac1:[A-Za-z0-9_-]{8}:[A-Za-z0-9_-]{43}$/.test(v)));
const state = (id: string) => ({
  bases: bases(id),
  syncs: db().get<{ n: number }>('SELECT COUNT(*) AS n FROM connector_syncs WHERE connection_id = ?', id)!.n,
});
const linkKeys = () => g.secrets.keys('').filter((k) => k.endsWith('.link-key'));
async function sync(id: string, choices?: SyncChoices) {
  const a = await g.app.call('connectors.analyse', { id, ...(choices ? { choices } : {}) });
  expect(a.problems).toEqual([]);
  return g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, ...(choices ? { choices } : {}), confirmDecisionsTaken: true });
}
type Outcome = { resolved: true; problems: string[] } | { resolved: false; code?: string; details: Record<string, unknown>; message?: string };
async function outcome(id: string): Promise<Outcome> {
  return g.app.call('connectors.analyse', { id }).then(
    (a) => ({ resolved: true as const, problems: a.problems }),
    (e: { code?: string; message?: string; details?: Record<string, unknown> }) => ({ resolved: false as const, code: e.code, details: e.details ?? {}, message: e.message }),
  );
}
async function localSheet(name: string, title: string): Promise<string> {
  const file = join(g.env.root, name);
  writeFileSync(file, CSV_BOM + csvLines([['Référence', 'Titre', 'Statut'], ['', title, '']]));
  const c = await g.app.call('connectors.create', {
    projectId: g.projectId,
    kind: 'spreadsheet',
    label: 'Local',
    filePath: file,
    spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] },
  });
  return c.id;
}
const plainCipher = (broken: () => boolean): SecretCipher => ({
  available: () => true,
  encrypt: (p) => Buffer.from(`v1:${p}`, 'utf8'),
  decrypt: (b) => {
    if (broken()) throw new Error('déchiffrement impossible (autre session)');
    return b.toString('utf8').slice(3);
  },
});

describe('CF-Ta : trace sans valeur reçue (D-CF-12)', () => {
  it('T-1 : application réussie d’une source (créée, ignorée, statut illisible) → la trace ne contient aucune valeur reçue', async () => {
    const issues = genericIssues(3);
    issues[0]!.title = `Créé ${SENT}-A`;
    issues[1]!.title = `Ignoré ${SENT}-B`;
    issues[2]!.state = `etat-${SENT}-C`;
    g.rest!.issues.push(...issues);
    const id = await createSource();
    const a0 = await g.app.call('connectors.analyse', { id });
    const skipId = a0.rows.find((r) => r.title.includes(`${SENT}-B`))!.id;
    const s = await sync(id, { rows: { [skipId]: 'skip' } } as SyncChoices);
    const text = JSON.stringify(db().get<Record<string, unknown>>('SELECT * FROM connector_syncs WHERE id = ?', s.id));
    expect({ A: text.includes(`${SENT}-A`), B: text.includes(`${SENT}-B`), C: text.includes(`${SENT}-C`) }).toEqual({ A: false, B: false, C: false });
    const d = await g.app.call('connectors.getSync', { id: s.id });
    expect(d.valuesWithheld).toBe(true);
    expect(d.rows.find((r) => r.status === 'skip')!.title).toBe('Identifiant distant « 2 »');
  });

  it('T-1 b : application échouée d’une source → la trace d’échec ne contient pas la valeur reçue', async () => {
    const issues = genericIssues(1);
    issues[0]!.title = `Créé ${SENT}-F`;
    g.rest!.issues.push(...issues);
    const id = await createSource();
    vi.spyOn(ConnectorService.prototype as unknown as { writeSheetRow: () => void }, 'writeSheetRow').mockImplementation(() => {
      throw new PosError('CONFLICT', 'échec simulé');
    });
    await expect(sync(id)).rejects.toMatchObject({ code: 'CONFLICT' });
    const rows = db().all<Record<string, unknown>>("SELECT * FROM connector_syncs WHERE connection_id = ? AND outcome = 'failed'", id);
    expect(rows.length).toBe(1);
    expect(JSON.stringify(rows).includes(`${SENT}-F`)).toBe(false);
    expect((await g.app.call('connectors.getSync', { id: rows[0]!.id as string })).valuesWithheld).toBe(true);
  });

  it('T-1 c : mise à jour d’une source → la trace ne garde ni la valeur nouvelle ni l’ancienne (côté Project OS)', async () => {
    const issues = genericIssues(1);
    issues[0]!.title = `Ancien ${SENT}-P`;
    g.rest!.issues.push(...issues);
    const id = await createSource();
    await sync(id);
    g.rest!.issues[0]!.title = `Nouveau ${SENT}-Q`;
    const s = await sync(id);
    const d = await g.app.call('connectors.getSync', { id: s.id });
    expect(d.rows.map((r) => r.status)).toEqual(['update']);
    const text = JSON.stringify(db().get<Record<string, unknown>>('SELECT * FROM connector_syncs WHERE id = ?', s.id));
    expect({ ancien: text.includes(`${SENT}-P`), nouveau: text.includes(`${SENT}-Q`) }).toEqual({ ancien: false, nouveau: false });
  });

  it('T-1 d : conflit d’une source tranché « source » → la trace ne garde ni la valeur locale ni la valeur reçue', async () => {
    g.rest!.issues.push(...genericIssues(1));
    const id = await createSource();
    await sync(id);
    const item = (await g.app.call('items.list', { projectId: g.projectId }))[0]!;
    await g.app.call('items.update', { id: item.id, rev: item.rev, title: `Local ${SENT}-L` });
    g.rest!.issues[0]!.title = `Distant ${SENT}-D`;
    const a = await g.app.call('connectors.analyse', { id });
    const c = a.rows[0]!.changes.find((x) => x.target === 'title')!;
    expect(c.direction).toBe('conflict');
    const s = await sync(id, { conflicts: { [c.conflictId!]: 'file' } } as SyncChoices);
    const d = await g.app.call('connectors.getSync', { id: s.id });
    expect(d.rows[0]!.changes.find((x) => x.target === 'title')!.direction).toBe('conflict');
    const text = JSON.stringify(db().get<Record<string, unknown>>('SELECT * FROM connector_syncs WHERE id = ?', s.id));
    expect({ local: text.includes(`${SENT}-L`), distant: text.includes(`${SENT}-D`) }).toEqual({ local: false, distant: false });
  });

  it('T-1 e : statut changé dans l’outil (opened → closed) → la trace ne garde pas le statut visé (state nul)', async () => {
    g.rest!.issues.push(...genericIssues(1));
    const id = await createSource();
    await sync(id);
    g.rest!.issues[0]!.state = 'closed';
    const a = await g.app.call('connectors.analyse', { id });
    expect(a.rows[0]!.state).not.toBeNull(); // l'analyse montre la transition (écran, hors de la question)
    const s = await sync(id);
    const d = await g.app.call('connectors.getSync', { id: s.id });
    expect(d.rows.map((r) => r.status)).toEqual(['update']);
    expect(d.rows.map((r) => r.state)).toEqual([null]);
  });
});

describe('CF-Ta : base des liens en empreinte, comparaison par empreintes', () => {
  it('T-2 : base des liens faite d’empreintes seulement, après les créations puis après un changement distant', async () => {
    const issues = genericIssues(2);
    issues[0]!.title = `Créé ${SENT}-G`;
    g.rest!.issues.push(...issues);
    const id = await createSource();
    await sync(id);
    expect({ hashed: hashedOnly(id), clear: bases(id).some((b) => b.includes(SENT)) }).toEqual({ hashed: true, clear: false });
    g.rest!.issues[0]!.title = `Renommé ${SENT}-H`;
    await sync(id);
    expect({ hashed: hashedOnly(id), clear: bases(id).some((b) => b.includes(SENT)) }).toEqual({ hashed: true, clear: false });
  });

  it('T-2 b : même valeur dans deux champs → empreintes différentes (la cible entre dans le texte comparé)', async () => {
    const issues = genericIssues(1);
    issues[0]!.title = 'a_faire'; // le statut « opened » devient « a_faire » par la correspondance de valeurs
    g.rest!.issues.push(...issues);
    const id = await createSource();
    await sync(id);
    const b = JSON.parse(bases(id)[0]!) as Record<string, string>;
    expect(b.title).toMatch(/^hmac1:/);
    expect(b.title).not.toBe(b.state);
  });

  it('T-3 : changement distant puis changement local → vers Project OS, sans conflit ; dernier état jamais montré', async () => {
    g.rest!.issues.push(...genericIssues(1));
    const id = await createSource();
    await sync(id);
    g.rest!.issues[0]!.title = 'Ticket 1 renommé';
    let a = await g.app.call('connectors.analyse', { id });
    let c = a.rows[0]!.changes.find((x) => x.target === 'title')!;
    expect([a.rows[0]!.status, c.direction, c.base]).toEqual(['update', 'to_project', null]);
    await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
    const item = (await g.app.call('items.list', { projectId: g.projectId }))[0]!;
    await g.app.call('items.update', { id: item.id, rev: item.rev, title: 'Titre local' });
    a = await g.app.call('connectors.analyse', { id });
    c = a.rows[0]!.changes.find((x) => x.target === 'title')!;
    expect([a.rows[0]!.status, c.direction]).toEqual(['update', 'to_project']);
  });

  it('T-4 : clé effacée du coffre → refus « clé de comparaison absente », details.linkKeyMissing ; rien d’écrit, aucune clé tirée', async () => {
    g.rest!.issues.push(...genericIssues(1));
    const id = await createSource();
    await sync(id);
    const before = state(id);
    expect(g.secrets.delete(`connectors/${id}.link-key`)).toBe(true);
    const o = await outcome(id);
    expect(o).toMatchObject({ resolved: false, code: 'VALIDATION', details: { linkKeyMissing: true }, message: expect.stringMatching(/Clé de comparaison absente/) });
    expect(state(id)).toEqual(before);
    expect(linkKeys()).toEqual([]);
  });

  it('T-4 b : deux connexions, mêmes valeurs → empreintes différentes (clé propre à la connexion)', async () => {
    g.rest!.issues.push(...genericIssues(1));
    const id1 = await createSource({ label: 'Tickets 1' });
    await sync(id1);
    const id2 = await createSource({ label: 'Tickets 2', projet: 'autre-projet' });
    await sync(id2);
    expect(bases(id1)).toHaveLength(1);
    expect(bases(id2)).toHaveLength(1);
    expect(bases(id1)[0]).not.toEqual(bases(id2)[0]);
  });

  it('T-4 c : retrait de la connexion → clé de comparaison effacée du coffre', async () => {
    g.rest!.issues.push(...genericIssues(1));
    const id = await createSource();
    await sync(id);
    expect(linkKeys()).toEqual([`connectors/${id}.link-key`]);
    const c = await g.app.call('connectors.get', { id });
    await g.app.call('connectors.archive', { id, rev: c.rev, reason: 'fin' });
    expect(linkKeys()).toEqual([]);
  });

  it('T-4 e : clé tirée au hasard → retirée avec les liens, la clé tirée de nouveau a 43 caractères et diffère', async () => {
    g.rest!.issues.push(...genericIssues(1));
    const id = await createSource();
    await sync(id);
    const name = `connectors/${id}.link-key`;
    const k1 = g.secrets.get(name);
    expect(k1).toMatch(/^[A-Za-z0-9_-]{43}$/);
    db().run('DELETE FROM connector_links WHERE connection_id = ?', id);
    expect(g.secrets.delete(name)).toBe(true);
    await g.app.call('connectors.analyse', { id });
    const k2 = g.secrets.get(name);
    expect(k2).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(k2).not.toBe(k1);
  });

  it('T-4 f : identifiant de clé = HMAC(clé, « project-os/link-key-id »), jamais un morceau de la clé', async () => {
    g.rest!.issues.push(...genericIssues(1));
    const id = await createSource();
    await sync(id);
    const k = g.secrets.get(`connectors/${id}.link-key`)!;
    const kid = createHmac('sha256', k).update('project-os/link-key-id').digest('base64url').slice(0, 8);
    const vals = bases(id).flatMap((b) => Object.values(JSON.parse(b) as Record<string, string>));
    expect(vals.length).toBeGreaterThan(0);
    expect(vals.every((v) => v.startsWith(`hmac1:${kid}:`))).toBe(true);
    expect(vals.some((v) => v.includes(k.slice(0, 8)))).toBe(false);
  });

  it('T-4 d : première analyse dont la lecture échoue (jeton absent) → problème montré, aucune clé tirée', async () => {
    g.rest!.issues.push(...genericIssues(1));
    const id = await createSource({ token: false });
    const o = await outcome(id);
    expect(o.resolved).toBe(true);
    expect((o as { problems: string[] }).problems.length).toBeGreaterThan(0);
    expect(linkKeys()).toEqual([]);
  });
});

describe('CF-Ta : issue de chaque état du coffre', () => {
  for (const auth of ['bearer', 'none'] as const) {
    it(`T-5 (${auth}) : coffre applicatif verrouillé après une application → refus VALIDATION vaultLocked, rien d’écrit ; coffre rendu : analyse reprise`, async () => {
      g.rest!.issues.push(...genericIssues(1));
      const id = await createSource({ auth });
      await sync(id);
      g.rest!.issues[0]!.title = 'Ticket 1 renommé';
      const before = state(id);
      const memory = vault.current;
      const keyBefore = memory.get(`connectors/${id}.link-key`);
      const locked = new AppVaultSecretStore(join(g.env.root, `coffre-${auth}.posvault`));
      locked.create('mot-de-passe-essai');
      locked.lock();
      vault.current = locked;
      const o = await outcome(id);
      vault.current = memory;
      expect(o).toMatchObject({ resolved: false, code: 'VALIDATION', details: { vaultLocked: true } });
      expect(state(id)).toEqual(before);
      expect(memory.get(`connectors/${id}.link-key`)).toBe(keyBefore);
      const a = await g.app.call('connectors.analyse', { id });
      expect([a.problems, a.rows[0]!.status]).toEqual([[], 'update']);
    });
  }

  it('T-5 b1 : aucun coffre en service après une application → refus vaultUnavailable, jamais « clé absente », rien d’écrit', async () => {
    g.rest!.issues.push(...genericIssues(1));
    const id = await createSource({ auth: 'none' });
    await sync(id);
    const before = state(id);
    const memory = vault.current;
    vault.current = refusedSecrets();
    const o = await outcome(id);
    vault.current = memory;
    expect(o).toMatchObject({ resolved: false, code: 'VALIDATION', details: { vaultUnavailable: true } });
    expect((o as { details: Record<string, unknown> }).details.linkKeyMissing).toBeUndefined();
    expect(state(id)).toEqual(before);
  });

  it('T-5 b2 : aucun coffre en service dès la première analyse → refus vaultUnavailable, rien d’écrit, aucune clé', async () => {
    g.rest!.issues.push(...genericIssues(1));
    const memory = vault.current;
    vault.current = refusedSecrets();
    const id = await createSource({ auth: 'none' });
    const o = await outcome(id);
    vault.current = memory;
    expect(o).toMatchObject({ resolved: false, code: 'VALIDATION', details: { vaultUnavailable: true } });
    expect(state(id)).toEqual({ bases: [], syncs: 0 });
    expect(memory.keys('').filter((k) => k.endsWith('.link-key'))).toEqual([]);
  });

  it('T-5 c : clé de comparaison indéchiffrable sur ce poste → refus linkKeyMissing et linkKeyUnreadable, rien d’écrit', async () => {
    let broken = false;
    vault.current = new FileSecretStore(join(g.env.root, 'secrets-essai.json'), plainCipher(() => broken));
    g.rest!.issues.push(...genericIssues(1));
    const id = await createSource();
    await sync(id);
    const before = state(id);
    broken = true;
    const o = await outcome(id);
    expect(o).toMatchObject({ resolved: false, code: 'VALIDATION', details: { linkKeyMissing: true, linkKeyUnreadable: true } });
    expect(state(id)).toEqual(before);
  });

  it('T-5 d : fichier du coffre illisible → erreur du coffre rendue telle quelle (INTERNAL, details.file), jamais « clé absente », rien d’écrit', async () => {
    const file = join(g.env.root, 'secrets-essai.json');
    vault.current = new FileSecretStore(file, plainCipher(() => false));
    g.rest!.issues.push(...genericIssues(1));
    const id = await createSource();
    await sync(id);
    const before = state(id);
    writeFileSync(file, '{ corrompu');
    const o = await outcome(id);
    expect(o).toMatchObject({ resolved: false, code: 'INTERNAL', details: { file } });
    expect((o as { details: Record<string, unknown> }).details.linkKeyMissing).toBeUndefined();
    expect(state(id)).toEqual(before);
  });
});

describe('CF-Ta : clé présente mais qui n’est pas celle des liens (VaultManager du produit)', () => {
  /**
   * Coffre du poste tel que `main.ts` le monte : `VaultManager` dont le trousseau est un `FileSecretStore` d'essai
   * (`secrets.json`) ; le coffre de l'application lui délègue. Une analyse sous le trousseau tire la clé A ; le coffre
   * applicatif créé, l'application tire la clé B et fait les liens sous B ; puis (e) la migration guidée recopie A sur B,
   * ou (f) le retrait de la déclaration rend le trousseau, qui garde A. Changement distant seul : jamais un conflit inventé.
   */
  async function keyAThenLinksUnderB(): Promise<{ id: string; mgr: VaultManager }> {
    const settings = join(g.env.root, 'reglages');
    const mgr = new VaultManager({ settingsDir: settings, osStore: new FileSecretStore(join(settings, 'secrets.json'), plainCipher(() => false)) });
    vault.current = mgr.store;
    g.rest!.issues.push(...genericIssues(1));
    const id = await createSource({ auth: 'none' });
    await g.app.call('connectors.analyse', { id }); // clé A, dans le trousseau ; rien n'est appliqué
    mgr.create({ password: 'mot-de-passe-essai' }); // coffre applicatif actif, vide
    await sync(id); // clé B dans le coffre applicatif ; liens sous B
    expect(hashedOnly(id)).toBe(true);
    return { id, mgr };
  }
  async function refusedAsForeignKey(id: string, mgr: VaultManager) {
    g.rest!.issues[0]!.title = 'Ticket 1 renommé dans l’outil';
    const before = state(id);
    const o = await outcome(id);
    mgr.dispose();
    expect(o).toMatchObject({ resolved: false, code: 'VALIDATION', details: { linkKeyMissing: true, linkKeyMismatch: true }, message: expect.stringMatching(/n’est pas celle des liens/) });
    expect(state(id)).toEqual(before);
  }

  it('T-5 e : migration guidée du trousseau vers le coffre applicatif : le coffre l’emporte (D-223), la clé B des liens est gardée → analyse reprise, aucun refus', async () => {
    // Avant D-223, la migration recopiait A sur B (« la clé A remplace B ») et l’analyse était refusée (linkKeyMismatch) :
    // le propriétaire a tranché « le coffre l’emporte », la clé des liens n’est plus jamais remplacée par la migration.
    const { id, mgr } = await keyAThenLinksUnderB();
    const keyB = mgr.store.get(`connectors/${id}.link-key`);
    expect(mgr.migrateSecrets().migratedKeys).toBe(1);
    expect(mgr.store.get(`connectors/${id}.link-key`)).toBe(keyB);
    g.rest!.issues[0]!.title = 'Ticket 1 renommé dans l’outil';
    const a = await g.app.call('connectors.analyse', { id });
    mgr.dispose();
    expect([a.problems, a.rows[0]!.status]).toEqual([[], 'update']);
  });

  it('T-5 f : retrait de la déclaration du coffre applicatif (retour au trousseau, clé A) → refus linkKeyMismatch, rien d’écrit', async () => {
    const { id, mgr } = await keyAThenLinksUnderB();
    mgr.forget();
    await refusedAsForeignKey(id, mgr);
  });
});

describe('CF-Ta : genre d’une connexion déjà synchronisée (source ↔ fichier)', () => {
  const davSheet = (name: string) => ({
    remote: { kind: 'webdav' as const, url: `${g.dav.url}/dav/${name}`, auth: 'none' as const },
    spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title' as const, column: 'Titre', master: 'file' as const }] },
  });
  const tryUpdate = (p: Record<string, unknown>) =>
    g.app.call('connectors.update', p as never).then(
      () => ({ refused: false as const }),
      (e: { code?: string; message?: string }) => ({ refused: true as const, code: e.code, message: e.message }),
    );

  it('T-7 : source synchronisée changée en fichier WebDAV par connectors.update → refus VALIDATION, connexion et liens inchangés', async () => {
    g.rest!.issues.push(...genericIssues(1));
    const id = await createSource({ auth: 'none' });
    await sync(id);
    g.dav.set({ auth: null });
    g.dav.put('/dav/t7.csv', CSV_BOM + csvLines([['Référence', 'Titre'], ['1', 'Ticket 1 renommé dans le fichier']]));
    const c = await g.app.call('connectors.get', { id });
    const before = state(id);
    const r = await tryUpdate({ id, rev: c.rev, ...davSheet('t7.csv') });
    expect(r).toMatchObject({ refused: true, code: 'VALIDATION', message: expect.stringMatching(/genre d’une connexion déjà synchronisée/) });
    expect((await g.app.call('connectors.get', { id })).remote?.kind).toBe('rest');
    expect(state(id)).toEqual(before);
    const a = await g.app.call('connectors.analyse', { id });
    expect([a.problems, a.rows.map((x) => x.status)]).toEqual([[], ['unchanged']]);
  });

  it('T-7 b : fichier WebDAV synchronisé changé en source par connectors.update → refus VALIDATION, base en clair inchangée', async () => {
    g.dav.set({ auth: null });
    g.dav.put('/dav/t7b.csv', CSV_BOM + csvLines([['Référence', 'Titre'], ['', `Ligne ${SENT}-W`]]));
    const f = await g.app.call('connectors.create', { projectId: g.projectId, kind: 'spreadsheet', label: 'Partagé', ...davSheet('t7b.csv') });
    await sync(f.id);
    const before = state(f.id);
    expect(before.bases.some((b) => b.includes(`${SENT}-W`))).toBe(true);
    const src = sourceCreateRequest({
      projectId: g.projectId, label: 'Partagé', typeKey: 'action', kind: 'rest', url: g.rest!.base, auth: 'none',
      source: { descriptor: GENERIC_DESCRIPTOR.id, version: 1, params: { projet: GENERIC_PROJECT } },
      fields: [{ target: 'title', column: 'Titre' }],
    });
    const c = await g.app.call('connectors.get', { id: f.id });
    const r = await tryUpdate({ id: f.id, rev: c.rev, remote: src.remote, spreadsheet: src.spreadsheet });
    expect(r).toMatchObject({ refused: true, code: 'VALIDATION', message: expect.stringMatching(/genre d’une connexion déjà synchronisée/) });
    expect((await g.app.call('connectors.get', { id: f.id })).remote?.kind).toBe('webdav');
    expect(state(f.id)).toEqual(before);
    expect(linkKeys()).toEqual([]);
  });

  it('T-7 c : source jamais synchronisée changée en fichier WebDAV → acceptée (aucun lien, aucune base à relire)', async () => {
    const id = await createSource({ auth: 'none' });
    const c = await g.app.call('connectors.get', { id });
    expect(await tryUpdate({ id, rev: c.rev, ...davSheet('t7c.csv') })).toEqual({ refused: false });
    expect((await g.app.call('connectors.get', { id })).remote?.kind).toBe('webdav');
  });
});

describe('CF-Ta : hors des sources, comportement inchangé', () => {
  it('T-6 : tableur local → base en clair, trace avec les valeurs, aucune clé de comparaison', async () => {
    const id = await localSheet('local.csv', `Ligne ${SENT}-L`);
    const s = await sync(id);
    expect(bases(id).some((b) => b.includes(`${SENT}-L`))).toBe(true);
    const d = await g.app.call('connectors.getSync', { id: s.id });
    expect(d.valuesWithheld).toBeUndefined();
    expect(JSON.stringify(d.rows)).toContain(`${SENT}-L`);
    expect(linkKeys()).toEqual([]);
  });

  it('T-6 b : tableur local sans coffre en service → analyse et application inchangées, base en clair', async () => {
    vault.current = refusedSecrets();
    const id = await localSheet('local.csv', 'Ligne locale');
    await sync(id);
    expect(bases(id).some((b) => b.includes('Ligne locale'))).toBe(true);
  });

  async function secondAnalysisUnchanged(id: string) {
    await sync(id);
    expect(bases(id).some((b) => b.includes(HMAC_TITLE))).toBe(true);
    const again = await g.app.call('connectors.analyse', { id });
    expect(again.problems).toEqual([]);
    expect(again.rows.map((r) => r.status)).toEqual(['unchanged']);
  }

  it('T-6 c (tableur local) : valeur « hmac1:… » → gardée en clair ; seconde analyse sans problème, ligne inchangée', async () => {
    await secondAnalysisUnchanged(await localSheet('local-hmac.csv', HMAC_TITLE));
  });

  it('T-6 c (agenda ICS entrant) : événement « hmac1:… » → gardé en clair ; seconde analyse sans problème, ligne inchangée', async () => {
    const file = join(g.env.root, 'agenda-hmac.ics');
    writeFileSync(file, ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:x@example.invalid', `SUMMARY:${HMAC_TITLE}`, 'DTSTART;VALUE=DATE:20261020', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'));
    const c = await g.app.call('connectors.create', {
      projectId: g.projectId,
      kind: 'calendar',
      label: 'Agenda entrant',
      filePath: file,
      calendar: { direction: 'incoming', typeKey: 'action', fields: [{ target: 'title', column: 'Titre' }] },
    });
    await secondAnalysisUnchanged(c.id);
  });

  it('T-6 c (fichier WebDAV) : valeur « hmac1:… » → gardée en clair ; seconde analyse sans problème, ligne inchangée', async () => {
    g.dav.set({ auth: null });
    g.dav.put('/dav/hmac.csv', CSV_BOM + csvLines([['Référence', 'Titre'], ['', HMAC_TITLE]]));
    const c = await g.app.call('connectors.create', {
      projectId: g.projectId,
      kind: 'spreadsheet',
      label: 'Partagé',
      remote: { kind: 'webdav', url: `${g.dav.url}/dav/hmac.csv`, auth: 'none' },
      spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] },
    });
    await secondAnalysisUnchanged(c.id);
  });
});
