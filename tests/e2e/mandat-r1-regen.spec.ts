/**
 * Mandat D-288, tranche r1-regen (RD-3g, UC-32) — parcours réels dans l'application assemblée : « Régénérer le brouillon
 * du compte rendu sans perdre les corrections ».
 * (a) Claire corrige « Déploiement lundi » en « Déploiement jeudi », enregistre ; une note arrive au point « Planning » et
 *     Marie Martin rejoint les participants ; « Régénérer » : la correction reste, la note arrive, phrase d'état chiffrée.
 *     Avant d'enregistrer, le bouton est grisé (« Enregistrez d'abord vos corrections »).
 * (d) Conflit (Marie Martin a changé la même phrase dans les notes du point) : fenêtre aux deux textes ; « Annuler » ne
 *     change rien, le focus revient au bouton.
 * (b) Même conflit, au clavier seul : « Garder ma correction » (Espace), Tab jusqu'à « Appliquer », Entrée ; puis publication v1.
 * (c) Panne : fermeture de l'application après une correction enregistrée, réouverture, régénération : correction gardée.
 * Données fictives ; données de la réunion posées par l'API du pont (comme les autres parcours), gestes du brouillon à l'écran.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

interface Seeded {
  meetingId: string;
  planningId: string;
  recetteId: string;
}

/** Espace, projet « Refonte », réunion R-1 : « Planning » (sans note), « Recette métier » (deux lignes), brouillon généré. */
async function seed(page: Page, root: string): Promise<Seeded> {
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace CR');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(root, 'Espace CR'));
  await page.getByLabel('Votre nom').fill('Claire');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace CR');
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte', methodKey: 'builtin.simple' });
  const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité', date: '2026-12-08' });
  const planning = await api<{ id: string }>(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Planning' });
  const recette = await api<{ id: string }>(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Recette métier' });
  await api(page, 'meetings.updateAgendaPoint', { id: recette.id, notes: 'Déploiement lundi\nRecette par Marie' });
  await api(page, 'meetings.generateMinutes', { meetingId: meeting.id });
  return { meetingId: meeting.id, planningId: planning.id, recetteId: recette.id };
}

/** Ouvre l'onglet « Compte rendu » de R-1. */
async function openMinutes(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: /Refonte/ }).first().click();
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await r1.getByRole('tab', { name: 'Compte rendu' }).click();
  await expect(r1.locator('#meetings-min-faits')).toBeVisible();
  return r1;
}

/** Correction de Claire à l'écran : « Déploiement lundi » → « Déploiement jeudi », puis « Enregistrer les corrections ». */
async function correctAndSave(page: Page, r1: Locator): Promise<void> {
  const faits = r1.locator('#meetings-min-faits');
  await expect(faits).toHaveValue(/Déploiement lundi/);
  const before = await faits.inputValue();
  await faits.fill(before.replace('Déploiement lundi', 'Déploiement jeudi'));
  // Corrections non enregistrées : « Régénérer » est grisé, avec la raison.
  const regen = r1.getByRole('button', { name: 'Régénérer à partir de la réunion' });
  await expect(regen).toBeDisabled();
  await expect(r1).toContainText('Enregistrez d’abord vos corrections');
  await shot(page, 'r1-regen-01-corrections-non-enregistrees', { hideNotifications: true });
  await r1.getByRole('button', { name: 'Enregistrer les corrections' }).click();
  await expect(regen).toBeEnabled();
}

async function askRegeneration(r1: Locator): Promise<void> {
  await r1.getByRole('button', { name: 'Régénérer à partir de la réunion' }).click();
  await expect(r1.locator('[data-regenerate-confirm="base"]')).toContainText('Vos corrections enregistrées seront gardées quand c’est possible. En cas de doute, Project OS vous demandera.');
  await r1.getByRole('button', { name: 'Confirmer la régénération' }).click();
}

test('régénérer sans perdre les corrections : geste, conflit (annuler puis garder), publication', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    const seeded = await seed(page, s.workspaces);
    const r1 = await openMinutes(page);

    // (a) Le geste : correction enregistrée, note au point « Planning », nouvelle participante, régénération.
    await correctAndSave(page, r1);
    await api(page, 'meetings.updateAgendaPoint', { id: seeded.planningId, notes: 'Jalon reporté' });
    await api(page, 'meetings.addParticipant', { meetingId: seeded.meetingId, name: 'Marie Martin' });
    await askRegeneration(r1);
    await expect(r1.locator('[data-regeneration-summary]')).toHaveText('1 correction gardée, 1 section reprise de la réunion.');
    const faits = r1.locator('#meetings-min-faits');
    await expect(faits).toHaveValue(/Déploiement jeudi/);
    await expect(faits).toHaveValue(/Jalon reporté/);
    await expect(faits).not.toHaveValue(/Déploiement lundi/);
    await expect(r1.locator('#meetings-min-participants')).toHaveValue(/Marie Martin/);
    await shot(page, 'r1-regen-02-correction-gardee');

    // (d) Conflit : Marie Martin a changé la même phrase dans les notes du point. « Annuler » : rien ne change.
    await api(page, 'meetings.updateAgendaPoint', { id: seeded.recetteId, notes: 'Déploiement mardi\nRecette par Marie' });
    const revBefore = (await api<{ minutesDraft: { rev: number } }>(page, 'meetings.get', { meetingId: seeded.meetingId })).minutesDraft.rev;
    const textBefore = await faits.inputValue();
    await askRegeneration(r1);
    const dialog = page.getByRole('dialog', { name: 'Régénérer : vos choix' });
    await expect(dialog).toBeVisible();
    const conflict = dialog.locator('[data-conflict="faits"]');
    await expect(conflict.locator('[data-side="mine"]')).toContainText('Déploiement jeudi');
    await expect(conflict.locator('[data-side="theirs"]')).toContainText('Déploiement mardi');
    await expect(dialog.getByRole('button', { name: 'Appliquer' })).toBeDisabled();
    await shot(page, 'r1-regen-03-conflit');
    await dialog.getByRole('button', { name: 'Annuler' }).click();
    await expect(dialog).toBeHidden();
    await expect(r1.getByRole('button', { name: 'Régénérer à partir de la réunion' })).toBeFocused();
    expect((await api<{ minutesDraft: { rev: number } }>(page, 'meetings.get', { meetingId: seeded.meetingId })).minutesDraft.rev).toBe(revBefore);
    await expect(faits).toHaveValue(textBefore);

    // (b) Même conflit, au clavier : « Garder ma correction », « Appliquer » ; puis publication de la version 1.
    await askRegeneration(r1);
    await expect(dialog).toBeVisible();
    // Clavier seul : la fenêtre pose le focus sur le premier choix ; Espace le coche ; Tab jusqu'à « Appliquer » ; Entrée.
    await expect(conflict.getByLabel('Garder ma correction')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(conflict.getByLabel('Garder ma correction')).toBeChecked();
    const apply = dialog.getByRole('button', { name: 'Appliquer' });
    for (let i = 0; i < 6 && !(await apply.evaluate((el) => el === el.ownerDocument.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(apply).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeHidden();
    await expect(faits).toHaveValue(/Déploiement jeudi/);
    await expect(faits).not.toHaveValue(/Déploiement mardi/);
    await expect(r1.locator('[data-regeneration-summary]')).toContainText('1 correction gardée');
    // Le brouillon remonté (nouvelle révision) rend le focus au bouton d'origine.
    await expect(r1.getByRole('button', { name: 'Régénérer à partir de la réunion' })).toBeFocused();
    await r1.getByRole('button', { name: 'Valider le compte rendu' }).click();
    await expect(page.locator('.toasts')).toContainText('Compte rendu validé : version 1');
    await shot(page, 'r1-regen-04-publie', { hideNotifications: true });
  } finally {
    await app.close();
  }
});

test('panne : fermeture après une correction enregistrée, réouverture, régénération : la correction est gardée', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  let seeded: Seeded;
  try {
    seeded = await seed(page, s.workspaces);
    const r1 = await openMinutes(page);
    await correctAndSave(page, r1);
    await expect(r1.locator('#meetings-min-faits')).toHaveValue(/Déploiement jeudi/);
  } finally {
    await app.close();
  }
  ({ app, page } = await launch(s));
  try {
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace CR');
    await api(page, 'meetings.updateAgendaPoint', { id: seeded.planningId, notes: 'Jalon reporté' });
    const r1 = await openMinutes(page);
    await askRegeneration(r1);
    const faits = r1.locator('#meetings-min-faits');
    await expect(faits).toHaveValue(/Jalon reporté/);
    await expect(faits).toHaveValue(/Déploiement jeudi/);
    await expect(r1.locator('[data-regeneration-summary]')).toContainText('1 correction gardée');
    await shot(page, 'r1-regen-05-apres-reouverture');
  } finally {
    await app.close();
  }
});
