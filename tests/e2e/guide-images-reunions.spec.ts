/**
 * Images `img-*` du chapitre « Réunions et enregistrements » du guide : préparer, proposer, examiner, compte rendu, enregistrement,
 * toutes les réunions, synthèse d'un sondage. Un Comité de suivi mené du début à la fin ; données posées par le pont.
 */
import { expect, test, type Page } from '@playwright/test';
import { launch, sandbox } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { CAMILLE, HUGO, INES, NADIA, cadrer, creerMesProjets, jour, reposer } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { photoGuide } from './helpers/photo-guide';
import { appelPont } from './helpers/pont';

const SITE = 'Refonte du site';
const ACCUEIL = 'Nouvel accueil';
const NOTE_REPRISE = 'Hugo reprend d’abord les vingt pages les plus lues.';
const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

type Point = readonly [titre: string, minutes: number, but: 'inform' | 'discuss' | 'decide', intervenant: string, notes?: string, incertain?: boolean];
type Personne = readonly [nom: string, role: string, email: string, attendance: 'present' | 'excused' | 'unknown'];
interface Compte {
  minutesDraft: { rev: number; sections: { key: string; kind: string; body: string }[] };
}
interface Sondage {
  id: string;
  rev: number;
}

const EQUIPE: readonly Personne[] = [
  [CAMILLE, 'Pilote', 'camille@exemple.fr', 'present'],
  [NADIA, 'Contenus', 'nadia@exemple.fr', 'present'],
  [HUGO, 'Technique', 'hugo@exemple.fr', 'present'],
  [INES, 'Accueil', 'ines@exemple.fr', 'excused'],
];
const COMITE: readonly Point[] = [
  ['Avancement des contenus', 15, 'inform', NADIA, 'Douze pages prêtes sur vingt.\nLes photos arrivent vendredi.'],
  ['Reprise des anciennes pages', 20, 'discuss', HUGO, NOTE_REPRISE],
  ['Date de mise en ligne', 15, 'decide', CAMILLE, 'Mise en ligne un mardi matin, quand les équipes sont là.'],
  ['Formation des rédacteurs', 10, 'discuss', INES, 'Une demi-journée en janvier, à confirmer avec le formateur.', true],
];

/** Une réunion, ses participants et son ordre du jour minuté. Sans heures : journée entière. */
async function planifier(page: Page, projectId: string, title: string, date: string, heures: readonly [string, string] | null, personnes: readonly Personne[] = [], points: readonly Point[] = []): Promise<string> {
  const { meeting } = await appelPont<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId, title, date, ...(heures ? { hours: { start: heures[0], end: heures[1], timeZone } } : {}) });
  const meetingId = meeting.id;
  for (const [name, role, email, attendance] of personnes) await appelPont(page, 'meetings.addParticipant', { meetingId, name, role, email, attendance });
  for (const [titre, durationMin, purpose, presenter, notes, uncertain] of points) {
    const { id } = await appelPont<{ id: string }>(page, 'meetings.addAgendaPoint', { meetingId, title: titre, durationMin, purpose, presenter });
    if (notes) await appelPont(page, 'meetings.updateAgendaPoint', { id, notes, uncertain: uncertain ?? false });
  }
  return meetingId;
}

/** Passe la réunion à « Tenue » ; `publier` : son compte rendu l'est aussi. */
async function tenir(page: Page, meetingId: string, publier = false): Promise<void> {
  const { rev } = await appelPont<{ rev: number }>(page, 'items.get', { id: meetingId });
  await appelPont(page, 'items.transition', { id: meetingId, rev, to: 'tenue' });
  if (!publier) return;
  await appelPont(page, 'meetings.generateMinutes', { meetingId });
  await appelPont(page, 'meetings.publishMinutes', { meetingId });
}

async function sondages(page: Page, projectId: string): Promise<void> {
  const creer = (title: string, questions: unknown[]) => appelPont<Sondage>(page, 'survey.create', { projectId, mode: 'named', questionnaire: { title, intro: '', info: '', questions } });
  const options = (...labels: string[]) => labels.map((label, i) => ({ key: `c${i + 1}`, label }));
  const avis = [{ field: { key: 'note', label: 'La réunion vous a-t-elle été utile ?', type: 'number', min: 1, max: 5 }, display: 'scale' }];
  await creer('Bilan de la mise en ligne', avis);
  const ouvert = await creer('Satisfaction après le Comité', avis);
  await appelPont(page, 'survey.open', { id: ouvert.id, rev: ouvert.rev });
  const s = await creer('Date de la formation', [
    { field: { key: 'creneaux', label: 'Quels créneaux vous conviennent ?', type: 'multienum', options: options('Mardi 12 janvier, 9 h', 'Mardi 12 janvier, 14 h', 'Jeudi 14 janvier, 9 h', 'Vendredi 15 janvier, 14 h') } },
    { field: { key: 'lieu', label: 'Où préférez-vous la suivre ?', type: 'enum', options: options('Sur place', 'À distance') } },
    { field: { key: 'commentaire', label: 'Un commentaire ?', type: 'longtext', max: 2000 } },
  ]);
  const { rev } = await appelPont<Sondage>(page, 'survey.open', { id: s.id, rev: s.rev });
  for (const [respondentName, creneaux, lieu, commentaire] of [
    [CAMILLE, ['c1', 'c3'], 'c1', ''],
    [NADIA, ['c3', 'c4'], 'c1', 'Prévoir un exercice sur nos propres pages.'],
    [HUGO, ['c1', 'c2', 'c3'], 'c2', ''],
    [INES, ['c3'], 'c1', 'Prévoir un relais à l’accueil ce jour-là.'],
  ] as const)
    await appelPont(page, 'survey.answer', { surveyId: s.id, respondentName, answers: { creneaux, lieu, ...(commentaire ? { commentaire } : {}) } });
  await appelPont(page, 'survey.close', { id: s.id, rev });
}

test('images du guide : réunions', async () => {
  test.setTimeout(150_000);
  // `LANGUAGE` : une date vide s'écrit « jj/mm/aaaa », comme sur un ordinateur en français.
  const { app, page } = await launch(sandbox(), { fakeMedia: true, depliages: false, env: { LANGUAGE: 'fr' } });
  // Blocs repliés comme chez la personne (`depliages: false`) : la photo garde ceux que le parcours ouvre.
  const photo = async (nom: string): Promise<void> => {
    await reposer(page);
    await photoGuide(page, nom, { plis: false });
  };
  try {
    await creerMesProjets(page);
    for (const name of [NADIA, HUGO, INES]) await appelPont(page, 'people.add', { name });
    const projet = async (name: string, code: string) => (await appelPont<{ id: string }>(page, 'projects.create', { name, code, methodKey: 'builtin.simple', fields: {} })).id;
    const [site, accueil, outil] = [await projet(SITE, 'SITE'), await projet(ACCUEIL, 'ACCUEIL'), await projet('Outil de suivi', 'OUTIL')];
    // Écarts choisis pour tomber en semaine quand le parcours est joué un jeudi ou un vendredi.
    await tenir(page, await planifier(page, site, 'Comité de suivi', jour(-14), null, EQUIPE, COMITE.slice(0, 2)), true);
    const comite = await planifier(page, site, 'Comité de suivi', jour(0), ['10:00', '11:00'], EQUIPE, COMITE);
    // Deux participants, deux points : l'ordre du jour se lit sous les participants, sans ligne coupée.
    await planifier(page, site, 'Atelier des contenus', jour(4), ['14:00', '15:30'], EQUIPE.slice(0, 2).map(([nom, role, email]) => [nom, role, email, 'unknown'] as const), [
      ['Pages à écrire en premier', 45, 'decide', NADIA],
      ['Relecture : qui et quand', 30, 'decide', CAMILLE],
    ]);

    // Une réunion prête, quatre jours avant.
    await ouvrirProjet(page, SITE);
    await ongletProjet(page, 'Réunions', { exact: true });
    const liste = page.getByRole('navigation', { name: 'Réunions du projet' });
    const reunion = page.locator('.meetings-meeting');
    await liste.getByRole('button', { name: /Atelier des contenus/ }).click();
    await expect(reunion.getByText('Pages à écrire en premier')).toBeVisible();
    await photo('img-reunion-preparer');

    // En séance : une action proposée depuis la note du point.
    await liste.getByRole('button', { name: /R-2 Comité de suivi/ }).click();
    await reunion.getByRole('tab', { name: 'Tenue' }).click();
    await reunion.getByRole('button', { name: 'Suivant', exact: true }).click();
    await reunion.locator('li.meetings-point').nth(1).getByRole('button', { name: /Proposer une action ou une décision/ }).click();
    const fenetre = page.getByRole('dialog');
    await fenetre.getByLabel('Intitulé').fill('Reprendre les vingt pages les plus lues');
    await pickPerson(fenetre.getByLabel('Responsable', { exact: true }), HUGO);
    await fenetre.getByLabel('Priorité').selectOption('haute');
    // Pas de date de début : la fenêtre ne calcule pas la durée pendant la saisie, « — » resterait faux avec deux dates.
    await fenetre.getByLabel('Échéance', { exact: true }).fill(jour(11));
    await expect(fenetre.getByLabel('Extrait source (note de réunion)')).toHaveValue(NOTE_REPRISE);
    await cadrer(fenetre.getByText('Nature de l’élément proposé'));
    await photo('img-reunion-proposer');
    await fenetre.getByRole('button', { name: 'Enregistrer la proposition' }).click();
    await expect(fenetre).toBeHidden();

    // Trois autres propositions : une acceptée, une rejetée, deux restent à examiner.
    const { agenda } = await appelPont<{ agenda: { id: string; notes: string }[] }>(page, 'meetings.get', { meetingId: comite });
    const proposer = async (rang: number, targetTypeKey: string, title: string, fields: Record<string, string>) =>
      (await appelPont<{ proposal: { id: string } }>(page, 'meetings.createProposal', { meetingId: comite, agendaId: agenda[rang]!.id, targetTypeKey, title, fields, excerpt: agenda[rang]!.notes })).proposal.id;
    await appelPont(page, 'meetings.acceptProposal', { id: await proposer(0, 'action', 'Trier les photos', { responsable: NADIA, echeance: jour(4) }) });
    await appelPont(page, 'meetings.rejectProposal', { id: await proposer(3, 'decision', 'Former en janvier', {}), reason: 'Date à confirmer d’abord.' });
    await proposer(2, 'decision', 'Mettre le site en ligne un mardi', { decideur: CAMILLE });
    await reunion.getByRole('tab', { name: /^Propositions \(2 en attente\)/ }).click();
    await expect(reunion.getByRole('table', { name: 'Propositions examinées' })).toContainText('Date à confirmer d’abord.');
    await cadrer(reunion.getByRole('heading', { name: 'Propositions en attente (2)' }));
    await photo('img-reunion-propositions');

    // Réunion tenue : le brouillon se crée tout seul.
    await tenir(page, comite);
    await reunion.getByRole('tab', { name: 'Compte rendu' }).click();
    await expect(reunion.getByLabel('Faits et échanges')).toHaveValue(/Douze pages prêtes/);
    await cadrer(reunion.getByRole('heading', { name: 'Brouillon' }));
    await photo('img-compte-rendu');

    // Propositions examinées, version 1 publiée, puis une correction publiée en version 2.
    const { proposals } = await appelPont<{ proposals: { proposal: { id: string; status: string } }[] }>(page, 'meetings.get', { meetingId: comite });
    for (const { proposal } of proposals) if (proposal.status === 'pending') await appelPont(page, 'meetings.acceptProposal', { id: proposal.id });
    const { minutesDraft } = await appelPont<Compte>(page, 'meetings.get', { meetingId: comite });
    await appelPont(page, 'meetings.generateMinutes', { meetingId: comite, expectedRev: minutesDraft.rev });
    await appelPont(page, 'meetings.publishMinutes', { meetingId: comite });
    const { minutesDraft: relu } = await appelPont<Compte>(page, 'meetings.get', { meetingId: comite });
    const sections = relu.sections.map(({ key, kind, body }) => ({ key, body: kind === 'facts' ? body.replace('Les photos arrivent vendredi', 'Les photos arrivent lundi') : body }));
    await appelPont(page, 'meetings.saveMinutesDraft', { meetingId: comite, rev: relu.rev, sections });
    await appelPont(page, 'meetings.publishMinutes', { meetingId: comite, reason: 'date d’arrivée des photos' });
    const versions = reunion.getByRole('heading', { name: 'Versions publiées (2)' });
    await expect(versions).toBeVisible();
    await expect(reunion.locator('details[data-version="2"]')).toHaveAttribute('open', '');
    await cadrer(versions);
    await photo('img-compte-rendu-valide');

    // La synthèse d'un sondage clos.
    await sondages(page, site);
    await ongletProjet(page, 'Sondages', { exact: true });
    await page.locator('[data-survey="liste"]').getByRole('button', { name: /Date de la formation/ }).click();
    await expect(page.locator('[data-survey="synthese"]')).toContainText('le plus choisi');
    await photo('img-sondage');

    // Un autre projet : l'enregistrement en cours, une fois l'accord donné.
    const atelier = await planifier(page, accueil, 'Atelier d’équipe', jour(0), ['14:00', '15:00'], EQUIPE, [['Plan des bureaux', 30, 'discuss', HUGO], ['Date du déménagement', 30, 'decide', CAMILLE]]);
    await appelPont(page, 'recordings.setNotice', {
      notice: { purpose: 'Rédiger le compte rendu, puis effacer le son.', controller: `${CAMILLE}, pilote du projet`, recipients: 'Les participants', contact: 'camille@exemple.fr', other: '' },
    });
    await appelPont(page, 'recordings.setupRetention', { days: 365, justification: 'Retrouver ce qui a été dit pendant le projet.', auto: false });
    await ouvrirProjet(page, ACCUEIL);
    await ongletProjet(page, 'Réunions', { exact: true });
    await liste.getByRole('button', { name: /Atelier d’équipe/ }).click();
    await reunion.getByRole('tab', { name: 'Tenue' }).click();
    const panneau = page.locator(`[data-recording-panel="${atelier}"]`);
    await panneau.getByLabel('Les participants ont reçu l’information ci-dessus').check();
    await panneau.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
    await expect(panneau).toContainText('Enregistrement accordé le');
    await expect(panneau.locator('[data-capture="en-cours"]')).toContainText(/00:0[4-9]/);
    await cadrer(panneau.getByRole('heading', { name: 'Prévenir les participants' }));
    await photo('img-enregistrement');
    await panneau.getByRole('button', { name: 'Abandonner' }).click();
    await expect(panneau.locator('[data-capture]')).toHaveCount(0);

    // Toutes les réunions des trois projets.
    await tenir(page, await planifier(page, outil, 'Choix de l’outil', jour(-9), null, EQUIPE), true);
    await planifier(page, accueil, 'Visite des locaux', jour(5), ['11:00', '12:00']);
    await planifier(page, outil, 'Présentation à l’équipe', jour(11), ['14:00', '15:00']);
    await planifier(page, site, 'Comité de suivi', jour(13), ['10:00', '11:00']);
    await rubrique(page, 'Réunions');
    await page.getByRole('group', { name: 'Période' }).getByRole('button', { name: 'Toutes' }).click();
    await expect(page.getByTestId('meetings-all').locator('tbody tr')).toHaveCount(8);
    await photo('img-reunions');
  } finally {
    await app.close().catch(() => undefined);
  }
});
