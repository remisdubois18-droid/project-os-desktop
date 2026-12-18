/**
 * Chantier Q — import d'un fichier texte UTF-16 (UC-06), parcours réel dans l'application assemblée.
 * Cas : « Texte Unicode » d'Excel (UTF-16 LE avec BOM, tabulations) ; UTF-16 BE avec BOM ; UTF-16 LE sans BOM ;
 * cohérence de l'écran « Types de fichiers lus ». Données fictives.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { api, createWorkspace, espaceRouvert, launch, sandbox, stubOpenDialog, rubrique } from './aides';

const ROWS = [
  ['Intitulé', 'Responsable', 'Échéance', 'Statut'],
  ['Préparer l’état des lieux', 'Zoé Garçon', '15/10/2026', 'À faire'],
  ['Réunir le comité « Œuvre »', 'Anaïs Lefèvre', '30/10/2026', 'En cours'],
];
const TEXT = ROWS.map((r) => r.join('\t')).join('\r\n') + '\r\n';

function utf16le(text: string, bom: boolean): Buffer {
  return Buffer.concat([bom ? Buffer.from([0xff, 0xfe]) : Buffer.alloc(0), Buffer.from(text, 'utf16le')]);
}
function utf16be(text: string): Buffer {
  const le = Buffer.from(text, 'utf16le');
  for (let i = 0; i + 1 < le.length; i += 2) [le[i], le[i + 1]] = [le[i + 1]!, le[i]!];
  return Buffer.concat([Buffer.from([0xfe, 0xff]), le]);
}

async function analyse(app: ElectronApplication, page: Page, file: string, projectName: string): Promise<void> {
  await rubrique(page, 'Import');
  await expect(page.getByRole('heading', { name: 'Importer un projet déjà commencé' })).toBeVisible();
  await page.getByRole('radio', { name: /Nouveau projet/ }).check();
  await page.getByLabel('Nom du nouveau projet').fill(projectName);
  await page.getByLabel('Méthode').selectOption('builtin.simple');
  await stubOpenDialog(app, file);
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await expect(page.getByLabel('Fichier à importer')).toHaveValue(file);
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();
}

test('UTF-16 LE avec BOM (« Texte Unicode » d’Excel, tabulations) : détecté, accents conservés, import et relance', async () => {
  const s = sandbox();
  const file = join(s.root, 'suivi-unicode.txt');
  writeFileSync(file, utf16le(TEXT, true));
  let { app, page } = await launch(s);
  await createWorkspace(page, s, 'Espace UTF16');
  await analyse(app, page, file, 'Reprise Unicode');
  await expect(page.getByRole('heading', { name: '2. Correspondances' })).toBeVisible();
  await expect(page.getByText('Détecté : UTF-16 (avec BOM)')).toBeVisible();
  await expect(page.getByText('Détecté : tabulation')).toBeVisible();
  await expect(page.getByLabel('Destination de la colonne « Intitulé »')).toHaveValue('title');
  await expect(page.getByLabel('Destination de la colonne « Échéance »')).toHaveValue('field:echeance');
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await expect(page.getByRole('list', { name: 'Synthèse de l’aperçu' }).locator('[data-count="create"]')).toHaveText('2 à créer');
  await page.getByRole('button', { name: 'Importer 2 lignes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toContainText('2 créés');
  await app.close();

  ({ app, page } = await launch(s));
  await espaceRouvert(page);
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', undefined);
  const project = projects.find((p) => p.name === 'Reprise Unicode')!;
  expect(project).toBeTruthy();
  const items = await api<{ title: string; fields: Record<string, unknown> }[]>(page, 'items.list', { projectId: project.id });
  expect(items.map((i) => i.title).sort()).toEqual(['Préparer l’état des lieux', 'Réunir le comité « Œuvre »']);
  expect(items.find((i) => i.title.startsWith('Réunir'))!.fields.responsable).toBe('Anaïs Lefèvre');
  await app.close();
});

// QA-01 (corrigée par R, lot R6, intégrée en `746a050`, puis lecture en `c893e7b`) : un fichier UTF-16 BE avec BOM était
// lu comme du Windows-1252 sans explication. Critère : reconnu, ou refusé avec une explication qui nomme l'UTF-16.
test('QA-01 UTF-16 BE avec BOM : reconnu, ou refusé avec une explication (jamais importé en silence)', async () => {
  const s = sandbox();
  const file = join(s.root, 'suivi-be.txt');
  writeFileSync(file, utf16be(TEXT));
  const { app, page } = await launch(s);
  await createWorkspace(page, s, 'Espace UTF16 BE');
  await analyse(app, page, file, 'Reprise BE');
  const recognised = page.getByLabel('Destination de la colonne « Intitulé »');
  const refused = page.getByRole('alert').filter({ hasText: /UTF-16/ });
  await expect(recognised.or(refused)).toBeVisible();
  await app.close();
});

// QA-02 (corrigée par R, lot R6, intégrée en `746a050`) : même critère pour un fichier UTF-16 LE sans BOM.
test('QA-02 UTF-16 LE sans BOM : reconnu, ou refusé avec une explication (jamais importé en silence)', async () => {
  const s = sandbox();
  const file = join(s.root, 'suivi-sans-bom.txt');
  writeFileSync(file, utf16le(TEXT, false));
  const { app, page } = await launch(s);
  await createWorkspace(page, s, 'Espace UTF16 sans BOM');
  await analyse(app, page, file, 'Reprise sans BOM');
  const recognised = page.getByLabel('Destination de la colonne « Intitulé »');
  const refused = page.getByRole('alert').filter({ hasText: /UTF-16/ });
  await expect(recognised.or(refused)).toBeVisible();
  await app.close();
});

// QA-05 (corrigée par R, `0b3ec32`, assemblage `b44cce0` ; marque retirée) : reste de QA-01 et QA-02. Depuis la correction de R, les UTF-16 BE avec BOM et LE sans BOM à majorité latine
// sont lus (critère de QA-01 et QA-02). Cas résiduel (revue MC11-R-8) : UTF-16 LE sans BOM au motif ambigu (majorité
// cyrillique) : refus « octets nuls », mais l'écran affiche en même temps l'encodage détecté (« UTF-8 ») et des
// lignes de données issues de la lecture refusée.
const CYRILLIQUE = [
  ['Название', 'Ответственный', 'Срок', 'Статус'],
  ['Подготовить отчёт', 'Иван Петров', '15/10/2026', 'Новая'],
  ['Собрать комитет', 'Анна Смирнова', '30/10/2026', 'В работе'],
]
  .map((r) => r.join('\t'))
  .join('\r\n');

test('QA-05 UTF-16 LE sans BOM à majorité cyrillique, refusé : l’aperçu ne montre que le refus', async () => {
  const s = sandbox();
  const file = join(s.root, 'suivi-cyrillique.txt');
  writeFileSync(file, utf16le(CYRILLIQUE, false));
  const { app, page } = await launch(s);
  await createWorkspace(page, s, 'Espace QA-05');
  await analyse(app, page, file, 'Reprise QA-05');
  // Message reformulé en français simple depuis (« ne ressemble pas à du texte ordinaire ») : le refus reste dit, sans aperçu.
  await expect(page.getByRole('alert').filter({ hasText: /octets nuls|UTF-16|ne ressemble pas à du texte ordinaire/ })).toBeVisible();
  await expect.soft(page.getByText(/Détecté : (UTF-8|Windows-1252)/)).toHaveCount(0);
  await expect.soft(page.locator('.imports-source')).not.toContainText(/\d+ ligne\(s\) de données/);
  // Attendu précisé par la coordination (MC12-Q-1, choix réversible) : un aperçu refusé ne montre que le refus.
  await expect.soft(page.getByText('Le fichier est vide : aucune ligne d’en-tête')).toHaveCount(0);
  await expect.soft(page.getByText('Associez une colonne au titre')).toHaveCount(0);
  console.log('QA-05 obtenu :', JSON.stringify({ source: await page.locator('.imports-source').innerText().catch(() => null), alertes: await page.getByRole('alert').allInnerTexts() }));
  await app.close();
});

// QA-03 (corrigée par la coordination en `f8de8b3`) : l'écran « Types de fichiers lus » annonçait « UTF-16 refusé »
// pour l'import CSV, qui l'accepte (cas 1).
test('QA-03 écran des formats : la limite affichée pour l’import CSV est cohérente avec l’import UTF-16 accepté', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await createWorkspace(page, s, 'Espace formats UTF16');
  await rubrique(page, 'Types de fichiers lus');
  await expect(page.getByRole('heading', { name: 'Types de fichiers lus', exact: true })).toBeVisible();
  const details = page.locator('details.content-review').filter({ has: page.locator('summary').filter({ hasText: 'Valeurs séparées (CSV)' }) }).filter({ hasText: 'Aperçu sans écriture : encodage et séparateur détectés' });
  await expect(details).toHaveCount(1);
  await details.locator('summary').click();
  await expect(details).toBeVisible();
  await expect(details).not.toContainText('UTF-16 refusé');
  await app.close();
});
