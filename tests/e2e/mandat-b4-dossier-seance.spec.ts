/**
 * Mandat D-288, tranche B-4 — dossier de séance dans l'application assemblée (écrans simulés dans le principal, comme
 * `mandat-b1-console.spec.ts`) :
 * - L2bis-A1 : depuis un point d'avancement (décisions attendues, diaporama du point joint) et la réunion précédente
 *   (participants et rôles), dans l'étape Préparation ;
 * - L2bis-C2 : une V2 d'un document du projet jointe telle quelle (« v2-… »), V1 gardée dans Documents ;
 * - L2bis-D2, D10 : « Répéter » (pages, notes, convertisseur, motif d'échec), choix de l'écran de projection et essai de
 *   l'écran public ; PDF et PPTX (LibreOffice réel) ;
 * - L2bis-C3, D4 : la V2 jointe (PDF) projetée depuis la Tenue, sans convertisseur ;
 * - L2bis-E1 : la proposition faite pendant la projection garde la pièce et la diapositive (vue « Version présentée ») ;
 * - panne : fichier d'une pièce disparu (répétition le dit), version altérée (non joignable), notes jamais à l'écran public.
 * Limites : poste à deux écrans réel et vidéoprojecteur restent à qualifier ; la boîte « Proposer… » de la Tenue
 * (`ProposalDialog.tsx`, hors tranche) ne transmet pas encore `presented` : l'appel est fait ici comme elle le fera.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import type { MeetingDetail } from '../../src/core/contracts/api/meetings';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { isoToday, launch, sandbox, shot, type Sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { appendToFile } from '../helpers/remplacer-fichier';
import { execFileSync } from 'node:child_process';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';
import { nouveauProjet } from './helpers/espaces';
import { deplier } from './helpers/blocs-replies';

/**
 * LibreOffice du poste (`soffice` du PATH), même garde que `fmt-pptx2-export-pdf.spec.ts` : la répétition convertit la
 * présentation PPTX (« converti par »). Exigé par la seconde passe de la recette Windows (PROJECT_OS_REQUIRE_LIBREOFFICE=1) ;
 * la passe principale, sans LibreOffice, saute ce parcours avec son motif (constat de la recette Windows du 2026-12-13).
 */
function hasSoffice(): boolean {
  let present = true;
  try {
    execFileSync('soffice', ['--version'], { stdio: 'ignore', timeout: 120_000 });
  } catch {
    present = false;
  }
  return annoterLibreOffice(exigerLibreOffice(present, 'soffice --version en échec ou introuvable dans le PATH'));
}

/** Annotation « libreoffice » relue par la seconde passe de la recette (parcours à branche joué avec LibreOffice). */
function annoterLibreOffice(present: boolean): boolean {
  if (present) test.info().annotations.push({ type: 'libreoffice', description: 'LibreOffice trouvé par hasSoffice()' });
  return present;
}

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

const NOTE = 'NOTE-PRIVEE-B4';

/** Écrans simulés : console + projecteur (id 4242), comme B-1. */
async function deuxEcrans(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ screen }) => {
    const s = screen as unknown as Record<string, unknown> & { emit(e: string, ...a: unknown[]): boolean };
    const principal = (screen.getAllDisplays as () => unknown[]).call(screen)[0] as { id: number };
    const projecteur = { ...(principal as object), id: 4242, label: 'Vidéoprojecteur de la salle', bounds: { x: 1440, y: 0, width: 1280, height: 720 }, workArea: { x: 1440, y: 0, width: 1280, height: 720 } };
    s.getAllDisplays = () => [principal, projecteur];
    s.getDisplayMatching = () => principal;
    s.emit('display-added', {}, projecteur);
  });
}

const fenetrePublique = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === 'Écran public');
    return w ? { x: w.getBounds().x } : null;
  });

interface Prepared {
  projectId: string;
  doc: DocumentDetail;
  deckPath: string;
}

/** Espace, projet, document « Support du comité » en V1 puis V2, décision en attente, point d'avancement, réunion précédente R-1. */
async function preparer(page: Page, s: Sandbox): Promise<Prepared> {
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace B-4');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace B-4'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Tablettes');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Tablettes/ })).toBeVisible();
  const projects = await api<Array<{ id: string; name: string }>>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === 'Tablettes')!.id;
  const v1 = join(s.root, 'Support.pdf');
  writeFileSync(v1, makePdf(3, { size: [640, 360] }));
  const d1 = await api<DocumentDetail>(page, 'documents.importFile', { projectId, typeKey: 'document', sourcePath: v1, title: 'Support du comité' });
  const v2 = join(s.root, 'Support-corrige.pdf');
  writeFileSync(v2, makePdf(4, { size: [640, 360] }));
  const doc = await api<DocumentDetail>(page, 'documents.importVersion', { documentId: d1.item.id, sourcePath: v2, note: 'Tableau corrigé' });
  await api(page, 'items.create', { projectId, typeKey: 'decision', title: 'Valider le déploiement des tablettes' });
  await api(page, 'report.create', { projectId, reportDate: isoToday(), weather: 'watch', weatherNote: 'Recette en cours' });
  const prev = await api<MeetingDetail>(page, 'meetings.schedule', { projectId, title: 'Comité de lancement', date: new Date(Date.parse(`${isoToday()}T12:00:00Z`) - 30 * 86_400_000).toISOString().slice(0, 10) });
  await api(page, 'meetings.addParticipant', { meetingId: prev.meeting.id, name: 'Référente métier', role: 'Valide la recette' });
  await api(page, 'meetings.addParticipant', { meetingId: prev.meeting.id, name: 'Responsable DSI', role: 'Décideur' });
  return { projectId, doc, deckPath: join(s.root, 'Comite-Tablettes.pptx') };
}

const idDeR2 = async (page: Page, projectId: string): Promise<string> =>
  (await api<Array<{ item: { id: string; ref: string } }>>(page, 'meetings.list', { projectId })).find((m) => m.item.ref === 'R-2')!.item.id;

const reunion = (page: Page, ref = 'R-2'): Locator => page.locator(`.meetings-meeting[data-meeting-ref="${ref}"]`);

async function planifier(page: Page): Promise<Locator> {
  const dialog = page.getByRole('dialog');
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await dialog.getByLabel('Objet').fill('Comité Tablettes');
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();
  const r2 = reunion(page);
  await expect(r2).toBeVisible();
  return r2;
}

test('mandat-b4 : dossier de séance depuis le point d’avancement et la réunion précédente, V2 jointe, répétition et essai de l’écran, V2 projetée, version présentée', async () => {
  test.setTimeout(240_000);
  test.skip(!hasSoffice(), 'LibreOffice (soffice) absent : pas de conversion réelle de la présentation PPTX.');
  const s = sandbox();
  const { app, page } = await launch(s);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  const { doc, deckPath } = await preparer(page, s);
  const r2 = await planifier(page);
  const dossier = r2.locator('[data-seance-dossier]');
  await deplier(dossier);
  await expect(dossier).toBeVisible();

  // Point d'avancement → décisions attendues à l'ordre du jour.
  await dossier.locator('[data-seance-report]').selectOption({ index: 1 });
  await expect(dossier.locator('[data-seance-report-detail]')).toContainText('Valider le déploiement des tablettes');
  await dossier.locator('[data-seance-add-decisions]').click();
  await expect(r2.locator('.meetings-agenda li')).toHaveCount(1);
  await expect(r2.locator('.meetings-agenda li').first()).toContainText('Valider le déploiement des tablettes');
  await expect(dossier.locator('[data-seance-add-decisions]')).toHaveText('Décisions attendues déjà à l’ordre du jour');
  // Un point libre en plus.
  await r2.getByLabel('Nouveau point').fill('Recette métier');
  await r2.getByRole('button', { name: 'Ajouter le point' }).click();
  await expect(r2.locator('.meetings-agenda li')).toHaveCount(2);

  // Diaporama du point joint (fenêtre d'enregistrement simulée).
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, deckPath);
  await dossier.locator('[data-seance-attach-deck]').click();
  await expect(dossier.locator('[data-seance-piece="Comite-Tablettes.pptx"]')).toBeVisible({ timeout: 30_000 });

  // Réunion précédente → participants et rôles (une seconde fois : aucun doublon).
  await dossier.locator('[data-seance-copy-participants]').click();
  const participants = r2.locator('.meetings-participants tbody tr');
  await expect(participants).toHaveCount(2);
  await expect(r2.locator('.meetings-participants')).toContainText('Valide la recette');
  await dossier.locator('[data-seance-copy-participants]').click();
  await expect(page.getByText('Tous les participants de la réunion précédente sont déjà inscrits')).toBeVisible();
  await expect(participants).toHaveCount(2);

  // Pièce versionnée : la V2 du support (la V1 reste dans Documents).
  await dossier.locator('[data-seance-document]').selectOption(doc.item.id);
  const versionSelect = dossier.locator('[data-seance-version]');
  await expect(versionSelect.locator('option')).toHaveCount(2);
  await expect(versionSelect.locator('option').first()).toContainText('Version 2');
  await expect(versionSelect.locator('option').first()).toContainText('Tableau corrigé');
  await dossier.locator('[data-seance-attach-version]').click();
  const v2Name = doc.versions.find((v) => v.version === 2)!.fileName;
  expect(v2Name.startsWith('v2-')).toBe(true);
  await expect(dossier.locator(`[data-seance-piece="${v2Name}"]`)).toBeVisible();
  await shot(page, 'mandat-b4-dossier');

  // Répéter : chaque pièce ouverte comme en séance ; deux écrans → choix du projecteur, essai de l'écran public.
  await deuxEcrans(app);
  await dossier.locator('[data-seance-rehearse-start]').click();
  const pdfLine = dossier.locator(`[data-rehearsal="${v2Name}"]`);
  await expect(pdfLine).toHaveAttribute('data-rehearsal-ok', 'oui', { timeout: 60_000 });
  await expect(pdfLine).toContainText('4 diapositives');
  await expect(pdfLine).toContainText('(sans convertisseur)');
  const pptxLine = dossier.locator('[data-rehearsal="Comite-Tablettes.pptx"]');
  await expect(pptxLine).toHaveAttribute('data-rehearsal-ok', 'oui', { timeout: 90_000 });
  await expect(pptxLine).toContainText('converti par');
  const projecteur = dossier.locator('[data-display="4242"]');
  await expect(projecteur).toContainText('Vidéoprojecteur de la salle');
  await expect(projecteur).toContainText('recevra la projection');
  await projecteur.locator('input').check();
  const opened = app.waitForEvent('window');
  await dossier.locator('[data-seance-screen-try]').click();
  const essai = await opened;
  await essai.waitForLoadState('domcontentloaded');
  await expect(essai.locator('#titre')).toHaveText('Essai de projection — Comité Tablettes');
  await expect(essai.locator('#diapo')).toBeVisible({ timeout: 15_000 });
  if (process.platform !== 'win32') await expect.poll(async () => (await fenetrePublique(app))?.x ?? 0).toBeGreaterThanOrEqual(1440); // écran simulé : voir mandat-l2bis-tablettes
  await shot(page, 'mandat-b4-repetition');
  const closed = essai.waitForEvent('close');
  await dossier.locator('[data-seance-screen-close]').click();
  await closed;

  // Tenue : la V2 jointe (PDF) projetée depuis la console, sur l'écran choisi.
  await r2.getByRole('tab', { name: 'Tenue' }).click();
  await r2.locator('li.meetings-point').nth(0).getByRole('textbox').fill(NOTE);
  const slides = r2.locator('[data-slides]');
  const option = slides.getByLabel('Présentation').locator('option', { hasText: v2Name });
  await expect(option).toHaveCount(1);
  await slides.getByLabel('Présentation').selectOption({ label: v2Name });
  await slides.locator('[data-slides-open]').click();
  await expect(slides.locator('[data-slide-number]')).toHaveText('Diapositive 1 sur 4', { timeout: 30_000 });
  await expect(slides.locator('[data-slides-keys]')).toContainText(`Pièce « ${v2Name} » présentée`);
  const pubOpened = app.waitForEvent('window');
  await r2.locator('[data-public-start]').click();
  const pub = await pubOpened;
  await expect(pub.locator('#diapo')).toBeVisible({ timeout: 15_000 });
  if (process.platform !== 'win32') await expect.poll(async () => (await fenetrePublique(app))?.x ?? 0).toBeGreaterThanOrEqual(1440); // écran simulé : voir mandat-l2bis-tablettes
  await r2.getByRole('button', { name: 'Diapositive suivante' }).click();
  await expect(slides.locator('[data-slide-number]')).toHaveText('Diapositive 2 sur 4');
  await expect(slides).toHaveAttribute('data-presented-slide', '2');
  const attachmentId = (await slides.getAttribute('data-presented-attachment'))!;
  expect(attachmentId).toBeTruthy();
  // Notes privées : jamais à l'écran public.
  expect(await pub.locator('html').innerHTML()).not.toContain(NOTE);

  // Proposition faite pendant la projection, par la boîte « Proposer… » de la Tenue (retouche de la coordination à l'intégration,
  // relecture B-4 R1 option (a)) : la pièce et la diapositive projetées sont transmises et gardées.
  await r2.locator('li.meetings-point').nth(0).getByRole('button', { name: /Proposer une action ou une décision/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nature de l’élément proposé').selectOption('action');
  await dialog.getByLabel('Intitulé').fill('Faire le test hors ligne');
  await dialog.getByRole('button', { name: 'Enregistrer la proposition' }).click();
  await expect(dialog).toBeHidden();
  const meetingId = await idDeR2(page, doc.item.projectId);
  const proposals = (await api<MeetingDetail>(page, 'meetings.get', { meetingId })).proposals;
  expect(proposals.map((x) => [x.proposal.payload.title, x.presented?.attachmentId, x.presented?.slide])).toContainEqual(['Faire le test hors ligne', attachmentId, 2]);
  const pubClosed = pub.waitForEvent('close');
  await r2.locator('[data-public-stop]').click();
  await pubClosed;
  await r2.getByRole('tab', { name: /Propositions/ }).click();
  const provenance = r2.locator('[data-presented-provenance]');
  await expect(provenance).toContainText('« Faire le test hors ligne » (point « ');
  await expect(provenance).toContainText(`proposé pendant la projection de « ${v2Name} », diapositive 2`);
  await shot(page, 'mandat-b4-version-presentee');

  // Documents : la V1 et la V2 restent (historique intact).
  const reread = await api<DocumentDetail>(page, 'documents.get', { documentId: doc.item.id });
  expect(reread.versions.map((v) => v.version)).toEqual([1, 2]);
  expect(problems).toEqual([]);
  await app.close();
});

test('mandat-b4 : panne — fichier d’une pièce disparu (la répétition le dit), version altérée (non joignable)', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  const { doc } = await preparer(page, s);
  const r2 = await planifier(page);
  const dossier = r2.locator('[data-seance-dossier]');
  await deplier(dossier);
  // V1 jointe, puis son fichier de pièce supprimé sur le disque.
  await dossier.locator('[data-seance-document]').selectOption(doc.item.id);
  const v1 = doc.versions.find((v) => v.version === 1)!;
  await dossier.locator('[data-seance-version]').selectOption(v1.id);
  await dossier.locator('[data-seance-attach-version]').click();
  await expect(dossier.locator(`[data-seance-piece="${v1.fileName}"]`)).toBeVisible();
  const meetingId = await idDeR2(page, doc.item.projectId);
  const piece = (await api<MeetingDetail>(page, 'meetings.get', { meetingId })).attachments[0]!;
  rmSync(piece.absolutePath);
  // Version 2 altérée sur le disque : elle n'est plus joignable (message), rien n'est joint.
  appendToFile(doc.versions.find((v) => v.version === 2)!.absolutePath, 'altération');
  await dossier.locator('[data-seance-document]').selectOption('');
  await dossier.locator('[data-seance-document]').selectOption(doc.item.id);
  await expect(dossier.locator('[data-seance-version] option').first()).toContainText('(fichier altéré)');
  await expect(dossier.locator('[data-seance-attach-version]')).toBeDisabled();
  await expect(dossier).toContainText('Le fichier de cette version a été altéré ou a disparu');
  await dossier.locator('[data-seance-rehearse-start]').click();
  const line = dossier.locator(`[data-rehearsal="${v1.fileName}"]`);
  await expect(line).toHaveAttribute('data-rehearsal-ok', 'non');
  await expect(line).toContainText('n’est pas disponible sur ce poste');
  await shot(page, 'mandat-b4-panne');
  expect((await api<MeetingDetail>(page, 'meetings.get', { meetingId })).attachments).toHaveLength(1);
  expect(problems).toEqual([]);
  await app.close();
});
