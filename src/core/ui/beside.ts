/**
 * Fenêtre « à côté » (D-1393) : un second projet, en lecture, à côté du premier. Ce module dit ce qu'elle a le droit de demander à la partie
 * locale : une liste fermée de lectures. Tout le reste est refusé par le processus principal, quoi que l'écran propose. Une rubrique nouvelle
 * dont la lecture manque ici y montre un refus en clair, jamais une écriture.
 */
export const BESIDE_REFUSAL = 'Cette fenêtre sert à regarder. Pour changer quelque chose, ouvrez le projet dans la fenêtre principale.';

/**
 * Ni fichier écrit, ni dossier ou adresse ouverts, ni service en ligne, ni secret, ni réglage du poste. La copie de secours d'une réunion n'y est pas : c'est
 * la saisie en cours de la fenêtre principale, et la lire peut la retirer.
 */
export const BESIDE_METHODS: ReadonlySet<string> = new Set(
  Object.entries({
    app: 'info startup',
    workspace: 'current',
    profile: 'get',
    people: 'list openProfiles',
    ui: 'getPreferences waitingDrafts',
    projects: 'get list columnValues resolutions spaces closureOverview migrations',
    items: 'get list listTransitions availableTransitions unreadable',
    links: 'list',
    label: 'get',
    history: 'list',
    baselines: 'list compare',
    phases: 'overview',
    proposals: 'list',
    methods: 'get list',
    planning: 'workdays',
    workcal: 'get people',
    board: 'get getArchive getDone getTemplates getLook getFlow getImages',
    boardmodel: 'list',
    rule: 'list listFired',
    flow: 'list',
    automation: 'list',
    checklist: 'counts list',
    comment: 'counts list',
    cardfile: 'counts image list',
    decisions: 'register',
    risks: 'config register trend',
    finance: 'budget config earnedValue workload',
    procurement: 'config summary',
    suppliers: 'changes list',
    resources: 'project capacities leftovers person',
    timesheets: 'reviewSettings summary week',
    meetings: 'config get list hours names preparation followUps minutesSource privateNotes slideDeck getGuestCopy',
    documents:
      'list get getFolder getCharter listDiagrams listTemplates getTemplate readDiagram readNative viewVersion liveData citing sources commons shelves divergences opened search versionChanges converterStatus',
    docReview: 'list pending',
    report: 'followPage get latest list',
    analysis: 'get list',
    runsheet: 'list upcoming',
    bookings: 'list conflicts things',
    study: 'list',
    survey: 'get list results responses',
    form: 'list',
    followups: 'projects',
    communications: 'list listTemplates',
    mailsend: 'phrase',
    // Noms et réglages des envois et des services d'IA, sans leurs clés : les écrans s'en servent pour dire ce qu'ils proposent.
    connectors: 'channels list syncs mailAccounts mailSends m365Accounts m365Sends',
    providers: 'list localEngine',
    imports: 'get list',
    projectfile: 'relays',
    shell: 'getShortcutSettings',
    portfolio: 'dependencies projectCharts projectChartRows releaseAlerts sharing targets',
    recordings: 'list captures cutCaptures settings transcript transcriptionProgress measures meeting',
    team: 'overview project presence review',
    trash: 'filesLeft list',
    extensions: 'origins',
    worktemplate: 'list',
    reminder: 'list',
    myday: 'get',
  }).flatMap(([module, names]) => names.split(' ').map((n) => `${module}.${n}`)),
);

/** Deux fenêtres côte à côte, chacune sur une moitié de l'écran ; `null` : l'écran est trop étroit pour deux. */
export const BESIDE_MIN = { width: 640, height: 480 } as const;
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export function sideBySide(area: Rect): { main: Rect; beside: Rect } | null {
  if (area.width < 2 * BESIDE_MIN.width) return null;
  const half = Math.floor(area.width / 2);
  return { main: { ...area, width: half }, beside: { ...area, x: area.x + half, width: area.width - half } };
}
/** Rangée comme on l'avait laissée ? Un système peut poser une fenêtre à quelques points près. */
export const stillAt = (a: Rect, b: Rect): boolean => (['x', 'y', 'width', 'height'] as const).every((k) => Math.abs(a[k] - b[k]) <= 24);
