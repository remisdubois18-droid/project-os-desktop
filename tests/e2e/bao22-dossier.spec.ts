/**
 * BAO-22, étape 3 — dossier d'opportunité dans l'application assemblée : saisi dans l'onglet « Analyses » (sections, montants
 * tapés, résultat et définitions à l'écran), relu après relance, puis « Exporter en PDF… » : fichier réel produit par le
 * port d'impression (module `analyses`, CH-238), commençant par `%PDF-`, A4 portrait, relu par `pdfjs-dist`. Aucune
 * méthode `finance.*` n'est appelée par le parcours du dossier (journal des appels de l'interface). Postes simulés.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { IPC_INVOKE_CHANNEL, type ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
// Version figée sans budget : depuis C7 (D-393) la 1.12.0 porte un budget, que le tableau de bord lit (`finance.*`).
import { simpleMethod_1_11_0 as simpleMethod } from '../../src/core/methods/builtin';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}
async function stubSave(app: ElectronApplication, target: string) {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, target);
}
/**
 * Journal des méthodes reçues par le processus principal sur le canal du pont (`pos:invoke`), pour prouver qu'aucune n'est
 * `finance.*`. Le pont de l'interface est gelé (`contextBridge`) : l'espion enveloppe le gestionnaire du canal côté principal
 * (essai seulement ; rien dans le produit).
 */
async function spyBridge(app: ElectronApplication): Promise<void> {
  const ok = await app.evaluate(({ ipcMain }, channel) => {
    const g = globalThis as unknown as { __appels?: string[] };
    const handlers = (ipcMain as unknown as { _invokeHandlers?: Map<string, (e: unknown, p: { method?: string }) => unknown> })._invokeHandlers;
    const original = handlers?.get(channel);
    if (!handlers || !original) return false;
    g.__appels = [];
    handlers.set(channel, (e, p) => (g.__appels!.push(String(p?.method)), original(e, p)));
    return true;
  }, IPC_INVOKE_CHANNEL);
  expect(ok, 'espion du canal du pont posé').toBe(true);
}
const appels = (app: ElectronApplication) => app.evaluate(() => (globalThis as unknown as { __appels?: string[] }).__appels ?? null);
async function pdfText(file: string): Promise<{ text: string; width: number; height: number }> {
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as any;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), useSystemFonts: true, isEvalSupported: false }).promise;
  let text = '';
  for (let n = 1; n <= doc.numPages; n++) text += `${(await (await doc.getPage(n)).getTextContent()).items.map((i: any) => i.str).join(' ')}\n`;
  const [, , width, height] = (await doc.getPage(1)).view as number[];
  return { text: text.replace(/\s+/g, ' '), width: width!, height: height! };
}

const PROJECT = 'Projet du portail';
const WITH_ANALYSES = 'Méthode simple avec analyses';

test('dossier d’opportunité : saisi, relu après relance, PDF réel enregistré ; aucun appel finance.*', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Dossier');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Dossier'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', {
    from: { key: simpleMethod.key, version: simpleMethod.version },
    key: 'test.dossier',
    name: WITH_ANALYSES,
  });
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: { ...draft.definition, modules: { ...(draft.definition.modules ?? {}), analyses: {} } } });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
  await nouveauProjet(page);
  await page.getByRole('radio', { name: new RegExp(WITH_ANALYSES) }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(PROJECT);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.locator('[data-cockpit="retards"]').waitFor();
  await spyBridge(app);

  await ongletProjet(page, 'Analyses', { exact: true });
  await page.locator('[data-analyses="racine"]').waitFor();
  await page.getByLabel('Nouvelle analyse').selectOption('opportunity');
  await page.getByRole('button', { name: 'Créer', exact: true }).click();
  const editor = page.locator('[data-analyses="editeur"]');
  await expect(editor).toHaveAttribute('data-kind', 'opportunity');
  await editor.getByLabel('Titre').fill('Dossier du portail');
  await editor.getByLabel('Contexte et enjeux').fill('Le service attend un portail & une messagerie.');
  await editor.getByLabel('Recommandation').fill('Retenir le progiciel.');
  await editor.getByLabel('Investissement de départ').fill('12000');
  await editor.getByLabel('Gains de l’année 1').fill('6000');
  await editor.getByRole('button', { name: 'Ajouter une année' }).click();
  await editor.getByLabel('Gains de l’année 2').fill('6000');
  await editor.getByRole('button', { name: 'Ajouter une année' }).click();
  await editor.getByLabel('Gains de l’année 3').fill('6000');
  // Résultat calculé à l'écran, avec la définition du délai et l'exemple.
  await expect(editor.locator('[data-dossier-mesure="delai"]')).toHaveText('remboursé au 24ᵉ mois');
  await expect(editor.locator('[data-dossier-mesure="pour-cent"]')).toHaveText('50 %');
  await expect(editor.locator('[data-dossier-mesure="van"]')).toHaveText('non calculée : aucun taux saisi');
  await expect(editor.locator('[data-dossier="definitions"]')).toContainText('Exemple : dépense 12 000 €, gain 6 000 € par an → remboursé au 24ᵉ mois.');
  await expect(editor.getByRole('button', { name: 'Exporter en PDF…' })).toBeDisabled();
  await editor.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(editor.getByRole('status').filter({ hasText: 'Enregistré.' })).toBeVisible();

  // Saisie et enregistrement : aucun appel `finance.*` (journal du premier lancement).
  const before = await appels(app);
  expect(before).toContain('analysis.update');
  expect(before!.filter((m) => m.startsWith('finance.'))).toEqual([]);

  // Relancer : le dossier reste.
  await app.close();
  ({ app, page } = await launch(s));
  await spyBridge(app);
  await page.getByRole('button', { name: PROJECT }).first().click();
  await ongletProjet(page, 'Analyses', { exact: true });
  await page.locator('[data-analyses="liste"] button').filter({ hasText: 'Dossier du portail' }).click();
  const reread = page.locator('[data-analyses="editeur"]');
  await expect(reread.getByLabel('Contexte et enjeux')).toHaveValue('Le service attend un portail & une messagerie.');
  await expect(reread.getByLabel('Gains de l’année 3')).toHaveValue('6000');
  await expect(reread.locator('[data-dossier-mesure="delai"]')).toHaveText('remboursé au 24ᵉ mois');

  // PDF réel.
  const out = join(s.root, 'sorties');
  mkdirSync(out);
  const pdf = join(out, 'dossier.pdf');
  await stubSave(app, pdf);
  await reread.getByRole('button', { name: 'Exporter en PDF…' }).click();
  await expect(reread.locator('[data-analyses="export-fait"]')).toContainText('dossier.pdf');
  expect(readFileSync(pdf).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  const read = await pdfText(pdf);
  expect(read.height).toBeGreaterThan(read.width);
  expect(read.text).toContain('Dossier du portail');
  expect(read.text).toContain('Le service attend un portail & une messagerie.');
  expect(read.text).toContain('remboursé au 24ᵉ mois');
  expect(read.text).toMatch(/12\s?000\s?€/);

  // Aucun appel `finance.*` dans le parcours de l'interface après la relance (relecture du dossier et export ; le journal
  // doit avoir vu l'export). Avant la relance, la saisie est vérifiée de même ci-dessus.
  const seen = await appels(app);
  expect(seen, 'journal des appels de l’interface').not.toBeNull();
  expect(seen).toContain('analysis.exportPdf');
  expect(seen!.filter((m) => m.startsWith('finance.'))).toEqual([]);
  await app.close();
});
