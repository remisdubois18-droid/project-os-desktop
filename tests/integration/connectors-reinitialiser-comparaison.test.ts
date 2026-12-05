/**
 * « Réinitialiser la comparaison » d'une source entrante (UC-39 ; CF-FINALISATION, tranche T1 = CF-Tb de la fiche
 * `connecteurs-familles`, §2.20 point 5 et §3.5 ; corrections C3 et C4 de la relecture du moment A) : quand la clé de
 * comparaison d'une connexion manque, est indéchiffrable sur ce poste, ou n'est pas celle des liens, l'analyse est refusée
 * (CF-Ta) ; `connectors.rekeyLinks` en sort, par l'administrateur seulement : l'entrée illisible est effacée, chaque base des
 * liens est marquée `rekeyed` (liens gardés, aucun objet touché), aucune clé n'est tirée (l'analyse suivante le fait), et un
 * champ dont les deux valeurs diffèrent devient un **conflit** à arbitrer, jamais un écrasement silencieux. Refus nommés :
 * clé lisible (`linkKeyPresent`), coffre verrouillé, aucun coffre, `rev` ancienne (`CONFLICT`), compte non administrateur
 * (refus inscrit). L'historique et la trace ne portent ni clé, ni identifiant de clé, ni empreinte, ni valeur reçue.
 *
 * Chaque essai cite les défauts nommés qu'il rend rouges (fiche §3.5, tableau de CF-Tb ; D-T7i et D-T7j ajoutés par T1).
 * Coffre et source : ceux de `connectors-valeurs-recues.test.ts` (classes du produit, serveur REST simulé, descripteur
 * générique injecté).
 */
import { createHmac } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FileSecretStore, MemorySecretStore, type SecretCipher } from '../../src/backend/app/secrets';
import { AppVaultSecretStore, DelegatingSecretStore, VaultManager, refusedSecrets } from '../../src/backend/app/vault';
import { ACCESS_RULES } from '../../src/backend/modules/access/service';
import type { UsageContext } from '../../src/backend/modules/connectors/usable';
import type { SyncChoices } from '../../src/core/contracts/api/connectors';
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
const SENT = 'SENTINELLE-9c1e';
const REKEYED = 'rekeyed';

async function createSource(label = 'Tickets', projet = GENERIC_PROJECT): Promise<string> {
  const c = await g.app.call(
    'connectors.create',
    sourceCreateRequest({
      projectId: g.projectId,
      label,
      typeKey: 'action',
      kind: 'rest',
      url: g.rest!.base,
      auth: 'none',
      source: { descriptor: GENERIC_DESCRIPTOR.id, version: 1, params: { projet } },
      fields: [
        { target: 'title', column: 'Titre' },
        { target: 'state', column: 'Statut' },
      ],
      valueMappings: { state: { opened: 'a_faire', closed: 'terminee' } },
    }),
  );
  return c.id;
}
const db = () => g.access.requireSession().db;
const keyName = (id: string) => `connectors/${id}.link-key`;
const kidOf = (k: string) => createHmac('sha256', k).update('project-os/link-key-id').digest('base64url').slice(0, 8);
const bases = (id: string) => db().all<{ base: string }>('SELECT base FROM connector_links WHERE connection_id = ? ORDER BY entry_key', id).map((l) => l.base);
const baseValues = (id: string) => bases(id).flatMap((b) => Object.values(JSON.parse(b) as Record<string, unknown>));
const rev = async (id: string) => (await g.app.call('connectors.get', { id })).rev;
const titles = () => db().all<{ title: string }>("SELECT title FROM items WHERE type_key = 'action' ORDER BY ref").map((r) => r.title);
const state = (id: string) => ({
  bases: bases(id),
  links: db().get<{ n: number }>('SELECT COUNT(*) AS n FROM connector_links WHERE connection_id = ?', id)!.n,
  syncs: db().get<{ n: number }>('SELECT COUNT(*) AS n FROM connector_syncs WHERE connection_id = ?', id)!.n,
  rev: db().get<{ rev: number }>('SELECT rev FROM connector_connections WHERE id = ?', id)!.rev,
  titles: titles(),
});
const linkKeys = () => g.secrets.keys('').filter((k) => k.endsWith('.link-key'));
/** Événements d'historique de la connexion (texte brut de chaque ligne). */
const eventsText = (id: string) => JSON.stringify(db().all<Record<string, unknown>>('SELECT * FROM events WHERE entity_id = ? ORDER BY seq', id));
async function sync(id: string, choices?: SyncChoices) {
  const a = await g.app.call('connectors.analyse', { id, ...(choices ? { choices } : {}) });
  expect(a.problems).toEqual([]);
  return g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, ...(choices ? { choices } : {}), confirmDecisionsTaken: true });
}
type Outcome = { resolved: true; value: unknown } | { resolved: false; code?: string; details: Record<string, unknown>; message?: string };
const settle = (p: Promise<unknown>): Promise<Outcome> =>
  p.then(
    (value) => ({ resolved: true as const, value }),
    (e: { code?: string; message?: string; details?: Record<string, unknown> }) => ({ resolved: false as const, code: e.code, details: e.details ?? {}, message: e.message }),
  );
const analyse = (id: string) => settle(g.app.call('connectors.analyse', { id }));
const rekey = async (id: string, r?: number) => settle(g.app.call('connectors.rekeyLinks', { id, rev: r ?? (await rev(id)) }));

/**
 * Chiffrement d'essai qui marque chaque valeur de la « session » qui l'a chiffrée : une valeur d'une autre session est
 * indéchiffrable (cas « autre session ou autre poste »), une valeur chiffrée par la session courante se relit.
 */
function sessionCipher(): SecretCipher & { session: string } {
  const c = {
    session: 'A',
    available: () => true,
    encrypt: (p: string) => Buffer.from(`${c.session}:${p}`, 'utf8'),
    decrypt: (b: Buffer) => {
      const t = b.toString('utf8');
      if (!t.startsWith(`${c.session}:`)) throw new Error('déchiffrement impossible (autre session)');
      return t.slice(c.session.length + 1);
    },
  };
  return c;
}

/** Deux tickets appliqués ; le titre du premier changé dans Project OS (la source garde le sien). */
async function twoAppliedOneChangedLocally(): Promise<string> {
  g.rest!.issues.push(...genericIssues(2));
  const id = await createSource();
  await sync(id);
  const first = (await g.app.call('items.list', { projectId: g.projectId })).find((i) => i.title === 'Ticket 1')!;
  await g.app.call('items.update', { id: first.id, rev: first.rev, title: `Local ${SENT}` });
  return id;
}

describe('CF-Tb : réinitialiser la comparaison après une clé effacée', () => {
  it('T-7 : clé effacée → refus ; rev ancienne → CONFLICT ; réinitialisation → { id, rev, reset }, liens gardés et marqués ; conflit sur le seul champ qui diffère, arbitré « source » ; puis tout inchangé — D-T7a, D-T7b, D-T7c, D-T8d', async () => {
    const id = await twoAppliedOneChangedLocally();
    const k1 = g.secrets.get(keyName(id))!;
    expect(g.secrets.delete(keyName(id))).toBe(true);
    expect(await analyse(id)).toMatchObject({ resolved: false, code: 'VALIDATION', details: { linkKeyMissing: true } });

    // D-T7c « rev non contrôlée » : une révision ancienne (lue avant un renommage) est refusée, rien n'est changé.
    const stale = await rev(id);
    await g.app.call('connectors.update', { id, rev: stale, label: 'Tickets' });
    const before = state(id);
    expect(before.rev).toBe(stale + 1);
    expect(await rekey(id, stale)).toMatchObject({ resolved: false, code: 'CONFLICT' });
    expect(state(id)).toEqual(before);

    // D-T8d « résultat ConnectorSummary » : exactement id, rev, reset.
    const r = await rekey(id);
    expect(r.resolved).toBe(true);
    const value = (r as { value: Record<string, unknown> }).value;
    expect(Object.keys(value).sort()).toEqual(['id', 'reset', 'rev']);
    expect(value).toEqual({ id, rev: before.rev + 1, reset: 2 });
    // D-T7b « liens supprimés au lieu d'être marqués » : deux liens gardés, chaque champ marqué ; aucune clé tirée.
    expect(state(id)).toMatchObject({ links: 2, syncs: before.syncs, rev: before.rev + 1, titles: before.titles });
    expect(baseValues(id).length).toBeGreaterThan(0);
    expect(baseValues(id).every((v) => v === REKEYED)).toBe(true);
    expect(linkKeys()).toEqual([]);

    // D-T7a « rekeyed lu comme jamais synchronisé » : aucune création, conflit sur le seul titre qui diffère, rien d'écrit.
    const a = await g.app.call('connectors.analyse', { id });
    expect(a.problems).toEqual([]);
    expect(a.rows.map((x) => x.status).sort()).toEqual(['conflict', 'unchanged']);
    const conflictRow = a.rows.find((x) => x.status === 'conflict')!;
    const changes = conflictRow.changes.filter((c) => c.direction !== 'none');
    expect(changes.map((c) => [c.target, c.direction])).toEqual([['title', 'conflict']]);
    expect(titles()).toEqual(before.titles);
    const k2 = g.secrets.get(keyName(id));
    expect(k2).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(k2).not.toBe(k1);

    // Arbitrage « source » appliqué : bases refaites sous la clé neuve ; analyse suivante : deux lignes inchangées.
    await sync(id, { conflicts: { [changes[0]!.conflictId!]: 'file' } } as SyncChoices);
    expect(titles()).toEqual(['Ticket 1', 'Ticket 2']);
    expect(baseValues(id).every((v) => typeof v === 'string' && v.startsWith(`hmac1:${kidOf(k2!)}:`))).toBe(true);
    const again = await g.app.call('connectors.analyse', { id });
    expect([again.problems, again.rows.map((x) => x.status)]).toEqual([[], ['unchanged', 'unchanged']]);

    // C4 : l'historique de la connexion ne porte ni clé, ni identifiant de clé, ni empreinte, ni valeur reçue ou locale.
    const text = eventsText(id);
    expect(text).toMatch(/Comparaison de la connexion « Tickets » réinitialisée : 2 liens à comparer de nouveau/);
    for (const forbidden of [k1, k2!, kidOf(k1), kidOf(k2!), 'hmac1:', SENT, REKEYED]) expect({ forbidden, found: text.includes(forbidden) }).toEqual({ forbidden, found: false });
  });

  it('T-7 b : clé indéchiffrable (autre session) → refus ; réinitialisation permise, entrée illisible effacée ; clé neuve, ligne inchangée — D-T7e, D-T7f, D-T7b', async () => {
    const cipher = sessionCipher();
    vault.current = new FileSecretStore(join(g.env.root, 'secrets-essai.json'), cipher);
    g.rest!.issues.push(...genericIssues(1));
    const id = await createSource();
    await sync(id);
    cipher.session = 'B';
    expect(await analyse(id)).toMatchObject({ resolved: false, code: 'VALIDATION', details: { linkKeyMissing: true, linkKeyUnreadable: true } });
    const before = state(id);
    // D-T7e « clé illisible refusée ».
    expect(await rekey(id)).toMatchObject({ resolved: true, value: { id, rev: before.rev + 1, reset: 1 } });
    // D-T7f « entrée illisible gardée ».
    expect(linkKeys()).toEqual([]);
    expect(state(id)).toMatchObject({ links: 1, syncs: before.syncs, titles: before.titles });
    expect(baseValues(id).every((v) => v === REKEYED)).toBe(true);
    const a = await g.app.call('connectors.analyse', { id });
    expect([a.problems, a.rows.map((x) => x.status)]).toEqual([[], ['unchanged']]);
    expect(g.secrets.get(keyName(id))).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('T-7 c : clé lisible → linkKeyPresent ; coffre verrouillé → vaultLocked ; aucun coffre → vaultUnavailable ; coffre illisible → erreur du coffre ; rien de changé — D-T7d, D-T7h', async () => {
    const file = join(g.env.root, 'secrets-essai.json');
    const cipher = sessionCipher();
    const fileStore = new FileSecretStore(file, cipher);
    vault.current = fileStore;
    g.rest!.issues.push(...genericIssues(1));
    const id = await createSource();
    await sync(id);
    const before = state(id);
    const key = g.secrets.get(keyName(id));

    // D-T7d « réinitialisation permise avec une clé lisible ».
    const present = await rekey(id);
    expect(present).toMatchObject({ resolved: false, code: 'VALIDATION', details: { linkKeyPresent: true } });
    expect(state(id)).toEqual(before);

    // Coffre applicatif verrouillé : refus du coffre tel quel (jamais lu comme une clé illisible à effacer).
    const locked = new AppVaultSecretStore(join(g.env.root, 'coffre.posvault'));
    locked.create('mot-de-passe-essai');
    locked.lock();
    vault.current = locked;
    expect(await rekey(id)).toMatchObject({ resolved: false, code: 'VALIDATION', details: { vaultLocked: true } });
    // D-T7h « coffre hors service non vérifié ».
    vault.current = refusedSecrets();
    const none = await rekey(id);
    expect(none).toMatchObject({ resolved: false, code: 'VALIDATION', details: { vaultUnavailable: true } });
    expect((none as { details: Record<string, unknown> }).details.linkKeyMissing).toBeUndefined();
    // Fichier du coffre illisible : erreur du coffre rendue telle quelle, jamais une entrée effacée.
    vault.current = fileStore;
    const saved = (await import('node:fs')).readFileSync(file, 'utf8');
    writeFileSync(file, '{ corrompu');
    expect(await rekey(id)).toMatchObject({ resolved: false, code: 'INTERNAL', details: { file } });
    writeFileSync(file, saved);

    expect(state(id)).toEqual(before);
    expect(g.secrets.get(keyName(id))).toBe(key);
  });

  it('T-7 c3 : lecture de la clé en échec pour une autre cause (trousseau qui ne répond pas) → erreur remontée (INTERNAL), clé jamais effacée, rien de changé — D-T7g', async () => {
    g.rest!.issues.push(...genericIssues(1));
    const id = await createSource();
    await sync(id);
    const memory = vault.current;
    const key = memory.get(keyName(id));
    const before = state(id);
    // Coffre dont la lecture échoue sans viser cette clé (erreur du trousseau), mais dont l'effacement marcherait.
    vault.current = {
      available: () => true,
      set: (k, v) => memory.set(k, v),
      get: () => {
        throw new Error('Le trousseau du système ne répond pas.');
      },
      delete: (k) => memory.delete(k),
      keys: (prefix) => memory.keys(prefix),
    };
    const r = await rekey(id);
    vault.current = memory;
    // Erreur brute : rendue par le répartiteur comme erreur interne (jamais lue comme une clé illisible à effacer).
    expect(r).toMatchObject({ resolved: false, code: 'INTERNAL' });
    expect(memory.get(keyName(id))).toBe(key);
    expect(state(id)).toEqual(before);
  });

  it('T-7 c2 (choix de la session) : rien à réinitialiser (clé absente, aucun lien en empreinte) → refus nothingToReset ; deuxième réinitialisation refusée de même', async () => {
    g.rest!.issues.push(...genericIssues(1));
    const fresh = await createSource('Jamais analysée', 'autre-projet');
    const r0 = await rev(fresh);
    expect(await rekey(fresh)).toMatchObject({ resolved: false, code: 'VALIDATION', details: { nothingToReset: true } });
    expect(await rev(fresh)).toBe(r0);
    const id = await createSource();
    await sync(id);
    g.secrets.delete(keyName(id));
    expect(await rekey(id)).toMatchObject({ resolved: true });
    const after = state(id);
    expect(await rekey(id)).toMatchObject({ resolved: false, code: 'VALIDATION', details: { nothingToReset: true } });
    expect(state(id)).toEqual(after);
  });

  it('T-7 d (C3) : clé présente mais d’un autre identifiant (retrait de la déclaration du coffre) → réinitialisation permise, clé présente gardée ; changement distant → conflit à arbitrer — D-T7i', async () => {
    const settings = join(g.env.root, 'reglages');
    const plain: SecretCipher = { available: () => true, encrypt: (p) => Buffer.from(`v1:${p}`, 'utf8'), decrypt: (b) => b.toString('utf8').slice(3) };
    const mgr = new VaultManager({ settingsDir: settings, osStore: new FileSecretStore(join(settings, 'secrets.json'), plain) });
    try {
      vault.current = mgr.store;
      g.rest!.issues.push(...genericIssues(1));
      const id = await createSource();
      await g.app.call('connectors.analyse', { id }); // clé A, dans le trousseau
      mgr.create({ password: 'mot-de-passe-essai' });
      await sync(id); // clé B, liens sous B
      const keyB = mgr.store.get(keyName(id))!;
      mgr.forget(); // retour au trousseau : clé A
      const keyA = mgr.store.get(keyName(id))!;
      expect(keyA).not.toBe(keyB);
      g.rest!.issues[0]!.title = `Distant ${SENT}`;
      expect(await analyse(id)).toMatchObject({ resolved: false, details: { linkKeyMissing: true, linkKeyMismatch: true } });
      const before = state(id);
      // D-T7i « clé d'un autre identifiant refusée ou effacée ».
      expect(await rekey(id)).toMatchObject({ resolved: true, value: { id, rev: before.rev + 1, reset: 1 } });
      expect(mgr.store.get(keyName(id))).toBe(keyA);
      expect(baseValues(id).every((v) => v === REKEYED)).toBe(true);
      const a = await g.app.call('connectors.analyse', { id });
      expect(a.problems).toEqual([]);
      expect(a.rows.map((x) => x.status)).toEqual(['conflict']);
      expect(titles()).toEqual(before.titles);
      const text = eventsText(id);
      for (const forbidden of [keyA, keyB, kidOf(keyA), kidOf(keyB), 'hmac1:', SENT]) expect({ forbidden, found: text.includes(forbidden) }).toEqual({ forbidden, found: false });
    } finally {
      mgr.dispose();
    }
  });
});

describe('CF-Tb : portée et accès', () => {
  it('T-8 a : règle du catalogue : précisée, nature admin, groupe connectors, cible celle de connectors.setPolicy — D-T8a, D-T8c', () => {
    const r = ACCESS_RULES.get('connectors.rekeyLinks');
    expect(r, 'connectors.rekeyLinks absente de l’API').toBeDefined();
    const policy = ACCESS_RULES.get('connectors.setPolicy')!;
    expect([r!.status, r!.nature, r!.group, r!.always ?? null]).toEqual(['precise', 'admin', 'connectors', null]);
    expect(r!.target).toEqual(policy.target);
  });

  it('T-8 b : compte non administrateur (lecture et écriture sur l’espace) → FORBIDDEN, refus inscrit, rien de changé ; le propriétaire réinitialise — mutation « action permise hors administrateur »', async () => {
    g.rest!.issues.push(...genericIssues(1));
    const id = await createSource();
    await sync(id);
    g.secrets.delete(keyName(id));
    const owner = (await g.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const paul = await g.app.call('access.createAccount', { name: 'Paul' });
    const ws = { kind: 'workspace' } as const;
    const role = await g.app.call('access.createRole', {
      name: 'Contributeur',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: ws },
        { grant: { kind: 'nature', nature: 'write' }, scope: ws },
      ],
    });
    await g.app.call('access.assign', { accountId: paul.id, roleId: role.id, scope: ws });
    await g.app.call('access.selectAccount', { accountId: paul.id });
    const before = state(id);
    const denials = () => db().all<{ data: string }>("SELECT data FROM events WHERE entity_kind = 'access_denial' AND entity_id = 'connectors.rekeyLinks'").length;
    const d0 = denials();
    expect(await rekey(id, before.rev)).toMatchObject({ resolved: false, code: 'FORBIDDEN' });
    expect(denials()).toBe(d0 + 1);
    expect(state(id)).toEqual(before);
    await g.app.call('access.selectAccount', { accountId: owner.id });
    expect(await rekey(id, before.rev)).toMatchObject({ resolved: true, value: { id, rev: before.rev + 1, reset: 1 } });
  });

  it('T-10 : connexion qui n’est pas une source → VALIDATION ; connexion retirée → IMMUTABLE ; rien de changé', async () => {
    const file = join(g.env.root, 'local.csv');
    writeFileSync(file, CSV_BOM + csvLines([['Référence', 'Titre'], ['', 'Ligne locale']]));
    const local = await g.app.call('connectors.create', {
      projectId: g.projectId,
      kind: 'spreadsheet',
      label: 'Local',
      filePath: file,
      spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] },
    });
    await sync(local.id);
    const beforeLocal = state(local.id);
    expect(await rekey(local.id)).toMatchObject({ resolved: false, code: 'VALIDATION' });
    expect(state(local.id)).toEqual(beforeLocal);

    g.rest!.issues.push(...genericIssues(1));
    const id = await createSource();
    await sync(id);
    g.secrets.delete(keyName(id));
    await g.app.call('connectors.archive', { id, rev: await rev(id), reason: 'fin' });
    const before = state(id);
    expect(await rekey(id)).toMatchObject({ resolved: false, code: 'IMMUTABLE' });
    expect(state(id)).toEqual(before);
  });

  it('T-6 d : tableur local dont une cellule vaut « rekeyed » → une valeur, jamais le marqueur (lu seulement avec une empreinte) — D-T7j', async () => {
    const file = join(g.env.root, 'local-rekeyed.csv');
    writeFileSync(file, CSV_BOM + csvLines([['Référence', 'Titre'], ['', REKEYED]]));
    const c = await g.app.call('connectors.create', {
      projectId: g.projectId,
      kind: 'spreadsheet',
      label: 'Local',
      filePath: file,
      spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] },
    });
    await sync(c.id);
    expect(bases(c.id).some((b) => b.includes(REKEYED))).toBe(true);
    const item = (await g.app.call('items.list', { projectId: g.projectId })).find((i) => i.title === REKEYED)!;
    await g.app.call('items.update', { id: item.id, rev: item.rev, title: 'Titre changé dans Project OS' });
    const a = await g.app.call('connectors.analyse', { id: c.id });
    const changes = a.rows.flatMap((r) => r.changes.filter((x) => x.direction !== 'none').map((x) => [x.target, x.direction]));
    // Seul Project OS a changé depuis la base « rekeyed » (une valeur) ; le fichier est maître : retour à la valeur du fichier.
    expect(changes).toEqual([['title', 'to_project']]);
  });
});
