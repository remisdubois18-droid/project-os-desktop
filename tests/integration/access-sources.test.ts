/**
 * Fichier source des méthodes qui copient ou lisent un fichier choisi (R2-K-5, M2-K-1, M2-K-4) : les 6 méthodes que les
 * essais des revues ne couvraient pas. Chaque méthode est accordée par son nom sur tout l'espace à Wes, qui ne lit que
 * le projet Alpha : un fichier de Bêta est refusé par le contrôle du fichier source (FORBIDDEN), un fichier hors de
 * l'espace ne l'est jamais (le gestionnaire répond ensuite ce qu'il répond : OK, NOT_FOUND, VALIDATION…).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { p as para, writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const code = (p: Promise<unknown>) => p.then(() => 'OK').catch((e: PosError) => e.code);
const METHODS = ['backup.inspect', 'studio.readPack', 'documents.importTemplate', 'documents.importTemplateVersion', 'extensions.inspect', 'connectors.update'];

describe('fichier source des 6 méthodes restantes (M2-K-4)', () => {
  it('fichier de Bêta refusé, fichier hors de l’espace jamais refusé par le contrôle', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await app.call('methods.importDefinition', { definition: documentsSimpleMethod() });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_documents' });
    const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'exemple.simple_documents' });
    const outside = writeDocx(join(env.root, 'externe.docx'), para('Externe {{titre}}'));
    const bDoc = await app.call('documents.importFile', { projectId: beta.id, typeKey: 'document', sourcePath: outside, title: 'Secret B' });
    const betaFile = bDoc.versions[0]!.absolutePath;
    // Relance 1 de COORD-FUITES-D268 (m8) : une vraie connexion d'Alpha (que Wes lit) — sur une connexion inexistante, son écriture
    // recevait le refus « LIRE » de la fuite 4 (B3) avant le contrôle du fichier source, qui n'était donc plus prouvé pour cette méthode.
    const csv = join(env.root, 'suivi.csv');
    writeFileSync(csv, CSV_BOM + csvLines([['Référence', 'Titre'], ['A-1', 'Visible']], ';'));
    const connection = await app.call('connectors.create', { projectId: alpha.id, kind: 'spreadsheet', label: 'Suivi', filePath: csv, spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] } });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const wes = await app.call('access.createAccount', { name: 'Wes' });
    const methods = await app.call('access.createRole', { name: 'Méthodes à fichier', permissions: METHODS.map((method): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS })) });
    const reads = await app.call('access.createRole', { name: 'Lectures', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }] });
    await app.call('access.assign', { accountId: wes.id, roleId: methods.id, scope: WS });
    await app.call('access.assign', { accountId: wes.id, roleId: reads.id, scope: { kind: 'project', projectId: alpha.id } });
    await app.call('access.selectAccount', { accountId: wes.id });
    const unknownId = '01990000-0000-7000-8000-0000000000ee';
    const calls = (path: string): Record<string, Promise<unknown>> => ({
      'backup.inspect': app.call('backup.inspect', { path }),
      'studio.readPack': app.call('studio.readPack', { path }),
      'documents.importTemplate': app.call('documents.importTemplate', { sourcePath: path, name: 'Modèle' }),
      'documents.importTemplateVersion': app.call('documents.importTemplateVersion', { templateId: unknownId, sourcePath: path }),
      'extensions.inspect': app.call('extensions.inspect', { path }),
      'connectors.update': app.call('connectors.update', { id: connection.id, rev: connection.rev, filePath: path }),
    });
    const run = async (path: string) => {
      // Gestionnaire attaché à chaque appel dès sa création (D-232) : les six appels partent ensemble ; attendus un à un,
      // un refus tombé pendant l'attente d'un autre (importTemplate attend désormais un vrai retrait asynchrone) serait sinon
      // un rejet non traité.
      const pending = Object.entries(calls(path)).map(([k, p]) => [k, code(p)] as const);
      const out: Record<string, string> = {};
      for (const [k, c] of pending) out[k] = await c;
      return out;
    };
    const fromBeta = await run(betaFile);
    writeFileSync(join(env.root, 'externe.json'), '{}');
    const fromOutside = await run(outside);
    console.info('[access] sources Bêta', JSON.stringify(fromBeta), '; hors de l’espace', JSON.stringify(fromOutside));
    for (const m of METHODS) {
      expect(fromBeta[m], m).toBe('FORBIDDEN');
      expect(fromOutside[m], m).not.toBe('FORBIDDEN');
    }
    await app.call('access.selectAccount', { accountId: owner.id });
  });
});
