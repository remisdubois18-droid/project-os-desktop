/**
 * Tranche CF-E1a (fiche `connecteurs-familles` v11, §2.11 R9) — messages des règles du rapprochement sûr face au filtre
 * d'accès (`filterConnectorRows`, `neutralMessages`), par les appels réels (`connectors.analyse`, `connectors.run`,
 * `connectors.getSync`) d'un compte qui lit le projet sauf certains objets.
 *
 * Le filtre retire les lignes liées à un objet que le compte ne lit pas et neutralise les messages de niveau
 * synchronisation qui citent leur référence ou leur titre ; il ne voit ni un numéro de ligne, ni un message porté par une
 * ligne gardée. Règle R9 : un message de ligne ne nomme que l'objet de sa ligne (R2 a sans l'objet relié, R3 d sans
 * variante qui dit l'état d'un objet, motif de R5 sans « relier » ni « créer son objet ») ; une raison de la politique
 * compte les lignes, sans les citer.
 * Limite écrite (fiche, R9) : les nombres restent ceux du module, lignes retirées comprises.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { SpreadsheetConfig } from '../../src/core/contracts/api/connectors';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const readObject = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
const leaks = (value: unknown, secrets: string[]) => {
  const text = JSON.stringify(value);
  return secrets.filter((s) => text.includes(s));
};

describe('lecteur partiel : messages du rapprochement sûr (R9)', () => {
  it('analyse, politique et synchronisation enregistrée : ni titre ni identifiant d’un objet illisible, ni état d’objet, ni numéro de ligne dans une raison', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const lue = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action lue' });
    const a2 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRET-A2' });
    mkdirSync(join(env.root, 'echange'), { recursive: true });
    const file = join(env.root, 'echange', 'suivi.csv');
    const write = (rows: string[][]) => writeFileSync(file, CSV_BOM + csvLines([['Référence', 'Titre'], ...rows], ';'));
    write([['A-1', 'Action lue'], ['A-2', 'Action SECRET-A2']]);
    const config: SpreadsheetConfig = { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] };
    const conn = await app.call('connectors.create', { projectId: p.id, kind: 'spreadsheet', label: 'Suivi', filePath: file, spreadsheet: config });
    const first = await app.call('connectors.analyse', { id: conn.id });
    const sync = await app.call('connectors.apply', { id: conn.id, fingerprint: first.fingerprint });
    // Objet supprimé (A-3) et objet non relié (A-4), que le compte ne lira pas.
    const a3 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRET-SUPPR' });
    await app.call('items.delete', { id: a3.id, rev: a3.rev });
    const a4 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRET-A4' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const cur = await app.call('connectors.get', { id: conn.id });
    await app.call('connectors.setPolicy', { id: conn.id, rev: cur.rev, policy: { mode: 'policy', toProject: true, toFile: true, createItems: true } });
    // Compte partiel : lit l'objet A-1 seul ; peut analyser et lancer la politique.
    const coline = await app.call('access.createAccount', { name: 'Coline' });
    const role = await app.call('access.createRole', { name: 'Partiel', permissions: [{ grant: { kind: 'group', group: 'connectors' }, scope: WS }, readObject(lue.id)] });
    await app.call('access.assign', { accountId: coline.id, roleId: role.id, scope: WS });
    const SECRETS = ['SECRET-A2', 'SECRET-SUPPR', 'SECRET-A4', a2.id, a3.id, a4.id];
    const STATES = ['supprimé sur ce poste', 'déjà relié à une autre ligne', 'relier son objet', 'créer son objet'];
    const asColine = async () => {
      await app.call('access.selectAccount', { accountId: coline.id });
      await expect(app.call('items.get', { id: a2.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
      const views = { analysis: await app.call('connectors.analyse', { id: conn.id }), run: await app.call('connectors.run', { id: conn.id }), sync: await app.call('connectors.getSync', { id: sync.id }) };
      await app.call('access.selectAccount', { accountId: owner.id });
      return views;
    };

    // 1. R2 a sur la clé A-2 reliée ; R3 d sur la référence de l'objet supprimé (A-3) ; R3 b sur l'objet illisible A-4 ;
    //    R3 d sur A-5 ; ligne nouvelle dont la référence prévue (A-5) est portée par la ligne 7 (motif de R5).
    write([['A-1', 'Action lue'], ['A-2', 'Copie 1'], ['A-2', 'Copie 2'], ['A-3', 'Écrite ailleurs'], ['A-4', 'Ligne quatre'], ['A-5', 'Autre poste'], ['', 'Nouvelle ligne']]);
    const full = await app.call('connectors.analyse', { id: conn.id });
    // Préconditions (vues de l'administratrice) : chaque règle visée produit sa ligne.
    expect(full.rows.filter((r) => r.line === 3 || r.line === 4).map((r) => [r.status, r.itemId])).toEqual([
      ['error', null],
      ['error', null],
    ]);
    expect(full.rows.find((r) => r.line === 5)).toMatchObject({ kind: 'new_in_file', status: 'signal', itemId: null, allowed: ['keep', 'create'] });
    expect(full.rows.find((r) => r.line === 6)).toMatchObject({ kind: 'matched', status: 'signal', itemId: a4.id });
    expect(full.rows.find((r) => r.line === 8)).toMatchObject({ status: 'error', itemId: null });
    expect(full.rows.find((r) => r.line === 8)!.errors.join(' ')).toContain('figure déjà à la ligne 7 du fichier, qui attend votre choix');
    const one = await asColine();
    expect(leaks(one, SECRETS)).toEqual([]);
    expect(leaks(one, STATES)).toEqual([]);
    expect(one.analysis.rows.map((r) => r.line)).toEqual([2, 3, 4, 5, 7, 8]);
    expect(one.run.applied).toBe(false);
    expect(one.run.reasons).toEqual(['Rien n’est écrit : 6 ligne(s) signalée(s) ou en erreur attendent votre choix ou une correction du fichier. Ouvrez « Analyser la synchronisation » pour choisir.']);
    expect(one.run.reasons.join(' ')).not.toMatch(/ligne \d/);

    // 2. Rien n'est à écrire et aucune ligne n'est en erreur : la raison ne cite pas la ligne 5 (objet illisible A-4,
    //    rapproché par référence, retirée par le filtre).
    write([['A-1', 'Action lue'], ['A-2', 'Action SECRET-A2'], ['A-3', 'Écrite ailleurs'], ['A-4', 'Ligne quatre'], ['A-5', 'Autre poste']]);
    const two = await asColine();
    expect(leaks(two, SECRETS)).toEqual([]);
    expect(leaks(two, STATES)).toEqual([]);
    expect(two.analysis.rows.map((r) => r.line)).toEqual([2, 4, 6]);
    expect(two.run.applied).toBe(false);
    expect(two.run.reasons).toEqual(['Rien n’est écrit : 3 ligne(s) signalée(s) ou en erreur attendent votre choix ou une correction du fichier. Ouvrez « Analyser la synchronisation » pour choisir.']);
    expect(two.run.reasons.join(' ')).not.toMatch(/ligne \d/);
  }, 60_000);
});
