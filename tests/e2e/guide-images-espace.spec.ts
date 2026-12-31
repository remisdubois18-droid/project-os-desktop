/**
 * Images `img-*` de l'Espace de travail, pour les chapitres 1, 2, 13 et 14 du guide : accueil, nouveau projet, aide, apparence, jours de
 * travail, Journal, sauvegarde, Espace de travail ouvert ailleurs, restauration. Une application, trois projets nés sur quelques jours.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { addDays, dayNumber } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { CAMILLE, HUGO, INES, jour, NADIA, PHRASE, reposer } from './helpers/guide-exemple';
import { photoGuide } from './helpers/photo-guide';
import { appelPont } from './helpers/pont';

interface Fiche {
  id: string;
  rev: number;
}
const DOCUMENTS = 'C:\\Users\\Camille\\Documents\\Project OS\\';
/** La phrase que lit un poste Linux sans trousseau, et celle d'un PC Windows (`protect-workspace.tsx`). */
const TROUSSEAU = [
  'Cochée, le mot de passe ne sera plus demandé ici, mais aucun trousseau ne protège la clé.',
  'Cochée, le mot de passe ne sera plus demandé ici (clé protégée par votre compte Windows).',
] as const;

/** Un champ tenu par l'application montre un autre texte le temps d'une photo ; sa vraie valeur ne change pas. */
const montrer = (champ: Locator, texte: string): Promise<void> =>
  champ.evaluate((el, t) => {
    (el as unknown as { value: string }).value = t;
  }, texte);

/** Le `n`-ième jour de semaine après aujourd'hui, avant lui si `n` est négatif : rien n'arrive ni n'échoit un samedi. */
const ouvre = (n: number): string => {
  let date = isoToday();
  for (let reste = Math.abs(n); reste > 0; ) {
    date = addDays(date, Math.sign(n));
    if ((dayNumber(date) + 3) % 7 < 5) reste -= 1;
  }
  return date;
};

/** Le lundi de la semaine qui suit le jour à `n` jours d'ici. */
const lundi = (n: number): string => addDays(jour(n), 7 - ((dayNumber(jour(n)) + 3) % 7));

/** Trois projets et la vie d'une action, étalée sur cinq jours : c'est elle que le Journal retrouve. */
async function preparer(page: Page, reculer: (jours: number, heure: string) => Promise<void>): Promise<void> {
  const pont = <T = Fiche>(methode: string, params: unknown): Promise<T> => appelPont<T>(page, methode, params);
  const projet = async (name: string, code: string): Promise<string> => (await pont('projects.create', { name, code, methodKey: 'builtin.simple', fields: { chef_projet: CAMILLE } })).id;
  const action = (projectId: string, title: string, responsable: string, echeance: number) => pont('items.create', { projectId, typeKey: 'action', title, fields: { responsable, echeance: ouvre(echeance) } });

  await reculer(-5, '09:12');
  for (const name of [NADIA, HUGO, INES]) await pont('people.add', { name });
  const site = await projet('Refonte du site', 'SITE');
  for (const [titre, responsable, echeance] of [
    ['Écrire le cahier des charges', CAMILLE, 3],
    ['Préparer les contenus', HUGO, 9],
    ['Relire les pages d’aide', NADIA, 11],
  ] as const)
    await action(site, titre, responsable, echeance);
  let maquette = await action(site, 'Valider la nouvelle maquette', CAMILLE, 2);
  await reculer(-4, '14:35');
  await pont('comment.add', { itemId: maquette.id, text: 'Le prestataire envoie la maquette vendredi.' });
  const accueil = await projet('Nouvel accueil', 'ACCUEIL');
  await action(accueil, 'Commander le mobilier', HUGO, 5);
  await action(accueil, 'Former l’équipe d’accueil', NADIA, 10);
  await reculer(-2, '11:08');
  maquette = await pont('items.update', { id: maquette.id, rev: maquette.rev, fields: { responsable: INES, echeance: ouvre(7), priorite: 'haute' } });
  await reculer(-1, '16:20');
  const suivi = await projet('Outil de suivi', 'SUIVI');
  await action(suivi, 'Comparer trois outils', NADIA, 6);
  await action(suivi, 'Reprendre les anciens tableaux', CAMILLE, 12);
  await pont('comment.add', { itemId: maquette.id, text: 'Inès prend la suite, avec une semaine de plus.' });
  await pont('items.transition', { id: maquette.id, rev: maquette.rev, to: 'en_cours' });

  await pont('workcal.setPerson', {
    account: null,
    name: CAMILLE,
    rhythms: [{ from: lundi(-14), rhythm: { weeks: [[1, 2, 3, 4, 5].map((day) => ({ day, part: day === 3 ? 'am' : 'day' }))], anchor: null } }],
    off: [
      { from: lundi(7), to: addDays(lundi(7), 4), part: 'day' },
      { from: addDays(lundi(21), 3), to: addDays(lundi(21), 3), part: 'pm' },
    ],
    worked: [],
  });
}

test('images du guide : l’Espace de travail', async () => {
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'application installée : l’horloge des essais ne peut pas y être décalée');
  test.setTimeout(120_000);
  const s = sandbox();
  const horloge = join(s.root, 'decalage.txt');
  /** L'heure de la partie locale (elle date le Journal), à `jours` jours de semaine d'aujourd'hui ; relue toutes les 50 ms (`horloge-decalee.cjs`). */
  const reculer = async (jours: number, heure: string): Promise<void> => {
    writeFileSync(horloge, String(jours === 0 ? 0 : new Date(`${ouvre(jours)}T${heure}:00`).getTime() - Date.now()));
    await new Promise((r) => setTimeout(r, 120));
  };
  await reculer(-6, '08:45');
  // Blocs repliables laissés comme une personne les trouve : seuls ceux du sujet s'ouvrent.
  const { app, page } = await launch(s, {
    depliages: false,
    // `LANGUAGE` : dates à remplir écrites « jj/mm/aaaa », comme sur un Windows français.
    env: { LANGUAGE: 'fr', PROJECT_OS_E2E_BACKEND_REQUIRE: join(__dirname, 'helpers', 'horloge-decalee.cjs'), POS_E2E_CLOCK_FILE: horloge },
  });
  /** `champs` : textes montrés dans des champs ; un écran redessiné pendant la photo les reprendrait, elle est alors refaite. */
  const photo = (nom: string, chemins: readonly (readonly [string, string])[] = [], champs: readonly (readonly [Locator, string])[] = []): Promise<void> =>
    expect(async () => {
      await reposer(page);
      for (const [champ, texte] of champs) await montrer(champ, texte);
      await photoGuide(page, nom, { chemins, plis: false });
      for (const [champ, texte] of champs) await expect(champ).toHaveValue(texte, { timeout: 200 });
    }).toPass({ timeout: 15_000 });
  /** Le menu de gauche depuis son début : ouvrir une rubrique l'a fait défiler. */
  const menuEnHaut = () =>
    page.locator('[data-space-menu]').evaluate((el) => {
      (el as unknown as { scrollTop: number }).scrollTop = 0;
    });
  const contenu = page.locator('main');
  const espace = join(s.workspaces, 'Mes projets');
  const copies = join(s.root, 'Sauvegardes') + sep;
  mkdirSync(copies);
  const CLE_USB = [copies, 'E:\\Sauvegardes\\'] as const;
  try {
    // L'horloge reculée donne à l'espace six jours d'âge : sans cela, le point des fonctions nouvelles (D-1415) serait sur les images.
    await page.evaluate(() => localStorage.setItem('projectos.ui.new', JSON.stringify({ base: '99.0.0', seen: [] })));
    // L'accueil, prêt à créer : le dossier se lit sous « Changer l'emplacement ».
    await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
    await page.getByLabel('Votre nom').fill(CAMILLE);
    await page.locator('#ws-password').fill(PHRASE);
    await page.locator('#ws-password2').fill(PHRASE);
    await page.getByText('Changer l’emplacement').click();
    const dossier = page.getByLabel('Dossier de l’Espace de travail');
    await expect(dossier).toHaveValue(espace);
    await expect(page.getByRole('button', { name: 'Créer l’Espace de travail' })).toBeEnabled();
    await photo('img-accueil', [TROUSSEAU], [[dossier, `${DOCUMENTS}Mes projets`]]);
    await dossier.fill(espace);
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await page.locator('[data-recovery-offer]').getByRole('button', { name: 'Plus tard' }).click();
    await preparer(page, reculer);
    await reculer(0, '');

    // Nouveau projet, depuis la liste des projets.
    await rubrique(page, 'Projets');
    await contenu.getByRole('button', { name: 'Nouveau projet' }).click();
    const nouveau = page.getByRole('dialog');
    await expect(nouveau.getByRole('radio', { name: /^Autre projet/ })).toBeChecked();
    await photo('img-nouveau-projet');
    await nouveau.getByRole('button', { name: 'Annuler' }).click();

    // L'aide, ouverte depuis « Réunions » : elle montre d'emblée la fiche de cet écran.
    await rubrique(page, 'Réunions');
    await expect(contenu.getByRole('heading', { name: 'Réunions', level: 1 })).toBeVisible();
    await rubrique(page, 'Aide');
    await expect(contenu.getByText('Cliquez « Planifier » : la réunion s’ouvre.')).toBeVisible();
    await menuEnHaut();
    await photo('img-aide');

    await rubrique(page, 'Apparence');
    await expect(contenu.getByRole('radio', { name: 'Clair' })).toBeChecked();
    await expect(contenu.getByRole('radio', { name: 'Très grande' })).toBeVisible();
    await menuEnHaut();
    await photo('img-parametres');
    // Les quatre menus de gauche au choix, sous le titre qui les présente.
    await expect(contenu.getByRole('radio', { name: 'Complet' })).toBeChecked();
    await expect(contenu.getByRole('radio', { name: 'Deux colonnes' }).first()).toBeVisible();
    await contenu.getByRole('heading', { name: 'Présentation des écrans' }).evaluate((el) => {
      const titre = el as unknown as { style: { scrollMarginTop: string }; scrollIntoView(o: { block: 'start' }): void };
      titre.style.scrollMarginTop = '24px';
      titre.scrollIntoView({ block: 'start' });
    });
    await menuEnHaut();
    await photo('img-menu-gauche');

    await rubrique(page, 'Mes jours de travail');
    await expect(contenu.getByLabel('Semaine : mercredi (rythme 1)')).toHaveValue('am');
    await menuEnHaut();
    await photo('img-jours-travail');

    // Le Journal : ce qui est arrivé à une action, et sa modification, avant et après.
    await rubrique(page, 'Journal');
    await contenu.getByLabel('Projet', { exact: true }).selectOption({ label: 'Refonte du site' });
    await contenu.getByLabel('Rechercher').fill('maquette');
    await expect(contenu.getByText('5 événements', { exact: true })).toBeVisible();
    const modification = contenu.getByRole('row').filter({ hasText: 'Modification' });
    // La date prouve que la partie locale suivait bien l'horloge reculée.
    await expect(modification).toContainText(`${ouvre(-2).split('-').reverse().join('/')} 11:08`);
    await modification.getByRole('button', { name: /^Détail/ }).click();
    await expect(contenu.getByRole('table', { name: 'Valeurs avant et après' })).toContainText(INES);
    await photo('img-journal');

    // Une sauvegarde, faite par l'écran, sous le nom que l'application propose.
    await rubrique(page, 'Sauvegarde et restauration');
    await app.evaluate(({ dialog }, dossierDesCopies) => {
      (dialog as unknown as Record<string, unknown>).showSaveDialog = async (...a: { defaultPath?: string }[]) => ({
        canceled: false,
        filePath: `${dossierDesCopies}${a.at(-1)!.defaultPath!.split(/[\\/]/).pop()!}`,
      });
    }, copies);
    await page.locator('#backup-create-pw').fill(PHRASE);
    await page.locator('#backup-create-pw2').fill(PHRASE);
    await page.getByRole('button', { name: 'Créer une sauvegarde…' }).click();
    await expect(page.getByRole('heading', { name: 'Sauvegarde créée et vérifiée' })).toBeVisible({ timeout: 60_000 });
    const copie = (await page.locator('.backup-result .backup-path').innerText()).trim();
    await expect(page.getByText('Copie et compression')).toHaveCount(0);
    await photo('img-sauvegarde', [CLE_USB]);

    // Resté ouvert sur un autre poste : le verrou de ce poste est posé dans le dossier, une fois l'Espace de travail fermé ici.
    await page.getByRole('button', { name: 'Changer d’Espace de travail' }).click();
    const recent = page.locator('.recent-open', { hasText: 'Mes projets' });
    await expect(recent).toBeVisible();
    const verrou = join(espace, '.project-os.lock');
    await expect.poll(() => existsSync(verrou)).toBe(false);
    mkdirSync(verrou);
    const nonce = randomUUID();
    writeFileSync(
      join(verrou, `${nonce}.json`),
      JSON.stringify({ nonce, pid: 4242, host: 'portable', since: new Date(`${ouvre(-1)}T17:42:00`).toISOString(), appVersion: '0.9.1', user: 'camille.martin', account: true }),
    );
    await recent.click();
    await expect(page.locator('[data-lock-takeover]')).toContainText('est ouvert sur un autre poste par le compte « camille.martin »');
    await page.getByLabel('Je confirme que l’autre poste').check();
    await expect(page.getByRole('button', { name: 'Reprendre l’Espace de travail sur ce poste' })).toBeEnabled();
    await photo('img-espace-ouvert-ailleurs', [[espace, 'P:\\Mes projets']]);

    // Restaurer, comme sur un PC neuf : aucun Espace de travail connu, la sauvegarde choisie puis vérifiée.
    await appelPont(page, 'workspace.forgetRecent', { directory: espace });
    await page.reload();
    await page.getByRole('button', { name: 'Restaurer une sauvegarde…' }).click();
    const restaurer = page.getByRole('dialog', { name: 'Restaurer une sauvegarde' });
    await app.evaluate(({ dialog }, p) => {
      (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
    }, copie);
    await restaurer.getByRole('button', { name: 'Parcourir…' }).first().click();
    await restaurer.getByLabel('Mot de passe de la sauvegarde').fill(PHRASE);
    await restaurer.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
    await expect(restaurer.getByText('Sauvegarde valide.')).toBeVisible();
    await expect(restaurer.getByRole('radio', { name: 'À l’identique' })).toBeChecked();
    const fichier = copie.replace(...CLE_USB);
    // La fenêtre descend jusqu'au dernier champ : la phrase qui rassure se lit juste au-dessus.
    await restaurer.getByText('Dossier inexistant ou vide.').evaluate((el) => (el as unknown as { scrollIntoView(o: { block: 'end' }): void }).scrollIntoView({ block: 'end' }));
    await photo('img-restauration', [CLE_USB], [
      [restaurer.getByLabel('Fichier de sauvegarde'), fichier],
      [restaurer.getByLabel('Dossier du nouvel Espace de travail'), `${DOCUMENTS}Mes projets (restauré)`],
    ]);
  } finally {
    await app.close().catch(() => undefined);
  }
});
