/**
 * Mandat D-288, tranche seance-points (CH-368) — dans l'application assemblée, geste réel du chef de projet :
 * point d'avancement → « Préparer la réunion de comité… » → réunion créée et dossier prérempli (décision attendue à l'ordre du
 * jour, pièce du point jointe à sa version) → Tenue → schéma du projet projeté (écran public) → pièce du point projetée →
 * « Saisir un élément… » à la diapositive 2 : l'élément garde la pièce et la diapositive sur son point (L2bis-A1, D4, E1).
 * Panne : pièce du point altérée sur le disque (dite, non jointe, l'autre pièce jointe quand même) ; saisie sans projection
 * (aucune provenance inventée). Données fictives.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import type { MeetingDetail } from '../../src/core/contracts/api/meetings';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { isoToday, launch, sandbox, shot, type Sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { abimerVersion } from './helpers/magasin';
import { nouveauProjet } from './helpers/espaces';
import { ouvrirEcranPublic } from './helpers/ecran-public';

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

interface Prepared {
  projectId: string;
  support: DocumentDetail;
  planning: DocumentDetail;
  reportId: string;
}

/** Espace, projet, deux documents PDF (pièces du point), un schéma, une décision attendue, un point d'avancement. */
async function preparer(page: Page, s: Sandbox): Promise<Prepared> {
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace séance');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace séance'));
  await page.getByLabel('Votre nom').fill('Claire Martin');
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
  const projectId = (await api<Array<{ id: string; name: string }>>(page, 'projects.list', {})).find((p) => p.name === 'Tablettes')!.id;
  const f1 = join(s.root, 'Support.pdf');
  writeFileSync(f1, makePdf(3, { size: [640, 360] }));
  const support = await api<DocumentDetail>(page, 'documents.importFile', { projectId, typeKey: 'document', sourcePath: f1, title: 'Support du comité' });
  const f2 = join(s.root, 'Planning.pdf');
  writeFileSync(f2, makePdf(1, { size: [640, 360] }));
  const planning = await api<DocumentDetail>(page, 'documents.importFile', { projectId, typeKey: 'document', sourcePath: f2, title: 'Planning de déploiement' });
  const carte = { schemaVersion: 1, kind: 'mindmap', nodes: [{ id: 'n1', label: 'Déploiement des tablettes', x: 0, y: 0 }, { id: 'n2', label: 'Formation des agents', x: 240, y: 0, parent: 'n1' }], edges: [] };
  await api(page, 'documents.createDiagram', { projectId, typeKey: 'document', title: 'Carte du déploiement', content: carte });
  await api(page, 'items.create', { projectId, typeKey: 'decision', title: 'Valider le déploiement des tablettes' });
  const report = await api<{ id: string }>(page, 'report.create', { projectId, reportDate: isoToday(), weather: 'watch', weatherNote: 'Recette en cours', pieces: [support.item.id, planning.item.id] });
  return { projectId, support, planning, reportId: report.id };
}

/** Depuis l'onglet « Points d'avancement » : « Préparer la réunion de comité… », nouvelle réunion proposée, confirmée. */
async function preparerDepuisLePoint(page: Page): Promise<Locator> {
  await ongletProjet(page, 'Points d’avancement', { exact: true });
  await page.getByRole('button', { name: /^Préparer la réunion de comité du point du / }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Préparer la réunion de comité' })).toBeVisible();
  await expect(dialog.getByLabel('Réunion', { exact: true })).toHaveValue('__nouvelle__');
  await expect(dialog.getByLabel('Objet')).toHaveValue(/^Comité — point du \d\d\/\d\d\/\d{4}$/);
  await dialog.getByRole('button', { name: 'Préparer la réunion' }).click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await expect(r1).toBeVisible();
  return r1;
}

test('seance-points : point → réunion de comité préparée → Tenue → schéma projeté → élément saisi avec sa pièce', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  const { projectId, support, planning, reportId } = await preparer(page, s);
  const r1 = await preparerDepuisLePoint(page);

  // Dossier prérempli : décision attendue à l'ordre du jour, pièces du point jointes à leur version ; le point est choisi.
  await expect(r1.locator('.meetings-agenda li')).toHaveCount(1);
  await expect(r1.locator('.meetings-agenda li').first()).toContainText('Valider le déploiement des tablettes');
  const dossier = r1.locator('[data-seance-dossier]');
  const supportFile = support.versions[0]!.fileName;
  await expect(dossier.locator(`[data-seance-piece="${supportFile}"]`)).toBeVisible();
  await expect(dossier.locator(`[data-seance-piece="${planning.versions[0]!.fileName}"]`)).toBeVisible();
  await expect(dossier.locator('[data-seance-report]')).toHaveValue(reportId);
  await expect(dossier.locator('[data-seance-report-detail]')).toContainText('Valider le déploiement des tablettes');
  await shot(page, 'mandat-seance-points-dossier');
  const meetingId = (await api<Array<{ item: { id: string; ref: string } }>>(page, 'meetings.list', { projectId })).find((m) => m.item.ref === 'R-1')!.item.id;
  const attached = (await api<MeetingDetail>(page, 'meetings.get', { meetingId })).attachments;
  expect(attached.find((a) => a.fileName === supportFile)?.sha256).toBe(support.versions[0]!.sha256);

  // Tenue : le schéma du projet se projette (console et écran public).
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  const slides = r1.locator('[data-slides]');
  const select = slides.getByLabel('Présentation');
  await expect(select.locator('optgroup[label="Schémas du projet"] option')).toHaveText(['Carte du déploiement (version 1)']);
  await select.selectOption({ label: 'Carte du déploiement (version 1)' });
  await slides.locator('[data-slides-open]').click();
  await expect(slides.locator('[data-slide-number]')).toHaveText('Diapositive 1 sur 1', { timeout: 30_000 });
  await expect(slides.locator('[data-slides-keys]')).toContainText('Version 1 présentée');
  await expect(slides.locator('img[data-slide-current]')).toBeVisible();
  const pub = await ouvrirEcranPublic(app, () => r1.locator('[data-public-start]').click());
  await expect(pub.locator('#diapo')).toBeVisible({ timeout: 15_000 });
  await expect.poll(async () => (await pub.locator('#diapo').getAttribute('src')) ?? '').toMatch(/^data:image\/jpeg/);
  await shot(page, 'mandat-seance-points-schema');
  // Un schéma du projet n'est pas une pièce de la réunion : aucune provenance (choix B-4).
  await expect(slides).not.toHaveAttribute('data-presented-attachment', /.+/);

  // La pièce du point, diapositive 2.
  await select.selectOption({ label: supportFile });
  await slides.locator('[data-slides-open]').click();
  await expect(slides.locator('[data-slide-number]')).toHaveText('Diapositive 1 sur 3', { timeout: 30_000 });
  await page.keyboard.press('PageDown');
  await expect(slides.locator('[data-slide-number]')).toHaveText('Diapositive 2 sur 3');
  await expect(slides).toHaveAttribute('data-presented-slide', '2');

  // « Saisir un élément… » : la pièce et la diapositive présentées sont dites puis gardées sur le point de l'élément.
  await r1.locator('li.meetings-point').nth(0).getByRole('button', { name: /^Saisir un élément depuis/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('[data-quick-presented]')).toContainText(`« ${supportFile} », diapositive 2`);
  await dialog.getByLabel('Nature de l’élément').selectOption('action');
  await dialog.locator('#meetings-quick-title').fill('Prévoir la formation des agents');
  await dialog.getByRole('button', { name: 'Enregistrer l’élément' }).click();
  await expect(dialog).toBeHidden();
  const detail = await api<MeetingDetail>(page, 'meetings.get', { meetingId });
  const point = detail.agenda.find((p) => p.title.includes('Prévoir la formation des agents'))!;
  expect(point).toBeTruthy();
  expect(point.notes).toBe(`Saisi pendant « ${supportFile} », diapositive 2.`);
  expect(point.notes).not.toContain(support.versions[0]!.sha256.slice(0, 12));
  await expect(r1.locator('li.meetings-point', { hasText: 'Prévoir la formation des agents' })).toBeAttached();
  await shot(page, 'mandat-seance-points-saisie');
  const pubClosed = pub.waitForEvent('close');
  await r1.locator('[data-public-stop]').click();
  await pubClosed;
  expect(problems).toEqual([]);
  await app.close();
});

test('seance-points : panne — pièce du point altérée (dite, non jointe), saisie sans projection (aucune provenance)', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  const { projectId, support, planning } = await preparer(page, s);
  await abimerVersion(page, planning.versions[0]!);
  const r1 = await preparerDepuisLePoint(page);
  await expect(page.getByText(/«\sPlanning de déploiement\s» non jointe\s: le fichier de la version 1 a été altéré ou a disparu/)).toBeVisible();
  const dossier = r1.locator('[data-seance-dossier]');
  await expect(dossier.locator(`[data-seance-piece="${support.versions[0]!.fileName}"]`)).toBeVisible();
  await expect(dossier.locator('[data-seance-piece]')).toHaveCount(1);
  await shot(page, 'mandat-seance-points-panne');

  // Saisie sans projection : rien n'est noté.
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  await r1.locator('li.meetings-point').nth(0).getByRole('button', { name: /^Saisir un élément depuis/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('[data-quick-presented]')).toHaveCount(0);
  await dialog.getByLabel('Nature de l’élément').selectOption('action');
  await dialog.locator('#meetings-quick-title').fill('Relancer le fournisseur');
  await dialog.getByRole('button', { name: 'Enregistrer l’élément' }).click();
  await expect(dialog).toBeHidden();
  const meetingId = (await api<Array<{ item: { id: string; ref: string } }>>(page, 'meetings.list', { projectId })).find((m) => m.item.ref === 'R-1')!.item.id;
  const point = (await api<MeetingDetail>(page, 'meetings.get', { meetingId })).agenda.find((p) => p.title.includes('Relancer le fournisseur'))!;
  expect(point.notes).toBe('');

  // Une seconde préparation depuis le même point reprend la réunion à venir : rien n'est joint deux fois.
  await ongletProjet(page, 'Points d’avancement', { exact: true });
  await page.getByRole('button', { name: /^Préparer la réunion de comité du point du / }).click();
  const again = page.getByRole('dialog');
  // Aucune sélection : la réunion déjà créée est proposée par défaut (relance 1, R1), aucune seconde réunion.
  await expect(again.getByLabel('Réunion', { exact: true })).toHaveValue(meetingId);
  await again.getByRole('button', { name: 'Préparer la réunion' }).click();
  await expect(again).toBeHidden({ timeout: 30_000 });
  await expect(page.getByText(/déjà jointe à la réunion/)).toBeVisible();
  expect((await api<MeetingDetail>(page, 'meetings.get', { meetingId })).attachments).toHaveLength(1);
  expect(await api<unknown[]>(page, 'meetings.list', { projectId })).toHaveLength(1);
  expect(problems).toEqual([]);
  await app.close();
});
