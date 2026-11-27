/**
 * EQUIPE-DROITS, G1a — la grille compilée, noyau pur, rien de branché (D-274 (1) ; conception
 * `docs/conception/grille-droits-2026-11-27.md` § 3.1 à 3.3 ; fiche EQUIPE-DROITS, tranche G1a, corrections du moment A).
 *
 * 1. Instantané des places : chaque capacité du catalogue a **une seule** place (ligne et niveau, famille, socle ou hors
 *    grille), écrite en clair ci-dessous et relue ; une méthode ajoutée par un autre chantier fait échouer l'essai tant que sa
 *    place n'est pas relue (procédure G1a-D1).
 * 2. `compileGrid` : jamais plus que le partage simple, comparé par `decide` (même état pur, mêmes cibles) aux rôles
 *    système Lecture et Modification ; chaque niveau compile le précédent ; liens (K) seulement si tout est sur Modifier ;
 *    resserrement ; grille `null` ou refusée → liste vide.
 */
import { describe, expect, it } from 'vitest';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import {
  ACCESS_GRID_FORMAT,
  ACCESS_GRID_LINES,
  ACCESS_LEVELS,
  accessLevelAtLeast,
  type AccessGrid,
  type AccessGridLineKey,
  type AccessLevel,
  type AccessPermission,
  type AccessRole,
} from '../../src/core/contracts/api/access';
import {
  CAPABILITY_PRECISIONS,
  CUSTOM_SHARING_ROLE_ID,
  CUSTOM_SHARING_ROLE_NAME,
  GRID_CAPABILITY_PLACES,
  GRID_ELEMENT_LINES,
  SHARING_ROLE_IDS,
  SHARING_ROLE_NAMES,
  SHARING_ROLE_PERMISSIONS,
  buildRules,
  compileGrid,
  decide,
  gridPlaceOf,
  gridTargetTyping,
  isSharingRole,
  levelOfRole,
  outsideGridByRule,
  parseGridPlace,
  type AccessState,
  type CallTarget,
  type CapabilityRule,
  type GridPlaceKey,
} from '../../src/core/access';

const RULES = buildRules(API_MODULE_PARAMS);
const ALPHA = '01JG1A00000000000000ALPHA0';
const BETA = '01JG1A000000000000000BETA0';

/** Un type par trait, plus un type sans trait (« Autres éléments ») : les dix lignes d'éléments ont chacune un type. */
const TYPES = [
  { key: 'action', traits: ['action'] },
  { key: 'decision', traits: ['decision'] },
  { key: 'risque', traits: ['risk'] },
  { key: 'jalon', traits: ['milestone'] },
  { key: 'livrable', traits: ['deliverable'] },
  { key: 'changement', traits: ['change'] },
  { key: 'cout', traits: ['cost'] },
  { key: 'reunion', traits: ['meeting'] },
  { key: 'document', traits: ['document'] },
  { key: 'note', traits: [] },
] as const satisfies readonly { key: string; traits: readonly string[] }[];
type TypeDef = { key: string; traits: ('action' | 'decision' | 'risk' | 'milestone' | 'deliverable' | 'change' | 'cost' | 'meeting' | 'document')[] };
const ALL_TYPES = TYPES as unknown as readonly TypeDef[];

const grid = (cells: Partial<Record<AccessGridLineKey, AccessLevel>>): AccessGrid => ({ format: ACCESS_GRID_FORMAT, version: 1, cells });
const ALL_VIEW = grid(Object.fromEntries(ACCESS_GRID_LINES.map((l) => [l.key, 'view'])));
const ALL_MAX = grid(Object.fromEntries(ACCESS_GRID_LINES.map((l) => [l.key, l.max])));
const BASE = grid({});

/* =========================================================================================================== Instantané */

/**
 * Instantané des places, rangé par place (relu capacité par capacité, G1a, 2026-11-27, tête `a851eeaa8`). Sont « hors
 * grille » **par règle**, sans liste : les méthodes d'administration, les toujours permises et les méthodes à cible espace
 * sans `anyScope`.
 */
const SNAPSHOT: Readonly<Partial<Record<GridPlaceKey, readonly string[]>>> = {
  'projet:view': [
    'analysis.exportPdf', 'analysis.get', 'analysis.list', 'communications.copy', 'communications.list', 'mailsend.phrase', 'projects.columnValues', 'projects.get',
    'report.exportDeck', 'report.exportPdf', 'report.exportWord', 'report.get', 'report.latest', 'report.list', 'survey.exportResults', 'survey.get', 'survey.list', 'survey.results',
  ],
  'projet:edit': [
    'analysis.archive', 'analysis.create', 'analysis.restore', 'analysis.update', 'automation.archiveButton', 'automation.archiveRepeat', 'automation.restoreButton',
    'automation.restoreRepeat', 'automation.saveButton', 'automation.saveRepeat', 'automation.setPaused', 'board.archiveColumn', 'board.copyColumn', 'board.createColumn',
    'board.createColumns', 'board.removeColumn', 'board.resetDisplay', 'board.restoreColumn', 'board.setDisplay', 'board.setIntakeColumn', 'board.setLimit',
    'board.updateColumn', 'communications.archive', 'communications.copyStandard', 'communications.create', 'communications.update', 'label.remove', 'label.update',
    'mailsend.setProjectPhrase', 'projects.update', 'report.create', 'report.record', 'report.remove', 'report.update', 'rule.archive', 'rule.create', 'rule.restore',
    'rule.setCap', 'rule.update', 'survey.answer', 'survey.castBallot', 'survey.checkUrn', 'survey.close', 'survey.copy', 'survey.create', 'survey.exportForm',
    'survey.exportResponses', 'survey.importResponse', 'survey.open', 'survey.recordClosing', 'survey.remove', 'survey.removeResponse', 'survey.responses', 'survey.update',
  ],
  'phases:view': ['baselines.compare', 'baselines.list', 'phases.overview', 'projects.closureOverview'],
  'phases:edit': ['phases.assignRole', 'phases.plan'],
  'phases:validate': ['baselines.apply', 'baselines.capture', 'phases.decide', 'projects.close', 'projects.reopen'],
  'risques:view': ['risks.config', 'risks.register'],
  'budget:view': ['finance.budget', 'finance.config', 'finance.exportBudget', 'procurement.config', 'procurement.summary'],
  'temps:view': ['finance.capacities', 'finance.workload', 'planning.workdays', 'resources.project'],
  'temps:edit': ['finance.setCapacity', 'resources.assign', 'timesheets.erasePerson', 'timesheets.set', 'timesheets.setFor', 'timesheets.setRemaining'],
  'temps:validate': ['timesheets.approve', 'timesheets.refuse', 'timesheets.setReviewSettings', 'timesheets.unapprove'],
  'reunions:view': [
    'meetings.checkProposal', 'meetings.config', 'meetings.examples', 'meetings.exportMinutes', 'meetings.get', 'meetings.list', 'meetings.minutesSource', 'meetings.preparation',
    'meetings.slideDeck',
  ],
  'reunions:edit': [
    'meetings.addAgendaPoint', 'meetings.addAttachment', 'meetings.addParticipant', 'meetings.createProposal', 'meetings.generateMinutes', 'meetings.moveAgendaPoint',
    'meetings.removeAgendaPoint', 'meetings.removeAttachment', 'meetings.removeParticipant', 'meetings.restoreAttachmentFile', 'meetings.saveMinutesDraft', 'meetings.schedule',
    'meetings.setMeetingType', 'meetings.setMinutesMode', 'meetings.setSpokenMark', 'meetings.updateAgendaPoint', 'meetings.updateNotes', 'meetings.updateParticipant',
  ],
  'reunions:validate': ['meetings.acceptProposal', 'meetings.publishMinutes', 'meetings.rejectProposal'],
  'enregistrements:view': [
    'providers.localEngine', 'recordingShares.authorization', 'recordingShares.autoRetention', 'recordingShares.content', 'recordingShares.copyFile',
    'recordingShares.flagConsentWithdrawn', 'recordingShares.grants', 'recordingShares.list', 'recordingShares.received', 'recordingShares.retire', 'recordings.audioData',
    'recordings.captures', 'recordings.list', 'recordings.meeting', 'recordings.previewSend', 'recordings.sendAllowed', 'recordings.transcript',
  ],
  'enregistrements:edit': [
    'recordingShares.preview', 'recordingShares.publish', 'recordingShares.purge', 'recordingShares.requestGrant', 'recordingShares.stop', 'recordings.abortCapture',
    'recordings.appendCapture', 'recordings.correctTranscript', 'recordings.importAudio', 'recordings.pauseCapture', 'recordings.recordConsent', 'recordings.recoverCapture',
    'recordings.resumeCapture', 'recordings.startCapture', 'recordings.stopCapture', 'recordings.transcribe',
  ],
  'documents:view': [
    'docReview.list', 'documents.checkFolder', 'documents.divergences', 'documents.exportDiagram', 'documents.exportDiagramPng', 'documents.exportOfficeFile',
    'documents.exportPdf', 'documents.exportPlanningPdf', 'documents.exportProjectXml', 'documents.get', 'documents.getFolder', 'documents.inspectFile', 'documents.list',
    'documents.listDiagrams', 'documents.pathToOpen', 'documents.previewFile', 'documents.previewPdf', 'documents.previewTemplate', 'documents.readDiagram',
    'documents.reusePlan', 'documents.reuseSources', 'documents.search', 'documents.sources', 'documents.viewVersion', 'sync.contentDeliveries',
  ],
  'documents:edit': [
    'documents.applyDivergence', 'documents.createDiagram', 'documents.generate', 'documents.importFile', 'documents.importVersion', 'documents.recordCreation',
    'documents.recordVersion', 'documents.saveDiagramVersion', 'documents.setArchived', 'documents.syncExternal',
  ],
  'documents:validate': ['docReview.changeVisa', 'docReview.close', 'docReview.giveVisa', 'docReview.inscribeVisa', 'docReview.open', 'docReview.withdraw'],
  'historique:view': ['backup.auditExportCsv', 'backup.auditQuery', 'history.list'],
  'import:view': [
    'connectors.analyse', 'connectors.catalog', 'connectors.get', 'connectors.getSync', 'connectors.inspect', 'connectors.list', 'connectors.m365Accounts',
    'connectors.m365Sends', 'connectors.mailAccounts', 'connectors.mailSends', 'connectors.syncs', 'imports.exportReport', 'imports.get', 'imports.list',
    'imports.mappings.list', 'imports.preview', 'imports.scanDocuments',
  ],
  'import:edit': [
    'connectors.apply', 'connectors.archive', 'connectors.create', 'connectors.m365Agenda', 'connectors.m365InvitePreview', 'connectors.m365InviteSend',
    'connectors.m365MailPreview', 'connectors.m365MailSend', 'connectors.run', 'connectors.testRemote', 'connectors.update', 'imports.apply', 'imports.execute',
    'imports.mappings.delete', 'imports.mappings.save', 'imports.recordDocuments', 'imports.revert',
  ],
  'ia:view': [
    'assistantFill.marks', 'assistantFill.preview', 'assistantSettings.dataClasses', 'providers.askPreview', 'providers.askRuns', 'providers.catalog', 'providers.get',
    'providers.list', 'providers.preview', 'providers.runs', 'recordings.previewExtraction',
  ],
  'ia:edit': ['assistantFill.fill', 'assistantFill.undo', 'providers.ask', 'providers.run', 'recordingShares.publishProposals', 'recordings.extractActions'],
  'elements:view': [
    'automation.list', 'board.get', 'board.getArchive', 'board.getDone', 'board.getTemplates', 'cardfile.counts', 'cardfile.list', 'checklist.counts', 'checklist.list',
    'comment.counts', 'comment.list', 'documents.exportBoardPdf', 'documents.exportDashboard', 'documents.exportTimelinePdf', 'documents.exportView',
    'items.availableTransitions', 'items.get', 'label.get', 'rule.list', 'rule.listFired', 'shell.openPath', 'shell.showItemInFolder',
  ],
  'elements:edit': [
    'automation.beginRun', 'automation.finishRun', 'automation.markUndone', 'automation.setDueRepeat', 'board.archiveCards', 'board.archiveColumnCards',
    'board.archiveTemplate', 'board.moveAllCards', 'board.moveCards', 'board.placeCard', 'board.restoreCards', 'board.restoreTemplate', 'board.saveTemplate',
    'board.setDone', 'board.sortColumn', 'cardfile.add', 'cardfile.remove', 'checklist.add', 'checklist.addList', 'checklist.markConverted', 'checklist.move',
    'checklist.moveList', 'checklist.remove', 'checklist.removeList', 'checklist.rename', 'checklist.renameList', 'checklist.setDetails', 'checklist.toggle', 'comment.add',
    'comment.edit', 'comment.remove', 'items.create', 'items.delete', 'items.reorder', 'items.restore', 'items.setParent', 'items.transition', 'items.update',
    'label.attach', 'label.create', 'label.detach', 'label.setOnCards', 'proposals.create', 'rule.begin', 'rule.claimFired', 'rule.finish', 'rule.skip',
  ],
  'elements:validate': ['proposals.accept', 'proposals.reject'],
  listes: ['items.list', 'links.list', 'proposals.list'],
  liens: ['links.create', 'links.delete', 'links.update'],
  socle: [
    'boardmodel.list', 'documents.converterStatus', 'documents.getTemplate', 'documents.library', 'documents.listTemplates', 'documents.oneStatus', 'imports.accessStatus',
    'imports.odbStatus', 'methods.get', 'methods.list', 'packs.get', 'packs.list', 'packs.read', 'packs.resolveTemplates', 'projects.list',
  ],
  'hors-grille': [
    'access.projectReaderCount', 'connectors.m365Archive', 'connectors.m365Connect', 'connectors.m365Create', 'connectors.m365Disconnect', 'connectors.m365Test',
    'extensions.origins', 'extensions.panelAction', 'extensions.panels', 'hosting.localStatus', 'methods.archivedDrafts', 'people.add', 'people.list', 'people.markDistinct',
    'people.merge', 'people.remove', 'people.rename', 'people.setAccount', 'people.unmarkDistinct', 'people.unmerge', 'portfolio.dependencies',
    'portfolio.exportDependenciesVsdx', 'portfolio.setScore', 'portfolio.targets', 'projects.archive', 'projects.delete', 'projects.migrate', 'projects.migrationPlan',
    'projects.migrations', 'projects.resolutions', 'projects.resolveLeftBehind', 'projects.restore', 'projects.revertMigration', 'projects.unarchive',
    'report.latestByProject', 'resources.person', 'search.run', 'survey.readForm', 'survey.writeResponseFile', 'sync.profiles', 'sync.status', 'sync.test',
  ],
};

const PROCEDURE =
  'donnez-lui sa place dans `GRID_CAPABILITY_PLACES` (`src/core/access/domains.ts`, une ligne ; « hors-grille » si vous ne savez pas), par un passage nommé comme pour `catalog.ts`, puis recopiez-la dans l’instantané de cet essai ; EQUIPE-DROITS relit ces places avant G1b (procédure G1a-D1).';

describe('G1a : instantané des places des capacités', () => {
  it('la table de `domains.ts` est exactement l’instantané relu, rangé par place', () => {
    expect(GRID_CAPABILITY_PLACES).toEqual(SNAPSHOT);
  });

  it('chaque méthode du catalogue a une seule place ; chaque méthode de la table existe au catalogue (0 orpheline, 0 double, 0 périmée)', () => {
    const seen = new Map<string, string[]>();
    for (const [place, methods] of Object.entries(GRID_CAPABILITY_PLACES)) for (const m of methods ?? []) seen.set(m, [...(seen.get(m) ?? []), place]);
    const doubles = [...seen].filter(([, places]) => places.length > 1).map(([m, places]) => `${m} : ${places.join(', ')}`);
    expect(doubles, 'méthode classée deux fois').toEqual([]);
    const stale = [...seen.keys()].filter((m) => !RULES.has(m));
    expect(stale, 'méthode de la table absente du catalogue').toEqual([]);
    const byRuleListed = [...seen.keys()].filter((m) => outsideGridByRule(RULES.get(m)!));
    expect(byRuleListed, 'méthode hors grille par règle, classée aussi dans la table (double)').toEqual([]);
    const orphans = [...RULES.values()].filter((r) => !seen.has(r.method) && !outsideGridByRule(r)).map((r) => r.method);
    expect(orphans, `méthode sans place (lecture ou écriture à cible projet, élément ou entité, ou liste de l’espace) : ${PROCEDURE}`).toEqual([]);
    for (const r of RULES.values()) expect(gridPlaceOf(r.method, r), r.method).toBeDefined();
  });

  it('compte sur la tête : 675 capacités, 279 hors grille par règle, 396 classées une à une', () => {
    const byRule = [...RULES.values()].filter(outsideGridByRule);
    const listed = Object.values(GRID_CAPABILITY_PLACES).reduce((n, l) => n + (l?.length ?? 0), 0);
    expect({ catalogue: RULES.size, parRegle: byRule.length, classees: listed, toujours: byRule.filter((r) => r.status === 'always').length, administration: byRule.filter((r) => r.status !== 'always' && r.nature === 'admin').length }).toEqual({
      catalogue: 675,
      parRegle: 279,
      classees: 396,
      toujours: 95,
      administration: 116,
    });
    expect(byRule.length + listed).toBe(RULES.size);
  });

  it('places cohérentes avec le catalogue : Voir = lectures ; Modifier et Valider = écritures ; niveau dans les bornes de la ligne ; socle = lectures de l’espace à `anyScope`', () => {
    const issues: string[] = [];
    for (const [key, methods] of Object.entries(GRID_CAPABILITY_PLACES) as [GridPlaceKey, readonly string[]][]) {
      const place = parseGridPlace(key);
      if (place.kind === 'line') {
        const spec = ACCESS_GRID_LINES.find((l) => l.key === place.line)!;
        if (!accessLevelAtLeast(spec.max, place.level)) issues.push(`${key} : au-dessus du maximum de la ligne (${spec.max})`);
      }
      for (const m of methods) {
        const r = RULES.get(m)!;
        const level = place.kind === 'line' || place.kind === 'element' ? place.level : place.kind === 'list' || place.kind === 'socle' ? 'view' : place.kind === 'links' ? 'edit' : null;
        if (r.nature === 'admin' || r.status !== 'precise') issues.push(`${m} : ${r.nature}/${r.status}`);
        if (level === 'view' && r.nature !== 'read') issues.push(`${m} : écriture placée sur Voir (${key})`);
        if ((level === 'edit' || level === 'validate') && r.nature !== 'write') issues.push(`${m} : lecture placée sur ${level} (${key})`);
        if (place.kind === 'socle' && !(r.target.kind === 'workspace' && r.anyScope)) issues.push(`${m} : socle sans être une lecture de l’espace à anyScope`);
      }
    }
    expect(issues).toEqual([]);
  });

  it('une méthode à `equivalentTo` (rejeu) a la place de sa source', () => {
    const eq = [...RULES.values()].filter((r) => r.equivalentTo !== undefined);
    expect(eq.map((r) => r.method)).toEqual([
      'baselines.apply', 'documents.recordCreation', 'documents.recordTemplate', 'documents.recordTemplateVersion', 'documents.recordVersion', 'imports.apply', 'packs.record',
      'report.record', 'survey.recordClosing',
    ]);
    for (const r of eq) {
      const sources = typeof r.equivalentTo === 'string' ? [r.equivalentTo] : [...r.equivalentTo!];
      for (const s of sources) expect(gridPlaceOf(r.method, r), `${r.method} ← ${s}`).toBe(gridPlaceOf(s, RULES.get(s)!));
    }
  });

  it('cas relus nommés : liste « hors grille » de la conception, `resources.person`, visa d’un document (Voir pour lire, Valider pour écrire)', () => {
    const outside = GRID_CAPABILITY_PLACES['hors-grille']!;
    for (const m of ['projects.delete', 'projects.restore', 'projects.archive', 'projects.unarchive', 'projects.migrate', 'projects.revertMigration', 'projects.resolveLeftBehind', 'projects.migrationPlan', 'projects.migrations', 'projects.resolutions', 'access.projectReaderCount', 'extensions.panels', 'resources.person', 'people.list']) {
      expect(outside, m).toContain(m);
    }
    for (const m of ['access.projectShares', 'access.shareProject', 'access.transferProjectOwner']) expect(gridPlaceOf(m, RULES.get(m)!), m).toBe('hors-grille');
    const visa = [...RULES.keys()].filter((m) => m.startsWith('docReview.'));
    expect(visa.map((m) => [m, gridPlaceOf(m, RULES.get(m)!)])).toEqual(visa.map((m) => [m, RULES.get(m)!.nature === 'read' ? 'documents:view' : 'documents:validate']));
    // Le socle ne garde que des lectures qui ne rendent aucune donnée d'un sujet : projets, méthodes, modèles, convertisseurs.
    for (const m of ['recordingShares.grants', 'connectors.m365Accounts', 'methods.archivedDrafts', 'resources.person', 'people.list', 'search.run']) expect(GRID_CAPABILITY_PLACES.socle, m).not.toContain(m);
  });

  it('cible d’une capacité : avec type (élément), mêlée (entité, chemin, proposition) ou sans type (projet, espace)', () => {
    const typing = (m: string) => gridTargetTyping(CAPABILITY_PRECISIONS[m]!.target);
    expect(['items.get', 'items.create', 'proposals.create', 'documents.exportPdf'].map(typing)).toEqual(['typed', 'typed', 'typed', 'typed']);
    expect(['comment.edit', 'recordings.transcript', 'shell.openPath', 'proposals.accept', 'documents.generate', 'history.list', 'items.list'].map(typing)).toEqual(['mixed', 'mixed', 'mixed', 'mixed', 'mixed', 'mixed', 'mixed']);
    expect(['board.get', 'board.moveCards', 'label.get', 'checklist.counts', 'projects.get', 'providers.runs', 'projects.list'].map(typing)).toEqual(['untyped', 'untyped', 'untyped', 'untyped', 'untyped', 'untyped', 'untyped']);
  });
});

/* =========================================================================================================== Rôle système */

describe('G1a : rôle système de l’accès personnalisé (constantes seulement)', () => {
  it('identifiant et nom fixes, hors de `SHARING_ROLE_IDS` tant que G1b ne les y range pas', () => {
    expect([CUSTOM_SHARING_ROLE_ID, CUSTOM_SHARING_ROLE_NAME]).toEqual(['systeme-personnalise', 'Partage : Personnalisé']);
    expect(Object.values(SHARING_ROLE_IDS)).not.toContain(CUSTOM_SHARING_ROLE_ID);
    expect(Object.values(SHARING_ROLE_NAMES)).not.toContain(CUSTOM_SHARING_ROLE_NAME);
    expect(isSharingRole(CUSTOM_SHARING_ROLE_ID)).toBe(false);
    expect(levelOfRole(CUSTOM_SHARING_ROLE_ID)).toBeNull();
    expect(Object.keys(SHARING_ROLE_PERMISSIONS)).not.toContain(CUSTOM_SHARING_ROLE_ID);
  });
});

/* =========================================================================================================== Compilation */

const ACCOUNT = { id: 'acc-paul', name: 'Paul', active: true };
const names = (id: string) => (id === ALPHA ? 'Alpha' : id === BETA ? 'Bêta' : id);
const subject = { title: 'Élément', state: null, fields: {} };

/** Cibles comparées : l'espace, Alpha (projet, chaque type, un élément de chaque type), Bêta (projet, un élément). */
const TARGETS: readonly [string, CallTarget][] = [
  ['espace', { projectId: null }],
  ['Alpha', { projectId: ALPHA }],
  ...ALL_TYPES.map((t): [string, CallTarget] => [`Alpha/${t.key}`, { projectId: ALPHA, typeKey: t.key }]),
  ...ALL_TYPES.map((t): [string, CallTarget] => [`Alpha/${t.key}/élément`, { projectId: ALPHA, typeKey: t.key, objectId: `obj-${t.key}`, subject }]),
  ['Alpha/entité sans type', { projectId: ALPHA, objectId: 'entite-alpha' }],
  ['Bêta', { projectId: BETA }],
  ['Bêta/action/élément', { projectId: BETA, typeKey: 'action', objectId: 'obj-beta', subject }],
  ['Bêta/entité sans type', { projectId: BETA, objectId: 'entite-beta' }],
];

function stateWith(permissions: readonly AccessPermission[], roleId = 'role-essai', on: 'Alpha' | 'espace' = 'Alpha'): AccessState {
  const role: AccessRole = { id: roleId, name: roleId, description: '', permissions: permissions.map((p) => structuredClone(p)), fromPreset: null, createdAt: '', rev: 1 };
  return {
    accounts: [{ id: ACCOUNT.id, name: ACCOUNT.name, active: true, note: '', createdAt: '', createdBy: '', rev: 1 }],
    roles: [role],
    assignments: [{ id: 'asg-alpha', accountId: ACCOUNT.id, roleId, scope: on === 'Alpha' ? { kind: 'project', projectId: ALPHA } : { kind: 'workspace' }, createdAt: '', createdBy: '' }],
  };
}

/** Décisions accordées (`méthode @ cible`) d'un état, pour les règles données (toutes celles du catalogue par défaut). */
function allowed(state: AccessState, rules: Iterable<CapabilityRule> = RULES.values()): Set<string> {
  const out = new Set<string>();
  for (const rule of rules) for (const [name, target] of TARGETS) if (decide({ rule, target, account: ACCOUNT, state, projectName: names }).allowed) out.add(`${rule.method} @ ${name}`);
  return out;
}
const compiled = (g: AccessGrid | null, types: readonly TypeDef[] = ALL_TYPES) => allowed(stateWith(compileGrid(g, ALPHA, types)));
const missing = (small: Set<string>, big: Set<string>) => [...small].filter((x) => !big.has(x));

const READ = allowed(stateWith(SHARING_ROLE_PERMISSIONS[SHARING_ROLE_IDS.read]));
const WRITE = allowed(stateWith(SHARING_ROLE_PERMISSIONS[SHARING_ROLE_IDS.write]));

describe('G1a : `compileGrid`, ce qui n’est pas compris n’accorde rien', () => {
  it('grille `null`, refusée par le schéma, ou sans projet : liste vide', () => {
    expect(compileGrid(null, ALPHA, ALL_TYPES)).toEqual([]);
    // (m8) refusée par `accessGridSchema` : enregistrements au-dessus des réunions, sujet inconnu, autre version, niveau hors bornes.
    for (const bad of [
      grid({ reunions: 'view', enregistrements: 'edit' }),
      { format: ACCESS_GRID_FORMAT, version: 1, cells: { actions: 'view', comptes: 'view' } },
      { format: ACCESS_GRID_FORMAT, version: 2, cells: { actions: 'view' } },
      grid({ historique: 'edit' }),
      grid({ actions: 'view', concerns: 'actions' } as never),
      { format: ACCESS_GRID_FORMAT, version: 1, cells: { actions: 'view' }, concerns: ['actions'] },
    ]) {
      expect(compileGrid(bad as AccessGrid, ALPHA, ALL_TYPES), JSON.stringify(bad)).toEqual([]);
    }
    expect(compileGrid(ALL_MAX, '', ALL_TYPES)).toEqual([]);
  });

  it('seulement des capacités nommées, sans règle, portées par Alpha (projet, ou type d’Alpha) ; jamais l’espace, jamais un type sans projet', () => {
    for (const g of [BASE, ALL_VIEW, ALL_MAX, grid({ actions: 'edit', budget: 'validate', temps: 'validate', reunions: 'view', ia: 'edit' })]) {
      const perms = compileGrid(g, ALPHA, ALL_TYPES);
      expect(perms.length).toBeGreaterThan(0);
      for (const p of perms) {
        expect(p.grant.kind, JSON.stringify(p)).toBe('capability');
        expect(p.rule ?? null, JSON.stringify(p)).toBeNull();
        expect(Object.keys(p).sort(), JSON.stringify(p)).toEqual(['grant', 'scope']);
        const scope = p.scope;
        if (scope.kind === 'project') expect(scope.projectId).toBe(ALPHA);
        else if (scope.kind === 'type') expect([scope.projectId, ALL_TYPES.some((t) => t.key === scope.typeKey)], JSON.stringify(p)).toEqual([ALPHA, true]);
        else throw new Error(`portée interdite : ${JSON.stringify(p)}`);
      }
      // Pure et déterministe : aucune entrée en double, même résultat à chaque appel.
      expect(new Set(perms.map((p) => JSON.stringify(p))).size).toBe(perms.length);
      expect(compileGrid(g, ALPHA, ALL_TYPES)).toEqual(perms);
    }
  });

  it('(m6) une méthode non classée n’est accordée par aucune case', () => {
    const fictive: CapabilityRule = { method: 'fictif.lireElement', module: 'fictif', label: 'Fictive', nature: 'read', group: 'items', target: { kind: 'item', param: 'id' }, status: 'precise' };
    const fictiveWrite: CapabilityRule = { ...fictive, method: 'fictif.modifierProjet', nature: 'write', group: 'projects', target: { kind: 'project', param: 'projectId' } };
    expect([...allowed(stateWith(compileGrid(ALL_MAX, ALPHA, ALL_TYPES)), [fictive, fictiveWrite])]).toEqual([]);
    // Témoin : le rôle Modification les accorde (sélecteur de nature), d'où l'exigence de sélecteurs `capability`.
    expect(allowed(stateWith(SHARING_ROLE_PERMISSIONS[SHARING_ROLE_IDS.write]), [fictive, fictiveWrite]).size).toBeGreaterThan(0);
  });

  it('(m3) aucune méthode hors grille, même tout au plus haut ; seules des méthodes classées sont compilées', () => {
    const methods = new Set(compileGrid(ALL_MAX, ALPHA, ALL_TYPES).map((p) => (p.grant as { method: string }).method));
    const outside = [...methods].filter((m) => gridPlaceOf(m, RULES.get(m)!) === 'hors-grille' || gridPlaceOf(m, RULES.get(m)!) === undefined);
    expect(outside).toEqual([]);
    for (const m of ['projects.delete', 'projects.archive', 'projects.migrate', 'access.shareProject', 'people.list', 'resources.person', 'search.run']) expect(methods, m).not.toContain(m);
    // Tout ce qui est classé (hors « hors grille ») est compilé au plus haut, une fois au moins.
    const placed = Object.entries(GRID_CAPABILITY_PLACES).filter(([k]) => k !== 'hors-grille').flatMap(([, l]) => l ?? []);
    expect(placed.filter((m) => !methods.has(m))).toEqual([]);
  });
});

describe('G1a : jamais plus que le partage simple (comparé par `decide`)', () => {
  it('tout sur Voir ⊆ Lecture, capacité par capacité, sur Alpha, ses types, ses éléments, Bêta et l’espace', () => {
    const got = compiled(ALL_VIEW);
    expect(missing(got, READ)).toEqual([]);
    expect(got.size).toBeGreaterThan(0);
  });

  it('tout au plus haut ⊆ Modification ; rien sur Bêta ; rien d’administration', () => {
    const got = compiled(ALL_MAX);
    expect(missing(got, WRITE)).toEqual([]);
    expect([...got].filter((x) => x.includes('@ Bêta') && RULES.get(x.split(' @ ')[0]!)!.status !== 'always')).toEqual([]);
    expect([...got].filter((x) => RULES.get(x.split(' @ ')[0]!)!.nature === 'admin' && RULES.get(x.split(' @ ')[0]!)!.status !== 'always')).toEqual([]);
  });

  it('(m7) les permissions compilées portent leur projet : attribuées sur tout l’espace, elles n’ouvrent rien sur Bêta ni sur l’espace', () => {
    // Grilles resserrées (tout au projet) et non resserrées (type par type).
    for (const g of [ALL_VIEW, ALL_MAX, grid({ actions: 'edit', risques: 'view', reunions: 'view', ia: 'edit' }), grid({ ...ALL_MAX.cells, autres: 'view' })]) {
      const got = allowed(stateWith(compileGrid(g, ALPHA, ALL_TYPES), 'role-essai', 'espace'));
      const outside = [...got].filter((x) => !x.includes('@ Alpha') && RULES.get(x.split(' @ ')[0]!)!.status !== 'always');
      // Seules restent, sur l'espace, les lectures à `anyScope` que Lecture sur Alpha accorde aussi.
      expect(outside.filter((x) => !x.endsWith('@ espace') || !READ.has(x))).toEqual([]);
      expect(missing(got, g === ALL_VIEW ? READ : WRITE)).toEqual([]);
      expect(got.size).toBeGreaterThan(0);
    }
  });

  it('chaque grille d’une ligne au plus haut reste ⊆ Modification, et ⊆ Lecture tant qu’elle est sur Voir', () => {
    for (const line of ACCESS_GRID_LINES) {
      const top = grid(line.key === 'enregistrements' ? { reunions: 'validate', enregistrements: line.max } : { [line.key]: line.max });
      expect(missing(compiled(top), WRITE), line.key).toEqual([]);
      const view = grid(line.key === 'enregistrements' ? { reunions: 'view', enregistrements: 'view' } : { [line.key]: 'view' });
      expect(missing(compiled(view), READ), line.key).toEqual([]);
    }
  });
});

describe('G1a : chaque niveau compile le précédent', () => {
  const chain = (line: (typeof ACCESS_GRID_LINES)[number]) => ACCESS_LEVELS.filter((l) => accessLevelAtLeast(l, line.min) && accessLevelAtLeast(line.max, l));
  for (const [name, base] of [
    ['grille vide', {}],
    ['tout sur Voir', ALL_VIEW.cells],
  ] as const) {
    it(`ligne par ligne, depuis « ${name} »`, () => {
      for (const line of ACCESS_GRID_LINES) {
        const levels = chain(line);
        for (let i = 1; i < levels.length; i++) {
          const cells = (level: AccessLevel): AccessGrid['cells'] => ({ ...base, ...(line.key === 'enregistrements' ? { reunions: 'validate' } : {}), [line.key]: level });
          if (!accessLevelAtLeast(levels[i - 1]!, (base as AccessGrid['cells'])[line.key] ?? line.min)) continue;
          const low = compiled(grid(cells(levels[i - 1]!)));
          const high = compiled(grid(cells(levels[i]!)));
          expect(missing(low, high), `${line.key} : ${levels[i - 1]} → ${levels[i]}`).toEqual([]);
          expect(high.size, `${line.key} : ${levels[i]} ajoute quelque chose`).toBeGreaterThan(low.size);
        }
      }
    });
  }
});

describe('G1a : familles E, L, K, lignes de module, resserrement', () => {
  const perms = (g: AccessGrid, types: readonly TypeDef[] = ALL_TYPES) => compileGrid(g, ALPHA, types).map((p) => `${(p.grant as { method: string }).method} @ ${p.scope.kind === 'type' ? p.scope.typeKey : 'projet'}`);

  it('famille E type par type : Paul voit les actions, modifie les risques, valide les décisions', () => {
    const got = compiled(grid({ actions: 'view', risques: 'edit', decisions: 'validate' }));
    expect(got.has('items.get @ Alpha/action/élément')).toBe(true);
    expect(got.has('items.update @ Alpha/action/élément')).toBe(false);
    expect(got.has('items.update @ Alpha/risque/élément')).toBe(true);
    expect(got.has('proposals.accept @ Alpha/risque/élément')).toBe(false);
    expect(got.has('proposals.accept @ Alpha/decision/élément')).toBe(true);
    expect(got.has('items.get @ Alpha/cout/élément')).toBe(false);
    expect(got.has('items.get @ Alpha/note/élément')).toBe(false);
    expect(got.has('items.get @ Bêta/action/élément')).toBe(false);
    // Cible sans type : jamais par une case d'élément tant que les dix lignes ne sont pas au même niveau au moins.
    expect(got.has('board.get @ Alpha')).toBe(false);
    expect(got.has('comment.edit @ Alpha/entité sans type')).toBe(false);
  });

  it('(m2) liens (K) seulement si les dix lignes d’éléments sont au moins sur Modifier, que la méthode leur donne un type ou non', () => {
    const allEdit = Object.fromEntries(GRID_ELEMENT_LINES.map((l) => [l, 'edit'])) as AccessGrid['cells'];
    expect(perms(grid(allEdit))).toEqual(expect.arrayContaining(['links.create @ projet', 'links.update @ projet', 'links.delete @ projet']));
    for (const line of GRID_ELEMENT_LINES) {
      const g = grid({ ...ALL_MAX.cells, [line]: 'view' });
      expect(perms(g).filter((x) => x.startsWith('links.') && !x.startsWith('links.list')), line).toEqual([]);
      expect([...compiled(g)].filter((x) => /^links\.(create|update|delete) /.test(x)), line).toEqual([]);
    }
    // Méthode sans type de risque : la ligne « risques » compte quand même (une case absente vaut Aucun).
    const withoutRisk = ALL_TYPES.filter((t) => t.key !== 'risque');
    expect(perms(grid({ ...allEdit, risques: 'none' }), withoutRisk).filter((x) => x.startsWith('links.create'))).toEqual([]);
  });

  it('listes (L) dès qu’un type de la méthode est sur une ligne au moins sur Voir', () => {
    expect(perms(grid({ actions: 'view' })).filter((x) => x.endsWith('.list @ projet') && /^(items|links|proposals)\./.test(x))).toEqual(['items.list @ projet', 'links.list @ projet', 'proposals.list @ projet']);
    expect(perms(grid({ risques: 'view' }), [{ key: 'action', traits: ['action'] }]).filter((x) => /^(items|links|proposals)\.list/.test(x))).toEqual([]);
    expect(perms(BASE).filter((x) => /^(items|links|proposals)\.list/.test(x))).toEqual([]);
  });

  it('resserrement : les dix lignes au même niveau, la famille E est compilée une fois sur le projet', () => {
    for (const level of ['view', 'edit', 'validate'] as const) {
      const g = grid(Object.fromEntries(GRID_ELEMENT_LINES.map((l) => [l, level])) as AccessGrid['cells']);
      const got = perms(g);
      expect(got, level).toContain('items.get @ projet');
      expect(got.filter((x) => x.startsWith('items.get @') && !x.endsWith('projet')), level).toEqual([]);
      expect(compiled(g).has('board.get @ Alpha'), level).toBe(true);
      expect(compiled(g).has('comment.edit @ Alpha/entité sans type'), level).toBe(level !== 'view');
    }
  });

  it('(m5) pas de resserrement d’un niveau dès qu’une ligne d’éléments est plus bas', () => {
    for (const line of GRID_ELEMENT_LINES) {
      const g = grid({ ...Object.fromEntries(GRID_ELEMENT_LINES.map((l) => [l, 'edit'])), [line]: 'view' } as AccessGrid['cells']);
      const got = perms(g);
      expect(got.filter((x) => /^(items\.update|board\.moveCards|comment\.edit) @ projet$/.test(x)), line).toEqual([]);
      const type = ALL_TYPES.find((t) => (line === 'autres' ? t.traits.length === 0 : t.key === { phases: 'jalon', actions: 'action', decisions: 'decision', risques: 'risque', changements: 'changement', livrables: 'livrable', budget: 'cout', reunions: 'reunion', documents: 'document' }[line]))!;
      expect(compiled(g).has(`items.update @ Alpha/${type.key}/élément`), line).toBe(false);
      expect(compiled(g).has(`items.get @ Alpha/${type.key}/élément`), line).toBe(true);
      // Les lectures restent resserrées (toutes les lignes sont au moins sur Voir).
      expect(got, line).toContain('items.get @ projet');
    }
  });

  it('ligne de module : capacité nommée sur le projet ; ligne d’éléments sans type dans la méthode : rien', () => {
    expect(perms(grid({ risques: 'view' }))).toEqual(expect.arrayContaining(['risks.register @ projet', 'items.get @ risque']));
    expect(perms(grid({ risques: 'view' }), [{ key: 'action', traits: ['action'] }]).filter((x) => x.startsWith('risks.') || x.startsWith('items.get'))).toEqual([]);
    expect(perms(grid({ temps: 'validate' }))).toEqual(expect.arrayContaining(['timesheets.approve @ projet', 'timesheets.setFor @ projet', 'finance.workload @ projet']));
    expect(perms(grid({ temps: 'edit' })).filter((x) => x.startsWith('timesheets.approve'))).toEqual([]);
    // Réunions sur Voir : `meetings.get` seulement sur les types de réunion (cible d'élément), `meetings.list` sur le projet.
    expect(perms(grid({ reunions: 'view' })).filter((x) => x.startsWith('meetings.get') || x.startsWith('meetings.list'))).toEqual(['meetings.get @ reunion', 'meetings.list @ projet']);
    // Capacité d'une ligne de module à cible d'élément : seulement sur les types que la grille ouvre (écriture : au moins Modifier).
    expect(perms(grid({ ia: 'edit', actions: 'edit', risques: 'view' })).filter((x) => x.startsWith('assistantFill.'))).toEqual([
      'assistantFill.fill @ action',
      'assistantFill.marks @ projet',
      'assistantFill.preview @ action',
      'assistantFill.preview @ risque',
      'assistantFill.undo @ action',
    ]);
    // La fiche du projet est toujours lue ; le socle aussi.
    expect(perms(BASE)).toEqual(expect.arrayContaining(['projects.get @ projet', 'projects.list @ projet', 'methods.list @ projet']));
    expect(compiled(BASE).has('projects.list @ espace')).toBe(true);
    expect(compiled(BASE).has('projects.update @ Alpha')).toBe(false);
  });
});
