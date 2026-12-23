/**
 * SCHEMAS T3 (UC-16, UC-21) — procédure simple de dix étapes sur le produit construit : création, étapes ajoutées au clavier,
 * formes « début », « étape », « décision », « fin », couloirs par acteur, retour « Non », disposition de gauche à droite,
 * plan numéroté avec « si… alors… », enregistrement, réouverture, export SVG relu et validé, export `.vsdx` (pertes dites
 * avant l'export) relu ; aucune requête hors du poste, aucune violation de la politique de contenu.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ZipReader } from '../../src/backend/util/zip';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${r.error.code} ${r.error.message}`);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}
type Model = { kind: string; lanes?: { id: string; label: string }[]; nodes: { id: string; label: string; shape?: string; lane?: string; x: number; y: number }[]; edges: { from: string; to: string; label?: string }[] };
const saveDialogTo = (app: ElectronApplication, filePath: string) =>
  app.evaluate(({ dialog }, target) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: target });
  }, filePath);

const STEPS = ['Enregistrer', 'Vérifier les pièces', 'Instruire', 'Chiffrer', 'Rédiger l’avis', 'Avis favorable ?', 'Signer', 'Notifier', 'Classer'];

test('procédure de dix étapes : formes, couloirs, retour, disposition, plan, enregistrement, exports SVG et .vsdx', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const requests: string[] = [];
  const errors: string[] = [];
  page.context().on('request', (r) => requests.push(r.url()));
  page.on('request', (r) => requests.push(r.url()));
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.evaluate(() => {
    const g = globalThis as unknown as { __csp: string[]; document: { addEventListener(t: string, f: (e: { blockedURI: string; violatedDirective: string }) => void): void } };
    g.__csp = [];
    g.document.addEventListener('securitypolicyviolation', (e) => g.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  await page.getByLabel('Nom de l’Espace de travail').fill('Schémas');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Schemas'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Guichet unique');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Guichet unique')!.id;

  // Création d'une procédure.
  await ongletProjet(page, 'Schémas', { exact: true });
  await page.getByTestId('diagram-new').click();
  const dialog = page.getByRole('dialog', { name: 'Nouveau schéma' });
  await dialog.getByLabel('Titre du schéma').fill('Instruction d’une demande');
  await dialog.getByRole('radio', { name: /Procédure/ }).check();
  await dialog.getByRole('button', { name: 'Créer le schéma' }).click();
  const editor = page.getByTestId('diagram-editor');
  await expect(editor).toHaveAttribute('data-diagram-kind', 'procedure');
  const canvas = page.getByTestId('diagram-canvas');
  const plan = page.getByTestId('diagram-plan');
  const announce = page.getByTestId('diagram-announce');
  await expect(plan.getByRole('option')).toHaveText(['1. Début : Début']);
  await expect(canvas.locator('[data-diagram-node="n1"]')).toHaveAttribute('data-shape', 'start');
  const documentId = (await api<{ item: { id: string } }[]>(page, 'documents.listDiagrams', { projectId }))[0]!.item.id;

  // Renommer le début, puis neuf étapes à la suite, au clavier : Alt + N, libellé, Entrée.
  await plan.focus();
  await page.keyboard.press('F2');
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Déposer la demande');
  await page.keyboard.press('Enter');
  for (const label of STEPS) {
    await page.keyboard.press('Alt+KeyN');
    await page.keyboard.type(label);
    await page.keyboard.press('Enter');
  }
  await expect(announce).toHaveText('« Nouvelle étape » renommé en « Classer ».');
  await expect(plan.getByRole('option')).toHaveCount(10);
  await expect(canvas.locator('[data-diagram-node]')).toHaveCount(10);
  await expect(plan.getByRole('option').nth(9)).toHaveText('10. Étape : Classer');

  // Formes : la septième est une décision, la dernière une fin.
  await plan.locator('[data-plan-node="n7"]').click();
  await page.getByLabel('Forme').selectOption({ label: 'Décision' });
  await expect(announce).toHaveText('« Avis favorable ? » : décision.');
  await expect(canvas.locator('[data-diagram-node="n7"]')).toHaveAttribute('data-shape', 'decision');
  await plan.locator('[data-plan-node="n10"]').click();
  await page.getByLabel('Forme').selectOption({ label: 'Fin' });
  await expect(canvas.locator('[data-diagram-node="n10"]')).toHaveAttribute('data-shape', 'end');

  // Liens de la décision : « Oui » vers la suite, « Non » en retour vers « Instruire ».
  await plan.locator('[data-plan-node="n7"]').click();
  const yes = page.getByLabel('Libellé du lien vers Signer');
  await yes.fill('Oui');
  await yes.blur();
  await expect(announce).toHaveText('Libellé du lien : « Oui ».');
  await page.getByLabel('Relier à').selectOption({ label: 'Instruire' });
  await page.getByTestId('diagram-link').click();
  await expect(announce).toHaveText('« Avis favorable ? » relié à « Instruire ».');
  const no = page.getByLabel('Libellé du lien vers Instruire');
  await no.fill('Non');
  await no.blur();

  // Couloirs : trois acteurs, puis chaque étape dans le sien.
  const lanes = page.getByTestId('diagram-lanes');
  for (const name of ['Demandeur', 'Service', 'Direction']) {
    await lanes.getByLabel('Nouveau couloir').fill(name);
    await page.keyboard.press('Enter');
    await expect(announce).toHaveText(`Couloir « ${name} » ajouté.`);
  }
  const laneOf: Record<string, string> = { n1: 'Demandeur', n2: 'Service', n3: 'Service', n4: 'Service', n5: 'Service', n6: 'Service', n7: 'Direction', n8: 'Direction', n9: 'Service', n10: 'Service' };
  for (const [id, lane] of Object.entries(laneOf)) {
    await plan.locator(`[data-plan-node="${id}"]`).click();
    await page.getByLabel('Couloir (acteur)').selectOption({ label: lane });
  }
  await expect(announce).toHaveText('« Classer » placé dans le couloir « Service ».');

  // Disposition automatique : de gauche à droite dans le sens du flux, trois bandes de couloir.
  await page.getByTestId('diagram-layout').click();
  await expect(announce).toHaveText('Schéma disposé automatiquement, de gauche à droite.');
  await expect(canvas.locator('.diagram-lane')).toHaveCount(3);
  await expect(canvas.locator('.diagram-lane__header')).toHaveText(['Demandeur', 'Service', 'Direction']);
  const box = async (id: string) => (await canvas.locator(`[data-diagram-node="${id}"]`).boundingBox())!;
  await expect.poll(async () => (await box('n1')).x < (await box('n2')).x && (await box('n6')).x < (await box('n7')).x && (await box('n9')).x < (await box('n10')).x).toBe(true);
  // Le demandeur est au-dessus du service, la direction en dessous.
  await expect.poll(async () => (await box('n1')).y < (await box('n2')).y && (await box('n2')).y < (await box('n7')).y).toBe(true);

  // Plan numéroté, lisible : couloir de chaque étape, « si… alors… » de la décision.
  await expect(plan.getByRole('option').nth(0)).toHaveText('1. Début : Déposer la demande (couloir : Demandeur) — ensuite étape 2');
  await expect(plan.getByRole('option').nth(6)).toHaveText('7. Décision : Avis favorable ? (couloir : Direction) — si « Oui » alors étape 8 ; si « Non » alors étape 4');
  await expect(plan.getByRole('option').nth(9)).toHaveText('10. Fin : Classer (couloir : Service)');

  // Enregistrer, puis vérifier ce qui est rangé.
  await page.getByTestId('diagram-save').click();
  await expect(announce).toHaveText('Version 2 du schéma enregistrée.');
  await shot(page, 'schemas-t3-procedure');
  const stored = await api<{ version: number; content: Model; outline: string }>(page, 'documents.readDiagram', { documentId });
  expect(stored.content.kind).toBe('procedure');
  expect(stored.content.nodes.map((n) => n.shape)).toEqual(['start', 'step', 'step', 'step', 'step', 'step', 'decision', 'step', 'step', 'end']);
  expect(stored.content.lanes!.map((l) => l.label)).toEqual(['Demandeur', 'Service', 'Direction']);
  expect(stored.content.edges).toHaveLength(10);
  expect(stored.content.edges).toContainEqual({ from: 'n7', to: 'n8', label: 'Oui' });
  expect(stored.content.edges).toContainEqual({ from: 'n7', to: 'n4', label: 'Non' });
  expect(stored.outline.split('\n')).toHaveLength(10);
  expect(stored.outline).toContain('7. Décision : Avis favorable ? (couloir : Direction) — si « Oui » alors étape 8 ; si « Non » alors étape 4');

  // Rouvrir : même procédure, mêmes bandes.
  await page.getByTestId('diagram-close').click();
  await page.locator('[data-diagram-row]').click();
  await expect(page.getByTestId('diagram-plan').getByRole('option')).toHaveCount(10);
  await expect(page.getByTestId('diagram-canvas').locator('[data-diagram-node="n7"]')).toHaveAttribute('data-shape', 'decision');
  await expect(page.getByTestId('diagram-canvas').locator('.diagram-lane')).toHaveCount(3);

  // Export SVG : relu et validé (un losange, dix flèches, trois couloirs, aucune balise hors de la liste).
  const svgPath = join(s.root, 'procedure.svg');
  await saveDialogTo(app, svgPath);
  await page.getByTestId('diagram-export-svg').click();
  await expect.poll(() => existsSync(svgPath)).toBe(true);
  const svg = readFileSync(svgPath, 'utf8');
  expect((svg.match(/<g>/g) ?? []).length).toBe(10);
  expect((svg.match(/<polygon /g) ?? []).length).toBe(1 + 10);
  for (const lane of ['Demandeur', 'Service', 'Direction']) expect(svg).toContain(`>${lane}</tspan>`);
  expect([...new Set((svg.match(/<[a-zA-Z]+/g) ?? []).map((t) => t.slice(1)))].sort()).toEqual(['desc', 'g', 'line', 'polygon', 'rect', 'svg', 'text', 'title', 'tspan']);
  for (const tag of svg.match(/<[^>]*>/g) ?? []) expect(tag).toMatch(/^<\/?[a-zA-Z][a-zA-Z0-9]*(\s+[a-zA-Z][a-zA-Z0-9:-]*="[^"<>]*")*\s*\/?>$/);

  // Export .vsdx : les pertes sont dites avant ; « Annuler » n'écrit rien ; puis l'archive est relue.
  const vsdxPath = join(s.root, 'procedure.vsdx');
  await saveDialogTo(app, vsdxPath);
  await page.getByTestId('diagram-export-vsdx').click();
  const ask = page.getByRole('dialog', { name: 'Exporter pour Visio ?' });
  await expect(ask).toContainText('Il ne garde pas la disposition');
  await expect(ask).toContainText('ni les losanges de décision, ni les couleurs, ni les couloirs dessinés');
  await ask.getByRole('button', { name: 'Annuler' }).click();
  await page.waitForTimeout(300); // attente voulue : vérification négative : « Annuler » n'écrit aucun fichier
  expect(existsSync(vsdxPath)).toBe(false);
  await page.getByTestId('diagram-export-vsdx').click();
  await page.getByRole('dialog', { name: 'Exporter pour Visio ?' }).getByRole('button', { name: 'Exporter quand même' }).click();
  await expect.poll(() => existsSync(vsdxPath)).toBe(true);
  const zip = ZipReader.open(vsdxPath);
  try {
    expect(zip.entries[0]!.name).toBe('[Content_Types].xml');
    const pageXml = zip.read(zip.entries.find((e) => e.name === 'visio/pages/page1.xml')!).toString('utf8');
    expect((pageXml.match(/<Shape /g) ?? []).length).toBe(20);
    for (const text of ['Début : Déposer la demande [Demandeur]', 'Décision : Avis favorable ? [Direction]', 'Fin : Classer [Service]', '<Text>Oui</Text>', '<Text>Non</Text>']) expect(pageXml).toContain(text);
  } finally {
    zip.close();
  }

  const outside = requests.filter((u) => !/^(app|data|blob|devtools|chrome-extension|about):/i.test(u));
  expect(outside).toEqual([]);
  expect(await page.evaluate(() => (globalThis as unknown as { __csp: string[] }).__csp)).toEqual([]);
  expect(errors).toEqual([]);
  await app.close();
});
