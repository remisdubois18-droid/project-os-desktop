/**
 * Images `img-*` du chapitre « Documents et modèles » du guide (`docs/guide/08-documents-modeles.md`) : modèle et ses champs,
 * bibliothèque, document généré, écarts avec les données, version à examiner, dossier d'un projet. Un seul projet, préparé par le pont.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MINUTES_LIBRARY_KEY } from '../../src/core/documents/library-minutes';
import { addDays, dayNumber, formatDateFr } from '../../src/core/domain/dates';
import { editDocx, p, setControlText, writeDocx } from '../fixtures/documents/docx-builder';
import { ensureTestVault, isoToday, launch, sandbox } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { cadrer, CAMILLE, creerMesProjets, HUGO, INES, jour, NADIA, reposer } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { photoGuide } from './helpers/photo-guide';
import { appelPont } from './helpers/pont';

const PROJET = 'Refonte du site';
const METHODE = { methodKey: 'builtin.simple', typeKey: 'document' } as const;
const MODELE = 'Note de lancement';

interface Fiche {
  id: string;
  rev: number;
}
interface Modele {
  id: string;
  versions: { id: string }[];
}
interface Doc {
  item: Fiche;
  workingPath: string;
}

/** Le jour ouvré à `n` jours ouvrés d'aujourd'hui (AAAA-MM-JJ) : aucune version ne date d'un dimanche. */
const ouvre = (n: number): string => {
  let date = isoToday();
  for (let reste = Math.abs(n); reste > 0; ) {
    date = addDays(date, Math.sign(n));
    if ((dayNumber(date) + 3) % 7 < 5) reste -= 1;
  }
  return date;
};

const ligne = (textes: readonly string[]) => `<w:tr>${textes.map((t) => `<w:tc>${p(t)}</w:tc>`).join('')}</w:tr>`;
/** Le fichier Word du modèle : deux champs, et une ligne de tableau répétée pour chaque action. */
const CORPS = [
  p('Note de lancement : {{nom}}'),
  p('Objectifs : {{objectifs}}'),
  `<w:tbl>${ligne(['Action', 'Responsable', 'Échéance'])}${ligne(['{{actions.titre}}', '{{actions.responsable}}', '{{actions.echeance}}'])}</w:tbl>`,
  p(''),
].join('');
const LISTE = {
  slot: 'actions',
  kind: 'list',
  typeKey: 'action',
  label: 'Actions',
  filter: 'open',
  columns: [
    { column: 'titre', source: 'title', label: 'Titre' },
    { column: 'responsable', source: 'fields.responsable', label: 'Responsable' },
    { column: 'echeance', source: 'fields.echeance', label: 'Échéance' },
  ],
};

async function changerStatut(page: Page, id: string, to: string): Promise<void> {
  const { rev } = await appelPont<Fiche>(page, 'items.get', { id });
  await appelPont(page, 'items.transition', { id, rev, to });
}

test('images du guide : modèle, bibliothèque, document généré, écarts, version à examiner, dossier du projet', async () => {
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'application installée : l’horloge des essais ne peut pas y être décalée');
  test.setTimeout(120_000);
  const s = sandbox();
  const horloge = join(s.root, 'horloge.txt');
  /** L'heure de la partie locale (elle date les versions), à `n` jours ouvrés d'aujourd'hui ; relue toutes les 50 ms (`horloge-decalee.cjs`). */
  const passerAu = async (n: number, heure = '') => {
    writeFileSync(horloge, String(n === 0 ? 0 : new Date(`${ouvre(n)}T${heure}:00`).getTime() - Date.now()));
    await new Promise((r) => setTimeout(r, 200));
  };
  await passerAu(-4, '10:15');
  const { app, page } = await launch(s, { env: { PROJECT_OS_E2E_BACKEND_REQUIRE: join(__dirname, 'helpers', 'horloge-decalee.cjs'), POS_E2E_CLOCK_FILE: horloge } });
  const pont = <T = Fiche>(methode: string, params: unknown): Promise<T> => appelPont<T>(page, methode, params);
  try {
    await creerMesProjets(page);
    // La copie du projet, dans son dossier, a besoin du coffre du poste.
    await ensureTestVault(page);
    for (const name of [NADIA, HUGO, INES]) await pont('people.add', { name });
    const { id: projectId } = await pont('projects.create', {
      name: PROJET,
      code: 'SITE',
      methodKey: METHODE.methodKey,
      fields: { chef_projet: CAMILLE, objectifs: 'Ouvrir le site au printemps', date_debut: jour(-20), date_fin: jour(90) },
    });
    const action = (title: string, responsable: string, echeance: string) => pont('items.create', { projectId, typeKey: 'action', title, fields: { responsable, echeance } });
    await action('Valider la maquette', CAMILLE, ouvre(4));
    await action('Préparer les contenus', HUGO, ouvre(9));
    const relecture = await action('Relire les pages d’aide', INES, ouvre(14));

    // Le modèle, sa liste déjà reliée : les champs de même nom se relient d'un clic, puis s'enregistrent.
    const note = await pont<Modele>('documents.importTemplate', { sourcePath: writeDocx(join(s.root, `${MODELE}.docx`), CORPS, MODELE), name: MODELE, description: 'Une page pour lancer un projet et partager les premières actions.', ...METHODE });
    const versionId = note.versions[0]!.id;
    await pont('documents.setBindings', { versionId, bindings: [LISTE] });
    await rubrique(page, 'Modèles de documents');
    // Menu replié : à la taille de départ de la fenêtre, les tableaux de ces écrans ont besoin de la largeur.
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await page.locator(`.documents-row[data-template="${MODELE}"]`).click();
    const champs = page.getByRole('region', { name: 'Champs à remplir (version 1)' });
    await champs.getByRole('button', { name: 'Relier automatiquement les champs de même nom' }).click();
    await expect(champs.getByLabel('Donnée pour « nom »')).toHaveValue('project.name');
    await expect(champs).toContainText('2 champs reliés');
    await cadrer(champs);
    await reposer(page);
    await photoGuide(page, 'img-modele-champs', { plis: false });
    await champs.getByRole('button', { name: 'Enregistrer les liens' }).click();
    await expect(champs).not.toContainText('Modifications non enregistrées');

    // La bibliothèque : modèles publiés, brouillons, copie, sans méthode, compte rendu.
    await pont('documents.publishTemplateVersion', { versionId });
    const ajouter = (libraryKey: string, name: string) => pont<Modele>('documents.addFromLibrary', { libraryKey, name });
    await pont('documents.associateTemplate', { templateId: (await ajouter('generique.fiche_projet', 'Fiche projet')).id, ...METHODE });
    await ajouter('generique.note', 'Note d’information');
    const compteRendu = await ajouter(MINUTES_LIBRARY_KEY, 'Compte rendu du comité');
    await pont('documents.publishTemplateVersion', { versionId: compteRendu.versions[0]!.id });
    await pont('documents.copyTemplate', { templateId: note.id, name: 'Note de lancement courte' });
    await expect(page.locator('.documents-row[data-template]')).toHaveCount(5);
    await expect(page.locator('.documents-row[data-minutes-template]')).toContainText('Compte rendu');
    await page.getByRole('heading', { name: 'Modèles de documents', exact: true }).scrollIntoViewIfNeeded();
    await reposer(page);
    await photoGuide(page, 'img-bibliotheque');

    // Un document généré, repris dans Word deux jours plus tard pendant que le projet avance ; une charte validée, puis changée.
    const { document: genere } = await pont<{ document: Doc }>('documents.generate', { projectId, templateId: note.id, title: MODELE });
    const blocs = (text: string) => [{ kind: 'text', text }];
    const ecrire = (title: string, redacteur: string, texte: string) => pont<Doc>('documents.createPage', { projectId, typeKey: 'document', title, blocks: blocs(texte), fields: { redacteur } });
    await ecrire('Plan du site', HUGO, 'Accueil, services, contact.');
    const charte = await ecrire('Charte rédactionnelle', NADIA, 'Phrases courtes, mots simples.');
    await passerAu(-2, '11:15');
    const saisies = [['pos:objectifs', 'Ouvrir le site en mars'], ['pos:actions[A-1].titre', 'Valider la maquette avec le comité'], ['pos:actions[A-2].responsable', INES], ['pos:actions[A-3].responsable', NADIA]] as const;
    editDocx(genere.workingPath, (x, nom) => (nom === 'word/document.xml' ? saisies.reduce((t, [champ, texte]) => setControlText(t, champ, texte), x) : x));
    await pont('documents.syncExternal', { documentId: genere.item.id });
    await pont('items.update', { id: relecture.id, rev: relecture.rev, fields: { responsable: HUGO } });
    await changerStatut(page, charte.item.id, 'termine');
    await passerAu(-1, '16:10');
    await pont('documents.saveNativeVersion', { documentId: charte.item.id, baseVersion: 1, blocks: blocs('Phrases courtes, mots simples, une idée par phrase.'), note: 'Une idée par phrase' });
    await passerAu(0);

    await ouvrirProjet(page, PROJET);
    await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    const liste = page.getByRole('navigation', { name: 'Documents du projet' });
    const haut = page.getByRole('button', { name: 'Autres gestes sur les documents', exact: true });
    const ouvrir = (titre: string) => liste.getByRole('button', { name: new RegExp(titre) }).first().click();
    const ouvert = page.getByRole('region', { name: 'Document sélectionné' });
    await ouvrir(MODELE);
    await expect(ouvert.locator('tr[data-version="2"]')).toContainText('Modifiée hors application');
    // La date prouve que la partie locale suivait bien l'horloge reculée.
    await expect(ouvert.locator('tr[data-version="1"]')).toContainText(formatDateFr(ouvre(-4)));
    await cadrer(haut);
    await reposer(page);
    await photoGuide(page, 'img-document');

    const ecarts = ouvert.getByRole('region', { name: /^Écarts avec les données/ });
    await expect(ecarts.locator('tr[data-divergence]')).toHaveCount(4);
    await expect(ecarts).toContainText('Modifiées des deux côtés');
    // Ni date ni « Donnée de référence modifiée » : trop larges, elles couperaient les boutons à la taille de départ de la fenêtre.
    await cadrer(ecarts);
    for (const bouton of await ecarts.getByRole('button', { name: /^Reporter dans la donnée/ }).all()) await expect(bouton).toBeInViewport({ ratio: 0.99 });
    await reposer(page);
    await photoGuide(page, 'img-document-ecarts');

    await ouvrir('Charte rédactionnelle');
    await expect(ouvert.locator('[data-awaiting-review]')).toContainText('La version 2 est plus récente');
    await expect(ouvert.locator('tr[data-version="1"]')).toContainText('validée');
    await cadrer(haut);
    await reposer(page);
    await photoGuide(page, 'img-version-examiner');

    const dossier = join(s.root, PROJET);
    mkdirSync(dossier);
    await pont('projectfolder.move', { projectId, folderPath: dossier });
    await pont('projectcopy.update', { projectId });
    // Les anciennes versions suivent la copie, peu à peu.
    await expect.poll(async () => (await pont<{ versions: { left: number } }>('projectcopy.state', { projectId })).versions.left, { timeout: 20_000 }).toBe(0);
    await ongletProjet(page, 'Fiche projet');
    const carte = page.getByTestId('project-folder');
    await expect(carte).toContainText('Dossier joignable');
    await cadrer(carte);
    await reposer(page);
    await photoGuide(page, 'img-dossier-projet', { chemins: [[dossier, `D:\\Projets\\${PROJET}`]] });
  } finally {
    await app.close().catch(() => undefined);
  }
});
