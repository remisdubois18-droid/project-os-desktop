/**
 * D-1070 à D-1078 (UC-18, UC-20, UC-30 à UC-32) sur le produit construit. Réunion : salle réservée à la planification, page à lire avant, notes en
 * liste enregistrées seules, vidéo .mp4 transcrite (moteur factice), nom donné à une voix, passage retrouvé par la recherche générale puis ajouté
 * aux notes. Visite : réserves notées sur le plan, points contrôlés, lot de photos. Clair et sombre mesurés par axe.
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { LOCAL_STT_MODEL_FILES, LOCAL_STT_VAD_FILE } from '../../src/core/providers/localStt';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { isoToday, launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { creerMesProjets, reposer } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

const choisir = (app: ElectronApplication, filePaths: string[]) =>
  app.evaluate(({ dialog }, paths) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: paths });
  }, filePaths);

test('réunion : salle, page à lire, notes, vidéo, voix nommée, passage retrouvé', async () => {
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'moteur factice non injectable dans l’application empaquetée');
  test.setTimeout(240_000);
  const s = sandbox();
  const engine = join(s.root, 'engine');
  mkdirSync(join(engine, 'models', 'whisper-small'), { recursive: true });
  mkdirSync(join(engine, 'vad'), { recursive: true });
  for (const f of Object.values(LOCAL_STT_MODEL_FILES)) writeFileSync(join(engine, 'models', 'whisper-small', f), 'factice');
  writeFileSync(join(engine, 'vad', LOCAL_STT_VAD_FILE), 'factice');
  const saved = { dir: process.env.POS_STT_ENGINE_DIR, worker: process.env.POS_STT_WORKER };
  process.env.POS_STT_ENGINE_DIR = engine;
  process.env.POS_STT_WORKER = resolve('tests/helpers/stt-worker-stub.cjs');
  const { app, page } = await launch(s);
  try {
    await creerMesProjets(page);
    const base: MethodDefinition = phasesMethod;
    const brouillon = await appelPont<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: base.key, version: base.version }, key: 'essai.salles', name: 'Méthode avec salles' });
    await appelPont(page, 'methods.updateDraft', { key: brouillon.key, version: brouillon.version, definition: { ...brouillon.definition, modules: { ...brouillon.definition.modules, bookings: {} } } });
    await appelPont(page, 'methods.publish', { key: brouillon.key, version: brouillon.version });
    const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: brouillon.key, fields: {} });
    await appelPont(page, 'bookings.addThing', { name: 'Horizon', kind: 'room', place: '1er étage', count: 1, notes: '' });
    await page.reload();
    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Réunions', { exact: true });
    const dialog = page.getByRole('dialog');
    const reunion = page.locator('.meetings-meeting');

    await test.step('la salle se réserve avec la réunion', async () => {
      await page.getByRole('button', { name: 'Planifier une réunion' }).first().click();
      await dialog.getByLabel(/^(Titre|Objet)/).fill('Comité de mars');
      await dialog.getByLabel(/^Date de la réunion/).fill('2031-10-14');
      await dialog.getByLabel('Salle', { exact: true }).selectOption({ label: 'Horizon, 1er étage (libre)' });
      await reposer(page);
      await shot(page, 'd1070-salle');
      await dialog.getByRole('button', { name: 'Planifier', exact: true }).click();
      await expect(dialog).toHaveCount(0);
      expect(await appelPont<unknown[]>(page, 'bookings.list', { from: '2031-10-14T00:00' })).toHaveLength(1);
    });
    const [meeting] = await appelPont<{ item: Item }[]>(page, 'meetings.list', { projectId });
    const meetingId = meeting!.item.id;
    await appelPont(page, 'meetings.addAgendaPoint', { meetingId, title: 'Budget' });
    if ((await reunion.count()) === 0) await page.locator('.meetings-row').first().click();

    await test.step('la page à lire s’écrit et se relit', async () => {
      await reunion.getByLabel('Texte à lire avant la réunion').fill('Relire le devis.');
      await reunion.getByRole('button', { name: 'Voir la page' }).click();
      await expect(page.locator('[data-briefing-page]')).toContainText('Relire le devis.');
      await expect(page.locator('[data-briefing-page]')).toContainText('Budget');
      await shot(page, 'd1072-page');
      await page.keyboard.press('Escape');
    });

    await test.step('les notes continuent la liste et s’enregistrent seules', async () => {
      await reunion.getByRole('tab', { name: 'Tenue' }).click();
      const point = reunion.locator('[data-agenda-title="Budget"]');
      await point.getByRole('button', { name: 'Cases à cocher, Budget' }).click();
      const notes = point.getByRole('textbox');
      await notes.press('End');
      await notes.pressSequentially('Demander un devis\nRelancer Alix');
      await expect(notes).toHaveValue('[ ] Demander un devis\n[ ] Relancer Alix');
      // « Annuler » défait aussi une liste posée par l'écran, une ligne à la fois (D-1261).
      await notes.press('Control+z');
      await notes.press('Control+z');
      await expect(notes).toHaveValue('[ ] Demander un devis');
      await notes.press('Control+y');
      await notes.press('Control+y');
      await expect(notes).toHaveValue('[ ] Demander un devis\n[ ] Relancer Alix');
      await point.getByRole('button', { name: 'Annuler la dernière modification' }).click();
      await expect(notes).toBeFocused();
      await point.getByRole('button', { name: 'Rétablir la modification annulée' }).click();
      await expect(notes).toHaveValue('[ ] Demander un devis\n[ ] Relancer Alix');
      await point.getByRole('checkbox', { name: 'Demander un devis' }).check();
      await expect.poll(async () => (await appelPont<{ agenda: { notes: string }[] }>(page, 'meetings.get', { meetingId })).agenda[0]!.notes, { timeout: 15_000 }).toBe('[x] Demander un devis\n[ ] Relancer Alix');
      await shot(page, 'd1071-notes');
    });

    await test.step('une vidéo se transcrit, la voix prend un nom', async () => {
      await appelPont(page, 'recordings.setNotice', { notice: { purpose: 'CR du comité.', controller: 'Direction', recipients: 'Membres', contact: 'c@x.invalid', other: '' } });
      await appelPont(page, 'recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
      const c = await appelPont<{ id: string }>(page, 'providers.create', { providerId: 'transcription-local' });
      await appelPont(page, 'providers.test', { id: c.id });
      await appelPont(page, 'providers.enable', { id: c.id, rev: (await appelPont<{ rev: number }>(page, 'providers.get', { id: c.id })).rev, consent: true });
      await rubrique(page, 'Enregistrements');
      await page.getByLabel('Projet', { exact: true }).selectOption({ label: 'Refonte intranet' });
      await page.getByLabel('Réunion', { exact: true }).selectOption({ index: 1 });
      await choisir(app, [resolve('tests/fixtures/video/seance.mp4')]);
      await page.getByRole('button', { name: 'Importer un fichier audio ou vidéo…' }).click();
      const card = page.locator('[data-recording="seance.mp4"]');
      await card.getByRole('button', { name: 'Transcrire', exact: true }).click();
      await expect(card.locator('[data-transcript="1"]')).toBeVisible({ timeout: 60_000 });
      const voix = card.locator('[data-voices]').first();
      if (!(await voix.isVisible())) await card.locator('[data-transcript="1"]').getByRole('button').first().click();
      await voix.getByRole('button', { name: 'Reconnaître les voix' }).click();
      await expect(page.locator('.toasts')).toContainText('1 voix reconnue', { timeout: 30_000 });
      await voix.getByRole('combobox', { name: /^Voix 1/ }).fill('Hugo Bernard');
      await shot(page, 'd1073-voix');
      await voix.getByRole('button', { name: 'Enregistrer les noms' }).click();
      await expect(page.locator('.toasts')).toContainText('Noms enregistrés');
      await lisibleClairEtSombre(page, 'Enregistrements');
    });

    await test.step('la recherche générale ouvre la réunion sur le passage, qui passe dans les notes', async () => {
      await page.keyboard.press('Control+K');
      const recherche = page.getByRole('dialog', { name: 'Rechercher ou demander' });
      await recherche.getByRole('combobox', { name: 'Rechercher ou demander' }).fill('hugo simulée');
      const trouve = recherche.getByRole('option').filter({ hasText: 'Dit par Hugo Bernard' });
      await expect(trouve).toBeVisible();
      await shot(page, 'd1074-recherche');
      await trouve.click();
      const passage = reunion.locator('[data-passage-source]');
      await expect(passage).toBeFocused();
      await expect(passage).toContainText('Hugo Bernard : transcription locale simulée');
      await passage.getByRole('button', { name: 'Ajouter aux notes' }).click();
      await passage.getByRole('button', { name: '1. Budget' }).click();
      await expect.poll(async () => (await appelPont<{ agenda: { notes: string }[] }>(page, 'meetings.get', { meetingId })).agenda[0]!.notes).toMatch(/Relancer Alix\nHugo Bernard \(0:00\) : transcription locale simulée$/);
      await shot(page, 'd1074-passage');
      await lisibleClairEtSombre(page, 'Texte parlé');
      // La réunion est déjà ouverte, sur un autre onglet : le passage s'ouvre quand même.
      await reunion.getByRole('tab', { name: 'Tenue' }).click();
      await page.keyboard.press('Control+K');
      await recherche.getByRole('combobox', { name: 'Rechercher ou demander' }).fill('hugo simulée');
      await trouve.click();
      await expect(passage).toBeFocused();
    });
  } finally {
    await app.close();
    for (const [key, value] of [['POS_STT_ENGINE_DIR', saved.dir], ['POS_STT_WORKER', saved.worker]] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('visite : réserves notées sur le plan, points contrôlés, lot de photos', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const dir = join(s.root, 'fichiers');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'plan.pdf'), makePdf(2));
  const photos = [900, 800].map((w, n) => {
    const path = join(dir, `photo-${n + 1}.png`);
    writeFileSync(path, makePng(w, 600));
    return path;
  });
  const { app, page } = await launch(s);
  try {
    await creerMesProjets(page);
    const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Rénover la salle', methodKey: 'builtin.phases', methodVersion: '1.16.0', fields: {} });
    await appelPont(page, 'documents.importFile', { projectId, typeKey: 'document', sourcePath: join(dir, 'plan.pdf'), title: 'Plan de la salle' });
    const visite = await appelPont<Item>(page, 'items.create', { projectId, typeKey: 'visite', title: 'Visite de réception', fields: { date_visite: isoToday(), lieu: 'Salle 12', constats: 'Temps sec.' } });
    const reserves = () => appelPont<Item[]>(page, 'items.list', { projectId, typeKeys: ['reserve'] });
    await page.reload();
    await ouvrirProjet(page, 'Rénover la salle');
    await ongletProjet(page, 'Réserves et visites', { exact: true });
    await page.getByRole('tab', { name: /^Visites/ }).click();
    const dialog = page.getByRole('dialog');
    const ligne = page.locator(`[data-visit="${visite.ref}"]`);

    await test.step('deux réserves, l’une après l’autre, d’un clic sur le plan', async () => {
      await ligne.getByRole('button', { name: `Noter sur le plan des réserves vues à ${visite.ref}` }).click();
      const cible = dialog.getByTestId('place-target');
      for (const [title, x] of [['Joint à refaire', 0.3], ['Porte voilée', 0.6]] as const) {
        await cible.scrollIntoViewIfNeeded();
        const box = (await cible.boundingBox())!;
        await cible.click({ position: { x: box.width * x, y: box.height * 0.2 } });
        const champ = dialog.getByLabel('Réserve à cet endroit');
        await expect(champ).toBeFocused();
        await champ.fill(title);
        if (title === 'Porte voilée') await shot(page, 'd1076-plan');
        await champ.press('Enter');
        await expect(dialog.getByRole('button', { name: new RegExp(title) })).toBeVisible();
      }
      // Agrandi (D-1408), le plan défile dans son cadre et un clic pose le repère au bon endroit de la page.
      const grandeur = dialog.getByRole('group', { name: 'Grandeur de la page' });
      const feuille = dialog.locator('.viewer-sheet');
      const avant = (await feuille.boundingBox())!.width;
      await grandeur.getByRole('button', { name: 'Agrandir' }).click();
      await grandeur.getByRole('button', { name: 'Agrandir' }).click();
      await expect(grandeur.locator('output')).toHaveText('200 %');
      expect((await feuille.boundingBox())!.width).toBeGreaterThan(avant * 1.8);
      await expect.poll(() => dialog.locator('[data-viewer-page-image]').evaluate((img) => (img as unknown as { naturalWidth: number }).naturalWidth)).toBeGreaterThan(avant * 1.5);
      const cadre = dialog.locator('.viewer-stage');
      await cadre.evaluate((el) => el.scrollTo(el.scrollWidth, 0));
      const grand = (await cible.boundingBox())!;
      const point = { x: grand.width * 0.9, y: grand.height * 0.1 };
      await cible.click({ position: point });
      await dialog.getByLabel('Réserve à cet endroit').fill('Vis manquante');
      await dialog.getByLabel('Réserve à cet endroit').press('Enter');
      await expect(dialog.getByRole('button', { name: /Vis manquante/ })).toBeVisible();
      await shot(page, 'd1408-plan-agrandi');
      await lisibleClairEtSombre(page, 'Plan agrandi');
      await grandeur.getByRole('button', { name: 'Réduire' }).click();
      await grandeur.getByRole('button', { name: 'Réduire' }).click();
      await expect(grandeur.getByRole('button', { name: 'Réduire' })).toBeDisabled();
      await dialog.getByRole('button', { name: 'Terminer' }).click();
      await expect(dialog).toHaveCount(0);
      const made = await reserves();
      expect(made.map((r) => r.title).sort()).toEqual(['Joint à refaire', 'Porte voilée', 'Vis manquante']);
      expect(made.find((r) => r.title === 'Vis manquante')!.fields.endroit_plan).toMatch(/^Page 1, (?:90|89,\d|90,\d) % depuis la gauche, (?:10|9,\d|10,\d) % depuis le haut/);
      for (const r of made) expect(r.fields).toMatchObject({ visite: visite.id, lieu: 'Salle 12', endroit_plan: expect.stringMatching(/^Page 1, /) });
    });

    await test.step('points contrôlés, et une réserve pour celui qui ne va pas', async () => {
      await ligne.getByRole('button', { name: `Points à contrôler pour ${visite.ref}` }).click();
      await dialog.getByLabel('Ajouter des points').fill('- Extincteurs accessibles\n- Issue de secours dégagée');
      await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
      await dialog.getByRole('group', { name: 'Extincteurs accessibles' }).getByRole('radio', { name: 'Conforme', exact: true }).check();
      await dialog.getByRole('group', { name: 'Issue de secours dégagée' }).getByRole('radio', { name: 'Non conforme' }).check();
      await shot(page, 'd1077-grille');
      await lisibleClairEtSombre(page, 'Points à contrôler');
      await dialog.getByRole('button', { name: 'Enregistrer', exact: true }).click();
      await expect(dialog).toHaveCount(0);
      await expect(ligne.locator('[data-points]')).toHaveText('2 points contrôlés, dont 1 non conforme');
      expect((await appelPont<Item>(page, 'items.get', { id: visite.id })).fields.constats).toBe('Temps sec.\n\n## Points contrôlés\n- Conforme : Extincteurs accessibles\n- Non conforme : Issue de secours dégagée');
      expect((await reserves()).map((r) => r.title)).toContain('Issue de secours dégagée');
    });

    await test.step('lot de photos, dont une devient une réserve', async () => {
      await choisir(app, photos);
      await ligne.getByRole('button', { name: `Ajouter des photos à ${visite.ref}` }).click();
      await expect(dialog.getByText('2 photos sont ajoutées à la visite.')).toBeVisible();
      await dialog.getByLabel('Réserve pour photo-2.png').fill('Peinture écaillée');
      await expect(dialog.getByRole('img')).toHaveCount(2);
      await shot(page, 'd1078-photos');
      await lisibleClairEtSombre(page, 'Photos de la visite');
      await dialog.getByRole('button', { name: 'Créer 1 réserve' }).click();
      await expect(dialog).toHaveCount(0);
      const peinture = (await reserves()).find((r) => r.title === 'Peinture écaillée')!;
      expect(peinture.fields).toMatchObject({ visite: visite.id, photos: [expect.stringMatching(/\/photo-2\.png$/)] });
      expect((await appelPont<Item>(page, 'items.get', { id: visite.id })).fields.photos).toEqual([expect.stringMatching(/\/photo-1\.png$/)]);
      await shot(page, 'd1078-visites');
    });

    await test.step('compte rendu : les points en tableau', async () => {
      const cible = join(dir, 'visite.pdf');
      await app.evaluate(({ dialog: d }, p) => {
        (d as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
      }, cible);
      await ligne.getByRole('button', { name: `Compte rendu de ${visite.ref}` }).click();
      await page.locator(`[data-export-submit="visit-${visite.ref}"]`).click();
      await expect(page.locator(`[data-export-close="visit-${visite.ref}"]`)).toBeVisible({ timeout: 30_000 });
      expect(readFileSync(cible).subarray(0, 5).toString()).toBe('%PDF-');
      if (process.env.POS_KEEP_PDF) writeFileSync(process.env.POS_KEEP_PDF, readFileSync(cible));
    });
  } finally {
    await app.close();
  }
});
