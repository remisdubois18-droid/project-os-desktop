/**
 * Précisions des capacités des méthodes de M (mission 2 de K, demande M-2, RC-03) et de N (relance 1 de la mission 2) :
 * elles sortent de la règle par défaut ; lectures et usages à la portée du projet, réglages en administration.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ACCESS_RULES } from '../../src/backend/modules/access/service';
import { catalogEntries } from '../../src/core/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const code = (p: Promise<unknown>) => p.then(() => 'OK').catch((e: PosError) => e.code);

describe('précisions des méthodes de M', () => {
  it('natures et portées demandées par M-2, méthode par méthode (aucun total : une méthode ajoutée ne fait rien échouer)', () => {
    const expected: Record<string, [string, string]> = {
      'connectors.catalog': ['read', 'workspace'],
      'connectors.setSecret': ['admin', 'entity'],
      'connectors.clearSecret': ['admin', 'entity'],
      'connectors.setPolicy': ['admin', 'entity'],
      'connectors.testRemote': ['write', 'entity'],
      'connectors.run': ['write', 'entity'],
      'providers.catalog': ['read', 'workspace'],
      'providers.list': ['read', 'workspace'],
      'providers.get': ['read', 'workspace'],
      'providers.create': ['admin', 'workspace'],
      'providers.update': ['admin', 'workspace'],
      'providers.archive': ['admin', 'workspace'],
      'providers.setKey': ['admin', 'workspace'],
      'providers.clearKey': ['admin', 'workspace'],
      'providers.enable': ['admin', 'workspace'],
      'providers.disable': ['admin', 'workspace'],
      'providers.test': ['write', 'workspace'],
      'providers.preview': ['read', 'project'],
      'providers.run': ['write', 'project'],
      'providers.runs': ['read', 'optionalProject'],
      // Assistants « Projet » et « Administration » (fiche `assistants-projet-admin` v8, tranche T0, §2.7).
      'providers.askPreview': ['read', 'project'],
      'providers.ask': ['write', 'project'],
      'providers.askRuns': ['read', 'optionalProject'],
      // Méthodes de N (relance 1 de la mission 2 ; accords au niveau de l'espace, D2-9).
      'extensions.policy': ['read', 'workspace'],
      'extensions.activity': ['read', 'workspace'],
      'extensions.grant': ['admin', 'workspace'],
      'extensions.revoke': ['admin', 'workspace'],
      'extensions.setPolicy': ['admin', 'workspace'],
      'extensions.run': ['write', 'workspace'],
      'extensions.stop': ['write', 'workspace'],
      // Enregistrements de M (LIV-20260928-1355-K).
      'recordings.setRetention': ['admin', 'workspace'],
      'recordings.applyRetention': ['admin', 'workspace'],
      'recordings.setNotice': ['admin', 'workspace'],
      'recordings.settings': ['read', 'workspace'],
      'recordings.previewRetention': ['read', 'workspace'],
      'recordings.list': ['read', 'firstOf'],
      'recordings.meeting': ['read', 'item'],
      'recordings.transcript': ['read', 'moduleEntity'],
      'recordings.previewSend': ['read', 'moduleEntity'],
      'recordings.previewExtraction': ['read', 'moduleEntity'],
      'recordings.sendAllowed': ['read', 'moduleEntity'],
      'recordings.recordConsent': ['write', 'item'],
      'recordings.importAudio': ['write', 'item'],
      'recordings.transcribe': ['write', 'moduleEntity'],
      'recordings.extractActions': ['write', 'moduleEntity'],
    };
    for (const [method, [nature, target]] of Object.entries(expected)) {
      const r = ACCESS_RULES.get(method);
      // Une méthode retirée de l'API par son responsable n'est pas une erreur de K : elle est seulement signalée.
      if (!r) {
        console.info(`[access] méthode précisée absente de l'API : ${method}`);
        continue;
      }
      expect(r.status, method).toBe('precise');
      expect([r.nature, r.target.kind], method).toEqual([nature, target]);
    }
    for (const m of ['extensions.isolation', 'providers.transcribe', 'recordings.redeemSendConsent']) expect(ACCESS_RULES.get(m)?.status, m).toBe('always');
    // Tranche T0 des assistants : ses trois méthodes sont exigées (jamais seulement signalées comme absentes), précisées
    // dans le groupe `providers`, avec leur paramètre de projet (jamais la règle par défaut ni « toujours permise »).
    for (const m of ['providers.askPreview', 'providers.ask', 'providers.askRuns']) {
      const r = ACCESS_RULES.get(m);
      expect(r, `${m} absente de l’API`).toBeDefined();
      expect([r!.status, r!.group, r!.always ?? null, (r!.target as { param?: string }).param], m).toEqual(['precise', 'providers', null, 'projectId']);
    }
    expect(ACCESS_RULES.get('recordings.importAudio')?.sources).toEqual(['sourcePath']);
  });

  it('recensement : aucune méthode de l’assemblage sous la règle par défaut (information si une méthode s’ajoute)', () => {
    const defaults = [...ACCESS_RULES.values()].filter((r) => r.status === 'default').map((r) => r.method);
    // Une méthode ajoutée plus tard par un autre chantier resterait protégée (règle par défaut) : signalée, jamais un échec.
    if (defaults.length) console.info(`[access] sous la règle par défaut : ${defaults.join(', ')}`);
    expect(ACCESS_RULES.get('recordings.extractActions')?.status).toBe('precise');
  });

  it('texte de portée de l’extraction (M2R4-K-4) : elle demande aussi une permission d’assistant sur le projet', () => {
    const entries = catalogEntries(ACCESS_RULES as never);
    for (const method of ['recordings.previewExtraction', 'recordings.extractActions']) {
      const text = entries.find((e) => e.method === method)!.scopeText;
      expect(text, method).toContain('« Préparer une demande à un assistant »');
      expect(text, method).toContain('« Envoyer une demande à un assistant »');
      expect(text, method).toContain('sur le projet');
    }
    expect(entries.find((e) => e.method === 'recordings.transcribe')!.scopeText).not.toContain('assistant');
  });

  it('sur les API réelles : lecture d’Alpha → demandes d’Alpha seulement ; configurer un fournisseur exige l’administration', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', { name: 'Lecteur', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: WS } as AccessPermission] });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
    await app.call('access.selectAccount', { accountId: lou.id });
    expect(await code(app.call('providers.runs', { projectId: alpha.id }))).toBe('OK');
    expect(await code(app.call('providers.runs', { projectId: beta.id }))).toBe('FORBIDDEN');
    expect(await code(app.call('providers.catalog'))).toBe('OK');
    expect(await code(app.call('providers.create', { providerId: 'openai', label: 'x', baseUrl: 'https://api.exemple', model: 'm' } as never))).toBe('FORBIDDEN');
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(await code(app.call('providers.runs', { projectId: beta.id }))).toBe('OK');
  });
});
