/**
 * EDITEUR, étape 5 — ouverture confirmée d'un lien d'une description (UC-16) : en lecture, un lien est un bouton sans adresse dans
 * la page ; le clic demande au PROCESSUS PRINCIPAL, qui rejuge l'adresse et pose la confirmation. Les fenêtres natives et
 * l'ouverture réelle sont remplacées ici, dans l'essai, par `app.evaluate` (le produit ne lit aucune variable d'essai) : ce qui est
 * prouvé, ce sont les textes exacts de la confirmation et l'adresse remise au système.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

type Reply<T> = { ok: true; data: T } | { ok: false; code: string; message: string };
async function invoke<T>(page: Page, method: string, params: unknown): Promise<Reply<T>> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      return (r.ok ? { ok: true, data: r.data } : { ok: false, code: r.error.code, message: r.error.message }) as never;
    },
    { method, params },
  ) as Promise<Reply<T>>;
}
async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  const r = await invoke<T>(page, method, params);
  if (!r.ok) throw new Error(r.message);
  return r.data;
}

interface Item { id: string; rev: number; fields: Record<string, unknown> }
interface Box { type?: string; title?: string; message?: string; detail?: string; buttons?: string[]; defaultId?: number; cancelId?: number; noLink?: boolean }
interface Seen { boxes: Box[]; attached: boolean[]; opened: string[]; windows: number }
interface Stub { boxes: Box[]; attached: boolean[]; opened: string[]; answer: number; hold: Promise<void> | null; release: () => void }

const TEXT =
  'voir [le site](HTTPS://Exemple.FR/page?q=1) puis [https://banque.fr](https://autre.fr/x) et [intranet](http://intranet.structure.example/) ou ' +
  '[écrire](mailto:jean.dupont@structure.example) ; [x](javascript:alert(1)) [y](https://a.fr@b.fr)';

async function setup(s: Sandbox) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Liens');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Liens'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet liens');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle(/Méthode du projet : Méthode simple,/)).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const item = await api<Item>(page, 'items.create', { projectId: projects[0]!.id, typeKey: 'action', title: 'Carte liens', fields: { description: TEXT } });
  await ongletProjet(page, 'Kanban');
  await expect(page.locator('.kanban-card')).toHaveCount(1);
  return { app, page, item };
}

/** Remplace, dans le processus principal de l'essai, la fenêtre de confirmation et l'ouverture par le système. */
async function stubMain(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ dialog, shell }) => {
    const stub: Stub = { boxes: [], attached: [], opened: [], answer: 1, hold: null, release: () => undefined };
    (globalThis as unknown as { __liens: Stub }).__liens = stub;
    dialog.showMessageBox = (async (...args: unknown[]) => {
      stub.boxes.push(args.at(-1) as Box);
      stub.attached.push(args.length === 2);
      if (stub.hold) await stub.hold;
      return { response: stub.answer, checkboxChecked: false };
    }) as never;
    shell.openExternal = (async (url: string) => {
      stub.opened.push(url);
    }) as never;
  });
}
const seen = (app: ElectronApplication): Promise<Seen> =>
  app.evaluate(({ BrowserWindow }) => {
    const stub = (globalThis as unknown as { __liens: Stub }).__liens;
    return { boxes: stub.boxes, attached: stub.attached, opened: stub.opened, windows: BrowserWindow.getAllWindows().length };
  });
const answerWith = (app: ElectronApplication, answer: number) => app.evaluate((_e, a) => void ((globalThis as unknown as { __liens: Stub }).__liens.answer = a), answer);

test('lien en lecture : bouton sans adresse dans la page, confirmation posée par le processus principal, rien d’ouvert sans « Ouvrir »', async () => {
  const s = sandbox();
  const { app, page, item } = await setup(s);
  await stubMain(app);
  await page.locator('.kanban-card .kanban-card-open').click();
  const dialog = page.getByRole('dialog');
  const editor = dialog.getByTestId('rich-editor-input');
  await expect(editor.locator('.rich-editor-link')).toHaveCount(4);

  // Dans l'éditeur, un clic sur un lien n'ouvre rien et ne demande rien : il place le curseur.
  await editor.locator('.rich-editor-link').first().click();
  await editor.locator('.rich-editor-link').nth(1).dblclick();
  await expect(editor.locator('a, [href]')).toHaveCount(0);
  expect((await seen(app)).boxes).toEqual([]);

  // Depuis la fenêtre « Lien » d'un lien existant (Ctrl+K), on peut l'ouvrir : même confirmation, posée par le processus principal.
  await editor.locator('.rich-editor-link').first().click();
  await page.keyboard.press('Control+k');
  const linkDialog = page.getByRole('dialog', { name: 'Lien vers une adresse' });
  await linkDialog.getByTestId('rich-link-open-current').getByRole('button', { name: 'https://exemple.fr/page?q=1' }).click();
  await expect.poll(async () => (await seen(app)).boxes.length).toBe(1);
  expect((await seen(app)).boxes[0]).toMatchObject({ message: 'Ouvrir exemple.fr ?', detail: 'https://exemple.fr/page?q=1\n\nCe lien ouvre votre navigateur.' });
  expect((await seen(app)).opened).toEqual([]); // « Ne pas ouvrir » est la réponse par défaut
  await linkDialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(linkDialog).toBeHidden();
  await app.evaluate(() => {
    const stub = (globalThis as unknown as { __liens: Stub }).__liens;
    stub.boxes.length = 0;
    stub.attached.length = 0;
  });

  // En lecture (rendu de `RichText`) : quatre boutons, aucun lien du navigateur ; les adresses hostiles sont du texte.
  await dialog.getByRole('button', { name: 'Modifier avec les signes de mise en forme' }).click();
  await dialog.getByTestId('rich-preview-toggle').click();
  const rich = dialog.getByTestId('rich-text');
  const links = rich.locator('button[data-rich-link]');
  await expect(links).toHaveCount(4);
  await expect(rich.locator('a, img, [href], [src]')).toHaveCount(0);
  await expect(rich).toContainText('[x](javascript:alert(1)) [y](https://a.fr@b.fr)');
  await expect(links.first()).toHaveAttribute('title', 'Ouvrir le lien : https://exemple.fr/page?q=1');
  await shot(page, 'editeur-04-liens-lecture');

  // « Ne pas ouvrir » (réponse par défaut et d'Échap) : la confirmation est posée, rien n'est ouvert.
  await links.first().click();
  await expect.poll(async () => (await seen(app)).boxes.length).toBe(1);
  let state = await seen(app);
  expect(state.boxes[0]).toEqual({
    type: 'question',
    title: 'Ouvrir un lien',
    message: 'Ouvrir exemple.fr ?',
    detail: 'https://exemple.fr/page?q=1\n\nCe lien ouvre votre navigateur.',
    buttons: ['Ouvrir', 'Ne pas ouvrir'],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
  });
  expect(state.attached).toEqual([true]); // attachée à la fenêtre principale
  expect(state.opened).toEqual([]);

  // « Ouvrir » : le système reçoit l'adresse normalisée, une seule fois.
  await answerWith(app, 0);
  await links.first().click();
  await expect.poll(async () => (await seen(app)).opened).toEqual(['https://exemple.fr/page?q=1']);

  // Un texte qui ressemble à l'adresse d'un autre hôte : la confirmation montre l'hôte RÉEL.
  await links.nth(1).click();
  await expect.poll(async () => (await seen(app)).boxes.length).toBe(3);
  state = await seen(app);
  expect(state.boxes[2]).toMatchObject({ message: 'Ouvrir autre.fr ?', detail: 'https://autre.fr/x\n\nCe lien ouvre votre navigateur.' });
  expect(state.boxes[2]!.message).not.toContain('banque');

  // Lien http:// : avertissement « adresse non chiffrée » ; lien de courriel : la messagerie. Au clavier (Entrée).
  await links.nth(2).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await seen(app)).boxes.length).toBe(4);
  await links.nth(3).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await seen(app)).boxes.length).toBe(5);
  state = await seen(app);
  expect(state.boxes[3]).toMatchObject({
    type: 'warning',
    message: 'Ouvrir intranet.structure.example ?',
    detail: 'http://intranet.structure.example/\n\nCe lien ouvre votre navigateur.\nAdresse non chiffrée : ce que vous y envoyez peut être lu en chemin.',
  });
  expect(state.boxes[4]).toMatchObject({ message: 'Écrire à jean.dupont@structure.example ?', detail: 'mailto:jean.dupont@structure.example\n\nCe lien ouvre votre messagerie.' });
  expect(state.boxes[0]!.detail).not.toContain('non chiffrée');
  expect(state.opened).toEqual(['https://exemple.fr/page?q=1', 'https://autre.fr/x', 'http://intranet.structure.example/', 'mailto:jean.dupont@structure.example']);

  // Une seule confirmation à la fois : pendant qu'une est ouverte, tout autre appel rend { opened: false }, sans seconde fenêtre.
  await app.evaluate(() => {
    const stub = (globalThis as unknown as { __liens: Stub }).__liens;
    stub.hold = new Promise<void>((resolve) => (stub.release = resolve));
  });
  await links.first().click();
  await expect.poll(async () => (await seen(app)).boxes.length).toBe(6);
  await links.nth(1).click({ force: true });
  expect(await invoke(page, 'shell.openExternal', { url: 'https://troisieme.example/' })).toEqual({ ok: true, data: { opened: false } });
  expect((await seen(app)).boxes).toHaveLength(6);
  await app.evaluate(() => {
    const stub = (globalThis as unknown as { __liens: Stub }).__liens;
    stub.hold = null;
    stub.release();
  });
  await expect.poll(async () => (await seen(app)).opened.length).toBe(5);
  expect((await seen(app)).opened[4]).toBe('https://exemple.fr/page?q=1');

  // Un écran compromis ne peut rien faire ouvrir d'autre : le processus principal rejuge l'adresse, refuse, ne pose aucune fenêtre.
  for (const url of ['javascript:alert(1)', 'file:///etc/passwd', 'https://banque.fr@autre.fr', 'smb://serveur/partage', 'data:text/html,x', 'ms-msdt:/id', ' https://exemple.fr', 'https://exemple.fr\\@autre.fr']) {
    const r = await invoke(page, 'shell.openExternal', { url });
    expect(r, url).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  }
  for (const bad of [{}, { url: '' }, { url: 'https://exemple.fr', force: true }, { url: 'a'.repeat(3000) }]) expect((await invoke(page, 'shell.openExternal', bad)).ok).toBe(false);
  state = await seen(app);
  expect(state.boxes).toHaveLength(6);
  expect(state.opened).toHaveLength(5);
  // Aucune fenêtre de plus, aucune navigation, rien d'écrit dans l'espace.
  expect(state.windows).toBe(1);
  expect(await page.evaluate('location.protocol')).toBe('app:');
  expect((await api<Item>(page, 'items.get', { id: item.id })).rev).toBe(item.rev);
  await app.close();
});
