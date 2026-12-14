/**
 * F1B-SIGNATURE-FICHIER (UC-42 partiel, UC-37, UC-03 partiel) — signer les fichiers du projet et ne reprendre que ceux d'une personne
 * reconnue, dans l'application assemblée, avec **deux applications Electron réelles** (Paul puis Marie : deux bacs à sable, deux profils,
 * deux espaces, **un coffre chacune**) qui règlent le même dossier. Dit : ni vrai dossier réseau, ni deux ordinateurs, ni Windows, ni
 * trousseau du système (coffre applicatif de l'essai) ; statut visé « intégré (Linux), postes simulés ».
 *
 * Parcours 1 : Paul affiche le repère de son ordinateur puis enregistre un projet ; Marie voit « Signature d'une personne que cet
 * ordinateur ne connaît pas », ne peut pas reprendre ; un fichier forgé (un octet d'en-tête changé) est « Signature fausse » ; elle
 * ouvre « Reconnaître cette personne », compare le repère à celui de Paul, annule par Échap (rien n'est reconnu, focus rendu), puis
 * clique « C'est bien cette personne » ; « Reprendre » apparaît, le focus l'y attend ; Paul donne un autre projet, Marie le rend ;
 * Paul reconnaît Marie **au clavier seul**, reprend la mise à jour, puis « Ne plus reconnaître » Marie (confirmation nommée) : un
 * nouveau fichier de Marie est « Personne que vous ne reconnaissez plus ».
 * Parcours 2 (UC-02) : une personne seule qui ne partage rien ne voit aucune personne reconnue ni aucun mot de signature.
 * Règle (leçon 4) : jamais `check()` ni `uncheck()` ; ici aucune case, des clics suivis d'une attente de l'état.
 * Écrit en une passe avec le code ; le rouge de ce parcours n'a pas été constaté séparément (voir le Journal de la fiche).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { ensureTestVault, launch, sandbox, type Sandbox } from './app';
import { tabUntilFocused } from './helpers/keyboard';

test.describe.configure({ mode: 'serial' });

const paulBox = sandbox();
const marieBox = sandbox();
const soloBox = sandbox();
const share = join(paulBox.root, 'partage');
const reserved = join(share, 'projets-partages');

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const section = (page: Page, name: string) => nav(page).getByRole('button', { name, exact: true });
const inDays = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

async function stubChoose(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, dir) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
  }, path);
}

/** Appel de l'API par le pont ; une écriture refusée pour « accord du prêt » est confirmée comme l'écran le fait (F3B). */
async function invoke<T = any>(page: Page, method: string, params: unknown = {}): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      let r = await b.invoke(m as never, p as never);
      if (!r.ok && (r.error.details as { reason?: string } | undefined)?.reason === 'lent_confirmation_required') {
        const d = r.error.details as { projectId: string; token: string };
        const c = await b.invoke('projectfile.confirmLentWrite' as never, { projectId: d.projectId, token: d.token } as never);
        if (!c.ok) throw new Error(c.error.message);
        r = await b.invoke(m as never, p as never);
      }
      if (!r.ok) throw new Error(r.error.message);
      return r.data;
    },
    [method, params] as [string, unknown],
  ) as Promise<T>;
}

const activeId = (page: Page): Promise<string> => page.evaluate("document.activeElement ? document.activeElement.id : ''") as Promise<string>;
const activeLabel = (page: Page): Promise<string> =>
  page.evaluate("document.activeElement ? ((document.activeElement.getAttribute('aria-label') || document.activeElement.textContent || '').trim()) : ''") as Promise<string>;

async function createSpace(page: Page, s: Sandbox, space: string, person: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(space);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, space));
  await page.getByLabel('Votre nom').fill(person);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(space);
  await ensureTestVault(page); // le sceau de ce poste vit dans le coffre
}

async function chooseSharedFolder(app: ElectronApplication, page: Page): Promise<void> {
  await section(page, 'Dossier des documents').click();
  const screen = page.locator('.documents-folder');
  await expect(screen.getByRole('heading', { name: 'Dossier des documents' })).toBeVisible();
  await stubChoose(app, share);
  await screen.getByRole('button', { name: 'Choisir un dossier…' }).click();
  await expect(screen.getByRole('status')).toContainText('Réglage enregistré');
}

const entriesOf = (page: Page) => page.getByRole('list', { name: 'Fichiers de projet du dossier partagé' }).getByRole('listitem');
const refresh = async (page: Page) => {
  await page.getByRole('button', { name: 'Actualiser' }).click();
};

test('Paul signe, Marie reconnaît Paul par un clic, Paul reconnaît Marie au clavier puis ne la reconnaît plus', async () => {
  test.setTimeout(420_000);
  mkdirSync(share, { recursive: true });
  const until = inDays(7);
  const paul = await launch(paulBox);
  const marie = await launch(marieBox);
  try {
    const p = paul.page;
    const m = marie.page;

    /* ------------------------------------------------------------------ Paul : repère de son ordinateur, enregistrement */
    await createSpace(p, paulBox, 'Espace de Paul', 'Paul');
    await chooseSharedFolder(paul.app, p);
    const project = await invoke(p, 'projects.create', { name: 'Déménagement', code: 'DEM', methodKey: 'builtin.simple' });
    for (const title of ['Réserver le camion', 'Emballer la cuisine']) await invoke(p, 'items.create', { projectId: project.id, typeKey: 'action', title });
    const loan = await invoke(p, 'projects.create', { name: 'Autre chantier', code: 'AUT', methodKey: 'builtin.simple' });
    await invoke(p, 'items.create', { projectId: loan.id, typeKey: 'action', title: 'Louer un garde-meuble' });
    await section(p, 'Partage de projets').click();
    // UC-02 : avant tout geste de partage, ni « Personnes reconnues » ni mot de signature.
    await expect(p.getByRole('heading', { name: 'Personnes reconnues' })).toHaveCount(0);
    await p.getByLabel('Projet à enregistrer').selectOption({ label: 'Déménagement (DEM)' });
    await p.getByRole('button', { name: 'Enregistrer le projet' }).click();
    await p.getByRole('dialog').getByRole('button', { name: 'Garder ce nom' }).click();
    await expect(p.locator('#sharing-deposit-result')).toContainText('est enregistré dans le dossier partagé');
    // Le bloc apparaît : un repère existe désormais. « Le repère de mon ordinateur » le montre.
    await expect(p.getByRole('heading', { name: 'Personnes reconnues' })).toBeVisible();
    await p.getByRole('button', { name: 'Le repère de mon ordinateur' }).click();
    const mineDialog = p.getByRole('dialog');
    await expect(mineDialog.getByRole('heading', { name: 'Le repère de mon ordinateur' })).toBeVisible();
    const paulShort = ((await mineDialog.locator('.sharing-short').textContent()) ?? '').trim();
    expect(paulShort).toMatch(/^[0-9A-F]{4} [0-9A-F]{4} [0-9A-F]{4}$/);
    await mineDialog.locator('button.btn-primary', { hasText: 'Fermer' }).click();
    await expect(mineDialog).toBeHidden();
    await expect.poll(() => activeLabel(p)).toBe('Le repère de mon ordinateur'); // focus rendu au bouton d'origine
    const files = readdirSync(reserved).filter((f) => f.endsWith('.posprojet'));
    expect(files).toHaveLength(1);

    /* ------------------------------------------------------------------ Marie : fichier d'un inconnu, fichier forgé */
    await createSpace(m, marieBox, 'Espace de Marie', 'Marie');
    await chooseSharedFolder(marie.app, m);
    // Un faux : copie du fichier de Paul dont un octet d'en-tête (la date) est changé, déposée à la main par un tiers.
    const original = readFileSync(join(reserved, files[0]!));
    const eol = original.indexOf(10);
    const header = original.subarray(0, eol).toString('utf8');
    const forged = header.replace(/"createdAt":"(\d{4})-/, (_s, y) => `"createdAt":"${Number(y) - 1}-`);
    expect(forged).not.toBe(header);
    writeFileSync(join(reserved, '20250101-faux-aaaaaaaa.posprojet'), Buffer.concat([Buffer.from(forged, 'utf8'), original.subarray(eol)]));
    await section(m, 'Partage de projets').click();
    await expect(m.getByRole('heading', { name: 'Personnes reconnues' })).toBeVisible(); // un fichier non reconnu est listé
    await expect(entriesOf(m)).toHaveCount(2);
    const fake = entriesOf(m).filter({ hasText: 'Signature fausse : ce fichier a été modifié ou n’est pas ce qu’il prétend être' });
    const real = entriesOf(m).filter({ hasText: 'Signature d’une personne que cet ordinateur ne connaît pas' });
    await expect(fake).toHaveCount(1);
    await expect(real).toHaveCount(1);
    await expect(m.getByText('Personnes reconnues', { exact: true }).first()).toBeVisible();
    await expect(m.getByText('Vous n’avez encore reconnu personne.')).toBeVisible();

    // Le faux : aucune action possible, la raison est écrite.
    await fake.getByRole('button', { name: /Voir ce que contient/ }).click();
    await expect(m.getByText('La signature de ce fichier est fausse').first()).toBeVisible();
    await expect(m.getByRole('button', { name: 'Reprendre', exact: true })).toHaveCount(0);
    await expect(m.getByRole('button', { name: 'Reconnaître cette personne' })).toHaveCount(0);
    await m.getByRole('button', { name: 'Retour à la liste' }).click();

    // Le vrai fichier d'un inconnu : visible, pas repris, pas lu.
    await real.getByRole('button', { name: /Voir ce que contient/ }).click();
    await expect.poll(() => activeId(m)).toBe('sharing-detail-title');
    await expect(m.getByRole('button', { name: 'Reprendre', exact: true })).toHaveCount(0);
    await expect(m.getByText('Les noms des auteurs sont ceux écrits dans le fichier')).toHaveCount(0); // l'aperçu du contenu n'est pas lu

    // La fenêtre : le repère est celui de Paul ; Échap annule, rien n'est reconnu, le focus revient au bouton.
    const recognizeButton = m.getByRole('button', { name: 'Reconnaître cette personne' });
    await recognizeButton.click();
    const dialog = m.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Reconnaître cette personne' })).toBeVisible();
    await expect(dialog.locator('.sharing-short')).toHaveText(paulShort);
    await expect(dialog).toContainText('Ne le demandez pas en le lisant dans le fichier');
    await expect(dialog.locator('input[type="checkbox"]')).toHaveCount(0);
    await m.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect.poll(() => activeLabel(m)).toBe('Reconnaître cette personne');
    expect(await invoke(m, 'projectfile.signers', {})).toEqual([]);

    // « C'est bien cette personne » : « Reprendre » remplace le bouton et reçoit le focus.
    await recognizeButton.click();
    await dialog.getByRole('button', { name: 'C’est bien cette personne' }).click();
    await expect(dialog).toBeHidden();
    // Un enregistrement ordinaire demande un motif : « Reprendre » reste désactivé (il ne peut pas avoir le focus), le focus va au champ du motif.
    await expect(m.getByLabel(/Pourquoi reprenez-vous ce projet/)).toBeFocused();
    await expect(m.getByRole('button', { name: 'Reprendre', exact: true })).toBeDisabled();
    await expect(m.getByText('Signé par Paul — reconnu').first()).toBeVisible();
    await expect(m.getByText('Les noms des auteurs sont ceux écrits dans le fichier')).toBeVisible();
    const signers = await invoke<any[]>(m, 'projectfile.signers', {});
    expect(signers).toHaveLength(1);
    expect(signers[0].label).toBe('Paul');
    expect(signers[0].short).toBe(paulShort);
    // Reprise (un enregistrement ordinaire n'est pas adressé à Marie : motif requis).
    await m.getByLabel(/Pourquoi reprenez-vous ce projet/).fill('Premier partage entre Paul et Marie');
    await m.getByRole('button', { name: 'Reprendre', exact: true }).click();
    await m.getByRole('dialog').getByRole('button', { name: 'Garder ce nom' }).click();
    await expect(m.locator('#sharing-create-result')).toContainText('Le projet « Déménagement » est repris sur ce poste');
    await m.getByRole('button', { name: 'Retour à la liste' }).click();
    await expect(m.getByRole('list', { name: 'Personnes reconnues par cet ordinateur' }).getByRole('listitem')).toHaveCount(1);
    await expect(m.getByRole('list', { name: 'Personnes reconnues par cet ordinateur' })).toContainText(/Paul, reconnu le \d\d\/\d\d/);

    /* ------------------------------------------------------------------ Paul donne, Marie reprend et rend */
    const gift = await invoke(p, 'projectfile.give', { projectId: loan.id, plain: true, to: 'Marie', until });
    await refresh(m);
    await entriesOf(m).filter({ hasText: 'Autre chantier' }).getByRole('button', { name: /Voir ce que contient/ }).click();
    await expect(m.getByText('Signé par Paul — reconnu').first()).toBeVisible();
    await expect(m.getByText(`Don de Paul à Marie`)).toBeVisible();
    await m.getByRole('button', { name: 'Reprendre', exact: true }).click();
    await expect(m.locator('#sharing-create-result')).toContainText('Le projet « Autre chantier » est repris sur ce poste');
    await m.getByRole('button', { name: 'Retour à la liste' }).click();
    const taken = (await invoke<any[]>(m, 'projects.list', {})).find((x) => x.name === 'Autre chantier');
    const back = await invoke(m, 'projectfile.handBack', { projectId: taken.id, plain: true });
    expect(gift.fileName).toBeTruthy();

    /* ------------------------------------------------------------------ Paul reconnaît Marie au clavier seul */
    await section(p, 'Partage de projets').click();
    await refresh(p);
    const marieEntry = entriesOf(p).filter({ hasText: 'Autre chantier' }).filter({ hasText: 'Signature d’une personne que cet ordinateur ne connaît pas' });
    await expect(marieEntry).toHaveCount(1);
    const openMarie = marieEntry.getByRole('button', { name: /Voir ce que contient/ });
    await tabUntilFocused(p, openMarie);
    await p.keyboard.press('Enter');
    await expect.poll(() => activeId(p)).toBe('sharing-detail-title');
    await expect(p.getByRole('button', { name: 'Reprendre', exact: true })).toHaveCount(0);
    const pRecognize = p.getByRole('button', { name: 'Reconnaître cette personne' });
    await tabUntilFocused(p, pRecognize);
    await p.keyboard.press('Enter');
    const pDialog = p.getByRole('dialog');
    await expect(pDialog.getByRole('heading', { name: 'Reconnaître cette personne' })).toBeVisible();
    await tabUntilFocused(p, pDialog.getByRole('button', { name: 'C’est bien cette personne' }));
    await p.keyboard.press('Enter');
    await expect(pDialog).toBeHidden();
    await expect.poll(() => activeId(p)).toBe('sharing-resume');
    await expect(p.getByText('Ce fichier met à jour le projet qui est déjà sur ce poste')).toBeVisible();
    await p.keyboard.press('Enter'); // « Reprendre » a le focus : la mise à jour se fait au clavier
    await expect(p.locator('#sharing-create-result')).toContainText('est mis à jour');
    expect(back.fileName).toBeTruthy();

    /* ------------------------------------------------------------------ Paul ne reconnaît plus Marie */
    await p.getByRole('button', { name: 'Retour à la liste' }).click();
    const rows = p.getByRole('list', { name: 'Personnes reconnues par cet ordinateur' });
    await expect(rows.getByRole('listitem')).toHaveCount(1);
    await expect(rows).toContainText(/Marie, reconnu le \d\d\/\d\d/);
    await p.getByRole('button', { name: 'Ne plus reconnaître Marie' }).click();
    const confirm = p.getByRole('dialog');
    await expect(confirm.getByRole('heading', { name: 'Ne plus reconnaître Marie ?' })).toBeVisible();
    await expect(confirm).toContainText('quelle que soit leur date');
    await confirm.getByRole('button', { name: 'Ne plus reconnaître', exact: true }).click();
    await expect(confirm).toBeHidden();
    await expect(rows.getByRole('listitem').filter({ hasText: 'Plus reconnue' })).toHaveCount(1);
    await expect.poll(() => activeId(p)).toBe('sharing-signers-mine'); // la ligne n'a plus de bouton : le focus va au bouton du repère
    expect((await invoke<any[]>(p, 'projectfile.signers', {}))[0].retiredAt).not.toBeNull();
    // Un nouveau fichier de Marie est refusé, quelle que soit sa date.
    await invoke(m, 'projectfile.deposit', { projectId: taken.id, plain: true });
    await refresh(p);
    const retired = entriesOf(p).filter({ hasText: 'Personne que vous ne reconnaissez plus' });
    await expect(retired.first()).toBeVisible();
    await retired.first().getByRole('button', { name: /Voir ce que contient/ }).click();
    await expect(p.getByText('signée par une personne que vous avez décidé de ne plus reconnaître').or(p.getByText('Ce fichier est signé par une personne que vous avez décidé de ne plus reconnaître')).first()).toBeVisible();
    await expect(p.getByRole('button', { name: 'Reprendre', exact: true })).toHaveCount(0);
    await expect(p.getByRole('button', { name: 'Reconnaître cette personne' })).toHaveCount(0);
  } finally {
    await marie.app.close();
    await paul.app.close();
  }
});

test('UC-02 : une personne seule qui ne partage rien ne voit ni personnes reconnues ni mot de signature', async () => {
  test.setTimeout(120_000);
  const solo = await launch(soloBox);
  try {
    const p = solo.page;
    await createSpace(p, soloBox, 'Espace seul', 'Solo');
    await section(p, 'Partage de projets').click();
    await expect(p.getByRole('heading', { name: 'Partage de projets', level: 1 })).toBeVisible();
    await expect(p.getByRole('heading', { name: 'Personnes reconnues' })).toHaveCount(0);
    await expect(p.getByText(/Signé par|Reconnaître cette personne|Signature d’une personne/)).toHaveCount(0);
    expect(await invoke(p, 'projectfile.signer', {})).toMatchObject({ state: 'none', fingerprint: null });
    expect(await invoke(p, 'projectfile.signers', {})).toEqual([]);
  } finally {
    await solo.app.close();
  }
});
void copyFileSync;
