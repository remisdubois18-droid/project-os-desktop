/**
 * CH-55 — écrans du partage de transcriptions entre postes (R-35) : la responsabilité
 * `UC42.partage-enregistrements-module` de M incluait ces écrans, jamais livrés avant sa clôture (R-32). En
 * espace d'équipe, la section « Partage entre postes » de la page Enregistrements porte l'autorisation du
 * responsable (portées), les demandes d'autorisation (décision), les partages et les copies reçues ; la
 * fiche de l'enregistrement porte la demande d'autorisation et la préparation du partage. Hors équipe :
 * mention « espace d'équipe », aucune commande. Limite : la transcription réelle exige un moteur activé
 * par une clé du coffre, indisponible en e2e (même limite que `recordings.spec.ts`) — l'aperçu est
 * vérifié jusqu'au refus « aucune transcription » ; la publication et la réception sont prouvées par
 * `tests/integration/recordings-shares.test.ts`.
 */
import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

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

async function createWorkspace(page: Page, workspaces: string) {
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Équipe');
}

async function enableTeam(page: Page) {
  await nav(page, 'Membres et rôles');
  await page.getByRole('button', { name: 'Passer en espace d’équipe…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Passer en équipe' }).click();
  await expect(page.getByRole('heading', { name: 'Espace d’équipe' })).toBeVisible();
}

/** Réunion « Comité » avec accord d'enregistrement et un fichier audio importé (appels directs). */
async function meetingWithRecording(page: Page, root: string) {
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité', date: '2026-10-10' });
  await api(page, 'recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  await api(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
  const audio = join(root, 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(1024, 7)]));
  await api(page, 'recordings.importAudio', { meetingId: meeting.id, sourcePath: audio });
  return { projectId: project.id, meetingId: meeting.id };
}

async function chooseMeeting(page: Page, projectName: string) {
  await nav(page, 'Enregistrements');
  await page.getByLabel('Projet').selectOption({ label: projectName });
  // Libellés « {réf} — {titre} » : la seule réunion du projet est choisie par position (après « — Choisir — »).
  await page.getByLabel('Réunion', { exact: true }).selectOption({ index: 1 });
}

test('partage R-35 : autorisation du responsable, demande acceptée, aperçu refusé sans transcription', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createWorkspace(page, s.workspaces);
    await enableTeam(page);
    await meetingWithRecording(page, s.root);

    // Section « Partage entre postes » : autorisation absente, demandes et listes vides.
    await nav(page, 'Enregistrements');
    const section = page.locator('[data-share-section]');
    await expect(section.getByRole('heading', { name: 'Partage entre postes (R-35)' })).toBeVisible();
    await expect(section.getByText('Aucune autorisation : aucun enregistrement ne peut être partagé sans demande acceptée.')).toBeVisible();
    await expect(section.getByText('Aucune demande.')).toBeVisible();
    await expect(section.getByText('Aucun partage.')).toBeVisible();
    await expect(section.getByText('Aucune copie.')).toBeVisible();

    // Le responsable autorise les enregistrements à venir (pas les anciens).
    await section.getByLabel('Autoriser le partage des enregistrements à venir').check();
    await section.getByRole('button', { name: 'Enregistrer l’autorisation' }).click();
    await expect(section.getByText(/En vigueur depuis le .* : à venir oui, anciens non/)).toBeVisible();

    // Fiche de l'enregistrement : demande d'autorisation pour cet enregistrement.
    await chooseMeeting(page, 'Alpha');
    const block = page.locator('[data-shares]');
    await expect(block).toBeVisible();
    await block.getByRole('button', { name: 'Demander l’autorisation de partager cet enregistrement' }).click();
    await expect(block.getByText('Demande d’autorisation en attente de décision du responsable.')).toBeVisible();

    // La demande est décidée par le responsable dans la section.
    const demandes = section.locator('fieldset', { hasText: 'Demandes d’autorisation' });
    await expect(demandes.getByText('réunion « Comité »')).toBeVisible();
    await demandes.getByRole('button', { name: 'Accepter' }).click();
    await expect(demandes.getByText('acceptée')).toBeVisible();

    // Aperçu du partage : refus propre faute de transcription (moteur non activable en e2e, limite documentée).
    await block.getByRole('button', { name: 'Partager la transcription…' }).click();
    await expect(block.getByText('Aucune transcription à partager pour cet enregistrement.')).toBeVisible();

    // CH-P2 : l'audio importé se partage sans transcription — aperçu autorisé (taille, borne audio), publication,
    // ligne « audio » active dans les partages (couverture par la demande acceptée).
    await block.getByRole('button', { name: 'Partager l’audio…' }).click();
    const apercu = block.locator('.recordings-preview', { hasText: 'Audio —' });
    await expect(apercu.getByText(/Audio — 2 Ko \(limite 96 Mo\) — couverte par l’autorisation « cet enregistrement \(demande acceptée\) »/)).toBeVisible();
    await apercu.getByRole('button', { name: 'Partager avec l’équipe' }).click();
    await expect(block.getByText('audio — réunion du 2026-10-10')).toBeVisible();
    await expect(block.locator('li', { hasText: 'audio — réunion du 2026-10-10' }).getByRole('button', { name: 'Arrêter le partage' })).toBeVisible();
  } finally {
    await app.close();
  }
});

test('partage R-35 hors équipe : mention et aucune commande', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createWorkspace(page, s.workspaces);
    await nav(page, 'Enregistrements');
    const section = page.locator('[data-share-section]');
    await expect(section.getByText('Le partage des transcriptions n’est disponible qu’en espace d’équipe.')).toBeVisible();
    await expect(section.getByRole('button', { name: 'Enregistrer l’autorisation' })).toHaveCount(0);
    await expect(section.getByRole('button', { name: 'Accepter' })).toHaveCount(0);
  } finally {
    await app.close();
  }
});
