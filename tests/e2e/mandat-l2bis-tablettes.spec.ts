/**
 * D-288, tranche tablettes-e2e (vague 11, CH-391 ; L2bis-R, partie poste seul) — recette du comité « Tablettes » rejouée d'un trait
 * sur l'application assemblée, un seul poste, données fictives.
 *
 * Préparation par le pont (déclarée, hors gestes) : espace créé à l'écran ; méthode d'essai « Simple » plus un type « Réserve »
 * (contenu de méthode d'essai, pas du noyau) et une section « Réserves ouvertes » au compte rendu ; projet « Tablettes » ; décision
 * attendue ; point d'avancement daté ; messagerie d'envoi seul vers le relais SMTP simulé local (relais ouvert à ce poste, aucun
 * mot de passe) ; coffre d'essai (`ensureTestVault`) ; fichiers « reçus » fabriqués (présentation PPTX d'un partenaire, PV de recette
 * en PDF). Bouchons du processus principal (jamais lus par le produit) : boîte d'enregistrement (`stubSave`) et second écran simulé.
 *
 * Comité 1, validation avec les référents métier (gestes à l'écran) :
 *  1. « Préparer la réunion de comité… » depuis le point : réunion R-1, décision attendue à l'ordre du jour.
 *  2. Dossier : « diaporama du point » joint (support daté : date et météo du point en première diapositive).
 *  3. Documents : la présentation reçue est ajoutée, son tableau corrigé dans Project OS (V2) ; le PV PDF est ajouté ; les deux
 *     sont joints à la réunion (V2 de la présentation).
 *  4. Tenue, second écran simulé : PV projeté sur le vidéoprojecteur, diapositive suivante, écran noir puis reprise sur la même
 *     diapositive ; la présentation corrigée (V2) projetée à son tour ; la note privée n'atteint jamais l'écran public.
 *  5. Réserve saisie en séance (« Saisir un élément depuis… ») : RS-1 au registre du projet.
 *  6. Clôture, compte rendu V1 publié (réserve listée, note privée absente), envoyé aux référents par le relais simulé.
 * Comité 2, comité de direction (autre public) :
 *  7. R-2 planifiée : RS-1 suivie depuis la préparation, inscrite à l'ordre du jour, levée depuis le registre en séance.
 *  8. Clôture, compte rendu de R-2 publié et envoyé à la direction.
 *     Constat B1 levé (suites-cr, D-310 Q7) : le brouillon de R-2 propose « Réserve RS-1 « … » levée le … » sous le point.
 * Retour au comité 1 : compte rendu corrigé en V2 (motif) sans régénération imposée, RS-1 toujours en « Réserves ouvertes » (état du
 * jour de la réunion ; constat B2 levé, suites-cr, D-310 Q8), le changement depuis dit en mots ; panne : le relais refuse un destinataire, rien n'est remis, l'échec
 * est listé ; renvoi de la V2 aux référents ; l'édition V1 envoyée reste consultable telle quelle, avec son envoi.
 *
 * Limites (Q12) : aucun poste Windows, aucun second écran physique, aucun relais réel, aucun PowerPoint ; LibreOffice du conteneur
 * convertit la présentation pour la projection (service de fond, compté à part). Protocole physique :
 * `docs/chantiers/mandat-autonomie/recette-tablettes.md`.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import type { MeetingDetail } from '../../src/core/contracts/api/meetings';
import { formatDateFr } from '../../src/core/domain/dates';
import { withRecommendedDocuments } from '../../src/core/documents/recommended';
import { readZipPart } from '../fixtures/formats/odf-builder';
import { writeRecuPptx } from '../fixtures/formats/recus-builder';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';
import { startSimulatedRelay } from '../helpers/simulated/mandat-envois-relais';
import { ensureTestVault, isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { deplier, deplierOutilsReunion } from './helpers/blocs-replies';
import { fermerFiche } from './helpers/fiche';
import { ouvrirEcranPublic } from './helpers/ecran-public';
import { versionLue } from './helpers/magasin';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} → ${r.error.code} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
const frDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Parties d'un message reçu par le relais simulé, décodées (base64) : `piece` est la pièce jointe, `tout` le corps et la pièce. */
function parties(data: string): { piece: string; tout: string } {
  const lines = data.split(/\r?\n/);
  const decoded: { attachment: boolean; text: string }[] = [];
  lines.forEach((l, i) => {
    if (l !== 'Content-Transfer-Encoding: base64') return;
    const head = lines.slice(Math.max(0, i - 3), i).join('\n');
    const start = lines.findIndex((x, j) => j > i && x.trim() === '');
    const end = lines.findIndex((x, j) => j > start && x.startsWith('--'));
    decoded.push({ attachment: head.includes('Content-Disposition: attachment'), text: Buffer.from(lines.slice(start + 1, end).join(''), 'base64').toString('utf8') });
  });
  const piece = decoded.filter((d) => d.attachment);
  expect(piece).toHaveLength(1);
  return { piece: piece[0]!.text, tout: decoded.map((d) => d.text).join('\n') };
}

const NOTE_PRIVEE = 'PRIVE-TAB-31 relancer la référente en aparté';

/** Méthode d'essai : « Simple » + documents recommandés + type « Réserve » (ouverte, levée), sa liste et la section « Réserves ouvertes » du compte rendu. */
async function methodeTablettes(page: Page): Promise<string> {
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'essai.tablettes', name: 'Méthode du comité Tablettes' });
  const definition = withRecommendedDocuments(draft.definition) as MethodDefinition & { modules?: Record<string, unknown> };
  definition.objectTypes.push({ key: 'reserve', label: 'Réserve', pluralLabel: 'Réserves', refPrefix: 'RS', traits: [], workflow: 'reserve', fields: [{ key: 'acteur', label: 'Acteur', type: 'text' }] });
  definition.workflows.push({
    key: 'reserve',
    label: 'Cycle des réserves',
    initial: 'ouverte',
    states: [
      { key: 'ouverte', label: 'Ouverte', category: 'active' },
      { key: 'levee', label: 'Levée', category: 'done' },
    ],
  });
  definition.views.push({ key: 'reserves', label: 'Réserves', kind: 'list', typeKeys: ['reserve'], columns: ['ref', 'title', 'state', 'acteur'] });
  definition.modules = {
    ...(definition.modules ?? {}),
    meetings: {
      meetingTypes: [
        {
          key: 'comite',
          label: 'Comité',
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'faits', kind: 'facts', title: 'Faits et échanges' },
            { key: 'reserves', kind: 'items', title: 'Réserves ouvertes', items: { typeKey: 'reserve', states: ['ouverte'], fields: ['acteur'] } },
          ],
        },
      ],
    },
  };
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
  return draft.key;
}

/** Écrans simulés : écran du poste + vidéoprojecteur (id 4242, à droite), comme `mandat-b4-dossier-seance`. */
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

async function stubSave(app: ElectronApplication, target: string) {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, target);
}

/** « Ajouter un document… » de l'onglet Documents (geste à l'écran). */
async function ajouterDocument(page: Page, projectId: string, path: string, title: string): Promise<DocumentDetail> {
  await page.getByRole('button', { name: 'Ajouter un document…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ajouter un document' });
  await dialog.getByLabel('Fichier').fill(path);
  await dialog.getByLabel('Titre du document').fill(title);
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(dialog).toBeHidden();
  const found = (await api<{ item: { id: string; title: string } }[]>(page, 'documents.list', { projectId })).find((d) => d.item.title === title)!;
  return api<DocumentDetail>(page, 'documents.get', { documentId: found.item.id });
}

/** Un accord ne vaut que dans la minute de son aperçu (règle du produit) : pas d'aperçu dans les 15 dernières secondes. */
async function awayFromMinuteEnd(): Promise<void> {
  const seconds = new Date().getSeconds();
  if (seconds >= 45) await new Promise((r) => setTimeout(r, (61 - seconds) * 1000));
}

/** Envoi du compte rendu depuis le panneau de la réunion : destinataires (sauf `null` : déjà repris), version choisie, aperçu exact, accord, « Envoyer ». */
async function envoyer(meeting: Locator, to: string | null, version: number): Promise<Locator> {
  const panel = meeting.locator('[data-mailsend-meeting]');
  if (to !== null) await panel.getByLabel('Destinataires').fill(to);
  await panel.getByLabel('Compte rendu à joindre').selectOption(String(version));
  await panel.getByLabel('Format de la pièce jointe').selectOption('html');
  await awayFromMinuteEnd();
  await panel.getByRole('button', { name: 'Voir le message exact' }).click();
  const preview = panel.getByLabel('Message exact');
  await preview.getByLabel('J’accepte que ce message et sa pièce jointe soient envoyés à ces destinataires.').check();
  await preview.getByRole('button', { name: 'Envoyer', exact: true }).click();
  return panel;
}

/** Clôture de la séance (« Fiche et statut » → « Tenue »). */
async function cloturer(page: Page, meeting: Locator) {
  const dialog = page.getByRole('dialog');
  await meeting.getByRole('button', { name: 'Fiche et statut' }).click();
  await dialog.getByRole('button', { name: 'Tenue', exact: true }).click();
  await fermerFiche(dialog);
  await expect(meeting.locator('[data-meeting-state="held"]')).toBeVisible();
}

const ouvrirReunion = async (page: Page, ref: string): Promise<Locator> => {
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator(`.meetings-row[data-item-ref="${ref}"]`).click();
  await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
  const m = page.locator(`.meetings-meeting[data-meeting-ref="${ref}"]`);
  await expect(m).toBeVisible();
  return m;
};

/**
 * LibreOffice du poste, exigé par les diapositives du parcours (rendu du .pptx reçu). Absent, le parcours s'ignore avec
 * motif et la seconde passe de la recette Windows (avec LibreOffice, `scripts/windows/parcours-libreoffice-plan.mjs`, qui
 * retient les parcours citant hasSoffice()) le joue ; recette Windows du 2026-12-16 : il échouait sans LibreOffice.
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

/** LibreOffice trouvé pendant le parcours : annotation « libreoffice » relue par la seconde passe de la recette Windows. */
function annoterLibreOffice(present: boolean): boolean {
  if (present) test.info().annotations.push({ type: 'libreoffice', description: 'LibreOffice trouvé par hasSoffice()' });
  return present;
}

test('recette Tablettes sur un poste : deux comités d’un trait, support daté, PPTX reçu corrigé, PV PDF, second écran, noir et reprise, réserve suivie, CR V1 puis V2 envoyés par le relais simulé', async () => {
  test.setTimeout(600_000);
  test.skip(!hasSoffice(), 'LibreOffice (soffice) absent : les diapositives du .pptx reçu ne peuvent pas être rendues.');
  const relay = await startSimulatedRelay();
  relay.open = true;
  let app: ElectronApplication | undefined;
  const s = sandbox();
  const recus = join(s.root, 'recus');
  mkdirSync(recus, { recursive: true });
  const pptxRecu = writeRecuPptx(join(recus, 'tableau-partenaire.pptx'));
  const pvPdf = join(recus, 'PV-recette-metier.pdf');
  writeFileSync(pvPdf, makePdf(3, { size: [640, 360] }));
  const today = isoToday();
  const problems: string[] = [];
  try {
    const launched = await launch(s);
    app = launched.app;
    const page = launched.page;
    await page.setViewportSize({ width: 1440, height: 900 });
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    // ---- Préparation par le pont (déclarée en tête).
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace Tablettes');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace Tablettes'));
    await page.getByLabel('Votre nom').fill('Claire');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace Tablettes');
    await ensureTestVault(page);
    const methodKey = await methodeTablettes(page);
    const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Tablettes', methodKey, fields: {} })).id;
    await api(page, 'items.create', { projectId, typeKey: 'decision', title: 'Valider le déploiement des tablettes' });
    await api(page, 'report.create', { projectId, reportDate: today, weather: 'watch', weatherNote: 'Recette métier en cours' });
    await api(page, 'connectors.mailCreate', { projectId, label: 'Relais de la structure', smtp: { host: '127.0.0.1', port: relay.port, security: 'none', username: '', from: 'projet@exemple.test' } });
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Tablettes');

    // ---- Comité 1. 1. « Préparer la réunion de comité… » depuis le point d'avancement.
    await ongletProjet(page, 'Points d’avancement', { exact: true });
    await page.getByRole('button', { name: `Préparer la réunion de comité du point du ${frDate(today)}` }).click();
    const prep = page.getByRole('dialog');
    await expect(prep.getByLabel('Objet')).toHaveValue(`Comité — point du ${frDate(today)}`);
    await prep.getByLabel('Objet').fill('Comité de validation métier');
    await prep.getByRole('button', { name: 'Préparer la réunion' }).click();
    await expect(prep).toBeHidden({ timeout: 30_000 });
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await expect(r1).toBeVisible();
    await expect(r1.locator('.meetings-agenda li').first()).toContainText('Valider le déploiement des tablettes');
    await r1.getByLabel('Nouveau point').fill('Recette métier');
    await r1.getByRole('button', { name: 'Ajouter le point' }).click();
    await expect(r1.locator('.meetings-agenda li')).toHaveCount(2);

    // 2. Support daté : diaporama du point joint au dossier ; date et météo du point en première diapositive.
    const dossier = r1.locator('[data-seance-dossier]');
    await deplier(dossier);
    const support = join(s.root, 'Support-comite-1.pptx');
    await stubSave(app, support);
    await dossier.locator('[data-seance-attach-deck]').click();
    await expect(dossier.locator('[data-seance-piece="Support-comite-1.pptx"]')).toBeVisible({ timeout: 30_000 });
    expect(readZipPart(support, 'ppt/slides/slide1.xml')).toContain(`Point du ${frDate(today)}`);
    expect(readZipPart(support, 'ppt/slides/slide1.xml')).toContain('Météo : ⛅ À surveiller');

    // 3. Documents : présentation reçue, tableau corrigé dans Project OS (V2) ; PV PDF ajouté.
    await ongletProjet(page, 'Documents', { exact: true });
    const recu = await ajouterDocument(page, projectId, pptxRecu, 'Tableau du partenaire');
    const recuV1 = sha(await versionLue(page, recu.versions[0]!));
    await page.locator(`.documents-row[data-item-ref="${recu.item.ref}"]`).click();
    await page.locator(`.documents-document[data-document-ref="${recu.item.ref}"]`).getByTestId('document-native').click();
    const editor = page.getByTestId('native-editor');
    await editor.getByTestId('native-start').click();
    await editor.getByLabel('Tableau 1 de la diapositive 2, ligne 2, colonne 2').fill('40 tablettes livrées');
    await editor.getByTestId('native-save').click();
    await expect(editor).toHaveAttribute('data-native-version', '2');
    const recuApres = await api<DocumentDetail>(page, 'documents.get', { documentId: recu.item.id });
    expect(recuApres.versions.map((v) => v.version)).toEqual([1, 2]);
    expect(readZipPart(await versionLue(page, recuApres.versions[1]!), 'ppt/slides/slide2.xml')).toContain('40 tablettes livrées');
    expect(sha(await versionLue(page, recuApres.versions[0]!))).toBe(recuV1);
    await editor.getByRole('button', { name: 'Fermer', exact: true }).click();
    const pv = await ajouterDocument(page, projectId, pvPdf, 'PV de recette métier');

    // Dossier de R-1 : la V2 de la présentation corrigée et le PV joints.
    const m1 = await ouvrirReunion(page, 'R-1');
    const d1 = m1.locator('[data-seance-dossier]');
    await deplier(d1);
    await d1.locator('[data-seance-document]').selectOption(recu.item.id);
    await expect(d1.locator('[data-seance-version] option').first()).toContainText('Version 2');
    await d1.locator('[data-seance-attach-version]').click();
    const recuV2Name = recuApres.versions[1]!.fileName;
    await expect(d1.locator(`[data-seance-piece="${recuV2Name}"]`)).toBeVisible();
    await d1.locator('[data-seance-document]').selectOption(pv.item.id);
    await d1.locator('[data-seance-attach-version]').click();
    const pvName = pv.versions[0]!.fileName;
    await expect(d1.locator(`[data-seance-piece="${pvName}"]`)).toBeVisible();
    await shot(page, 'mandat-l2bis-tablettes-01-dossier', { hideNotifications: true });

    // 4. Tenue : participants (référents), note privée, PV projeté sur le second écran, noir et reprise.
    await deuxEcrans(app);
    await m1.getByRole('tab', { name: 'Tenue' }).click();
    for (const name of ['Marie Martin', 'Paul Durand']) {
      await m1.getByLabel('Nom du participant').fill(name);
      await m1.getByRole('button', { name: 'Ajouter le participant' }).click();
      await expect(m1.locator(`tr[data-participant="${name}"]`)).toBeVisible();
    }
    // Point courant : « Recette métier » (la note privée ne se tape que sur le point courant).
    await m1.locator('[data-console]').getByRole('button', { name: 'Suivant', exact: true }).click();
    await expect(m1.locator('[data-console-current]')).toHaveText('Recette métier');
    const privatePoint = m1.locator('[data-private-point="Recette métier"]');
    await privatePoint.getByLabel('Notes privées (restent sur ce poste, jamais dans le compte rendu)').fill(NOTE_PRIVEE);
    await privatePoint.getByRole('button', { name: 'Enregistrer la note privée' }).click();
    await expect(privatePoint.getByRole('button', { name: 'Enregistrer la note privée' })).toBeDisabled();
    const recettePoint = m1.locator('.meetings-point[data-agenda-title="Recette métier"]');
    await recettePoint.getByRole('textbox').first().fill('Recette validée sous réserve du test hors ligne.');
    await recettePoint.getByRole('button', { name: 'Enregistrer les notes' }).click();
    await expect(recettePoint.getByRole('button', { name: 'Enregistrer les notes' })).toBeDisabled();

    const slides = m1.locator('[data-slides]');
    await slides.getByLabel('Présentation').selectOption({ label: pvName });
    await slides.locator('[data-slides-open]').click();
    await expect(slides.locator('[data-slide-number]')).toHaveText('Diapositive 1 sur 3', { timeout: 30_000 });
    const pub = await ouvrirEcranPublic(app, () => m1.locator('[data-public-start]').click());
    await expect(pub.locator('#diapo')).toBeVisible({ timeout: 15_000 });
    await expect(pub.locator('#titre')).toHaveText('Recette métier');
    // Écran simulé (x = 1440) sans moniteur réel derrière : Windows replace la fenêtre plein écran sur un moniteur existant.
    // Placement sur le second écran vérifié sous Linux ; sous Windows, il demande un vrai second écran (recette sur poste).
    if (process.platform !== 'win32') await expect.poll(async () => (await fenetrePublique(app!))?.x ?? 0).toBeGreaterThanOrEqual(1440);
    const pvAttId = (await slides.getAttribute('data-presented-attachment'))!;
    expect(pvAttId).toBeTruthy();
    await expect.poll(async () => (await pub.locator('#diapo').getAttribute('src')) ?? '').toMatch(/^data:image\//);
    const diapo1 = (await pub.locator('#diapo').getAttribute('src'))!;
    await m1.getByRole('button', { name: 'Diapositive suivante' }).click();
    await expect(slides.locator('[data-slide-number]')).toHaveText('Diapositive 2 sur 3');
    await expect.poll(async () => (await pub.locator('#diapo').getAttribute('src')) ?? '').not.toBe(diapo1);
    await expect.poll(async () => (await pub.locator('#diapo').getAttribute('src')) ?? '').toMatch(/^data:image\//);
    const avantNoir = (await pub.locator('#diapo').getAttribute('src'))!;
    expect(await pub.locator('html').innerHTML()).not.toContain(NOTE_PRIVEE);
    // Écran noir, puis reprise : même diapositive.
    const noir = m1.locator('[data-public-black]');
    await noir.click();
    await expect(pub.locator('#public')).toHaveAttribute('data-noir', 'true');
    await expect(pub.locator('#diapo')).toBeHidden();
    await shot(pub, 'mandat-l2bis-tablettes-02-noir');
    await noir.click();
    await expect(pub.locator('#public')).toHaveAttribute('data-noir', 'false');
    await expect(pub.locator('#diapo')).toBeVisible();
    await expect(slides.locator('[data-slide-number]')).toHaveText('Diapositive 2 sur 3');
    await expect(slides).toHaveAttribute('data-presented-slide', '2');
    await expect(pub.locator('#diapo')).toHaveAttribute('src', avantNoir);
    // La présentation reçue corrigée (V2), projetée à son tour (convertie par LibreOffice, service de fond).
    await slides.getByLabel('Présentation').selectOption({ label: recuV2Name });
    await slides.locator('[data-slides-open]').click();
    await expect(slides.locator('[data-slide-number]')).toHaveText(/^Diapositive 1 sur \d+$/, { timeout: 90_000 });
    await expect(slides).toHaveAttribute('data-presented-attachment', /.+/);
    await expect(slides).not.toHaveAttribute('data-presented-attachment', pvAttId);
    await expect.poll(async () => (await pub.locator('#diapo').getAttribute('src')) ?? '').toMatch(/^data:image\//);
    await expect.poll(async () => (await pub.locator('#diapo').getAttribute('src')) ?? '').not.toBe(avantNoir);
    // Note privée : jamais à l'écran public.
    expect(await pub.locator('html').innerHTML()).not.toContain(NOTE_PRIVEE);
    await shot(page, 'mandat-l2bis-tablettes-03-tenue', { hideNotifications: true });

    // 5. Réserve saisie en séance : RS-1 au registre.
    await m1.getByRole('button', { name: 'Saisir un élément depuis « Recette métier »' }).click();
    const quick = page.getByRole('dialog');
    await quick.getByLabel('Nature de l’élément').selectOption({ label: 'Réserve' });
    await quick.locator('#meetings-quick-title').fill('Test hors ligne non fait');
    await quick.getByLabel('Acteur').fill('Marie Martin');
    await quick.getByRole('button', { name: 'Enregistrer l’élément' }).click();
    await expect(quick).toBeHidden();
    const pubClosed = pub.waitForEvent('close');
    await m1.locator('[data-public-stop]').click();
    await pubClosed;
    const reserve = (await api<{ id: string; ref: string; title: string; state: string }[]>(page, 'items.list', { projectId, typeKeys: ['reserve'] }))[0]!;
    expect([reserve.ref, reserve.title, reserve.state]).toEqual(['RS-1', 'Test hors ligne non fait', 'ouverte']);

    // 6. Clôture, CR V1 publié (réserve listée, note privée absente), envoyé aux référents.
    await cloturer(page, m1);
    await m1.getByRole('tab', { name: 'Compte rendu' }).click();
    await expect(m1.getByLabel('Réserves ouvertes')).toHaveValue(/RS-1 Test hors ligne non fait/);
    await m1.getByRole('button', { name: 'Valider le compte rendu' }).click();
    const cr1v1 = m1.locator('details[data-version="1"]');
    await expect(cr1v1).toContainText('Figée');
    await expect(cr1v1).toContainText('RS-1 Test hors ligne non fait');
    await expect(cr1v1).not.toContainText(NOTE_PRIVEE);
    const panel1 = await envoyer(m1, 'marie.martin@exemple.test, paul.durand@exemple.test', 1);
    await expect(panel1.locator('[data-send-mail-sent]')).toContainText('envoyé avec la pièce jointe CR-R-1-v1.html');
    expect(relay.received).toHaveLength(1);
    expect(relay.received[0]!.to).toEqual(['marie.martin@exemple.test', 'paul.durand@exemple.test']);
    const cr1 = parties(relay.received[0]!.data);
    expect(cr1.piece).toContain('RS-1 Test hors ligne non fait');
    expect(cr1.piece).toContain('Recette validée sous réserve du test hors ligne.');
    expect(cr1.tout).not.toContain(NOTE_PRIVEE);
    await shot(page, 'mandat-l2bis-tablettes-04-cr1-envoye', { hideNotifications: true });

    // ---- Comité 2, comité de direction. 7. R-2 planifiée ; RS-1 suivie depuis la préparation, inscrite, levée.
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('button', { name: 'Planifier une réunion' }).click();
    const plan = page.getByRole('dialog');
    await plan.getByLabel('Objet').fill('Comité de direction');
    // Tenu le jour même (suites-cr, D-310 Q7 : seule une levée le jour de la réunion est proposée au compte rendu).
    await plan.getByLabel('Date de la réunion').fill(today);
    await plan.getByRole('button', { name: 'Planifier' }).click();
    await expect(plan).toBeHidden();
    const r2 = page.locator('.meetings-meeting[data-meeting-ref="R-2"]');
    await expect(r2).toBeVisible();
    // RS-1 créée en séance du comité 1 : « Autres éléments créés depuis le … » de la préparation de R-2, encore ouverte.
    await deplier(r2.locator('[data-prep-dossier]'));
    const suivie = r2.locator('[data-section="since_previous"] li[data-item-ref="RS-1"]');
    await expect(suivie).toContainText('Test hors ligne non fait');
    await expect(suivie).toContainText('Ouverte');
    await r2.getByRole('button', { name: 'Ajouter à l’ordre du jour : RS-1' }).first().click();
    await expect(r2.locator('.meetings-agenda li', { hasText: 'RS-1' })).toBeVisible();
    await shot(page, 'mandat-l2bis-tablettes-05-reserve-suivie', { hideNotifications: true });
    await r2.getByRole('tab', { name: 'Tenue' }).click();
    await r2.getByLabel('Nom du participant').fill('Directrice générale des services');
    await r2.getByRole('button', { name: 'Ajouter le participant' }).click();
    await expect(r2.locator('tr[data-participant="Directrice générale des services"]')).toBeVisible();
    // Note publique sur le point de la réserve (seul point de R-2) ; la levée est en plus proposée par le brouillon (B1, D-310 Q7).
    const pointReserve = r2.locator('li.meetings-point', { hasText: 'RS-1' }).first();
    await pointReserve.getByRole('textbox').first().fill('Test hors ligne fait jeudi : la direction lève la réserve RS-1.');
    await pointReserve.getByRole('button', { name: 'Enregistrer les notes' }).click();
    await expect(pointReserve.getByRole('button', { name: 'Enregistrer les notes' })).toBeDisabled();
    // Réserve levée depuis le registre (fiche de l'élément).
    await ongletProjet(page, 'Réserves', { exact: true });
    const ligne = page.locator('.view-list tr[data-item-ref="RS-1"]');
    await ligne.getByRole('button', { name: 'Test hors ligne non fait', exact: true }).click();
    const fiche = page.getByRole('dialog');
    await fiche.getByRole('button', { name: 'Levée' }).click();
    await expect.poll(async () => (await api<{ state: string }>(page, 'items.get', { id: reserve.id })).state).toBe('levee');
    await fiche.getByRole('button', { name: 'Fermer' }).first().click();
    await expect(ligne).toContainText('Levée');

    // 8. Clôture de R-2, CR publié et envoyé à la direction.
    const m2 = await ouvrirReunion(page, 'R-2');
    await cloturer(page, m2);
    await m2.getByRole('tab', { name: 'Compte rendu' }).click();
    await expect(m2.getByLabel('Réserves ouvertes')).toBeVisible();
    await expect(m2.getByLabel('Réserves ouvertes')).not.toHaveValue(/RS-1/);
    // B1 (D-310 Q7) : la levée pendant la réunion est proposée sous le point, sans ressaisie.
    const levee = `Réserve RS-1 « Test hors ligne non fait » levée le ${formatDateFr(today)}`;
    expect(await m2.getByLabel('Faits et échanges').inputValue()).toContain(`la direction lève la réserve RS-1.\n   ${levee}`);
    await m2.getByRole('button', { name: 'Valider le compte rendu' }).click();
    await expect(m2.locator('details[data-version="1"]')).toContainText('Figée');
    const panel2 = await envoyer(m2, 'direction@exemple.test', 1);
    await expect(panel2.locator('[data-send-mail-sent]')).toContainText('envoyé avec la pièce jointe CR-R-2-v1.html');
    expect(relay.received).toHaveLength(2);
    expect(relay.received[1]!.to).toEqual(['direction@exemple.test']);
    const cr2 = parties(relay.received[1]!.data);
    expect(cr2.piece).toContain('la direction lève la réserve RS-1');
    expect(cr2.piece).toContain(levee);
    expect(cr2.tout).not.toContain(NOTE_PRIVEE);

    // ---- Retour au comité 1 : CR corrigé en V2 (motif), puis renvoyé ; panne du relais d'abord.
    const c1 = await ouvrirReunion(page, 'R-1');
    await c1.getByRole('tab', { name: 'Compte rendu' }).click();
    // B2 (D-310 Q8) : RS-1 levée depuis ; la correction garde l'état du jour de la réunion, sans régénération imposée, et le
    // changement est dit en mots.
    await expect(c1.locator('[data-day-state="changed"]')).toContainText('RS-1 « Test hors ligne non fait » ne figurerait plus aujourd’hui dans « Réserves ouvertes » (état actuel : Levée).');
    await expect(c1.locator('[data-source-changed]')).toHaveCount(0);
    await expect(c1.getByLabel('Réserves ouvertes')).toHaveValue(/RS-1 Test hors ligne non fait/);
    await c1.getByLabel('Faits et échanges').fill('Recette validée sous réserve du test hors ligne. Erratum : test hors ligne prévu jeudi.');
    await c1.getByRole('button', { name: 'Enregistrer les corrections' }).click();
    await c1.getByLabel('Motif de la correction').fill('Échéance du test hors ligne corrigée');
    await c1.getByRole('button', { name: 'Valider la version 2' }).click();
    await expect(c1.locator('details[data-version="2"]')).toContainText('Figée');
    // Panne : le relais refuse d'acheminer vers une adresse ; refus nommé, rien n'est remis, l'échec est listé.
    relay.relayDenied = ['marie.martin@exemple.test'];
    const panel3 = await envoyer(c1, 'marie.martin@exemple.test, paul.durand@exemple.test', 2);
    await expect(panel3.getByRole('alert')).toContainText('relais refusé par le serveur SMTP');
    // Aucune remise partielle : Paul Durand, accepté par le relais, ne reçoit rien non plus.
    expect(relay.received).toHaveLength(2);
    const sends = c1.locator('[data-meeting-sends]');
    await expect(sends.locator('[data-meeting-send="failed"]')).toHaveCount(1);
    // Reprise : relais rétabli, la V2 part une seule fois.
    relay.relayDenied = [];
    // Destinataires repris d'un clic depuis l'envoi de la V1 (aucune ressaisie), puis aperçu, accord, envoi.
    await sends.locator('[data-meeting-send="sent"]').getByRole('button', { name: 'Reprendre ces destinataires' }).click();
    await expect(panel3.getByLabel('Destinataires')).toHaveValue('marie.martin@exemple.test, paul.durand@exemple.test');
    await envoyer(c1, null, 2);
    await expect(panel3.locator('[data-send-mail-sent]')).toContainText('envoyé avec la pièce jointe CR-R-1-v2.html');
    expect(relay.received).toHaveLength(3);
    expect(relay.received[2]!.to).toEqual(['marie.martin@exemple.test', 'paul.durand@exemple.test']);
    const cr1v2 = parties(relay.received[2]!.data);
    expect(cr1v2.piece).toContain('Erratum : test hors ligne prévu jeudi.');
    expect(cr1v2.tout).not.toContain(NOTE_PRIVEE);
    // B2 (D-310 Q8) : la V2 dit l'état des réserves du jour du comité 1 ; RS-1, levée au comité 2, y reste ouverte.
    expect(cr1v2.piece).toContain('RS-1 Test hors ligne non fait');
    await new Promise((r) => setTimeout(r, 1500));
    expect(relay.received).toHaveLength(3);
    const envoyes = sends.locator('[data-meeting-send="sent"] [data-send-minutes]');
    await expect(envoyes).toHaveCount(2);
    await expect(envoyes.filter({ hasText: 'version 1 (CR-R-1-v1.html)' })).toHaveCount(1);
    await expect(envoyes.filter({ hasText: 'version 2 (CR-R-1-v2.html)' })).toHaveCount(1);
    // L'édition V1 envoyée au premier comité reste consultable telle quelle.
    const v1 = c1.locator('details[data-version="1"]');
    await v1.locator('summary').click();
    await expect(v1).toContainText('Recette validée sous réserve du test hors ligne.');
    await expect(v1).not.toContainText('Erratum');
    await expect(v1).toContainText('RS-1 Test hors ligne non fait');
    await expect(v1).not.toContainText(NOTE_PRIVEE);
    await expect(c1.locator('details[data-version="2"]')).toContainText('correction : Échéance du test hors ligne corrigée');
    await shot(page, 'mandat-l2bis-tablettes-06-cr-v2', { hideNotifications: true });

    // État final : une seule réserve, levée ; présentation reçue en V1 (intacte) et V2 ; trois envois remis, un échec.
    const detail = await api<MeetingDetail>(page, 'meetings.get', { meetingId: (await api<{ item: { id: string; ref: string } }[]>(page, 'meetings.list', { projectId })).find((m) => m.item.ref === 'R-1')!.item.id });
    expect(detail.minutesVersions.map((v) => v.version)).toEqual([1, 2]);
    expect(await api<unknown[]>(page, 'items.list', { projectId, typeKeys: ['reserve'] })).toHaveLength(1);
    expect(problems).toEqual([]);
  } finally {
    await app?.close();
    await relay.close();
  }
});
