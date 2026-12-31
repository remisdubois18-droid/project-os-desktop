/**
 * D-1420 à D-1424 dans l'application assemblée : une formule avec un calcul ajouté, une condition qui compare un calcul, la réponse manquante
 * nommée au changement de statut, l'échéance un jour de travail, le choix laissé de côté au retour de version, puis une longue procédure rangée
 * sur plusieurs rangées et son PDF imprimé sur une page A3 et sur plusieurs pages A4.
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { launch, sandbox, shot } from './app';
import { nouveauProjet, ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { exporterSchema } from './helpers/schemas';
import { ouvrirToutesLesVersions } from './helpers/studio-galerie';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';
import { api } from './helpers/t6-colonnes';

type Lite = { id: string; ref: string; rev: number };
type Draft = { key: string; version: string; definition: MethodDefinition };

async function depart(nom: string) {
  const s = sandbox();
  const { app, page } = await launch(s);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, nom));
  await page.getByLabel('Votre nom').fill('Camille Roy');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  return { s, app, page, errors };
}
const weekend = (day: string) => [0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay());

test('Studio : calcul ajouté, condition sur un calcul, réponse nommée, échéance, choix laissé de côté', async () => {
  test.setTimeout(300_000);
  const { app, page, errors } = await depart('Studio');
  const source = (await api<{ key: string; version: string }[]>(page, 'methods.list', {})).filter((m) => m.key === 'builtin.simple').at(-1)!;
  const draft = await api<Draft>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: source.version }, key: 'org.calculs', name: 'Méthode de calcul' });
  const definition = structuredClone(draft.definition);
  const action = definition.objectTypes.find((t) => t.key === 'action')!;
  action.fields.push(
    { key: 'charge', label: 'Charge', type: 'number' },
    { key: 'prix', label: 'Prix', type: 'number', format: 'amount' },
    { key: 'debut_reel', label: 'Début réel', type: 'date' },
    { key: 'cout', label: 'Coût', type: 'number', format: 'amount' },
    { key: 'accord', label: 'Accord écrit', type: 'text' },
    { key: 'pays', label: 'Pays', type: 'enum', options: [{ key: 'fr', label: 'France' }, { key: 'it', label: 'Italie' }] },
    { key: 'ville', label: 'Site', type: 'enum', optionsFrom: 'pays', options: [{ key: 'nord', label: 'Site nord', parents: ['fr'] }, { key: 'sud', label: 'Site sud', parents: ['it'] }] },
  );
  const samedi = Array.from({ length: 7 }, (_, i) => i + 1).find((n) => new Date(Date.now() + n * 86_400_000).getDay() === 6)!;
  definition.workflows.find((w) => w.key === action.workflow)!.transitions = [{ from: '*', to: 'en_cours', label: 'Commencer', ask: [{ field: 'accord', required: true }], set: [{ field: action.roles!.due!, to: 'today', days: samedi }] }];
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });
  await rubrique(page, 'Méthodes');
  await ouvrirToutesLesVersions(page);
  await page.locator('tr[data-method^="org.calculs@"]').getByRole('button', { name: /^Modifier/ }).click();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Types d’éléments', exact: true }).click();
  await page.getByRole('tablist', { name: /^Parties du type/ }).getByRole('tab', { name: /^Champs/ }).click();

  // D-1420 : un calcul ajouté, un nombre écrit « 1 000 », et un texte dans une addition refusé.
  const cout = page.getByRole('group', { name: /^Champ Coût/ });
  await cout.getByRole('button', { name: /^Modifier/ }).click();
  await cout.getByLabel('Champ calculé (formule)').check();
  const texte = cout.getByLabel('Formule', { exact: true });
  const controle = cout.getByRole('status', { name: 'Contrôle de la formule de Coût' });
  await texte.fill('="a"+1');
  await expect(cout.locator('.formula-error')).toContainText('La dernière formule valable reste en place.');
  await shot(page, 'd1420-refus');
  await texte.fill('=SIERREUR(ARRONDI.SUP([Charge]*[Prix]/1 000;2);0)');
  await expect(controle).toHaveText('Formule cohérente.');
  await shot(page, 'd1420-formule');
  await texte.blur();

  // D-1421 : « Accord écrit » n'est montré que si charge × prix dépasse 1 000.
  await cout.getByRole('button', { name: /^(Fermer|Replier|Terminer)/ }).first().click({ timeout: 3_000 }).catch(() => undefined);
  const accord = page.getByRole('group', { name: /^Champ Accord écrit/ });
  await accord.getByRole('button', { name: /^Modifier/ }).click();
  await accord.getByLabel('Afficher seulement dans certains cas').check();
  await accord.getByLabel('Champ de la condition 1', { exact: true }).selectOption({ label: 'Un calcul…' });
  await accord.getByLabel('Calcul de la condition 1', { exact: true }).fill('[Charge]*[Prix]');
  await accord.getByLabel('Opérateur de la condition 1').selectOption({ label: 'est supérieur à' });
  await accord.getByLabel('Valeur ou calcul comparé de la condition 1').fill('1 000');
  await shot(page, 'd1421-condition');
  await accord.getByLabel('Valeur ou calcul comparé de la condition 1').blur();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  const champ = async (key: string) => (await api<Draft>(page, 'methods.get', { key: draft.key, version: draft.version })).definition.objectTypes.find((t) => t.key === 'action')!.fields.find((f) => f.key === key)!;
  await expect.poll(async () => (await champ('accord')).visibleWhen).toEqual({ op: 'compare', sign: 'gt', left: { op: 'mul', args: [{ field: 'charge' }, { field: 'prix' }] }, right: { value: 1000 } });
  expect((await champ('cout')).formula).toMatchObject({ op: 'if_error' });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });

  const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'org.calculs' });
  const make = (title: string, fields: Record<string, unknown>) => api<Lite & { fields: Record<string, unknown> }>(page, 'items.create', { projectId: projet.id, typeKey: 'action', title, fields });
  const plans = await make('Tracer les plans', { charge: 30, prix: 100.1, pays: 'fr', ville: 'nord' });
  expect(plans.fields.cout).toBe(3.01);
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Chantier');
  await ongletProjet(page, 'Actions', { exact: true });
  await page.locator(`tr[data-item-id="${plans.id}"]`).getByText('Tracer les plans').first().click();
  await expect(page.getByLabel('Accord écrit').first()).toBeVisible();

  // D-1424 : la réponse qui manque est nommée, et l'échéance attend un jour de travail.
  await page.getByRole('button', { name: 'Commencer' }).first().click();
  const manque = page.getByTestId('transition-missing');
  await expect(manque).toHaveText('Pour confirmer, remplissez « Accord écrit ».');
  await shot(page, 'd1424-reponse');
  await manque.locator('xpath=ancestor::*[.//input or .//textarea][1]').locator('input, textarea').first().fill('Reçu');
  await expect(manque).toBeHidden();
  await page.getByRole('button', { name: 'Confirmer' }).click();
  const lire = () => api<{ state: string; rev: number; fields: Record<string, unknown> }>(page, 'items.get', { id: plans.id });
  await expect.poll(async () => (await lire()).state).toBe('en_cours');
  expect(weekend((await lire()).fields[action.roles!.due!] as string)).toBe(false);

  // Version suivante sans le site ; le pays change ; au retour, l'ancien site reste de côté et la fenêtre le dit.
  const suite = await api<Draft>(page, 'methods.createDraft', { from: { key: 'org.calculs', version: draft.version } });
  const def2 = structuredClone(suite.definition);
  const action2 = def2.objectTypes.find((t) => t.key === 'action')!;
  action2.fields = action2.fields.filter((f) => f.key !== 'ville');
  await api(page, 'methods.updateDraft', { key: suite.key, version: suite.version, definition: def2 });
  await api(page, 'methods.publish', { key: suite.key, version: suite.version });
  const { project } = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projet.id });
  await api(page, 'projects.migrate', { id: projet.id, rev: project.rev, toVersion: suite.version, stateMappings: {}, acceptDataLoss: true });
  await api(page, 'items.update', { id: plans.id, rev: (await lire()).rev, fields: { pays: 'it' } });
  await page.keyboard.press('Escape');
  await ongletProjet(page, 'Fiche projet');
  await page.getByRole('button', { name: /^Revenir à la version .* en gardant le travail/ }).click();
  const decote = page.locator('[data-migration="de-cote"]');
  await expect(decote).toContainText('Choix laissés de côté (1)');
  await expect(decote).toContainText('Site : Site nord');
  await decote.scrollIntoViewIfNeeded();
  await shot(page, 'd1424-de-cote');
  await page.getByRole('dialog').getByRole('button', { name: /^Revenir à la version/ }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect((await lire()).fields).toMatchObject({ pays: 'it', charge: 30 });
  expect((await lire()).fields.ville ?? null).toBeNull();
  expect(errors).toEqual([]);
  await app.close();
});

const saveDialogTo = (app: ElectronApplication, filePath: string) =>
  app.evaluate(({ dialog }, target) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: target });
  }, filePath);

/** Pages d'un PDF : largeur en points et texte. */
async function pages(file: string): Promise<{ width: number; text: string }[]> {
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as any;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), useSystemFonts: true, isEvalSupported: false }).promise;
  const out: { width: number; text: string }[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const p = await doc.getPage(n);
    out.push({ width: Math.round(p.getViewport({ scale: 1 }).width), text: (await p.getTextContent()).items.map((i: { str?: string }) => i.str ?? '').join(' ').replace(/\s+/g, ' ') });
  }
  return out;
}
const ACTEURS = ['Accueil', 'Instruction', 'Direction', 'Comptabilité'];
const ETAPES = 24;
const TABLEAU = ['N°\tÉtape\tActeur\tForme\tSuite', ...Array.from({ length: ETAPES }, (_, i) => `${i + 1}\tVérifier la pièce ${i + 1}\t${ACTEURS[Math.floor(i / 2) % 4]}\t${i === 2 ? 'Étape manuelle' : i === 4 ? 'Sous-procédure' : ''}\t${i === ETAPES - 1 ? 'Fin' : ''}`)].join('\n');

test('grande procédure : plusieurs rangées, PDF en A3 et sur plusieurs pages', async () => {
  test.setTimeout(300_000);
  const { s, app, page, errors } = await depart('Schemas');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Guichet unique');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Schémas', { exact: true });
  const canvas = page.getByTestId('diagram-canvas');
  const dialog = page.getByRole('dialog', { name: 'Nouveau schéma' });
  await page.getByTestId('diagram-new').click();
  await dialog.getByLabel('Titre du schéma').fill('Traitement des pièces');
  await dialog.getByRole('radio', { name: /Procédure/ }).check();
  const start = dialog.getByTestId('diagram-procedure-start');
  await start.getByText('Partir d’un tableau d’étapes').click();
  await start.getByLabel('Tableau copié d’Excel').fill(TABLEAU);
  await start.getByTestId('diagram-steps-take').click();
  await expect(start.getByRole('status')).toContainText(`${ETAPES} étapes reprises`);
  // « Étape manuelle » et « Sous-procédure » sont comprises : rien n'est signalé.
  await expect(start.getByRole('status')).not.toContainText(/manuelle|Sous-procédure/);
  await shot(page, 'd1423-tableau');
  await dialog.getByRole('button', { name: 'Créer le schéma' }).click();
  await expect(canvas.locator('[data-diagram-node]')).toHaveCount(ETAPES);
  const etendue = async () => {
    const boxes = await canvas.locator('[data-diagram-node]').evaluateAll((all) => all.map((e) => (e as unknown as { getBoundingClientRect(): { x: number; y: number; width: number; height: number } }).getBoundingClientRect()).map((r) => ({ x: r.x, y: r.y, r: r.x + r.width, b: r.y + r.height })));
    return (Math.max(...boxes.map((b) => b.r)) - Math.min(...boxes.map((b) => b.x))) / (Math.max(...boxes.map((b) => b.b)) - Math.min(...boxes.map((b) => b.y)));
  };
  await expect.poll(etendue).toBeLessThan(3);
  await shot(page, 'd1423-rangees');

  await page.getByTestId('diagram-layout').click();
  await expect.poll(etendue).toBeGreaterThan(5);
  await shot(page, 'd1423-une-rangee');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Enregistrer', exact: true })).toBeDisabled();

  // Une seule rangée : illisible en A4, la feuille se choisit.
  const several = join(s.root, 'parties.pdf');
  await saveDialogTo(app, several);
  await exporterSchema(page, 'pdf');
  await expect(page.getByRole('dialog', { name: 'Quelle feuille pour ce PDF ?' })).toBeVisible();
  await shot(page, 'd1423-feuille');
  await page.getByTestId('diagram-sheet-a4-several').check();
  await page.getByTestId('diagram-sheet-export').click();
  await expect.poll(() => existsSync(several), { timeout: 60_000 }).toBe(true);
  const parts = await pages(several);
  expect(parts.filter((p) => /Partie \d+ sur \d+/.test(p.text)).length).toBeGreaterThan(1);
  expect(parts.every((p) => p.width === 842)).toBe(true);
  for (let i = 1; i <= ETAPES; i++) expect(parts.map((p) => p.text).join(' ')).toContain(`pièce ${i}`);

  const a3 = join(s.root, 'a3.pdf');
  await saveDialogTo(app, a3);
  await page.getByTestId('diagram-layout-rows').click();
  await expect.poll(etendue).toBeLessThan(3);
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Enregistrer', exact: true })).toBeDisabled();
  await exporterSchema(page, 'pdf');
  await page.getByTestId('diagram-sheet-a3').check();
  await shot(page, 'd1423-feuille-rangees');
  await page.getByTestId('diagram-sheet-export').click();
  await expect.poll(() => existsSync(a3), { timeout: 60_000 }).toBe(true);
  expect((await pages(a3))[0]!.width).toBe(1191);
  expect(errors).toEqual([]);
  if (process.env.GARDER_PDF) for (const f of [several, a3]) (await import('node:fs')).copyFileSync(f, join(process.env.GARDER_PDF, f.split('/').at(-1)!));
  await app.close();
});
