/**
 * EDITEUR, étape E2 — éditeur riche dans la description d'une carte (UC-16) : saisie mise en forme, texte stocké avec les marques
 * de T7c, rien d'écrit sans changement, valeur venue de l'extérieur, et surtout ce qui entre : collage, dépôt et correcteur ne
 * gardent ni HTML ni format hors grammaire, ni dans la page ni dans la valeur enregistrée. Aucun essai ne dépend du jour.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';
import { fermerFiche } from './helpers/fiche';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

interface Item { id: string; rev: number; fields: Record<string, unknown> }

async function setup(s: Sandbox, name: string) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Éditeur');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Editeur'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle(/Méthode du projet : Méthode simple,/)).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === name)!.id;
  const items: Item[] = [];
  for (const n of [1, 2]) items.push(await api<Item>(page, 'items.create', { projectId, typeKey: 'action', title: `Carte ${n}` }));
  await ongletProjet(page, 'Kanban');
  await expect(page.locator('.kanban-card')).toHaveCount(2);
  return { app, page, items };
}

const card = (page: Page, ref: string) => page.locator(`.kanban-card[data-item-ref="${ref}"]`);
const get = (page: Page, id: string) => api<Item>(page, 'items.get', { id });
const editorOf = (dialog: Locator) => dialog.getByTestId('rich-editor-input');
const MARKS_MODE = 'Modifier avec les signes de mise en forme';
/** Éléments permis dans la zone de saisie : ceux de la grammaire, et rien d'autre. */
const FOREIGN = 'a, img, table, script, style, iframe, object, embed, b, i, u, s, del, strike, code, pre, sub, sup, mark, font, blockquote, h1, h2, h4, h5, h6, [href], [src], [onerror], [onclick]';

async function open(page: Page, ref: string) {
  await card(page, ref).locator('.kanban-card-open').click();
  const dialog = page.getByRole('dialog');
  // La description est sous « Plus de détails » (repliée tant qu'elle est vide) : on la déplie pour atteindre l'éditeur.
  const plus = dialog.locator('details[data-section="more-details"]');
  await expect(plus).toHaveCount(1);
  if ((await plus.getAttribute('open')) === null) await plus.locator('> summary').click();
  await expect(editorOf(dialog)).toBeVisible();
  return dialog;
}

/** Types de données présents dans le presse-papiers du poste. */
const clipboardTypes = (app: ElectronApplication) => app.evaluate(async ({ clipboard }) => (await clipboard.read()).flatMap((item) => item.types));

/** Scripts et feuilles que la page a demandés (noms de fichiers) : un morceau chargé à la demande y apparaît à son premier emploi. */
const loadedScripts = (page: Page) => page.evaluate('[...document.querySelectorAll("link, script")].map((l) => (l.href || l.src || "").split("/").pop())') as Promise<string[]>;

/** Événement fabriqué dans la page, avec les types de données donnés (les essais sont compilés sans la bibliothèque DOM : texte). */
function fire(page: Page, kind: 'paste' | 'drop' | 'beforeinput', data: Record<string, string>, inputType = '') {
  return page.evaluate(
    `(() => {
      const el = document.querySelector('[data-testid="rich-editor-input"]');
      const dt = new DataTransfer();
      for (const [type, value] of Object.entries(${JSON.stringify(data)})) dt.setData(type, value);
      const box = el.getBoundingClientRect();
      const init = { bubbles: true, cancelable: true, composed: true };
      const event = ${JSON.stringify(kind)} === 'paste' ? new ClipboardEvent('paste', { ...init, clipboardData: dt })
        : ${JSON.stringify(kind)} === 'drop' ? new DragEvent('drop', { ...init, dataTransfer: dt, clientX: box.left + 12, clientY: box.top + 12 })
        : new InputEvent('beforeinput', { ...init, inputType: ${JSON.stringify(inputType)}, dataTransfer: dt });
      el.dispatchEvent(event);
      return event.defaultPrevented;
    })()`,
  ) as Promise<boolean>;
}

const TRAP_HTML =
  '<meta charset="utf-8"><b>GRAS-HTML</b> <u>SOULIGNE-HTML</u> <s>BARRE-HTML</s> <a href="https://piege.example/x">LIEN-HTML</a>' +
  '<img src="https://piege.example/i.png" onerror="window.__piege=1"><table><tr><td>CASE-HTML</td></tr></table>' +
  '<script>window.__piege=1</script><style>body{display:none}</style><span style="color:red;font-size:40px">STYLE-HTML</span>';
/** Format interne de Lexical, forgé : un lien `javascript:`, un texte barré et souligné (format 12), un nœud inconnu. */
const FORGED_LEXICAL = JSON.stringify({
  namespace: 'project-os-rich-editor',
  nodes: [
    { type: 'paragraph', version: 1, direction: null, format: 'center', indent: 3, children: [
      { type: 'link', version: 1, url: 'javascript:window.__piege=1', rel: null, target: null, title: null, direction: null, format: '', indent: 0, children: [
        { type: 'text', version: 1, text: 'LIEN-FORGE', format: 0, style: '', mode: 'normal', detail: 0 },
      ] },
      { type: 'text', version: 1, text: 'BARRE-FORGE', format: 12, style: 'color: red', mode: 'normal', detail: 0 },
    ] },
  ],
});

async function expectClean(dialog: Locator, page: Page) {
  await expect(editorOf(dialog).locator(FOREIGN)).toHaveCount(0);
  const html = await editorOf(dialog).evaluate((el) => (el as unknown as { innerHTML: string }).innerHTML);
  expect(html).toContain('<');
  expect(html).not.toMatch(/-HTML|-FORGE|piege|javascript:|color:\s*red|text-align|line-through|text-decoration/);
  expect(await page.evaluate('window.__piege')).toBeUndefined();
}

/** Aucun lien du navigateur dans la zone de saisie : ni élément, ni attribut d'adresse. */
async function expectCleanLinks(dialog: Locator) {
  await expect(editorOf(dialog).locator('a, img, iframe, [href], [src]')).toHaveCount(0);
}

test('éditeur : chargé à la demande, saisie, gras, italique et souligné au clavier, texte stocké avec ses marques', async () => {
  const s = sandbox();
  const { app, page, items } = await setup(s, 'Projet éditeur');
  const a1 = items[0]!;
  // Chargé à la demande : le morceau de l'éditeur n'est pas lu avant l'ouverture d'une fiche.
  expect((await loadedScripts(page)).filter((n) => /RichEditorCore/.test(n))).toEqual([]);
  let dialog = await open(page, 'A-1');
  expect((await loadedScripts(page)).filter((n) => /^RichEditorCore-.*\.js$/.test(n))).toHaveLength(1);

  // Repères d'accessibilité : zone nommée par le libellé du champ, barre à un seul arrêt de tabulation.
  const zone = editorOf(dialog);
  await expect(zone).toHaveAttribute('role', 'textbox');
  await expect(zone).toHaveAttribute('aria-multiline', 'true');
  await expect(zone).toHaveAttribute('aria-labelledby', 'item-f-description-label');
  await expect(zone).toHaveAttribute('contenteditable', 'true');
  await expect(dialog.locator('#item-f-description')).toHaveCount(1);
  await expect(dialog.locator('#item-f-description [data-testid="rich-editor-input"][tabindex="0"]')).toHaveCount(1);
  const bar = dialog.getByRole('toolbar', { name: 'Mise en forme de la description' });
  for (const n of ['Gras', 'Italique', 'Souligné', 'Titre', 'Liste à puces', 'Liste numérotée', 'Lien', MARKS_MODE]) await expect(bar.getByRole('button', { name: n, exact: true })).toBeVisible();
  await expect(bar.locator('button[tabindex="0"]')).toHaveCount(1);

  // Ouverte puis fermée sans changement : aucune écriture, aucune garde de sortie.
  await fermerFiche(dialog);
  await expect(dialog).toBeHidden();
  expect((await get(page, a1.id)).rev).toBe(a1.rev);

  dialog = await open(page, 'A-1');
  await editorOf(dialog).click();
  await page.keyboard.type('Bonjour ');
  await page.keyboard.press('Control+b');
  await expect(bar.getByRole('button', { name: 'Gras', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.type('net');
  await page.keyboard.press('Control+b');
  await page.keyboard.type(' et ');
  await page.keyboard.press('Control+i');
  await page.keyboard.type('doux');
  await page.keyboard.press('Control+i');
  // Ctrl+U pose le souligné (étape 4 : il est dans la grammaire).
  await page.keyboard.type(' ');
  await page.keyboard.press('Control+u');
  await expect(bar.getByRole('button', { name: 'Souligné', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.type('souligne');
  await page.keyboard.press('Control+u');
  await page.keyboard.type(' fin');
  await expect(editorOf(dialog).locator('strong')).toHaveText('net');
  await expect(editorOf(dialog).locator('em')).toHaveText('doux');
  await expectClean(dialog, page);
  expect(await page.evaluate('[...document.querySelectorAll("[data-testid=rich-editor-input] *")].filter((n) => getComputedStyle(n).textDecorationLine.includes("underline")).map((n) => n.textContent)')).toEqual(['souligne']);
  await expect(dialog.getByText('Modifications non enregistrées')).toBeVisible();
  await shot(page, 'editeur-01-saisie');

  // Barre : titre et liste sur la ligne du curseur.
  await page.keyboard.press('Enter');
  await page.keyboard.type('Objet');
  await bar.getByRole('button', { name: 'Titre', exact: true }).click();
  await expect(editorOf(dialog).locator('h3')).toHaveText('Objet');
  await expect(bar.getByRole('button', { name: 'Titre', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Enter');
  await page.keyboard.type('une puce');
  await bar.getByRole('button', { name: 'Liste à puces', exact: true }).click();
  await expect(editorOf(dialog).locator('ul > li')).toHaveText('une puce');

  // Le texte « avec ses marques » est le même texte : la bascule n'écrit rien de plus.
  const TEXT = 'Bonjour **net** et *doux* ++souligne++ fin\n\n## Objet\n\n- une puce';
  await bar.getByRole('button', { name: MARKS_MODE, exact: true }).click();
  await expect(dialog.locator('textarea#item-f-description')).toHaveValue(TEXT);
  await dialog.getByRole('button', { name: MARKS_MODE, exact: true }).click();
  await expect(editorOf(dialog).locator('strong')).toHaveText('net');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();
  expect((await get(page, a1.id)).fields.description).toBe(TEXT);
  await app.close();
});

test('éditeur : rien n’est écrit à l’ouverture ni à la bascule ; une valeur venue de l’extérieur recharge sans écrire', async () => {
  const s = sandbox();
  const { app, page, items } = await setup(s, 'Projet sans écriture');
  // Texte non canonique : lignes vides multiples, liste qui commence à 3, titre collé au paragraphe.
  const RAW = '## Objet\nligne\n\n\n\n3. trois\n4. quatre';
  const saved = await api<Item>(page, 'items.update', { id: items[0]!.id, rev: items[0]!.rev, fields: { description: RAW } });
  const dialog = await open(page, 'A-1');
  await expect(editorOf(dialog).locator('ol > li')).toHaveCount(2);
  await editorOf(dialog).click(); // sélection seule : pas une écriture
  await page.keyboard.press('ArrowLeft');
  await dialog.getByRole('button', { name: MARKS_MODE, exact: true }).click();
  await expect(dialog.locator('textarea#item-f-description')).toHaveValue(RAW);
  await dialog.getByRole('button', { name: MARKS_MODE, exact: true }).click();
  await expect(editorOf(dialog).locator('h3')).toHaveText('Objet');
  await expect(dialog.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await expect(dialog.getByText('Modifications non enregistrées')).toHaveCount(0);

  // Valeur changée par un autre geste, fiche ouverte : l'éditeur se recharge, n'écrit rien, et l'annulation ne ramène pas l'ancien texte.
  const changed = await api<Item>(page, 'items.update', { id: saved.id, rev: saved.rev, fields: { description: 'Venu **d’ailleurs**' } });
  await expect(editorOf(dialog).locator('strong')).toHaveText('d’ailleurs');
  await expect(editorOf(dialog).locator('h3')).toHaveCount(0);
  await expect(dialog.getByText('Modifications non enregistrées')).toHaveCount(0);
  await editorOf(dialog).click();
  await page.keyboard.press('Control+z');
  await expect(editorOf(dialog)).toHaveText('Venu d’ailleurs');
  await expect(dialog.getByText('Modifications non enregistrées')).toHaveCount(0);

  // Échap sans changement : la fiche se ferme, sans garde de sortie ; rien n'a été écrit.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  const after = await get(page, saved.id);
  expect(after.rev).toBe(changed.rev);
  expect(after.fields.description).toBe('Venu **d’ailleurs**');
  await app.close();
});

test('éditeur : collage, dépôt et correcteur ne gardent ni HTML ni format hors grammaire', async () => {
  const s = sandbox();
  const { app, page, items } = await setup(s, 'Projet collage');
  const dialog = await open(page, 'A-1');
  await editorOf(dialog).click();

  // 1. Collage réel par le presse-papiers d'Electron : texte brut et HTML piégé ensemble.
  await app.evaluate(({ clipboard, ClipboardItem }, html) => clipboard.write([new ClipboardItem({ 'text/plain': 'collé **gras** simple', 'text/html': html })]), TRAP_HTML);
  expect(await clipboardTypes(app)).toEqual(expect.arrayContaining(['text/html', 'text/plain']));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.paste());
  await expect(editorOf(dialog).locator('strong')).toHaveText('gras');
  await expect(editorOf(dialog)).toHaveText('collé gras simple');
  await expectClean(dialog, page);

  // 2. Collage fabriqué : HTML seul (aucun texte brut) → rien n'entre.
  expect(await fire(page, 'paste', { 'text/html': TRAP_HTML })).toBe(true);
  await expect(editorOf(dialog)).toHaveText('collé gras simple');
  await expectClean(dialog, page);

  // 3. Format interne de Lexical forgé (lu avant tout le reste par Lexical) : lien `javascript:`, barré, alignement → ignoré.
  expect(await fire(page, 'paste', { 'application/x-lexical-editor': FORGED_LEXICAL, 'text/html': TRAP_HTML, 'text/plain': ' puis *ital*' })).toBe(true);
  await expect(editorOf(dialog).locator('em')).toHaveText('ital');
  await expectClean(dialog, page);

  // 4. Dépôt d'un HTML piégé avec son texte brut.
  expect(await fire(page, 'drop', { 'text/html': TRAP_HTML, 'application/x-lexical-editor': FORGED_LEXICAL, 'text/plain': 'DEPOSE ' })).toBe(true);
  await expect(editorOf(dialog)).toContainText('DEPOSE');
  await expectClean(dialog, page);

  // 5. Remplacement par le correcteur (`insertReplacementText`) et dépôt natif (`insertFromDrop`) : texte brut seulement.
  await fire(page, 'beforeinput', { 'text/html': TRAP_HTML, 'text/plain': 'CORRIGE ' }, 'insertReplacementText');
  await expect(editorOf(dialog)).toContainText('CORRIGE');
  await fire(page, 'beforeinput', { 'text/html': TRAP_HTML, 'application/x-lexical-editor': FORGED_LEXICAL, 'text/plain': 'NATIF ' }, 'insertFromDrop');
  await expect(editorOf(dialog)).toContainText('NATIF');
  await fire(page, 'beforeinput', { 'text/html': TRAP_HTML }, 'insertFromPaste');
  await expectClean(dialog, page);

  // 6. Formats demandés par le système (menu du navigateur, lecteur d'écran) : barré, exposant, alignement et retrait refusés.
  for (const inputType of ['formatStrikeThrough', 'formatSuperscript', 'formatSubscript', 'formatJustifyCenter', 'formatIndent']) {
    await page.keyboard.press('Control+a');
    await fire(page, 'beforeinput', {}, inputType);
    await expectClean(dialog, page);
  }
  await page.keyboard.press('End');

  // 7. Remplacement réel par Electron (la commande d'édition qu'emploie le correcteur de la fenêtre) : le mot choisi est remplacé
  //    par du texte, et l'événement reçu est bien `insertReplacementText`. (`replaceMisspelling` est sans effet ici : aucun
  //    dictionnaire n'est chargé dans la fenêtre d'essai ; le chemin `beforeinput` du correcteur est joué au point 5.)
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' motfaux');
  await page.keyboard.press('Control+Shift+ArrowLeft');
  await page.evaluate('window.__types = []; for (const k of ["beforeinput", "input"]) document.addEventListener(k, (e) => window.__types.push(k + ":" + e.inputType), true)');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.replace('juste'));
  await expect(editorOf(dialog)).toContainText('juste');
  // Constat : Chromium applique ce remplacement lui-même (aucun `beforeinput`), puis Lexical relit le TEXTE de la zone.
  expect(await page.evaluate('window.__types')).toEqual(['input:insertReplacementText']);
  await expect(editorOf(dialog)).not.toContainText('motfaux');
  await expectClean(dialog, page);

  // Copier : le presse-papiers ne reçoit que du texte, avec ses marques.
  await app.evaluate(({ clipboard, ClipboardItem }) => clipboard.write([new ClipboardItem({ 'text/plain': 'vide' })]));
  await page.keyboard.press('Control+a');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.copy());
  await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toContain('**gras**');
  const copied = await clipboardTypes(app);
  expect(copied).toContain('text/plain');
  expect(copied.filter((t) => /html|lexical|rtf/i.test(t))).toEqual([]);

  // La valeur enregistrée : du texte avec les marques de la grammaire, rien d'autre.
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();
  const stored = String((await get(page, items[0]!.id)).fields.description);
  expect(stored).toContain('**gras**');
  // Le mot tapé en fin de ligne prend ou non l'italique du passage voisin, selon l'endroit exact où le curseur se pose : les deux sont justes.
  expect(stored).toMatch(/\*ital( juste\*|\* juste)$/);
  expect(stored).not.toMatch(/<|>|-HTML|-FORGE|piege|javascript:|https?:/);
  await shot(page, 'editeur-02-collage');
  await app.close();
});

test('éditeur : Tab sort de la zone, Échap demande la sortie quand le texte a changé', async () => {
  const s = sandbox();
  const { app, page, items } = await setup(s, 'Projet clavier');
  const dialog = await open(page, 'A-1');
  await editorOf(dialog).click();
  await page.keyboard.type('texte');
  await page.keyboard.press('Tab');
  await expect(editorOf(dialog)).not.toBeFocused();
  expect(await page.evaluate('!!document.activeElement && !document.activeElement.closest("[data-testid=rich-editor-input]")')).toBe(true);
  await expect(editorOf(dialog)).toHaveText('texte'); // aucune tabulation insérée, aucun retrait
  await page.keyboard.press('Shift+Tab');
  await expect(editorOf(dialog)).toBeFocused();
  // Barre au clavier : un arrêt de tabulation, flèches entre les boutons, Entrée pose le geste.
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Shift+Tab');
  const bar = dialog.getByRole('toolbar', { name: 'Mise en forme de la description' });
  await expect(bar.getByRole('button', { name: 'Gras', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(bar.getByRole('button', { name: 'Italique', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(editorOf(dialog).locator('em')).toHaveText('texte');
  await expect(editorOf(dialog)).toBeFocused();
  // Garde de sortie comme avant : Échap avec une saisie non enregistrée ne ferme pas sans demander.
  await page.keyboard.press('Escape');
  const leave = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
  await expect(leave).toBeVisible();
  await leave.getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(editorOf(dialog).locator('em')).toHaveText('texte');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();
  expect((await get(page, items[0]!.id)).fields.description).toBe('*texte*');
  await app.close();
});

test('éditeur : lien posé par la barre et par Ctrl+K, adresse refusée dite en clair, aucun lien du navigateur dans la page', async () => {
  const s = sandbox();
  const { app, page, items } = await setup(s, 'Projet liens');
  const dialog = await open(page, 'A-1');
  const bar = dialog.getByRole('toolbar', { name: 'Mise en forme de la description' });
  const linkDialog = page.getByRole('dialog', { name: 'Lien vers une adresse' });
  await editorOf(dialog).click();
  await page.keyboard.type('voir ');

  // Ctrl+K sans sélection : la fenêtre demande le texte et l'adresse. Une adresse refusée est dite en clair ; rien n'est posé.
  await page.keyboard.press('Control+k');
  await expect(linkDialog).toBeVisible();
  await linkDialog.getByLabel('Texte du lien').fill('le site');
  for (const refused of ['javascript:alert(1)', 'file:///etc/passwd', 'https://banque.fr@autre.fr', 'exemple.fr', 'data:text/html,<b>x</b>']) {
    await linkDialog.getByLabel('Adresse').fill(refused);
    await linkDialog.getByRole('button', { name: 'Poser le lien' }).click();
    await expect(linkDialog.getByRole('alert')).toHaveText('Seules les adresses https://, http:// et mailto: sont permises.');
    await expect(linkDialog).toBeVisible();
    await expect(editorOf(dialog).locator('.rich-editor-link')).toHaveCount(0);
  }
  // Une adresse permise est écrite normalisée.
  await linkDialog.getByLabel('Adresse').fill('  HTTPS://Exemple.FR/page  ');
  await linkDialog.getByRole('button', { name: 'Poser le lien' }).click();
  await expect(linkDialog).toBeHidden();
  const link = editorOf(dialog).locator('.rich-editor-link').first();
  await expect(link).toHaveText('le site');
  await expect(link).toHaveAttribute('title', 'https://exemple.fr/page');
  await expect(editorOf(dialog)).toBeFocused();
  await expectClean(dialog, page);

  // Texte choisi puis bouton « Lien » : le texte est repris ; Entrée pose le lien.
  await page.keyboard.type(' et ');
  await page.keyboard.type('courriel');
  await page.keyboard.press('Control+Shift+ArrowLeft');
  await bar.getByRole('button', { name: 'Lien', exact: true }).click();
  await expect(linkDialog.getByLabel('Texte du lien')).toHaveValue('courriel');
  await expect(linkDialog.getByLabel('Adresse')).toBeFocused();
  await page.keyboard.type('mailto:jean.dupont@mairie.example');
  await page.keyboard.press('Enter');
  await expect(linkDialog).toBeHidden();
  await expect(editorOf(dialog).locator('.rich-editor-link')).toHaveCount(2);
  await expectClean(dialog, page);

  // Un clic sur un lien, dans l'éditeur, n'ouvre rien : il place le curseur, et le bouton « Lien » le dit.
  await link.click();
  await expect(bar.getByRole('button', { name: 'Lien', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('dialog')).toHaveCount(1);
  // Ctrl+K dans un lien : son adresse est proposée ; Échap ferme la petite fenêtre seulement.
  await page.keyboard.press('Control+k');
  await expect(linkDialog.getByLabel('Adresse')).toHaveValue('https://exemple.fr/page');
  await expect(linkDialog.getByRole('button', { name: 'Retirer le lien' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(linkDialog).toBeHidden();
  await expect(dialog).toBeVisible();

  // Le texte stocké : la grammaire décidée, adresses normalisées.
  const TEXT = 'voir [le site](https://exemple.fr/page) et [courriel](mailto:jean.dupont@mairie.example)';
  await bar.getByRole('button', { name: MARKS_MODE, exact: true }).click();
  const area = dialog.locator('textarea#item-f-description');
  await expect(area).toHaveValue(TEXT);

  // Écrit à la main : une adresse hostile reste du texte, jamais un lien ; l'aperçu ne porte aucun lien du navigateur.
  const BY_HAND = `${TEXT}\n\n[x](javascript:alert(1)) [y](https://a.fr@b.fr) ![img](https://exemple.fr/i.png) ++souligné++ C++ et https://nue.example`;
  await area.fill(BY_HAND);
  await dialog.getByTestId('rich-preview-toggle').click();
  const rich = dialog.getByTestId('rich-text');
  await expect(rich.locator('[data-rich-link]')).toHaveCount(2);
  await expect(rich.locator('[data-rich-link]').first()).toHaveText('le site');
  await expect(rich.locator('u')).toHaveText('souligné');
  await expect(rich).toContainText('[x](javascript:alert(1)) [y](https://a.fr@b.fr) ![img](https://exemple.fr/i.png)');
  await expect(rich).toContainText('C++ et https://nue.example');
  await expect(rich.locator('a, img, [href], [src]')).toHaveCount(0);
  await shot(page, 'editeur-03-liens');
  await dialog.getByTestId('rich-preview-toggle').click();

  // Retour à l'éditeur : mêmes liens, les passages hostiles sont du texte ; retirer un lien garde son texte.
  await dialog.getByRole('button', { name: MARKS_MODE, exact: true }).click();
  await expect(editorOf(dialog).locator('.rich-editor-link')).toHaveCount(2);
  await expect(editorOf(dialog)).toContainText('[x](javascript:alert(1))');
  await expectCleanLinks(dialog);
  await editorOf(dialog).locator('.rich-editor-link').first().click();
  await page.keyboard.press('Control+k');
  await linkDialog.getByRole('button', { name: 'Retirer le lien' }).click();
  await expect(editorOf(dialog).locator('.rich-editor-link')).toHaveCount(1);
  await expect(editorOf(dialog)).toContainText('voir le site et');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();
  expect((await get(page, items[0]!.id)).fields.description).toBe(BY_HAND.replace('[le site](https://exemple.fr/page)', 'le site'));
  await app.close();
});

test('éditeur : description obligatoire dans une section repliée — l’erreur ouvre la section, est reliée à l’éditeur, qui peut recevoir le curseur', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Formulaires');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Formulaires'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  // Même montage que `forms.spec.ts` : la description devient obligatoire, dans une section repliée.
  const draft = await api<{ key: string; version: string; definition: { objectTypes: { key: string; fields: { key: string; required?: boolean }[]; form?: unknown }[] } }>(page, 'methods.createDraft', {
    from: { key: 'builtin.simple', version: '1.3.0' },
    key: 'test.editeur',
    name: 'Méthode de test éditeur',
  });
  const action = draft.definition.objectTypes.find((t) => t.key === 'action')!;
  action.fields.find((f) => f.key === 'description')!.required = true;
  action.form = { sections: [{ key: 'details', label: 'Détails', fields: ['description'], collapsed: true }] };
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: draft.definition });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode de test éditeur/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet formulaire');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('button', { name: '+ Action' }).click();
  const dialog = page.getByRole('dialog');
  const details = dialog.locator('details[data-section="details"]');
  await expect(details).not.toHaveAttribute('open', '');
  await expect(editorOf(dialog)).toBeHidden();
  await dialog.getByLabel('Titre').fill('Préparer le comité');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  // L'erreur du champ ouvre la section, est reliée à la zone de saisie, et le curseur y va.
  await expect(details).toHaveAttribute('open', '');
  await expect(editorOf(dialog)).toBeVisible();
  await expect(editorOf(dialog)).toHaveAttribute('aria-invalid', 'true');
  await expect(editorOf(dialog)).toHaveAttribute('aria-describedby', /item-f-description-error/);
  await expect(dialog.locator('#item-f-description-error')).toBeVisible();
  // La règle de focus de la fiche (`focusField` : l'élément d'`id` donné, sinon le premier contrôle ou `[tabindex]` qu'il contient)
  // atteint bien la zone de saisie. Constat hors de ce chantier : après un refus, le focus reste sur « Créer », avec l'éditeur comme
  // avec la zone de texte de T7c (même résultat relevé dans les deux modes) ; noté au journal de la fiche.
  expect(
    await page.evaluate(`(() => {
      const el = document.getElementById('item-f-description');
      const target = el.matches('input, textarea, select, button') ? el : el.querySelector('input, textarea, select, button, [tabindex]');
      target.focus();
      return document.activeElement.getAttribute('data-testid');
    })()`),
  ).toBe('rich-editor-input');
  await expect(editorOf(dialog)).toBeFocused();
  await page.keyboard.type('Ordre du jour et ');
  await page.keyboard.press('Control+b');
  await page.keyboard.type('participants');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const items = await api<{ title: string; fields: Record<string, unknown> }[]>(page, 'items.list', { projectId: projects.find((p) => p.name === 'Projet formulaire')!.id });
  expect(items.find((i) => i.title === 'Préparer le comité')!.fields.description).toBe('Ordre du jour et **participants**');
  await app.close();
});

test('relance 1 : ce qui est vu est ce qui est stocké — souligné dans un mot, blanc de bord, lien après « ! »', async () => {
  const s = sandbox();
  const { app, page, items } = await setup(s, 'Projet relance');
  const dialog = await open(page, 'A-2');
  const bar = dialog.getByRole('toolbar', { name: 'Mise en forme de la description' });
  const linkDialog = page.getByRole('dialog', { name: 'Lien vers une adresse' });
  const underlineButton = bar.getByRole('button', { name: 'Souligné', exact: true });
  const underlined = () => page.evaluate('[...document.querySelectorAll("[data-testid=rich-editor-input] *")].filter((n) => n.children.length === 0 && getComputedStyle(n).textDecorationLine.includes("underline")).map((n) => n.textContent)') as Promise<string[]>;
  const selected = () => page.evaluate('window.getSelection()?.toString() ?? ""') as Promise<string>;
  // La sélection du DOM est lue par l'éditeur à l'événement `selectionchange` : on attend la sélection voulue, puis que cet événement soit passé (deux images), pour que Ctrl+U porte sur elle.
  const selectionTaken = async (text: string) => {
    await expect.poll(selected).toBe(text);
    await page.evaluate('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))');
    expect(await selected()).toBe(text);
  };
  await editorOf(dialog).click();

  // Ctrl+U sur « union » dans « réunion » : rien n'est souligné (`ré++union++` se relirait en texte).
  await page.keyboard.type('réunion');
  for (let k = 0; k < 5; k++) await page.keyboard.press('Shift+ArrowLeft');
  await selectionTaken('union');
  await page.keyboard.press('Control+u');
  await expect.poll(underlined).toEqual([]);
  // Le bouton suit le vrai format : rien n'est souligné, « Souligné » n'est pas enfoncé.
  await expect(underlineButton).toHaveAttribute('aria-pressed', 'false');

  // Ctrl+U sur « mot » et son espace finale : seul « mot » est souligné.
  await page.keyboard.press('End');
  await page.keyboard.type(' mot fin');
  for (let k = 0; k < 3; k++) await page.keyboard.press('ArrowLeft');
  for (let k = 0; k < 4; k++) await page.keyboard.press('Shift+ArrowLeft');
  await selectionTaken('mot ');
  await page.keyboard.press('Control+u');
  await expect.poll(underlined).toEqual(['mot']);

  // Frappe soulignée de deux mots : l'espace entre eux reste soulignée pendant la frappe.
  await page.keyboard.press('End');
  await page.keyboard.type(' ');
  await page.keyboard.press('Control+u');
  // Format en attente au curseur : le bouton le montre, et la frappe suivante le prend.
  await expect(underlineButton).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.type('deux mots');
  await page.keyboard.press('Control+u');
  await expect(underlineButton).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.type('.');
  await expect.poll(underlined).toEqual(['mot', 'deux mots']);

  // Lien posé juste après « ! » : une espace l'en sépare, il reste un lien.
  await page.keyboard.type(' Attention!');
  await page.keyboard.press('Control+k');
  await linkDialog.getByLabel('Texte du lien').fill('x');
  await linkDialog.getByLabel('Adresse').fill('https://exemple.fr/');
  await linkDialog.getByRole('button', { name: 'Poser le lien' }).click();
  await expect(linkDialog).toBeHidden();
  await expect(editorOf(dialog).locator('.rich-editor-link')).toHaveCount(1);

  const TEXT = 'réunion ++mot++ fin ++deux mots++. Attention! [x](https://exemple.fr/)';
  await bar.getByRole('button', { name: MARKS_MODE, exact: true }).click();
  await expect(dialog.locator('textarea#item-f-description')).toHaveValue(TEXT);
  await dialog.getByRole('button', { name: MARKS_MODE, exact: true }).click();
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();
  expect((await get(page, items[1]!.id)).fields.description).toBe(TEXT);

  // Relu : la même mise en forme qu'avant l'enregistrement.
  const again = await open(page, 'A-2');
  await expect.poll(underlined).toEqual(['mot', 'deux mots']);
  await expect(editorOf(again).locator('.rich-editor-link')).toHaveText('x');
  await app.close();
});
