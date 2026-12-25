/**
 * Images `img-*` du guide pour les chapitres « Documents et modèles », « Réunions et enregistrements » et « Schémas et tableau blanc » :
 * documents rangés, visas, page en cours d'écriture, ordre du jour, séance, procédure, tableau blanc. Un seul projet, préparé par le pont.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { isoToday, launch, sandbox } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { cadrer, CAMILLE, creerMesProjets, HUGO, INES, NADIA, reposer } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { photoGuide } from './helpers/photo-guide';
import { appelPont } from './helpers/pont';

const PROJET = 'Refonte du site';

interface Fiche {
  id: string;
  rev: number;
}
interface Doc {
  item: Fiche;
  versions: { id: string; version: number }[];
}

const toutAfficher = (dessin: Locator): Promise<void> => dessin.getByRole('button', { name: 'Tout afficher' }).click();
/** Comme `cadrer`, avec un peu d'air au-dessus du sujet : son titre ne touche pas le bord. */
async function cadrerSousLeBord(cible: Locator, marge = 14): Promise<void> {
  await cible.evaluate((el, px) => {
    (el as unknown as { style: { scrollMarginTop: string } }).style.scrollMarginTop = `${px}px`;
  }, marge);
  await cadrer(cible);
}
async function changerStatut(page: Page, id: string, to: string): Promise<void> {
  const { rev } = await appelPont<Fiche>(page, 'items.get', { id });
  await appelPont(page, 'items.transition', { id, rev, to });
}

/** Trois dossiers, six documents de statuts différents, un circuit de visa à deux réponses sur trois. */
async function preparerDocuments(page: Page, projectId: string): Promise<void> {
  const texte = (text: string) => ({ kind: 'text', text });
  const creer = (title: string, folderId: string | null, blocks: unknown[] = [texte(title)], description = '') =>
    appelPont<Doc>(page, 'documents.createPage', { projectId, typeKey: 'document', title, blocks, fields: { redacteur: CAMILLE, description }, ...(folderId ? { folderId } : {}) });
  const dossier = async (name: string) => (await appelPont<{ id: string }>(page, 'documents.createShelf', { projectId, name, parentId: null })).id;
  const [cadrage, contenus, ligne] = [await dossier('Cadrage'), await dossier('Contenus'), await dossier('Mise en ligne')];
  const note = await creer('Note de cadrage', cadrage);
  const besoins = ['Ce que le nouveau site doit permettre :', '- trouver une page en trois clics ;', '- lire le site sur un téléphone ;', '- écrire à la bonne équipe ;', '- reprendre les pages utiles de l’ancien site ;', '- mettre une page à jour sans aide technique.'];
  const cahier = await creer('Cahier des charges', cadrage, undefined, besoins.join('\n'));
  const charte = await creer('Charte rédactionnelle', contenus);
  await creer('Plan du site', contenus);
  await creer('Préparer la mise en ligne', ligne, [
    { kind: 'heading', level: 1, text: 'Avant le jour J' },
    { kind: 'text', role: 'done', text: 'Relire les pages d’accueil et de contact' },
    { kind: 'text', role: 'done', text: 'Vérifier les liens et les images' },
    { kind: 'text', role: 'todo', text: 'Sauvegarder l’ancien site' },
    { kind: 'text', role: 'todo', text: 'Prévenir les équipes' },
    { kind: 'heading', level: 1, text: 'Qui fait quoi' },
    {
      kind: 'table',
      columns: ['Étape', 'Responsable', 'Heure'],
      rows: [['Couper l’ancien site', HUGO, '8 h'], ['Ouvrir le nouveau site', NADIA, '9 h']].map((cells) => ({ cells })),
    },
    { kind: 'heading', level: 1, text: 'Contacts utiles' },
  ]);
  await creer('Questions fréquentes', null);
  for (const d of [note, charte]) await changerStatut(page, d.item.id, 'termine');
  await appelPont(page, 'documents.saveNativeVersion', { documentId: charte.item.id, baseVersion: 1, blocks: [texte('Phrases courtes, mots simples.')] });

  type Visas = { circuits: { reviewers: { id: string; name: string }[] }[] };
  const { circuits } = await appelPont<Visas>(page, 'docReview.open', {
    documentId: cahier.item.id,
    versionId: cahier.versions[0]!.id,
    version: 1,
    reviewers: [NADIA, HUGO, INES].map((name) => ({ accountId: null, name })),
  });
  const viser = (name: string, visa: Record<string, string>) =>
    appelPont(page, 'docReview.inscribeVisa', { reviewerId: circuits[0]!.reviewers.find((r) => r.name === name)!.id, receivedOn: isoToday(), ...visa });
  await viser(NADIA, { verdict: 'favorable', source: 'courriel' });
  await viser(HUGO, { verdict: 'favorable_with_reserves', reason: 'Préciser le délai de reprise des anciennes pages.', source: 'réunion d’équipe' });
}

/** Notes d'un atelier, par section : texte et votes. */
const SECTIONS = [
  ['Trouver vite', 'yellow', [['Recherche en haut de page', 4], ['Moins de rubriques', 2], ['Plan du site en bas', 0]]],
  ['Lire facilement', 'green', [['Pages lisibles sur téléphone', 5], ['Phrases courtes', 3], ['Une photo par page', 0]]],
  ['Nous joindre', 'blue', [['Un seul formulaire', 3], ['Réponse sous deux jours', 1]]],
] as const;

/** Quatre étapes seulement : le dessin tient en largeur, ses textes restent lisibles une fois l'image réduite. */
async function preparerSchemas(page: Page, projectId: string): Promise<void> {
  const creer = (title: string, content: unknown) => appelPont(page, 'documents.createDiagram', { projectId, typeKey: 'document', title, content });
  const etape = (id: string, label: string, shape: string, lane: string, color?: string) => ({ id, label, shape, lane, x: 0, y: 0, ...(color ? { color } : {}) });
  await creer('Demander une nouvelle page', {
    schemaVersion: 1,
    kind: 'procedure',
    lanes: [['accueil', 'Accueil'], ['redaction', 'Rédaction'], ['comite', 'Comité de suivi']].map(([id, label]) => ({ id, label })),
    nodes: [
      etape('n1', 'Recevoir la demande', 'start', 'accueil'),
      etape('n2', 'Page utile ?', 'decision', 'comite', 'yellow'),
      etape('n3', 'Publier la page', 'end', 'redaction', 'green'),
      etape('n4', 'Expliquer le refus', 'end', 'accueil', 'orange'),
    ],
    edges: [{ from: 'n1', to: 'n2' }, { from: 'n2', to: 'n3', label: 'Oui' }, { from: 'n2', to: 'n4', label: 'Non' }],
  });
  await creer('Atelier : idées pour le site', {
    schemaVersion: 4,
    kind: 'whiteboard',
    nodes: SECTIONS.flatMap(([, color, notes], k) =>
      notes.map(([label, votes], i) => ({ id: `n${k}${i}`, label, shape: 'note', color, x: k * 264 + 20, y: 50 + i * 145, w: 200, h: 120, ...(votes ? { votes } : {}) })),
    ),
    edges: [],
    strokes: [],
    sections: SECTIONS.map(([label, color], k) => ({ id: `z${k}`, label, color, x: k * 264, y: 0, w: 240, h: 490 })),
  });
}

/** Un comité déjà tenu, puis le suivant, un mardi à 10 h, avec ses participants et son ordre du jour minuté. */
async function preparerReunions(page: Page, projectId: string): Promise<void> {
  const planifier = async (date: string, heures = {}) =>
    (await appelPont<{ meeting: Fiche }>(page, 'meetings.schedule', { projectId, title: 'Comité de suivi', date, modality: 'room', ...heures })).meeting.id;
  await changerStatut(page, await planifier('2026-12-15'), 'tenue');
  const meetingId = await planifier('2027-01-12', { hours: { start: '10:00', end: '11:00', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone } });
  for (const [name, role] of [[CAMILLE, 'Pilote'], [NADIA, 'Contenus'], [HUGO, 'Technique']])
    await appelPont(page, 'meetings.addParticipant', { meetingId, name, role, attendance: 'unknown' });
  for (const [title, durationMin, purpose, presenter, notes] of [
    ['Tour de table', 5, 'inform', CAMILLE, ''],
    ['Avancement des contenus', 15, 'inform', NADIA, 'Douze pages prêtes sur vingt.\nLes photos arrivent vendredi.'],
    ['Reprise des anciennes pages', 20, 'discuss', HUGO, ''],
    ['Date de mise en ligne', 15, 'decide', CAMILLE, ''],
  ] as const) {
    const { id } = await appelPont<{ id: string }>(page, 'meetings.addAgendaPoint', { meetingId, title, durationMin, purpose, presenter });
    if (notes) await appelPont(page, 'meetings.updateAgendaPoint', { id, notes });
  }
}

test('images du guide : documents, réunions, schémas', async () => {
  test.setTimeout(150_000);
  const { app, page } = await launch(sandbox());
  try {
    await creerMesProjets(page);
    for (const name of [NADIA, HUGO, INES]) await appelPont(page, 'people.add', { name });
    const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: PROJET, code: 'SITE', methodKey: 'builtin.simple', fields: {} });
    await preparerDocuments(page, projectId);

    await ouvrirProjet(page, PROJET);
    await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
    const contenu = page.locator('main');
    await expect(contenu.getByText('Visas : 2 sur 3')).toBeVisible();
    await reposer(page);
    await photoGuide(page, 'img-documents');

    await contenu.getByRole('button', { name: /Cahier des charges/ }).click();
    await page.getByRole('button', { name: 'Fiche et statut' }).click();
    const visas = page.getByTestId('visa-panel');
    await expect(visas).toContainText('Inès Petit : visa attendu');
    await expect(page.getByText('Ouverture de l’éditeur…')).toHaveCount(0);
    await cadrerSousLeBord(visas, 25);
    await reposer(page);
    await photoGuide(page, 'img-visas');
    await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).first().click();

    await contenu.getByRole('button', { name: /Préparer la mise en ligne/ }).click();
    await page.getByRole('button', { name: 'Modifier dans Project OS' }).click();
    const editeur = page.getByTestId('native-editor');
    await expect(editeur).toHaveAttribute('data-native-mode', 'edit');
    await editeur.getByTestId('page-input').getByText('Contacts utiles').click();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('/tab');
    await expect(page.getByRole('listbox', { name: 'Ajouter un bloc' }).getByRole('option', { selected: true })).toContainText('Tableau');
    await cadrer(editeur.getByTestId('page-input').getByText('Préparer la mise en ligne'));
    // Sans `reposer` : quitter le texte refermerait la liste des blocs.
    await page.mouse.move(0, 0);
    await photoGuide(page, 'img-page');
    await page.keyboard.press('Escape');
    await editeur.getByTestId('native-save').click();
    await expect(editeur).toHaveAttribute('data-native-mode', 'read');

    // Schémas : une procédure à trois acteurs, puis le tableau blanc d'un atelier.
    await preparerSchemas(page, projectId);
    await ongletProjet(page, 'Schémas', { exact: true });
    // Menu replié : le dessin prend toute la largeur.
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.locator('[data-diagram-row]').filter({ hasText: 'Demander une nouvelle page' }).click();
    await page.getByTestId('diagram-layout').click();
    await page.getByTestId('diagram-save').click();
    await expect(page.getByTestId('diagram-editor')).toHaveAttribute('data-dirty', 'false');
    await expect(page.getByTestId('diagram-lanes').getByRole('textbox', { name: /^Nom du couloir/ })).toHaveCount(3);
    await cadrerSousLeBord(contenu.getByRole('heading', { name: 'Schémas', exact: true }));
    await toutAfficher(page.getByTestId('diagram-canvas'));
    // Un clic dans le vide : aucune étape choisie, le cadre « Couloirs » se montre sous le plan.
    await page.getByTestId('diagram-canvas').click({ position: { x: 20, y: 20 } });
    await expect(page.getByTestId('diagram-node-panel')).toHaveCount(0);
    await reposer(page);
    await photoGuide(page, 'img-schema');
    await page.getByTestId('diagram-close').click();
    await page.locator('[data-diagram-row]').filter({ hasText: 'Atelier' }).click();
    const dessin = page.getByTestId('whiteboard-canvas');
    await expect(dessin.locator('[data-whiteboard-node]')).toHaveCount(8);
    await cadrerSousLeBord(page.getByRole('toolbar', { name: 'Actions du tableau blanc' }));
    await toutAfficher(dessin);
    await reposer(page);
    await photoGuide(page, 'img-tableau-blanc');
    await page.getByTestId('diagram-close').click();

    // Réunions : l'écran est mis à une heure de bureau, quelle que soit l'heure du passage.
    await preparerReunions(page, projectId);
    await page.clock.install({ time: new Date(2027, 0, 8, 9, 30) });
    await ongletProjet(page, 'Réunions', { exact: true });
    await contenu.locator('[data-item-ref="R-2"]').click();
    const reunion = contenu.locator('article[data-meeting-ref="R-2"]');
    await expect(reunion.locator('[data-agenda-total]')).toBeVisible();
    await cadrerSousLeBord(reunion.getByRole('heading', { name: 'Ordre du jour', exact: true }));
    await reposer(page);
    await photoGuide(page, 'img-ordre-du-jour');

    // Le jour dit, en pleine séance : l'écran est rouvert, le premier point est traité, le minuteur du deuxième tourne.
    await ongletProjet(page, 'Communications', { exact: true });
    await page.clock.setSystemTime(new Date(2027, 0, 12, 10, 6));
    await ongletProjet(page, 'Réunions', { exact: true });
    await contenu.locator('[data-item-ref="R-2"]').filter({ hasText: 'Aujourd’hui' }).click();
    await reunion.getByRole('tab', { name: 'Tenue' }).click();
    await reunion.locator('[data-point-outcome="done"]').click();
    const points = reunion.getByRole('list', { name: 'Points de l’ordre du jour' });
    await expect(points.getByRole('button', { name: 'Tour de table (Traité)' })).toBeVisible();
    await points.getByRole('button', { name: /Avancement/ }).click();
    await reunion.getByRole('button', { name: 'Démarrer', exact: true }).click();
    await page.clock.runFor(200_000);
    await expect(reunion.getByRole('group', { name: 'Minuteur du point' }).getByText(/^11:[0-4]\d$/)).toBeVisible();
    await cadrer(reunion.getByRole('heading', { name: 'Notes par point' }));
    await reposer(page);
    await photoGuide(page, 'img-seance');
  } finally {
    await app.close().catch(() => undefined);
  }
});
