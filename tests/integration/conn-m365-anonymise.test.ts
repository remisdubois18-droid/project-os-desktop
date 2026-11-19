/**
 * Chantier CONN-M365-2 — journal et export anonymisé pour Microsoft 365 (demandes M365-D7 et M365-D8), par l'API réelle.
 *
 * - Journal : les genres `m365_account` et `m365_send` portent un libellé (« Compte Microsoft 365 », « Envoi par
 *   Microsoft 365 ») dans les filtres du journal et dans son export CSV, au lieu de la clé brute.
 * - Export anonymisé (`backup.exportData`, `privacy.anonymizeOthers`) : il emporte les deux tables Microsoft 365 ; ni
 *   l'adresse, ni le nom, ni le libellé du compte d'une autre personne, ni ses destinataires n'y restent en clair, et
 *   l'identifiant du compte Project OS qui a relié le compte (`owner_id`) est remplacé.
 * - Limite constatée et gardée par un essai « attendu en échec » : les adresses des destinataires citées dans le
 *   résumé partagé d'un envoi (`m365_send`) restent en clair — l'aide de l'export (`anonymize.ts`, zone SAV) relève une
 *   valeur de colonne entière, pas les éléments d'une liste JSON (demande M365-2-D2 de la fiche).
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedM365, type SimulatedM365 } from '../fixtures/conn-m365/simulated-m365';

const PW = 'mot-de-passe-de-test';
const decryptedText = async (path: string) => (await decryptPayload(path, { password: PW })).plain.toString('utf8');
type Dump = { name: string; columns: string[]; rows: Record<string, unknown>[] };

let sim: SimulatedM365;
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let bernardId: string;
let sorties: string;

beforeAll(async () => {
  sim = await startSimulatedM365();
});
afterAll(() => sim.close());

/**
 * Espace d'équipe : « Testeur » (exportateur) et « Bernard », qui relie son compte Microsoft 365 (« Camille Essai »,
 * camille.essai@exemple.test, chez le faux fournisseur) et envoie un courriel à deux personnes, puis un second à une seule.
 */
beforeEach(async () => {
  sim.reset();
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
  const exporter = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const bernard = await app.call('access.createAccount', { name: 'Bernard' });
  bernardId = bernard.id;
  const admin = (await app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
  await app.call('access.assign', { accountId: bernard.id, roleId: admin.id, scope: { kind: 'workspace' } });
  await app.call('access.selectAccount', { accountId: bernard.id });
  const a = await app.call('connectors.m365Create', { label: 'Boîte de Noémie Durand', clientId: sim.clientId, tenant: sim.tenant, uses: { invitation: true, mail: true }, authority: sim.authority, graph: sim.graph });
  const pending = await app.call('connectors.m365Connect', { id: a.id });
  await sim.approve(pending.pending!.authorizationUrl);
  for (let i = 0; i < 200 && (await app.call('connectors.m365Accounts'))[0]!.state === 'pending'; i++) await new Promise((r) => setTimeout(r, 10));
  for (const to of [['alice@exemple.test', 'bruno@exemple.test'], ['chloe@exemple.test']]) {
    const input = { id: a.id, projectId, to, subject: 'Point du projet', body: 'Bonjour.' };
    const preview = await app.call('connectors.m365MailPreview', input);
    await app.call('connectors.m365MailSend', { ...input, fingerprint: preview.fingerprint, consent: true });
  }
  expect(sim.mails).toHaveLength(2);
  await app.call('access.selectAccount', { accountId: exporter.id });
  sorties = join(env.root, 'sorties');
  mkdirSync(sorties, { recursive: true });
});
afterEach(() => env.cleanup());

async function exported(anonymizeOthers: boolean) {
  const dest = join(sorties, anonymizeOthers ? 'anonyme.json' : 'clair.json');
  await app.call('backup.exportData', { destination: dest, password: PW, ...(anonymizeOthers ? { privacy: { anonymizeOthers: true } } : {}) });
  const raw = await decryptedText(dest);
  const doc = JSON.parse(raw) as { tables: Dump[]; events: { entityKind: string; data: unknown; actorName: string }[] };
  const table = (name: string) => doc.tables.find((t) => t.name === name)!;
  return { raw, doc, accounts: table('connector_m365_accounts'), sends: table('connector_m365_sends') };
}

describe('Microsoft 365 : journal (M365-D7)', () => {
  it('les deux genres ont un libellé dans les filtres du journal et dans son export CSV, jamais la clé brute', async () => {
    const facets = await app.call('backup.auditFacets');
    const labels = Object.fromEntries(facets.elementTypes.map((t) => [t.value, t.label]));
    expect(labels.m365_account).toBe('Compte Microsoft 365');
    expect(labels.m365_send).toBe('Envoi par Microsoft 365');
    const dest = join(sorties, 'journal.csv');
    await app.call('backup.auditExportCsv', { destination: dest, password: PW });
    const csv = await decryptedText(dest);
    expect(csv).toContain(';Compte Microsoft 365;');
    expect(csv).toContain(';Envoi par Microsoft 365;');
    expect(csv).not.toMatch(/;m365_(account|send);/);
  });
});

describe('Microsoft 365 : export anonymisé (M365-D8)', () => {
  it('témoin : l’export en clair emporte les deux tables, avec l’adresse, le nom, le libellé, les destinataires et le compte qui a relié', async () => {
    const { accounts, sends } = await exported(false);
    expect(accounts.rows).toHaveLength(1);
    expect(accounts.rows[0]).toMatchObject({ username: 'camille.essai@exemple.test', display_name: 'Camille Essai', label: 'Boîte de Noémie Durand', owner_id: bernardId, created_by: 'Bernard' });
    expect(sends.rows.map((r) => r.recipients).sort()).toEqual(['["alice@exemple.test","bruno@exemple.test"]', '["chloe@exemple.test"]']);
    expect(sends.rows[0]).toMatchObject({ by_name: 'Bernard' });
  });

  it('table des comptes : ni adresse, ni nom, ni libellé de la personne ; compte qui a relié remplacé', async () => {
    const { accounts, raw } = await exported(true);
    const row = accounts.rows[0]!;
    const text = JSON.stringify(accounts);
    for (const clear of ['camille.essai@exemple.test', 'Camille Essai', 'Boîte de Noémie Durand', 'Noémie', 'Bernard', bernardId]) expect(text).not.toContain(clear);
    for (const column of ['username', 'display_name', 'label', 'owner_id', 'created_by', 'updated_by']) expect(row[column]).toMatch(/^Personne \d+$/);
    // Le compte qui a relié garde un seul pseudonyme, celui de ses écritures.
    expect(row.owner_id).toBe(row.created_by);
    // L'adresse, le nom et le libellé du compte ne restent nulle part dans le document (historique compris).
    for (const clear of ['camille.essai@exemple.test', 'Camille Essai', 'Boîte de Noémie Durand', bernardId]) expect(raw).not.toContain(clear);
  });

  it('table des envois : aucun destinataire en clair, auteur remplacé', async () => {
    const { sends } = await exported(true);
    const text = JSON.stringify(sends);
    for (const clear of ['alice@exemple.test', 'bruno@exemple.test', 'chloe@exemple.test', 'Bernard', 'camille.essai@exemple.test']) expect(text).not.toContain(clear);
    for (const r of sends.rows) expect(r.by_name).toMatch(/^Personne \d+$/);
  });

  it('historique : l’adresse du compte qui envoie n’est plus dans le résumé partagé de l’envoi', async () => {
    const { doc } = await exported(true);
    const summaries = doc.events.filter((e) => e.entityKind === 'm365_send').map((e) => JSON.stringify(e));
    expect(summaries).toHaveLength(2);
    for (const s of summaries) {
      expect(s).not.toContain('camille.essai@exemple.test');
      expect(s).not.toContain('Bernard');
    }
  });

  // Limite connue (demande M365-2-D2, zone SAV) : cet essai passera au vert quand l'aide de l'export saura relever les
  // éléments d'une liste JSON d'adresses ; `it.fails` le signalera alors (il faudra le rendre ordinaire).
  // Seul motif d'échec admis : une adresse de destinataire encore en clair dans le résumé. Une préparation qui échoue,
  // un nombre de résumés inattendu ou toute autre erreur font **sortir sans échec** : `it.fails` passe alors au rouge.
  it.fails('historique : les adresses des destinataires ne sont plus dans le résumé partagé de l’envoi (limite connue)', async () => {
    const RECIPIENTS = ['alice@exemple.test', 'bruno@exemple.test', 'chloe@exemple.test'];
    let summaries: string;
    try {
      const { doc } = await exported(true);
      const events = doc.events.filter((e) => e.entityKind === 'm365_send');
      if (events.length !== 2) return;
      summaries = events.map((e) => JSON.stringify(e)).join('\n');
    } catch {
      return;
    }
    const clear = RECIPIENTS.filter((address) => summaries.includes(address));
    // Motif vérifié : exactement les trois adresses, et rien d'autre, font échouer.
    if (clear.length !== 0 && clear.length !== RECIPIENTS.length) return;
    expect(clear, 'adresses de destinataires encore en clair dans le résumé partagé').toEqual([]);
  });
});
