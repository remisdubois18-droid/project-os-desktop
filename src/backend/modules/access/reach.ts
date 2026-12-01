/**
 * Ce qu'un poste reçoit d'un projet pour le compte qui le synchronise (R-48 ; type `ProjectReach` figé au lot L0,
 * calcul arbitré par REP-20261008-1700-K-L3, point 1 — dossier §L3.3) :
 *
 * - `entire` : « Lire un projet » (`projects.get`) accordé par une permission **sans règle** de portée « espace » ou
 *   « projet » couvrant le projet — même patron que `readsProjectDependencies` dans `service.ts` ; le poste reçoit le
 *   projet entier ;
 * - `partial` : sinon, une lecture couvrant une partie du projet — portée « type » ou « objet » dans le projet (même
 *   examen que `readsWithin`), ou lecture **à règle** de portée « espace » ou « projet » couvrant — le poste reçoit
 *   les copies des seuls éléments lisibles, **en lecture seule** (Q-10 (ii), Q-11 : les écritures détenues ne servent
 *   pas d'un poste à l'autre) ;
 * - `guest` : sinon, le compte est **invité** à au moins une réunion du projet — le poste reçoit les copies de ces
 *   réunions ; le verdict passe par le port `guestsOf` du module des réunions (fourni au lot L4 seulement) : port
 *   absent ou vide partout → jamais `guest` (comportement assumé avant L4, arbitrage point 1) ;
 * - `none` : sinon — le poste ne reçoit rien du projet. Un compte en écriture seule, sans aucune lecture, reçoit
 *   `none` (cohérent avec « aucun projet dans la liste »).
 *
 * Accès personnalisé (grille fine, G1b-1 ; conception `grille-droits-2026-11-27.md` § 3.6 ; décisions (d) et Q1 de D-274) :
 * la fiche du projet est toujours lue par un accès personnalisé ; la règle `entire` ci-dessus remettrait donc tout le projet,
 * sujets sur Aucun compris. Les permissions venues d'une grille (`gridGrants`) ne comptent **pas** pour `entire` ni pour la
 * règle `partial` ci-dessus. Pour ce compte et ce projet, une grille comprise et compilée donne `entire` seulement si les
 * **seize** sujets sont au moins sur Voir ; sinon `partial` (copies en lecture seule). Une grille incomprise, ou qui ne
 * compile rien (méthode du projet illisible), ne donne rien. Les autres attributions du compte gardent la règle ci-dessus.
 *
 * Calcul pur et déterministe, sans accès aux données : l'appelant fournit l'état d'accès, le catalogue et les
 * recherches. Partagé tel quel entre le poste et le point (ADR-K11 v4 §A.1 : une seule décision des deux côtés).
 * Le module `access` ne lit jamais les tables `meeting_*` : l'invitation passe par le port, réunion par réunion
 * (les réunions d'un projet sont ses objets des types à trait « réunion » — énumérées par le service).
 */
import { ACCESS_GRID_LINES, accessGridLevel, accessLevelAtLeast, type AccessAccount, type CapabilitySelector, type ProjectReach } from '../../../core/contracts/api/access';
import { gridOfAssignment, heldPermissions, selectorCovers, type AccessState, type CallTarget, type CapabilityRule, type EffectiveScope } from '../../../core/access';

/** Entrées du calcul de réception : données pures et recherches fournies par l'appelant (session du poste ou point). */
export interface ProjectReachInput {
  /** État d'accès de l'espace (comptes, rôles, attributions). */
  state: AccessState;
  /** Compte qui synchronise ; `null` ou inactif → `none` (rien n'est remis). */
  account: AccessAccount | null;
  projectId: string;
  /** Catalogue des capacités (règles déduites de toutes les méthodes, RC-03). */
  rules: ReadonlyMap<string, CapabilityRule>;
  /** Projet d'un objet du noyau (table `items`), `null`/`undefined` si inconnu — pour les portées « objet ». */
  itemProject: (objectId: string) => string | null | undefined;
  /**
   * Objets du projet portant le trait « réunion » (méthode du projet), sondés par `guestsOf` pour `guest`. Ne les
   * fournir que si le port existe (avant L4 : inutile — jamais `guest`).
   */
  meetingIds?: readonly string[];
  /**
   * Port des invités relié à la session (`MeetingGuestPorts.guestsOf`, lot L4) : comptes invités de l'objet (réunion,
   * objet produit, pièce jointe). Absent → jamais `guest`.
   */
  guestsOf?: ((objectId: string) => readonly string[]) | null;
}

/** Vrai si la portée effective couvre tout le projet (espace entier, ou ce projet). */
function coversProject(scope: EffectiveScope, projectId: string): boolean {
  return scope.kind === 'workspace' || (scope.kind === 'project' && scope.projectId === projectId);
}

export function projectReach(input: ProjectReachInput): ProjectReach {
  const { state, account, projectId, rules, itemProject, meetingIds = [], guestsOf } = input;
  if (!account || !account.active) return 'none';
  // Les permissions d'une grille sont mises à part : elles ne valent ni pour (a), ni pour (b).
  const held = heldPermissions({ ...state, gridGrants: undefined }, account.id);
  // Grilles de ce compte sur ce projet : comprises (`gridOfAssignment`) et compilées (une entrée `gridGrants`).
  const compiled = new Set((state.gridGrants ?? []).filter((g) => g.accountId === account.id && g.projectId === projectId).map((g) => g.assignmentId));
  const grids = state.assignments
    .filter((a) => a.accountId === account.id && compiled.has(a.id))
    .map((a) => gridOfAssignment(a))
    .filter((g) => g !== null && g.projectId === projectId)
    .map((g) => g!.grid);
  const reads = [...rules.values()].filter((r) => r.status !== 'always' && r.nature === 'read');
  const grantsRead = (grant: CapabilitySelector) => reads.some((r) => selectorCovers(grant, r));

  // (a) projet entier : « Lire un projet » par une permission sans règle de portée couvrante (espace ou ce projet).
  const projectsGet = rules.get('projects.get');
  if (projectsGet && held.some((h) => h.rule === null && coversProject(h.scope, projectId) && selectorCovers(h.grant, projectsGet))) {
    return 'entire';
  }
  // (a bis) accès personnalisé : projet entier seulement si les seize sujets sont au moins sur Voir (§ 3.6, à la lettre).
  if (grids.some((grid) => ACCESS_GRID_LINES.every((line) => accessLevelAtLeast(accessGridLevel(grid, line.key), 'view')))) return 'entire';

  // (b) partie lisible : permission de lecture de portée « type » ou « objet » dans le projet (ruled ou non — même
  // examen que `readsWithin`), ou permission de lecture à règle couvrant le projet. À la lettre de l'arbitrage : une
  // lecture sans règle de portée couvrante qui ne vise pas « Lire un projet » n'ouvre pas `partial` (cas rare, à
  // signaler à la coordination s'il se présente).
  const partial = held.some((h) => {
    if (!grantsRead(h.grant)) return false;
    switch (h.scope.kind) {
      case 'workspace':
      case 'project':
        return h.rule !== null && coversProject(h.scope, projectId);
      case 'type':
        return !h.scope.projectId || h.scope.projectId === projectId;
      case 'object':
        return (h.scope.projectId ?? itemProject(h.scope.objectId)) === projectId;
    }
  });
  // (b bis) accès personnalisé dont un sujet au moins est sur Aucun : la partie lisible, en lecture seule.
  if (partial || grids.length > 0) return 'partial';

  // (c) invité : le port `guestsOf` (lot L4) nomme le compte pour au moins une réunion du projet.
  if (guestsOf) {
    for (const meetingId of meetingIds) {
      if (guestsOf(meetingId).includes(account.id)) return 'guest';
    }
  }

  // (d) rien.
  return 'none';
}

/**
 * Lectures qu'un invité peut recevoir par permission dérivée (liste positive, CTRL nº8, MC103-1 ; resserrée à
 * la contre-revue) : seules les lectures rendant **l'objet lui-même** — l'objet `items` (la réunion, l'objet
 * qu'elle a produit) et le document quand la production en est un. Exclues :
 * - les lectures `meetings.*` internes : `meetings.get` joint les identifiants de comptes des participants, les
 *   `itemId` et titres réels des objets liés, l'`absolutePath` des pièces jointes ; `meetings.preparation` rend
 *   le dossier de préparation de tout le projet ; `meetings.checkProposal` rend les titres d'objets voisins ;
 * - `history.list` : les événements de la réunion portent `actor_id`/`accountId`, les `itemId` et titres réels
 *   des objets liés, noms et empreintes des pièces — la neutralisation du document invité serait contournée ;
 * - `documents.divergences` : résout les objets courants du projet désignés par le document (même famille que
 *   le dossier de préparation) ;
 * - `shell.openPath` : le chemin `files/recordings/<réunion>/…` résout la réunion — un invité y ouvrirait les
 *   fichiers audio en contournant les lectures `recordings.*` (accords R-31) ; la remise des pièces jointes
 *   aux invités n'est pas construite, rien n'est perdu côté poste invité.
 * - `meetings.slideDeck` : dérive le PDF d'une pièce jointe ; un invité n'ouvre pas les pièces (`shell.openPath`),
 *   il ne peut donc pas les dériver (D-42, SCR-E5b).
 * La surface invité de la réunion est la copie reçue (`meetings.listInvited`/`meetings.getGuestCopy`, capacités
 * `always`) — les lectures listées rendent l'objet lui-même, borné à la surface arbitrée (« la réunion
 * elle-même », REP-20261004-2330 §17). Une variante masquée de `meetings.get` est un travail ultérieur possible.
 */
export const GUEST_READ_METHODS: ReadonlySet<string> = new Set([
  'items.get',
  'items.availableTransitions',
  'documents.get',
  'documents.pathToOpen',
  'documents.exportPdf',
  'documents.previewPdf',
  'documents.previewFile',
]);

/**
 * Permission dérivée « invité » (R-48, ADR-K11 (b) ; arbitrage REP-20261008-1700-K-L3, point 4) : une capacité de
 * **lecture** de la liste `GUEST_READ_METHODS` dont la cible est un objet dont le compte est invité (réunion,
 * objet qu'elle a produit, pièce jointe) est accordée — portée « objet », lecture seule, sans rôle ni
 * attribution enregistrés. La décision est celle du port des réunions (lot L4) ; `access` ne lit jamais les
 * tables `meeting_*`.
 *
 * Jamais accordée : compte absent ou désactivé ; capacité d'écriture ou d'administration ; méthode hors liste ;
 * appel dont la cible n'est pas un objet (projet, espace — un invité ne lit jamais le projet) ; objet dont le
 * compte n'est pas invité.
 */
export function guestReadGranted(input: {
  account: { id: string; active: boolean } | null;
  method: string;
  rule: CapabilityRule;
  target: CallTarget;
  guestsOf: (objectId: string) => readonly string[];
}): boolean {
  const { account, method, rule, target, guestsOf } = input;
  if (!account || !account.active || rule.nature !== 'read' || !target.objectId) return false;
  if (!GUEST_READ_METHODS.has(method)) return false;
  return guestsOf(target.objectId).includes(account.id);
}

/**
 * Lectures de la surface des copies partielles (lot L5-3b, REP-20261009-1330 §2 — liste positive, même discipline
 * que `GUEST_READ_METHODS`) : seules les lectures rendant la copie elle-même — le projet et les objets copiés,
 * les transitions affichées (un objet en copie n'en a pas de calculables : liste vide) — et les listes qui s'y
 * bornent (`items.list` du projet copié, `links.list` et `history.list` filtrées ensuite par `filterResult`,
 * même règle que le filtrage existant). Jamais une écriture, jamais une méthode hors liste.
 */
export const COPY_READ_METHODS: ReadonlySet<string> = new Set([
  'projects.get',
  'projects.list',
  'items.get',
  'items.list',
  'items.availableTransitions',
  'links.list',
  'history.list',
]);

/**
 * Permission dérivée « copie partielle » (lot L5-3b ; Q-10 (ii), Q-11) : une capacité de **lecture** de
 * `COPY_READ_METHODS` dont la cible est **absente des tables réelles** (`unresolved` — jamais une cible résolue :
 * le réel prime, la décision ordinaire a déjà tranché) mais détenue en copie partielle par ce poste est accordée —
 * la copie reçue est l'autorisation (même principe que l'invité, L4/L5-5). Une cible d'espace (`projects.list`,
 * `history.list` sans paramètre) est accordée dès qu'un projet est détenu en copie : le filtrage du résultat borne
 * le rendu aux copies détenues.
 *
 * Jamais accordée : compte absent ou désactivé ; capacité d'écriture ou d'administration ; méthode hors liste ;
 * cible résolue dans les tables réelles (projet ou objet présent — `unresolved` absent) ; identifiant absent et
 * non détenu en copie.
 */
export function copyReadGranted(input: {
  account: { id: string; active: boolean } | null;
  method: string;
  rule: CapabilityRule;
  target: CallTarget;
  /** Présence en copie partielle, relevée par le port `stationCopies` du poste (session reliée par l'appelant). */
  held: {
    /** Projet détenu en copie (document `project` reçu). */
    project(projectId: string): boolean;
    /** Objet détenu en copie (document `item` reçu). */
    item(itemId: string): boolean;
    /** Nombre d'objets détenus en copie d'un projet donné (documents `item` dont `projectId` le vise). */
    itemsOf(projectId: string): number;
    /** Nombre de projets détenus en copie (documents `project`). */
    projects(): number;
  };
}): boolean {
  const { account, method, rule, target, held } = input;
  if (!account || !account.active || rule.nature !== 'read' || !COPY_READ_METHODS.has(method)) return false;
  if (target.unresolved) {
    // Identifiant fourni mais absent des tables réelles : la **cible demandée** doit être détenue — jamais
    // accordé « parce que le projet a une copie » (Q-11) :
    // - cible objet (`items.get`, `items.availableTransitions`, `history.list` d'entité) : l'objet copié, ou le
    //   projet copié quand l'identifiant en est un (une entité peut être un projet — sinon NOT_FOUND, rien de servi) ;
    // - cible projet (`projects.get`, `items.list`/`links.list`/`history.list` qui le visent) : le document `project`
    //   détenu ; pour les listes, des objets copiés du projet valent aussi (servis avec lui, retirés avec lui —
    //   borne le cas d'une mémoire incomplète).
    if (target.objectId) return held.item(target.unresolved) || held.project(target.unresolved);
    if (method === 'projects.get') return held.project(target.unresolved);
    return held.project(target.unresolved) || held.itemsOf(target.unresolved) > 0;
  }
  if (target.projectId === null && !target.objectId) return held.projects() > 0;
  return false;
}
