/**
 * Recette du mode équipe (docs/qualite/RECETTE_EQUIPE.md) jouée par trois applications sur un vrai partage réseau, faute de deux vrais ordinateurs : Ana et
 * Bo par deux noms du même serveur, Cléo à travers le relais qui coupe (tests/reseau/). L'entrée dans l'équipe, le partage d'un projet et le retrait se
 * font à l'écran ; le travail passe par les demandes que l'écran envoie. Joué par la recette Windows, sur l'application installée.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { TeamActiveView, TeamExchangeView, TeamOverview, TeamProjectView } from '../../src/core/contracts/api/team';
import type { TeamReviewView } from '../../src/core/contracts/api/team-review';
import type { Item } from '../../src/core/contracts/entities';
import { arretBrutal, ensureTestVault, launch, sandbox, shot, type Sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { appelPont } from './helpers/pont';

const { POS_RESEAU_A: PAR_ANA, POS_RESEAU_B: PAR_BO, POS_RESEAU_RELAYE: PAR_CLEO, POS_RESEAU_SERVEUR: SERVEUR, POS_RESEAU_COMMANDE: RELAIS } = process.env;
const MOT_DE_PASSE = 'essai-chiffrement';
const PROJET = 'Refonte du portail';
const MINUTE = 60_000;

interface Ordinateur {
  nom: string;
  /** Le dossier de l'équipe, sous l'adresse de cet ordinateur. */
  dossier: string;
  s: Sandbox;
  app: ElectronApplication;
  page: Page;
}
const menu = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
const fenetre = (page: Page, titre: string | RegExp) => page.getByRole('dialog', { name: titre });

async function ouvrir(nom: string, dossier: string): Promise<Ordinateur> {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(20_000);
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, nom));
  await page.locator('#ws-password').fill(MOT_DE_PASSE);
  await page.locator('#ws-password2').fill(MOT_DE_PASSE);
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(menu(page)).toBeVisible();
  await ensureTestVault(page);
  await repondreDossier(app, dossier);
  return { nom, dossier, s, app, page };
}
/** La fenêtre du système rend le dossier de l'équipe : l'accès donné est alors celui du produit, pour ce geste. */
const repondreDossier = (app: ElectronApplication, dossier: string) =>
  app.evaluate(({ dialog }, choisi) => void Object.assign(dialog, { showOpenDialog: async () => ({ canceled: false, filePaths: [choisi] }) }), dossier);

async function rouvrir(o: Ordinateur): Promise<void> {
  Object.assign(o, await launch(o.s));
  o.page.setDefaultTimeout(20_000);
  const motDePasse = o.page.locator('input[type="password"]').first();
  await expect(menu(o.page).or(motDePasse).first()).toBeVisible({ timeout: 30_000 });
  if (await motDePasse.isVisible()) {
    await motDePasse.fill(MOT_DE_PASSE);
    await motDePasse.press('Enter');
    await expect(menu(o.page)).toBeVisible({ timeout: 30_000 });
  }
  await ensureTestVault(o.page);
}

const vue = (o: Ordinateur) => appelPont<TeamOverview>(o.page, 'team.overview');
const active = async (o: Ordinateur) => (await vue(o)) as TeamActiveView;
const echanger = (o: Ordinateur) => appelPont<TeamExchangeView>(o.page, 'team.exchangeNow');
const fiches = (o: Ordinateur, projectId: string) => appelPont<Item[]>(o.page, 'items.list', { projectId });
const titres = async (o: Ordinateur, projectId: string) => (await fiches(o, projectId)).map((i) => i.title).sort();
const creer = (o: Ordinateur, projectId: string, title: string) => appelPont<Item>(o.page, 'items.create', { projectId, typeKey: 'action', title });
async function changer(o: Ordinateur, id: string, quoi: { title?: string; fields?: Record<string, unknown> }): Promise<void> {
  const { rev } = await appelPont<Item>(o.page, 'items.get', { id });
  await appelPont(o.page, 'items.update', { id, rev, ...quoi });
}
/** Chacun échange, jusqu'à ce que tous disent la même chose. */
async function tousPareils<T>(ordinateurs: Ordinateur[], lire: (o: Ordinateur) => Promise<T>, attendu?: T): Promise<void> {
  await expect(async () => {
    for (const o of ordinateurs) await echanger(o);
    const lus = await Promise.all(ordinateurs.map(lire));
    for (const [i, lu] of lus.entries()) expect<unknown>(lu, ordinateurs[i]!.nom).toEqual(attendu ?? lus[0]);
  }).toPass({ timeout: 3 * MINUTE, intervals: [1_000] });
}
const relais = async (commande: 'ouvert' | 'ferme' | 'muet') => expect(((await (await fetch(`${RELAIS}/${commande}`)).json()) as { mode: string }).mode).toBe(commande);

/** Ana invite, la personne demande avec son code, et Ana la fait entrer après avoir comparé les mots. */
async function faireEntrer(ana: Ordinateur, o: Ordinateur): Promise<void> {
  await appelPont(ana.page, 'people.add', { name: o.nom });
  await ana.page.getByRole('button', { name: 'Inviter une personne…' }).click();
  const inviter = fenetre(ana.page, 'Inviter une personne');
  await inviter.locator('[data-person-picker]').selectOption(o.nom);
  await inviter.getByRole('button', { name: 'Obtenir le code' }).click();
  const donne = fenetre(ana.page, `Code pour ${o.nom}`);
  const code = (await donne.getByTestId('team-code').innerText()).trim();
  await donne.getByRole('button', { name: 'J’ai donné le code' }).click();

  await rubrique(o.page, 'Équipe');
  await o.page.getByRole('button', { name: 'J’ai reçu un code…' }).click();
  const entrer = fenetre(o.page, 'Rejoindre une équipe');
  await entrer.getByLabel('Code reçu').fill(code);
  await entrer.getByLabel('Nom de cet ordinateur').fill(`Ordinateur de ${o.nom}`);
  await entrer.getByRole('button', { name: 'Choisir le dossier…' }).click();
  await expect(entrer.getByTestId('team-place')).toContainText(o.dossier);
  await entrer.getByRole('button', { name: 'Demander à entrer' }).click();

  const demande = ana.page.locator(`[data-request="${o.nom}"]`);
  await expect(demande).toBeVisible({ timeout: 2 * MINUTE });
  const mots = o.page.getByTestId('team-control-word');
  await expect(mots).toBeVisible({ timeout: 2 * MINUTE });
  await expect(demande).toContainText((await mots.innerText()).trim());
  await ana.page.getByRole('button', { name: `Faire entrer ${o.nom}` }).click();
  await fenetre(ana.page, 'Les mots sont-ils les mêmes ?').getByRole('button', { name: 'Oui, faire entrer' }).click();
  await expect(o.page.getByRole('heading', { name: 'Équipe « Projets communs »' })).toBeVisible({ timeout: 2 * MINUTE });
}

test('recette de l’équipe à trois, sur un partage réseau qui se coupe', async () => {
  test.skip(!PAR_ANA || !PAR_BO || !PAR_CLEO || !SERVEUR || !RELAIS, 'Il faut un partage réseau et son relais (tests/reseau/preparer-windows.ps1).');
  test.setTimeout(25 * MINUTE);
  const nom = `equipe-${randomUUID().slice(0, 8)}`;
  const surLeServeur = join(SERVEUR!, nom);
  mkdirSync(surLeServeur);
  const ouverts: Ordinateur[] = [];
  try {
    for (const [qui, adresse] of [['Ana', PAR_ANA!], ['Bo', PAR_BO!], ['Cléo', PAR_CLEO!]] as const) ouverts.push(await ouvrir(qui, join(adresse, nom)));
    const [ana, bo, cleo] = ouverts as [Ordinateur, Ordinateur, Ordinateur];
    const tous = [ana, bo, cleo];

    await test.step('étapes 1 à 3 : l’équipe se forme', async () => {
      await rubrique(ana.page, 'Équipe');
      await ana.page.getByRole('button', { name: 'Créer une équipe…' }).click();
      const nouvelle = fenetre(ana.page, 'Créer une équipe');
      await nouvelle.getByLabel('Nom de l’équipe').fill('Projets communs');
      await nouvelle.getByLabel('Votre nom dans l’équipe').fill('Ana');
      await nouvelle.getByRole('button', { name: 'Choisir le dossier…' }).click();
      await expect(nouvelle.getByTestId('team-place')).toContainText(ana.dossier);
      await nouvelle.getByRole('button', { name: 'Créer l’équipe' }).click();
      await expect(ana.page.getByTestId('team-exchange')).toContainText('Tout est à jour', { timeout: MINUTE });
      for (const o of [bo, cleo]) await faireEntrer(ana, o);
    });

    const projet = (await appelPont<{ id: string }>(ana.page, 'projects.create', { name: PROJET, methodKey: 'builtin.simple', fields: {} })).id;
    const [cahier] = [await creer(ana, projet, 'Écrire le cahier des charges'), await creer(ana, projet, 'Choisir l’hébergeur'), await creer(ana, projet, 'Former les équipes')];
    await test.step('étape 4 : le projet est partagé, et arrive chez les autres', async () => {
      await rubrique(ana.page, 'Projets');
      await rubrique(ana.page, 'Équipe');
      await ana.page.getByRole('tab', { name: 'Projets partagés' }).click();
      await ana.page.getByRole('button', { name: 'Partager un projet…' }).click();
      const partager = fenetre(ana.page, 'Partager un projet');
      await partager.getByLabel('Projet').selectOption(PROJET);
      for (const o of [bo, cleo]) await partager.getByLabel(`Accès de ${o.nom}`).selectOption('Modification');
      await partager.getByRole('button', { name: 'Partager ce projet' }).click();
      for (const o of [bo, cleo]) {
        await o.page.getByRole('tab', { name: 'Projets partagés' }).click();
        await o.page.locator('[data-shared-project]').getByRole('button', { name: PROJET, exact: true }).click({ timeout: 2 * MINUTE });
        await expect(o.page.getByRole('heading', { name: PROJET })).toBeVisible();
      }
      await tousPareils(tous, (o) => titres(o, projet), ['Choisir l’hébergeur', 'Former les équipes', 'Écrire le cahier des charges']);
    });

    await test.step('étape 5 : deux champs changés en même temps, les deux restent', async () => {
      await Promise.all([changer(ana, cahier!.id, { fields: { priorite: 'haute' } }), changer(bo, cahier!.id, { fields: { echeance: '2027-01-29' } })]);
      await tousPareils(tous, async (o) => {
        const { fields } = await appelPont<Item>(o.page, 'items.get', { id: cahier!.id });
        return [fields.priorite, fields.echeance];
      }, ['haute', '2027-01-29']);
    });

    await test.step('étape 6 : le même titre changé en même temps, un seul reste et l’autre se retrouve', async () => {
      await Promise.all([changer(ana, cahier!.id, { title: 'Cahier des charges, par Ana' }), changer(bo, cahier!.id, { title: 'Cahier des charges, par Bo' })]);
      await tousPareils(tous, (o) => titres(o, projet));
      const garde = (await appelPont<Item>(ana.page, 'items.get', { id: cahier!.id })).title;
      expect(garde).toMatch(/^Cahier des charges, par (Ana|Bo)$/);
      await expect(async () => {
        const { entries } = await appelPont<TeamReviewView>(ana.page, 'team.review', {});
        const titre = entries.find((e) => e.kind === 'value' && e.itemId === cahier!.id);
        expect([titre?.shown?.text, ...(titre?.others ?? []).map((v) => v.text)].sort()).toEqual(['Cahier des charges, par Ana', 'Cahier des charges, par Bo']);
      }).toPass({ timeout: MINUTE });
    });

    for (const [coupure, commande] of [['franche', 'ferme'], ['muette', 'muet']] as const) {
      await test.step(`étapes 7 et 8 : coupure ${coupure}, Cléo continue, puis tout repart`, async () => {
        await relais(commande);
        await creer(cleo, projet, `Hors réseau, coupure ${coupure}`);
        await creer(ana, projet, `Pendant la coupure ${coupure}`);
        // Pendant que l'échange attend le partage, l'écran répond toujours.
        let attend = true;
        let plusLente = 0;
        const passage = echanger(cleo).finally(() => (attend = false));
        await expect.poll(async () => {
          const debut = Date.now();
          await fiches(cleo, projet);
          plusLente = Math.max(plusLente, Date.now() - debut);
          return attend;
        }, { timeout: 3 * MINUTE, intervals: [250] }).toBe(false);
        await passage;
        expect(plusLente, 'la lecture la plus lente pendant la coupure (ms)').toBeLessThan(3_000);
        await rubrique(cleo.page, 'Équipe');
        await expect(cleo.page.getByTestId('team-exchange')).toContainText('Dossier de l’équipe injoignable', { timeout: 3 * MINUTE });
        await expect(cleo.page.getByTestId('team-exchange')).toContainText('à envoyer');
        await shot(cleo.page, `equipe-partage-coupure-${coupure}`, { hideNotifications: true });
        expect(await titres(ana, projet)).not.toContain(`Hors réseau, coupure ${coupure}`);
        await relais('ouvert');
        await tousPareils(tous, (o) => titres(o, projet));
        for (const o of tous) for (const t of [`Hors réseau, coupure ${coupure}`, `Pendant la coupure ${coupure}`]) expect((await titres(o, projet)).filter((x) => x === t), o.nom).toHaveLength(1);
        await expect(cleo.page.getByTestId('team-exchange')).toContainText('Tout est à jour', { timeout: 2 * MINUTE });
      });
    }

    await test.step('étape 9 : arrêt net juste après une saisie', async () => {
      await creer(bo, projet, 'Juste avant l’arrêt');
      await arretBrutal(bo.app);
      await rouvrir(bo);
      await repondreDossier(bo.app, bo.dossier);
      await tousPareils(tous, (o) => titres(o, projet));
      for (const o of tous) expect((await titres(o, projet)).filter((t) => t === 'Juste avant l’arrêt'), o.nom).toHaveLength(1);
    });

    await test.step('étapes 11 et 12 : Bo passe en Lecture, puis retrouve la Modification', async () => {
      const equipe = await active(ana);
      const deBo = equipe.members.find((m) => m.name === 'Bo')!.id;
      const profil = (nomDuProfil: string) => ({ kind: 'profile', profileId: equipe.profiles.find((p) => p.name === nomDuProfil)!.id });
      const droitDeBo = async (o: Ordinateur) => (await appelPont<TeamProjectView>(o.page, 'team.project', { projectId: projet })).access.find((a) => a.memberId === deBo)?.access;
      await appelPont(ana.page, 'team.setAccess', { projectId: projet, memberId: deBo, access: profil('Lecture') });
      await tousPareils(tous, droitDeBo, profil('Lecture') as never);
      await expect(creer(bo, projet, 'Interdit à Bo')).rejects.toThrow(/items\.create/);
      await appelPont(ana.page, 'team.setAccess', { projectId: projet, memberId: deBo, access: profil('Modification') });
      await tousPareils(tous, droitDeBo, profil('Modification') as never);
      await creer(bo, projet, 'De nouveau permis');
      await tousPareils(tous, (o) => titres(o, projet));
      expect(await titres(ana, projet)).toContain('De nouveau permis');
      expect(await titres(ana, projet)).not.toContain('Interdit à Bo');
    });

    await test.step('étape 13 : rien de lisible sur le partage', async () => {
      const ecrits = readdirSync(surLeServeur, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));
      const octets = Buffer.concat(ecrits.map((f) => readFileSync(f)));
      expect(octets.length).toBeGreaterThan(5_000);
      for (const mot of [PROJET, 'ahier des charges', 'Projets communs', 'Juste avant', 'Cléo']) {
        for (const encodage of ['utf8', 'utf16le'] as const) expect(octets.includes(Buffer.from(mot, encodage)), mot).toBe(false);
        expect(ecrits.some((f) => f.slice(surLeServeur.length).includes(mot)), mot).toBe(false);
      }
    });

    await test.step('étape 14 : Bo est retiré, et ne reçoit plus rien', async () => {
      await rubrique(ana.page, 'Équipe');
      await ana.page.getByRole('tab', { name: /^Membres/ }).click();
      await ana.page.getByRole('button', { name: 'Gestes pour Bo' }).click();
      await ana.page.getByRole('menuitem', { name: 'Retirer de l’équipe…' }).click();
      await fenetre(ana.page, 'Retirer Bo de l’équipe ?').getByRole('button', { name: 'Retirer de l’équipe' }).click();
      await expect(ana.page.locator('[data-member="Bo"]')).toHaveCount(0);
      await creer(ana, projet, 'Après le retrait');
      await tousPareils([ana, cleo], (o) => titres(o, projet));
      await expect(async () => {
        await echanger(bo);
        expect((await vue(bo)).kind).toBe('removed');
      }).toPass({ timeout: 2 * MINUTE });
      expect(await titres(bo, projet)).not.toContain('Après le retrait');
      expect(await titres(cleo, projet)).toContain('Après le retrait');
      await rubrique(bo.page, 'Équipe');
      await shot(bo.page, 'equipe-partage-retire', { hideNotifications: true });
    });
  } finally {
    await relais('ouvert').catch(() => undefined);
    for (const o of ouverts) await o.app.close().catch(() => undefined);
  }
});
