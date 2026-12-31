/**
 * Recette du mode équipe (docs/qualite/RECETTE_EQUIPE.md) jouée par deux Windows 11 séparés : ce fichier tourne sur les deux, chacun dans son rôle. A est
 * Camille, qui crée l'équipe ; B est Nadia, qui y entre. Ils ne se parlent que par le dossier partagé ; `chef.mjs` leur sert seulement de rendez-vous.
 * Sauf mention contraire, personne ne clique « Échanger maintenant » : le temps mesuré est celui qu'une personne attendrait.
 */
import { _electron, chromium, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import type { Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DocumentDetail, DocumentSummary } from '../../src/core/contracts/api/documents';
import type { TeamActiveView, TeamExchangeView, TeamOverview, TeamProjectView } from '../../src/core/contracts/api/team';
import type { TeamReviewView } from '../../src/core/contracts/api/team-review';
import type { Item } from '../../src/core/contracts/entities';
import { arretBrutal, choisirRacinesEssaiEmpaquete, ensureTestVault, menuComplet } from '../e2e/app';
import { rubrique } from '../e2e/helpers/espaces';
import { appelPont } from '../e2e/helpers/pont';

const A = process.env.ROLE === 'a';
const MOI = A ? 'Camille' : 'Nadia';
// Mise au point sans Windows : deux copies de ce fichier, un dossier ordinaire et un chef d'essai (`a-blanc.mjs`).
const DOSSIER = process.env.EQUIPE_DOSSIER ?? '\\\\serveur\\equipe';
const CHEF = process.env.EQUIPE_CHEF ?? 'http://10.78.0.1:7000';
const A_BLANC = process.env.EQUIPE_CHEF !== undefined;
const MOT_DE_PASSE = 'essai-chiffrement';
const PROJET = 'Refonte du portail';
const MINUTE = 60_000;
const dodo = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Rendez-vous.
const chef = (chemin: string, method = 'GET', corps?: unknown) => fetch(`${CHEF}/${chemin}`, { method, ...(corps === undefined ? {} : { body: typeof corps === 'string' ? corps : JSON.stringify(corps) }) });
async function donner(cle: string, v: unknown = true): Promise<void> {
  // Au réveil, le réseau revient quelques secondes après l'ordinateur.
  await expect(async () => void (await chef(`valeur/${encodeURIComponent(cle)}`, 'PUT', JSON.stringify(v)))).toPass({ timeout: 3 * MINUTE });
}
async function recevoir<T = unknown>(cle: string, minutes = 10): Promise<T> {
  for (const limite = Date.now() + minutes * MINUTE; Date.now() < limite; await dodo(300)) {
    const r = await chef(`valeur/${encodeURIComponent(cle)}`).catch(() => null);
    if (r?.ok) return (await r.json()) as T;
  }
  throw new Error(`L'autre ordinateur n'a pas donné « ${cle} » en ${minutes} minutes.`);
}
/** Les deux ordinateurs s'attendent ici ; rend ce que l'autre a apporté. */
async function ensemble<T>(cle: string, v?: T, minutes?: number): Promise<T> {
  await donner(`${cle}-${A ? 'a' : 'b'}`, v ?? null);
  return recevoir<T>(`${cle}-${A ? 'b' : 'a'}`, minutes);
}
const noter = async (etape: string, constate: string) => {
  console.log(`>> ${etape} : ${constate}`);
  await chef('resultat', 'POST', `| ${etape} | ${MOI} : ${constate} |`);
};

let app: ElectronApplication;
let page: Page;
let processus = 0;
// Port de pilotage fixé (paquet de recette seulement) : la veille coupe la liaison de Playwright, qui se renoue alors par lui.
const PORT = Number(process.env.EQUIPE_PORT ?? 9333);
const menu = () => page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
const fenetre = (titre: string | RegExp) => page.getByRole('dialog', { name: titre });

async function lancer(): Promise<void> {
  // Le vrai profil de la personne : ni dossier temporaire ni variable d'essai.
  app = await _electron.launch({ executablePath: process.env.PROJECT_OS_E2E_EXECUTABLE!, args: A_BLANC ? ['--no-sandbox', `--remote-debugging-port=${PORT}`, process.env.EQUIPE_PRINCIPAL!] : [`--remote-debugging-port=${PORT}`], timeout: 2 * MINUTE });
  processus = app.process().pid!;
  page = await app.firstWindow({ timeout: MINUTE });
  page.setDefaultTimeout(30_000);
  page.on('pageerror', (e) => console.error('[erreur de l’écran]', e.message));
  await page.waitForLoadState('domcontentloaded');
  await choisirRacinesEssaiEmpaquete(app);
  await app.evaluate(({ dialog }, choisi) => void Object.assign(dialog, { showOpenDialog: async () => ({ canceled: false, filePaths: [choisi] }) }), DOSSIER);
  // Menu groupé au départ depuis la 0.10.6 (D-885) : la recette lit chaque rubrique à son nom.
  await menuComplet(page);
}
async function rouvrir(): Promise<void> {
  await lancer();
  const motDePasse = page.locator('input[type="password"]').first();
  await expect(menu().or(motDePasse).first()).toBeVisible({ timeout: MINUTE });
  if (await motDePasse.isVisible()) {
    await motDePasse.fill(MOT_DE_PASSE);
    await motDePasse.press('Enter');
    await expect(menu()).toBeVisible({ timeout: MINUTE });
  }
  await ensureTestVault(page);
}

const vue = () => appelPont<TeamOverview>(page, 'team.overview');
const titres = async (projectId: string) => (await appelPont<Item[]>(page, 'items.list', { projectId })).filter((i) => i.typeKey === 'action').map((i) => i.title).sort();
const creer = (projectId: string, title: string) => appelPont<Item>(page, 'items.create', { projectId, typeKey: 'action', title });
const lire = (id: string) => appelPont<Item>(page, 'items.get', { id });
async function changer(id: string, quoi: { title?: string; fields?: Record<string, unknown> }): Promise<void> {
  const { rev } = await lire(id);
  await appelPont(page, 'items.update', { id, rev, ...quoi });
}
/** Attend, sans rien demander à l'application, qu'une condition soit vraie ; rend les secondes passées. */
async function dici(quoi: string, vrai: () => Promise<boolean>, minutes = 4): Promise<number> {
  const debut = Date.now();
  let erreur = '';
  while (Date.now() - debut < minutes * MINUTE) {
    try {
      if (await vrai()) return Math.round((Date.now() - debut) / 1000);
      erreur = '';
    } catch (e) { erreur = e instanceof Error ? e.message : String(e); }
    await dodo(500);
  }
  const echange = await appelPont<TeamExchangeView>(page, 'team.exchange').catch((e: Error) => e.message);
  throw new Error(`${quoi} : toujours pas au bout de ${minutes} minutes. ${erreur} Échanges : ${JSON.stringify(echange)}`);
}
/** Les deux ordinateurs montrent la même chose. */
async function pareils(cle: string, lu: () => Promise<unknown>): Promise<number> {
  const debut = Date.now();
  for (let tour = 0; Date.now() - debut < 4 * MINUTE; tour++) {
    const ici = JSON.stringify(await lu());
    if (ici === (await ensemble(`${cle}-${tour}`, ici))) return Math.round((Date.now() - debut) / 1000);
    await dodo(2_000);
  }
  throw new Error(`${cle} : les deux ordinateurs ne montrent pas la même chose après 4 minutes. Ici : ${JSON.stringify(await lu())}`);
}
const empreinte = (f: string) => createHash('sha256').update(readFileSync(f)).digest('hex');

test('recette de l’équipe sur deux Windows séparés', async () => {
  test.setTimeout(75 * MINUTE);
  const autre = await ensemble('horloge', new Date().toISOString(), 60);
  await noter('Avant de commencer', `heure ${new Date().toISOString().slice(11, 19)} ; l'autre ordinateur : ${autre.slice(11, 19)}`);
  let projet = '';
  let cahier = '';
  try {
    await test.step('Espace de travail neuf', async () => {
      await lancer();
      await page.getByLabel('Nom de l’Espace de travail').fill(MOI);
      await page.locator('#ws-password').fill(MOT_DE_PASSE);
      await page.locator('#ws-password2').fill(MOT_DE_PASSE);
      await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
      await expect(menu()).toBeVisible({ timeout: 2 * MINUTE });
      await ensureTestVault(page);
      await ensemble('ouvert');
    });

    await test.step('1 à 3 : créer l’équipe, inviter, entrer', async () => {
      await rubrique(page, 'Équipe');
      if (A) {
        await page.getByRole('button', { name: 'Créer une équipe…' }).click();
        const creation = fenetre('Créer une équipe');
        await creation.getByLabel('Nom de l’équipe').fill('Projets communs');
        await creation.getByLabel('Votre nom dans l’équipe').fill(MOI);
        await creation.getByRole('button', { name: 'Choisir le dossier…' }).click();
        await expect(creation.getByTestId('team-place')).toContainText(DOSSIER);
        await creation.getByRole('button', { name: 'Créer l’équipe' }).click();
        await expect(page.getByTestId('team-exchange')).toContainText('Tout est à jour', { timeout: MINUTE });
        await noter('1', 'équipe créée, « Tout est à jour »');
        await appelPont(page, 'people.add', { name: 'Nadia' });
        await page.getByRole('button', { name: 'Inviter une personne…' }).click();
        const inviter = fenetre('Inviter une personne');
        await inviter.locator('[data-person-picker]').selectOption('Nadia');
        await inviter.getByRole('button', { name: 'Obtenir le code' }).click();
        const donne = fenetre('Code pour Nadia');
        // Le code part dès qu'il est lisible : c'est le cas qui avait retardé une demande d'entrée le 25/12 (demande 337).
        await donner('code', (await donne.getByTestId('team-code').innerText()).trim());
        await donne.getByRole('button', { name: 'J’ai donné le code' }).click();
        const demande = page.locator('[data-request="Nadia"]');
        await recevoir('demande faite');
        const debut = Date.now();
        await expect(demande).toBeVisible({ timeout: 4 * MINUTE });
        await noter('2', `demande de Nadia visible après ${Math.round((Date.now() - debut) / 1000)} s`);
        await expect(demande).toContainText(await recevoir<string>('mots'));
        await page.getByRole('button', { name: 'Faire entrer Nadia' }).click();
        await fenetre('Les mots sont-ils les mêmes ?').getByRole('button', { name: 'Oui, faire entrer' }).click();
        await donner('entrée acceptée');
      } else {
        const code = await recevoir<string>('code');
        await page.getByRole('button', { name: 'J’ai reçu un code…' }).click();
        const entrer = fenetre('Rejoindre une équipe');
        await entrer.getByLabel('Code reçu').fill(code);
        if (A_BLANC) await entrer.getByLabel('Nom de cet ordinateur').fill('Ordinateur de Nadia');
        await entrer.getByRole('button', { name: 'Choisir le dossier…' }).click();
        await expect(entrer.getByTestId('team-place')).toContainText(DOSSIER);
        await entrer.getByRole('button', { name: 'Demander à entrer' }).click();
        const mots = page.getByTestId('team-control-word');
        await expect(mots).toBeVisible({ timeout: 2 * MINUTE });
        await donner('demande faite');
        await donner('mots', (await mots.innerText()).trim());
        await recevoir('entrée acceptée');
        const debut = Date.now();
        await expect(page.getByRole('heading', { name: 'Équipe « Projets communs »' })).toBeVisible({ timeout: 4 * MINUTE });
        await noter('3', `équipe ouverte ${Math.round((Date.now() - debut) / 1000)} s après l’accord`);
      }
      await ensemble('entrée finie');
    });

    await test.step('4 : partager un projet, ses actions et un document', async () => {
      if (A) {
        projet = (await appelPont<{ id: string }>(page, 'projects.create', { name: PROJET, methodKey: 'builtin.simple', fields: {} })).id;
        cahier = (await creer(projet, 'Écrire le cahier des charges')).id;
        for (const t of ['Choisir l’hébergeur', 'Former les équipes']) await creer(projet, t);
        const source = join(mkdtempSync(join(tmpdir(), 'pos-')), 'note.txt');
        writeFileSync(source, 'Note de cadrage du portail');
        await appelPont(page, 'documents.importFile', { projectId: projet, typeKey: 'document', sourcePath: source, title: 'Note de cadrage' });
        await rubrique(page, 'Projets');
        await rubrique(page, 'Équipe');
        await page.getByRole('tab', { name: 'Projets partagés' }).click();
        await page.getByRole('button', { name: 'Partager un projet…' }).click();
        const partager = fenetre('Partager un projet');
        await partager.getByLabel('Projet').selectOption(PROJET);
        await partager.getByLabel('Accès de Nadia').selectOption('Modification');
        await partager.getByRole('button', { name: 'Partager ce projet' }).click();
        await expect(partager).toHaveCount(0);
        await donner('projet', { projet, cahier });
      } else {
        ({ projet, cahier } = await recevoir<{ projet: string; cahier: string }>('projet'));
        const debut = Date.now();
        await page.getByRole('tab', { name: 'Projets partagés' }).click();
        await page.locator('[data-shared-project]').getByRole('button', { name: PROJET, exact: true }).click({ timeout: 4 * MINUTE });
        await expect(page.getByRole('heading', { name: PROJET })).toBeVisible();
        await dici('le projet et son document', async () => {
          const documents = await appelPont<{ id: string }[]>(page, 'documents.list', { projectId: projet });
          return (await titres(projet)).length === 3 && documents.length === 1;
        });
        await noter('4', `projet, trois actions et document reçus en ${Math.round((Date.now() - debut) / 1000)} s`);
      }
      await ensemble('partagé');
    });

    await test.step('5 : deux champs de la même action en même temps', async () => {
      await changer(cahier, { fields: A ? { priorite: 'haute' } : { echeance: '2027-01-29' } });
      const s = await dici('les deux champs', async () => {
        const { fields } = await lire(cahier);
        return fields.priorite === 'haute' && fields.echeance === '2027-01-29';
      });
      await noter('5', `les deux changements sont là en ${s} s`);
      await ensemble('5');
    });

    await test.step('6 : le même titre en même temps', async () => {
      await changer(cahier, { title: `Cahier des charges, par ${MOI}` });
      await dodo(5_000);
      const s = await pareils('6', async () => (await lire(cahier)).title);
      const garde = (await lire(cahier)).title;
      expect(garde).toMatch(/^Cahier des charges, par (Camille|Nadia)$/);
      await dici('l’autre saisie dans « À vérifier »', async () => {
        const { entries } = await appelPont<TeamReviewView>(page, 'team.review', {});
        const titre = entries.find((e) => e.kind === 'value' && e.itemId === cahier);
        return [titre?.shown?.text, ...(titre?.others ?? []).map((v) => v.text)].sort().join() === 'Cahier des charges, par Camille,Cahier des charges, par Nadia';
      });
      await noter('6', `« ${garde} » gardé en ${s} s, l’autre saisie se retrouve`);
      await ensemble('6 fini');
    });

    await test.step('7 et 8 : le câble de Nadia est débranché, puis rebranché', async () => {
      if (!A) {
        await chef('cable', 'POST', { p: 'b', branche: false });
        await creer(projet, 'Hors réseau 1');
        await creer(projet, 'Hors réseau 2');
        await rubrique(page, 'Équipe');
        const debut = Date.now();
        await expect(page.getByTestId('team-exchange')).toContainText('injoignable', { timeout: 4 * MINUTE });
        let lente = 0;
        for (let i = 0; i < 40; i++) {
          const t = Date.now();
          await titres(projet);
          lente = Math.max(lente, Date.now() - t);
          await dodo(500);
        }
        await noter('7', `coupure annoncée en ${Math.round((Date.now() - debut) / 1000 - 20)} s ; lecture la plus lente pendant la coupure : ${lente} ms`);
        expect(lente).toBeLessThan(3_000);
      } else await creer(projet, 'Pendant la coupure');
      await ensemble('7');
      if (A) expect(await titres(projet)).not.toContain('Hors réseau 1');
      else await chef('cable', 'POST', { p: 'b', branche: true });
      await ensemble('rebranché');
      const s = await dici('les saisies de la coupure', async () => {
        const t = await titres(projet);
        return ['Hors réseau 1', 'Hors réseau 2', 'Pendant la coupure'].every((x) => t.filter((y) => y === x).length === 1);
      }, 6);
      await noter('8', `tout est arrivé, une seule fois, ${s} s après le retour du réseau`);
      await ensemble('8');
    });

    await test.step('9 : arrêt net juste après une saisie', async () => {
      if (!A) {
        await creer(projet, 'Juste avant l’arrêt');
        await arretBrutal(app);
        await rouvrir();
      }
      await ensemble('9');
      const s = await dici('la saisie d’avant l’arrêt', async () => (await titres(projet)).filter((t) => t === 'Juste avant l’arrêt').length === 1);
      await noter('9', `l’action est là une seule fois (${s} s)`);
      await ensemble('9 fini');
    });

    await test.step('10 : un document de 60 Mo, câble débranché pendant l’envoi', async () => {
      if (!A) {
        const deposes = async () => (await (await chef('taille')).json()) as number;
        const avant = await deposes();
        // Débit d'un Wi-Fi ordinaire : sans cela, l'envoi finit avant la coupure.
        await chef('debit', 'POST', { p: 'b', mbits: 40 });
        const source = join(mkdtempSync(join(tmpdir(), 'pos-')), 'plan.bin.txt');
        writeFileSync(source, randomBytes(30 * 1024 * 1024).toString('hex'));
        await appelPont(page, 'documents.importFile', { projectId: projet, typeKey: 'document', sourcePath: source, title: 'Plan complet' });
        // Débranché au milieu de l'envoi : au moins un morceau est arrivé, pas tous.
        let partis = 0;
        await expect(async () => {
          partis = (await deposes()) - avant;
          expect(partis).toBeGreaterThan(8 * 1024 * 1024);
        }).toPass({ timeout: 2 * MINUTE, intervals: [200] });
        await chef('cable', 'POST', { p: 'b', branche: false });
        await noter('10', `câble débranché après ${Math.round(partis / 1024 / 1024)} Mo sur 60`);
        expect(partis).toBeLessThan(58 * 1024 * 1024);
        await dodo(45_000);
        await chef('cable', 'POST', { p: 'b', branche: true });
        await donner('grand document', empreinte(source));
      } else {
        const attendu = await recevoir<string>('grand document');
        const s = await dici('le grand document entier', async () => {
          const d = (await appelPont<DocumentSummary[]>(page, 'documents.list', { projectId: projet })).find((x) => x.item.title === 'Plan complet');
          return !!d && (await appelPont<DocumentDetail>(page, 'documents.get', { documentId: d.item.id })).versions.every((v) => v.intact);
        }, 10);
        const d = (await appelPont<DocumentSummary[]>(page, 'documents.list', { projectId: projet })).find((x) => x.item.title === 'Plan complet')!;
        const ecrit = join(mkdtempSync(join(tmpdir(), 'pos-')), 'recu.txt');
        await appelPont(page, 'documents.exportNative', { documentId: d.item.id, format: 'original', targetPath: ecrit });
        expect(empreinte(ecrit)).toBe(attendu);
        await noter('10', `document entier, au bit près, ${s} s après le retour du réseau`);
      }
      await ensemble('10', undefined, 15);
    });

    await test.step('11 et 12 : Nadia en Lecture, puis de nouveau en Modification', async () => {
      for (const [n, profil] of [['11', 'Lecture'], ['12', 'Modification']] as const) {
        const droit = async () => {
          const equipe = (await vue()) as TeamActiveView;
          const nadia = equipe.members.find((m) => m.name === 'Nadia')!.id;
          const id = equipe.profiles.find((p) => p.name === profil)!.id;
          return { nadia, id };
        };
        if (A) {
          const { nadia, id } = await droit();
          await appelPont(page, 'team.setAccess', { projectId: projet, memberId: nadia, access: { kind: 'profile', profileId: id } });
          await ensemble(`${n} réglé`);
        } else {
          await ensemble(`${n} réglé`);
          const s = await dici(`l’accès « ${profil} »`, async () => {
            const { nadia, id } = await droit();
            const mien = (await appelPont<TeamProjectView>(page, 'team.project', { projectId: projet })).access.find((x) => x.memberId === nadia)?.access;
            return mien?.kind === 'profile' && mien.profileId === id;
          });
          if (n === '11') await expect(creer(projet, 'Interdit à Nadia')).rejects.toThrow(/items\.create/);
          else await creer(projet, 'De nouveau permis');
          await noter(n, `accès « ${profil} » appliqué en ${s} s`);
        }
        await ensemble(`${n} fini`);
      }
      await dici('l’action permise', async () => (await titres(projet)).includes('De nouveau permis'));
      expect(await titres(projet)).not.toContain('Interdit à Nadia');
    });

    await test.step('15 : les deux ordinateurs en veille prolongée dix minutes', async () => {
      await ensemble('avant veille');
      await chef('veille', 'POST', { p: A ? 'a' : 'b', secondes: 600 });
      if (A_BLANC) await page.screenshot({ path: join(tmpdir(), 'avant-veille.png') });
      const dejaVerrouille = await page.locator('input[type="password"]').first().isVisible();
      const avant = Date.now();
      if (!A_BLANC) execFileSync('shutdown', ['/h']);
      // À blanc : la veille est réduite à ce qu'elle fait à Playwright, ses liaisons locales coupées.
      else for (const h of (process as unknown as { _getActiveHandles(): Partial<Socket>[] })._getActiveHandles()) if (h.remoteAddress === '127.0.0.1' && h.remotePort !== Number(new URL(CHEF).port)) h.destroy?.();
      // L'ordinateur s'éteint ici, session ouverte. Au réveil, son horloge a avancé d'un coup.
      while (Date.now() - avant < (A_BLANC ? 5_000 : 8 * MINUTE)) await dodo(1_000);
      const reveil = Date.now();
      await dodo(5_000);
      // Même application, même fenêtre : seul le fil de l'essai est renoué. Une application fermée par la veille ferait échouer ici.
      process.kill(processus, 0);
      await expect(async () => {
        const fenetres = (await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`, { timeout: 15_000 })).contexts().flatMap((c) => c.pages());
        page = fenetres.find((p) => /^(app|file|pos)/.test(p.url()))!;
        expect(page, fenetres.map((p) => p.url()).join()).toBeTruthy();
      }).toPass({ timeout: MINUTE });
      page.setDefaultTimeout(30_000);
      const motDePasse = page.locator('input[type="password"]').first();
      // Un verrouillage que la veille n'a pas laissé finir est repris au réveil, à la surveillance suivante (15 s) : le laisser venir.
      const verrouille = A_BLANC ? await motDePasse.isVisible() : await motDePasse.waitFor({ timeout: MINUTE }).then(() => true, () => false);
      if (verrouille) {
        await motDePasse.fill(MOT_DE_PASSE);
        await motDePasse.press('Enter');
        await expect(menu()).toBeVisible({ timeout: MINUTE });
      }
      await ensemble('réveil', undefined, 20);
      await creer(projet, `Au réveil de ${MOI}`);
      const s = await dici('les saisies du réveil', async () => (await titres(projet)).filter((t) => t.startsWith('Au réveil')).length === 2);
      await noter('15', `endormi ${Math.round((reveil - avant) / MINUTE)} min ; mot de passe redemandé : ${verrouille ? 'oui' : 'non'} (avant la veille : ${dejaVerrouille ? 'oui' : 'non'}) ; les échanges reprennent seuls, en ${s} s`);
      await ensemble('15');
    });

    await test.step('13 : rien de lisible sur le partage', async () => {
      if (A) {
        const mots = [PROJET, 'ahier des charges', 'Projets communs', 'Juste avant', 'Nadia', 'Camille', 'Note de cadrage', 'Plan complet', 'ORDINATEUR-'];
        const r = (await (await chef('fichiers', 'POST', mots)).json()) as { fichiers: number; octets: number; trouves: string[] };
        await noter('13', `${r.fichiers} fichiers, ${Math.round(r.octets / 1024)} Ko, mots trouvés en clair : ${r.trouves.join(', ') || 'aucun'}`);
        expect(r.octets).toBeGreaterThan(5_000);
        expect(r.trouves).toEqual([]);
      }
      await ensemble('13');
    });

    await test.step('14 : Nadia est retirée', async () => {
      if (A) {
        await rubrique(page, 'Équipe');
        await page.getByRole('tab', { name: /^Membres/ }).click();
        await page.getByRole('button', { name: 'Gestes pour Nadia' }).click();
        await page.getByRole('menuitem', { name: 'Retirer de l’équipe…' }).click();
        await fenetre('Retirer Nadia de l’équipe ?').getByRole('button', { name: 'Retirer de l’équipe' }).click();
        await expect(page.locator('[data-member="Nadia"]')).toHaveCount(0);
        await creer(projet, 'Après le retrait');
        await donner('retirée');
      } else {
        await recevoir('retirée');
        const s = await dici('le retrait', async () => (await vue()).kind === 'removed');
        await dodo(30_000);
        expect(await titres(projet).catch(() => [])).not.toContain('Après le retrait');
        await noter('14', `Nadia l’apprend en ${s} s et ne reçoit pas la suite`);
      }
      await ensemble('14');
    });
    // Lu par `travail.ps1` : après une veille, Playwright rend un code d'échec en fermant sa liaison perdue, essai réussi ou non.
    await noter('Fin', 'toutes les étapes sont passées');
  } catch (e) {
    await noter('ÉCHEC', (e instanceof Error ? e.message : String(e)).split('\n').slice(0, 6).join(' ').replaceAll('|', '/').slice(0, 900));
    await chef(`image/${A ? 'a' : 'b'}`);
    throw e;
  } finally {
    // Après la veille, `app.close()` attendrait une liaison perdue.
    try { process.kill(processus); } catch { /* déjà fermée */ }
    await Promise.race([app?.close().catch(() => undefined), dodo(10_000)]);
  }
});
