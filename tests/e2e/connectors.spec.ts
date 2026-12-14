/**
 * Chantier J — parcours réel des connecteurs dans l'application assemblée (UC-39) : section « Connecteurs » →
 * connexion à un tableur d'échange (dialogue natif simulé) avec maître par champ → première synchronisation (export)
 * → modification des deux côtés → analyse avec un conflit → choix → application → vues du projet à jour et fichier
 * réécrit → export d'agenda ICS → fermer, relancer : connexions, état et historique conservés.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { CSV_BOM, csvLines, readCsvCell } from '../../src/core/domain/csv';
import { decodeBytes, readTable } from '../../src/core/imports';
import { unfoldIcs } from '../../src/core/connectors/ics';
import { TEMP_SUFFIX } from '../../src/backend/util/files';
import { ZipReader } from '../../src/backend/util/zip';
import type { Item } from '../../src/core/contracts/entities';
import { dateStyles, readSheet as readXlsxSheet, sharedStrings, workbookSheets } from '../../src/core/imports';
import { excelSerial, writeXlsx, type XlsxSheet } from '../fixtures/imports/xlsx-builder';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

async function stubSaveDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

/** Parties d'un classeur (contenu) et lignes d'une feuille, relues comme par l'import. */
function readWorkbook(path: string, sheetName: string): { parts: Map<string, Buffer>; rows: string[][] } {
  const zip = ZipReader.open(path);
  const parts = new Map(zip.entries.map((e) => [e.name, zip.read(e)] as const));
  zip.close();
  const text = (n: string) => parts.get(n)?.toString('utf8');
  const { sheets, date1904 } = workbookSheets(text('xl/workbook.xml')!, text('xl/_rels/workbook.xml.rels')!);
  const sheet = sheets.find((x) => x.name === sheetName)!;
  const strings = text('xl/sharedStrings.xml');
  const styles = text('xl/styles.xml');
  return { parts, rows: readXlsxSheet(text(sheet.path)!, strings ? sharedStrings(strings) : [], styles ? dateStyles(styles) : new Set(), date1904).records.map((r) => r.cells) };
}

function rewriteXlsx(path: string, sheets: XlsxSheet[]): void {
  rmSync(path, { force: true });
  writeXlsx(path, sheets);
}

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

function readSheet(path: string): string[][] {
  const t = readTable(decodeBytes(new Uint8Array(readFileSync(path))).text, ';');
  return [t.headers, ...t.rows.map((r) => r.cells.map(readCsvCell))];
}

test('agenda entrant : configuration, import réel, mises à jour, conflit et relance sans toucher à la source', async () => {
  const s = sandbox();
  const source = join(s.root, 'agenda-fictif.ics');
  const initial = readFileSync(join(process.cwd(), 'tests/fixtures/connectors/agenda-entrant.ics'), 'utf8');
  writeFileSync(source, initial);
  let { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace agenda');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Agenda'));
    await page.getByLabel('Votre nom').fill('Recette fictive');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace agenda');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet agenda', methodKey: 'builtin.simple' });
    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Connecteurs', exact: true }).click();
    await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
    await page.getByLabel('Nom de la connexion').fill('Agenda entrant fictif');
    await page.getByRole('radio', { name: 'Agenda (ICS)', exact: true }).check();
    await page.getByRole('radio', { name: 'Agenda entrant (fichier vers Project OS)', exact: true }).check();
    await expect(page.getByRole('button', { name: 'Nouveau fichier…' })).toHaveCount(0);
    await expect(page.getByRole('radio', { name: 'Dans un agenda CalDAV' })).toBeDisabled();
    await stubOpenDialog(app, source); await page.getByRole('button', { name: 'Fichier existant…' }).click();
    await expect(page.getByLabel('Fichier d’agenda (ICS)')).toHaveValue(source);
    await expect(page.getByLabel('Colonne de « Titre »')).toHaveValue('Titre');
    await expect(page.getByLabel('Colonne de « Début »')).toHaveValue('Début');
    for (const label of ['Description', 'Échéance', 'Priorité', 'Responsable', 'Statut']) await page.getByLabel(`Synchroniser « ${label} »`).uncheck();
    await expect(page.getByLabel('Maître de « Titre »')).toHaveCount(0);
    await shot(page, 'agenda-entrant-01-correspondances');
    await page.getByRole('button', { name: 'Créer la connexion' }).click();
    await expect(page.getByRole('heading', { name: 'Connexion « Agenda entrant fictif »' })).toBeVisible();
    const mtime = statSync(source).mtimeMs;
    await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
    await expect(page.getByText('Première synchronisation avec « agenda-fictif.ics » (2 lignes ou événements).')).toBeVisible();
    expect(await api<Item[]>(page, 'items.list', { projectId: project.id })).toEqual([]);
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Synchronisation de « Agenda entrant fictif » appliquée' })).toContainText('2 lignes reportées dans le projet, 0 dans le fichier');
    const all = await api<Item[]>(page, 'items.list', { projectId: project.id }); expect(all).toHaveLength(2);
    const item = all.find((i) => i.title === 'Atelier fictif')!; expect(item.fields.debut).toBe('2026-10-20');
    expect(readFileSync(source, 'utf8')).toBe(initial); expect(statSync(source).mtimeMs).toBe(mtime);
    await page.getByRole('button', { name: 'Nouvelle analyse' }).click();
    await expect(page.getByText('Rien à synchroniser : Project OS et le fichier sont à jour.')).toBeVisible();
    await api(page, 'items.update', { id: item.id, rev: item.rev, title: 'Titre local' });
    const changed = initial.replace('Atelier fictif', 'Titre de l’agenda'); writeFileSync(source, changed);
    await page.getByRole('button', { name: 'Relancer l’analyse' }).click();
    const conflict = page.getByRole('group', { name: `Conflit sur « Titre » de ${item.ref} « Titre local »` });
    await expect(conflict).toBeVisible();
    await expect(conflict.getByRole('radio', { name: 'Garder la valeur de Project OS' })).toHaveCount(0);
    await conflict.getByRole('radio', { name: 'Ignorer (rien n’est écrit)' }).check();
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('heading', { name: 'Synchronisation appliquée', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Nouvelle analyse' }).click(); await expect(conflict).toBeVisible();
    await conflict.getByRole('radio', { name: 'Prendre la valeur du fichier' }).check();
    await expect(page.locator(`tr[data-row="${item.ref}"]`)).toHaveAttribute('data-status', 'update');
    await shot(page, 'agenda-entrant-02-conflit');
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'appliquée' })).toContainText('1 ligne reportée dans le projet, 0 dans le fichier');
    expect(await api<Item>(page, 'items.get', { id: item.id })).toMatchObject({ title: 'Titre de l’agenda', fields: { debut: '2026-10-20' } });
    expect(readFileSync(source, 'utf8')).toBe(changed);
    await app.close(); ({ app, page } = await launch(s));
    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Connecteurs', exact: true }).click();
    const row = page.locator('tr[data-connection="Agenda entrant fictif"]'); await expect(row).toBeVisible();
    await row.getByRole('button', { name: 'Détail de « Agenda entrant fictif »', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Historique des synchronisations' })).toBeVisible();
    await expect(page.locator('.connectors-history')).toContainText('1 vers le projet');
    await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
    await expect(page.getByText('Rien à synchroniser : Project OS et le fichier sont à jour.')).toBeVisible();
    expect(await api<Item[]>(page, 'items.list', { projectId: project.id })).toHaveLength(2);
    await shot(page, 'agenda-entrant-03-persistance');
  } finally { await app.close(); }
});

test('tableur d’échange : export, modifications des deux côtés, conflit tranché, application ; agenda ; relance', async () => {
  const s = sandbox();
  const sheet = join(s.root, 'suivi-partage.csv');
  const ics = join(s.root, 'agenda-projet.ics');

  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace connecteurs');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace connecteurs'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace connecteurs');
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
  type It = { id: string; ref: string; rev: number };
  const a1 = await api<It>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Recenser les besoins', fields: { echeance: '2026-10-01' } });
  const a2 = await api<It>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Choisir le prestataire', fields: { echeance: '2026-10-10' } });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'reunion', title: 'Comité de pilotage', fields: { date_reunion: '2026-10-20' } });

  // 1. Section « Connecteurs » : nouvelle connexion, fichier choisi par le dialogue natif, maître par champ.
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Connecteurs', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Connecteurs', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
  await expect(page.getByRole('combobox', { name: 'Projet' })).toHaveValue(project.id);
  await page.getByLabel('Nom de la connexion').fill('Suivi partagé');
  await stubSaveDialog(app, sheet);
  await page.getByRole('button', { name: 'Nouveau fichier…' }).click();
  await expect(page.getByLabel('Fichier d’échange (CSV ou Excel .xlsx)')).toHaveValue(sheet);
  await expect(page.getByLabel('Type d’objet synchronisé')).toHaveValue('action');
  await expect(page.getByLabel('Colonne de « Titre »')).toHaveValue('Titre');
  for (const label of ['Description', 'Début', 'Priorité', 'Responsable']) await page.getByLabel(`Synchroniser « ${label} »`).uncheck();
  await page.getByLabel('Maître de « Échéance »').selectOption('file');
  await page.getByLabel('Maître de « Statut »').selectOption('file');
  await expect(page.getByLabel('Maître de « Titre »')).toHaveValue('project');
  await shot(page, 'j01-connexion');
  await page.getByRole('button', { name: 'Créer la connexion' }).click();
  await expect(page.getByRole('heading', { name: 'Connexion « Suivi partagé »' })).toBeVisible();
  await expect(page.locator('tr[data-connection="Suivi partagé"]')).toContainText('Jamais synchronisée');

  // 2. Première synchronisation : analyse (rien d'écrit), puis application confirmée → fichier créé.
  await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
  await expect(page.getByText('Première synchronisation avec « suivi-partage.csv » (le fichier sera créé).')).toBeVisible();
  await expect(page.locator(`tr[data-row="${a1.ref}"]`)).toHaveAttribute('data-status', 'create');
  await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Synchronisation de « Suivi partagé » appliquée' })).toContainText('0 ligne reportée dans le projet, 2 dans le fichier');
  expect(readSheet(sheet)).toEqual([
    ['Référence', 'Titre', 'Statut', 'Échéance'],
    [a1.ref, 'Recenser les besoins', 'À faire', '01/10/2026'],
    [a2.ref, 'Choisir le prestataire', 'À faire', '10/10/2026'],
  ]);

  // 3. Modifications des deux côtés : dans Project OS (titre de A-1, échéance de A-2) et dans le tableur.
  await api(page, 'items.update', { id: a1.id, rev: a1.rev, title: 'Recenser tous les besoins' });
  await api(page, 'items.update', { id: a2.id, rev: a2.rev, fields: { echeance: '2026-10-12' } });
  writeFileSync(
    sheet,
    CSV_BOM +
      csvLines([
        ['Référence', 'Titre', 'Échéance', 'Statut', 'Remarque'],
        [a1.ref, 'Recenser les besoins', '15/10/2026', 'En cours', 'relancé'],
        [a2.ref, 'Choisir le prestataire', '20/10/2026', 'À faire', ''],
        ['', 'Former les agents', '02/11/2026', 'Suspendue', 'nouvelle'],
      ]),
  );

  // 4. Analyse : changements par maître, un conflit à trancher, une ligne nouvelle.
  await page.getByRole('button', { name: 'Nouvelle analyse' }).click();
  const r1 = page.locator(`tr[data-row="${a1.ref}"]`);
  await expect(r1).toHaveAttribute('data-status', 'update');
  await expect(r1).toContainText('« Recenser les besoins » → « Recenser tous les besoins »');
  await expect(r1).toContainText('« 01/10/2026 » → « 15/10/2026 »');
  await expect(r1).toContainText('Statut : À faire → En cours');
  const r2 = page.locator(`tr[data-row="${a2.ref}"]`);
  await expect(r2).toHaveAttribute('data-status', 'conflict');
  await expect(r2).toContainText('dernier état « 10/10/2026 » ; Project OS « 12/10/2026 » ; fichier « 20/10/2026 »');
  // Statut inconnu « Suspendue » : ligne en erreur, correspondance de valeur choisie dans l'éditeur (C-J-7).
  await expect(page.locator('tr[data-row="ligne-4"]')).toHaveAttribute('data-status', 'error');
  await expect(page.locator('tr[data-row="ligne-4"]')).toContainText('Statut : valeur inconnue « Suspendue »');
  await page.getByLabel('Correspondance de « Suspendue » (Statut)').selectOption('bloquee');
  await expect(page.locator('tr[data-row="ligne-4"]')).toHaveAttribute('data-status', 'create');
  await expect(page.getByLabel('Décision pour « Former les agents »')).toHaveValue('create');
  await shot(page, 'j02-analyse-conflit');

  // 5. Choix : prendre la valeur du fichier, puis application.
  const conflict = page.getByRole('group', { name: `Conflit sur « Échéance » de ${a2.ref} « Choisir le prestataire »` });
  await conflict.getByLabel('Prendre la valeur du fichier').check();
  await expect(r2).toHaveAttribute('data-status', 'update');
  // Échec d'écriture du fichier (le fichier temporaire ne peut pas être créé) : rien n'est modifié, cause affichée.
  mkdirSync(`${sheet}${TEMP_SUFFIX}`);
  await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'La synchronisation n’a pas été appliquée' })).toContainText('suivi-partage.csv');
  await expect(page.getByRole('alert').filter({ hasText: 'La synchronisation n’a pas été appliquée' })).toContainText('Rien n’a été modifié');
  expect(readSheet(sheet)[3]).toEqual(['', 'Former les agents', '02/11/2026', 'Suspendue', 'nouvelle']);
  await shot(page, 'j02b-echec');
  // Reprise : cause levée, analyse relancée, conflit tranché à nouveau, application.
  rmSync(`${sheet}${TEMP_SUFFIX}`, { recursive: true });
  await page.getByRole('button', { name: 'Relancer l’analyse' }).click();
  await expect(r2).toHaveAttribute('data-status', 'conflict');
  await conflict.getByLabel('Prendre la valeur du fichier').check();
  await expect(r2).toHaveAttribute('data-status', 'update');
  await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'appliquée' })).toContainText('3 lignes reportées dans le projet, 2 dans le fichier');
  const rows = readSheet(sheet);
  expect(rows[0]).toEqual(['Référence', 'Titre', 'Échéance', 'Statut', 'Remarque']);
  expect(rows[1]).toEqual([a1.ref, 'Recenser tous les besoins', '15/10/2026', 'En cours', 'relancé']);
  expect(rows[2]).toEqual([a2.ref, 'Choisir le prestataire', '20/10/2026', 'À faire', '']);
  expect(rows[3]![0]).toMatch(/^A-\d+$/);
  // Le libellé du fichier est conservé : il désigne toujours l'état « Bloquée » par la correspondance choisie.
  expect(rows[3]!.slice(1)).toEqual(['Former les agents', '02/11/2026', 'Suspendue', 'nouvelle']);

  // 6. Vues du projet à jour ; provenance de l'objet créé ; historique lisible.
  await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
  await ongletProjet(page, 'Actions');
  await expect(page.locator(`.view-list tr[data-item-ref="${a1.ref}"]`)).toContainText('En cours');
  await expect(page.locator(`.view-list tr[data-item-ref="${a1.ref}"]`)).toContainText('15/10/2026');
  await expect(page.locator(`.view-list tr[data-item-ref="${a2.ref}"]`)).toContainText('20/10/2026');
  const created = page.locator(`.view-list tr[data-item-ref="${rows[3]![0]}"]`);
  await expect(created).toContainText('Former les agents');
  await created.getByText('Former les agents').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Issue d’une synchronisation de connecteur : connexion « Suivi partagé », suivi-partage.csv, ligne 4');
  await dialog.getByRole('button', { name: 'Fermer' }).first().click();
  await ongletProjet(page, 'Historique');
  await expect(page.locator('.project-history')).toContainText('Synchronisation « Suivi partagé » (suivi-partage.csv) : 3 lignes reportées dans le projet');

  // 7. Agenda : export ICS des échéances, jalons et réunions (Project OS maître).
  await nav.getByRole('button', { name: 'Connecteurs', exact: true }).click();
  await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
  await page.getByLabel('Nom de la connexion').fill('Agenda du projet');
  await page.getByRole('radio', { name: 'Agenda (ICS)' }).check();
  await stubSaveDialog(app, ics);
  await page.getByRole('button', { name: 'Nouveau fichier…' }).click();
  await expect(page.getByLabel('Nom de l’agenda')).toHaveValue('Refonte intranet');
  await page.getByRole('button', { name: 'Créer la connexion' }).click();
  await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
  await expect(page.locator(`tr[data-row="${a1.ref}"]`)).toHaveAttribute('data-status', 'create');
  await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Synchronisation de « Agenda du projet » appliquée' })).toBeVisible();
  const lines = unfoldIcs(readFileSync(ics, 'utf8'));
  expect(lines).toEqual(expect.arrayContaining(['BEGIN:VCALENDAR', `UID:${a1.id}@project-os`, 'DTSTART;VALUE=DATE:20261015', 'X-WR-CALNAME:Refonte intranet']));
  expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(4);
  await shot(page, 'j03-agenda');

  // 8. Fermer, relancer : connexions, état et historique conservés ; rien à synchroniser.
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Connecteurs', exact: true }).click();
  await expect(page.locator('tr[data-connection="Suivi partagé"]')).toContainText('Appliquée');
  await expect(page.locator('tr[data-connection="Agenda du projet"]')).toContainText('Appliquée');
  await page.getByRole('button', { name: 'Détail de « Suivi partagé »' }).click();
  const history = page.getByRole('list', { name: 'Historique des synchronisations' });
  await expect(history.locator(':scope > li')).toHaveCount(3);
  await expect(history).toContainText('Échec : rien n’a été modifié');
  await expect(history).toContainText('Camille Test');
  // Modification par le formulaire (NOUVEAU-J-6) : les correspondances de valeurs sont conservées.
  await page.getByRole('button', { name: 'Modifier', exact: true }).click();
  await page.getByLabel('Nom de la connexion').fill('Suivi partagé');
  await page.getByRole('button', { name: 'Enregistrer la connexion' }).click();
  await expect(page.getByRole('heading', { name: 'Connexion « Suivi partagé »' })).toBeVisible();
  const saved = await api<{ id: string; label: string; spreadsheet: { valueMappings?: unknown } }[]>(page, 'connectors.list', {});
  expect(saved.find((c) => c.label === 'Suivi partagé')!.spreadsheet.valueMappings).toEqual({ state: { Suspendue: 'bloquee' } });
  await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
  await expect(page.getByText('Rien à synchroniser : Project OS et le fichier sont à jour.')).toBeVisible();
  await shot(page, 'j04-apres-redemarrage');

  // 9. Onglet de projet « Connecteurs » (écart EC-21) : présent parce que le projet a des connexions.
  await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
  await ongletProjet(page, 'Connecteurs');
  const tab = page.getByRole('list', { name: 'Connexions du projet' });
  await expect(tab.locator('li[data-connection="Suivi partagé"]')).toContainText('Appliquée');
  await expect(tab.locator('li[data-connection="Agenda du projet"]')).toContainText('Agenda (ICS)');
  await app.close();
});

test('classeur XLSX : feuille choisie, seules les cellules synchronisées changent, formule jamais remplacée (EC-30)', async () => {
  const s = sandbox();
  const book = join(s.root, 'suivi-partage.xlsx');
  const HEADER = ['Référence', 'Titre', 'Responsable', 'Échéance', 'Statut'];
  const sheets = (responsable: string | { formulaText: string }): XlsxSheet[] => [
    { name: 'Notes', rows: [['Notes libres'], ['À garder', 12]] },
    { name: 'Suivi', rows: [[...HEADER, 'Calcul'], ['', 'Recenser les besoins', responsable, { date: excelSerial('2026-10-01'), style: 'custom' }, 'À faire', { formulaText: 'ab' }]] },
  ];
  rewriteXlsx(book, sheets('Dominique'));

  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace classeur');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace classeur'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace classeur');
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
  const a1 = await api<{ id: string; ref: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Recenser les besoins', fields: { responsable: 'Camille' } });

  // Connexion au classeur existant : feuille choisie parmi celles du classeur, colonnes relues.
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Connecteurs', exact: true }).click();
  await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
  await page.getByLabel('Nom de la connexion').fill('Classeur partagé');
  await stubOpenDialog(app, book);
  await page.getByRole('button', { name: 'Fichier existant…' }).click();
  await expect(page.getByLabel('Fichier d’échange (CSV ou Excel .xlsx)')).toHaveValue(book);
  const sheetField = page.getByLabel('Feuille synchronisée');
  await expect(sheetField).toHaveValue('Notes');
  await sheetField.selectOption('Suivi');
  await expect(page.getByText('Colonnes lues dans le fichier : Référence, Titre, Responsable, Échéance, Statut, Calcul (1 ligne)')).toBeVisible();
  for (const label of ['Description', 'Début', 'Priorité']) {
    const box = page.getByLabel(`Synchroniser « ${label} »`);
    if (await box.isChecked()) await box.uncheck();
  }
  await page.getByLabel('Maître de « Échéance »').selectOption('file');
  await page.getByLabel('Maître de « Statut »').selectOption('file');
  await page.getByRole('button', { name: 'Créer la connexion' }).click();
  await expect(page.getByRole('heading', { name: 'Connexion « Classeur partagé »' })).toBeVisible();

  // Analyse puis application : seules les cellules synchronisées de la feuille changent.
  const before = readWorkbook(book, 'Suivi');
  await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
  await expect(page.getByText('Première synchronisation avec « suivi-partage.xlsx », feuille « Suivi » (1 ligne ou événement).')).toBeVisible();
  await expect(page.locator('[data-xlsx-note]')).toContainText('Une cellule qui contient une formule n’est jamais remplacée');
  await shot(page, 'ec30-01-analyse');
  await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Synchronisation de « Classeur partagé » appliquée' })).toBeVisible();
  const after = readWorkbook(book, 'Suivi');
  for (const [name, data] of before.parts) if (name !== 'xl/worksheets/sheet2.xml' && name !== 'xl/workbook.xml') expect(after.parts.get(name), name).toEqual(data);
  // Classeur avec formules : recalcul demandé à l'ouverture, seul changement de `workbook.xml`.
  expect(after.parts.get('xl/workbook.xml')!.toString('utf8')).toContain('<calcPr fullCalcOnLoad="1"/>');
  expect(after.rows).toEqual([
    [...HEADER, 'Calcul'],
    [a1.ref, 'Recenser les besoins', 'Camille', '2026-10-01', 'À faire', 'ab'],
  ]);
  expect(after.parts.get('xl/worksheets/sheet2.xml')!.toString('utf8')).toContain('<f>CONCATENATE("a","b")</f>');

  // Le responsable devient une formule dans le classeur : Project OS ne la remplace pas, l'analyse l'explique.
  const withFormula = sheets({ formulaText: 'ab' });
  withFormula[1]!.rows[1]![0] = a1.ref;
  rewriteXlsx(book, withFormula);
  const bytes = readFileSync(book);
  await page.getByRole('button', { name: 'Nouvelle analyse' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'La synchronisation ne peut pas être appliquée' })).toContainText(
    'Feuille « Suivi » : la cellule C2 contient une formule (ou un résultat de formule matricielle), que Project OS ne remplace jamais.',
  );
  await expect(page.getByText('Rien à synchroniser : Project OS et le fichier sont à jour.')).toHaveCount(0);
  await shot(page, 'ec30-02-formule');
  expect(readFileSync(book)).toEqual(bytes);
  await app.close();
});
