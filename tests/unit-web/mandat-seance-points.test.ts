/**
 * Mandat D-288, tranche seance-points (CH-368) — préparer la réunion de comité depuis un point, projeter un schéma du projet,
 * garder la pièce présentée quand on saisit un élément (harnais `tests/unit-web/`) :
 * - L2bis-A1 : bouton « Préparer la réunion de comité… » sur un point (onglet Réunions ouvert par `showTab`, sans import de
 *   `meetings`) ; réunion de comité proposée ; dossier prérempli par les décisions attendues et les pièces du point (règles de b4) ;
 * - L2bis-D4 : schémas natifs du projet proposés à la projection, dessinés par le SVG du noyau, ouverts comme une image ;
 * - L2bis-E1 : « Saisir un élément… » pendant une projection garde la pièce et la diapositive (note du point de l'élément) ;
 * - suite B-1 : une seule table des touches (visionneuse = console).
 */
import reportsSource from '../../src/renderer/features/reports/ReportsTab.tsx?raw';
import viewerSource from '../../src/renderer/components/viewer/DocumentViewer.tsx?raw';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DocumentSummary, DocumentVersion } from '../../src/core/contracts/api/documents';
import type { Attachment, MeetingSummary } from '../../src/core/contracts/api/meetings';
import type { ProgressReport } from '../../src/core/contracts/api/reports';

(globalThis as unknown as { window: object }).window = { localStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } };

const reports = await import('../../src/renderer/features/reports/ReportsTab');
const meetingsTab = await import('../../src/renderer/features/meetings/MeetingsTab');
const prep = await import('../../src/renderer/features/meetings/PreparationPanel');
const slides = await import('../../src/renderer/features/meetings/SlidesPane');
const quick = await import('../../src/renderer/features/meetings/QuickObjectDialog');
const viewer = await import('../../src/renderer/components/viewer/DocumentViewer');
const keys = await import('../../src/renderer/components/viewer/deck-session');

type Ask = (method: string, params: unknown) => Promise<unknown>;

/** Appels simulés : chaque méthode répond par la fonction donnée ; le journal garde méthode et paramètres. */
function fakeAsk(answers: Record<string, (p: never) => unknown>, log: Array<[string, unknown]>): Ask {
  return async (method, params) => {
    log.push([method, params]);
    const f = answers[method];
    if (!f) throw new Error(`appel inattendu : ${method}`);
    return f(params as never);
  };
}

const ctxOf = (opts: { meeting?: boolean; closed?: boolean } = {}) => {
  const shown: Array<[string, unknown]> = [];
  const ctx = {
    project: { id: 'p1', name: 'Tablettes', status: opts.closed ? 'closed' : 'active', copy: false },
    method: { definition: { objectTypes: opts.meeting === false ? [] : [{ key: 'reunion', label: 'Réunion', traits: ['meeting'], fields: [] }], phases: [] } },
    items: [],
    showTab: (k: string, o?: unknown) => void shown.push([k, o]),
  };
  return { ctx: ctx as never, shown };
};

describe('L2bis-A1 : depuis le point d’avancement', () => {
  it('bouton « Préparer la réunion de comité… » sur un point : ouvre « Réunions » sur ce point (showTab, aucun import de meetings)', () => {
    const { ctx, shown } = ctxOf();
    const html = renderToStaticMarkup(createElement(reports.PrepareMeetingAction, { ctx, reportId: 'rp1', reportDate: '2026-12-07' }));
    expect(html).toContain('Préparer la réunion de comité…');
    expect(html).toContain('aria-label="Préparer la réunion de comité du point du 07/12/2026"');
    reports.prepareMeetingFromPoint(ctx, 'rp1');
    expect(shown).toEqual([['meetings', { reportId: 'rp1' }]]);
    expect(reportsSource).not.toMatch(/from '\.\.\/meetings/);
  });

  it('bouton absent sans réunion dans la méthode, ou dans un projet non modifiable', () => {
    expect(renderToStaticMarkup(createElement(reports.PrepareMeetingAction, { ctx: ctxOf({ meeting: false }).ctx, reportId: 'rp1', reportDate: '2026-12-07' }))).toBe('');
    expect(renderToStaticMarkup(createElement(reports.PrepareMeetingAction, { ctx: ctxOf({ closed: true }).ctx, reportId: 'rp1', reportDate: '2026-12-07' }))).toBe('');
  });

  it('type de réunion de comité : clé ou libellé « comité » (accents et casse ignorés) ; sinon aucun', () => {
    expect(meetingsTab.committeeMeetingType([{ key: 'generique', label: 'Réunion' }, { key: 'revue', label: 'Comité de pilotage' }])).toBe('revue');
    expect(meetingsTab.committeeMeetingType([{ key: 'comite', label: 'Validation' }])).toBe('comite');
    expect(meetingsTab.committeeMeetingType([{ key: 'generique', label: 'Réunion' }])).toBeNull();
  });

  it('prochaine réunion de comité : à venir, de ce type, la plus proche ; passée ou d’un autre type : non', () => {
    const m = (id: string, date: string | null, type: string) => ({ item: { id }, date, meetingType: type }) as unknown as MeetingSummary;
    const list = [m('passee', '2026-12-01', 'comite'), m('autre', '2026-12-11', 'revue'), m('loin', '2027-01-15', 'comite'), m('proche', '2026-12-20', 'comite'), m('sansdate', null, 'comite')];
    expect(meetingsTab.nextCommitteeMeeting(list, 'comite', '2026-12-10')?.item.id).toBe('proche');
    expect(meetingsTab.nextCommitteeMeeting(list, 'revue', '2026-12-10')?.item.id).toBe('autre');
    expect(meetingsTab.nextCommitteeMeeting([m('passee', '2026-12-01', 'comite')], 'comite', '2026-12-10')).toBeNull();
    expect(meetingsTab.nextCommitteeMeeting(list, null, '2026-12-10')).toBeNull();
    // Comité sans date : après les comités datés, mais proposé faute de mieux.
    expect(meetingsTab.nextCommitteeMeeting([m('sansdate', null, 'comite')], 'comite', '2026-12-10')?.item.id).toBe('sansdate');
    const annulee = { ...m('annulee', '2026-12-12', 'comite'), category: 'cancelled' } as MeetingSummary;
    const tenue = { ...m('tenue', '2026-12-11', 'comite'), category: 'done' } as MeetingSummary;
    expect(meetingsTab.nextCommitteeMeeting([annulee, tenue, ...list], 'comite', '2026-12-10')?.item.id).toBe('proche');
  });

  it('seconde préparation (méthodes intégrées : aucun type « comité ») : la réunion déjà créée est proposée, pas une nouvelle', () => {
    const m = (id: string, date: string | null, type: string, category: string | null = 'todo') => ({ item: { id }, date, meetingType: type, category }) as unknown as MeetingSummary;
    const types = [{ key: 'generique', label: 'Réunion' }];
    const committee = meetingsTab.committeeMeetingType(types);
    expect(committee).toBeNull();
    // Première préparation : aucune réunion → rien de proposé (« Nouvelle réunion »).
    expect(meetingsTab.proposedMeeting([], committee, 'generique', '2026-12-10')).toBeNull();
    // Seconde préparation : R-1 créée par la première est proposée.
    expect(meetingsTab.proposedMeeting([m('r1', '2026-12-10', 'generique')], committee, 'generique', '2026-12-10')?.item.id).toBe('r1');
    // Datée avant sans date ; type par défaut avant un autre type ; à défaut, toute réunion ouverte ; terminée ou passée : jamais.
    const list = [m('sans', null, 'generique'), m('autre', '2026-12-11', 'revue'), m('date', '2026-12-30', 'generique'), m('finie', '2026-12-12', 'generique', 'done'), m('passee', '2026-12-01', 'generique')];
    expect(meetingsTab.proposedMeeting(list, committee, 'generique', '2026-12-10')?.item.id).toBe('date');
    expect(meetingsTab.proposedMeeting([m('autre', '2026-12-11', 'revue'), m('passee', '2026-12-01', 'generique')], committee, 'generique', '2026-12-10')?.item.id).toBe('autre');
    expect(meetingsTab.proposedMeeting([m('finie', '2026-12-12', 'generique', 'done')], committee, 'generique', '2026-12-10')).toBeNull();
  });

  it('méthode avec un type « comité » sans comité à venir : aucune autre réunion proposée (« Nouvelle réunion », de type comité)', () => {
    const m = (id: string, date: string | null, type: string) => ({ item: { id }, date, meetingType: type, category: 'todo' }) as unknown as MeetingSummary;
    const committee = meetingsTab.committeeMeetingType([{ key: 'equipe', label: 'Réunion d’équipe' }, { key: 'copil', label: 'Comité de pilotage' }]);
    expect(committee).toBe('copil');
    const list = [m('equipe1', '2026-12-11', 'equipe'), m('sans', null, 'equipe')];
    expect(meetingsTab.proposedMeeting(list, committee, 'equipe', '2026-12-10')).toBeNull();
    expect(meetingsTab.proposedMeeting([...list, m('copil1', null, 'copil')], committee, 'equipe', '2026-12-10')?.item.id).toBe('copil1');
  });

  const version = (documentId: string, n: number, sha: string, intact = true): DocumentVersion =>
    ({ id: `${documentId}-v${n}`, documentId, version: n, fileName: `v${n}-${documentId}.pdf`, absolutePath: `/espace/${documentId}/v${n}.pdf`, sha256: sha, intact }) as DocumentVersion;
  const report = {
    id: 'rp1',
    reportDate: '2026-12-07',
    frozen: {
      pendingDecisions: [{ id: 'd1', ref: 'D-1', title: 'Valider', typeLabel: 'Décision', stateLabel: null, date: null }],
      pieces: [
        { id: 'doc-a', ref: 'DOC-1', title: 'Support', version: 2 },
        { id: 'doc-b', ref: 'DOC-2', title: 'Planning', version: 1 },
        { id: 'doc-c', ref: 'DOC-3', title: 'Note vide', version: null },
      ],
    },
    annex: { editions: [{ documentId: 'doc-e', versionId: 'doc-e-v3', version: 3, fileName: 'Comite.pptx', sha256: 'e'.repeat(64), size: 1, at: '' }], addedPieces: [{ id: 'doc-a', ref: 'DOC-1', title: 'Support', version: 2 }] },
  } as unknown as ProgressReport;

  it('pièces du point : figées, ajoutées après et éditions diffusées, à leur version, sans doublon', () => {
    expect(prep.reportPieces(report)).toEqual([
      { documentId: 'doc-a', title: 'Support', version: 2 },
      { documentId: 'doc-b', title: 'Planning', version: 1 },
      { documentId: 'doc-c', title: 'Note vide', version: null },
      { documentId: 'doc-e', title: 'Comite.pptx', version: 3, versionId: 'doc-e-v3' },
    ]);
    expect(prep.reportPieces({ frozen: null } as unknown as ProgressReport)).toEqual([]);
  });

  it('dossier prérempli : décisions à l’ordre du jour, versions du point jointes (règle b4) ; altérée, sans version, illisible ou déjà jointe : dite, rien de joint', async () => {
    const log: Array<[string, unknown]> = [];
    const versions: Record<string, DocumentVersion[]> = {
      'doc-a': [version('doc-a', 1, '1'.repeat(64)), version('doc-a', 2, '2'.repeat(64))],
      'doc-b': [version('doc-b', 1, 'b'.repeat(64), false)],
      'doc-e': [version('doc-e', 3, 'e'.repeat(64))],
    };
    const ask = fakeAsk(
      {
        'meetings.addAgendaPoint': () => ({ id: 'pt' }),
        'documents.get': (p: { documentId: string }) => {
          if (!versions[p.documentId]) throw new Error('Accès refusé.');
          return { item: { id: p.documentId }, versions: versions[p.documentId] };
        },
        'meetings.addAttachment': (p: { sourcePath: string }) => ({ id: `att-${p.sourcePath}`, fileName: p.sourcePath.split('/').pop(), sha256: p.sourcePath.includes('doc-a') ? '2'.repeat(64) : 'e'.repeat(64) }),
      },
      log,
    );
    const already = [{ sha256: 'e'.repeat(64), fileName: 'Comite.pptx' }] as Attachment[];
    const r = await prep.prefillFromReport('m1', report, { agenda: [], attachments: already }, ask as never);
    expect(r.decisions).toBe(1);
    expect(r.joined).toEqual(['v2.pdf']);
    expect(r.skipped).toEqual([
      { title: 'Planning', reason: 'le fichier de la version 1 a été altéré ou a disparu' },
      { title: 'Note vide', reason: 'document sans version' },
      { title: 'Comite.pptx', reason: 'déjà jointe à la réunion' },
    ]);
    expect(log.filter(([m]) => m === 'meetings.addAttachment').map(([, p]) => p)).toEqual([{ meetingId: 'm1', sourcePath: '/espace/doc-a/v2.pdf', asIs: true }]);
    expect(log.find(([m]) => m === 'meetings.addAgendaPoint')?.[1]).toEqual({ meetingId: 'm1', itemId: 'd1' });
  });

  it('dossier prérempli : le fichier d’une version est encore en chemin, ou n’arrivera plus ; jamais dit altéré', async () => {
    const one = { frozen: { pendingDecisions: [], pieces: [{ id: 'x', ref: 'X', title: 'Note', version: 1 }] } } as unknown as ProgressReport;
    const reasonOf = async (awaited: 'coming' | 'stopped') => {
      const ask = fakeAsk({ 'documents.get': () => ({ item: { id: 'x' }, versions: [{ ...version('x', 1, '1'.repeat(64), false), awaited }] }) }, []);
      return (await prep.prefillFromReport('m1', one, { agenda: [], attachments: [] }, ask as never)).skipped;
    };
    expect(await reasonOf('coming')).toEqual([{ title: 'Note', reason: 'le fichier de la version 1 n’est pas encore arrivé sur cet ordinateur' }]);
    expect(await reasonOf('stopped')).toEqual([{ title: 'Note', reason: 'le fichier de la version 1 n’est jamais arrivé sur cet ordinateur' }]);
  });

  it('dossier prérempli : la version du point est jointe par son identifiant, même quand son numéro a changé (D-538)', async () => {
    const log: Array<[string, unknown]> = [];
    const [other, seen] = [version('x', 2, '2'.repeat(64)), version('x', 3, '3'.repeat(64))];
    const point = { frozen: { pendingDecisions: [], pieces: [{ id: 'x', ref: 'X', title: 'Note', version: 2, versionId: seen.id }] } } as unknown as ProgressReport;
    const ask = fakeAsk({ 'documents.get': () => ({ versions: [other, seen] }), 'meetings.addAttachment': () => ({ id: 'a', fileName: 'v3.pdf', sha256: seen.sha256 }) }, log);
    await prep.prefillFromReport('m1', point, { agenda: [], attachments: [] }, ask as never);
    expect(log.find(([m]) => m === 'meetings.addAttachment')?.[1]).toEqual({ meetingId: 'm1', sourcePath: seen.absolutePath, asIs: true });
  });

  it('dossier prérempli : document illisible pour le compte → dit, les autres pièces jointes quand même', async () => {
    const log: Array<[string, unknown]> = [];
    const ask = fakeAsk(
      {
        'meetings.addAgendaPoint': () => ({}),
        'documents.get': () => {
          throw new Error('Accès refusé.');
        },
      },
      log,
    );
    const r = await prep.prefillFromReport('m1', { frozen: { pendingDecisions: [], pieces: [{ id: 'x', ref: 'X', title: 'Secret', version: 1 }] } } as unknown as ProgressReport, { agenda: [], attachments: [] }, ask as never);
    expect(r).toEqual({ decisions: 0, joined: [], skipped: [{ title: 'Secret', reason: 'accès refusé' }] });
    expect(prep.prefillSentence(r)).toBe('aucune décision attendue à ajouter ; aucune pièce jointe. « Secret » non jointe : accès refusé.');
  });

  it('une décision refusée n’arrête pas les autres ; d’un document diffusé plusieurs fois, seule la dernière édition est jointe', async () => {
    const log: Array<[string, unknown]> = [];
    const dec = (id: string) => ({ id, ref: id.toUpperCase(), title: `Décision ${id}`, typeLabel: 'Décision', stateLabel: null, date: null });
    const ed = (v: number) => ({ documentId: 'doc-e', versionId: `doc-e-v${v}`, version: v, fileName: `v${v}-Comite.pptx`, sha256: String(v).repeat(64), size: 1, at: '' });
    const rep = { frozen: { pendingDecisions: [dec('d1'), dec('d2'), dec('d3')], pieces: [] }, annex: { editions: [ed(1), ed(3), ed(2)], addedPieces: [] } } as unknown as ProgressReport;
    expect(prep.reportPieces(rep)).toEqual([{ documentId: 'doc-e', title: 'v3-Comite.pptx', version: 3, versionId: 'doc-e-v3' }]);
    expect(prep.olderEditions(rep)).toBe(2);
    const ask = fakeAsk(
      {
        'meetings.addAgendaPoint': (p: { itemId: string }) => {
          if (p.itemId === 'd2') throw new Error('Élément supprimé.');
          return {};
        },
        'documents.get': () => ({ versions: [version('doc-e', 3, '3'.repeat(64))] }),
        'meetings.addAttachment': () => ({ id: 'a', fileName: 'v3.pdf', sha256: '3'.repeat(64) }),
      },
      log,
    );
    const r = await prep.prefillFromReport('m1', rep, { agenda: [], attachments: [] }, ask as never);
    expect(log.filter(([m]) => m === 'meetings.addAgendaPoint')).toHaveLength(3);
    expect(r.decisions).toBe(2);
    expect(r.notAdded).toEqual([{ title: 'D2 « Décision d2 »', reason: 'élément supprimé' }]);
    expect(prep.prefillSentence(r)).toBe('2 décisions attendues ajoutées à l’ordre du jour ; 1 pièce jointe (v3.pdf). D2 « Décision d2 » non ajoutée : élément supprimé ; 2 éditions diffusées plus anciennes laissées de côté.');
    expect(prep.reasonText(new Error('PDF illisible.'))).toBe('PDF illisible');
    // Toutes les décisions refusées : une seule phrase juste (relance 2, R2).
    expect(prep.prefillSentence({ decisions: 0, joined: [], skipped: [], notAdded: [{ title: 'D1 « Valider »', reason: 'élément supprimé' }] })).toBe('aucune pièce jointe. D1 « Valider » non ajoutée : élément supprimé.');
  });

  it('sans droit sur l’ordre du jour ni sur le dossier : rien n’est appelé, et c’est dit', async () => {
    const log: Array<[string, unknown]> = [];
    const r = await prep.prefillFromReport('m1', report, { agenda: [], attachments: [], editable: { agenda: false, content: false } }, fakeAsk({}, log) as never);
    expect(log).toEqual([]);
    expect(r.decisions).toBe(0);
    expect(r.refused).toEqual(['l’ordre du jour de cette réunion ne peut pas être modifié : aucune décision attendue ajoutée', 'le dossier de cette réunion ne peut pas être modifié : aucune pièce jointe']);
    expect(prep.prefillSentence(r)).toContain('L’ordre du jour de cette réunion ne peut pas être modifié');
  });

  it('le point choisi est remis une fois au dossier de séance de la réunion préparée', () => {
    prep.requestSeanceReport('m1', 'rp1');
    expect(prep.takeSeanceReport('m2')).toBeNull();
    expect(prep.takeSeanceReport('m1')).toBe('rp1');
    expect(prep.takeSeanceReport('m1')).toBeNull();
  });
});

describe('L2bis-D4 : schémas natifs projetés', () => {
  const summary = (id: string, archived = false, currentVersion: number | null = 1) => ({ item: { id, title: `Schéma ${id}` }, archived, currentVersion }) as unknown as DocumentSummary;

  it('schémas du projet proposés (non archivés, avec version) ; les autres documents restent hors schémas', async () => {
    const ask = (async (m: string) => (m === 'documents.list' ? [summary('pdf1'), summary('s1'), summary('s2', true)] : [summary('s1'), summary('s2', true), summary('s3', false, null)])) as never;
    const got = await slides.projectSlideDocuments('p1', ask);
    expect(got.documents.map((d) => d.item.id)).toEqual(['pdf1']);
    expect(got.diagrams.map((d) => d.item.id)).toEqual(['s1']);
    expect((await slides.projectDocuments('p1', ask)).map((d) => d.item.id)).toEqual(['pdf1']);
  });

  it('un schéma s’ouvre comme une image : SVG du noyau (version rangée relue), libellés en texte', async () => {
    const log: Array<[string, unknown]> = [];
    const content = { schemaVersion: 1, kind: 'mindmap', nodes: [{ id: 'n1', label: 'Déploiement <tablettes>', x: 0, y: 0 }], edges: [] };
    const ask = fakeAsk({ 'documents.readDiagram': () => ({ documentId: 's1', versionId: 'v', version: 4, latestVersion: 4, title: 'Carte', content, outline: '' }) }, log);
    const got = await slides.loadDiagramImage('s1', ask as never);
    expect(log).toEqual([['documents.readDiagram', { documentId: 's1' }]]);
    expect(got.version).toBe(4);
    expect(got.url.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    const svg = decodeURIComponent(got.url.slice(got.url.indexOf(',') + 1));
    expect(svg).toContain('Déploiement &lt;tablettes&gt;');
    expect(svg).not.toContain('<script');
  });
});

describe('L2bis-E1 : élément saisi pendant une projection', () => {
  /** Lot de l'écran, joué par le même faux client. */
  const inLot = (ask: Ask) => (<T>(fn: (call: Ask) => Promise<T>) => fn(ask)) as never;
  const piece = { id: 'att1', fileName: 'v2-support.pdf', sha256: 'abcdef0123456789'.repeat(4) };

  it('la pièce et la diapositive présentées sont tenues ; presentedNow reste la forme envoyée à « Proposer… »', () => {
    slides.rememberPresented('m9', piece, 3);
    expect(slides.presentedNow('m9')).toEqual({ attachmentId: 'att1', slide: 3 });
    expect(slides.presentedPiece('m9')).toEqual({ attachmentId: 'att1', slide: 3, fileName: 'v2-support.pdf' });
    slides.rememberPresented('m9', null, 0);
    expect(slides.presentedPiece('m9')).toBeNull();
  });

  it('phrase de provenance : règle pieceText, pièce (sa version dans son nom) et diapositive, sans empreinte (elle entre au compte rendu)', () => {
    expect(quick.presentedNote({ attachmentId: 'att1', slide: 3, fileName: 'v2-support.pdf' })).toBe('Saisi pendant « v2-support.pdf », diapositive 3.');
  });

  it('élément créé, inscrit à l’ordre du jour, puis sa provenance posée sur son point ; sans projection : aucune note', async () => {
    const log: Array<[string, unknown]> = [];
    const ask = fakeAsk(
      {
        'items.create': () => ({ id: 'i1', ref: 'A-3' }),
        'links.create': () => ({ id: 'l1' }),
        'meetings.addAgendaPoint': () => ({ id: 'pt1' }),
        'meetings.updateAgendaPoint': () => ({ id: 'pt1' }),
      },
      log,
    );
    const presented = { attachmentId: 'att1', slide: 2, fileName: 'v2-support.pdf' };
    const progress = {};
    const out = await quick.createQuickObject({ projectId: 'p1', meetingId: 'm1', typeKey: 'action', title: 'Tester', fields: {}, presented }, progress, ask as never, inLot(ask));
    expect(out.item.ref).toBe('A-3');
    expect(log.map(([m]) => m)).toEqual(['items.create', 'links.create', 'meetings.addAgendaPoint', 'meetings.updateAgendaPoint']);
    expect(log[1]![1]).toEqual({ projectId: 'p1', fromId: 'i1', toId: 'm1', kind: 'produced_by' });
    expect(log[3]![1]).toEqual({ id: 'pt1', notes: 'Saisi pendant « v2-support.pdf », diapositive 2.' });
    const log2: Array<[string, unknown]> = [];
    const ask2 = fakeAsk({ 'items.create': () => ({ id: 'i2' }), 'links.create': () => ({ id: 'l2' }), 'meetings.addAgendaPoint': () => ({ id: 'pt2' }) }, log2);
    await quick.createQuickObject({ projectId: 'p1', meetingId: 'm1', typeKey: 'action', title: 'Tester', fields: {}, presented: null }, {}, ask2 as never, inLot(ask2));
    expect(log2.map(([m]) => m)).toEqual(['items.create', 'links.create', 'meetings.addAgendaPoint']);
  });

  it('nouvel essai après une coupure : rien n’est recréé, seule l’étape manquante est rejouée', async () => {
    const log: Array<[string, unknown]> = [];
    let fail = true;
    const ask = fakeAsk(
      {
        'items.create': () => ({ id: 'i1', ref: 'A-3' }),
        'links.create': () => ({ id: 'l1' }),
        'meetings.addAgendaPoint': () => ({ id: 'pt1' }),
        'meetings.updateAgendaPoint': () => {
          if (fail) throw new Error('coupure');
          return { id: 'pt1' };
        },
      },
      log,
    );
    const presented = { attachmentId: 'att1', slide: 2, fileName: 'f.pdf' };
    const progress = {};
    const input = { projectId: 'p1', meetingId: 'm1', typeKey: 'action', title: 'Tester', fields: {}, presented };
    await expect(quick.createQuickObject(input, progress, ask as never, inLot(ask))).rejects.toThrow('coupure');
    fail = false;
    await quick.createQuickObject(input, progress, ask as never, inLot(ask));
    expect(log.map(([m]) => m)).toEqual(['items.create', 'links.create', 'meetings.addAgendaPoint', 'meetings.updateAgendaPoint', 'meetings.updateAgendaPoint']);
  });
});

describe('Suite B-1 : une seule table des touches', () => {
  it('la visionneuse suit la table de la séance (pages bornées ; B et « . » ne tournent pas la page)', () => {
    expect(viewer.viewerKeyPage('ArrowRight', 2, 5)).toBe(3);
    expect(viewer.viewerKeyPage('PageDown', 5, 5)).toBe(5);
    expect(viewer.viewerKeyPage('ArrowLeft', 1, 5)).toBe(1);
    expect(viewer.viewerKeyPage('PageUp', 3, 5)).toBe(2);
    expect(viewer.viewerKeyPage('Home', 4, 5)).toBe(1);
    expect(viewer.viewerKeyPage('End', 1, 5)).toBe(5);
    expect(viewer.viewerKeyPage('b', 2, 5)).toBeNull();
    expect(viewer.viewerKeyPage('ArrowDown', 2, 5)).toBeNull();
    for (const k of ['ArrowRight', 'ArrowLeft', 'PageUp', 'PageDown', 'Home', 'End']) expect(viewer.viewerKeyPage(k, 3, 5)).toBe(keys.pageAfter(keys.slideKeyCommand(k)!, 3, 5));
    expect(viewerSource).not.toMatch(/ArrowLeft:\s*page/);
  });
});
