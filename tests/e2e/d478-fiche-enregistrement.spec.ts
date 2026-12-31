/**
 * D-478 (ERG-07) — « Tout s'enregistre seul » dans la fiche d'un élément existant, sur l'application assemblée. Données fictives.
 *
 * 1. Texte enregistré en quittant le champ, liste dès le choix, long texte pendant une pause ; rien n'est envoyé sans changement ; une
 *    seule phrase, « Enregistré à … », sans bouton « Enregistrer » ; le curseur reste où la personne l'a mis.
 * 2. Saisie incohérente : gardée à l'écran, message sous le champ, les autres champs s'enregistrent ; la garde de sortie le dit.
 * 3. « Annuler la dernière modification » remet la valeur d'avant ; l'historique garde tout et se lit d'un coup d'œil.
 * 4. Changement de statut : la saisie en cours part d'abord, puis les conditions sont relues.
 * 5. Fermeture de la fenêtre, curseur dans un champ : la saisie est retrouvée au lancement suivant.
 * 6. Élément supprimé, projet clôturé : lecture seule, aucune écriture.
 * 7. Espace verrouillé tout seul (D-481), curseur dans un champ : la saisie est enregistrée ; celle qui ne peut pas l'être, et elle seule,
 *    est proposée à la réouverture.
 * 8. « Supprimer » aussitôt après une saisie du titre : la question et le message nomment le nouveau titre.
 * 9. Échap tapé à l'instant où une fenêtre paraît la ferme, et elle seule.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, reglerRappels, sandbox, shot, type Sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';
import { attendreEnregistre, fermerFiche, phraseFiche } from './helpers/fiche';
import { pickPerson } from './helpers/personne';
import { appelPont as api } from './helpers/pont';
import { tousLesProjets } from './helpers/projets-filtre';

interface ItemLite {
  id: string;
  rev: number;
  ref: string;
  title: string;
  state: string;
  fields: Record<string, unknown>;
}

const lu = (page: Page, id: string) => api<ItemLite>(page, 'items.get', { id });
const HEURE = /^Enregistré à \d{1,2} h \d{2}$/;

async function ouvrirActions(page: Page): Promise<void> {
  await rubrique(page, 'Projets');
  await tousLesProjets(page);
  await page.locator('.project-card', { hasText: 'Alpha' }).click();
  await ongletProjet(page, 'Actions');
}

/** `retenu` : le poste se souvient du mot de passe (relance sans le ressaisir) ; sans cela, l'espace se verrouille tout seul. */
async function preparer(s: Sandbox, retenu = true): Promise<{ app: ElectronApplication; page: Page; projet: { id: string }; a1: ItemLite }> {
  const { app, page } = await launch(s);
  page.setDefaultTimeout(8_000);
  await reglerRappels(page, { background: false }); // la croix ferme l'application au lieu de cacher la fenêtre
  await page.getByLabel('Nom de l’Espace de travail').fill('Fiche');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Fiche'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  if (retenu) await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toBeVisible();
  const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  const a1 = await api<ItemLite>(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Commander le matériel', fields: { debut: '2027-01-04', echeance: '2027-01-15' } });
  await ouvrirActions(page);
  return { app, page, projet, a1 };
}

const ouvrirFiche = async (page: Page, nom: string | RegExp): Promise<Locator> => {
  await page.locator('.view-list').getByRole('button', { name: nom }).first().click();
  const fiche = page.getByRole('dialog');
  await expect(phraseFiche(fiche)).toBeVisible();
  return fiche;
};

test('D-478 : chaque champ s’enregistre seul, se corrige, s’annule et reste lisible dans l’historique', async () => {
  test.setTimeout(150_000);
  const s = sandbox();
  const { app, page, projet, a1 } = await preparer(s);
  try {
    // --- 1. Rien sans changement, puis texte, liste et long texte.
    const fiche = await ouvrirFiche(page, 'Commander le matériel');
    const titre = fiche.locator('#item-title');
    await expect(fiche.getByRole('button', { name: /^Enregistrer$/ })).toHaveCount(0);
    await expect(phraseFiche(fiche)).toHaveText('Chaque champ s’enregistre quand vous le quittez.');
    // D-886 : la fiche s'ouvre sur son titre affiché (D-1314), une touche tapée ne change pas le titre ; Tab et Maj + Tab restent dans la fiche.
    await expect(fiche.locator('.modal-header h2')).toBeFocused();
    await page.keyboard.type('zz ');
    await expect(titre).toHaveValue('Commander le matériel');
    await page.keyboard.press('Shift+Tab');
    await expect(fiche.locator('.modal-footer').getByRole('button', { name: 'Fermer' })).toBeFocused();
    await page.keyboard.press('Tab');
    // Le premier bouton de l'en-tête : les outils de la fiche (D-1385), puis la croix.
    await expect(fiche.locator('.modal-header button:not([disabled])').first()).toBeFocused();
    await titre.focus();
    await page.keyboard.press('Tab');
    await expect(phraseFiche(fiche)).toHaveAttribute('data-save-state', 'idle');
    expect((await lu(page, a1.id)).rev).toBe(a1.rev);

    await titre.click();
    await page.keyboard.press('End');
    await page.keyboard.type(' informatique');
    await expect(phraseFiche(fiche)).toHaveText('Votre saisie s’enregistre en quittant le champ.');
    expect((await lu(page, a1.id)).title).toBe('Commander le matériel');
    await fiche.locator('#item-f-priorite').focus(); // la personne passe au champ suivant
    await expect(phraseFiche(fiche)).toHaveText(HEURE);
    await expect(fiche.locator('#item-f-priorite')).toBeFocused();
    expect((await lu(page, a1.id)).title).toBe('Commander le matériel informatique');
    await expect(fiche.getByTestId('item-save-live')).toHaveText('Modifications enregistrées.');

    await fiche.locator('#item-f-priorite').selectOption('haute');
    await expect.poll(async () => (await lu(page, a1.id)).fields.priorite).toBe('haute');

    // Long texte : part pendant une pause, sans que le curseur quitte le champ ni que le texte tapé ensuite se perde.
    const description = fiche.getByTestId('rich-editor-input');
    await description.click();
    await page.keyboard.type('Deux postes');
    await expect.poll(async () => (await lu(page, a1.id)).fields.description).toBe('Deux postes');
    await expect(description).toBeFocused();
    await page.keyboard.type(' et un écran');
    await expect(description).toHaveText('Deux postes et un écran');
    await attendreEnregistre(fiche);
    expect((await lu(page, a1.id)).fields.description).toBe('Deux postes et un écran');
    await shot(page, 'd478-01-enregistre', { hideNotifications: true });

    // --- 2. Échéance avant le début : gardée, dite sous le champ ; la priorité s'enregistre quand même.
    await fiche.locator('#item-f-echeance').fill('2027-01-01');
    await expect(fiche.locator('.field-error')).toContainText('L’échéance ne peut pas précéder la date de début.');
    await expect(phraseFiche(fiche)).toContainText('Non enregistré : « Échéance », à corriger. Le reste est enregistré.');
    await fiche.locator('#item-f-priorite').selectOption('basse');
    await expect.poll(async () => (await lu(page, a1.id)).fields.priorite).toBe('basse');
    await expect(fiche.locator('#item-f-echeance')).toHaveValue('2027-01-01');
    expect((await lu(page, a1.id)).fields.echeance).toBe('2027-01-15');
    await shot(page, 'd478-02-a-corriger', { hideNotifications: true });
    await fiche.locator('.modal-footer').getByRole('button', { name: 'Fermer', exact: true }).click();
    const quitter = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
    await expect(quitter).toContainText('Échéance');
    await shot(page, 'd478-03-garde', { hideNotifications: true });
    await quitter.getByRole('button', { name: 'Continuer la saisie' }).click();
    await expect(fiche.locator('#item-f-echeance')).toBeFocused();
    await fiche.locator('#item-f-echeance').fill('2027-01-20');
    await attendreEnregistre(fiche);
    await expect(fiche.locator('.field-error')).toHaveCount(0);

    // --- 3. Annuler : l'échéance d'avant revient, puis la priorité ; l'historique garde les valeurs perdues.
    const annuler = fiche.getByRole('button', { name: 'Annuler la dernière modification' });
    await annuler.click();
    await expect(fiche.locator('#item-f-echeance')).toHaveValue('2027-01-15');
    await expect(phraseFiche(fiche)).toContainText('Valeur d’avant remise : « Échéance ».');
    await annuler.click();
    await expect(fiche.locator('#item-f-priorite')).toHaveValue('haute');
    expect((await lu(page, a1.id)).fields).toMatchObject({ echeance: '2027-01-15', priorite: 'haute' });
    const historique = fiche.locator('.history-list');
    await expect(historique.locator('> li')).toHaveCount(2); // une série de modifications, puis la création
    await historique.locator('summary').first().click();
    await expect(historique).toContainText('20/01/2027');
    await shot(page, 'd478-04-historique', { hideNotifications: true });
    // Le Journal, lui, garde chaque écriture.
    const evenements = await api<unknown[]>(page, 'history.list', { entityId: a1.id, limit: 50 });
    expect(evenements.length).toBeGreaterThanOrEqual(8);

    // Entrée dans un champ : la saisie s'enregistre, la fiche reste ouverte. Date à moitié tapée puis Échap : la fiche prévient.
    await titre.fill('Commander tout le matériel informatique');
    await titre.press('Enter');
    await expect(phraseFiche(fiche)).toHaveText(HEURE);
    await expect(titre).toBeFocused();
    await titre.fill('Commander le matériel informatique');
    await attendreEnregistre(fiche);
    await fiche.locator('#item-f-debut').fill('');
    await attendreEnregistre(fiche);
    await fiche.locator('#item-f-debut').focus();
    await page.keyboard.type('12');
    await page.keyboard.press('Escape');
    await expect(quitter).toContainText('Début');
    await quitter.getByRole('button', { name: 'Continuer la saisie' }).click();
    await fiche.locator('#item-f-debut').fill('2027-01-04');
    await attendreEnregistre(fiche);
    await fermerFiche(fiche);

    // --- 4. Statut : la saisie en cours part avant, les conditions suivent.
    const d1 = await api<ItemLite>(page, 'items.create', { projectId: projet.id, typeKey: 'decision', title: 'Choisir le fournisseur', fields: {} });
    await ongletProjet(page, 'Registre des décisions');
    await page.locator('tr[data-item-ref="D-1"]').getByRole('button', { name: 'Choisir le fournisseur' }).click();
    const decider = fiche.getByRole('button', { name: 'Enregistrer la décision' });
    await expect(decider).toBeDisabled();
    await pickPerson(fiche.getByLabel('Décideur'), 'Alex');
    await fiche.getByLabel('Date de décision').fill('2026-12-15'); // déjà passée : une date à venir demande une confirmation (D-1375)
    await expect(decider).toBeEnabled();
    await fiche.locator('#item-title').fill('Choisir le fournisseur principal');
    await decider.click(); // le titre est encore sous le curseur
    await expect(fiche.locator('[data-state="prise"]')).toBeVisible();
    expect(await lu(page, d1.id)).toMatchObject({ title: 'Choisir le fournisseur principal', state: 'prise' });
    await fermerFiche(fiche);

    // --- 6. Supprimé pendant que la fiche est ouverte : lecture seule, rien n'est écrit ; puis projet clôturé.
    await ongletProjet(page, 'Actions');
    await ouvrirFiche(page, /Commander le matériel/);
    const avant = await lu(page, a1.id);
    await api(page, 'items.delete', { id: a1.id, rev: avant.rev });
    await expect(fiche.getByTestId('deleted-item-banner')).toBeVisible();
    await expect(titre).toBeDisabled();
    const supprime = await lu(page, a1.id);
    await page.keyboard.press('Escape');
    await expect(fiche).toBeHidden();
    expect((await lu(page, a1.id)).rev).toBe(supprime.rev);
  } finally {
    await app.close();
  }
});

test('D-478 : fenêtre fermée avec le curseur dans un champ, la saisie est enregistrée', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const debut = await preparer(s);
  const fiche = await ouvrirFiche(debut.page, 'Commander le matériel');
  await fiche.locator('#item-title').click();
  await debut.page.keyboard.press('End');
  await debut.page.keyboard.type(' avant la fermeture');
  const closed = debut.page.waitForEvent('close');
  await debut.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
  await closed;
  await debut.app.close().catch(() => undefined);

  const { app, page } = await launch(s);
  try {
    await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toBeVisible();
    await expect.poll(async () => (await lu(page, debut.a1.id)).title).toBe('Commander le matériel avant la fermeture');
    // Projet clôturé : la fiche se lit, aucun champ ne se modifie, aucun geste d'enregistrement ni d'annulation.
    const { project } = await api<{ project: { id: string; rev: number } }>(page, 'projects.get', { id: debut.projet.id });
    await api(page, 'projects.close', { id: project.id, rev: project.rev, kind: 'approved', comment: 'Clôture pour l’essai.' });
    const avant = await lu(page, debut.a1.id);
    await ouvrirActions(page);
    await page.locator('.view-list').getByRole('button', { name: /Commander le matériel/ }).first().click();
    const lecture = page.getByRole('dialog');
    await expect(lecture).toContainText('Consultation seule.');
    await expect(lecture.locator('#item-title')).toBeDisabled();
    await expect(lecture.getByRole('button', { name: 'Annuler la dernière modification' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(lecture).toBeHidden();
    expect((await lu(page, debut.a1.id)).rev).toBe(avant.rev);
  } finally {
    await app.close();
  }
});

test('D-478 et D-481 : espace verrouillé avec le curseur dans la fiche, rien n’est perdu et seul le non enregistré est proposé', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page, a1 } = await preparer(s, false);
  const verrouiller = async () => {
    await app.evaluate(({ powerMonitor }) => void (powerMonitor as unknown as { emit(n: string): boolean }).emit('lock-screen'));
    await expect(page.locator('[data-workspace-locked]')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  };
  const rouvrir = async () => {
    const cle = page.locator('[data-workspace-key-prompt]');
    await cle.locator('input[type="password"]').first().fill('essai-chiffrement');
    await cle.getByRole('button', { name: /Ouvrir/ }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Fiche');
    await app.evaluate(({ powerMonitor }) => void (powerMonitor as unknown as { emit(n: string): boolean }).emit('unlock-screen'));
  };
  const copie = page.locator('[data-unsaved-copy]');
  try {
    // Priorité et date déjà enregistrées, titre encore sous le curseur : tout est dans la fiche, rien n'est proposé.
    let fiche = await ouvrirFiche(page, 'Commander le matériel');
    await fiche.locator('#item-f-priorite').selectOption('haute');
    await fiche.locator('#item-f-echeance').fill('2027-01-22');
    await attendreEnregistre(fiche);
    await fiche.locator('#item-title').click();
    await page.keyboard.press('End');
    await page.keyboard.type(' avant le verrouillage');
    expect((await lu(page, a1.id)).title).toBe('Commander le matériel');
    await verrouiller();
    await rouvrir();
    expect(await lu(page, a1.id)).toMatchObject({ title: 'Commander le matériel avant le verrouillage', fields: { priorite: 'haute', echeance: '2027-01-22' } });
    await expect(copie).toHaveCount(0);

    // Échéance avant le début (refusée), description en cours : la description s'enregistre, l'échéance est seule proposée.
    await ouvrirActions(page);
    fiche = await ouvrirFiche(page, /avant le verrouillage/);
    await fiche.locator('#item-f-priorite').selectOption('basse');
    await fiche.locator('#item-f-echeance').fill('2027-01-01');
    await expect(fiche.locator('.field-error')).toBeVisible();
    await fiche.getByTestId('rich-editor-input').click();
    await page.keyboard.type('Deux postes');
    expect((await lu(page, a1.id)).fields.description ?? null).toBeNull();
    await verrouiller();
    await rouvrir();
    expect((await lu(page, a1.id)).fields).toMatchObject({ priorite: 'basse', echeance: '2027-01-22', description: 'Deux postes' });
    await expect(copie).toHaveCount(1);
    await expect(copie).toContainText('Échéance');
    await expect(copie).toContainText(/2027-01-01|01\/01\/2027/);
    await expect(copie).not.toContainText('Priorité');
    await expect(copie).not.toContainText('Deux postes');
    await shot(page, 'd478-05-saisie-retrouvee', { hideNotifications: true });
    const oublier = async () => {
      await copie.getByRole('button', { name: 'Supprimer cette saisie…' }).click();
      await page.getByRole('dialog', { name: 'Supprimer cette saisie ?' }).getByRole('button', { name: 'Supprimer' }).click();
      await expect(copie).toHaveCount(0);
    };
    await oublier();

    // Échéance refusée mais égale à celle de l'ouverture, et nom d'une nouvelle personne pas encore ajouté : tous deux proposés.
    await ouvrirActions(page);
    fiche = await ouvrirFiche(page, /avant le verrouillage/);
    await fiche.locator('#item-f-echeance').fill('2027-03-01');
    await attendreEnregistre(fiche);
    await fiche.locator('#item-f-debut').fill('2027-02-01');
    await attendreEnregistre(fiche);
    await fiche.locator('#item-f-echeance').fill('2027-01-22');
    await expect(fiche.locator('.field-error')).toBeVisible();
    await fiche.getByLabel('Responsable', { exact: true }).selectOption({ label: 'Ajouter une personne…' });
    await fiche.getByLabel('Nom de la nouvelle personne').fill('Martin');
    await verrouiller();
    await rouvrir();
    expect((await lu(page, a1.id)).fields).toMatchObject({ debut: '2027-02-01', echeance: '2027-03-01' });
    await expect(copie).toContainText('2027-01-22');
    await expect(copie).toContainText('Martin');
    await expect(copie).not.toContainText('Début');
    await oublier();

    // Date à moitié tapée, autre champ enregistré : dite dans l'encadré, son texte ne peut pas être lu.
    await ouvrirActions(page);
    fiche = await ouvrirFiche(page, /avant le verrouillage/);
    await fiche.locator('#item-f-debut').fill('');
    await attendreEnregistre(fiche);
    await fiche.locator('#item-f-priorite').selectOption('haute');
    await attendreEnregistre(fiche);
    await fiche.locator('#item-f-debut').focus();
    await page.keyboard.type('12');
    await verrouiller();
    await rouvrir();
    await expect(copie).toContainText('Début');
    await expect(copie).toContainText('Saisie incomplète : à retaper.');
    await expect(copie).not.toContainText('Priorité');
  } finally {
    await app.close();
  }
});

test('D-478 : « Supprimer » aussitôt après une saisie du titre nomme le nouveau titre', async () => {
  test.setTimeout(90_000);
  const s = sandbox();
  const { app, page, a1 } = await preparer(s);
  try {
    const fiche = await ouvrirFiche(page, 'Commander le matériel');
    await fiche.locator('#item-title').fill('Commander le câblage');
    await fiche.getByRole('button', { name: 'Supprimer', exact: true }).click();
    const question = page.getByRole('dialog').filter({ hasText: 'Supprimer cet élément ?' }).last();
    await expect(question).toContainText(`Supprimer ${a1.ref} « Commander le câblage » ?`);
    await question.getByRole('button', { name: 'Supprimer l’élément' }).click();
    await expect(page.getByText(`« Commander le câblage » est dans la corbeille (${a1.ref})`).first()).toBeVisible();
    expect((await lu(page, a1.id)).title).toBe('Commander le câblage');
  } finally {
    await app.close();
  }
});

test('Échap tapé à l’instant où une fenêtre paraît la ferme, elle seule', async () => {
  test.setTimeout(90_000);
  const s = sandbox();
  const { app, page, a1 } = await preparer(s);
  try {
    const fiche = await ouvrirFiche(page, 'Commander le matériel');
    // La question s'ouvre après un appel ; la touche part dès qu'elle est dans la page, avant tout autre travail de l'écran.
    await page.evaluate(`(() => {
      window.echapEnvoyes = 0;
      new MutationObserver((_, o) => {
        if (![...document.querySelectorAll('[role="dialog"] h2')].some((h) => h.textContent === 'Supprimer cet élément ?')) return;
        o.disconnect();
        window.echapEnvoyes += 1;
        document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      }).observe(document.body, { childList: true, subtree: true });
    })()`);
    const supprimer = fiche.getByRole('button', { name: 'Supprimer', exact: true });
    await supprimer.click();
    await expect.poll(() => page.evaluate('window.echapEnvoyes')).toBe(1);
    await expect(page.getByRole('dialog', { name: 'Supprimer cet élément ?' })).toHaveCount(0);
    await expect(phraseFiche(fiche)).toBeVisible();
    await expect(supprimer).toBeFocused();
    expect((await lu(page, a1.id)).title).toBe('Commander le matériel');
  } finally {
    await app.close();
  }
});
