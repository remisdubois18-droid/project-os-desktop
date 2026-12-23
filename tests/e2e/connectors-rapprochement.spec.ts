/**
 * Tranche CF-E1a (fiche `connecteurs-familles` v11, §3.2) — parcours dans l'application assemblée : rapprochement sûr d'un
 * tableur d'échange, hors première synchronisation.
 * 1. Ligne sans lien dont la référence est celle d'un objet non relié : « Ne rien faire (signalé à nouveau) » par
 *    défaut, rien d'écrit ; « Relier la ligne à cet objet » choisi : application, puis ligne reliée par son lien.
 * 2. Ligne dont la référence a la forme des références Project OS, sans objet ici : « Ne rien faire » par défaut, rien
 *    d'écrit ; « Créer l'objet dans Project OS » choisi : création, avertissement visible, référence réécrite.
 * 3. Ligne dont l'identifiant vient d'un autre outil, sous politique : rien d'écrit, raison « à confirmer » (R3 h).
 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { ConnectorPolicyRun } from '../../src/core/contracts/api/connectors';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('rapprochement sûr : rien d’écrit par défaut, liaison et création sur choix, identifiant d’un autre outil jamais remplacé par politique', async () => {
  const s = sandbox();
  const sheet = join(s.root, 'suivi-rapprochement.csv');
  const write = (rows: string[][]) => writeFileSync(sheet, CSV_BOM + csvLines([['Référence', 'Titre'], ...rows], ';'));
  const fileText = () => readFileSync(sheet, 'utf8').replace(/^﻿/, '');
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace rapprochement');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace rapprochement'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace rapprochement');
    type It = { id: string; ref: string; rev: number; title: string };
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet rapprochement', methodKey: 'builtin.simple' });
    await api<It>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Premier', fields: {} });
    write([['A-1', 'Premier']]);
    const conn = await api<{ id: string }>(page, 'connectors.create', {
      projectId: project.id,
      kind: 'spreadsheet',
      label: 'Suivi rapprochement',
      filePath: sheet,
      spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] },
    });
    const first = await api<{ fingerprint: string }>(page, 'connectors.analyse', { id: conn.id });
    await api(page, 'connectors.apply', { id: conn.id, fingerprint: first.fingerprint });
    const other = await api<It>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Objet non relié', fields: {} });
    expect(other.ref).toBe('A-2');
    // Le fichier porte, écrites ailleurs, la référence A-2 et une référence de forme Project OS inconnue ici (A-7).
    write([['A-1', 'Premier'], ['A-2', 'Ligne écrite ailleurs'], ['A-7', 'Forme Project OS inconnue']]);
    const before = fileText();
    const items = async () => (await api<It[]>(page, 'items.list', { projectId: project.id, typeKeys: ['action'] })).map((i) => [i.ref, i.title]);

    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Connecteurs');
    await page.getByRole('button', { name: 'Détail de « Suivi rapprochement »' }).click();
    await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
    const matched = page.locator('tr[data-row="A-2"]');
    const foreign = page.locator('tr[data-row="ligne-4"]');
    await expect(matched).toHaveAttribute('data-status', 'signal');
    await expect(foreign).toHaveAttribute('data-status', 'signal');
    const matchedChoice = matched.getByRole('combobox');
    const foreignChoice = foreign.getByRole('combobox');
    await expect(matchedChoice).toHaveValue('keep');
    await expect(matchedChoice.locator('option')).toHaveText(['Ne rien faire (signalé à nouveau)', 'Relier la ligne à cet objet']);
    await expect(foreignChoice).toHaveValue('keep');
    await expect(foreignChoice.locator('option')).toHaveText(['Ne rien faire (signalé à nouveau)', 'Créer l’objet dans Project OS']);
    await expect(matched).toContainText('Rien n’est écrit par défaut : choisissez « Relier la ligne à cet objet » seulement si la ligne le désigne.');
    await expect(foreign).toContainText('de la forme des références Project OS de ce type, mais aucun objet disponible de ce type ne la porte sur ce poste');
    await shot(page, 'cf-e1a-01-a-revoir');

    // Par défaut : application confirmée, rien n'est écrit (objet, fichier).
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Synchronisation de « Suivi rapprochement » appliquée' })).toContainText('0 ligne reportée dans le projet, 0 dans le fichier');
    expect(fileText()).toBe(before);
    expect(await items()).toEqual([
      ['A-1', 'Premier'],
      ['A-2', 'Objet non relié'],
    ]);

    // « Relier la ligne à cet objet » : la ligne est reliée, son titre repris (le fichier est maître du titre).
    await page.getByRole('button', { name: 'Nouvelle analyse' }).click();
    await matched.getByRole('combobox').selectOption('link');
    await expect(matched).toHaveAttribute('data-status', 'update');
    await expect(matched).toContainText('La ligne 3 est reliée par votre choix à l’objet « Objet non relié » (A-2)');
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Synchronisation de « Suivi rapprochement » appliquée' })).toContainText('1 ligne reportée dans le projet');
    expect(await items()).toEqual([
      ['A-1', 'Premier'],
      ['A-2', 'Ligne écrite ailleurs'],
    ]);
    await page.getByRole('button', { name: 'Nouvelle analyse' }).click();
    await page.getByLabel('Afficher aussi les lignes inchangées').check();
    await expect(page.locator('tr[data-row="A-2"]')).toHaveAttribute('data-status', 'unchanged');

    // « Créer l'objet dans Project OS » : création, avertissement visible, A-7 remplacé par la référence de l'objet.
    await page.locator('tr[data-row="ligne-4"]').getByRole('combobox').selectOption('create');
    await expect(page.locator('tr[data-row="ligne-4"]')).toHaveAttribute('data-status', 'create');
    await expect(page.locator('tr[data-row="ligne-4"]')).toContainText('Ligne 4 créée par votre choix.');
    await expect(page.locator('tr[data-row="ligne-4"]')).toContainText('Le poste ou l’Espace de travail qui a écrit A-7 reliera ensuite cette ligne à un autre de ses objets.');
    await shot(page, 'cf-e1a-02-creer-sur-choix');
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Synchronisation de « Suivi rapprochement » appliquée' })).toBeVisible();
    expect(await items()).toEqual([
      ['A-1', 'Premier'],
      ['A-2', 'Ligne écrite ailleurs'],
      ['A-3', 'Forme Project OS inconnue'],
    ]);
    expect(fileText()).toBe('Référence;Titre\r\nA-1;Premier\r\nA-2;Ligne écrite ailleurs\r\nA-3;Forme Project OS inconnue\r\n');
    await page.getByRole('button', { name: 'Fermer' }).first().click();

    // Politique : un identifiant d'un autre outil n'est jamais remplacé sans confirmation (R3 h).
    const cur = await api<{ rev: number }>(page, 'connectors.get', { id: conn.id });
    await api(page, 'connectors.setPolicy', { id: conn.id, rev: cur.rev, policy: { mode: 'policy', toProject: true, toFile: true, createItems: true } });
    writeFileSync(sheet, '﻿' + fileText() + 'T-9;Ticket d’un autre outil\r\n');
    const withTicket = fileText();
    await rubrique(nav, 'Connecteurs');
    await page.getByRole('button', { name: 'Détail de « Suivi rapprochement »' }).click();
    await page.getByRole('button', { name: 'Appliquer selon la politique' }).click();
    const refused = page.getByRole('status').filter({ hasText: 'Rien n’a été appliqué par la politique' });
    await expect(refused).toContainText('1 création avec un identifiant d’un autre outil ou d’une autre méthode, qui serait remplacé dans le fichier : à confirmer.');
    await shot(page, 'cf-e1a-03-politique');
    expect(fileText()).toBe(withTicket);
    expect((await items()).length).toBe(3);
    const run = await api<ConnectorPolicyRun>(page, 'connectors.run', { id: conn.id });
    expect(run.applied).toBe(false);
    const ticket = run.analysis.rows.find((r) => r.line === 5)!;
    expect(ticket.status).toBe('create');
    expect(ticket.warnings.some((w) => w.startsWith('Réécriture : l’identifiant « T-9 »'))).toBe(true);
  } finally {
    await app.close();
  }
});
