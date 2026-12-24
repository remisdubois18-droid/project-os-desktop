/**
 * D-537 : « À vérifier » dans l'application assemblée, avec une partie locale de l'équipe simulée (`helpers/equipe.ts`). Prouve ce que la personne
 * lit et ce que chaque geste demande ; ce que ces gestes font entre ordinateurs est prouvé par `tests/integration/equipe-a-verifier*.test.ts`.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { TeamReviewEntry, TeamReviewView } from '../../src/core/contracts/api/team-review';
import { launch, sandbox, shot } from './app';
import { dernierAppel, echange, equipe, installerEquipe, repondre } from './helpers/equipe';
import { rubrique } from './helpers/espaces';
import { appelPont } from './helpers/pont';
import { phrasesARevoir } from './helpers/phrases';

const il_y_a = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const vue = (entries: TeamReviewEntry[]): TeamReviewView => ({ entries, total: entries.length, mine: entries.filter((e) => e.mine).length });
const VIDE = vue([]);

interface Monde {
  app: ElectronApplication;
  page: Page;
  desaccord: TeamReviewEntry;
  refusee: TeamReviewEntry;
  retiree: TeamReviewEntry;
  numero: TeamReviewEntry;
}

async function ouvrir(): Promise<Monde> {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(8_000);
  await page.getByLabel('Nom de l’Espace de travail').fill('Bureau');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Bureau'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toBeVisible();
  const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte du portail', methodKey: 'builtin.simple', fields: {} });
  const { id: itemId } = await appelPont<{ id: string }>(page, 'items.create', { projectId, typeKey: 'action', title: 'Écrire le cahier des charges' });
  const base = { mark: 'vu-1', projectId, projectName: 'Refonte du portail', itemId, subject: 'A-1 « Écrire le cahier des charges »', field: null, shown: null, others: [], lines: [], more: false, mine: true } satisfies Partial<TeamReviewEntry>;
  const desaccord: TeamReviewEntry = {
    ...base,
    id: 'valeur',
    kind: 'value',
    field: 'Échéance',
    message: 'Deux personnes ont changé cette valeur en même temps.',
    shown: { key: 'n', text: '15/01/2027', memberName: 'Nadia Leroy', mine: false, at: il_y_a(12) },
    others: [{ key: 'c', text: '29/01/2027', memberName: 'Camille Martin', mine: true, at: il_y_a(20) }],
    at: il_y_a(12),
    actions: ['shown', 'other'],
  };
  const refusee: TeamReviewEntry = { ...base, id: 'refusee', kind: 'refused', message: 'L’équipe n’a pas retenu cette saisie. Votre accès à ce projet avait changé.', lines: [{ label: 'Titre', text: 'Écrire et relire le cahier des charges', now: 'Écrire le cahier des charges' }], at: il_y_a(90), actions: ['again', 'seen'] };
  const retiree: TeamReviewEntry = { ...base, id: 'retiree', kind: 'removed', message: 'Nadia Leroy a supprimé cet élément pendant que vous le modifiiez. Il est resté.', at: il_y_a(200), actions: ['seen', 'delete'] };
  const numero: TeamReviewEntry = { ...base, id: 'numero', kind: 'moved', message: 'Sa référence était A-1. Elle est devenue A-2, car une autre fiche portait déjà ce numéro.', at: il_y_a(300), actions: ['seen'] };
  await installerEquipe(app, { 'team.overview': { data: equipe() }, 'team.exchange': { data: echange() }, 'team.review': { data: vue([desaccord, refusee, retiree, numero]) } });
  return { app, page, desaccord, refusee, retiree, numero };
}

/** Réponse à un geste : la liste relue ensuite est la même. */
const apres = (v: TeamReviewView) => ({ data: v, next: { 'team.review': v } as never });

test('le bandeau mène à l’onglet ; choisir une valeur, refaire, supprimer quand même, ranger un avis', async () => {
  const { app, page, desaccord, refusee, retiree, numero } = await ouvrir();
  try {
    await rubrique(page, 'Projets');
    const bandeau = page.getByTestId('team-banner');
    await expect(bandeau).toContainText('4 saisies de l’équipe sont à vérifier.', { timeout: 40_000 });
    await bandeau.getByRole('button', { name: 'Ouvrir « Équipe »' }).click();
    await expect(page.getByRole('tab', { name: 'À vérifier (4)' })).toHaveAttribute('aria-selected', 'true');
    const carte = page.locator('[data-review="value"]');
    await expect(page.locator('.team-review-card', { has: carte })).toContainText('Échéance · Refonte du portail');
    await expect(carte.locator('[data-review-value="15/01/2027"]')).toContainText('Nadia Leroy, il y a 12 minutes · Affichée');
    await expect(carte.locator('[data-review-value="29/01/2027"]')).toContainText('Vous, il y a 20 minutes');
    await expect(page.locator('[data-review="refused"]')).toContainText('Dans le projet : Écrire le cahier des charges');
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-a-verifier', { hideNotifications: true });

    // Un refus lisible laisse la liste en place.
    await repondre(app, { 'team.settleReview': { refus: 'Cette saisie a changé entre-temps. Relisez-la avant de choisir.' } });
    await carte.getByRole('button', { name: /^Prendre votre valeur/ }).click();
    // Le refus se lit dans la carte, pas en tête de la liste.
    await expect(carte.getByText('Cette saisie a changé entre-temps. Relisez-la avant de choisir.')).toBeVisible();
    await expect(carte).toBeVisible();
    await repondre(app, { 'team.settleReview': apres(vue([refusee, retiree, numero])) });
    await carte.getByRole('button', { name: /^Prendre votre valeur/ }).click();
    await expect(carte).toHaveCount(0);
    expect(await dernierAppel(app, 'team.settleReview')).toEqual({ id: desaccord.id, mark: 'vu-1', choice: { kind: 'other', key: 'c' } });

    await repondre(app, { 'team.proposeAgain': apres(vue([retiree, numero])) });
    await page.getByRole('button', { name: /^Proposer à nouveau/ }).click();
    await expect(page.locator('[data-review="refused"]')).toHaveCount(0);
    expect(await dernierAppel(app, 'team.proposeAgain')).toEqual({ id: 'refusee', mark: 'vu-1' });

    await repondre(app, { 'team.settleReview': apres(vue([numero])) });
    await page.getByRole('button', { name: /^Supprimer quand même/ }).click();
    const demande = page.getByRole('dialog', { name: 'Supprimer quand même ?' }).or(page.getByRole('alertdialog', { name: 'Supprimer quand même ?' }));
    await demande.getByRole('button', { name: 'Supprimer', exact: true }).click();
    await expect(page.locator('[data-review="removed"]')).toHaveCount(0);
    expect(await dernierAppel(app, 'team.settleReview')).toEqual({ id: 'retiree', mark: 'vu-1', choice: { kind: 'delete' } });

    await repondre(app, { 'team.readReview': apres(VIDE) });
    await page.getByRole('button', { name: /^C’est vu/ }).click();
    await expect(page.getByText('Rien à vérifier')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'À vérifier', exact: true })).toBeVisible();
    expect(await dernierAppel(app, 'team.readReview')).toEqual({ entries: [{ id: 'numero', mark: 'vu-1' }] });
    await rubrique(page, 'Projets');
    await expect(page.getByTestId('team-banner')).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test('la fiche montre son désaccord, et il se règle sur place', async () => {
  const { app, page, desaccord } = await ouvrir();
  await repondre(app, { 'team.review': { data: vue([desaccord]) } });
  try {
    await rubrique(page, 'Équipe');
    await page.getByRole('tab', { name: /^À vérifier/ }).click();
    await page.getByRole('button', { name: 'A-1 « Écrire le cahier des charges »', exact: true }).click();
    const avis = page.getByTestId('item-review');
    await expect(avis).toContainText('Échéance');
    await expect(avis.getByRole('button', { name: /^Garder la valeur affichée/ })).toBeEnabled();
    await shot(page, 'equipe-a-verifier-fiche', { hideNotifications: true });
    await repondre(app, { 'team.settleReview': apres(VIDE) });
    await avis.getByRole('button', { name: /^Garder la valeur affichée/ }).click();
    await expect(avis).toHaveCount(0);
    expect(await dernierAppel(app, 'team.settleReview')).toEqual({ id: 'valeur', mark: 'vu-1', choice: { kind: 'shown' } });
    // Fermer la fiche ramène à la liste, pas au projet.
    await page.getByRole('dialog').getByRole('button', { name: 'Fermer', exact: true }).first().click();
    await expect(page.getByRole('tab', { name: 'À vérifier', exact: true })).toHaveAttribute('aria-selected', 'true');
  } finally {
    await app.close();
  }
});

test('des temps arrivés après un retrait : les ajouter au projet, ou les écarter', async () => {
  const { app, page, refusee } = await ouvrir();
  const temps: TeamReviewEntry = {
    ...refusee,
    id: 'temps',
    kind: 'late',
    itemId: null,
    mine: false,
    subject: 'Temps de Nadia Leroy',
    message: 'L’accès de Nadia Leroy au projet ne permettait pas de noter ces temps. Ils ne comptent pas dans le projet. Si ce travail a bien été fait, ajoutez-les.',
    lines: [
      { label: '16/11/2026, A-1 « Écrire le cahier des charges »', text: '6 j', now: '5 j' },
      { label: '17/11/2026, A-1 « Écrire le cahier des charges »', text: '2 j', now: null },
    ],
    actions: ['again', 'seen'],
  };
  await repondre(app, { 'team.review': { data: { ...vue([temps]), mine: 1 } } });
  try {
    await rubrique(page, 'Équipe');
    await page.getByRole('tab', { name: /^À vérifier/ }).click();
    const carte = page.locator('[data-review="late"]');
    await expect(page.locator('.team-review-card', { has: carte })).toContainText('Temps de Nadia Leroy');
    await expect(carte).toContainText('2 j');
    // Ce choix-là ne se range pas d'un clic avec les avis.
    await expect(page.getByRole('main').getByRole('button', { name: /Proposer à nouveau|C’est vu|Tout/ })).toHaveCount(0);
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-a-verifier-temps', { hideNotifications: true });
    await repondre(app, { 'team.readReview': apres(vue([temps])) });
    await carte.getByRole('button', { name: /^Écarter/ }).click();
    const question = page.getByRole('dialog', { name: 'Écarter ces temps ?' });
    await expect(question).toContainText('elle ne reçoit pas d’avis');
    expect(await dernierAppel(app, 'team.readReview')).toBeUndefined();
    await question.getByRole('button', { name: 'Écarter', exact: true }).click();
    await expect.poll(() => dernierAppel(app, 'team.readReview')).toEqual({ entries: [{ id: 'temps', mark: 'vu-1' }] });
    await repondre(app, { 'team.proposeAgain': apres(VIDE) });
    await carte.getByRole('button', { name: /^Ajouter au projet/ }).click();
    await expect(page.getByText('Rien à vérifier')).toBeVisible();
    expect(await dernierAppel(app, 'team.proposeAgain')).toEqual({ id: 'temps', mark: 'vu-1' });
  } finally {
    await app.close();
  }
});
