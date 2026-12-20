/**
 * Mandat D-288, tranche r3-avant — parcours sur l'application construite (faux micro de Chromium ; fenêtre de confirmation et
 * ouverture par le système remplacées dans le processus principal de l'essai par `app.evaluate`, jamais par une variable lue
 * par le produit) :
 * - RD-1a : Claire planifie le COPIL « À distance » avec un lien fictif (copié par le processus principal, relance 1) ; un lien `javascript:` est refusé avant tout envoi
 *   (panne : donnée refusée) ; la console de la Tenue dit « À distance » ; **Ouvrir le lien** demande confirmation (refusée,
 *   puis acceptée) ; une réunion existante dit « Non précisé » ;
 * - RD-1b (D4 du 18/12/2026 : bloc « Avant de démarrer » de l'onglet « Pendant la réunion ») : Tester le micro (le bouton de l'autre panneau devient indisponible), son d'essai,
 *   moteur de transcription ;
 * - RD-2g (D-299) : note privée tapée en Tenue (point et générale) ; brouillon généré, publié, exporté : note absente (écran,
 *   fichier HTML, Journal) ; relance de l'application : note relue.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';

const NOTICE = { purpose: 'Rédiger le compte rendu du comité', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };
const LINK = 'https://teams.example.invalid/l/meetup-join/19%3Acopil?pwd=CodeFictif42';
const PRIVATE_POINT = 'PRIVE-7782 relancer Paul Durand en aparté';
const PRIVATE_GENERAL = 'PRIVE-7781 Marie Martin hésite sur le budget';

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

interface Stub { boxes: { message?: string; detail?: string }[]; opened: string[]; answer: number }
async function stubMain(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ dialog, shell }) => {
    const stub: Stub = { boxes: [], opened: [], answer: 1 };
    (globalThis as unknown as { __lien: Stub }).__lien = stub;
    dialog.showMessageBox = (async (...args: unknown[]) => {
      stub.boxes.push(args.at(-1) as Stub['boxes'][number]);
      return { response: stub.answer, checkboxChecked: false };
    }) as never;
    shell.openExternal = (async (url: string) => {
      stub.opened.push(url);
    }) as never;
  });
}
const seen = (app: ElectronApplication): Promise<Stub> => app.evaluate(() => (globalThis as unknown as { __lien: Stub }).__lien);
const answerWith = (app: ElectronApplication, a: number) => app.evaluate((_e, v) => void ((globalThis as unknown as { __lien: Stub }).__lien.answer = v), a);

async function createSpace(page: Page, name: string, dir: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(dir);
  await page.getByLabel('Votre nom').fill('Claire');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
  if (await page.getByRole('button', { name: 'Choisir « Complet »' }).isVisible()) await page.getByRole('button', { name: 'Choisir « Complet »' }).click();
}

async function openProjectMeetings(page: Page, projectName: string): Promise<void> {
  await rubrique(page, 'Projets');
  await page.getByRole('button', { name: projectName }).first().click();
  await ongletProjet(page, 'Réunions', { exact: true });
}

test('avant la séance, à distance, notes privées : planifier avec un lien, Ouvrir le lien confirmé, micro, son, moteur ; note privée absente du compte rendu publié ; relance : relue', async () => {
  const s = sandbox();
  const wsDir = join(s.workspaces, 'Espace de Claire');
  let { app, page } = await launch(s, { fakeMedia: true });
  try {
    await createSpace(page, 'Espace de Claire', wsDir);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Partenariat', methodKey: 'builtin.simple' });
    await api(page, 'recordings.setNotice', { notice: NOTICE });
    // Réunion existante, planifiée sans modalité : « Non précisé ».
    const old = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Point d’équipe', date: '2026-12-09' });

    // RD-1a : planifier « À distance » ; le lien `javascript:` est refusé avant tout envoi.
    await openProjectMeetings(page, 'Partenariat');
    await page.getByRole('button', { name: 'Planifier une réunion' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Objet').fill('COPIL du partenaire');
    await dialog.getByLabel('Date de la réunion').fill('2026-12-15');
    await dialog.getByLabel('En salle ou à distance').selectOption({ label: 'À distance' });
    await dialog.getByLabel('Lien d’accès').fill('javascript:alert(1)');
    await expect(dialog.getByRole('alert')).toContainText('seules les adresses https:// et http:// sont permises');
    await expect(dialog.getByRole('button', { name: 'Planifier' })).toBeDisabled();
    await dialog.getByLabel('Lien d’accès').fill(LINK);
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await shot(page, 'r3-avant-01-planifier-a-distance');
    await dialog.getByRole('button', { name: 'Planifier' }).click();
    await expect(dialog).toBeHidden();
    const meetings = await api<{ item: { id: string; ref: string; title: string } }[]>(page, 'meetings.list', { projectId: project.id });
    const copil = meetings.find((m) => m.item.title === 'COPIL du partenaire')!.item;
    const detail = await api<{ modality: string; accessLink: string }>(page, 'meetings.get', { meetingId: copil.id });
    expect(detail).toMatchObject({ modality: 'remote', accessLink: LINK });
    const m = page.locator(`.meetings-meeting[data-meeting-ref="${copil.ref}"]`);
    await expect(m).toBeVisible();
    await m.getByLabel('Nouveau point').fill('Budget');
    await m.getByRole('button', { name: 'Ajouter le point' }).click();
    await expect(m.locator('.meetings-agenda li')).toHaveCount(1);

    // RD-1b : Préparation → « Avant la séance ».
    const before = m.locator('[data-before-session]');
    await expect(before).toContainText('En salle ou à distance : À distance');
    await expect(before).toContainText('Lien d’accès : teams.example.invalid');
    await expect(before).toContainText('La séance se tient dans l’outil du lien ; Project OS capte le micro de ce poste, et aussi le son du poste si vous choisissez « Micro et son du poste ».');
    // Ouvrir le lien : confirmation du processus principal ; refusée, rien n'est ouvert ; acceptée, le lien normalisé est ouvert.
    await stubMain(app);
    await before.getByRole('button', { name: 'Ouvrir le lien' }).click();
    await expect.poll(async () => (await seen(app)).boxes.length).toBe(1);
    expect((await seen(app)).boxes[0]!.message).toBe('Ouvrir teams.example.invalid ?');
    expect((await seen(app)).opened).toEqual([]);
    await answerWith(app, 0);
    await before.getByRole('button', { name: 'Ouvrir le lien' }).click();
    await expect.poll(async () => (await seen(app)).opened).toEqual([LINK]);
    // Copier le lien : par le processus principal (relance 1, R2) ; la phrase dit que le presse-papiers sera vidé.
    await app.evaluate(({ clipboard }) => clipboard.writeText('rien'));
    await before.getByRole('button', { name: 'Copier le lien' }).click();
    await expect(before.locator('[data-access-copied]')).toContainText(/Lien copié\. Le presse-papiers sera vidé dans \d+ secondes? : le lien peut porter le code de la réunion\./);
    expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe(LINK);

    // D4 (audit du 18/12/2026, D-474) : micro, son, notice et accord sont dans l'onglet « Pendant la réunion », bloc « Avant de démarrer ».
    await m.getByRole('tab', { name: 'Pendant la réunion' }).click();
    const start = m.locator('[data-before-start]');
    // Tester le micro dans le bloc : le panneau Transcription dit que « Démarrer l'enregistrement » attend la fin du test.
    const mic = start.locator('[data-before-mic]');
    await mic.getByRole('button', { name: 'Tester le micro' }).click();
    await expect(mic.locator('[data-mic-test="running"]')).toContainText('Micro ouvert pour un test — rien n’est enregistré');
    const panel = page.locator(`[data-recording-panel="${copil.id}"]`);
    await panel.getByLabel('Les participants ont reçu l’information ci-dessus').check();
    await expect(panel.getByRole('button', { name: 'Démarrer l’enregistrement' })).toBeDisabled();
    await mic.scrollIntoViewIfNeeded();
    await shot(page, 'r3-avant-02-avant-la-seance-micro');
    await mic.getByRole('button', { name: 'Arrêter le test' }).click();
    await expect(mic.locator('[data-mic-test="ended"]')).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Démarrer l’enregistrement' })).toBeEnabled();
    await panel.getByLabel('Les participants ont reçu l’information ci-dessus').uncheck();
    // Son d'essai joué.
    await start.getByRole('button', { name: 'Jouer un son d’essai' }).click();
    await expect(start.locator('[data-test-tone]')).toHaveAttribute('data-test-tone', 'played', { timeout: 10_000 });
    // Moteur de transcription : montré une seule fois (D4), dans le panneau Transcription.
    // D-373 : application installée avec le moteur mais sans le modèle (téléchargé au premier usage) : le titre dit
    // « Transcription sur ce poste : modèle à installer » ; tout état du moteur convient ici.
    await expect(start.locator('[data-engine-action]')).toHaveCount(0);
    await expect(m.locator('[data-engine-action]').first()).toContainText(/Moteur de transcription|Transcription sur ce poste/);
    // Rien n'a été écrit par la lecture du bloc ni par le test : aucun accord, aucune capture.
    const st = await api<{ recordingConsent: unknown; captures: unknown[] }>(page, 'recordings.meeting', { meetingId: copil.id });
    expect(st.recordingConsent).toBeNull();
    expect(st.captures).toEqual([]);

    // Tenue : la console dit « À distance » ; notes publiques et notes privées.
    await m.getByRole('tab', { name: 'Pendant la réunion' }).click();
    await expect(m.locator('[data-console-access]')).toContainText('En salle ou à distance : À distance');
    await expect(m.locator('[data-console-access]').getByRole('button', { name: 'Ouvrir le lien' })).toBeVisible();
    const point = m.locator('.meetings-point[data-agenda-title="Budget"]');
    await point.getByLabel('1. Budget').fill('Budget validé par le comité.');
    await point.getByRole('button', { name: 'Enregistrer les notes' }).click();
    const privatePoint = m.locator('[data-private-point="Budget"]');
    await privatePoint.getByLabel('Notes privées (restent sur ce poste, jamais dans le compte rendu)').fill(PRIVATE_POINT);
    await privatePoint.getByRole('button', { name: 'Enregistrer la note privée' }).click();
    await expect(privatePoint.getByRole('button', { name: 'Enregistrer la note privée' })).toBeDisabled();
    const general = m.locator('[data-private-notes="general"]');
    await general.getByLabel('Notes privées générales (restent sur ce poste, jamais dans le compte rendu)').fill(PRIVATE_GENERAL);
    await general.getByRole('button', { name: 'Enregistrer la note privée' }).click();
    await expect(general.getByRole('button', { name: 'Enregistrer la note privée' })).toBeDisabled();
    await point.scrollIntoViewIfNeeded();
    await shot(page, 'r3-avant-03-tenue-note-privee');
    // La zone privée n'a pas de « Proposer… » (un extrait ne part jamais d'une note privée).
    await expect(m.locator('[data-private-notes]').getByRole('button', { name: /Proposer/ })).toHaveCount(0);

    // Brouillon généré, publié, exporté : note absente (écran, fichier HTML), et absente du Journal.
    await api(page, 'meetings.generateMinutes', { meetingId: copil.id });
    const v = await api<{ version: number }>(page, 'meetings.publishMinutes', { meetingId: copil.id });
    const html = await api<{ attachment: { absolutePath: string } }>(page, 'meetings.exportMinutes', { meetingId: copil.id, version: v.version, format: 'html' });
    const exported = readFileSync(html.attachment.absolutePath, 'utf8');
    expect(exported).toContain('Budget validé par le comité.');
    expect(exported).not.toContain('PRIVE-77');
    expect(exported).not.toContain('CodeFictif42');
    await m.getByRole('tab', { name: 'Compte rendu' }).click();
    await expect(m).toContainText('Budget validé par le comité.');
    await expect(m).not.toContainText('PRIVE-77');
    expect(JSON.stringify(await api<unknown[]>(page, 'history.list', {}))).not.toContain('PRIVE-77');
    expect(JSON.stringify(await api<unknown[]>(page, 'history.list', {}))).not.toContain('CodeFictif42');

    // Réunion existante : « Non précisé ».
    await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: /Point d’équipe/ }).click();
    const oldView = page.locator('.meetings-meeting').filter({ has: page.locator(`[data-recording-panel="${old.meeting.id}"]`) });
    await expect(oldView.locator('[data-before-session]')).toContainText('En salle ou à distance : Non précisé');
    await expect(oldView.locator('[data-before-session]').getByRole('button', { name: 'Ouvrir le lien' })).toHaveCount(0);

    // Relance de l'application : la note privée est relue (zone du poste).
    await app.close();
    ({ app, page } = await launch(s, { fakeMedia: true }));
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace de Claire');
    await openProjectMeetings(page, 'Partenariat');
    await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: new RegExp(`${copil.ref} `) }).click();
    const m2 = page.locator(`.meetings-meeting[data-meeting-ref="${copil.ref}"]`);
    await m2.getByRole('tab', { name: 'Pendant la réunion' }).click();
    await expect(m2.locator('[data-private-point="Budget"]').getByLabel('Notes privées (restent sur ce poste, jamais dans le compte rendu)')).toHaveValue(PRIVATE_POINT);
    await expect(m2.locator('[data-private-notes="general"] textarea')).toHaveValue(PRIVATE_GENERAL);
  } finally {
    await app.close();
  }
});
