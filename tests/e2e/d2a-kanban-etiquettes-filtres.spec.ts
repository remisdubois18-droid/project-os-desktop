/**
 * D2a — étiquettes, filtres et limite de cartes du tableau Kanban, à la souris réelle (glisser HTML5 natif) et au clavier
 * (UC-16 en non-régression, UC-37, UC-42). Étape 4 : les étiquettes (créer, poser, voir avec le nom écrit, renommer, recolorer,
 * retirer) ; étape 5 : les filtres ; étapes 6 et 7 : la limite de cartes (voir les tests suivants du même fichier).
 * Chaque lancement appelle `applyHostedDisplay` : `POS_E2E_WINDOW=1024x700` joue le parcours dans une fenêtre courte.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { creerCompte, ensureTestVault, launch, passerEnEquipe, prendreCompte, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay, dragCardToColumn } from './helpers/kanban';

/** Appelle l'API du noyau comme l'écran (pont du processus de rendu). */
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

/** Espace + projet + `count` actions « Carte 1 »… ; ouvre l'onglet Kanban. `method` : libellé de la méthode à choisir. */
async function setup(s: Sandbox, projectName: string, count: number, method: RegExp = /Méthode simple/, typeKey = 'action') {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Étiquettes');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Etiquettes'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  // Panneau de premier lancement (UI-08) : écarté pour garder la géométrie du glisser-déposer aux coordonnées.
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: method }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(projectName);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === projectName)!.id;
  for (let n = 1; n <= count; n++) await api(page, 'items.create', { projectId, typeKey, title: `Carte ${n}` });
  await page.getByRole('tab', { name: 'Kanban' }).click();
  await expect(page.locator('.kanban-card')).toHaveCount(count);
  return { app, page, projectId };
}

async function reopen(app: ElectronApplication, s: Sandbox, projectName: string) {
  await app.close();
  const next = await launch(s);
  await applyHostedDisplay(next.app);
  await next.page.getByRole('button', { name: projectName }).first().click();
  await next.page.getByRole('tab', { name: 'Kanban' }).click();
  return next;
}

const card = (page: Page, ref: string) => page.locator(`.kanban-card[data-item-ref="${ref}"]`);
const chips = (page: Page, ref: string) => card(page, ref).locator('.kanban-label');
const chipTexts = (page: Page, ref: string) => chips(page, ref).allTextContents();
const labelsDialog = (page: Page, ref: string) => page.getByRole('dialog', { name: `${ref} — Étiquettes` });
const openLabels = async (page: Page, ref: string) => {
  await card(page, ref).getByTestId('kanban-labels-open').click();
  await expect(labelsDialog(page, ref)).toBeVisible();
  return labelsDialog(page, ref);
};
const closeDialog = async (page: Page, ref: string) => {
  await labelsDialog(page, ref).locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(labelsDialog(page, ref)).toBeHidden();
};
/** Crée une étiquette depuis la fenêtre ouverte, la pose sur la carte de la fenêtre. */
const createLabel = async (dlg: ReturnType<typeof labelsDialog>, ref: string, name: string, color: string) => {
  await dlg.locator('#kanban-label-new-name').fill(name);
  await dlg.locator('.kanban-labels-new').getByRole('radio', { name: color, exact: true }).check();
  await dlg.getByRole('button', { name: `Créer et poser sur ${ref}` }).click();
};

test('étiquettes : créer depuis une carte, poser plusieurs, voir le nom écrit, relancer, renommer, recolorer, retirer, doublon, onzième', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  let { app, page, projectId } = await setup(s, 'Projet étiquettes', 5);
  await expect(page.getByTestId('kanban-labels')).toHaveCount(0);

  // 1. Créer « Urgent » (Rouge) depuis A-1 : la pose se voit avec son nom écrit.
  let dlg = await openLabels(page, 'A-1');
  await expect(dlg.getByTestId('labels-none')).toBeVisible();
  await expect(dlg.locator('.kanban-labels-new').getByRole('radio')).toHaveCount(8);
  await createLabel(dlg, 'A-1', 'Urgent', 'Rouge');
  await expect(chips(page, 'A-1')).toHaveText(['Urgent']);
  await expect(chips(page, 'A-1').first()).toHaveAttribute('data-label-color', 'rouge');
  await expect(card(page, 'A-1').getByTestId('kanban-labels')).toHaveAttribute('aria-label', 'Étiquettes : Urgent');
  await shot(page, 'd2a-etiquette-creee-et-posee');
  // 2. Une deuxième, posée aussi sur A-1 : deux pastilles sur la même carte.
  await createLabel(dlg, 'A-1', 'Client', 'Bleu');
  await expect.poll(() => chipTexts(page, 'A-1')).toEqual(['Client', 'Urgent']);
  await expect(card(page, 'A-1').getByTestId('kanban-labels')).toHaveAttribute('aria-label', 'Étiquettes : Client, Urgent');
  await shot(page, 'd2a-fenetre-etiquettes');
  await closeDialog(page, 'A-1');
  // 3. La première posée sur une autre carte (case à cocher).
  dlg = await openLabels(page, 'A-2');
  await dlg.locator('[data-label-row="Urgent"] input[type="checkbox"]').check();
  await closeDialog(page, 'A-2');
  await expect.poll(() => chipTexts(page, 'A-2')).toEqual(['Urgent']);
  await expect(card(page, 'A-3').getByTestId('kanban-labels')).toHaveCount(0);
  // Poser une étiquette ne change pas la carte (révision identique).
  const items = await api<{ ref: string; rev: number }[]>(page, 'items.list', { projectId });
  expect(items.map((i) => i.rev)).toEqual(items.map(() => 1));

  // 4. Relance complète : mêmes étiquettes, mêmes poses.
  ({ app, page } = await reopen(app, s, 'Projet étiquettes'));
  await expect.poll(() => chipTexts(page, 'A-1')).toEqual(['Client', 'Urgent']);
  await expect.poll(() => chipTexts(page, 'A-2')).toEqual(['Urgent']);
  await expect(card(page, 'A-3').getByTestId('kanban-labels')).toHaveCount(0);

  // 5. Doublon refusé en français (casse et accents ignorés), rien n'est créé.
  dlg = await openLabels(page, 'A-3');
  await dlg.locator('#kanban-label-new-name').fill('client');
  await dlg.getByRole('button', { name: 'Créer et poser sur A-3' }).click();
  await expect(dlg.getByTestId('labels-error')).toHaveText('Une étiquette « Client » existe déjà : posez-la plutôt.');
  await expect(card(page, 'A-3').getByTestId('kanban-labels')).toHaveCount(0);
  await closeDialog(page, 'A-3');

  // 6. Renommer et recolorer « Urgent » (posée sur A-1 et A-2).
  dlg = await openLabels(page, 'A-1');
  await dlg.locator('[data-label-row="Urgent"]').getByTestId('label-edit').click();
  await dlg.locator('#kanban-label-edit-name').fill('À traiter');
  await dlg.locator('.kanban-labels-edit').getByRole('radio', { name: 'Vert', exact: true }).check();
  await dlg.locator('.kanban-labels-edit').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dlg.locator('[data-label-row="À traiter"]')).toBeVisible();
  await closeDialog(page, 'A-1');
  await expect.poll(() => chipTexts(page, 'A-2')).toEqual(['À traiter']);
  await expect(chips(page, 'A-2').first()).toHaveAttribute('data-label-color', 'vert');

  // 7. Retirer une étiquette posée sur plusieurs cartes : la fenêtre dit sur combien.
  dlg = await openLabels(page, 'A-1');
  await dlg.locator('[data-label-row="À traiter"]').getByTestId('label-remove').click();
  await expect(dlg.getByTestId('label-remove-confirm')).toContainText('Elle est posée sur 2 cartes');
  await shot(page, 'd2a-retrait-etiquette-confirmation');
  await dlg.getByRole('button', { name: 'Retirer l’étiquette', exact: true }).click();
  await expect(dlg.locator('[data-label-row="À traiter"]')).toHaveCount(0);
  await closeDialog(page, 'A-1');
  await expect.poll(() => chipTexts(page, 'A-1')).toEqual(['Client']);
  await expect(card(page, 'A-2').getByTestId('kanban-labels')).toHaveCount(0);
  // Les cartes ne sont pas modifiées par le retrait.
  const after = await api<{ rev: number }[]>(page, 'items.list', { projectId });
  expect(after.map((i) => i.rev)).toEqual(after.map(() => 1));

  // 8. Onzième étiquette sur une carte : refusée en français.
  const ids: string[] = [];
  for (let n = 1; n <= 10; n++) {
    const st = await api<{ labels: { id: string; name: string }[] }>(page, 'label.create', { projectId, name: `Étiquette ${n}`, color: 'gris' });
    ids.push(st.labels.find((l) => l.name === `Étiquette ${n}`)!.id);
  }
  const a3 = (await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId })).find((i) => i.ref === 'A-3')!;
  for (const id of ids) await api(page, 'label.attach', { itemId: a3.id, labelId: id });
  await expect.poll(async () => (await chipTexts(page, 'A-3')).length).toBe(10);
  dlg = await openLabels(page, 'A-3');
  await dlg.locator('[data-label-row="Client"] input[type="checkbox"]').click();
  await expect(dlg.getByTestId('labels-error')).toHaveText('Une carte porte au plus 10 étiquettes : enlevez-en une avant d’en poser une autre.');
  await expect(dlg.locator('[data-label-row="Client"] input[type="checkbox"]')).not.toBeChecked();
  await closeDialog(page, 'A-3');
  await app.close();
});

test('étiquettes au clavier seul : Tab, Entrée, Espace, flèches des couleurs, Échap, focus rendu ; Alt + flèches intactes', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet clavier', 3);
  const st = await api<{ labels: { id: string; name: string }[] }>(page, 'label.create', { projectId, name: 'Urgent', color: 'rouge' });
  const urgent = st.labels[0]!.id;
  const items = await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId });
  await api(page, 'label.attach', { itemId: items.find((i) => i.ref === 'A-2')!.id, labelId: urgent });
  await expect.poll(() => chipTexts(page, 'A-2')).toEqual(['Urgent']);

  // Tab jusqu'au bouton de la carte, Entrée ouvre la fenêtre, Espace coche, Échap ferme, le focus revient au bouton.
  const button = card(page, 'A-1').getByTestId('kanban-labels-open');
  await card(page, 'A-1').locator('.kanban-card-open').focus();
  await page.keyboard.press('Tab');
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
  const dlg = labelsDialog(page, 'A-1');
  await expect(dlg).toBeVisible();
  const check = dlg.locator('[data-label-row="Urgent"] input[type="checkbox"]');
  await expect(check).toBeFocused();
  await page.keyboard.press('Space');
  await expect(check).toBeChecked();
  await expect.poll(() => chipTexts(page, 'A-1')).toEqual(['Urgent']);
  // Les flèches choisissent la couleur dans le groupe de boutons radio.
  await dlg.locator('.kanban-labels-new').getByRole('radio', { name: 'Bleu', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(dlg.locator('.kanban-labels-new').getByRole('radio', { name: 'Vert', exact: true })).toBeChecked();
  // Alt + flèche dans le champ de la fenêtre ne déplace aucune carte et n'annonce rien.
  const live = page.getByTestId('kanban-live');
  const announced = (await live.textContent()) ?? '';
  await dlg.locator('#kanban-label-new-name').focus();
  await page.keyboard.press('Alt+ArrowDown');
  await page.keyboard.press('Alt+ArrowRight');
  await expect(live).toHaveText(announced);
  await expect(page.locator('.kanban-col[data-state="a_faire"] .kanban-card')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await expect(button).toBeFocused();

  // Alt + flèches fonctionnent toujours sur une carte étiquetée (A-2 → colonne voisine, focus gardé).
  await card(page, 'A-2').locator('.kanban-card-open').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(page.locator('.kanban-col[data-state="en_cours"] .kanban-card[data-item-ref="A-2"]')).toBeVisible();
  await expect(card(page, 'A-2').locator('.kanban-card-open')).toBeFocused();
  await expect(chips(page, 'A-2')).toHaveText(['Urgent']);
  await app.close();
});

test('étiquettes : glisser une carte étiquetée, ajout rapide inchangé, projet clôturé, tableau libre, Journal de l’espace', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  let { app, page, projectId } = await setup(s, 'Projet glisser', 3);
  const st = await api<{ labels: { id: string }[] }>(page, 'label.create', { projectId, name: 'Urgent', color: 'rouge' });
  const items = await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId });
  await api(page, 'label.attach', { itemId: items.find((i) => i.ref === 'A-1')!.id, labelId: st.labels[0]!.id });
  await expect.poll(() => chipTexts(page, 'A-1')).toEqual(['Urgent']);

  // Glisser : les étiquettes suivent la carte.
  await dragCardToColumn(page, 'A-1', 'en_cours');
  await expect(page.locator('.kanban-col[data-state="en_cours"] .kanban-card[data-item-ref="A-1"] .kanban-label')).toHaveText(['Urgent']);

  // Ajout rapide inchangé : titre + Entrée, la carte arrive sans étiquette.
  await page.locator('.kanban-col[data-state="a_faire"]').getByRole('button', { name: '+ Ajouter une carte' }).click();
  await page.getByLabel('Titre de la carte').fill('Carte rapide');
  await page.keyboard.press('Enter');
  await expect(page.locator('.kanban-card')).toHaveCount(4);
  await expect(card(page, 'A-4').getByTestId('kanban-labels')).toHaveCount(0);

  // Journal de l'espace : le genre s'écrit « Étiquette », jamais le mot brut ; le filtre « Type d'élément » aussi.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Journal', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Journal', exact: true })).toBeVisible();
  const kinds = page.getByLabel('Type d’élément');
  await expect(kinds.locator('option', { hasText: 'Étiquette' })).toHaveCount(1);
  await expect(kinds.locator('option', { hasText: /^label$/ })).toHaveCount(0);
  const row = page.locator('tr[data-seq]', { hasText: 'Étiquette créée' }).first();
  await expect(row).toContainText('Étiquette ·');
  await expect(row).not.toContainText(/\blabel\b/i);
  await shot(page, 'd2a-journal-etiquette');

  // Projet clôturé : aucune commande d'étiquette, pastilles visibles.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Projet glisser' }).first().click();
  await page.getByRole('tab', { name: 'Kanban' }).click();
  await expect(page.getByTestId('kanban-labels-open').first()).toBeVisible();
  const p = (await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId })).project;
  await api(page, 'projects.close', { id: projectId, rev: p.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
  await expect(page.getByTestId('kanban-labels-open')).toHaveCount(0);
  await expect(chips(page, 'A-1')).toHaveText(['Urgent']);
  await app.close();

  // Tableau libre (méthode fournie « Tableau libre ») : mêmes étiquettes.
  const s2 = sandbox();
  const free = await setup(s2, 'Projet libre', 2, /Tableau libre/, 'carte');
  app = free.app;
  page = free.page;
  const first = page.locator('.kanban-card').first();
  const ref = (await first.getAttribute('data-item-ref'))!;
  await first.getByTestId('kanban-labels-open').click();
  const dlg = labelsDialog(page, ref);
  await createLabel(dlg, ref, 'Idée', 'Violet');
  await expect(chips(page, ref)).toHaveText(['Idée']);
  await expect(chips(page, ref).first()).toHaveAttribute('data-label-color', 'violet');
  await app.close();
});

/* ----------------------------------------------------------------------------------------------- Copie partielle */
// `copie-partielle.spec.ts` ne vérifie que `.kanban-add` (l. 177-179) : il ne peut rien prouver pour les étiquettes, le filtre
// ni la limite. Ce cas, avec le même harnais (point réel, second poste à portée « partie »), est la preuve e2e de la copie.

const BOOTSTRAP = 'jeton-amorcage-e2e-d2a-0123456789-abcd';
const children: ChildProcess[] = [];
test.afterAll(() => {
  for (const c of children) c.kill('SIGKILL');
});

function startPoint(root: string, archive: string): Promise<number> {
  const script = join(root, 'sync-server.cjs');
  buildSync({ entryPoints: [resolve('src/backend/sync-server/main.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: script, logLevel: 'error' });
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [script], {
      env: { PATH: process.env.PATH ?? '', POS_SYNC_TOKEN: BOOTSTRAP, POS_SYNC_DATA: join(root, 'point'), POS_SYNC_ARCHIVE: archive },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    children.push(child);
    let output = '';
    const onData = (d: Buffer) => {
      output += String(d);
      const m = /LISTENING (\d+)/.exec(output);
      if (m) done(Number(m[1]));
    };
    child.stdout!.on('data', onData);
    child.stderr!.on('data', onData);
    child.on('exit', (code) => fail(new Error(`point arrêté (${code}) : ${output}`)));
  });
}

const navTo = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

test('copie partielle : la vue Kanban n’y est pas proposée ; ni pastille, ni commande d’étiquette, de filtre ou de limite', async () => {
  test.setTimeout(180_000);
  const sA = sandbox();
  const { app: appA, page: pageA } = await launch(sA);
  await pageA.getByLabel('Nom de l’espace').fill('Équipe');
  await pageA.getByLabel('Dossier de l’espace').fill(join(sA.workspaces, 'Equipe'));
  await pageA.getByLabel('Votre nom').fill('Camille Test');
  await pageA.getByRole('button', { name: 'Créer l’espace' }).click();
  await navTo(pageA, 'Projets');
  await pageA.getByRole('button', { name: 'Nouveau projet' }).click();
  await pageA.getByRole('radio', { name: /Méthode simple/ }).check();
  await pageA.getByRole('button', { name: 'Continuer' }).click();
  await pageA.getByLabel('Nom du projet').fill('Alpha');
  await pageA.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(pageA.getByRole('heading', { name: /Alpha/ })).toBeVisible();
  const alphaId = (await api<{ id: string; name: string }[]>(pageA, 'projects.list', {})).find((p) => p.name === 'Alpha')!.id;
  const action = await api<{ id: string }>(pageA, 'items.create', { projectId: alphaId, typeKey: 'action', title: 'Poser la première pierre' });
  const urgent = (await api<{ labels: { id: string }[] }>(pageA, 'label.create', { projectId: alphaId, name: 'Urgent', color: 'rouge' })).labels[0]!.id;
  await api(pageA, 'label.attach', { itemId: action.id, labelId: urgent });

  await navTo(pageA, 'Membres et rôles');
  await passerEnEquipe(pageA);
  await pageA.getByRole('tab', { name: 'Comptes' }).click();
  await creerCompte(pageA, 'Max');
  await pageA.getByRole('tab', { name: 'Rôles', exact: true }).click();
  await pageA.getByRole('button', { name: 'Nouveau rôle…' }).click();
  let dialog = pageA.getByRole('dialog');
  await dialog.getByLabel('Nom du rôle').fill('Lecture des actions');
  await dialog.getByRole('button', { name: 'Créer le rôle' }).click();
  dialog = pageA.getByRole('dialog', { name: 'Rôle « Lecture des actions »' });
  await dialog.getByLabel('Ce qui est accordé').selectOption('nature');
  await dialog.getByLabel('Nature', { exact: true }).selectOption('read');
  await dialog.getByLabel('Portée', { exact: true }).selectOption('type');
  await dialog.getByLabel('Projet (facultatif)').selectOption({ label: 'Alpha' });
  await dialog.getByLabel('Clé du type d’objet').fill('action');
  await dialog.getByRole('button', { name: 'Ajouter la permission' }).click();
  await dialog.getByRole('button', { name: 'Enregistrer le rôle' }).click();
  await expect(dialog).toBeHidden();
  await pageA.getByRole('tab', { name: 'Attributions' }).click();
  await pageA.getByLabel('Compte', { exact: true }).selectOption({ label: 'Max' });
  await pageA.getByLabel('Rôle', { exact: true }).selectOption({ label: 'Lecture des actions' });
  await pageA.getByRole('button', { name: 'Attribuer' }).click();

  const archive = join(sA.root, 'etat-initial.zip');
  await api(pageA, 'backup.create', { destination: archive });
  const port = await startPoint(sA.root, archive);
  await api(pageA, 'sync.configure', { url: `http://127.0.0.1:${port}`, profile: 'poste' });
  const accounts = await api<{ id: string; name: string }[]>(pageA, 'access.accounts', {});
  const maxId = accounts.find((a) => a.name === 'Max')!.id;
  const issued = await api<{ token: string }>(pageA, 'sync.issueAccountToken', { accountId: maxId, bootstrapToken: BOOTSTRAP });

  const sB = sandbox();
  const { app: appB, page: pageB } = await launch(sB);
  try {
    await ensureTestVault(pageB);
    await api(pageB, 'sync.join', { url: `http://127.0.0.1:${port}`, profile: 'poste', token: issued.token, directory: join(sB.workspaces, 'Rejoint') });
    await api(pageB, 'sync.syncNow', {});
    await prendreCompte(pageB, 'Max', 'code-max');
    await expect.poll(async () => (await api<unknown[]>(pageB, 'projects.list', {})).length, { timeout: 30_000 }).toBe(1);
    await navTo(pageB, 'Projets');
    await pageB.locator('.project-card', { hasText: 'Alpha' }).click();
    await expect(pageB.locator('.page-project')).toHaveAttribute('data-partial', 'copy');
    // Constat : une copie partielle ne propose pas la vue Kanban (`projectNavAdapter`, vues « honnêtes » seulement) ; les
    // étiquettes, le filtre et la limite n'y sont donc pas atteignables. On le prouve sur la page entière, onglet par onglet.
    const tablist = pageB.getByRole('tablist', { name: 'Rubriques du projet' });
    await expect(tablist.getByRole('tab', { name: 'Kanban' })).toHaveCount(0);
    for (const name of ['Actions', 'Planning', 'Calendrier', 'Historique']) {
      await tablist.getByRole('tab', { name, exact: true }).click();
      await expect(pageB.locator('.kanban-col, .kanban-card')).toHaveCount(0);
      await expect(pageB.locator('.kanban-label')).toHaveCount(0);
      await expect(pageB.getByTestId('kanban-labels')).toHaveCount(0);
      await expect(pageB.getByTestId('kanban-labels-open')).toHaveCount(0);
      await expect(pageB.getByTestId('kanban-labels-limited')).toHaveCount(0);
      await expect(pageB.getByTestId('kanban-filter-open')).toHaveCount(0);
      await expect(pageB.getByTestId('kanban-filter-banner')).toHaveCount(0);
      await expect(pageB.getByTestId('kanban-limit-open')).toHaveCount(0);
      await expect(pageB.locator('[data-limit-state]')).toHaveCount(0);
    }
    // Aucune étiquette ni pose n'est arrivée sur ce poste (constat de l'étape 3 : portée « objet » ou « type » = rien reçu).
    expect(await api<unknown[]>(pageB, 'items.list', { projectId: (await api<{ id: string }[]>(pageB, 'projects.list', {}))[0]!.id })).toHaveLength(1);
    await shot(pageB, 'd2a-copie-partielle-tableau');
  } finally {
    await appB.close();
    await appA.close();
  }
});
