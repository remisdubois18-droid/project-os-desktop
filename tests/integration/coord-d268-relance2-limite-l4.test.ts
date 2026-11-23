/**
 * COORD-FUITES-D268, relance 2, point D8 — **limite écrite L4** (point m4 de la relecture de la cinquième fuite), constatée ici,
 * non une exigence : un compte qui **écrit sur tout l'espace sans le lire** distingue un identifiant connu de l'historique
 * (une connexion, par exemple) d'un identifiant inexistant, en le passant à une méthode d'élément. L'identifiant connu n'est pas
 * « introuvable » pour la garde `knownEntity` : l'écriture est accordée par la permission d'espace, puis le gestionnaire répond
 * « introuvable » ; l'identifiant inexistant reçoit le refus « LIRE ». Aucun droit n'est en jeu (le compte écrit déjà partout),
 * aucun contenu n'est rendu. Si cet écart est fermé un jour, cet essai rougira : il faudra alors retirer la limite L4.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { PosError } from '../../src/core/contracts/errors';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { newId } from '../../src/core/domain/ids';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const WS = { kind: 'workspace' } as const;
const failure = (p: Promise<unknown>) =>
  p.then(
    (): { code: string; message: string } => ({ code: 'OK', message: '' }),
    (e: PosError) => ({ code: e.code as string, message: e.message }),
  );

describe('LIMITE L4 (m4) — identifiant connu de l’historique passé à une méthode d’élément, par un compte qui écrit tout sans lire', () => {
  it('constat : connexion existante → accordé puis « introuvable » ; identifiant inexistant → refus « LIRE »', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const method = pilotageSimpleMethod();
    await a.call('methods.importDefinition', { definition: method });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: method.key, fields: {} });
    const csv = join(env.root, 'suivi.csv');
    writeFileSync(csv, CSV_BOM + csvLines([['Référence', 'Titre'], ['A-1', 'Visible']], ';'));
    const connection = await a.call('connectors.create', { projectId: alpha.id, kind: 'spreadsheet', label: 'Suivi', filePath: csv, spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] } });
    await a.call('access.enableTeam', { confirm: true, accountName: 'Admin' });
    const acc = await a.call('access.createAccount', { name: 'Écrivain' });
    const role = await a.call('access.createRole', { name: 'Écrit tout, ne lit rien', permissions: [{ grant: { kind: 'nature', nature: 'write' }, scope: WS }] });
    await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await a.call('access.selectAccount', { accountId: acc.id });
    const known = await failure(a.call('items.update', { id: connection.id, rev: 1, title: 'X' } as never));
    const phantom = await failure(a.call('items.update', { id: newId(), rev: 1, title: 'X' } as never));
    expect(phantom.code).toBe('FORBIDDEN');
    expect(phantom.message).toMatch(/^Modification refusée : /);
    // L'écart constaté : l'identifiant connu de l'historique ne reçoit pas le refus « LIRE ».
    expect(known.code).toBe('NOT_FOUND');
  }, 60_000);
});
