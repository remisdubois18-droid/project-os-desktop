/**
 * D-547 : la feuille de secours de l'équipe dans l'application assemblée. Le premier parcours ne simule que la fenêtre du système qui choisit le dossier : deux
 * applications, un vrai dossier partagé, l'ordinateur perdu et celui qui revient. Les autres jouent chaque écran avec une partie locale simulée
 * (`helpers/equipe.ts`) ; les règles entre ordinateurs sont prouvées par `tests/integration/equipe-feuille-retour.test.ts`.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { TeamActiveView, TeamOverview, TeamRescueView } from '../../src/core/contracts/api/team';
import { ensureTestVault, launch, sandbox, shot, type Sandbox } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { DOSSIER, dernierAppel, echange, equipe, ID, installerEquipe, repondre, SERVEUR, type Reponses } from './helpers/equipe';
import { rubrique } from './helpers/espaces';
import { phrasesARevoir } from './helpers/phrases';
import { appelPont } from './helpers/pont';

const MOT_DE_PASSE = 'essai-chiffrement';
interface Poste {
  s: Sandbox;
  app: ElectronApplication;
  page: Page;
}
async function ouvrir(nom: string): Promise<Poste> {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(10_000);
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, nom));
  await page.locator('#ws-password').fill(MOT_DE_PASSE);
  await page.locator('#ws-password2').fill(MOT_DE_PASSE);
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toBeVisible();
  // La boîte d'impression du système ne s'ouvre pas en essai : ce qui s'imprimerait est relevé.
  await page.evaluate(`(() => { window.__printed = []; window.print = () => { const z = document.querySelector('[data-print-active]'); window.__printed.push(z ? z.innerText : null); }; })()`);
  return { s, app, page };
}
const fenetre = (page: Page, titre: string | RegExp) => page.getByRole('dialog', { name: titre });
const mots = async (page: Page): Promise<string[]> => {
  await expect(page.locator('[data-recovery-sheet]')).toBeVisible();
  return page.locator('[data-recovery-sheet] .recovery-words strong').allTextContents();
};
/** Recopie les trois mots demandés ; `faux` : se trompe. */
async function recopier(page: Page, feuille: readonly string[], faux = false): Promise<Locator> {
  const verifier = fenetre(page, 'Vérifiez votre feuille');
  const libelles = await verifier.locator('label').allTextContents();
  expect(libelles).toHaveLength(3);
  for (const l of libelles) {
    const n = Number(/Mot (\d+)/.exec(l)![1]);
    await verifier.locator('.form-field', { hasText: new RegExp(`^Mot ${n}\\b`) }).locator('input').fill(faux ? 'pasla' : feuille[n - 1]!);
  }
  return verifier;
}
/** Colle les mots de la feuille d'un bloc : ils se répartissent. */
async function coller(app: ElectronApplication, dans: Locator, feuille: readonly string[]): Promise<void> {
  await app.evaluate(({ clipboard }, text) => clipboard.writeText(text), feuille.map((w, i) => `${i + 1}. ${w}`).join('\n'));
  await dans.locator('[data-recovery-words] input').first().press('ControlOrMeta+v');
}

test('ordinateur perdu : la feuille imprimée fait entrer un ordinateur neuf à sa place, sur un vrai dossier partagé', async () => {
  test.setTimeout(300_000);
  const ana = await ouvrir('Ana');
  let neuf: Poste | null = null;
  try {
    const vue = (p: Poste): Promise<TeamOverview> => appelPont<TeamOverview>(p.page, 'team.overview');
    const folderPath = join(ana.s.root, 'partage');
    mkdirSync(folderPath);
    await ensureTestVault(ana.page);
    await appelPont(ana.page, 'team.create', { name: 'Projets communs', memberName: 'Ana', personId: null, deviceLabel: 'Portable', folderPath });
    await rubrique(ana.page, 'Équipe');
    const mienne = ana.page.getByTestId('team-sheet');
    await mienne.getByRole('button', { name: 'Imprimer une feuille de secours…' }).click();
    const imprimer = fenetre(ana.page, 'Imprimer une feuille de secours de l’équipe');
    await imprimer.getByLabel('Mot de passe de l’Espace de travail').fill('pas le bon');
    await imprimer.getByRole('button', { name: 'Montrer la feuille' }).click();
    await expect(imprimer).toContainText('Ce mot de passe n’ouvre pas cet Espace de travail');
    await imprimer.getByLabel('Mot de passe de l’Espace de travail').fill(MOT_DE_PASSE);
    await imprimer.getByRole('button', { name: 'Montrer la feuille' }).click();
    const feuille = await mots(ana.page);
    expect(feuille).toHaveLength(13);
    await ana.page.getByRole('button', { name: 'J’ai ma feuille' }).click();
    await (await recopier(ana.page, feuille)).getByRole('button', { name: 'Garder cette feuille' }).click();
    await expect(mienne).toContainText(/^Feuille de secours \S+, imprimée le \d\d\/\d\d\/\d{4}\./);
    // Prête une fois son contenu à l'endroit des échanges.
    await expect.poll(async () => ((await vue(ana)) as TeamActiveView).members[0]!.sheet?.ready, { timeout: 60_000 }).toBe(true);
    await expect(mienne).not.toContainText('après le prochain échange', { timeout: 15_000 });
    await ana.app.close();

    neuf = await ouvrir('Neuf');
    const { app, page } = neuf;
    await ensureTestVault(page);
    await installerEquipe(app, { 'shell.chooseDirectory': { data: folderPath } });
    await rubrique(page, 'Équipe');
    await page.getByRole('button', { name: 'J’ai une feuille de secours…' }).click();
    const revenir = fenetre(page, 'Revenir avec une feuille de secours');
    await coller(app, revenir, feuille);
    await revenir.getByLabel('Nom de cet ordinateur').fill('Poste neuf');
    await revenir.getByRole('button', { name: 'Choisir le dossier…' }).click();
    await revenir.getByRole('button', { name: 'Se servir de la feuille' }).click();
    const retour = page.getByTestId('team-rescue');
    await expect(retour).toHaveAttribute('data-step', 'choose', { timeout: 60_000 });
    await expect(retour.getByLabel(/Portable/)).toBeChecked();
    await retour.getByRole('button', { name: 'Revenir dans l’équipe' }).click();
    await expect(page.getByRole('heading', { name: 'Équipe « Projets communs »' })).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('[data-member="Ana"]')).toContainText('1 ordinateur');
    await expect(page.getByTestId('team-returns')).toContainText('Cette feuille ne sert plus : détruisez-la, puis imprimez-en une autre.');
    expect((await vue(neuf)) as TeamActiveView).toMatchObject({ admin: true, members: [{ name: 'Ana', sheet: null, devices: [{ label: 'Poste neuf', here: true }] }] });
  } finally {
    await ana.app.close().catch(() => undefined);
    await neuf?.app.close();
  }
});

/* ------------------------------------------------------------------ Écrans, partie locale simulée */

const FEUILLE = ['ardoise', 'colline', 'pinceau', 'tambour', 'rivière', 'boussole', 'citron', 'fenêtre', 'marteau', 'nuage', 'piano', 'verger', 'zèbre'];
const REPERE = 'K7MQ-2R';
const IMPRIMEE = '2026-12-22T09:00:00.000Z';
const brouillon = { words: FEUILLE, mark: REPERE, printedAt: IMPRIMEE, teamName: 'Projets communs', memberName: 'Camille Martin' };
const feuilleDe = (ready = true) => ({ id: ID.demande, mark: REPERE, printedAt: IMPRIMEE, ready });
/** Équipe où ces personnes ont une feuille de secours. */
const avecFeuilles = (feuilles: Record<string, ReturnType<typeof feuilleDe>>, plus: Partial<TeamActiveView> = {}): TeamActiveView => {
  const base = equipe(plus);
  return { ...base, members: base.members.map((m) => ({ ...m, admin: m.admin || m.name in feuilles, sheet: feuilles[m.name] ?? null })) };
};
async function simuler(reponses: Reponses): Promise<Poste> {
  const poste = await ouvrir('Bureau');
  await installerEquipe(poste.app, { 'team.exchange': { data: echange() }, ...reponses });
  await rubrique(poste.page, 'Équipe');
  return poste;
}

test('imprimer : la feuille dit tout ce qu’il faut, tient sur une page, et trois mots recopiés la gardent', async () => {
  const seul = equipe({ alone: true });
  const attend = avecFeuilles({ 'Camille Martin': feuilleDe(false) }, { alone: true });
  const { app, page } = await simuler({ 'team.overview': { data: seul }, 'team.sheetPrepare': { data: brouillon }, 'team.sheetConfirm': { refus: 'Cette feuille de secours n’est plus en attente. Recommencez, puis jetez la feuille déjà imprimée.' } });
  try {
    const risque = page.getByTestId('team-alone');
    await expect(risque).toContainText('Si cet ordinateur se perd');
    expect(await phrasesARevoir(page)).toEqual([]);
    await lisibleClairEtSombre(page, 'Équipe, sans feuille');
    await shot(page, 'feuille-01-membres-sans-feuille');
    await risque.getByRole('button', { name: 'Imprimer une feuille de secours…' }).click();
    const avant = fenetre(page, 'Imprimer une feuille de secours de l’équipe');
    await expect(avant.locator('[data-recovery-understand]')).toContainText('Ce n’est pas la clé de secours de l’Espace de travail');
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'feuille-02-avant');
    await avant.getByLabel('Mot de passe de l’Espace de travail').fill(MOT_DE_PASSE);
    await page.keyboard.press('Enter');

    const papier = page.locator('[data-recovery-sheet]');
    await expect(papier.getByRole('heading', { name: 'Feuille de secours de l’équipe' })).toBeVisible();
    expect(await dernierAppel(app, 'team.sheetPrepare')).toEqual({ password: MOT_DE_PASSE });
    expect(await phrasesARevoir(page)).toEqual([]);
    await lisibleClairEtSombre(page, 'Feuille');
    await shot(page, 'feuille-03-la-feuille');
    // Ni la sélection ni la copie n'emportent un mot.
    await page.keyboard.press('ControlOrMeta+a');
    expect(await page.evaluate<string>('String(getSelection())')).not.toContain(FEUILLE[0]!);
    await page.getByRole('button', { name: 'Imprimer la feuille…' }).click();
    const [imprime] = await page.evaluate<string[]>('window.__printed');
    for (const t of [...FEUILLE, REPERE, '22/12/2026', 'Projets communs', 'Camille Martin', DOSSIER, 'J’ai une feuille de secours…', 'détruisez-la', 'Ce n’est pas la clé de secours']) expect(imprime).toContain(t);
    expect(imprime).not.toContain(MOT_DE_PASSE);
    await page.evaluate(`document.documentElement.classList.add('pos-printing'); document.querySelector('[data-recovery-sheet]').setAttribute('data-print-active', '')`);
    const pdf = Buffer.from(await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0]!.webContents.printToPDF({ pageSize: 'A4' })).toString('base64')), 'base64');
    await page.evaluate(`document.documentElement.classList.remove('pos-printing'); document.querySelector('[data-recovery-sheet]').removeAttribute('data-print-active')`);
    expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g)).toHaveLength(1);
    mkdirSync('test-results/screens', { recursive: true });
    writeFileSync('test-results/screens/feuille-04-papier.pdf', pdf);

    // Un mot faux se dit à sa place ; un refus se lit, et rien n'est perdu.
    await page.getByRole('button', { name: 'J’ai ma feuille' }).click();
    await expect(papier).toHaveCount(0);
    const verifier = await recopier(page, FEUILLE, true);
    await verifier.getByRole('button', { name: 'Garder cette feuille' }).click();
    await expect(verifier.getByText('Ce n’est pas ce mot-là sur la feuille : relisez-le.')).toHaveCount(3);
    await recopier(page, FEUILLE);
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'feuille-05-verifier');
    await verifier.getByRole('button', { name: 'Garder cette feuille' }).click();
    await expect(verifier.getByRole('alert')).toContainText('n’est plus en attente');
    await repondre(app, { 'team.sheetConfirm': { data: attend, next: { 'team.overview': attend } } });
    await verifier.getByRole('button', { name: 'Garder cette feuille' }).click();
    await expect(page.getByText(`Feuille de secours ${REPERE} enregistrée. Gardez-la sous clé.`)).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await dernierAppel(app, 'team.sheetConfirm')).toEqual({ mark: REPERE });

    // Le risque s'écarte pour de bon quand la feuille est prête.
    await expect(risque).toContainText('dès le prochain échange');
    await expect(page.getByTestId('team-sheet')).toContainText(`Feuille de secours ${REPERE}, imprimée le 22/12/2026. Elle ne servira qu’après le prochain échange.`);
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'feuille-06-en-attente');
    await repondre(app, { 'team.overview': { data: avecFeuilles({ 'Camille Martin': feuilleDe() }, { alone: true }) } });
    await expect(risque).toHaveCount(0, { timeout: 15_000 });
  } finally {
    await app.close();
  }
});

test('la feuille montrée quand l’espace se verrouille ou que la fenêtre se ferme : aucun mot ne reste, l’ancienne vaut toujours', async () => {
  const { app, page } = await simuler({ 'team.overview': { data: avecFeuilles({ 'Camille Martin': feuilleDe() }) }, 'team.sheetPrepare': { data: brouillon } });
  try {
    const montrer = async () => {
      await page.getByRole('button', { name: 'En imprimer une autre…' }).click();
      const avant = fenetre(page, 'Imprimer une autre feuille de secours de l’équipe');
      await expect(avant).toContainText('La feuille d’avant ne servira plus');
      await avant.getByLabel('Mot de passe de l’Espace de travail').fill(MOT_DE_PASSE);
      await avant.getByRole('button', { name: 'Montrer la feuille' }).click();
      await expect(page.locator('[data-recovery-sheet]')).toBeVisible();
    };
    await montrer();
    await page.keyboard.press('Escape');
    await expect(page.getByText('Feuille non enregistrée : l’ancienne reste valable. Si vous avez imprimé la nouvelle, jetez-la.')).toBeVisible();
    expect(await page.content()).not.toContain('boussole');
    await montrer();
    await app.evaluate(({ powerMonitor }) => void powerMonitor.emit('lock-screen'));
    await expect(page.locator('[data-workspace-locked]')).toBeVisible();
    expect(await page.content()).not.toContain('boussole');
    expect(await dernierAppel(app, 'team.sheetConfirm')).toBeUndefined();
  } finally {
    await app.close();
  }
});

test('annuler sa feuille, ou celle d’un collègue ; le refus se lit dans la fenêtre', async () => {
  const deux = avecFeuilles({ 'Camille Martin': feuilleDe(), 'Nadia Leroy': { ...feuilleDe(), id: ID.invitation, mark: 'B4TR-9X' } });
  const { app, page } = await simuler({ 'team.overview': { data: deux }, 'team.sheetCancel': { refus: 'Ce mot de passe n’ouvre pas cet Espace de travail : rien n’a été changé.' } });
  try {
    const nadia = page.locator('[data-member="Nadia Leroy"]');
    await expect(nadia).toContainText('Feuille de secours imprimée le 22/12/2026');
    await expect(page.locator('[data-member="Hugo Bernard"]')).not.toContainText('Feuille de secours');
    await expect(page.getByTestId('team-sheet')).toHaveCount(1);
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'feuille-07-membres-avec-feuilles');
    await page.getByRole('button', { name: 'Gestes pour Nadia Leroy' }).click();
    await page.getByRole('menuitem', { name: 'Annuler sa feuille de secours…' }).click();
    const sienne = fenetre(page, 'Annuler la feuille de secours de Nadia Leroy ?');
    await expect(sienne.getByRole('button', { name: 'Annuler la feuille' })).toBeDisabled();
    await sienne.getByLabel('Mot de passe de l’Espace de travail').fill('pas le bon');
    await sienne.getByRole('button', { name: 'Annuler la feuille' }).click();
    await expect(sienne.getByRole('alert')).toContainText('Ce mot de passe n’ouvre pas cet Espace de travail');
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'feuille-08-annuler-collegue');
    const reste = avecFeuilles({ 'Camille Martin': feuilleDe() });
    await repondre(app, { 'team.sheetCancel': { data: reste, next: { 'team.overview': reste } } });
    await sienne.getByLabel('Mot de passe de l’Espace de travail').fill(MOT_DE_PASSE);
    await sienne.getByRole('button', { name: 'Annuler la feuille' }).click();
    await expect(sienne).toHaveCount(0);
    expect(await dernierAppel(app, 'team.sheetCancel')).toEqual({ sheetId: ID.invitation, password: MOT_DE_PASSE });
    await expect(nadia).not.toContainText('Feuille de secours');

    await repondre(app, { 'team.sheetCancel': { data: equipe(), next: { 'team.overview': equipe() } } });
    await page.getByRole('button', { name: 'Annuler cette feuille…' }).click();
    const mienne = fenetre(page, 'Annuler votre feuille de secours ?');
    await expect(mienne).toContainText('détruisez le papier');
    await mienne.getByLabel('Mot de passe de l’Espace de travail').fill(MOT_DE_PASSE);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('team-sheet').getByRole('button', { name: 'Imprimer une feuille de secours…' })).toBeVisible();
    expect(await dernierAppel(app, 'team.sheetCancel')).toEqual({ sheetId: ID.demande, password: MOT_DE_PASSE });

    // Sans être administrateur, ou tant que cet ordinateur reste à relier : rien à imprimer.
    for (const plus of [{ admin: false }, { relink: 'missing' }] as const) {
      await repondre(app, { 'team.overview': { data: avecFeuilles({ 'Nadia Leroy': feuilleDe() }, plus) } });
      await expect(page.getByTestId('team-sheet')).toHaveCount(0, { timeout: 15_000 });
      await expect(nadia).not.toContainText('Feuille de secours');
    }
  } finally {
    await app.close();
  }
});

test('équipe sur un serveur, espace sans mot de passe : la feuille laisse une ligne à remplir, et rien n’est demandé', async () => {
  const { app, page } = await simuler({ 'team.overview': { data: equipe() }, 'team.exchange': { data: echange({ place: { kind: 'server', address: SERVEUR } }) }, 'workspace.keyStatus': { data: { passwordSet: false, remembered: true, protection: 'os' } }, 'team.sheetPrepare': { data: brouillon } });
  try {
    await page.getByRole('button', { name: 'Imprimer une feuille de secours…' }).click();
    const avant = fenetre(page, 'Imprimer une feuille de secours de l’équipe');
    await expect(avant.locator('input')).toHaveCount(0);
    await expect(avant.getByRole('button', { name: 'Montrer la feuille' })).toBeFocused();
    await page.keyboard.press('Enter');
    const papier = page.locator('[data-recovery-sheet]');
    await expect(papier).toContainText('Il faut aussi l’adresse du serveur de l’équipe.');
    await expect(papier).not.toContainText('serveur-equipe');
    expect(await dernierAppel(app, 'team.sheetPrepare')).toEqual({});
    expect(await phrasesARevoir(page)).toEqual([]);
    await papier.locator('.team-sheet-blank').scrollIntoViewIfNeeded();
    await shot(page, 'feuille-09-serveur');
  } finally {
    await app.close();
  }
});

const retour = { kind: 'rescue', teamName: 'Projets communs', memberName: 'Camille Martin', deviceLabel: 'Ordinateur neuf', printedAt: IMPRIMEE } as const;
const ilYa = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const bureau = { id: ID.poste, label: 'Ordinateur du bureau', lastSeenAt: ilYa(3000) };
const portable = { id: ID.portable, label: 'Portable', lastSeenAt: null };
const manque = { id: ID.posteNadia, memberName: 'Nadia Leroy', deviceLabel: 'Ordinateur de Nadia' };

test('s’en servir : mots recopiés, puis lecture, ordinateurs perdus, et retour fait', async () => {
  const lit: TeamRescueView = { ...retour, step: 'reading' };
  const { app, page } = await simuler({ 'team.overview': { data: { kind: 'none' } }, 'shell.chooseDirectory': { data: DOSSIER }, 'team.checkPlace': { data: { state: 'empty', message: null } }, 'team.sheetUse': { refus: 'Aucune équipe ne connaît cette feuille à cet endroit.' }, 'team.cancelJoin': { data: { kind: 'none' }, next: { 'team.overview': { kind: 'none' } } } });
  const vu = (vue: TeamRescueView) => repondre(app, { 'team.overview': { data: vue } });
  try {
    await expect(page.getByRole('button', { name: 'J’ai une feuille de secours…' })).toBeVisible();
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'feuille-10-depart');
    await page.getByRole('button', { name: 'J’ai une feuille de secours…' }).click();
    const revenir = fenetre(page, 'Revenir avec une feuille de secours');
    await expect(revenir.getByLabel('Mot 1', { exact: true })).toBeFocused();
    await expect(revenir.getByRole('button', { name: 'Se servir de la feuille' })).toBeDisabled();
    await coller(app, revenir, FEUILLE);
    await expect(revenir.getByLabel('Mot 13', { exact: true })).toHaveValue('zèbre');
    await revenir.getByLabel('Nom de cet ordinateur').fill('Ordinateur neuf');
    // Un dossier sans équipe se dit avec les mots de ce geste, pas ceux d'une invitation.
    await revenir.getByRole('button', { name: 'Choisir le dossier…' }).click();
    await expect(revenir.getByRole('alert')).toContainText('Aucune équipe dans ce dossier. Vérifiez son emplacement avec un collègue.');
    await expect(revenir).not.toContainText('invité');
    await repondre(app, { 'team.checkPlace': { data: { state: 'team', message: null } } });
    await revenir.getByRole('button', { name: 'Choisir le dossier…' }).click();
    // « La touche Espace » : celle du clavier.
    expect((await phrasesARevoir(page)).filter((p) => !p.includes('La touche Espace'))).toEqual([]);
    await lisibleClairEtSombre(page, 'S’en servir');
    await shot(page, 'feuille-11-sen-servir');
    await revenir.getByRole('button', { name: 'Se servir de la feuille' }).click();
    await expect(revenir.getByRole('alert')).toContainText('Aucune équipe ne connaît cette feuille à cet endroit.');
    await expect(revenir.getByLabel('Mot 13', { exact: true })).toHaveValue('zèbre');
    await repondre(app, { 'team.sheetUse': { data: lit, next: { 'team.overview': lit } } });
    await revenir.getByRole('button', { name: 'Se servir de la feuille' }).click();
    expect(await dernierAppel(app, 'team.sheetUse')).toEqual({ passphrase: FEUILLE.join(' '), deviceLabel: 'Ordinateur neuf', folderPath: DOSSIER });

    const etat = page.getByTestId('team-rescue');
    await expect(etat).toContainText('Lecture de l’équipe…');
    await expect(page.getByTestId('team-exchange')).toHaveCount(0);
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'feuille-12-lecture');
    // Une panne d'échange se dit là aussi.
    await repondre(app, { 'team.exchange': { data: echange({ lastOkAt: null, problem: { kind: 'unreachable', message: 'Le dossier ne répond pas.', since: ilYa(1) } }) } });
    await expect(page.getByTestId('team-exchange')).toContainText('Dossier de l’équipe injoignable', { timeout: 15_000 });
    await shot(page, 'feuille-13-lecture-panne');
    await repondre(app, { 'team.exchange': { data: echange() } });

    // Deux ordinateurs : rien n'est coché d'office, et n'en cocher aucun est permis.
    await vu({ ...retour, step: 'choose', devices: [bureau, portable], gaps: [] });
    await expect(etat.getByRole('heading', { name: 'Quels ordinateurs avez-vous perdus ?' })).toBeVisible({ timeout: 15_000 });
    await expect(etat).toContainText('Aucun n’est coché : ils restent tous dans l’équipe.');
    await expect(etat.getByRole('button', { name: 'Revenir dans l’équipe' })).toBeEnabled();
    await etat.getByLabel(/Ordinateur du bureau/).check();
    await expect(etat).toContainText('L’ordinateur coché sort de l’équipe. Ce qu’il n’avait pas encore envoyé est perdu.');
    // La page se relit seule sans défaire le choix.
    await vu({ ...retour, step: 'choose', devices: [bureau, { ...portable, label: 'Portable relu' }], gaps: [] });
    await expect(etat.getByLabel(/Portable relu/)).toBeVisible({ timeout: 15_000 });
    await expect(etat.getByLabel(/Ordinateur du bureau/)).toBeChecked();
    expect(await phrasesARevoir(page)).toEqual([]);
    await lisibleClairEtSombre(page, 'Ordinateurs perdus');
    await shot(page, 'feuille-14-choisir');
    await page.evaluate(`document.documentElement.setAttribute('data-theme', 'dark')`);
    await shot(page, 'feuille-14-choisir-sombre');
    await page.evaluate(`document.documentElement.setAttribute('data-theme', 'light')`);

    // Renoncer se confirme, et rend la page d'avant.
    await etat.getByRole('button', { name: 'Renoncer…' }).click();
    await expect(fenetre(page, 'Renoncer à ce retour ?')).toContainText('Votre feuille de secours pourra encore servir.');
    await fenetre(page, 'Renoncer à ce retour ?').getByRole('button', { name: 'Continuer' }).click();
    const fini: TeamRescueView = { ...retour, step: 'finishing', signed: true };
    await repondre(app, { 'team.sheetFinish': { data: fini, next: { 'team.overview': fini } } });
    await etat.getByRole('button', { name: 'Revenir dans l’équipe' }).click();
    await expect(etat).toContainText('Cet ordinateur reprend votre place');
    expect(await dernierAppel(app, 'team.sheetFinish')).toEqual({ lost: [ID.poste], anyway: false });
    await expect(etat.getByRole('button')).toHaveCount(0);
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'feuille-15-en-route');

    const revenue = equipe({ returns: [{ deviceId: ID.demande, waiting: false, memberName: 'Camille Martin', deviceLabel: 'Ordinateur du bureau', at: ilYa(1), here: true }], projects: [{ id: ID.lecture, name: 'Projet pas encore reçu', here: false, ownerNames: ['Camille Martin'], holderIds: [], memberCount: 2, ownerIds: [], canManage: false, canNameOwners: false, access: [] }] });
    await repondre(app, { 'team.overview': { data: revenue } });
    await expect(page.getByTestId('team-returns')).toContainText('Cette feuille ne sert plus : détruisez-la, puis imprimez-en une autre.', { timeout: 15_000 });
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'feuille-16-revenu');
  } finally {
    await app.close();
  }
});

test('des envois manquent : attendre le collègue qui les a, ou continuer sans lui après avoir lu le risque', async () => {
  const { app, page } = await simuler({ 'team.overview': { data: { ...retour, step: 'choose', devices: [bureau], gaps: [{ id: ID.poste, memberName: 'Camille Martin', deviceLabel: bureau.label }, manque] } }, 'team.sheetFinish': { data: { ...retour, step: 'finishing', signed: true }, next: { 'team.overview': { ...retour, step: 'finishing', signed: true } } } });
  try {
    const etat = page.getByTestId('team-rescue');
    await expect(etat.getByLabel(/Ordinateur du bureau/)).toBeChecked();
    const attente = page.getByTestId('team-rescue-gaps');
    // L'ordinateur dit perdu ne s'attend pas ; gardé, il compte.
    await expect(attente.locator('li')).toHaveText(['L’ordinateur « Ordinateur de Nadia » de Nadia Leroy a des envois qui manquent encore ici.']);
    await expect(etat.getByRole('button', { name: 'Revenir dans l’équipe' })).toBeDisabled();
    await lisibleClairEtSombre(page, 'Attendre un collègue');
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'feuille-17-attendre');
    await etat.getByLabel(/Ordinateur du bureau/).uncheck();
    await expect(attente.locator('li').first()).toHaveText('Votre ordinateur « Ordinateur du bureau » a des envois qui manquent encore ici.');
    await etat.getByLabel(/Ordinateur du bureau/).check();
    await etat.getByRole('button', { name: 'Continuer sans attendre…' }).click();
    const sans = fenetre(page, 'Continuer sans attendre ?');
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'feuille-18-sans-attendre');
    await sans.getByRole('button', { name: 'Attendre', exact: true }).click();
    expect(await dernierAppel(app, 'team.sheetFinish')).toBeUndefined();
    await etat.getByRole('button', { name: 'Continuer sans attendre…' }).click();
    await sans.getByRole('button', { name: 'Continuer sans attendre' }).click();
    await expect(etat).toHaveAttribute('data-step', 'finishing');
    expect(await dernierAppel(app, 'team.sheetFinish')).toEqual({ lost: [ID.poste], anyway: true });

    // Le collègue a ouvert Project OS : un échange suffit, et plus rien n'est à attendre.
    const choix = { ...retour, step: 'choose' as const, devices: [bureau], gaps: [manque] };
    await repondre(app, { 'team.overview': { data: choix }, 'team.exchangeNow': { data: echange(), next: { 'team.overview': { ...choix, gaps: [] } } } });
    await attente.getByRole('button', { name: 'Échanger maintenant' }).click({ timeout: 15_000 });
    await expect(attente).toHaveCount(0);
    await expect(etat.getByRole('button', { name: 'Revenir dans l’équipe' })).toBeEnabled();
  } finally {
    await app.close();
  }
});

test('une feuille qui ne sert plus dit pourquoi, et la suite', async () => {
  const { app, page } = await simuler({ 'team.overview': { data: { ...retour, step: 'spent', why: 'used' } }, 'team.cancelJoin': { data: { kind: 'none' }, next: { 'team.overview': { kind: 'none' } } } });
  try {
    const etat = page.getByTestId('team-rescue');
    const attendu = {
      used: ['Cette feuille de secours a déjà servi', 'demandez un code à un administrateur', 'prévenez tout de suite un administrateur'],
      cancelled: ['Cette feuille de secours a été annulée', 'Si vous en avez imprimé une plus récente'],
      removed: ['Vous ne faites plus partie de cette équipe', 'demandez une invitation'],
      twice: ['a servi sur deux ordinateurs', 'demandez un code à un administrateur'],
      unknown: ['L’équipe ne connaît pas cette feuille', 'Vérifiez-le avec un collègue'],
      crossed: ['Un administrateur doit trancher', 'Ensuite, cet ordinateur entrera tout seul.'],
    } as const;
    for (const [why, textes] of Object.entries(attendu)) {
      await repondre(app, { 'team.overview': { data: { ...retour, step: 'spent', why: why as keyof typeof attendu } } });
      for (const t of textes) await expect(etat).toContainText(t, { timeout: 15_000 });
      expect(await phrasesARevoir(page)).toEqual([]);
      await expect(etat.getByRole('button')).toHaveText([why === 'crossed' ? 'Renoncer…' : 'Recommencer']);
      await shot(page, `feuille-19-${why}`);
    }
    // En attendant qu'un administrateur tranche, renoncer se confirme : sa réponse ne servirait plus.
    await etat.getByRole('button', { name: 'Renoncer…' }).click();
    await fenetre(page, 'Renoncer à ce retour ?').getByRole('button', { name: 'Continuer' }).click();
    expect(await dernierAppel(app, 'team.cancelJoin')).toBeUndefined();
    await repondre(app, { 'team.overview': { data: { ...retour, step: 'spent', why: 'used' } } });
    await etat.getByRole('button', { name: 'Recommencer' }).click({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Créer une équipe…' })).toBeVisible();
  } finally {
    await app.close();
  }
});

test('les administrateurs voient un retour ; à départager, la feuille désigne l’ordinateur neuf ; à relier, la feuille est proposée', async () => {
  const at = '2026-12-24T09:05:00.000Z';
  const conflicts = [{ memberId: ID.hugo, memberName: 'Hugo Bernard', devices: [{ id: ID.posteHugo, label: 'Ordinateur de Hugo', isSheet: false }, { id: ID.demande, label: 'Feuille de secours DD8R-7J', isSheet: true }] }];
  const { app, page } = await simuler({ 'team.overview': { data: equipe({ conflicts, returns: [{ deviceId: ID.invitation, waiting: true, memberName: 'Nadia Leroy', deviceLabel: 'Ordinateur de Nadia', at, here: false }, { deviceId: ID.demande, waiting: false, memberName: 'Inès Petit', deviceLabel: 'Poste', at, here: false }] }) } });
  try {
    const retours = page.getByTestId('team-returns');
    await expect(retours).toContainText(/Un ordinateur de Nadia Leroy est entré avec sa feuille de secours, le 24\/12\/2026 \d\d:05 \(«\sOrdinateur de Nadia\s»\)\./);
    await expect(retours).toContainText('Un ordinateur d’Inès Petit est entré');
    await expect(retours).toContainText('Si la personne n’y est pour rien, retirez tout de suite cet ordinateur');
    await expect(page.locator('[data-conflict]')).toContainText('Quelqu’un s’est servi de « Feuille de secours DD8R-7J », déjà annulée.');
    expect(await phrasesARevoir(page)).toEqual([]);
    await lisibleClairEtSombre(page, 'Retours');
    await shot(page, 'feuille-20-retours');
    await expect(retours).toContainText('Appelez la personne avant de répondre.');
    await repondre(app, { 'team.knowReturn': { data: equipe({ conflicts }) } });
    await retours.getByRole('button', { name: 'C’est bien cette personne' }).first().click();
    await expect.poll(() => dernierAppel(app, 'team.knowReturn')).toEqual({ deviceId: ID.invitation });
    await page.evaluate(`document.documentElement.setAttribute('data-theme', 'dark')`);
    await shot(page, 'feuille-20-retours-sombre');
    await page.evaluate(`document.documentElement.setAttribute('data-theme', 'light')`);

    await repondre(app, { 'team.overview': { data: equipe({ relink: 'missing' }) }, 'team.exchange': { data: echange({ place: null }) } });
    const relier = page.getByTestId('team-relink');
    await expect(relier).toContainText('servez-vous de votre feuille de secours', { timeout: 15_000 });
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'feuille-21-relier');
    await relier.getByRole('button', { name: 'J’ai une feuille de secours…' }).click();
    await expect(fenetre(page, 'Revenir avec une feuille de secours')).toBeVisible();
  } finally {
    await app.close();
  }
});
