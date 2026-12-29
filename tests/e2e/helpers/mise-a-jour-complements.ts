/**
 * Suite de `peupler` (VIT-11) : ce que l'essai de mise à jour laissait vide. D'abord ce qu'une personne ne peut pas ressaisir
 * (enregistrement et transcription d'une réunion, taux d'un projet, automatismes, notes et rappels), puis les tableaux, les connecteurs, les
 * modèles et les jours de travail. Rien ici ne joint un service : les adresses sont fictives, et aucun envoi n'est demandé.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_CHARTER } from '../../../src/core/documents/charter';
import { emptyDiagram } from '../../../src/core/diagrams/model';
import { emptyProjectTemplate } from '../../../src/core/project-templates/model';

export type Appel = <T = { id: string; rev: number }>(methode: string, params?: unknown) => Promise<T>;
export interface Pieces {
  portail: string;
  suivi: string;
  tache: string;
  /** Une seconde tâche du portail, rangée dans une colonne du tableau. */
  former: string;
  /** Colonne du tableau. */
  colonne: string;
  reunion: string;
  document: string;
  demande: string;
  programme: string;
  lea: string;
  methodes: readonly { key: string; version: string; name: string }[];
}

/** Tables que `completer` remplit : une seule vide fait échouer l'essai. */
export const COMPLETEES = [
  'automation_buttons', 'automation_card_repeats', 'automation_due_repeats', 'board_archived_cards', 'board_archived_columns', 'board_card_covers',
  'board_card_template_entries', 'board_card_template_labels', 'board_card_templates', 'board_column_looks', 'board_done',
  'board_extra', 'board_views', 'bookings_slots', 'bookings_things', 'connector_channels', 'connector_connections',
  'connector_google_accounts', 'diagram_templates', 'document_charter', 'document_folders', 'document_shelves', 'document_template_versions',
  'document_templates', 'flows', 'form_defs', 'import_batches', 'import_rows', 'message_templates', 'people_distinct', 'people_skills',
  'portfolio_goal_measures', 'portfolio_goal_projects', 'portfolio_goals', 'portfolio_reports', 'portfolio_selections', 'project_templates',
  'provider_configs', 'recording_consents', 'recording_settings', 'recording_transcripts', 'recordings', 'rule_settings', 'runsheet_steps',
  'runsheets', 'suppliers_cards', 'trash_purges', 'work_templates', 'workcal_people', 'workcal_person_days', 'workcal_person_rhythms',
  'workcal_team_rhythms',
];

export async function completer(api: Appel, fichiers: string, p: Pieces): Promise<void> {
  const fichier = (nom: string, texte: string): string => {
    writeFileSync(join(fichiers, nom), texte);
    return join(fichiers, nom);
  };
  const { portail, suivi } = p;
  const kanban = { projectId: portail, viewKey: 'kanban' };
  const tache = (title: string, fields: Record<string, unknown> = {}) => api('items.create', { projectId: portail, typeKey: 'action', title, fields });

  // Ce qui ne se ressaisit pas : la réunion enregistrée et ce qui s'y est dit, le taux d'un projet, un rappel, un effacement voulu.
  await api('recordings.setRetention', { kind: 'audio', days: 30, justification: 'Le temps de relire le compte rendu.' });
  await api('recordings.setNotice', { notice: { controller: 'Service des démarches', purpose: 'Rédiger le compte rendu.', recipients: 'Les participants.', contact: 'accueil@exemple.invalid', other: '' } });
  await api('recordings.recordConsent', { meetingId: p.reunion, decision: 'granted', participantsInformed: true, note: 'Accord donné en séance.' });
  await api('recordings.importTranscript', {
    meetingId: p.reunion,
    sourcePath: fichier('comité de lancement.vtt', 'WEBVTT\n\n00:00:01.000 --> 00:00:04.000\n<v Léa Dubois>Nous ouvrons dix démarches cet été.\n\n00:00:05.000 --> 00:00:09.000\n<v Hugo Bernard>Je relance l’hébergeur dès demain.\n'),
    platform: 'Teams', authorizedBy: 'Léa Dubois', authorizedOn: '2026-09-29', language: 'fr',
  });
  await api('resources.setRate', { personId: p.lea, amount: 410, currency: 'EUR', unit: 'jours', projectId: suivi });
  await api('reminder.create', { itemId: p.tache, note: 'Demander la date de signature', when: { kind: 'at', at: '2099-03-02T08:00:00.000Z' } });
  const effacee = await tache('Saisie effacée pour de bon');
  await api('items.delete', { id: effacee.id, rev: effacee.rev });
  await api('trash.purge', { projectId: portail, targets: [{ kind: 'item', id: effacee.id }] });

  // Automatismes : un bouton, une carte et une échéance qui reviennent, une règle du projet. Aucun n'a de raison de se lancer pendant l'essai.
  await api('board.saveTemplate', { projectId: portail, typeKey: 'action', title: 'Point du mois', fields: { responsable: 'Léa Dubois' }, labelNames: ['Urgent'], entries: ['Préparer', 'Envoyer'] });
  const { templates } = await api<{ templates: { id: string }[] }>('board.getTemplates', { projectId: portail });
  await api('automation.saveButton', { ...kanban, scope: 'card', title: 'Terminer', spec: { target: { kind: 'card' }, steps: [{ kind: 'done', done: true }] } });
  await api('automation.saveRepeat', { ...kanban, templateId: templates[0]!.id, column: p.colonne, unit: 'month', every: 1, firstOn: '2099-01-05', dueOffset: 3 });
  const reguliere = await tache('Relever les demandes', { echeance: '2099-02-02' });
  await api('automation.setDueRepeat', { projectId: portail, itemId: reguliere.id, rule: { unit: 'week', every: 2, anchorDay: 1 } });
  await api('flow.save', { projectId: portail, name: 'Suite d’une décision', spec: { typeKey: 'decision', only: [], when: { kind: 'field', field: 'decideur' }, then: [{ kind: 'create', typeKey: 'action', title: 'Appliquer : {titre}', days: 7, samePerson: true, child: false }] } });
  await api('rule.setCap', { projectId: portail, maxPerHour: 40 });

  // Tableaux : couleurs, consigne, couverture, vue gardée, second tableau, carte et colonne archivées.
  await api('board.setColumnLook', { ...kanban, columnId: p.colonne, color: 'bleu', note: 'Deux relectures au plus.', minCards: 1 });
  await api('board.setCover', { itemId: p.former, cover: { color: 'vert' } });
  const affichage = { lanes: null, columns: null, hideEmpty: false, hidden: [], fields: [], compact: true, sum: null };
  await api('board.saveView', { ...kanban, name: 'En retard', config: { display: affichage, filter: { text: '', labelIds: [], noLabel: false, people: ['Léa Dubois'], noPerson: false, due: ['late'], done: 'hide', mine: false } } });
  await api('board.addBoard', { projectId: portail, name: 'Accueil', typeKeys: ['action'], labelId: null, statusColumns: true });
  const { id: libre } = await api('projects.create', { name: 'Idées en vrac', code: 'IDEES', methodKey: 'builtin.board' });
  const carte = (await api<{ method: { definition: { objectTypes: { key: string }[] } } }>('projects.get', { id: libre })).method.definition.objectTypes[0]!.key;
  await api('board.setDone', { itemId: (await api('items.create', { projectId: libre, typeKey: carte, title: 'Commander les badges' })).id, done: true });
  await api('board.archiveCards', { ...kanban, itemIds: [(await tache('Ancienne piste')).id] });
  const { columns } = await api<{ columns: { id: string; label: string }[] }>('board.createColumn', { ...kanban, label: 'Ancienne colonne', rank: 'z' });
  await api('board.archiveColumn', { ...kanban, id: columns.find((c) => c.label === 'Ancienne colonne')!.id });

  // Connecteurs et assistant : des réglages, jamais joints. Le secret reste dans le coffre du poste.
  await api('connectors.create', { projectId: portail, kind: 'spreadsheet', label: 'Suivi du prestataire', filePath: fichier('suivi.csv', 'Référence;Titre\nA-1;Livrer la maquette\n'), spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] } });
  await api('connectors.channelCreate', { projectId: portail, label: 'Équipe du portail', tool: 'slack', address: ['https://hooks.slack.com', 'services', 'T0EXEMPLE', 'B0EXEMPLE', 'adressefictive'].join('/') });
  await api('connectors.googleCreate', { label: 'Agenda de Léa', clientId: 'exemple-fictif.apps.googleusercontent.com', uses: { agenda: 'read', drive: 'none' } });
  await api('providers.create', { providerId: 'openai', label: 'Assistant d’essai', model: 'modele-fictif' });

  // Documents et modèles.
  const rayon = await api('documents.createShelf', { projectId: portail, name: 'Cadrage', parentId: null });
  await api('documents.shelve', { documentId: p.document, folderId: rayon.id });
  await api('documents.saveCharter', { charter: { ...DEFAULT_CHARTER, accent: '7A1F5C', titleFont: 'Georgia' }, logo: null, rev: 0 });
  await api('documents.createTemplate', { format: 'docx', name: 'Compte rendu court', description: 'Une page.', blocks: [{ kind: 'text', text: 'Décisions prises' }] });
  await api('documents.createDiagramTemplate', { title: 'Parcours d’une demande', content: emptyDiagram('procedure', 'Demande reçue') });
  await api('communications.createTemplate', { title: 'Annonce', subject: 'Le portail évolue', body: 'Bonjour,\n\nVoici ce qui change.' });
  const simple = p.methodes.find((m) => m.key === 'builtin.simple')!;
  await api('projecttemplate.create', { title: 'Projet type', content: { ...emptyProjectTemplate(simple), description: 'Point de départ des petits projets.' } });
  const questionnaire = { title: 'Votre avis', intro: '', info: '', questions: [{ field: { key: 'avis', label: 'Votre avis', type: 'text', required: true } }] };
  await api('worktemplate.create', { title: 'Avis après une réunion', content: { kind: 'survey', questionnaire } });
  await api('form.save', { projectId: portail, definition: { questionnaire, target: { kind: 'item', typeKey: 'action' }, places: { avis: 'title' } } });

  // Import d'un tableau : l'import garde ses lignes, pour pouvoir être annulé.
  const importer = { target: { projectId: portail }, typeKey: 'action', sourcePath: fichier('à importer.csv', 'Titre;Échéance\nPrévenir les services;2099-04-01\n'), settings: { mapping: ['title', 'field:echeance'] } };
  const { fingerprint } = await api<{ fingerprint: string }>('imports.preview', importer);
  await api('imports.execute', { ...importer, fingerprint });

  // Portefeuille, fournisseurs, salles, déroulé.
  const but = await api('portfolio.saveGoal', { programId: p.programme, title: 'Démarches en ligne', owner: 'Léa Dubois', kind: 'number', unit: '%', start: 20, target: 80, startsOn: '2026-09-01', dueOn: '2027-06-30', projectIds: [portail] });
  await api('portfolio.measureGoal', { id: but.id, on: '2026-10-01', value: 35, note: 'Relevé du mois.' });
  await api('portfolio.saveReport', { name: 'Tous les projets', definition: { includeClosed: true, currency: 'EUR', filters: [], widgets: [] } });
  await api('portfolio.saveSelection', { name: 'Budget serré', budget: 100_000, currency: 'EUR', loadDays: 120, entries: [{ kind: 'project', id: portail, mode: 'in', cost: 85_000, loadDays: 60 }, { kind: 'request', id: p.demande, mode: 'out', cost: 20_000, loadDays: null }] });
  await api('suppliers.add', { name: 'Société Exemple', otherNames: ['S. Exemple'], contact: 'Camille Petit', phone: '01 23 45 67 89', email: 'contact@exemple.invalid', address: '3 rue des Tilleuls', notes: 'Répond le matin.' });
  const salle = await api('bookings.addThing', { name: 'Salle bleue', kind: 'room', place: 'Premier étage', count: 1, notes: 'Écran mural' });
  await api('bookings.save', { thingId: salle.id, startAt: '2099-05-04T08:00', endAt: '2099-05-04T10:00', quantity: 1, label: 'Formation', projectId: portail, itemId: null });
  await api('runsheet.create', { projectId: portail, title: 'Bascule du portail', startAt: '2099-06-01T18:00:00.000Z', itemId: null, notes: 'Prévenir l’accueil.', steps: [{ title: 'Couper l’ancien site', offsetMin: 0, durationMin: 15 }, { title: 'Ouvrir le nouveau', offsetMin: 15, durationMin: 30 }] });

  // Personnes et jours de travail.
  await api('people.setSkills', { id: p.lea, skills: ['Conduite de réunion', 'Achats'] });
  await api('people.markDistinct', { names: ['Hugo Bernard', 'H. Bernard'] });
  const semaine = { weeks: [[1, 2, 3, 4].map((day) => ({ day, part: 'day' }))], anchor: null };
  await api('workcal.setPerson', { account: null, name: 'Léa Dubois', rhythms: [{ from: '2026-09-01', rhythm: semaine }], off: [{ from: '2099-07-01', to: '2099-07-15', part: 'day' }], worked: [] });
  const plein = { weeks: [[1, 2, 3, 4, 5].map((day) => ({ day, part: 'day' }))], anchor: null };
  await api('workcal.setTeam', { rhythm: plein, rhythms: [{ from: '2027-01-01', rhythm: plein }], closed: [{ from: '2026-12-28', to: '2026-12-31', part: 'day' }], worked: [], alsaceMoselle: false, holidaysOff: [] });
}
