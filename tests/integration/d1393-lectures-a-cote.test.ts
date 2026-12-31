/** D-1393 : la fenêtre « à côté » ne demande que des lectures ; toute écriture, tout fichier et tout service en ligne lui sont fermés. */
import { copyFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import type { ProjectChart } from '../../src/core/contracts/api/portfolio-reports';
import { starterContent } from '../../src/core/documents/template-starters';
import { BESIDE_METHODS } from '../../src/core/ui/beside';
import { sampleMindmap } from '../fixtures/schemas/models';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { METHOD_KEY, poste, seedDemenagement, seedExtras, sql, testEnv } from './f1a-montage';
import { READ_METHODS } from './f3b-lectures';

/** Lues sans projet : l'inventaire F3B les range à part, leur service ne fait que des lectures. */
const ALSO_READS = ['bookings.list', 'bookings.conflicts', 'bookings.things', 'suppliers.list', 'survey.responses', 'projectfile.relays'];
/** Seuls appels permis de familles fermées par ailleurs : des noms et des réglages, sans clé ni fichier. */
const NAMED = [
  ...['channels', 'list', 'syncs', 'mailAccounts', 'mailSends', 'm365Accounts', 'm365Sends'].map((m) => `connectors.${m}`),
  ...['providers.list', 'providers.localEngine', 'projectfile.relays', 'shell.getShortcutSettings', 'imports.get', 'imports.list', 'extensions.origins'],
];

describe('fenêtre « à côté » : lectures permises', () => {
  it('chaque appel permis existe et est classé comme une lecture', () => {
    const reads: ReadonlySet<string> = new Set([...READ_METHODS, ...ALSO_READS]);
    expect([...BESIDE_METHODS].filter((m) => !(m in API_PARAM_SCHEMAS))).toEqual([]);
    expect([...BESIDE_METHODS].filter((m) => !reads.has(m))).toEqual([]);
  });
  it('la copie de secours d’une réunion ne se lit pas d’ici : la lire peut la retirer', () => {
    expect([...BESIDE_METHODS].filter((m) => /recover/i.test(m))).toEqual([]);
  });
  it('rien de ce qui touche au poste, aux secrets ou à un service en ligne', () => {
    const closed = /^(shell|backup|vault|secrets|providers|connectors|batch|updates|publicScreen|extensions|imports|export|projectfile|projectfolder|projectcopy|files)\./;
    expect([...BESIDE_METHODS].filter((m) => closed.test(m)).sort()).toEqual([...NAMED].sort());
  });
});

const env = testEnv();
afterAll(() => env.cleanup());

/** Un projet où chaque module a quelque chose à montrer, et de quoi remplir chaque demande. */
async function projetRempli(app: BackendApp): Promise<{ commun: Record<string, unknown>; propre: Record<string, unknown> }> {
  const call = app.call.bind(app) as (m: string, p?: unknown) => Promise<any>;
  const { projectId, items } = await seedDemenagement(app, env);
  const plus = await seedExtras(app, { projectId, otherId: '', items, documentVersions: [], ids: {} });
  const meetingId = items.meeting;
  const recu = (nom: string, contenu: string | Uint8Array) => {
    const chemin = join(env.root, 'sources', nom);
    writeFileSync(chemin, contenu);
    return chemin;
  };
  const baselineId = (await call('baselines.capture', { projectId, label: 'Au départ' })).id;
  const page = (await call('documents.createPage', { projectId, typeKey: 'document', title: 'Point du projet', blocks: [{ kind: 'text', text: 'Avant' }] })).item.id;
  const schema = (await call('documents.createDiagram', { projectId, typeKey: 'document', title: 'Carte', content: sampleMindmap() })).item.id;
  const modele = await call('documents.createTemplate', { format: 'docx', name: 'Modèle', ...starterContent('docx', 'vide', 'Modèle', null) });
  const analyse = await call('analysis.create', { projectId, kind: 'swot', title: 'Forces' });
  await call('runsheet.create', { projectId, title: 'Bascule', startAt: '2026-11-10T08:00:00.000Z', steps: [] });
  const avancement = await call('report.create', { projectId, reportDate: '2026-11-03', weather: 'watch', weatherNote: 'Comité' });
  const sondage = await call('survey.create', { projectId, mode: 'named', questionnaire: { title: 'Journée', intro: '', info: '', questions: [{ field: { key: 'venue', label: 'Venez-vous', type: 'boolean', required: true } }] } });
  const image = (await call('cardfile.add', { itemId: items.a1, sourcePath: recu('photo.png', makePng(4, 4)) })).files.at(-1).id;
  const suivi = await call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Suivi', filePath: recu('suivi.csv', 'Référence;Titre\r\n'), spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' }] } });
  await call('recordings.setNotice', { notice: { purpose: 'Rédiger le compte rendu', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' } });
  await call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  const vtt = join(env.root, 'sources', 'copil.vtt');
  copyFileSync(join(__dirname, '..', 'fixtures', 'mandat-r1-sources', 'copil-partenaire.vtt'), vtt);
  const enregistrement = await call('recordings.importTranscript', { meetingId, sourcePath: vtt, platform: 'Teams', authorizedBy: 'Marie Martin (hôte)', authorizedOn: '2026-11-03' });
  const texte = sql<{ id: string }>(app, 'SELECT id FROM recording_transcripts WHERE recording_id = ?', enregistrement.id)[0]!.id;
  const presentation = (await call('meetings.addAttachment', { meetingId, sourcePath: recu('ordre.pdf', makePdf(1)) })).id;
  // Saisies de réunion pas encore enregistrées, laissées par la fenêtre principale : elles doivent y rester.
  const point = (await call('meetings.addAgendaPoint', { meetingId, title: 'Budget' })).id;
  await call('meetings.saveRecovery', { key: `general:${meetingId}`, value: 'En cours' });
  await call('meetings.saveRecovery', { key: `notes:${point}`, value: 'En cours aussi' });
  const graphique: ProjectChart = { id: 'g1', title: '', kind: 'bar', source: 'items', measures: ['count'], group: 'state', split: null, filters: [] };
  const personne = (await call('people.list')).people?.[0]?.id ?? app.profile().id;
  const { versions } = await call('documents.get', { documentId: items.document });
  return {
    commun: { projectId, itemId: items.a1, meetingId, documentId: items.document, today: '2026-11-03', from: '2026-11-01', to: '2026-11-30', weekOf: '2026-11-02', query: 'plan', viewKey: 'kanban' },
    propre: {
      'items.get': { id: items.a1 },
      'items.availableTransitions': { id: items.a1 },
      'items.listTransitions': { ids: [items.a1, items.a2] },
      'projects.columnValues': { projectId, keys: ['documents.review'] },
      'baselines.compare': { projectId, baselineId },
      'methods.get': { key: METHOD_KEY, version: '1.0.0' },
      'planning.workdays': { projectId, viewKey: 'planning', from: '2026-11-01', to: '2026-11-30' },
      'cardfile.image': { id: image },
      'resources.person': { personId: personne, projectId },
      'documents.getTemplate': { templateId: modele.id },
      'documents.readDiagram': { documentId: schema },
      'documents.readNative': { documentId: page },
      'documents.viewVersion': { documentId: page },
      'documents.liveData': { projectId, sources: [{ kind: 'chart', chart: { ...graphique, id: 'page', title: 'Où en est-on' } }] },
      'documents.sources': { methodKey: METHOD_KEY, typeKey: 'document' },
      'documents.versionChanges': { documentId: items.document, versionId: versions[1].id },
      'report.get': { id: avancement.id },
      'analysis.get': { projectId, id: analyse.id },
      'runsheet.upcoming': { from: '2026-11-01T00:00:00.000Z', until: '2026-11-30T00:00:00.000Z' },
      'survey.get': { id: sondage.id },
      'survey.results': { id: sondage.id },
      'survey.responses': { surveyId: sondage.id },
      'connectors.syncs': { connectionId: suivi.id },
      'connectors.mailSends': { id: plus.mailAccountId },
      'imports.get': { id: plus.batchId },
      'portfolio.projectCharts': { projectId, today: '2026-11-03', charts: [graphique] },
      'portfolio.projectChartRows': { projectId, today: '2026-11-03', chart: graphique, group: 'open' },
      'recordings.transcript': { id: texte },
      'recordings.transcriptionProgress': { recordingId: enregistrement.id },
      'meetings.slideDeck': { id: presentation },
    },
  };
}

/** Sans réponse dans cet essai, et pourquoi. Tous les autres appels permis rendent leur réponse. */
const SANS_REPONSE: Record<string, string> = {
  'meetings.getGuestCopy': 'réunion remise par un autre poste',
  'shell.getShortcutSettings': 'propre à l’application de bureau',
};

describe('fenêtre « à côté » : rien n’est écrit', () => {
  it('chaque appel permis, joué sur un projet rempli, laisse la base telle quelle', async () => {
    // La recherche prépare son index 3 s après l'ouverture, et y écrit : sur une machine lente, cela tombe pendant la mesure. Pas ici.
    const attendre = globalThis.setTimeout;
    const minuterie = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((f: () => void, ms?: number) => attendre(ms === 3000 ? () => undefined : f, ms)) as typeof setTimeout);
    const { app } = await poste(env, 'Claire');
    expect(minuterie.mock.calls.filter(([, ms]) => ms === 3000), 'index de la recherche').toHaveLength(1);
    minuterie.mockRestore();
    const { commun, propre } = await projetRempli(app);
    const ecrites = () => sql<{ n: number }>(app, 'SELECT total_changes() AS n')[0]!.n;
    const gardees = () => sql(app, 'SELECT * FROM meeting_unsaved_copies');
    const saisie = gardees();
    expect(saisie).toHaveLength(2);

    const muets: string[] = [];
    const ont_ecrit: string[] = [];
    for (const m of BESIDE_METHODS) {
      const demandes = (API_PARAM_SCHEMAS as Record<string, { shape?: Record<string, { safeParse(v: unknown): { success: boolean } }> }>)[m]!.shape;
      const params = propre[m] ?? (m.startsWith('projects.') && demandes?.id ? { id: commun.projectId } : demandes && Object.fromEntries(Object.keys(demandes).filter((k) => k in commun && !demandes[k]!.safeParse(undefined).success).map((k) => [k, commun[k]])));
      const avant = ecrites();
      await (app.call as (m: string, p?: unknown) => Promise<unknown>).call(app, m, params).catch((e: Error) => void muets.push(`${m} ${e.message}`));
      if (ecrites() !== avant) ont_ecrit.push(m);
    }
    expect(ont_ecrit).toEqual([]);
    expect(gardees()).toEqual(saisie);
    expect(muets.map((x) => x.split(' ')[0]).sort(), muets.join('\n')).toEqual(Object.keys(SANS_REPONSE).sort());
    // La mesure voit bien une écriture.
    const avant = ecrites();
    await app.call('comment.add', { itemId: commun.itemId as string, text: 'Vu.' });
    expect(ecrites()).toBeGreaterThan(avant);
  });
});
