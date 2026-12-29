/**
 * Moteur des sources entrantes réseau, source REST décrite en lecture seule (fiche `connecteurs-familles` §2.3 à §2.6,
 * §2.18 et §3.2, tranche CF1a), dans l'application réelle contre le serveur REST simulé local (profil générique) qui
 * enregistre chaque requête. Aucune entrée de catalogue n'est activable dans la version : l'entrée d'essai activable et le
 * descripteur d'essai sont injectés par le contexte de la règle d'usage (`useGuardEnvironment({ usage, rest: true })`),
 * le même pour la règle (règles 5 et 6) et pour la lecture.
 *
 * Essais : R-1, R-2, R-3 (dont le quota qui baisse à chaque requête, relecture v13 tour 3, défaut 1), R-4 b, R-5 a et b,
 * R-6, R-7, R-8, R-9 b. R-5 b observe la borne passée à chaque échange : `vi.mock` de `remote.ts` remplace `exchange` par
 * une enveloppe qui note `opts.maxBytes` et la taille du corps rendu, puis appelle l'échange réel ; les autres cas n'en
 * sont pas changés. La même enveloppe appelle `seen.afterExchange` après chaque échange : R-6 (« épuisé entre deux pages »)
 * y avance une horloge d'essai (`Date.now` remplacé), sans délai réel (relecture 3, défaut 3). Chaque cas R-7 démarre son propre serveur, neuf (origine jamais jointe dans ce fichier).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONNECTOR_MAX_BYTES, type ConnectorAnalysis, type RemoteConfig, type SyncChoices } from '../../src/core/contracts/api/connectors';
import { connectorActivatable } from '../../src/core/connectors/catalog';
import { policyVerdict } from '../../src/core/connectors/policy';
import { exchangeTyped } from '../../src/backend/modules/connectors/remote';
import type { UsageContext } from '../../src/backend/modules/connectors/usable';
import { probeRest, readRest } from '../../src/backend/modules/connectors/sources/rest';
import type { SourceReadContext } from '../../src/backend/modules/connectors/sources/index';
import { sourceCreateRequest, type SourceCreateInput } from '../../src/renderer/features/connectors/sources/source-choice';
import { startSimulatedRest, type SimulatedRest } from '../helpers/simulated/rest-server';
import { GENERIC_DESCRIPTOR, GENERIC_PROJECT, genericIssues } from '../helpers/simulated/rest-profiles/generique';
import { expectRefusedEverywhere, storeForm, useGuardEnvironment } from './connectors-usage-guard-commun';

/* -------------------------------------------------------------- Observation de l'échange (R-5 b) */
const seen = vi.hoisted(() => ({ calls: [] as { maxBytes: number | undefined; got: number | null }[], afterExchange: null as null | (() => void) }));
vi.mock('../../src/backend/modules/connectors/remote', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/backend/modules/connectors/remote')>();
  return {
    ...real,
    exchange: async (...args: Parameters<typeof real.exchange>) => {
      const call = { maxBytes: args[6]?.maxBytes, got: null as number | null };
      seen.calls.push(call);
      const res = await real.exchange(...args);
      call.got = res.body.length;
      seen.afterExchange?.();
      return res;
    },
  };
});

/* ------------------------------------------------- Entrée d'essai activable, descripteur d'essai */
const ctl = { activatable: true, version: 1 };
const ENTRY = 'essai-rest';
const descriptorNow = () => ({ ...GENERIC_DESCRIPTOR, version: ctl.version });
const usage: UsageContext = {
  activatable: (entry) => (entry === ENTRY ? ctl.activatable : connectorActivatable(entry)),
  entryOfDescriptor: (id) => (id === GENERIC_DESCRIPTOR.id ? ENTRY : null),
  descriptorOf: (id) => (id === GENERIC_DESCRIPTOR.id ? { descriptor: descriptorNow(), entryId: ENTRY, activatable: ctl.activatable, origin: 'fourni' } : null),
};
const g = useGuardEnvironment({ usage, rest: true });
const rest = (): SimulatedRest => g.rest!;

const TOKEN = 'jeton-essai-4242';
const FIELDS = [
  { target: 'title', column: 'Titre' },
  { target: 'state', column: 'Statut' },
];
const STATES = { state: { opened: 'a_faire', closed: 'terminee' } };
const SOURCE_MANUAL = 'Une source d’enregistrements se synchronise sur confirmation dans cette version.';
const NOT_TESTED = /^Ce connecteur n’est pas encore testé : il ne peut pas être utilisé\. Rien n’est lu ni écrit\.$/;

beforeEach(() => {
  ctl.activatable = true;
  ctl.version = 1;
  rest().set({ auth: `bearer:${TOKEN}`, pageSize: 2 });
  seen.calls.length = 0;
  seen.afterExchange = null;
});

function request(over: Partial<SourceCreateInput> = {}) {
  return sourceCreateRequest({
    projectId: g.projectId,
    label: 'Tickets de l’outil',
    typeKey: 'action',
    kind: 'rest',
    url: rest().base,
    auth: 'bearer',
    source: { descriptor: GENERIC_DESCRIPTOR.id, version: 1, params: { projet: GENERIC_PROJECT } },
    fields: FIELDS,
    valueMappings: STATES,
    ...over,
  });
}

async function createSource(over: Partial<SourceCreateInput> = {}): Promise<string> {
  const c = await g.app.call('connectors.create', request(over));
  await g.app.call('connectors.setSecret', { id: c.id, secret: TOKEN });
  return c.id;
}

async function analyse(id: string, choices?: SyncChoices): Promise<ConnectorAnalysis> {
  return g.app.call('connectors.analyse', { id, ...(choices ? { choices } : {}) });
}

async function sync(id: string) {
  const a = await analyse(id);
  expect(a.problems, 'analyse sans problème').toEqual([]);
  return g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
}

const gc = () => (globalThis as { gc?: () => void }).gc?.();
/** Mémoire comptée : tas JavaScript et tampons (`ArrayBuffer`, où arrivent les octets reçus). */
const used = () => {
  const m = process.memoryUsage();
  return m.heapUsed + m.arrayBuffers;
};
/**
 * Pic de mémoire pendant `run` (au-dessus de la mesure de départ), sondé avec `gc` toutes les 20 ms environ, comme
 * `peakHeapDuring` de `backup-export-stream.test.ts` : ce qui est gardé pendant la lecture compte, pas seulement ce qui
 * reste après. `gc` est exigé (sans lui, la mesure ne dirait rien).
 */
async function peakDuring<T>(run: () => Promise<T>): Promise<{ peak: number; value: T }> {
  const collect = (globalThis as { gc?: () => void }).gc;
  if (!collect) throw new Error('`gc` absent : lancer Vitest avec --expose-gc.');
  collect();
  const base = used();
  let peak = base;
  let done = false;
  const p = run().finally(() => (done = true));
  let last = 0;
  while (!done) {
    if (Date.now() - last > 20) {
      collect();
      last = Date.now();
      peak = Math.max(peak, used());
    }
    await new Promise((r) => setImmediate(r));
  }
  const value = await p;
  // Dernière mesure après collecte : ce qui reste vivant (la lecture rendue), jamais les déchets non encore collectés.
  collect();
  peak = Math.max(peak, used());
  return { peak: peak - base, value };
}
const items = async () => g.app.call('items.list', { projectId: g.projectId });
const methods = () => rest().log.map((l) => l.method);
const pageOf = (path: string) => new URL(path, 'http://x').searchParams.get('page') ?? '1';

function readContext(over: Partial<SourceReadContext> = {}): SourceReadContext {
  return {
    remote: { kind: 'rest', url: rest().base, auth: 'bearer', source: { descriptor: GENERIC_DESCRIPTOR.id, version: 1, params: { projet: GENERIC_PROJECT } } },
    secret: TOKEN,
    descriptor: GENERIC_DESCRIPTOR,
    values: { params: { projet: GENERIC_PROJECT } },
    linked: ['Titre', 'Statut'],
    budget: { maxBytes: CONNECTOR_MAX_BYTES, deadline: Date.now() + 300_000 },
    ...over,
  };
}

/* ======================================================================================== R-1, R-2 */
describe('R-1 et R-2 : source REST entrante, de bout en bout', () => {
  it('R-1 : création par la requête de `sourceCreateRequest`, analyse, application confirmée ; `analysis.source` rendu ; `GET` seulement', async () => {
    rest().issues.push(...genericIssues(3));
    const id = await createSource();
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toEqual({ kind: 'rest', descriptor: { id: GENERIC_DESCRIPTOR.id, version: 1 }, pages: 2, records: 3, quotaRemaining: null });
    expect(a.file).toMatchObject({ path: rest().base, fileName: GENERIC_DESCRIPTOR.label, exists: true, format: 'csv', sheet: null, dataRows: 3, changedOutside: false });
    expect(a.first).toBe(true);
    expect(a.rows.map((r) => [r.kind, r.status, r.title])).toEqual([
      ['new_in_file', 'create', 'Ticket 1'],
      ['new_in_file', 'create', 'Ticket 2'],
      ['new_in_file', 'create', 'Ticket 3'],
    ]);
    const done = await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint });
    expect(done.outcome).toBe('applied');
    expect((await items()).map((i) => [i.title, i.state]).sort()).toEqual([
      ['Ticket 1', 'a_faire'],
      ['Ticket 2', 'a_faire'],
      ['Ticket 3', 'a_faire'],
    ]);
    // Analyse (2 pages), puis relecture à l'application (2 pages) : des `GET` seulement, jeton envoyé à la seule source.
    expect(methods()).toEqual(['GET', 'GET', 'GET', 'GET']);
    expect(rest().log.every((l) => l.path.startsWith(`/api/v4/projects/${GENERIC_PROJECT}/issues?`) && l.authorization === `Bearer ${TOKEN}`)).toBe(true);
    // Deuxième synchronisation : rien à faire, toujours aucune écriture vers la source.
    const again = await analyse(id);
    expect(again).toMatchObject({ problems: [], nothingToDo: true, first: false });
    expect(new Set(methods())).toEqual(new Set(['GET']));
  });

  it('R-2 : test de connexion d’une source : un `GET` de la première page, jamais `PROPFIND`', async () => {
    rest().issues.push(...genericIssues(3));
    const id = await createSource();
    const t = await g.app.call('connectors.testRemote', { id });
    expect(t.ok).toBe(true);
    expect(t.steps.map((s) => s.label)).toEqual(['Adresse', 'Source']);
    expect(rest().log.map((l) => `${l.method} ${pageOf(l.path)}`)).toEqual(['GET 1']);
  });

  it('doublon (§3.2, point 9 ; relecture 1, défaut 5) : la **même** source refusée ; même adresse de base avec d’autres valeurs (autre projet, filtre) acceptée', async () => {
    await createSource();
    const dup = await g.app.call('connectors.create', request({ label: 'Même source, autre nom' })).then(
      () => null,
      (e: unknown) => e as { code?: string; details?: { message: string }[] },
    );
    expect(dup?.code).toBe('VALIDATION');
    expect(dup?.details?.map((d) => d.message)).toEqual([expect.stringMatching(/^Cette source est déjà lue par la connexion « Tickets de l’outil »/)]);
    const otherProject = await g.app.call('connectors.create', request({ label: 'Autre projet', source: { descriptor: GENERIC_DESCRIPTOR.id, version: 1, params: { projet: 'autre-projet' } } }));
    const filtered = await g.app.call('connectors.create', request({ label: 'Filtrée', source: { descriptor: GENERIC_DESCRIPTOR.id, version: 1, params: { projet: GENERIC_PROJECT }, filters: { labels: 'bogue' } } }));
    expect([otherProject.remote?.url, filtered.remote?.url]).toEqual([rest().base, rest().base]);
    expect(rest().log, 'aucune requête à la création').toEqual([]);
  });

  it('clé et colonnes d’une source (§2.3, §3.2 point 9 ; relecture 2, défaut 2) : colonne des identifiants autre que « Identifiant », ou colonne reliée que le descripteur ne lit pas → refus avec motif, en création comme en modification', async () => {
    const KEY = 'La colonne des identifiants d’une source est « Identifiant » (identifiant distant de chaque enregistrement).';
    const UNKNOWN = 'La colonne « Inconnue » n’est pas lue par ce connecteur (colonnes : Titre, Statut, Étiquettes, Mis à jour, Adresse).';
    const refusal = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as { code?: string; details?: { message: string }[] });
    const r = request();
    const otherKey = { ...r.spreadsheet, idColumn: 'Adresse' };
    const unknownColumn = request({ fields: [{ target: 'title', column: 'Titre' }, { target: 'state', column: 'Inconnue' }] }).spreadsheet;
    for (const [what, spreadsheet, message] of [['clé « Adresse »', otherKey, KEY], ['colonne « Inconnue »', unknownColumn, UNKNOWN]] as const) {
      const err = await refusal(g.app.call('connectors.create', { ...r, spreadsheet }));
      expect(err?.code, `création, ${what}`).toBe('VALIDATION');
      expect(err?.details?.map((d) => d.message), `création, ${what}`).toEqual([message]);
    }
    expect(await g.app.call('connectors.list', { projectId: g.projectId }), 'rien de créé').toEqual([]);
    const c = await g.app.call('connectors.create', r);
    for (const [what, spreadsheet, message] of [['clé « Adresse »', otherKey, KEY], ['colonne « Inconnue »', unknownColumn, UNKNOWN]] as const) {
      const err = await refusal(g.app.call('connectors.update', { id: c.id, rev: c.rev, spreadsheet }));
      expect(err?.code, `modification, ${what}`).toBe('VALIDATION');
      expect(err?.details?.map((d) => d.message), `modification, ${what}`).toEqual([message]);
    }
    const kept = await g.app.call('connectors.get', { id: c.id });
    expect([kept.rev, kept.spreadsheet?.idColumn, kept.spreadsheet?.fields.map((f) => f.column)]).toEqual([c.rev, 'Identifiant', ['Titre', 'Statut']]);
    expect(rest().log).toEqual([]);
  });
});

/* ============================================================================================ R-3 */
describe('R-3 : empreinte d’application d’une source', () => {
  it('pages rendues dans un autre ordre et champ non relié (`updated_at`) changé entre analyse et application → application acceptée', async () => {
    rest().issues.push(...genericIssues(3));
    const id = await createSource();
    const a = await analyse(id);
    rest().set({ order: 'reverse' });
    rest().issues[1]!.updated_at = '2026-10-19T17:00:00Z';
    const done = await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint });
    expect(done.outcome).toBe('applied');
    expect((await items()).length).toBe(3);
  });

  it('un enregistrement sans identifiant n’arrête pas les autres (D-1021) : nommé, compté dans sa page, jamais pris pour une disparition ; aucun lisible → refus', async () => {
    rest().issues.push(...genericIssues(4));
    const id = await createSource();
    await sync(id);
    const whole = rest().issues.splice(0);
    rest().issues.push(...whole.map((x, i) => (i === 1 ? { ...x, iid: '' } : x)));
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toMatchObject({ pages: 2, records: 3 });
    expect(a.warnings.join(' ')).toMatch(/1 enregistrement laissé de côté, sans identifiant lisible ; les autres sont lus : « Ticket 2 »/);
    expect(a.rows.filter((r) => r.status !== 'unchanged').map((r) => [r.kind, r.warnings[0]])).toEqual([['missing_in_file', expect.stringContaining('il est peut-être l’un d’eux')]]);
    rest().issues.splice(0, 4, ...(whole.map((x) => ({ ...x, iid: '' }))));
    expect((await analyse(id)).problems.join(' ')).toMatch(/aucun enregistrement n’a d’identifiant lisible/);
    expect(await items()).toHaveLength(4);
  });

  it('colonne reliée changée entre analyse et application → `CONFLICT`, rien d’écrit', async () => {
    rest().issues.push(...genericIssues(3));
    const id = await createSource();
    await sync(id);
    rest().issues[0]!.title = 'Ticket 1 (renommé dans l’outil)';
    const a = await analyse(id);
    expect(a.rows.find((r) => r.status === 'update')?.title).toBe('Ticket 1');
    rest().issues[0]!.title = 'Ticket 1 (renommé une seconde fois)';
    await expect(g.app.call('connectors.apply', { id, fingerprint: a.fingerprint })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await items()).map((i) => i.title).sort()).toEqual(['Ticket 1', 'Ticket 2', 'Ticket 3']);
  });

  it('empreinte publiée de la source (`analysis.file.sha256`) : égale si les pages changent d’ordre ou si des colonnes non reliées changent ; différente si une colonne reliée change (relecture 1, défaut 1)', async () => {
    rest().issues.push(...genericIssues(3));
    const id = await createSource();
    const sha = async () => (await analyse(id)).file.sha256;
    const s0 = await sha();
    expect(s0).toMatch(/^[0-9a-f]{64}$/);
    rest().set({ order: 'reverse' });
    const s1 = await sha();
    rest().issues[0]!.updated_at = '2026-10-19T17:00:00Z';
    rest().issues[0]!.labels = ['bogue'];
    const s2 = await sha();
    rest().issues[0]!.title = 'Ticket 1 (renommé dans l’outil)';
    const s3 = await sha();
    rest().issues[1]!.state = 'closed';
    const s4 = await sha();
    expect(s1, 'pages dans un autre ordre').toBe(s0);
    expect(s2, 'colonnes non reliées (Mis à jour, Étiquettes) changées').toBe(s0);
    expect(s3, 'colonne reliée « Titre » changée').not.toBe(s2);
    expect(s4, 'colonne reliée « Statut » changée').not.toBe(s3);
  });

  it('quota restant qui baisse à chaque requête (relecture v13 tour 3, défaut 1) → analyse puis application acceptée', async () => {
    rest().issues.push(...genericIssues(3));
    rest().set({ quota: { header: 'RateLimit-Remaining', remaining: 100, decrement: true } });
    const id = await createSource();
    const a = await analyse(id);
    expect(a.source?.quotaRemaining).toBe(99);
    const done = await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint });
    expect(done.outcome).toBe('applied');
    expect((await items()).length).toBe(3);
  });

  it('nombre de pages changé sans changement des enregistrements retenus (demandes de fusion ajoutées après l’analyse, écartées par `skipIf` ; relecture 2, défaut 3) → application acceptée', async () => {
    rest().issues.push(...genericIssues(3));
    const id = await createSource();
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toMatchObject({ pages: 2, records: 3 });
    const [p1, p2] = genericIssues(2, 50);
    rest().issues.push({ ...p1!, pull_request: { url: 'u' } }, { ...p2!, pull_request: { url: 'u' } });
    rest().log.length = 0;
    const done = await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint });
    expect(done.outcome).toBe('applied');
    expect(rest().log.map((l) => pageOf(l.path)), 'relecture à l’application : 3 pages').toEqual(['1', '2', '3']);
    expect((await items()).map((i) => i.title).sort()).toEqual(['Ticket 1', 'Ticket 2', 'Ticket 3']);
    expect((await analyse(id)).source).toMatchObject({ pages: 3, records: 3 });
  });

  it('colonne NON reliée (« Étiquettes ») qui franchit la coupure de 10 000 caractères entre analyse et application → application acceptée (relecture 3, défaut 2, témoin W7)', async () => {
    rest().issues.push(...genericIssues(3));
    rest().issues[0]!.labels = ['x'.repeat(9_000)];
    const id = await createSource();
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.warnings.filter((w) => w.startsWith('Source : '))).toEqual([]);
    rest().issues[0]!.labels = ['x'.repeat(12_000)];
    const done = await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint });
    expect(done.outcome).toBe('applied');
    expect((await items()).length).toBe(3);
  });

  it('avertissement de coupure hors de l’empreinte d’application (relecture 3, défaut 2) : cellule reliée de 10 000 caractères finissant par « … », puis plus longue et coupée à la même forme → forme canonique égale, avertissement apparu, application acceptée', async () => {
    const sourceWarnings = (x: ConnectorAnalysis) => x.warnings.filter((w) => w.startsWith('Source : '));
    rest().issues.push(...genericIssues(3));
    rest().issues[0]!.labels = [`${'x'.repeat(9_999)}…`];
    const id = await createSource({ fields: [...FIELDS, { target: 'field:description', column: 'Étiquettes' }] });
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(sourceWarnings(a)).toEqual([]);
    rest().issues[0]!.labels = [`${'x'.repeat(9_999)}${'y'.repeat(3_000)}`];
    const b = await analyse(id);
    expect(b.file.sha256, 'même forme canonique').toBe(a.file.sha256);
    expect(sourceWarnings(b), 'une coupure signalée').toEqual(['Source : 1 valeur de plus de 10\u202f000 caractères coupée à la lecture ; une modification au-delà de cette longueur n’est pas vue.']);
    const done = await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint });
    expect(done.outcome).toBe('applied');
    expect((await items()).length).toBe(3);
  });
});

/* ================================================================================== R-4 a (moteur) */
describe('R-4 a dans le moteur : la boucle de lecture de `readRest` (relecture 1, défauts 2 et 3)', () => {
  it('plus de 50 pages lues par le moteur → analyse refusée avec le motif de la pagination, 50 requêtes, aucune disparition conclue', async () => {
    rest().issues.push(...genericIssues(4));
    const id = await createSource();
    await sync(id);
    expect((await items()).length, 'précondition : 4 objets reliés').toBe(4);
    // 120 tickets, 2 par page : 60 pages ; ordre inversé, les 4 tickets reliés sont après la 50e page.
    rest().issues.push(...genericIssues(116, 5));
    rest().set({ order: 'reverse' });
    rest().log.length = 0;
    const a = await analyse(id);
    expect(a.problems).toEqual(['La source compte plus de 50 pages : lecture arrêtée, rien n’est conclu ni écrit.']);
    expect(a.rows.filter((r) => r.kind === 'missing_in_file')).toEqual([]);
    expect(a.rows).toEqual([]);
    expect(rest().log).toHaveLength(50);
  });

  it('première page faite seulement d’enregistrements écartés par `skipIf` (demandes de fusion) : la lecture continue à la page 2', async () => {
    const [a1, a2, b1, b2] = genericIssues(4);
    rest().issues.push({ ...a1!, pull_request: { url: 'u' } }, { ...a2!, pull_request: { url: 'u' } }, b1!, b2!);
    const id = await createSource();
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toMatchObject({ pages: 2, records: 2 });
    expect(a.rows.map((r) => [r.status, r.title])).toEqual([
      ['create', 'Ticket 3'],
      ['create', 'Ticket 4'],
    ]);
    expect(rest().log.map((l) => pageOf(l.path))).toEqual(['1', '2']);
  });
});

/* =========================================================================================== R-4 b */
describe('R-4 b : adresse suivante rendue par le serveur', () => {
  it('autre origine (second serveur) : `refused-url`, analyse refusée, aucune requête ni jeton reçus par l’autre serveur', async () => {
    const other = await startSimulatedRest();
    try {
      rest().issues.push(...genericIssues(3));
      rest().set({ nextLink: (page) => (page === 1 ? `${other.base}/projects/${GENERIC_PROJECT}/issues?page=2` : null) });
      const id = await createSource();
      const a = await analyse(id);
      expect(a.problems).toEqual([expect.stringMatching(/^Le serveur désigne une adresse refusée \(autre serveur « http:\/\/127\.0\.0\.1:\d+ »\) : aucune requête n’y est envoyée, le secret non plus\./)]);
      expect(a.rows).toEqual([]);
      expect(other.log, 'aucune requête ni jeton').toEqual([]);
      expect(rest().log.map((l) => pageOf(l.path))).toEqual(['1']);
    } finally {
      await other.close();
    }
  });

  for (const out of ['/api/v4evil/x', '/api/v4/../v4evil/x', '/api/v4/%2e%2e/v4evil/x']) {
    it(`hors du chemin de base (« ${out} ») : refusée, analyse refusée, aucune requête de plus`, async () => {
      rest().issues.push(...genericIssues(3));
      rest().set({ nextLink: (page, origin) => (page === 1 ? `${origin}${out}` : null) });
      const id = await createSource();
      const a = await analyse(id);
      expect(a.problems).toEqual([expect.stringMatching(/^Le serveur désigne une adresse refusée \(hors de la collection configurée\)/)]);
      expect(rest().log.map((l) => l.path.split('?')[0])).toEqual([`/api/v4/projects/${GENERIC_PROJECT}/issues`]);
    });
  }

  it('base sans « / » final (`…/api/v4`) : `/api/v4evil/x`, `/api/v4/../v4evil/x`, `/api/v4/%2e%2e/v4evil/x` refusées avant l’envoi, aucun jeton ; `/api/v4/…` permise', async () => {
    const remote = { kind: 'rest', url: rest().base, auth: 'bearer' } as RemoteConfig;
    expect(rest().base.endsWith('/api/v4')).toBe(true);
    for (const out of ['/api/v4evil/x', '/api/v4/../v4evil/x', '/api/v4/%2e%2e/v4evil/x']) {
      expect(await exchangeTyped(remote, TOKEN, 'GET', {}, undefined, `${rest().url}${out}`), out).toEqual({ ok: false, failure: { kind: 'refused-url', sent: 'no', code: null } });
    }
    expect(rest().log, 'aucune requête ni jeton').toEqual([]);
    const ok = await exchangeTyped(remote, TOKEN, 'GET', {}, undefined, `${rest().base}/projects/x/issues`);
    expect(ok.ok).toBe(true);
    expect(rest().log.map((l) => [l.path, l.authorization])).toEqual([['/api/v4/projects/x/issues', `Bearer ${TOKEN}`]]);
  });
});

/* ============================================================================================= R-5 */
describe('R-5 : bornes de la lecture', () => {
  it('R-5 a : plus de 5 000 enregistrements (10 pages de 1 000) → refus avec le motif de la lecture après la page 6, 6 requêtes, rien d’écrit', async () => {
    rest().issues.push(...genericIssues(10_000));
    rest().set({ pageSize: 1000 });
    const id = await createSource();
    const a = await analyse(id);
    expect(a.problems).toEqual([expect.stringMatching(/^La source compte plus de 5.000 enregistrements : lecture arrêtée, rien n’est conclu ni écrit\.$/)]);
    expect(a.rows).toEqual([]);
    expect(rest().log.map((l) => pageOf(l.path))).toEqual(['1', '2', '3', '4', '5', '6']);
    await expect(g.app.call('connectors.apply', { id, fingerprint: a.fingerprint })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await items()).toEqual([]);
  });

  it('R-5 b : 50 pages de 1 Mio → refus « … dépasse la taille maximale de 10 Mo … », 11 requêtes au plus ; l’échange k reçoit le budget moins les corps déjà lus ; appels observés = requêtes reçues ; tas borné', async () => {
    const MIB = 1024 * 1024;
    rest().issues.push(...genericIssues(50));
    rest().set({ pageSize: 1, padBytes: MIB - 300 });
    const id = await createSource();
    const heap: number[] = [];
    for (let round = 0; round < 3; round++) {
      rest().log.length = 0;
      seen.calls.length = 0;
      gc();
      const before = process.memoryUsage().heapUsed;
      const a = await analyse(id);
      gc();
      heap.push(process.memoryUsage().heapUsed - before);
      expect(a.problems).toEqual([expect.stringMatching(/dépasse la taille maximale de 10 Mo/)]);
      expect(rest().log.length).toBeLessThanOrEqual(11);
      expect(seen.calls.length, 'appels observés = requêtes reçues').toBe(rest().log.length);
      let read = 0;
      for (const [k, c] of seen.calls.entries()) {
        expect(c.maxBytes, `échange ${k + 1}`).toBe(CONNECTOR_MAX_BYTES - read);
        read += c.got ?? 0;
      }
      expect(read).toBeLessThanOrEqual(CONNECTOR_MAX_BYTES);
    }
    expect(Math.min(...heap), 'tas retenu après la lecture (fuite ; meilleure de trois mesures)').toBeLessThan(8 * MIB);
    expect(await items()).toEqual([]);
  });

  it('R-5 b (pic, relecture 1, défaut 6) : pendant la lecture de 40 pages de 1 Mio, le pic du tas et des tampons reste sous 20 Mio (corps brut libéré page à page ; meilleure de trois mesures, arrêt à la première sous le seuil : relecture 4, M2)', async () => {
    const MIB = 1024 * 1024;
    const N = 40;
    rest().issues.push(...genericIssues(N));
    rest().set({ pageSize: 1, padBytes: MIB - 300 });
    const peaks: number[] = [];
    for (let round = 0; round < 3; round++) {
      rest().log.length = 0;
      const { peak, value } = await peakDuring(() => readRest(readContext({ budget: { maxBytes: 5 * CONNECTOR_MAX_BYTES, deadline: Date.now() + 300_000 } })));
      expect(value.records).toBe(N);
      expect(rest().log).toHaveLength(N);
      peaks.push(peak);
      // Meilleure de trois mesures : une mesure sous le seuil suffit, les suivantes ne changeraient pas le verdict (même
      // assertion, durée divisée par trois sur le code sain ; un défaut reste mesuré trois fois, toutes au-dessus).
      // Relecture 4, M2 : le cas restait sous son délai de 20 s sous charge réelle, plus sous saturation artificielle.
      if (peak < 20 * MIB) break;
    }
    console.log(`R-5 b, pics pendant la lecture (Mio) : ${peaks.map((x) => (x / MIB).toFixed(2)).join(', ')}`);
    expect(Math.min(...peaks), 'pic pendant la lecture (meilleure de trois mesures)').toBeLessThan(20 * MIB);
  });

  it('cellule de plus de 10 000 caractères : coupée ; seules les coupures des colonnes reliées sont comptées par la lecture et signalées par l’analyse, avec leur nombre (deux, sur deux pages) ; colonne non reliée coupée sans compte ni avertissement ; 10 000 caractères tout juste : ni coupée ni signalée (relecture 2, défaut 7 ; relecture 3, défauts 2 et 4)', async () => {
    const cutWarning = (n: number) => `Source : ${n > 1 ? `${n} valeurs de plus de` : `${n} valeur de plus de`} 10\u202f000 caractères ${n > 1 ? 'coupées' : 'coupée'} à la lecture ; une modification au-delà de cette longueur n’est pas vue.`;
    const sourceWarnings = (a: ConnectorAnalysis) => a.warnings.filter((w) => w.startsWith('Source : '));
    const cellOf = (r: Awaited<ReturnType<typeof readRest>>, id: string, col: number) => r.table.rows.find((x) => x.cells[0] === id)!.cells[col]!;
    // « Étiquettes » reliée à la description (champ long, sans borne de titre) ; « Adresse » non reliée. Deux tickets par page.
    const linked = ['Titre', 'Statut', 'Étiquettes'];
    rest().issues.push(...genericIssues(3));
    rest().issues[0]!.labels = ['x'.repeat(10_000)];
    const id = await createSource({ fields: [...FIELDS, { target: 'field:description', column: 'Étiquettes' }] });
    const exact = await analyse(id);
    expect(exact.problems).toEqual([]);
    expect(sourceWarnings(exact), '10 000 caractères tout juste').toEqual([]);
    expect((await readRest(readContext({ linked }))).cut).toBe(0);
    // Colonne non reliée (« Adresse ») de 12 000 caractères : coupée, ni comptée ni signalée.
    rest().issues[1]!.web_url = `https://outil.exemple.test/${'y'.repeat(12_000)}`;
    const unlinked = await readRest(readContext({ linked }));
    expect(unlinked.cut, 'colonne non reliée coupée').toBe(0);
    expect([cellOf(unlinked, '2', 5).length, cellOf(unlinked, '2', 5).endsWith('…')]).toEqual([10_000, true]);
    expect(sourceWarnings(await analyse(id)), 'colonne non reliée coupée').toEqual([]);
    // Colonne reliée coupée sur la page 1 (ticket 1) et sur la page 2 (ticket 3) : deux coupures, comptées et signalées.
    rest().issues[0]!.labels = ['x'.repeat(12_000)];
    rest().issues[2]!.labels = ['z'.repeat(12_000)];
    const reading = await readRest(readContext({ linked }));
    expect(reading.pages).toBe(2);
    expect(reading.cut, 'deux cellules reliées coupées, une par page').toBe(2);
    for (const k of ['1', '3']) expect([cellOf(reading, k, 3).length, cellOf(reading, k, 3).endsWith('…')], `ticket ${k}`).toEqual([10_000, true]);
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(sourceWarnings(a)).toEqual([cutWarning(2)]);
  });

  it('coupure signalée aussi à une seconde synchronisation (relecture 4, M1, témoin T1) : synchronisation appliquée sans coupure, puis cellule reliée de 12 000 caractères → avertissement « 1 valeur » à l’analyse suivante (`first` faux)', async () => {
    const sourceWarnings = (a: ConnectorAnalysis) => a.warnings.filter((w) => w.startsWith('Source : '));
    rest().issues.push(...genericIssues(3));
    const id = await createSource({ fields: [...FIELDS, { target: 'field:description', column: 'Étiquettes' }] });
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(sourceWarnings(a), 'aucune coupure à la première synchronisation').toEqual([]);
    expect((await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true })).outcome).toBe('applied');
    rest().issues[0]!.labels = ['x'.repeat(12_000)];
    const b = await analyse(id);
    expect(b.first, 'seconde synchronisation').toBe(false);
    expect(b.problems).toEqual([]);
    expect(sourceWarnings(b)).toEqual(['Source : 1 valeur de plus de 10\u202f000 caractères coupée à la lecture ; une modification au-delà de cette longueur n’est pas vue.']);
  });
});

/* ============================================================== CORR-UC39-ECRAN défaut 4 : 400 */
describe('CORR-UC39-ECRAN défaut 4 : réponse 400 et version d’API', () => {
  const withVersion = (): Partial<SourceReadContext> => ({
    descriptor: {
      ...GENERIC_DESCRIPTOR,
      resource: {
        ...GENERIC_DESCRIPTOR.resource,
        query: { ...GENERIC_DESCRIPTOR.resource.query, 'api-version': '5.0' },
        filters: [...(GENERIC_DESCRIPTOR.resource.filters ?? []), { key: 'api-version', label: 'Version de l’API (par exemple 7.0, 6.0, 5.0)', pattern: '[0-9]{1,2}\\.[0-9]' }],
      },
    },
    values: { params: { projet: GENERIC_PROJECT }, filters: { 'api-version': '5.0' } },
  });

  it('descripteur à paramètre de version d’API : lecture et test disent que la version (« 5.0 ») est peut-être la cause et où la changer, sans nom d’outil', async () => {
    rest().set({ respond: [{ status: 400 }, { status: 400 }] });
    const note = /réponse inattendue de l’outil \(400\).*version d’API demandée \(« 5\.0 »\).*champ « Version de l’API »/;
    await expect(readRest(readContext(withVersion()))).rejects.toMatchObject({ message: expect.stringMatching(note) });
    const steps = await probeRest(readContext(withVersion()));
    expect(steps.at(-1)).toMatchObject({ ok: false, detail: expect.stringMatching(note) });
  });

  it('descripteur sans version d’API : le message d’avant, sans mention de version', async () => {
    rest().set({ respond: [{ status: 400 }] });
    await expect(readRest(readContext())).rejects.toMatchObject({ message: expect.not.stringMatching(/version/i) });
  });
});

/* ============================================================================================= R-6 */
describe('R-6 : quotas', () => {
  it('429 avec `Retry-After: 1` → une attente puis réussite', async () => {
    rest().issues.push(...genericIssues(3));
    rest().set({ respond: [{ status: 429, headers: { 'retry-after': '1' } }] });
    const t0 = Date.now();
    const r = await readRest(readContext());
    expect(Date.now() - t0).toBeGreaterThanOrEqual(900);
    expect(r.records).toBe(3);
    expect(rest().log.map((l) => pageOf(l.path))).toEqual(['1', '1', '2']);
  });

  it('une seule attente par lecture (relecture 1, défaut 4) : deux 429 `Retry-After: 1` de suite → arrêt « de nouveau après une attente », deux requêtes', async () => {
    rest().issues.push(...genericIssues(3));
    rest().set({ respond: [{ status: 429, headers: { 'retry-after': '1' } }, { status: 429, headers: { 'retry-after': '1' } }] });
    await expect(readRest(readContext())).rejects.toMatchObject({ message: 'Quota de l’outil atteint de nouveau après une attente : lecture arrêtée, rien n’est conclu ni écrit. Réessayez plus tard.' });
    expect(rest().log.map((l) => pageOf(l.path))).toEqual(['1', '1']);
  });

  it('429 avec `Retry-After: 30` → arrêt lisible, sans attendre', async () => {
    rest().issues.push(...genericIssues(3));
    rest().set({ respond: [{ status: 429, headers: { 'retry-after': '30' } }] });
    const t0 = Date.now();
    await expect(readRest(readContext())).rejects.toMatchObject({ message: expect.stringMatching(/^Quota de l’outil atteint : il demande d’attendre 30 s/) });
    expect(Date.now() - t0).toBeLessThan(5000);
    expect(rest().log).toHaveLength(1);
  });

  it('budget de temps de la lecture (§2.5 ; relecture 2, défaut 4) : déjà épuisé → refus avec motif, aucune requête ; épuisé entre deux pages → refus, aucune page de plus (horloge d’essai avancée par l’échange, sans délai réel ; relecture 3, défaut 3)', async () => {
    const SPENT = new RegExp(`^Lecture de la source « 127\\.0\\.0\\.1:\\d+ » : temps de lecture épuisé ; rien n’est conclu ni écrit\\.$`);
    rest().issues.push(...genericIssues(3));
    await expect(readRest(readContext({ budget: { maxBytes: CONNECTOR_MAX_BYTES, deadline: Date.now() - 1 } }))).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(SPENT) });
    expect(rest().log, 'aucune requête').toEqual([]);
    // Horloge de l'essai : chaque échange « dure » 300 ms (l'enveloppe de l'échange avance `Date.now`), budget de 450 ms :
    // la page 1 tient, la page 2 finit après la fin du budget ; la page 3 n'est pas demandée. Aucun délai réel.
    rest().set({ pageSize: 1 });
    let now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    seen.afterExchange = () => {
      now += 300;
    };
    try {
      await expect(readRest(readContext({ budget: { maxBytes: CONNECTOR_MAX_BYTES, deadline: now + 450 } }))).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(SPENT) });
    } finally {
      clock.mockRestore();
      seen.afterExchange = null;
    }
    expect(rest().log.map((l) => pageOf(l.path))).toEqual(['1', '2']);
  });

  it('attente demandée au-delà du temps de lecture restant (`Retry-After: 5`, 2 s restantes ; relecture 2, défaut 4) → arrêt sans attendre, motif du quota, une requête', async () => {
    rest().issues.push(...genericIssues(3));
    rest().set({ respond: [{ status: 429, headers: { 'retry-after': '5' } }] });
    const t0 = Date.now();
    await expect(readRest(readContext({ budget: { maxBytes: CONNECTOR_MAX_BYTES, deadline: Date.now() + 2000 } }))).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/^Quota de l’outil atteint : il demande d’attendre 5 s/) });
    expect(Date.now() - t0).toBeLessThan(1500);
    expect(rest().log).toHaveLength(1);
  });

  it('403 avec `X-RateLimit-Remaining: 0` → arrêt pour quota, pas un refus d’accès', async () => {
    rest().issues.push(...genericIssues(3));
    rest().set({ respond: [{ status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 3600) } }] });
    await expect(readRest(readContext())).rejects.toMatchObject({ message: expect.stringMatching(/^Quota de l’outil atteint/) });
  });

  it('quota rendu par l’analyse, ou `null` s’il n’est pas annoncé', async () => {
    rest().issues.push(...genericIssues(3));
    const id = await createSource();
    expect((await analyse(id)).source?.quotaRemaining).toBeNull();
    rest().set({ quota: { header: 'X-RateLimit-Remaining', remaining: 4999, decrement: false } });
    expect((await analyse(id)).source?.quotaRemaining).toBe(4999);
  });
});

/* ============================================================================================= R-7 */
describe('R-7 : échanges typés (serveur neuf pour chaque cas)', () => {
  const open: SimulatedRest[] = [];
  const fresh = async (...args: Parameters<typeof startSimulatedRest>) => {
    const s = await startSimulatedRest(...args);
    open.push(s);
    return s;
  };
  afterEach(async () => {
    while (open.length) await open.pop()!.close().catch(() => undefined);
  });
  const remoteOf = (s: SimulatedRest, more: Partial<RemoteConfig> = {}) => ({ kind: 'rest', url: s.base, auth: 'bearer', ...more }) as RemoteConfig;

  it('R-7 a : `GET` coupé au premier échange avec l’origine → `reset`, `maybe` ; un seul `GET` reçu', async () => {
    const s = await fresh({ cut: ({ method, pathname }) => (method === 'GET' && pathname === '/api/v4/premier' ? 'after-body' : null) });
    const r = await exchangeTyped(remoteOf(s), TOKEN, 'GET', {}, undefined, `${s.base}/premier`);
    expect(r).toMatchObject({ ok: false, failure: { kind: 'reset', sent: 'maybe' } });
    expect(s.log.filter((e) => e.method === 'GET')).toHaveLength(1);
  });

  for (const method of ['PATCH', 'PUT', 'POST', 'DELETE']) {
    it(`R-7 b : précondition (\`GET\` abouti, puis \`GET\` coupé repris une fois), puis ${method} coupé → \`reset\`, \`maybe\` ; un seul envoi`, async () => {
      const s = await fresh({ cut: ({ method: m, pathname, rank }) => ((m === 'GET' && pathname === '/api/v4/repris' && rank === 1) || (m === method && pathname === '/api/v4/ecrit') ? 'after-body' : null) });
      const remote = remoteOf(s);
      expect(await exchangeTyped(remote, TOKEN, 'GET', {}, undefined, `${s.base}/ok`)).toMatchObject({ ok: true });
      expect(await exchangeTyped(remote, TOKEN, 'GET', {}, undefined, `${s.base}/repris`), 'précondition : réponse rendue').toMatchObject({ ok: true });
      expect(s.log.filter((e) => e.path === '/api/v4/repris'), 'précondition : deux `GET` (la connexion pouvait être reprise)').toHaveLength(2);
      const w = await exchangeTyped(remote, TOKEN, method, { 'content-type': 'application/json' }, '{"a":1}', `${s.base}/ecrit`);
      expect(w).toMatchObject({ ok: false, failure: { kind: 'reset', sent: 'maybe' } });
      expect(s.log.filter((e) => e.method === method), `un seul ${method}`).toHaveLength(1);
    });
  }

  it('R-7 c : port fermé → `unreachable`, `no`, `ECONNREFUSED`', async () => {
    const s = await fresh();
    await s.close();
    expect(await exchangeTyped(remoteOf(s), TOKEN, 'GET', {}, undefined, `${s.base}/x`)).toEqual({ ok: false, failure: { kind: 'unreachable', sent: 'no', code: 'ECONNREFUSED' } });
  });

  it('R-7 d : adresse refusée → `refused-url`, `no`, `null` ; 0 requête', async () => {
    const s = await fresh();
    const other = await fresh();
    expect(await exchangeTyped(remoteOf(s), TOKEN, 'GET', {}, undefined, `${other.base}/x`)).toEqual({ ok: false, failure: { kind: 'refused-url', sent: 'no', code: null } });
    expect(other.log).toEqual([]);
    expect(s.log).toEqual([]);
  });

  it('R-7 e : délai dépassé → `timeout`, `maybe`', async () => {
    const s = await fresh({ delayMs: 2500 });
    expect(await exchangeTyped(remoteOf(s, { timeoutSeconds: 1 }), TOKEN, 'GET', {}, undefined, `${s.base}/lent`)).toMatchObject({ ok: false, failure: { kind: 'timeout', sent: 'maybe' } });
  });

  it('R-7 f : précondition (synchronisation appliquée, pages 1 et 2 reliées), puis coupure au milieu de la page 2 → analyse refusée avec motif, aucune ligne « disparue »', async () => {
    rest().issues.push(...genericIssues(4));
    const id = await createSource();
    await sync(id);
    expect((await items()).length, 'précondition : 4 objets reliés').toBe(4);
    rest().set({ cut: ({ query }) => (query.get('page') === '2' ? 'mid-body' : null) });
    const a = await analyse(id);
    expect(a.problems).toEqual([expect.stringMatching(/injoignable.*Rien n’a été modifié\./)]);
    expect(a.rows.filter((r) => r.kind === 'missing_in_file')).toEqual([]);
    expect(a.rows).toEqual([]);
  });
});

/* ============================================================================================= R-8 */
describe('R-8 : identité, workflow, garde manuelle, secret', () => {
  it('identifiant distant exact (« AB-1 » et « ab-1 » sont deux enregistrements), clé « Identifiant », aucun contrôle `UID`', async () => {
    rest().issues.push({ ...genericIssues(1)[0]!, iid: 'AB-1', title: 'Majuscules' }, { ...genericIssues(1)[0]!, iid: 'ab-1', title: 'Minuscules' });
    const id = await createSource();
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.rows.map((r) => r.status)).toEqual(['create', 'create']);
    await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint });
    expect((await items()).map((i) => i.title).sort()).toEqual(['Majuscules', 'Minuscules']);
    rest().log.length = 0;
    expect(await analyse(id)).toMatchObject({ problems: [], nothingToDo: true });
  });

  it('jamais rapproché par titre : un objet de même titre reste à part, un objet est créé', async () => {
    const existing = await g.app.call('items.create', { projectId: g.projectId, typeKey: 'action', title: 'Ticket 1' });
    rest().issues.push(...genericIssues(1));
    const id = await createSource();
    const a = await analyse(id);
    expect(a.rows.map((r) => [r.kind, r.status, r.itemId])).toEqual([['new_in_file', 'create', null]]);
    await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint });
    const all = await items();
    expect(all.filter((i) => i.title === 'Ticket 1')).toHaveLength(2);
    expect(all.find((i) => i.id === existing.id)?.rev).toBe(existing.rev);
  });

  it('identifiant en double : les deux lignes en erreur (R2 a), rien de créé', async () => {
    rest().issues.push({ ...genericIssues(1, 5)[0]!, title: 'Premier' }, { ...genericIssues(1, 5)[0]!, title: 'Second' });
    const id = await createSource();
    const a = await analyse(id);
    expect(a.rows.map((r) => [r.status, r.errors.some((e) => /en double/.test(e))])).toEqual([
      ['error', true],
      ['error', true],
    ]);
    await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint });
    expect(await items()).toEqual([]);
  });

  it('enregistrement disparu : signalé, jamais supprimé (seule décision : garder)', async () => {
    rest().issues.push(...genericIssues(2));
    const id = await createSource();
    await sync(id);
    rest().issues.splice(1, 1);
    const a = await analyse(id);
    const missing = a.rows.find((r) => r.kind === 'missing_in_file')!;
    expect(missing).toMatchObject({ status: 'signal', allowed: ['keep'], decision: 'keep', title: 'Ticket 2' });
    const asked = await analyse(id, { rows: { [missing.id]: 'delete_item' } });
    expect(asked.problems.length).toBeGreaterThan(0);
    await expect(g.app.call('connectors.apply', { id, fingerprint: asked.fingerprint, choices: { rows: { [missing.id]: 'delete_item' } } })).rejects.toMatchObject({ code: 'VALIDATION' });
    await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint });
    expect((await items()).map((i) => [i.title, i.deletedAt])).toEqual(expect.arrayContaining([['Ticket 2', null]]));
  });

  it('ticket fermé : changement de statut repris', async () => {
    rest().issues.push(...genericIssues(2));
    const id = await createSource();
    await sync(id);
    rest().issues[0]!.state = 'closed';
    const a = await analyse(id);
    expect(a.rows.find((r) => r.title === 'Ticket 1')).toMatchObject({ status: 'update', state: { from: 'À faire', to: 'Terminée' } });
    await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint });
    expect((await items()).find((i) => i.title === 'Ticket 1')?.state).toBe('terminee');
  });

  it('transition interdite par le workflow : erreur de ligne, statut inchangé', async () => {
    rest().issues.push(...genericIssues(1));
    const id = await createSource({ typeKey: 'decision', valueMappings: { state: { opened: 'a_instruire', closed: 'prise' } } });
    await sync(id);
    rest().issues[0]!.state = 'closed';
    const a = await analyse(id);
    const row = a.rows.find((r) => r.title === 'Ticket 1')!;
    expect(row.status).toBe('error');
    expect(row.errors.join(' ')).toMatch(/Passage de « À instruire » à « Prise » impossible/);
    await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
    expect((await items())[0]?.state).toBe('a_instruire');
  });

  it('lien orphelin (objet qui n’est plus sur ce poste) : ni rapproché ni recréé', async () => {
    rest().issues.push(...genericIssues(2));
    const id = await createSource();
    await sync(id);
    rest().issues.push(...genericIssues(1, 9));
    g.context.requireSession().db.run("INSERT INTO connector_links (connection_id, entry_key, item_id, row_key, base, sync_id) VALUES (?, '9', 'objet-retire', '9', '{}', 'essai')", id);
    const a = await analyse(id);
    expect(a.rows.find((r) => r.title === 'Ticket 9')?.status).toBe('signal');
    expect(a.rows.find((r) => r.title === 'Ticket 9')?.warnings.join(' ')).toMatch(/n’est plus sur ce poste/);
    await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint });
    expect((await items()).map((i) => i.title).sort()).toEqual(['Ticket 1', 'Ticket 2']);
  });

  it('première synchronisation sensible (une politique ne l’appliquerait pas)', async () => {
    rest().issues.push(...genericIssues(1));
    const id = await createSource();
    const a = await analyse(id);
    expect(a.first).toBe(true);
    const verdict = policyVerdict(a, { mode: 'policy', toProject: true, toFile: false, createItems: true }, { network: true, scopeCurrent: true });
    expect(verdict.allowed).toBe(false);
    expect(verdict.reasons.some((r) => /^Première synchronisation/.test(r))).toBe(true);
  });

  it('mode politique refusé (`setPolicy`), et `run` refusé même avec une politique rangée en base : `reasons` = [`SOURCE_MANUAL`], rien d’écrit', async () => {
    rest().issues.push(...genericIssues(1));
    const id = await createSource();
    const rev = async () => (await g.app.call('connectors.get', { id })).rev;
    await expect(g.app.call('connectors.setPolicy', { id, rev: await rev(), policy: { mode: 'policy', toProject: true, toFile: false, createItems: true } })).rejects.toMatchObject({ code: 'VALIDATION', message: SOURCE_MANUAL });
    expect((await g.app.call('connectors.setPolicy', { id, rev: await rev(), policy: { mode: 'confirm' } })).policy).toEqual({ mode: 'confirm' });
    // Politique rangée directement en base (comme par une version qui l'aurait permise) : seule la garde de `run` refuse.
    g.context.requireSession().db.run('UPDATE connector_connections SET policy = ? WHERE id = ?', JSON.stringify({ mode: 'policy', toProject: true, toFile: false, createItems: true, configuredBy: 'Essai', configuredById: 'compte-essai', configuredAt: '2026-10-20T10:00:00.000Z', scope: 'quelconque' }), id);
    const r = await g.app.call('connectors.run', { id });
    expect(r.applied).toBe(false);
    expect(r.reasons).toEqual([SOURCE_MANUAL]);
    expect(r.sync).toBeNull();
    expect(await items()).toEqual([]);
    expect(new Set(methods())).toEqual(new Set(['GET']));
  });

  it('secret masqué : un 401 ne reprend ni le jeton, ni `Bearer`, ni `authorization` (lecture et test, avant tout masquage du service)', async () => {
    rest().issues.push(...genericIssues(1));
    rest().set({ auth: 'bearer:un-autre-jeton-attendu' });
    const read = await readRest(readContext()).then(() => 'lu', (e: unknown) => (e instanceof Error ? e.message : String(e)));
    const probe = JSON.stringify(await probeRest(readContext()));
    for (const text of [read, probe]) {
      expect(text).toMatch(/accès refusé par l’outil \(401\)/);
      expect(text).toContain('accès par API non activé côté outil');
      expect(text).toContain('demandez à l’administrateur de l’outil');
      expect(text).toContain('rien n’est conclu ni écrit');
      expect(text).not.toContain(TOKEN);
      expect(text).not.toMatch(/bearer|authorization/i);
    }
    // Messages du service (analyse, test de connexion) : de même.
    const id = await createSource();
    const shown = JSON.stringify([(await analyse(id)).problems, await g.app.call('connectors.testRemote', { id })]);
    expect(shown).toMatch(/accès refusé par l’outil \(401\)/);
    expect(shown).not.toContain(TOKEN);
    expect(shown).not.toMatch(/bearer|authorization/i);
  });
});

/* =========================================================================================== R-9 b */
describe('R-9 b : règle d’usage d’une source REST (entrée d’essai activable)', () => {
  it('`rest` rangé sans `spreadsheet.direction` → refus partout, 0 requête', async () => {
    rest().issues.push(...genericIssues(2));
    const id = await createSource();
    storeForm(g, id, { config: (c) => ({ spreadsheet: Object.fromEntries(Object.entries(c.spreadsheet as object).filter(([k]) => k !== 'direction')) }) });
    await expectRefusedEverywhere(g, id, /^Une source « rest » est toujours entrante : connexion inutilisable\. Rien n’est lu ni écrit\.$/);
  });

  it('`both` rangé → refus partout, 0 requête', async () => {
    const id = await createSource();
    storeForm(g, id, { config: (c) => ({ spreadsheet: { ...(c.spreadsheet as object), direction: 'both' } }) });
    await expectRefusedEverywhere(g, id, /^Le sens « both » n’est pas traité par cette version/);
  });

  it('maître « Project OS » rangé sur une source entrante → refus partout', async () => {
    const id = await createSource();
    storeForm(g, id, { config: (c) => ({ spreadsheet: { ...(c.spreadsheet as object), fields: FIELDS.map((f, i) => ({ ...f, master: i === 0 ? 'project' : 'file' })) } }) });
    await expectRefusedEverywhere(g, id, /^Source entrante : la source est maître de tous les champs\./);
  });

  it('création sans sens → refus ; création entrante → acceptée ; modification qui retire le sens → refus ; qui l’ajoute → acceptée', async () => {
    const r = request();
    const { direction: _d, ...withoutDirection } = r.spreadsheet;
    await expect(g.app.call('connectors.create', { ...r, spreadsheet: withoutDirection })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Une source « rest » est toujours entrante/) });
    const c = await g.app.call('connectors.create', r);
    expect(c.spreadsheet?.direction).toBe('incoming');
    await expect(g.app.call('connectors.update', { id: c.id, rev: c.rev, spreadsheet: withoutDirection })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Une source « rest » est toujours entrante/) });
    storeForm(g, c.id, { config: () => ({ spreadsheet: withoutDirection }) });
    const fixed = await g.app.call('connectors.update', { id: c.id, rev: (await g.app.call('connectors.get', { id: c.id })).rev, spreadsheet: r.spreadsheet });
    expect(fixed.spreadsheet?.direction).toBe('incoming');
    expect(rest().log).toEqual([]);
  });

  it('version du descripteur changée → refus partout, 0 requête', async () => {
    const id = await createSource();
    ctl.version = 2;
    await expectRefusedEverywhere(g, id, /^Le connecteur a changé : vérifiez les correspondances/);
  });

  it('version changée après une synchronisation : `update` à la version à jour accepté, liens gardés, analyse permise', async () => {
    rest().issues.push(...genericIssues(2));
    const id = await createSource();
    await sync(id);
    ctl.version = 2;
    rest().log.length = 0;
    await expect(analyse(id)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Le connecteur a changé/) });
    await expect(g.app.call('connectors.testRemote', { id })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(rest().log, '0 requête').toEqual([]);
    const c = await g.app.call('connectors.get', { id });
    const updated = await g.app.call('connectors.update', { id, rev: c.rev, remote: { ...c.remote!, source: { ...c.remote!.source!, version: 2 } } });
    expect(updated.linked).toBe(2);
    expect(await analyse(id)).toMatchObject({ problems: [], nothingToDo: true });
  });

  it('entrée « conçue » (non activable) → refus à chaque usage, création comprise', async () => {
    const id = await createSource();
    ctl.activatable = false;
    await expect(g.app.call('connectors.create', request())).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(NOT_TESTED) });
    await expectRefusedEverywhere(g, id, NOT_TESTED);
  });
});

/* ------------------------------------------------------------------ D-852, D-854 */
describe('enregistrement rendu deux fois, réglages abîmés', () => {
  it('même enregistrement sur deux pages : une seule ligne ; deux versions différentes : refusées', async () => {
    const [a, b] = genericIssues(2);
    rest().issues.push(a!, b!, b!);
    const id = await createSource();
    const read = await analyse(id);
    expect(read.rows.map((r) => [r.kind, r.errors])).toEqual([['new_in_file', []], ['new_in_file', []]]);
    rest().issues.splice(2, 1, { ...b!, title: 'Autre titre' });
    expect((await analyse(id)).rows.filter((r) => r.status === 'error')).toHaveLength(2);
  });

  it('réglages d’un autre type, illisibles ou incomplets : refus clair, la liste s’ouvre', async () => {
    rest().issues.push(...genericIssues(1));
    const id = await createSource();
    const db = g.context.requireSession().db;
    for (const config of ['{"calendar":{"calendarName":"A"}}', 'null', '{"spreadsheet":{"direction":"incoming"}}']) {
      db.run('UPDATE connector_connections SET config = ? WHERE id = ?', config, id);
      await expect(analyse(id)).rejects.toMatchObject({ code: 'VALIDATION' });
      expect((await g.app.call('connectors.list', { projectId: g.projectId })).map((c) => c.id)).toContain(id);
    }
  });
});
