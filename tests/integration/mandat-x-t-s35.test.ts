/**
 * Mandat D-288, tranche x-t-essais (CH-379), situations S35-b et OUT-2 (reprise de connecteur) — application réelle, base
 * temporaire, connecteur simulé par un tableur d'échange local (aucun outil réel).
 *
 * 1. Coupure au milieu d'un « Appliquer » : les objets sont écrits dans la transaction, puis l'écriture du fichier échoue (fichier
 *    protégé en écriture) : rien n'est gardé dans le projet, le fichier est intact, l'échec est inscrit à l'historique.
 * 2. Rejeu : nouvelle analyse, puis application : un seul objet par ligne ; références écrites dans le fichier.
 * 3. Rejeu à l'identique : rien à faire, aucun doublon.
 * 4. Donnée manquante : le fichier a disparu ; rien n'est écrit ; revenu, rien à faire.
 * « Réinitialiser la comparaison » ne vaut que pour une source d'enregistrements (descripteur) : déjà essayé par
 * `tests/e2e/connectors-reinitialiser-comparaison.spec.ts`, non rejoué ici.
 */
import { chmodSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let connId: string;
let sheet: string;

const fileText = () => readFileSync(sheet, 'utf8').replace(/^﻿/, '');
const titles = async () => (await app.call('items.list', { projectId, typeKeys: ['action'] })).filter((i) => !i.deletedAt).map((i) => [i.ref, i.title, i.origin.kind]);

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Reprise' });
  projectId = (await app.call('projects.create', { name: 'Déménagement des services', methodKey: 'builtin.simple' })).id;
  sheet = join(env.root, 'suivi-prestataire.csv');
  writeFileSync(sheet, CSV_BOM + csvLines([['Référence', 'Titre'], ['', 'Commander les badges'], ['', 'Réserver le monte-charge'], ['', 'Prévenir l’accueil']], ';'));
  connId = (
    await app.call('connectors.create', {
      projectId,
      kind: 'spreadsheet',
      label: 'Suivi du prestataire',
      filePath: sheet,
      spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] },
    })
  ).id;
});
afterEach(() => {
  try {
    chmodSync(sheet, 0o644);
  } catch {
    /* fichier absent */
  }
  env.cleanup();
});

describe('S35-b — reprise coupée en cours, rejeu sans doublon', () => {
  it('coupure au milieu d’un « Appliquer », rejeu, rejeu à l’identique, fichier disparu : un seul objet par ligne', async () => {
    const before = fileText();
    const a1 = await app.call('connectors.analyse', { id: connId });
    expect(a1.counts.toProject).toBe(3);

    // 1. Coupure : le fichier ne peut plus être écrit au moment où la transaction le réécrit (dernier pas de l'application).
    chmodSync(sheet, 0o444);
    await expect(app.call('connectors.apply', { id: connId, fingerprint: a1.fingerprint })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await titles()).toEqual([]);
    expect(fileText()).toBe(before);
    const syncs = await app.call('connectors.syncs', { connectionId: connId });
    expect(syncs.map((s) => s.outcome)).toEqual(['failed']);
    expect(syncs[0]!.error).toMatch(/protégé en écriture|n’a pas pu être écrit/);

    // 2. Rejeu après la panne : nouvelle analyse (même contenu), application ; un seul objet par ligne, références écrites.
    chmodSync(sheet, 0o644);
    const a2 = await app.call('connectors.analyse', { id: connId });
    expect(a2.counts.toProject).toBe(3);
    await app.call('connectors.apply', { id: connId, fingerprint: a2.fingerprint });
    expect(await titles()).toEqual([
      ['A-1', 'Commander les badges', 'connector'],
      ['A-2', 'Réserver le monte-charge', 'connector'],
      ['A-3', 'Prévenir l’accueil', 'connector'],
    ]);
    expect(fileText()).toBe('Référence;Titre\r\nA-1;Commander les badges\r\nA-2;Réserver le monte-charge\r\nA-3;Prévenir l’accueil\r\n');

    // 3. Rejeu à l'identique : rien à faire.
    const a3 = await app.call('connectors.analyse', { id: connId });
    expect(a3.nothingToDo).toBe(true);
    await app.call('connectors.apply', { id: connId, fingerprint: a3.fingerprint });
    expect(await titles()).toHaveLength(3);

    // 4. Panne de donnée : le fichier a disparu (partage débranché). Analyse impossible, rien d'écrit ; fichier revenu : rien à faire.
    const saved = readFileSync(sheet);
    unlinkSync(sheet);
    const gone = await app.call('connectors.analyse', { id: connId });
    expect(gone.problems.join(' ')).toMatch(/suivi-prestataire\.csv|introuvable|n’existe/);
    expect(await titles()).toHaveLength(3);
    writeFileSync(sheet, saved);
    const a4 = await app.call('connectors.analyse', { id: connId });
    expect(a4.nothingToDo).toBe(true);
    expect(await titles()).toHaveLength(3);
    expect((await app.call('connectors.syncs', { connectionId: connId })).map((s) => s.outcome)).toEqual(['applied', 'applied', 'failed']);
  });
});
