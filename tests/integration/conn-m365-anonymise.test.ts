/**
 * Chantier CONN-M365-2 — journal pour Microsoft 365 (demande M365-D7), par l'API réelle : les genres `m365_account` et
 * `m365_send` portent un libellé (« Compte Microsoft 365 », « Envoi par Microsoft 365 ») dans les filtres du journal et
 * dans son export CSV, au lieu de la clé brute. Les essais de l'export anonymisé (M365-D8), qui portaient sur le compte
 * d'une autre personne de l'équipe, ont été retirés avec le travail en équipe (D-313).
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { testEnv, type TestEnv } from '../helpers/backend';
import { debutDeMinute } from '../helpers/minute';
import { startSimulatedM365, type SimulatedM365 } from '../fixtures/conn-m365/simulated-m365';

const PW = 'mot-de-passe-de-test';
const decryptedText = async (path: string) => (await decryptPayload(path, { password: PW })).plain.toString('utf8');

let sim: SimulatedM365;
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let sorties: string;

beforeAll(async () => {
  sim = await startSimulatedM365();
});
afterAll(() => sim.close());

/**
 * Espace individuel (D-313) : la personne relie un compte Microsoft 365 (« Camille Essai », camille.essai@exemple.test, chez le
 * faux fournisseur) et envoie un courriel à deux personnes, puis un second à une seule.
 */
beforeEach(async () => {
  sim.reset();
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore(), clock: debutDeMinute() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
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
  sorties = join(env.root, 'sorties');
  mkdirSync(sorties, { recursive: true });
});
afterEach(() => env.cleanup());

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
