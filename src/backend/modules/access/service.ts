/**
 * Service du module « access » (chantier K, UC-36) : mode d'équipe, comptes, rôles, attributions, compte choisi sur le
 * poste, décision d'accès et audit. Toute écriture passe par `tx()` et `record()` (historique en ajout seul) ; chaque
 * refus est tracé (`access.denied`). Aucun secret ni empreinte d'authentification n'est stocké dans l'espace.
 *
 * CH-96 (SEC-B-15) : un compte peut être protégé par un **code local** — seule une empreinte scrypt est conservée
 * dans le coffre du poste (`SecretStore`, clé `access/pin.<id du compte>`), jamais dans l'espace ni dans une donnée
 * répliquée. Le choix d'un compte protégé exige le code ; la politique du poste `require_code` (table propre au
 * poste `access_station_settings`) invite à en définir un pour tout compte qui n'en a pas.
 * La présence d’une protection est marquée sans secret dans `access_station_settings`, indépendamment du
 * coffre actif : un coffre vide ne rend pas le compte libre. Un code oublié se
 * retire par un compte détenant « Modifier ou désactiver un compte » (tracé) ; aucun passe n'existe.
 *
 * Limite écrite : sans point de synchronisation (lot C3), le contrôle est local ; il ne protège pas contre une
 * personne qui accède directement aux fichiers de l'espace. Le code ne protège que l'usage dans l'application.
 */
import { API_MODULE_PARAMS } from '../../../core/contracts/api';
import type {
  AccessAccount,
  AccessAssignment,
  AccessPermission,
  AccessRole,
  AccessStatus,
  AssignmentScope,
  EffectivePermissions,
  ProjectReach,
  ProjectReachEntry,
} from '../../../core/contracts/api/access';
import type { Actor, FieldValues, ProjectSummary } from '../../../core/contracts/entities';
import type { DependencyOverview } from '../../../core/contracts/api/portfolio';
import type { MeetingDetail, MeetingProposal, Preparation, ProposalAlert } from '../../../core/contracts/api/meetings';
import type { Divergence, DivergenceReport } from '../../../core/contracts/api/documents';
import type { FieldDef, MethodDefinition } from '../../../core/contracts/method';
import { parseColumn, parseSource } from '../../../core/documents/sources';
import { findType, stateCategory, typesWithTrait } from '../../../core/domain/method-model';
import { PosError, type Issue } from '../../../core/contracts/errors';
import {
  ACCESS_GROUPS,
  MANAGE_CAPABILITY,
  WORKSPACE_TARGET,
  buildRules,
  decide,
  decideServiceWrite,
  effectiveCapability,
  findPreset,
  permissionText,
  resolveCallTarget,
  resolveTarget,
  paramAt,
  asGranted,
  canDelegate,
  heldPermissions,
  scopeCovers,
  selectorCovers,
  ME,
  maskDependencyOverview,
  grantsFor,
  type GrantedPermission,
  scopeText,
  type AccessState,
  type CallTarget,
  type CapabilityRule,
  type ProjectNames,
  type TargetLookup,
} from '../../../core/access';
import type { WorkspaceSession } from '../../workspace/session';
import type { SecretStore } from '../../app/secrets';
import type { BackendModule, MeetingGuestPorts, ServiceWriteDecision, ServiceWriteInput, StationCopiesPorts } from '../types';
import { relativeWithin } from '../../util/paths';
import { copyReadGranted, guestReadGranted, projectReach } from './reach';
import { makePinVerifier, verifyPin } from './pin';

/** Règles de toutes les méthodes connues (catalogue déduit, RC-03), calculées une fois. */
export const ACCESS_RULES: Map<string, CapabilityRule> = buildRules(API_MODULE_PARAMS);

export const LIMIT_NOTICE =
  'Contrôle local : il guide chaque membre et trace les refus, mais il ne protège pas contre une personne qui accède directement aux fichiers de l’espace. Un compte peut être protégé par un code local, conservé comme empreinte dans le coffre du poste (jamais dans l’espace) : choisir ce compte exige alors le code. La protection reste marquée sur ce poste même si le coffre est remplacé ou vidé ; un compte sans code reste choisissable sans preuve. Avec un point de synchronisation, chaque opération envoyée est revalidée par le point pour le compte de son jeton (jeton par compte) ; sans point, le contrôle reste local.';

/** Règles et limites à lire avec l'aperçu des permissions (relance 1 : élévation, K-4, K-5, fichiers). */
export const ACCESS_NOTICES: string[] = [
  'Pas d’élévation de privilèges : un compte n’accorde, ne modifie ou ne retire (rôles, attributions, activation d’un compte) que des permissions qu’il détient lui-même, sur la même portée ou une portée plus étroite ; « toutes les capacités », donc un rôle administrateur, ne s’accorde que par un compte qui les détient sur tout l’espace ; le retour au mode individuel aussi, ainsi que le renommage d’un compte qui détient une règle « @moi » ou vers un nom déjà utilisé comme valeur d’un objet. Au moins un compte actif garde toujours « toutes les capacités » sur tout l’espace.',
  'Limites de la délégation : une règle « @moi » accordée à un autre compte s’applique aux objets de ce compte ; un groupe ou une nature est contrôlé sur le catalogue du jour (une méthode précisée plus tard dans ce groupe sera accordée par le rôle).',
  'Écritures indirectes : pour un connecteur, un import, une extension ou un assistant, la permission de l’opération globale est exigée, puis chaque objet écrit par le noyau est contrôlé pour le compte qui a configuré ou lancé l’opération (écart EC-44, mission 3). Limite : un module qui écrit sans passer par ce contrôle y échappe (mécanisme coopératif) ; les définitions de l’espace (méthodes) n’y passent pas. Reporter un écart d’un document dans la fiche du projet ou dans un objet exige de pouvoir les lire et les modifier ; reprendre un objet dans l’ordre du jour d’une réunion exige de pouvoir le lire.',
  'Listes filtrées : projets (lisibles ; ou, avec une lecture limitée à un type ou à un objet, s’ils contiennent au moins un élément lisible — le compte n’en reçoit alors qu’un résumé réduit : nom, méthode, statut et nombre des seuls éléments qu’il lit, sans description, fiche, code, auteurs ni dates), historique (événements des projets lisibles ; hors projet, lecture de tout l’espace), cibles de dépendance (projets lisibles), préparation, détail et alertes de doublons d’une réunion (objets lus seulement ; comptes rendus, notes et ordre du jour restent le contenu de la réunion), écarts d’un document (un emplacement de la fiche ou d’un objet non lu n’est ni comparé ni présenté, ce que le rapport dit). Dépendances (onglet et graphe exporté) : un objet n’y est nommé que si le compte peut lire cet objet, ou son projet, ou a « Lire les dépendances » attribué sans condition sur ce projet précisément ; sinon il est présenté comme « élément d’un projet non accessible », dans l’onglet d’un projet comme dans le portefeuille entier (une permission sur tout l’espace ou sous condition ne suffit pas). Non filtrées : les définitions de l’espace (méthodes, modèles de documents, exemples de configuration des réunions, origine des contributions d’extension), visibles avec une lecture sur n’importe quelle portée.',
  'Fichiers (ouvrir, montrer dans le dossier, examiner, fichier source copié par une pièce jointe, un import, une nouvelle version ou un connecteur) : chemin réel dans le dossier de l’espace (règle commune) ; portée du projet de l’élément dont l’identifiant figure dans le chemin ; un modèle de document connu de l’historique est accordé par une lecture sur n’importe quelle portée ; un autre fichier de l’espace sans élément connu (base…) exige une lecture sur tout l’espace ; un fichier source copié doit être couvert par une lecture de l’élément dont il dépend ; un fichier hors de l’espace ne s’ouvre pas, mais peut être examiné ou copié. Un refus ne nomme pas un projet absent de la liste des projets du compte. Limite : un chemin réseau vers le poste lui-même (\\\\localhost\\C$\\…) ou un lecteur substitué est vu hors de l’espace ; sous macOS, la casse n’est pas ignorée.',
  'Liste des projets et refus : un compte voit un projet dans sa liste s’il peut « Lire un projet », ou lire au moins un élément de ce projet par une lecture limitée à un type ou à un objet (résumé réduit) ; un refus ne nomme que les projets de cette liste. Un compte en écriture seule, ou qui lit un projet sous une règle « @moi », peut donc lire ou écrire dans un projet absent de sa liste : ses refus y disent « (projet non visible) ». Les conséquences pour le compte affiché sont indiquées au-dessus de l’aperçu.',
  'Enregistrements et extraction des actions : une permission limitée à une réunion (objet) ou au type « réunion » couvre ses enregistrements et transcriptions, et donc leur transcription ; préparer ou lancer l’extraction des actions par un assistant demande « Préparer » ou « Envoyer une demande à un assistant » sur le projet, parce qu’elle crée des propositions dans le projet.',
  LIMIT_NOTICE,
];

/** Délai pendant lequel un refus identique n'est pas réinscrit (le suivant indique le nombre de répétitions). */
const DENIAL_REPEAT_MS = 60_000;

/** Libellé d'un projet absent de la liste des projets du compte, dans un refus ou un aperçu (R3-K-4, M2R1-K-1). */
const MASKED_PROJECT = '(projet non visible)';

/**
 * Noms non résolus (chantier `acces-resume-projet`, second tour — charge) : pour une décision dont seul le sens
 * (`allowed`) sert. `grantsFor` calcule le texte de la portée de chaque attribution, même quand l'appel est accordé ;
 * résoudre alors le nom masqué (`listsProject`) coûterait un examen du projet à chaque appel. Le message d'un accord
 * n'est jamais montré ; celui d'un refus est recalculé avec les noms masqués. Jamais un nom réel : un message
 * calculé ainsi ne révélerait rien s'il était un jour montré.
 */
const UNRESOLVED_NAMES: ProjectNames = () => MASKED_PROJECT;

/*
 * Écarts d'un document lus sans toutes les données de référence (chantier `fuites-preparation-divergences`, troisième
 * tour) : un emplacement que le compte ne peut pas comparer n'est **pas présenté du tout** — ni sa valeur, ni la nature
 * de l'écart, ni sa présence. Le module ne rend une ligne que si une valeur diffère : garder la nature ou l'absence de
 * ligne en masquant la valeur dirait encore la valeur actuelle (pas de ligne : elle égale celle du document ; un
 * rédacteur du document pourrait l'essayer). La comparaison est alors dite partielle, avec les emplacements non comparés
 * (l'écran n'affirme jamais « aucun écart ») ; la mention ne dépend que des permissions du compte, jamais des données.
 */
const partialComparison = (readsProject: boolean): string =>
  `Comparaison partielle : ce compte ne lit pas toutes les données de référence de ce document. Ne sont ni comparés ni présentés : ${
    readsProject ? '' : 'les emplacements liés à la fiche du projet (champs, nom, code, description, méthode), '
  }les lignes de liste des éléments qu’il ne lit pas, et les emplacements dont la valeur actuelle désigne un élément qu’il ne lit pas. L’absence d’écart ne peut donc pas être affirmée.`;

/** Ligne d'objet relue par lots pour un filtrage (`itemReader`) : mêmes colonnes que `lookup.item`. */
interface ReaderItemRow {
  id: string;
  project_id: string;
  type_key: string;
  title: string;
  state: string | null;
  fields: string;
}

/** Ligne de proposition relue par lots pour un filtrage (`itemReader`) : mêmes colonnes que `lookup.proposal`. */
interface ReaderProposalRow {
  id: string;
  project_id: string;
  kind: string;
  target_item_id: string | null;
  target_type_key: string;
  payload: string;
}

/** Lecture d'un objet ou d'une proposition par le compte d'un filtrage (`itemReader`), décisions mémorisées. */
interface ItemReader {
  item: (id: string) => boolean;
  proposal: (id: string) => boolean;
  /** Objet si l'identifiant en désigne un, sinon proposition (cible d'une alerte de similarité). */
  either: (id: string) => boolean;
}

/** Portées d'une lecture `items.get` qui peuvent couvrir les objets d'un projet (`readableItemsOf`). */
interface ItemCover {
  /** Tout objet du projet (portée « espace », ou « projet » sur ce projet). */
  all: boolean;
  /** Objets de ces types (portée « type » dans ce projet). */
  types: Set<string>;
  /** Ces objets, s'ils sont dans ce projet (portée « objet »). */
  objects: Set<string>;
}

/** Condition SQL sur `items` couverte par ces portées ; `null` si elles ne couvrent rien. */
function coverSql(cover: ItemCover): { sql: string; args: string[] } | null {
  if (cover.all) return { sql: '1', args: [] };
  const parts: string[] = [];
  const args: string[] = [];
  if (cover.types.size) {
    parts.push(`type_key IN (${[...cover.types].map(() => '?').join(', ')})`);
    args.push(...cover.types);
  }
  if (cover.objects.size) {
    parts.push(`id IN (${[...cover.objects].map(() => '?').join(', ')})`);
    args.push(...cover.objects);
  }
  return parts.length ? { sql: parts.join(' OR '), args } : null;
}

/**
 * Temporisation progressive des essais de code (CH-96 ; philosophie CH-95 — le durcissement du coffre, lot
 * distinct, n'existe pas encore : borne progressive propre à ce module, en mémoire de session seulement).
 * Premier échec → 250 ms, puis doublement plafonné à 30 s ; succès : compteur remis à zéro. Compteurs par
 * compte, bornés (les plus anciens sont oubliés) — jamais persistés ni synchronisés.
 */
const PIN_FAIL_BASE_MS = 250;
const PIN_FAIL_MAX_MS = 30_000;
const PIN_FAIL_CAP = 100;
/** Préfixe des clés du coffre du poste : `access/pin.<id du compte>` (compte, jamais son nom — homonymes sûrs). */
const PIN_KEY_PREFIX = 'access/pin.';
/** Marqueur non secret, propre au poste : changer de coffre ne retire jamais une protection. */
const PIN_REQUIRED_PREFIX = 'pin_required.';

interface AccountRow {
  id: string;
  name: string;
  active: number;
  note: string;
  created_at: string;
  created_by: string;
  rev: number;
}
interface RoleRow {
  id: string;
  name: string;
  description: string;
  permissions: string;
  from_preset: string | null;
  created_at: string;
  rev: number;
}
interface AssignmentRow {
  id: string;
  account_id: string;
  role_id: string;
  scope_kind: 'workspace' | 'project';
  project_id: string;
  created_at: string;
  created_by: string;
}

const toAccount = (r: AccountRow): AccessAccount => ({
  id: r.id,
  name: r.name,
  active: r.active === 1,
  note: r.note,
  createdAt: r.created_at,
  createdBy: r.created_by,
  rev: r.rev,
});
const toRole = (r: RoleRow): AccessRole => ({
  id: r.id,
  name: r.name,
  description: r.description,
  permissions: JSON.parse(r.permissions) as AccessPermission[],
  fromPreset: r.from_preset,
  createdAt: r.created_at,
  rev: r.rev,
});
const toAssignment = (r: AssignmentRow): AccessAssignment => ({
  id: r.id,
  accountId: r.account_id,
  roleId: r.role_id,
  scope: r.scope_kind === 'workspace' ? { kind: 'workspace' } : { kind: 'project', projectId: r.project_id },
  createdAt: r.created_at,
  createdBy: r.created_by,
});

const same = (a: string, b: string) => a.localeCompare(b, 'fr', { sensitivity: 'base' }) === 0;

export class AccessService {
  private state: AccessState | null = null;
  private teamCache: { team: boolean; enabledAt: string | null; enabledBy: string | null } | null = null;
  private readonly denials = new Map<string, { at: number; repeated: number }>();
  /** Modules vus au dernier contrôle d'appel — relus par `filterResult` (port `stationCopies`, lot L5-3b). */
  private guardModules: readonly BackendModule[] = [];
  /**
   * Profil du poste vu au dernier contrôle d'appel — relu par `effective` pour reconnaître l'aperçu du compte choisi
   * sur ce poste (`access.myPermissions`, chantier `acces-resume-projet`, second tour). `null` : aucun contrôle encore.
   */
  private guardProfileId: string | null = null;
  /**
   * Compteurs d'échecs de code, par compte, en mémoire de session seulement (CH-96) : temporisation
   * progressive bornée, jamais persistée — redémarrer l'application la remet à zéro (limite écrite).
   */
  private readonly pinFailures = new Map<string, { count: number; notBefore: number }>();

  /**
   * `secrets` : **vue du coffre limitée au module** (`ctx.secrets`, clés `access/…`) — jamais le coffre
   * complet. Absente sur le point de synchronisation (`authority.ts`) : les codes n'y existent pas et le
   * choix du compte n'y est pas employé.
   */
  constructor(
    private readonly s: WorkspaceSession,
    private secrets?: SecretStore,
  ) {}

  /**
   * La vue du coffre fournie après coup : `onSessionOpen` peut créer le service avant tout appel
   * contextué ; les appels du module (`ctx.secrets`) complètent alors. Idempotent.
   */
  attachSecrets(secrets: SecretStore): void {
    if (!this.secrets) {
      this.secrets = secrets;
      this.pinAccountIds();
    }
  }

  /* ------------------------------------------------------------ Lecture de l'état */

  readonly lookup: TargetLookup = {
    item: (id) => {
      const r = this.s.db.get<{ project_id: string; type_key: string; title: string; state: string | null; fields: string }>(
        'SELECT project_id, type_key, title, state, fields FROM items WHERE id = ?',
        id,
      );
      return r ? { projectId: r.project_id, typeKey: r.type_key, subject: { title: r.title, state: r.state, fields: JSON.parse(r.fields) as FieldValues } } : null;
    },
    isProject: (id) => !!this.s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', id),
    projectOfEntity: (id) =>
      this.s.db.get<{ project_id: string }>('SELECT project_id FROM events WHERE entity_id = ? AND project_id IS NOT NULL ORDER BY seq LIMIT 1', id)?.project_id ?? null,
    knownEntity: (id) => !!this.s.db.get('SELECT 1 AS x FROM events WHERE entity_id = ? LIMIT 1', id),
    // Règle commune `TECH.chemin-dans-dossier` (coordination), lecture seule : aucune seconde règle (revue R2-K-1).
    relativeFile: (path) => relativeWithin(this.s.info.directory, path),
    // Proposition (table du noyau, lecture seule ; P36-2) : objet visé ou objet à créer.
    proposal: (id) => {
      const r = this.s.db.get<{ project_id: string; kind: string; target_item_id: string | null; target_type_key: string; payload: string }>(
        'SELECT project_id, kind, target_item_id, target_type_key, payload FROM proposals WHERE id = ?',
        id,
      );
      if (!r) return null;
      const payload = (JSON.parse(r.payload) ?? {}) as { title?: unknown; fields?: unknown };
      return {
        projectId: r.project_id,
        kind: r.kind === 'update' || r.kind === 'transition' ? r.kind : 'create',
        targetItemId: r.target_item_id,
        targetTypeKey: r.target_type_key,
        title: typeof payload.title === 'string' ? payload.title : '',
        fields: payload.fields && typeof payload.fields === 'object' && !Array.isArray(payload.fields) ? (payload.fields as FieldValues) : {},
      };
    },
  };

  /** Recherches, plus la cible fournie par le module qui connaît l'identifiant (crochet `resolveAccessTarget`, K-3). */
  private lookupWith(modules: readonly BackendModule[]): TargetLookup {
    return {
      ...this.lookup,
      moduleTarget: (method, params) => {
        for (const m of modules) {
          const t = m.resolveAccessTarget?.({ method, params }, this.s);
          if (t !== undefined) return t;
        }
        return undefined;
      },
    };
  }

  readonly projectName = (id: string): string => this.s.db.get<{ name: string }>('SELECT name FROM projects WHERE id = ?', id)?.name ?? id;

  private labelOf = (method: string): string => ACCESS_RULES.get(method)?.label ?? method;

  private invalidate(): void {
    this.state = null;
    this.teamCache = null;
  }

  /**
   * Écriture atomique : l'état en mémoire est toujours relu après, que la transaction soit validée ou annulée (un
   * contrôle anti-blocage lit l'état non validé ; il ne doit pas survivre à une annulation).
   */
  private write(fn: () => void): void {
    try {
      this.s.tx(fn);
    } finally {
      this.invalidate();
      // Un refus décidé pendant la transaction est tracé après son annulation (sinon la trace serait annulée avec elle).
      const denial = this.pendingDenial;
      this.pendingDenial = null;
      // Hors de l'opération (contrat P3-1) : la trace d'un refus ne fait jamais d'un appel refusé une opération
      // interrompue du journal de synchronisation.
      if (denial) {
        const record = () => this.recordDenial(denial.rule, denial.target, denial.account, denial.message);
        if (this.s.db.inTransaction) record();
        else this.s.outsideOperation(record);
      }
    }
  }

  private pendingDenial: { rule: CapabilityRule; target: CallTarget; account: AccessAccount | null; message: string } | null = null;

  /**
   * Pas d'élévation de privilèges (relance 1) : en mode équipe, le compte courant n'accorde, ne modifie ou ne retire
   * que des permissions qu'il détient lui-même, sur la même portée ou une portée plus étroite ; refus expliqué et tracé.
   */
  private assertDelegation(method: string, wanted: GrantedPermission[], verb: string, projectId: string | null): void {
    if (!this.isTeam() || wanted.length === 0) return;
    // Rejeu reçu « le point fait foi » (lot L3.3) : la délégation a été vérifiée au point pour l'auteur de
    // l'opération — un poste qui ne détient pas le projet ne la re-refuse pas.
    if (this.receivedReplayCovers(projectId ? { projectId } : WORKSPACE_TARGET)) return;
    const state = this.load();
    const grantor = state.accounts.find((a) => a.id === this.s.actor.id) ?? null;
    const held = grantor ? heldPermissions(state, grantor.id) : [];
    for (const w of wanted) {
      const c = canDelegate(held, w, ACCESS_RULES, this.lookup, this.projectName);
      if (c.ok) continue;
      const message = `Opération refusée : le compte « ${grantor?.name ?? 'inconnu'} » ne peut pas ${verb} — ${c.message}. Pas d’élévation de privilèges : on n’accorde, ne modifie ou ne retire que ce qu’on détient soi-même, sur la même portée ou une portée plus étroite.`;
      this.pendingDenial = { rule: ACCESS_RULES.get(method)!, target: projectId ? { projectId } : WORKSPACE_TARGET, account: grantor, message };
      throw new PosError('FORBIDDEN', message, { capability: method, reason: 'delegation', account: grantor ? { id: grantor.id, name: grantor.name } : null });
    }
  }

  private static granted(perms: AccessPermission[]): GrantedPermission[] {
    return perms.map((p) => ({ grant: p.grant, scope: p.scope, rule: p.rule ?? null }));
  }

  private team() {
    if (!this.teamCache) {
      const rows = this.s.db.all<{ key: string; value: string }>('SELECT key, value FROM access_settings');
      const v = new Map(rows.map((r) => [r.key, r.value]));
      this.teamCache = { team: v.get('team') === '1', enabledAt: v.get('enabled_at') ?? null, enabledBy: v.get('enabled_by') ?? null };
    }
    return this.teamCache;
  }

  isTeam(): boolean {
    return this.team().team;
  }

  private load(): AccessState {
    if (!this.state) {
      this.state = {
        accounts: this.s.db.all<AccountRow>('SELECT * FROM access_accounts ORDER BY name COLLATE NOCASE, id').map(toAccount),
        roles: this.s.db.all<RoleRow>('SELECT * FROM access_roles ORDER BY name COLLATE NOCASE, id').map(toRole),
        assignments: this.s.db.all<AssignmentRow>('SELECT * FROM access_assignments ORDER BY created_at, id').map(toAssignment),
      };
    }
    return this.state;
  }

  /**
   * Compte dont les droits décident d'un appel (revue P31-5) : pendant un rejeu (réservé au module `sync`), le **compte
   * auteur** de l'opération (`session.actor`) ; sinon le compte choisi sur ce poste. Un compte auteur inconnu de cet
   * espace : aucun compte (refus prudent).
   */
  callerAccount(profileId: string): AccessAccount | null {
    if (!this.isTeam()) return null;
    if (this.s.callInfo().replayed) return this.load().accounts.find((a) => a.id === this.s.actor.id) ?? null;
    const account = this.currentAccount(profileId);
    // Un choix mémorisé ne doit pas rendre les droits d'un compte dont le coffre a perdu le code.
    if (account && this.pinRequired(account.id) && this.readPinVerifier(account.id) === null && this.pinRequired(account.id)) throw this.pinMissingError();
    return account;
  }

  /**
   * Rejeu reçu « le point fait foi » (lot L3.3 ; arbitrage REP-20261009-0940 §1-3) : vrai si l'appel en cours est
   * le rejeu, sur ce poste, d'une opération reçue du point (`source` = `'received'`) dont la **portée transmise
   * par l'opération** (`scopes` de `pulledOperationV2Schema`, propagée au contexte de rejeu — jamais déduite du
   * nom de la méthode) couvre la cible : le point l'a déjà décidée pour le compte auteur, ce poste ne refait ni
   * décision, ni délégation, ni résolution d'existence.
   * Couverture : `workspace` couvre toute cible ; `project` la cible du même projet (une cible non résolue —
   * projet ou objet absent de la copie — n'est couverte que par `workspace`) ; `account` ne couvre rien (donnée
   * propre au compte du poste, jamais une cible d'accès). Rejeu local (`source` absente), rejeu au point ou
   * portée non transmise : faux — les contrôles restent entiers.
   */
  private receivedReplayCovers(target: CallTarget): boolean {
    const info = this.s.callInfo();
    if (!info.replayed || info.replaySource !== 'received' || !info.replayScopes) return false;
    return info.replayScopes.some((s) => s.kind === 'workspace' || (s.kind === 'project' && target.projectId === s.projectId));
  }

  /**
   * Décision des écritures de service (point 4 de la mission 3 ; D3-3, EC-44) : en mode individuel, tout est permis
   * (comportement actuel) ; en mode équipe, décision pour le compte de l'opération, sur la cible résolue par le noyau.
   * Lecture seule, sans trace (la transaction de l'écriture est annulée par le noyau ; l'analyse présente le refus).
   */
  authorizeServiceWrite(input: ServiceWriteInput): ServiceWriteDecision {
    if (!this.isTeam()) return { allowed: true };
    const state = this.load();
    const account = input.operation.accountId ? state.accounts.find((a) => a.id === input.operation.accountId) ?? null : null;
    const t = input.target;
    const target: CallTarget = t.projectId === null && !t.objectId ? WORKSPACE_TARGET : { projectId: t.projectId, typeKey: t.typeKey, objectId: t.objectId, subject: t.subject };
    // Lecture décidée à blanc par un module avant d'écrire (chantier `fuites-preparation-divergences`, troisième tour :
    // report d'un écart dans un élément listé, point d'ordre du jour repris d'un objet) : même décision que le contrôle
    // d'un appel direct de cette lecture (`check`) — rejeu reçu dont la portée transmise couvre la cible (« le point fait
    // foi »), décision ordinaire, puis permissions dérivées « invité » et « copie partielle » (`readGranted`). Objet
    // introuvable (projet `null`, objet donné) : cible non résolue, comme pour `items.get` (seule une lecture de tout
    // l'espace la couvre). Refus : verdict ordinaire ci-dessous (le module rend son propre message).
    const readRule = ACCESS_RULES.get(input.method);
    if (readRule && readRule.nature === 'read' && readRule.status !== 'always') {
      const read: CallTarget = t.projectId === null && t.objectId && !this.lookup.item(t.objectId) ? { projectId: null, objectId: t.objectId, unresolved: t.objectId } : target;
      if (this.receivedReplayCovers(read) || this.readGranted(input.method, account)(read)) return { allowed: true };
    }
    const common = {
      rule: ACCESS_RULES.get(input.method),
      method: input.method,
      operationKind: input.operation.kind,
      operationAccountName: input.operation.accountName,
      account,
      target,
      state,
    };
    // Décision sans résoudre les noms (second tour d'`acces-resume-projet`, charge : `UNRESOLVED_NAMES`) ; un refus
    // est redécidé (logique pure, même sens) avec la règle de la liste des projets du compte (`listsProject`).
    if (decideServiceWrite({ ...common, projectName: UNRESOLVED_NAMES }).allowed) return { allowed: true };
    const visible = this.listedMemo(account);
    const verdict = decideServiceWrite({ ...common, projectName: (id) => (visible(id) ? this.projectName(id) : MASKED_PROJECT) });
    return verdict.allowed ? verdict : { allowed: false, message: verdict.message, details: verdict.details };
  }

  /** Compte choisi sur ce poste (profil local), s'il existe encore. */
  currentAccount(profileId: string): AccessAccount | null {
    if (!this.isTeam()) return null;
    const choice = this.s.db.get<{ account_id: string }>('SELECT account_id FROM access_local_choices WHERE profile_id = ?', profileId);
    return choice ? this.load().accounts.find((a) => a.id === choice.account_id) ?? null : null;
  }

  /**
   * Auteur des écritures : en mode équipe, le compte choisi sur le poste (l'historique porte le compte) ; sinon le
   * profil du poste, comme avant.
   */
  syncActor(profile: Actor): void {
    const account = this.isTeam() ? this.currentAccount(profile.id) : null;
    const actor = account && account.active ? { id: account.id, name: account.name } : profile;
    if (this.s.actor.id !== actor.id || this.s.actor.name !== actor.name) this.s.actor = actor;
  }

  status(profile: Actor): AccessStatus {
    const t = this.team();
    const current = this.currentAccount(profile.id);
    const pinIds = t.team ? this.pinAccountIds() : new Set<string>();
    let currentUsable = !!current;
    if (current && this.pinRequired(current.id)) {
      try {
        currentUsable = this.readPinVerifier(current.id) !== null || !this.pinRequired(current.id);
      } catch {
        currentUsable = false;
      }
    }
    const canManage = !t.team || (currentUsable && !!current && this.decideFor(MANAGE_CAPABILITY, WORKSPACE_TARGET, current).allowed);
    return {
      team: t.team,
      enabledAt: t.enabledAt,
      enabledBy: t.enabledBy,
      currentAccount: current && current.active ? { id: current.id, name: current.name } : null,
      selectableAccounts: t.team
        ? this.load().accounts.filter((a) => a.active).map((a) => ({ id: a.id, name: a.name, hasCode: pinIds === null ? null : pinIds.has(a.id) }))
        : [],
      requireCode: this.stationPolicy(),
      canManage,
      limitNotice: LIMIT_NOTICE,
    };
  }

  /**
   * Décisions du point de synchronisation au moment d'une demande (C5, ADR-K8 (b3)) : le compte (actif) lit-il, écrit-il
   * dans ce projet ? Mêmes règles que l'API (`projects.get`, `items.create`), sans trace de refus.
   */
  accountReadsProject(accountId: string, projectId: string): boolean {
    const account = this.load().accounts.find((a) => a.id === accountId && a.active) ?? null;
    return !!account && this.decideFor('projects.get', { projectId }, account).allowed;
  }

  accountWritesProject(accountId: string, projectId: string): boolean {
    const account = this.load().accounts.find((a) => a.id === accountId && a.active) ?? null;
    return !!account && this.decideFor('items.create', { projectId }, account).allowed;
  }

  /**
   * Le compte (actif) lit-il cet objet (`items.get`, mêmes règles que l'API — la règle d'un rôle est évaluée sur
   * les valeurs de l'objet) ? Décision par objet des copies partielles du point (lot L5-3b), sans trace de refus.
   */
  accountReadsItem(accountId: string, itemId: string): boolean {
    const account = this.load().accounts.find((a) => a.id === accountId && a.active) ?? null;
    if (!account) return false;
    const rule = ACCESS_RULES.get('items.get')!;
    return this.decideFor('items.get', resolveTarget(rule.target, { id: itemId }, this.lookup), account).allowed;
  }

  /** Le compte (actif) administre-t-il l'espace (gestion des membres et rôles) ? Nombre de remises d'un contenu (K-14). */
  accountManagesWorkspace(accountId: string): boolean {
    const account = this.load().accounts.find((a) => a.id === accountId && a.active) ?? null;
    return !!account && this.decideFor(MANAGE_CAPABILITY, WORKSPACE_TARGET, account).allowed;
  }

  /**
   * Décision dont seul le sens (`allowed`) sert à tous les appelants : les noms de projet n'y sont pas résolus
   * (`UNRESOLVED_NAMES`, second tour d'`acces-resume-projet` — la décision objet par objet d'une permission à règle
   * n'y paie plus une recherche de nom par attribution). Un message à montrer passe par `decide` avec ses noms.
   */
  private decideFor(method: string, target: CallTarget, account: AccessAccount | null) {
    const rule = ACCESS_RULES.get(method)!;
    return decide({ rule, target, account, state: this.load(), projectName: UNRESOLVED_NAMES });
  }

  /* ------------------------------------------------------------ Contrôle d'un appel */

  /** Contrôle d'un appel d'API en mode équipe : lève `FORBIDDEN` avec une explication, et trace le refus. */
  check(method: string, params: unknown, profile: Actor, modules: readonly BackendModule[] = []): void {
    if (!this.isTeam()) return;
    // Migration paresseuse des codes existants avant une bascule de coffre, même sans visite de Membres.
    if (['vault.create', 'vault.declare', 'vault.forget', 'vault.revokeRisk'].includes(method)) this.pinAccountIds();
    this.guardModules = modules; // même liste que `ctx.app.modules` — relue par `filterResult` (copies, L5-3b).
    this.guardProfileId = profile.id; // relu par `effective` (aperçu du compte courant), même pour une méthode « toujours ».
    this.syncActor(profile);
    const rule = ACCESS_RULES.get(method);
    // Méthode inconnue du catalogue construit au lancement : impossible (le dispatcher la refuse avant), refus prudent.
    if (!rule) throw new PosError('FORBIDDEN', `Opération refusée : « ${method} » est absente du catalogue des capacités.`, { capability: method });
    if (rule.status === 'always') return;
    const target = resolveCallTarget(rule.target, method, params, this.lookupWith(modules));
    // Rejeu reçu « le point fait foi » (lot L3.3) : la portée transmise par l'opération couvre la cible — le point
    // l'a décidée ; ni la décision, ni la délégation ni l'existence ne sont refaites sur ce poste (le rejeu local
    // et une opération sans portée couvrante gardent tous leurs contrôles).
    if (this.receivedReplayCovers(target)) return;
    const account = this.callerAccount(profile.id);
    // Revue R3-K-4, K-10 (a), M2R1-K-1 (a) : un refus ne nomme un projet (ni ne donne son identifiant) que si ce projet
    // figure dans la liste des projets du compte (même règle que `filterResult` : `listsProject`) ; sinon message neutre.
    // La trace du refus garde le projet réel.
    const visible = this.listedMemo(account);
    const shownName = (id: string) => (visible(id) ? this.projectName(id) : MASKED_PROJECT);
    // Second tour d'`acces-resume-projet` (charge) : la décision est prise sans résoudre les noms (`UNRESOLVED_NAMES`) ;
    // le nom masqué n'est résolu qu'au refus, où le message est recalculé (plus bas).
    let decision = decide({ rule, target, account, state: this.load(), projectName: UNRESOLVED_NAMES });
    let refusedTarget = target;
    let fileRefusal = false;
    // Permission dérivée « invité » (R-48, ADR-K11 (b) ; arbitrage REP-20261008-1700-K-L3, point 4) : portée « objet »,
    // lecture seule, ni rôle ni attribution enregistrés — accordée par le port `guestsOf` du module des réunions,
    // fourni au lot L4 seulement ; tant qu'aucun module ne le fournit, jamais accordée. `access` ne lit jamais les
    // tables `meeting_*` : le port décide (réunion, objet produit ou pièce jointe).
    if (!decision.allowed && target.objectId) {
      const guests = this.guestPort(modules);
      if (guests && guestReadGranted({ account, method, rule, target, guestsOf: (id) => guests.guestsOf(this.s, id) })) {
        decision = {
          allowed: true,
          outcome: 'granted',
          reasons: [],
          message: `« ${rule.label} » (${rule.method}) accordée à « ${account!.name} » en tant qu’invité de cet élément (permission dérivée, lecture seule).`,
        };
      }
    }
    // Permission dérivée « copie partielle » (lot L5-3b, REP-20261009-1330 §2 ; Q-10 (ii)) : la copie reçue par ce
    // poste est l'autorisation — lectures de la surface L5-3 dont la cible est absente des tables réelles
    // (`unresolved`) mais détenue en copie (`stationCopies`, port du module `sync` ; `access` ne lit jamais
    // `sync_copy_documents`). Le réel prime : une cible résolue n'y passe jamais ; jamais une écriture (le
    // `FORBIDDEN` « copie reçue, en lecture seule » de la garde du noyau est gardé ; une cible d'espace n'est
    // accordée que si le poste détient une copie — le filtrage borne ensuite le rendu).
    if (!decision.allowed) {
      const copies = this.copiesPort(modules);
      if (copies && copyReadGranted({ account, method, rule, target, held: this.copyHeld(copies) })) {
        decision = {
          allowed: true,
          outcome: 'granted',
          reasons: [],
          message: `« ${rule.label} » (${rule.method}) accordée à « ${account!.name} » : la copie partielle reçue par ce poste l’autorise (permission dérivée, lecture seule).`,
        };
      }
    }
    // Fichiers sources copiés par la méthode (R2-K-5, R3-K-3, M2-K-1) : le fichier doit être couvert par une lecture de
    // l'élément dont il dépend (selon son dossier : document, réunion, lot d'import, connexion) ou par « Ouvrir un fichier
    // de l'espace » ; aucune autre lecture n'en tient lieu. Un fichier hors de l'espace (boîte de dialogue) reste permis.
    for (const param of decision.allowed ? (rule.sources ?? []) : []) {
      const path = paramAt(params, param);
      if (typeof path !== 'string' || this.lookup.relativeFile!(path) === null) continue;
      const fileTarget = resolveTarget({ kind: 'path', param: 'path', outside: 'workspace' }, { path }, this.lookup);
      const readable = fileReaders(this.lookup.relativeFile!(path)).some((m) =>
        decide({ rule: ACCESS_RULES.get(m)!, target: fileTarget, account, state: this.load(), projectName: UNRESOLVED_NAMES }).allowed,
      );
      if (!readable) {
        const where = fileTarget.projectId ? `le projet « ${shownName(fileTarget.projectId)} »` : 'l’espace (fichier sans élément connu : seule une lecture de tout l’espace le couvre)';
        decision = {
          allowed: false,
          outcome: 'denied',
          reasons: [],
          message: `Opération refusée : le fichier source (${param}) dépend d’un élément que le compte${account ? ` « ${account.name} »` : ''} ne peut pas lire (${where}) : aucune de ses lectures ne le couvre.`,
        };
        refusedTarget = fileTarget;
        fileRefusal = true;
        break;
      }
    }
    if (decision.allowed) return;
    // Refus de la décision ordinaire (ni invité, ni copie ne l'ont changé) : même décision (logique pure, même sens),
    // message avec les noms masqués — un refus ne nomme que les projets de la liste du compte.
    if (!fileRefusal) decision = decide({ rule, target, account, state: this.load(), projectName: shownName });
    const target_ = refusedTarget;
    this.recordDenial(rule, target_, account, decision.message);
    const shown = !target_.projectId || visible(target_.projectId);
    throw new PosError('FORBIDDEN', decision.message, {
      capability: method,
      label: rule.label,
      account: account ? { id: account.id, name: account.name } : null,
      projectId: shown ? target_.projectId : null,
      ...(shown && target_.objectId ? { objectId: target_.objectId } : {}),
    });
  }

  private recordDenial(rule: CapabilityRule, target: CallTarget, account: AccessAccount | null, message: string): void {
    const key = `${account?.id ?? '-'}|${rule.method}|${target.projectId ?? '-'}|${target.objectId ?? '-'}`;
    const now = Date.now();
    const prev = this.denials.get(key);
    if (prev && now - prev.at < DENIAL_REPEAT_MS) {
      prev.repeated += 1;
      return;
    }
    const repeated = prev?.repeated ?? 0;
    this.denials.set(key, { at: now, repeated: 0 });
    try {
      this.s.tx(() =>
        this.s.record({
          projectId: target.projectId,
          entityKind: 'access_denial',
          entityId: rule.method,
          action: 'access.denied',
          data: {
            summary: `Refus : « ${rule.label} » (${rule.method}) pour ${account ? `le compte « ${account.name} »` : 'aucun compte choisi'}${repeated ? ` (${repeated} refus identiques non réinscrits depuis le précédent)` : ''}`,
            capability: rule.method,
            accountId: account?.id ?? null,
            objectId: target.objectId ?? null,
            message,
            repeatedSincePrevious: repeated,
          },
        }),
      );
    } catch (e) {
      // Le refus s'applique même si sa trace échoue (base en lecture seule, espace en cours de fermeture).
      console.error('[access] trace du refus impossible', e);
    }
  }

  /**
   * Filtrage d'un résultat selon les droits (crochet `filterApiResult`, K-4) : en mode équipe, la liste des projets ne
   * garde que ceux que le compte peut lire (« Lire un projet »), en entier ; un projet qu'il ne lit qu'en partie n'y
   * figure que réduit à un résumé projeté (`partialSummary`, chantier `acces-resume-projet`). Les autres listes de
   * l'espace accordées à toute portée sont des définitions de l'espace (méthodes, modèles), non filtrées (limite écrite
   * dans l'aperçu).
   *
   * Chantier `fuites-preparation-divergences` (Q-11) : une méthode dont la cible est **un objet** (réunion, document) et
   * dont le module calcule la réponse sur tout le projet ne rend que ce que le compte lit — dossier de préparation,
   * détail d'une réunion (lu, ou rendu par une écriture de la réunion : notes, type, planification — second tour),
   * alertes de similarité, écarts d'un document (`filterPreparation`, `filterMeetingDetail`, `filterAlerts`,
   * `filterDivergences`). Lecteur de tout le projet : réponse inchangée, sans décision objet par objet (`readsEveryItem`,
   * projets relus par lots dans `itemReader`).
   */
  filterResult(method: string, result: unknown, profile: Actor): unknown {
    if (!this.isTeam()) return result;
    // Graphe des dépendances (MC19-K-8) : extrémités d'un projet illisible masquées.
    if (method === 'portfolio.dependencies' && result && typeof result === 'object') return this.maskDependencies(result as DependencyOverview, profile);
    if (result && typeof result === 'object' && !Array.isArray(result)) {
      switch (method) {
        case 'meetings.preparation':
          return this.filterPreparation(result as Preparation, this.callerAccount(profile.id));
        case 'meetings.get':
        // Écritures de la réunion qui rendent son détail (`this.get` du module) : même réduction que sa lecture — un
        // compte qui écrit la réunion sans lire les objets produits ne les reçoit pas en réponse (second tour).
        case 'meetings.updateNotes':
        case 'meetings.setMeetingType':
        case 'meetings.schedule':
          return this.filterMeetingDetail(result as MeetingDetail, this.callerAccount(profile.id));
        case 'meetings.createProposal':
          return this.filterMeetingProposal(result as MeetingProposal, this.callerAccount(profile.id));
        case 'documents.divergences':
          return this.filterDivergences(result as DivergenceReport, this.callerAccount(profile.id));
        case 'documents.applyDivergence': {
          // Rapport relu après le report : même filtrage que `documents.divergences`.
          const applied = result as { divergences: DivergenceReport; issues: Issue[] };
          return { ...applied, divergences: this.filterDivergences(applied.divergences, this.callerAccount(profile.id)) };
        }
        default:
          return result;
      }
    }
    if (!Array.isArray(result)) return result;
    const account = this.callerAccount(profile.id);
    const readable = new Map<string, boolean>();
    const canRead = (method: string, projectId: string | null) => {
      const key = `${method}|${projectId}`;
      if (!readable.has(key)) readable.set(key, this.decideFor(method, projectId ? { projectId } : WORKSPACE_TARGET, account).allowed);
      return readable.get(key)!;
    };
    switch (method) {
      case 'projects.list': {
        // Projet lisible en entier (« Lire un projet ») : résumé entier, inchangé. Détenu en copie partielle par ce
        // poste (lot L5-3b — la copie reçue est l'autorisation) : résumé de la copie, déjà réduit à ce qu'elle porte.
        // Sinon, lecture de portée plus étroite (type, objet) (R1-K-8) : résumé projeté, et seulement si le projet
        // contient au moins un élément que le compte lit (chantier `acces-resume-projet`, R-21, R-48 Q-10, Q-11) ;
        // sinon le projet est absent. Borne d'éléments du point (`partialCopies` : pas de document `project` sans un
        // objet lisible), mais pas toute sa portée : au point, une lecture de portée « espace » ou « projet » **à
        // règle** (« @moi ») donne aussi `partial` (`projectReach`) et le projet paraît sur le poste distant ; ici,
        // sans portée type ou objet (`readsWithin`), ce compte ne le voit pas — moins listé, jamais une fuite.
        const entire: unknown[] = [];
        const projected: ProjectSummary[] = [];
        const copies: unknown[] = [];
        for (const p of result as ProjectSummary[]) {
          if (canRead('projects.get', p.id)) entire.push(p);
          else if (this.copyProjectHeld(p.id)) copies.push(p);
          else {
            const summary = this.partialSummary(account, p);
            if (summary) projected.push(summary);
          }
        }
        // Résumés projetés après les projets lus en entier, par nom puis identifiant (comme les copies, `projectsList`
        // du noyau) : leur rang dans l'ordre « modifié en dernier » du noyau trahirait la date de modification retirée.
        projected.sort((a, b) => a.name.localeCompare(b.name, 'fr') || a.id.localeCompare(b.id));
        return [...entire, ...projected, ...copies];
      }
      case 'history.list':
        // Même règle événement par événement que `filterHistoryEvents` (factorisée pour `GET /v1/history` du point).
        return this.filterHistoryEvents(account, result as { projectId: string | null; entityId: string }[]);
      case 'portfolio.targets':
        // Objets candidats des seuls projets lisibles (R1-K-6).
        return result.filter((t: { projectId?: string }) => !t.projectId || canRead('projects.get', t.projectId));
      case 'meetings.checkProposal':
        // Alertes de similarité : calculées sur tous les objets et propositions du projet (chantier
        // `fuites-preparation-divergences`) — seulement celles dont la cible est lisible (lecteur sans condition de tout
        // l'espace : sans décision une à une ; d'un projet entier : projet des cibles relu par lots, `itemReader`).
        return this.readsEveryItem(account, null) ? result : this.filterAlerts(result as ProposalAlert[], this.itemReader(account, (result as ProposalAlert[]).map((a) => a.targetId)));
      default:
        return result;
    }
  }

  /**
   * Lecture d'un objet ou d'une proposition par le compte (chantier `fuites-preparation-divergences`) : **même décision
   * que le contrôle d'un appel `items.get`** (`check` ; `readGranted`) — décision ordinaire (la règle d'un rôle est
   * évaluée sur les valeurs de l'objet ; identifiant inconnu : seule une lecture de tout l'espace le couvre), puis
   * permissions dérivées « invité » (R-48, ADR-K11 (b) : réunion, objet qu'elle a produit, pièce jointe) et « copie
   * partielle » (cible absente des tables réelles, détenue en copie). Troisième tour : sans la permission dérivée
   * « invité », un participant relié à un compte perdait les objets produits par sa réunion (détail, préparation,
   * alertes). Proposition : objet visé (modification, transition) ou objet à créer (création), résolu comme pour
   * `proposals.accept` (`kind: 'proposal'`). Décisions mémorisées pour un filtrage ; aucun refus tracé (lecture de la
   * réponse, pas un appel).
   * Charge (second et troisième tours) : les lignes des identifiants annoncés (`ids`, objets et propositions) sont relues
   * par lots, une fois (mêmes colonnes et même forme que `lookup`), et les attributions du compte une fois
   * (`readGranted`) ; la cible est résolue par `resolveTarget`, à l'identique. Un lecteur sans condition de tout un projet
   * est couvert, pour tout objet et toute proposition de ce projet, par son attribution (la cible porte le projet de sa
   * ligne) : aucune décision une à une.
   */
  private itemReader(account: AccessAccount | null, ids: readonly string[] = []): ItemReader {
    const memo = new Map<string, boolean>();
    const items = new Map<string, ReturnType<TargetLookup['item']>>();
    const proposals = new Map<string, ReturnType<NonNullable<TargetLookup['proposal']>>>();
    const wanted = [...new Set(ids)];
    for (let i = 0; i < wanted.length; i += 400) {
      const chunk = wanted.slice(i, i + 400);
      const marks = chunk.map(() => '?').join(', ');
      for (const r of this.s.db.all<ReaderItemRow>(`SELECT id, project_id, type_key, title, state, fields FROM items WHERE id IN (${marks})`, ...chunk)) {
        // Valeurs relues à la première lecture seulement (évaluation d'une règle) : mêmes valeurs, sans coût pour une
        // cible décidée par la seule portée.
        let fields: FieldValues | undefined;
        const raw = r.fields;
        items.set(r.id, {
          projectId: r.project_id,
          typeKey: r.type_key,
          subject: {
            title: r.title,
            state: r.state,
            get fields() {
              return (fields ??= JSON.parse(raw) as FieldValues);
            },
          },
        });
      }
      for (const r of this.s.db.all<ReaderProposalRow>(`SELECT id, project_id, kind, target_item_id, target_type_key, payload FROM proposals WHERE id IN (${marks})`, ...chunk)) {
        const payload = (JSON.parse(r.payload) ?? {}) as { title?: unknown; fields?: unknown };
        proposals.set(r.id, {
          projectId: r.project_id,
          kind: r.kind === 'update' || r.kind === 'transition' ? r.kind : 'create',
          targetItemId: r.target_item_id,
          targetTypeKey: r.target_type_key,
          title: typeof payload.title === 'string' ? payload.title : '',
          fields: payload.fields && typeof payload.fields === 'object' && !Array.isArray(payload.fields) ? (payload.fields as FieldValues) : {},
        });
      }
      // Identifiant annoncé sans ligne : introuvable dans cette table (la réponse de `lookup`, sans la redemander).
      for (const id of chunk) {
        if (!items.has(id)) items.set(id, null);
        if (!proposals.has(id)) proposals.set(id, null);
      }
    }
    // Recherches de la résolution : lignes relues par lots, sinon `lookup` (identifiant non annoncé), mémorisées.
    const lookup: TargetLookup = {
      ...this.lookup,
      item: (id) => {
        if (!items.has(id)) items.set(id, this.lookup.item(id));
        return items.get(id)!;
      },
      proposal: (id) => {
        if (!proposals.has(id)) proposals.set(id, this.lookup.proposal!(id));
        return proposals.get(id)!;
      },
    };
    const reads = this.readGranted('items.get', account);
    const decided = (key: string, target: () => CallTarget) => {
      if (!memo.has(key)) memo.set(key, reads(target()));
      return memo.get(key)!;
    };
    // Lecteur sans condition de tout un projet (portée « projet », sans règle) : tout objet et toute proposition de ce
    // projet lui sont accordés par cette attribution — la cible résolue porte le projet de sa ligne (objet ; proposition,
    // dans chacune de ses formes) —, sans résolution une à une.
    const entire = new Set<string>();
    if (account && account.active) {
      for (const g of grantsFor(this.load(), account.id, ACCESS_RULES.get('items.get')!, UNRESOLVED_NAMES)) if (!g.rule && g.scope.kind === 'project') entire.add(g.scope.projectId);
    }
    const inEntireProject = (row: { projectId: string } | null) => row !== null && entire.has(row.projectId);
    const itemRule = ACCESS_RULES.get('items.get')!.target;
    const proposalRule = ACCESS_RULES.get('proposals.accept')!.target;
    const item = (id: string) => inEntireProject(lookup.item(id)) || decided(`item|${id}`, () => resolveTarget(itemRule, { id }, lookup));
    const proposal = (id: string) => inEntireProject(lookup.proposal!(id)) || decided(`proposal|${id}`, () => resolveTarget(proposalRule, { id }, lookup));
    return { item, proposal, either: (id) => (lookup.item(id) ? item(id) : proposal(id)) };
  }

  /**
   * Décision d'une lecture (`method`) pour le compte, sur une cible déjà résolue : **celle du contrôle d'un appel**
   * (`check`) — décision ordinaire, puis permission dérivée « invité » (cible objet, port des réunions), puis « copie
   * partielle » (port des copies) ; ports relus des modules vus au contrôle de l'appel (`guardModules`). Sans trace ni
   * message : seul le sens sert. Charge (troisième tour) : les attributions du compte pour cette capacité sont calculées
   * une fois par décideur ; une cible couverte par une attribution sans règle est accordée, une cible qu'aucune
   * attribution ne couvre est refusée par la décision ordinaire — c'est la réponse de `decide`, qui n'accorde que par une
   * attribution couvrante sans règle ou à règle remplie ; seule une cible couverte par des attributions à règle passe par
   * `decide` (évaluation de la règle sur l'objet). Une capacité « toujours » ou de portée quelconque (`anyScope`) passe
   * toujours par `decide`.
   */
  private readGranted(method: string, account: AccessAccount | null): (target: CallTarget) => boolean {
    const rule = ACCESS_RULES.get(method)!;
    const active = !!account && account.active;
    const grants = active ? grantsFor(this.load(), account!.id, rule, UNRESOLVED_NAMES) : [];
    const guests = this.guestPort(this.guardModules);
    const copies = this.copiesPort(this.guardModules);
    const held = copies ? this.copyHeld(copies) : null;
    return (target) => {
      let allowed: boolean;
      if (!active) allowed = false;
      else if (rule.status === 'always' || rule.anyScope) allowed = this.decideFor(method, target, account).allowed;
      else {
        const covering = grants.filter((g) => scopeCovers(g.scope, target));
        allowed = covering.some((g) => !g.rule) || (covering.length > 0 && this.decideFor(method, target, account).allowed);
      }
      // Permissions dérivées, dans l'ordre de `check` : « invité » (cible objet), puis « copie partielle ».
      if (!allowed && target.objectId && guests) allowed = guestReadGranted({ account, method, rule, target, guestsOf: (id) => guests.guestsOf(this.s, id) });
      if (!allowed && held) allowed = copyReadGranted({ account, method, rule, target, held });
      return allowed;
    };
  }

  /**
   * Dossier de préparation (`meetings.preparation`, cible : la réunion) réduit à ce que le compte lit (chantier
   * `fuites-preparation-divergences` ; Q-11) : le module le calcule sur tout le projet (actions, décisions, propositions
   * en attente, suites de la réunion précédente). Une entrée n'est gardée que si son objet est lisible (proposition :
   * objet visé ou objet à créer) ; une entrée sans objet ni proposition n'est jamais gardée (refus prudent). Réunion
   * précédente illisible : ni elle, ni ses deux sections ne sont rendues (leurs titres portent sa référence et sa date ;
   * ses suites lisibles restent dans les autres sections quand elles y figurent). Lecteur de tout le projet : chaque
   * décision est un accord, réponse inchangée. Limite écrite : l'écran ne dit pas que le dossier est réduit aux éléments
   * lisibles (« Aucun élément » d'une section vaut pour ces seuls éléments).
   * Charge (second et troisième tours) : un lecteur sans condition de tout l'espace reçoit le dossier sans aucune
   * décision une à une (même réponse : chaque décision serait un accord) ; pour les autres, lignes des entrées relues par
   * lots et attributions calculées une fois (`itemReader`) — le projet n'est jamais déduit de la seule forme de la réponse.
   */
  private filterPreparation(prep: Preparation, account: AccessAccount | null): Preparation {
    if (this.readsEveryItem(account, null)) return prep;
    const ids = prep.sections.flatMap((s) => s.entries.flatMap((e) => [e.itemId, e.proposalId])).filter((x): x is string => !!x);
    const reads = this.itemReader(account, prep.previousMeeting ? [prep.previousMeeting.id, ...ids] : ids);
    const previousReadable = !prep.previousMeeting || reads.item(prep.previousMeeting.id);
    const sections = prep.sections
      .filter((s) => previousReadable || (s.key !== 'previous_outputs' && s.key !== 'since_previous'))
      .map((s) => ({ ...s, entries: s.entries.filter((e) => (e.itemId ? reads.item(e.itemId) : e.proposalId ? reads.proposal(e.proposalId) : false)) }));
    return { ...prep, previousMeeting: previousReadable ? prep.previousMeeting : null, sections };
  }

  /**
   * Détail d'une réunion (`meetings.get`) : objets produits (liens `produced_by`) et objet issu d'une proposition
   * acceptée seulement s'ils sont lisibles (sinon l'objet issu vaut `null`, l'identifiant `resultItemId` de la
   * proposition reste), alertes de similarité réduites (`filterAlerts`). Les propositions de la réunion, son ordre du
   * jour, ses notes et ses comptes rendus sont le contenu de la réunion : rendus tels quels (limite écrite : l'intitulé
   * d'un point repris d'un objet, ou le brouillon du compte rendu, peut citer un objet illisible — point ouvert).
   * Charge (second et troisième tours) : comme `filterPreparation` — lecteur sans condition de tout l'espace : détail
   * rendu sans décision une à une ; autres comptes : objets et cibles d'alerte relus par lots (`itemReader`).
   */
  private filterMeetingDetail(detail: MeetingDetail, account: AccessAccount | null): MeetingDetail {
    if (this.readsEveryItem(account, null)) return detail;
    const reads = this.itemReader(account, [...detail.produced.map((i) => i.id), ...detail.proposals.flatMap((mp) => this.meetingProposalIds(mp))]);
    return {
      ...detail,
      proposals: detail.proposals.map((mp) => this.reduceMeetingProposal(mp, reads)),
      produced: detail.produced.filter((i) => reads.item(i.id)),
    };
  }

  /** Proposition rendue par `meetings.createProposal` : même réduction que dans le détail de la réunion. */
  private filterMeetingProposal(mp: MeetingProposal, account: AccessAccount | null): MeetingProposal {
    return this.readsEveryItem(account, null) ? mp : this.reduceMeetingProposal(mp, this.itemReader(account, this.meetingProposalIds(mp)));
  }

  /** Objets et propositions qu'une proposition de réunion rend (objet issu, cibles de ses alertes). */
  private meetingProposalIds(mp: MeetingProposal): string[] {
    return [...(mp.resultItem ? [mp.resultItem.id] : []), ...mp.alerts.map((a) => a.targetId)];
  }

  private reduceMeetingProposal(mp: MeetingProposal, reads: ItemReader): MeetingProposal {
    return { ...mp, alerts: this.filterAlerts(mp.alerts, reads), resultItem: mp.resultItem && !reads.item(mp.resultItem.id) ? null : mp.resultItem };
  }

  /** Alertes de similarité (doublon, décision déjà prise) dont la cible — objet ou proposition — est lisible. */
  private filterAlerts(alerts: ProposalAlert[], reads: ItemReader): ProposalAlert[] {
    return alerts.filter((a) => reads.either(a.targetId));
  }

  /**
   * Le compte lit-il tout objet de ce projet sans condition (`items.get` sans règle, portée effective « espace » ou ce
   * projet) ? Propriété de ses seules permissions, jamais des données : sert à dire une comparaison partielle sans rien
   * révéler de ce qui est masqué, et à dispenser un lecteur de tout le projet des décisions une à une (même réponse :
   * `decide` accorde alors tout objet de ce projet, et une portée « espace » tout objet, même introuvable). Projet
   * `null` (réponse qui ne nomme pas son projet) : seule la portée « espace » compte. Une permission à règle
   * (« @moi ») n'en est jamais une : elle dépend de chaque objet.
   */
  private readsEveryItem(account: AccessAccount | null, projectId: string | null): boolean {
    if (!account || !account.active) return false;
    return grantsFor(this.load(), account.id, ACCESS_RULES.get('items.get')!, UNRESOLVED_NAMES).some(
      (g) => !g.rule && (g.scope.kind === 'workspace' || (g.scope.kind === 'project' && g.scope.projectId === projectId)),
    );
  }

  /**
   * Écarts d'un document (`documents.divergences`, cible : le document ; rapport rendu par `documents.applyDivergence`)
   * pour le compte (chantier `fuites-preparation-divergences`) : le module compare le document aux données **actuelles**
   * du projet, et ne rend une ligne que si une valeur diffère. Troisième tour : un emplacement que le compte ne peut pas
   * comparer est **retiré**, jamais masqué — garder la nature de l'écart (« la donnée a évolué », « modifiée des deux
   * côtés »…) ou l'absence de ligne dirait la valeur actuelle : sans ligne, elle égale celle du document, et un rédacteur
   * du document pourrait essayer des valeurs (écrire une valeur devinée, relire le fichier, puis lire les écarts).
   * Retirés :
   * - sans « Lire un projet » : toute ligne d'une liaison de portée projet (`project.*` — fiche, nom, code, description,
   *   méthode), quelle qu'en soit la nature ;
   * - ligne ou cellule de liste d'un élément illisible (`items.get`), ou d'un élément disparu (refus prudent) ;
   * - emplacement dont la valeur actuelle — brute : l'identifiant désigné par un champ « référence » du document, du
   *   projet lu ou d'un élément listé lisible — désigne un élément illisible ; la décision ne dépend que de cet
   *   identifiant (que le compte lit déjà) et de ses permissions, jamais du texte rendu ni de la nature de l'écart.
   * Valeurs du document et de la génération : contenu du document, rendues avec les autres lignes. Si le compte ne lit
   * pas tout (projet et chaque objet, sans condition), la comparaison est dite partielle (`unavailable`), avec les
   * emplacements non comparés, qu'une ligne ait été retirée ou non (la mention ne dépend que de ses permissions).
   * Lecteur de tout le projet : rapport inchangé.
   */
  private filterDivergences(report: DivergenceReport, account: AccessAccount | null): DivergenceReport {
    const doc = this.lookup.item(report.documentId);
    const projectId = doc?.projectId ?? null;
    const readsProject = !!projectId && this.decideFor('projects.get', { projectId }, account).allowed;
    if (readsProject && this.readsEveryItem(account, projectId)) return report;
    const reads = this.itemReader(account, report.divergences.flatMap((d) => (d.itemId ? [d.itemId] : [])));
    // Projet et méthode relus une fois, seulement si un champ doit être examiné.
    let loaded: { def: MethodDefinition; fields: FieldValues } | null | undefined;
    const project = () => {
      if (loaded === undefined) {
        try {
          const p = projectId ? this.s.projects.get(projectId) : null;
          loaded = p ? { def: this.s.projects.methodOf(p), fields: p.fields } : null;
        } catch {
          loaded = null;
        }
      }
      return loaded;
    };
    // Valeur actuelle d'un champ « référence » vers un élément illisible, décidée sur l'identifiant brut seulement ;
    // retirée aussi, par prudence, si la méthode ou la valeur ne peut pas être relue.
    const designatesUnreadable = (d: Divergence): boolean => {
      if (!d.source) return false;
      let field: FieldDef | undefined;
      let raw: unknown;
      if (d.rowKey === null) {
        const p = parseSource(d.source);
        if (!p || !('field' in p)) return false;
        const pr = project();
        if (!pr) return true;
        if (p.scope === 'project') {
          field = pr.def.projectFields.find((f) => f.key === p.field);
          raw = pr.fields[p.field];
        } else {
          field = doc ? findType(pr.def, doc.typeKey)?.fields.find((f) => f.key === p.field) : undefined;
          raw = doc?.subject.fields[p.field];
        }
      } else {
        const p = parseColumn(d.source);
        if (!p || !('field' in p)) return false;
        const row = d.itemId ? this.lookup.item(d.itemId) : null;
        const pr = project();
        if (!row || !pr) return true;
        field = findType(pr.def, row.typeKey)?.fields.find((f) => f.key === p.field);
        raw = row.subject.fields[p.field];
      }
      return field?.type === 'reference' && typeof raw === 'string' && !reads.item(raw);
    };
    const divergences = report.divergences.filter((d) => {
      // Ligne (ajoutée, retirée) ou cellule de liste : seulement pour un élément lisible.
      if (d.rowKey !== null && (!d.itemId || !reads.item(d.itemId))) return false;
      // Liaison de portée projet sans « Lire un projet » : retirée, quelle qu'en soit la nature.
      if (d.rowKey === null && d.source?.startsWith('project.') && !readsProject) return false;
      return !designatesUnreadable(d);
    });
    return { ...report, divergences, unavailable: report.unavailable ?? partialComparison(readsProject) };
  }

  /**
   * Filtrage `history.list` événement par événement pour un compte (factorisé de `filterResult`, revue R2-K-2) :
   * événements des projets dont l'historique est lisible ; hors projet, seulement avec une lecture de tout
   * l'espace (R1-K-5) ; un événement d'un objet reste visible si l'historique de cet objet est lisible (lecture
   * limitée à un type, à un objet, à une règle « @moi ») ; les autres événements des projets non lisibles restent
   * masqués (dont les refus d'autres projets). Lot L5-3b : projet détenu en copie partielle — ses événements
   * reçus (quand il était lu) restent rendus ; objet absent des tables réelles — détenu en copie seulement.
   * Le point s'en sert pour `GET /v1/history` (REP-20261009-2230 §2) : mêmes décisions que le filtre du poste,
   * jamais un événement que le compte ne verrait pas ici.
   */
  private filterHistoryEvents<T extends { projectId: string | null; entityId: string }>(account: AccessAccount | null, events: readonly T[]): T[] {
    const readable = new Map<string, boolean>();
    const canRead = (projectId: string | null) => {
      const key = projectId ?? '';
      if (!readable.has(key)) readable.set(key, this.decideFor('history.list', projectId ? { projectId } : WORKSPACE_TARGET, account).allowed);
      return readable.get(key)!;
    };
    return events.filter((e) => {
      if (canRead(e.projectId)) return true;
      if (!e.projectId) return false;
      if (this.copyProjectHeld(e.projectId)) return true;
      const item = this.lookup.item(e.entityId);
      if (!item) return this.copyItemHeld(e.entityId);
      if (item.projectId !== e.projectId) return false;
      const target: CallTarget = { projectId: item.projectId, typeKey: item.typeKey, objectId: e.entityId, subject: item.subject };
      return this.decideFor('history.list', target, account).allowed;
    });
  }

  /**
   * Historique rendu au point pour le compte d'un jeton (`GET /v1/history`, REP-20261009-2230 §2) : le filtre
   * événement par événement de `filterResult`, pour le compte **actif** désigné (compte du jeton, jamais le compte
   * choisi sur le poste du point — le point sert sous l'identité du demandeur). Compte inconnu ou inactif : la
   * décision sans compte — jamais d'événement rendu par une règle « accordée à tout compte » qui viserait en
   * réalité le choix d'un autre poste.
   */
  filterHistoryForAccount<T extends { projectId: string | null; entityId: string }>(accountId: string, events: readonly T[]): T[] {
    if (!this.isTeam()) return [...events];
    const account = this.load().accounts.find((a) => a.id === accountId && a.active) ?? null;
    return this.filterHistoryEvents(account, events);
  }

  /**
   * Graphe des dépendances masqué pour le compte de l'appel (MC19-K-8). Employé par le filtre de `portfolio.dependencies` ;
   * l'export `.vsdx` lit les dépendances par cet appel (appel imbriqué de la coordination, K-17 close), il est donc
   * masqué de même. Sans effet hors du mode équipe.
   * Règle de la coordination, forme définitive (MC24-K-1, LIV-20261001-2130-K, choix réversible) : une extrémité est
   * en clair **seulement** si (a) le compte peut lire **cet objet** (décision de `items.get`), ou (b) le compte peut lire
   * **le projet de l'objet** (décision de `projects.get`), ou (c) le compte a « Lire les dépendances » attribué **sans
   * condition** et **sur ce projet précisément** (portée de projet). La règle ne dépend pas du projet demandé : le
   * portefeuille entier et l'onglet d'un projet masquent les mêmes objets.
   * Exception (lot L5-5, arbitrage REP-20261009-0940 §4-5) : une **extrémité de remplacement** (charge D8 livrée par le
   * lien — marque structurelle `link_ends`) n'est **jamais** re-masquée : son contenu est déjà la version autorisée
   * minimale (Q-12/Q-13), livrée au poste précisément parce qu'il ne peut pas lire la cible.
   */
  maskDependencies(overview: DependencyOverview, profile: Actor): DependencyOverview {
    if (!this.isTeam()) return overview;
    const account = this.callerAccount(profile.id);
    const itemsGet = ACCESS_RULES.get('items.get')!;
    const projects = new Map<string, boolean>();
    const readsProject = (projectId: string) => {
      if (!projects.has(projectId)) projects.set(projectId, this.readsProjectDependencies(account, projectId));
      return projects.get(projectId)!;
    };
    return maskDependencyOverview(
      overview,
      (end) =>
        this.isReplacementEnd(end.itemId) ||
        this.decideFor('items.get', resolveTarget(itemsGet.target, { id: end.itemId }, this.lookup), account).allowed ||
        readsProject(end.projectId),
    );
  }

  /**
   * Extrémité de remplacement reconnue par sa structure (lot L5-5) : une ligne `link_ends` désigne cet objet cible
   * **et** `items` ne le détient pas — le vrai objet primerait dès qu'il est présent (§D4 ; même condition que
   * `links.list`, `replacementEnds`). Son contenu (référence, titre, état — jamais de nom ni de statut de projet)
   * est la charge minimale autorisée D8, servie par le lien : la masquer retirerait ce que le lien livre déjà.
   */
  private isReplacementEnd(itemId: string): boolean {
    return !!this.s.db.get(
      'SELECT 1 AS x FROM link_ends e WHERE e.item_id = ? AND NOT EXISTS (SELECT 1 FROM items i WHERE i.id = e.item_id) LIMIT 1',
      itemId,
    );
  }

  /**
   * Clauses (b) et (c) du masquage des dépendances (MC23-K-1, MC24-K-1) : le compte lit le projet (`projects.get`), ou
   * « Lire les dépendances » lui est accordé sur ce projet (décision) **et** il le détient par une permission **sans
   * condition** de portée « projet » sur ce projet même. Ni une permission sur l'espace entier, ni une permission sous
   * condition (règle « @moi » ou autre), ne suffit.
   */
  private readsProjectDependencies(account: AccessAccount | null, projectId: string): boolean {
    if (this.decideFor('projects.get', { projectId }, account).allowed) return true;
    if (!account || !this.decideFor('portfolio.dependencies', { projectId }, account).allowed) return false;
    const rule = ACCESS_RULES.get('portfolio.dependencies')!;
    return heldPermissions(this.load(), account.id).some(
      (h) => h.rule === null && h.scope.kind === 'project' && h.scope.projectId === projectId && selectorCovers(h.grant, rule),
    );
  }

  /**
   * Nombre de comptes actifs qui lisent un projet (lot K-14, §9.3) : même décision que `projects.get`, calcul local sur
   * l'état d'accès du poste (répliqué) ; nombre seulement. Espace individuel : aucun lecteur d'équipe (0).
   */
  projectReaderCount(projectId: string): { count: number } {
    if (!this.s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', projectId)) throw new PosError('NOT_FOUND', 'Projet introuvable.');
    if (!this.isTeam()) return { count: 0 };
    const count = this.load().accounts.filter((acc) => acc.active && this.decideFor('projects.get', { projectId }, acc).allowed).length;
    return { count };
  }

  /** Vrai si un nom figure exactement comme valeur (texte ou liste) d'un champ d'objet (valeurs de « @moi »). */
  private nameUsedInItems(name: string): boolean {
    // Titre d'objet compris : une règle peut porter sur `title` (revue R3-K-5).
    if (this.s.db.get('SELECT 1 AS x FROM items WHERE title = ? LIMIT 1', name)) return true;
    const quoted = JSON.stringify(name);
    const rows = this.s.db.all<{ fields: string }>('SELECT fields FROM items WHERE instr(fields, ?) > 0', quoted);
    return rows.some((r) => Object.values(JSON.parse(r.fields) as Record<string, unknown>).some((v) => v === name || (Array.isArray(v) && v.includes(name))));
  }

  /** Vrai si le compte détient une lecture dont la portée effective se trouve dans ce projet (type, objet). */
  private readsWithin(account: AccessAccount | null, projectId: string): boolean {
    if (!account || !account.active) return false;
    const reads = [...ACCESS_RULES.values()].filter((r) => r.status !== 'always' && r.nature === 'read');
    return heldPermissions(this.load(), account.id).some((h) => {
      const inProject =
        (h.scope.kind === 'type' && (!h.scope.projectId || h.scope.projectId === projectId)) ||
        (h.scope.kind === 'object' && (h.scope.projectId ?? this.lookup.item(h.scope.objectId)?.projectId) === projectId);
      return inProject && reads.some((r) => selectorCovers(h.grant, r));
    });
  }

  /**
   * Éléments non supprimés du projet que le compte lit (chantier `acces-resume-projet`) : ceux dont la décision de
   * `items.get` est un accord — même décision et même cible que `accountReadsItem`, dont le point se sert pour ses
   * copies partielles (`authority.ts`, `partialCopies` : objets `deleted_at IS NULL`, jamais un refusé). Une ligne
   * illisible (fiche JSON corrompue) n'est jamais comptée lisible (refus prudent). `limit` arrête l'examen dès ce
   * nombre atteint (appartenance à la liste : un seul suffit).
   *
   * Second tour (charge) : la décision est un accord si et seulement si une permission de `items.get` du compte couvre
   * l'objet (`scopeCovers`) et que sa règle, s'il en a une, est remplie. D'où deux examens, au résultat identique :
   * (1) permissions **sans règle** — appartenance directe en SQL (type ou identifiant de l'objet, `json_valid` pour la
   * ligne illisible), sans décision objet par objet ; (2) permissions **à règle** — décision objet par objet gardée
   * (la règle porte sur les valeurs de l'objet), sur les seuls objets que leur portée vise et que (1) n'a pas comptés.
   */
  private readableItemsOf(account: AccessAccount | null, projectId: string, limit = Number.POSITIVE_INFINITY): { typeKey: string; state: string | null }[] {
    const out: { typeKey: string; state: string | null }[] = [];
    if (!account || !account.active) return out;
    // Portées effectives (intersection attribution × permission, `grantsFor`) qui peuvent couvrir un objet de ce projet.
    const free: ItemCover = { all: false, types: new Set(), objects: new Set() };
    const ruled: ItemCover = { all: false, types: new Set(), objects: new Set() };
    for (const g of grantsFor(this.load(), account.id, ACCESS_RULES.get('items.get')!, UNRESOLVED_NAMES)) {
      const cover = g.rule ? ruled : free;
      const scope = g.scope;
      if (scope.kind === 'workspace' || (scope.kind === 'project' && scope.projectId === projectId)) cover.all = true;
      else if (scope.kind === 'type' && (!scope.projectId || scope.projectId === projectId)) cover.types.add(scope.typeKey);
      else if (scope.kind === 'object' && (!scope.projectId || scope.projectId === projectId)) cover.objects.add(scope.objectId);
    }
    const bounded = Number.isFinite(limit);
    // (1) Sans règle : l'objet est lisible dès que sa portée le couvre (aucune valeur examinée).
    const freeSql = coverSql(free);
    if (freeSql) {
      const rows = this.s.db.all<{ type_key: string; state: string | null }>(
        `SELECT type_key, state FROM items WHERE project_id = ? AND deleted_at IS NULL AND json_valid(fields) AND (${freeSql.sql})${bounded ? ' LIMIT ?' : ''}`,
        projectId,
        ...freeSql.args,
        ...(bounded ? [limit] : []),
      );
      for (const r of rows) out.push({ typeKey: r.type_key, state: r.state });
      if (out.length >= limit || free.all) return out;
    }
    // (2) À règle : décision objet par objet, hors des objets déjà couverts par (1).
    const ruledSql = coverSql(ruled);
    if (!ruledSql) return out;
    const rows = this.s.db.all<{ id: string; type_key: string; title: string; state: string | null; fields: string }>(
      `SELECT id, type_key, title, state, fields FROM items WHERE project_id = ? AND deleted_at IS NULL AND (${ruledSql.sql})${freeSql ? ` AND NOT (${freeSql.sql})` : ''} ORDER BY id`,
      projectId,
      ...ruledSql.args,
      ...(freeSql?.args ?? []),
    );
    for (const r of rows) {
      let fields: FieldValues;
      try {
        fields = JSON.parse(r.fields) as FieldValues;
      } catch {
        continue;
      }
      // Cible de `items.get` telle que `resolveTarget` la construit pour un objet du noyau (`kind: 'item'`).
      const target: CallTarget = { projectId, typeKey: r.type_key, objectId: r.id, subject: { title: r.title, state: r.state, fields } };
      if (!this.decideFor('items.get', target, account).allowed) continue;
      out.push({ typeKey: r.type_key, state: r.state });
      if (out.length >= limit) break;
    }
    return out;
  }

  /**
   * Projet réel figurant dans la liste des projets du compte (`projects.list`) — même règle pour le nom d'un projet
   * dans un refus (R3-K-4, M2R1-K-1), pour la réception affichée et pour les conséquences de l'aperçu : « Lire un
   * projet » accordé, ou une lecture de portée plus étroite (type, objet) dans ce projet (R1-K-8) **qui couvre au
   * moins un élément non supprimé** — un projet dont le compte ne lit aucun objet n'est ni listé, ni nommé (borne
   * d'éléments du point, chantier `acces-resume-projet` ; une lecture « espace » ou « projet » à règle, `partial` au
   * point, n'en fait pas partie ici — voir `filterResult`). Le sens de `projects.get` (« lit le projet entier ») n'est
   * pas changé.
   */
  private listsProject(account: AccessAccount | null, projectId: string): boolean {
    if (this.decideFor('projects.get', { projectId }, account).allowed) return true;
    return this.readsWithin(account, projectId) && this.readableItemsOf(account, projectId, 1).length > 0;
  }

  /**
   * `listsProject` mémorisée pour un appel (un refus nomme le projet de chaque portée de ses rôles, et le projet visé) :
   * une seule décision par projet et par appel, l'examen des éléments compris.
   */
  private listedMemo(account: AccessAccount | null): (projectId: string) => boolean {
    const memo = new Map<string, boolean>();
    return (projectId) => {
      if (!memo.has(projectId)) memo.set(projectId, this.listsProject(account, projectId));
      return memo.get(projectId)!;
    };
  }

  /**
   * Résumé projeté d'un projet que le compte ne lit qu'en partie (chantier `acces-resume-projet` ; R-21, R-48 Q-10
   * « accès partiel en lecture seule », Q-11 « éléments cachés par une règle non copiés ») ; `null` s'il ne figure pas
   * dans sa liste (`listsProject`). Servi : ce que le point sert dans le document `project` d'une copie partielle
   * (identifiant, nom, référence de méthode `{key, version}` — `authority.ts`, `partialCopies`) ; le nom de la
   * méthode (catalogue de l'espace, lisible à toute portée) ; le statut (le filtre `status` du noyau, appliqué avant
   * ce filtrage, le révèle déjà par l'appartenance — le neutraliser ferait mentir l'écran sans rien cacher ; point
   * ouvert) ; des comptes calculés sur les **seuls éléments que le compte lit** (catégorie d'état de la méthode du
   * projet, comme le noyau). Neutre, comme une copie (`projectFromCopy`) : code, description, fiche du projet, phase,
   * auteurs, dates (chaînes vides, jamais une date inventée) et révision. Jamais la marque `copy` : la donnée est
   * réelle (contrat `Project.copy`, réservé aux copies reçues).
   */
  private partialSummary(account: AccessAccount | null, full: ProjectSummary): ProjectSummary | null {
    if (!this.readsWithin(account, full.id)) return null;
    const readable = this.readableItemsOf(account, full.id);
    if (readable.length === 0) return null;
    const def = this.s.projects.methodOf(full);
    const counts = { total: 0, todo: 0, active: 0, done: 0, cancelled: 0, none: 0 };
    for (const i of readable) {
      counts.total += 1;
      counts[stateCategory(def, i.typeKey, i.state) ?? 'none'] += 1;
    }
    return {
      id: full.id,
      code: null,
      name: full.name,
      description: '',
      methodKey: full.methodKey,
      methodVersion: full.methodVersion,
      status: full.status,
      fields: {},
      currentPhase: null,
      createdAt: '',
      createdBy: '',
      updatedAt: '',
      updatedBy: '',
      rev: 1,
      methodName: full.methodName,
      counts,
    };
  }

  /* ------------------------------------------------------------ Réception par le poste (R-48, lot L3) */

  /**
   * Port des invités, fourni par le seul module des réunions (lot L4) ; `null` tant qu'aucun module ne le déclare.
   * C'est le seul chemin d'`access` vers les invitations : jamais de lecture directe des tables `meeting_*`.
   */
  private guestPort(modules: readonly BackendModule[] | undefined): MeetingGuestPorts | null {
    for (const m of modules ?? []) if (m.meetingGuests) return m.meetingGuests;
    return null;
  }

  /**
   * Port des copies partielles détenues par ce poste (`stationCopies`, lot L5-3b) ; `null` tant qu'aucun module ne
   * le déclare (avant L5-3, ou module `sync` absent : jamais accordée — comportement antérieur). Seul chemin
   * d'`access` vers les copies : jamais de lecture directe de `sync_copy_documents` — le port décide, session
   * reliée ici (ses lectures sont fail-closed : une ligne corrompue lève `INTERNAL` plutôt qu'un accord).
   */
  private copiesPort(modules: readonly BackendModule[] | undefined): StationCopiesPorts | null {
    for (const m of modules ?? []) if (m.stationCopies) return m.stationCopies;
    return null;
  }

  /** Présences en copie partielle, reliées à la session — entrée `held` de `copyReadGranted` (lot L5-3b). */
  private copyHeld(copies: StationCopiesPorts) {
    return {
      project: (projectId: string) => copies.projectCopy(this.s, projectId) !== null,
      item: (itemId: string) => copies.itemCopy(this.s, itemId) !== null,
      itemsOf: (projectId: string) => copies.itemCopies(this.s, projectId).length,
      projects: () => copies.projectCopies(this.s).length,
    };
  }

  /**
   * Projet/objet détenu en copie partielle par ce poste (lot L5-3b) — lectures du filtrage des listes, qui n'a pas
   * de paramètre `modules` : le port est relu des modules vus au contrôle de l'appel (`guardModules`, même liste
   * que `ctx.app.modules` ; absent sans `check` préalable — comportement antérieur).
   */
  private copyProjectHeld(projectId: string): boolean {
    // Le réel prime : une copie du même identifiant qu'une ligne réelle n'ouvre rien (§D4) — comme
    // `copyReadGranted` (cible résolue jamais dérivée), la présence réelle garde seule la décision ordinaire.
    return !this.lookup.isProject(projectId) && this.copiesPort(this.guardModules)?.projectCopy(this.s, projectId) != null;
  }

  private copyItemHeld(itemId: string): boolean {
    return !this.lookup.item(itemId) && this.copiesPort(this.guardModules)?.itemCopy(this.s, itemId) != null;
  }

  /** Objets du projet qui sont des réunions (types à trait « réunion » de sa méthode) — sondés par `guestsOf`. */
  private meetingIdsOf(projectId: string): string[] {
    const def = this.s.projects.methodOf(this.s.projects.get(projectId));
    const typeKeys = typesWithTrait(def, 'meeting').map((t) => t.key);
    return typeKeys.length === 0 ? [] : this.s.items.list({ projectId, typeKeys }).map((i) => i.id);
  }

  /**
   * Ce que le poste de ce compte recevrait du projet (R-48 ; arbitrage REP-20261008-1700-K-L3) : `projectReach`, même
   * calcul qu'au point. Compte inconnu ou inactif : `none`. `guest` seulement si le port des invités est fourni (L4).
   */
  accountReach(accountId: string, projectId: string, modules?: readonly BackendModule[]): ProjectReach {
    if (!this.lookup.isProject(projectId)) throw new PosError('NOT_FOUND', 'Projet introuvable.');
    const account = this.load().accounts.find((a) => a.id === accountId) ?? null;
    return this.reachFor(account, projectId, this.guestPort(modules));
  }

  private reachFor(account: AccessAccount | null, projectId: string, guests: MeetingGuestPorts | null): ProjectReach {
    return projectReach({
      state: this.load(),
      account,
      projectId,
      rules: ACCESS_RULES,
      itemProject: (id) => this.lookup.item(id)?.projectId,
      // Les réunions ne sont énumérées que si le port existe : avant L4, `guest` est inatteignable, sans coût.
      meetingIds: guests ? this.meetingIdsOf(projectId) : [],
      guestsOf: guests ? (objectId) => guests.guestsOf(this.s, objectId) : null,
    });
  }

  /**
   * Réception par projet, pour l'aperçu d'un compte (arbitrage point 5) : nom réel si le projet figure dans la liste
   * du compte (même règle que `projects.list` et que le masquage d'un refus) ; projet masqué — « (projet non
   * visible) », jamais d'identifiant — seulement s'il y recevrait quelque chose (partie, invitation) ; un projet
   * masqué qui ne serait pas reçu n'est pas listé. Projets nommés d'abord, masqués ensuite.
   */
  private projectReaches(account: AccessAccount, guests: MeetingGuestPorts | null, lists: (projectId: string) => boolean): ProjectReachEntry[] {
    const rows = this.s.db.all<{ id: string; name: string }>('SELECT id, name FROM projects ORDER BY name COLLATE NOCASE, id');
    const visible: ProjectReachEntry[] = [];
    const masked: ProjectReachEntry[] = [];
    for (const p of rows) {
      const listed = lists(p.id);
      const reach = this.reachFor(account, p.id, guests);
      if (listed) visible.push({ projectId: p.id, projectName: p.name, reach });
      else if (reach !== 'none') masked.push({ projectId: null, projectName: '(projet non visible)', reach });
    }
    return [...visible, ...masked];
  }

  /**
   * Conséquences visibles pour un compte (M2R2-K-6) : règle de la liste des projets (même expression que le filtre de
   * `projects.list` et que le masquage d'un refus) et limite de l'extraction des actions (M2R3-K-1). Nombres seulement.
   */
  private consequences(account: AccessAccount, reach: ProjectReachEntry[], lists: (projectId: string) => boolean): string[] {
    const out: string[] = [];
    if (!account.active) return ['Compte désactivé : toutes ses opérations sont refusées, sa liste des projets est vide.'];
    // Réception par le poste (R-48, lot L3 ; arbitrage point 5) : « partie en lecture seule » et « invité » sont dits.
    const partial = reach.filter((e) => e.reach === 'partial').length;
    const guest = reach.filter((e) => e.reach === 'guest').length;
    if (partial > 0) {
      out.push(
        `${partial} projet${partial > 1 ? 's' : ''} reçu${partial > 1 ? 's' : ''} en partie, en lecture seule : le poste ne recevra que les éléments que ce compte peut lire ; les écritures qu’il y détient ne serviront pas d’un poste à l’autre.`,
      );
    }
    if (guest > 0) {
      out.push(
        `${guest} projet${guest > 1 ? 's' : ''} reçu${guest > 1 ? 's' : ''} en invité : le poste ne recevra que les réunions où ce compte est invité, en lecture seule (invitations listées dans « reçu par le poste » ci-dessous).`,
      );
    }
    const state = this.load();
    const held = heldPermissions(state, account.id);
    const projects = this.s.db.all<{ id: string }>('SELECT id FROM projects').map((p) => p.id);
    const listed = new Set(projects.filter((id) => lists(id)));
    const projectOf = (h: (typeof held)[number]): string | null | undefined =>
      h.scope.kind === 'workspace' ? undefined : h.scope.kind === 'project' ? h.scope.projectId : h.scope.projectId ?? (h.scope.kind === 'object' ? this.lookup.item(h.scope.objectId)?.projectId ?? null : null);
    const touched = new Set<string>();
    for (const h of held) {
      const p = projectOf(h);
      if (p === undefined) projects.forEach((id) => touched.add(id));
      else if (p) touched.add(p);
    }
    const hidden = [...touched].filter((id) => !listed.has(id)).length;
    if (projects.length && listed.size === 0) {
      out.push(`Aucun projet dans la liste de ce compte (il lui faut « Lire un projet », ou une lecture d’un type ou d’un objet qui couvre au moins un élément du projet) : ses refus disent « (projet non visible) »${touched.size ? `, y compris pour ${touched.size === 1 ? 'le projet' : `les ${touched.size} projets`} où il a des droits (écriture seule, règle « @moi »…)` : ''}.`);
    } else if (hidden) {
      out.push(`${hidden} projet${hidden > 1 ? 's' : ''} où ce compte a des droits sans ${hidden > 1 ? 'les' : 'le'} voir dans sa liste (écriture seule, règle « @moi » sur le projet…) : ses refus y disent « (projet non visible) ».`);
    }
    const recordings = [...ACCESS_RULES.values()].filter((r) => r.group === 'recordings' && r.status === 'precise');
    const narrow = held.some((h) => (h.scope.kind === 'object' || h.scope.kind === 'type') && recordings.some((r) => selectorCovers(h.grant, r)));
    if (narrow) {
      out.push('Permissions limitées à un objet ou à un type (une réunion, par exemple) : ce compte peut transcrire un enregistrement de cette réunion, mais préparer ou lancer l’extraction des actions demande « Préparer » ou « Envoyer une demande à un assistant » sur le projet (l’extraction crée des propositions dans le projet).');
    }
    return out;
  }

  /* ------------------------------------------------------------ Mode d'équipe */

  enableTeam(profile: Actor, accountName?: string): AccessStatus {
    if (this.isTeam()) throw new PosError('CONFLICT', 'Cet espace est déjà un espace d’équipe.');
    const name = (accountName ?? profile.name).trim() || profile.name;
    this.write(() => {
      const now = this.s.now();
      const state = this.load();
      const clash = state.accounts.find((a) => a.id !== profile.id && same(a.name, name));
      if (clash) throw new PosError('CONFLICT', `Un autre compte porte déjà le nom « ${name} ». Choisissez un autre nom pour votre compte.`);
      const existing = state.accounts.find((a) => a.id === profile.id);
      if (existing) {
        this.s.db.run('UPDATE access_accounts SET active = 1, name = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', name, now, this.s.actor.name, profile.id);
      } else {
        this.s.db.run(
          'INSERT INTO access_accounts (id, name, active, note, created_at, created_by, updated_at, updated_by) VALUES (?, ?, 1, ?, ?, ?, ?, ?)',
          profile.id,
          name,
          'Premier compte administrateur (passage en équipe).',
          now,
          this.s.actor.name,
          now,
          this.s.actor.name,
        );
        this.s.record({ projectId: null, entityKind: 'access_account', entityId: profile.id, action: 'access.account_created', changes: [{ field: 'name', before: null, after: name }], data: { summary: `Compte « ${name} » créé (premier compte administrateur)` } });
      }
      // Le propriétaire reçoit un rôle qui accorde toutes les capacités sur l'espace (copie du préréglage, modifiable).
      this.state = null;
      const account = this.load().accounts.find((a) => a.id === profile.id)!;
      const full = this.load().assignments.some((asg) => {
        if (asg.accountId !== profile.id || asg.scope.kind !== 'workspace') return false;
        const role = this.load().roles.find((r) => r.id === asg.roleId);
        return !!role?.permissions.some((p) => p.grant.kind === 'all' && p.scope.kind === 'workspace' && !p.rule);
      });
      if (!full) {
        const preset = findPreset('administrateur')!;
        const role = this.insertRole({ name: this.freeRoleName(preset.name), description: preset.description, permissions: preset.permissions, fromPreset: preset.key });
        this.insertAssignment(account, role, { kind: 'workspace' });
      }
      for (const [key, value] of [
        ['team', '1'],
        ['enabled_at', now],
        ['enabled_by', name],
      ] as const) {
        this.s.db.run('INSERT INTO access_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, value);
      }
      this.s.db.run(
        'INSERT INTO access_local_choices (profile_id, account_id, chosen_at) VALUES (?, ?, ?) ON CONFLICT (profile_id) DO UPDATE SET account_id = excluded.account_id, chosen_at = excluded.chosen_at',
        profile.id,
        profile.id,
        now,
      );
      this.s.record({
        projectId: null,
        entityKind: 'workspace',
        entityId: this.s.info.id,
        action: 'access.team_enabled',
        changes: [{ field: 'team', before: false, after: true }],
        data: { summary: `Espace passé en équipe : refus par défaut appliqué ; « ${name} » est le premier compte administrateur` },
      });
      this.invalidate();
    });
    this.syncActor(profile);
    return this.status(profile);
  }

  disableTeam(profile: Actor, reason: string): AccessStatus {
    if (!this.isTeam()) throw new PosError('CONFLICT', 'Cet espace n’est pas un espace d’équipe.');
    this.write(() => {
      // Le mode individuel rend toutes les capacités au poste : réservé à qui les détient déjà sur tout l'espace.
      this.assertDelegation('access.disableTeam', [{ grant: { kind: 'all' }, scope: { kind: 'workspace' }, rule: null }], 'revenir au mode individuel (qui donne toutes les capacités au poste)', null);
      this.s.db.run(`INSERT INTO access_settings (key, value) VALUES ('team', '0') ON CONFLICT (key) DO UPDATE SET value = excluded.value`);
      this.s.record({
        projectId: null,
        entityKind: 'workspace',
        entityId: this.s.info.id,
        action: 'access.team_disabled',
        changes: [{ field: 'team', before: true, after: false }],
        data: { summary: `Retour au mode individuel : « ${reason} » (comptes, rôles, attributions et historique conservés)`, reason },
      });
      this.invalidate();
    });
    this.syncActor(profile);
    return this.status(profile);
  }

  selectAccount(profile: Actor, accountId: string, secret?: string): AccessStatus {
    if (!this.isTeam()) throw new PosError('VALIDATION', 'Cet espace n’est pas un espace d’équipe : il n’y a pas de compte à choisir.');
    const account = this.load().accounts.find((a) => a.id === accountId);
    if (!account) throw new PosError('NOT_FOUND', 'Compte introuvable.');
    if (!account.active) throw new PosError('VALIDATION', `Le compte « ${account.name} » est désactivé : il ne peut pas être choisi.`);
    const before = this.currentAccount(profile.id);
    if (before?.id === account.id && this.pinRequired(account.id) && this.readPinVerifier(account.id) === null) throw this.pinMissingError();
    if (before?.id !== account.id) {
      // CH-96 : l'épreuve locale (code du compte sur ce poste, ou invitation à en poser un sous politique
      // « code exigé ») précède tout changement de compte — jamais d'écriture avant une preuve acceptée.
      this.assertCodeForSelect(profile, account, secret);
      this.write(() => {
        this.s.db.run(
          'INSERT INTO access_local_choices (profile_id, account_id, chosen_at) VALUES (?, ?, ?) ON CONFLICT (profile_id) DO UPDATE SET account_id = excluded.account_id, chosen_at = excluded.chosen_at',
          profile.id,
          account.id,
          this.s.now(),
        );
        this.s.actor = { id: account.id, name: account.name };
        this.s.record({
          projectId: null,
          entityKind: 'access_account',
          entityId: account.id,
          action: 'access.account_selected',
          changes: [{ field: 'currentAccount', before: before?.name ?? null, after: account.name }],
          data: { summary: `Compte « ${account.name} » choisi sur ce poste (profil du poste « ${profile.name} »)` },
        });
      });
    }
    this.syncActor(profile);
    return this.status(profile);
  }

  leaveAccount(profile: Actor): AccessStatus {
    const before = this.currentAccount(profile.id);
    if (before) {
      this.write(() => {
        this.s.db.run('DELETE FROM access_local_choices WHERE profile_id = ?', profile.id);
        this.s.record({
          projectId: null,
          entityKind: 'access_account',
          entityId: before.id,
          action: 'access.account_left',
          data: { summary: `Compte « ${before.name} » quitté sur ce poste` },
        });
      });
    }
    this.syncActor(profile);
    return this.status(profile);
  }

  /* ------------------------------------------------------------ Code local d'un compte (CH-96, SEC-B-15)
   *
   * Un code local ne vit que dans le coffre du poste (`access/pin.<id du compte>` — identifiant, jamais le nom :
   * deux homonymes gardent des codes distincts) sous la forme d'une empreinte scrypt (`pin.ts`). Ni le code ni
   * l'empreinte n'entrent jamais dans l'espace, l'historique, un export ou une opération synchronisée (les
   * paramètres `secret` ne sont jamais transmis à la capture — `SECRET_PARAM`).
   *
   * Vérités et limites écrites : la première pose sur un poste est libre (le compte s'y déclare lui-même — sur
   * un poste partagé, un autre utilisateur peut poser le premier code ; la politique « code exigé » invite
   * chacun à le faire à sa première sélection). Un code oublié se retire par un compte qui détient « Modifier
   * ou désactiver un compte » — aucune porte dérobée : il faut soit le code, soit cette capacité ; le retrait
   * est tracé. Les tentatives sont temporisées progressivement en mémoire de session (philosophie CH-95,
   * bornée, jamais persistée).
   */

  /** Marqueur indépendant du coffre, sans code ni empreinte, non répliqué. */
  private pinRequired(accountId: string): boolean {
    return this.s.db.get(`SELECT 1 FROM access_station_settings WHERE key = ?`, `${PIN_REQUIRED_PREFIX}${accountId}`) !== undefined;
  }

  private rememberPin(accountId: string): void {
    this.s.db.run('INSERT OR IGNORE INTO access_station_settings (key, value) VALUES (?, ?)', `${PIN_REQUIRED_PREFIX}${accountId}`, '1');
  }

  private pinMissingError(): PosError {
    return new PosError('VALIDATION', 'Ce compte reste protégé, mais son code est absent du coffre actif. Rétablissez et déverrouillez le coffre qui contient ce code, ou faites réinitialiser le code par un autre compte autorisé à gérer les comptes. Créer un coffre vide ne retire pas cette protection.', { accountCode: 'missing-verifier' });
  }

  /** Empreinte du code ; les codes antérieurs sont marqués dès leur première lecture réussie. */
  private readPinVerifier(accountId: string): string | null {
    if (!this.secrets) return null;
    // Verrouillé/illisible : propager l'erreur, jamais assimiler à un compte sans code.
    let verifier: string | null;
    try {
      verifier = this.secrets.get(`${PIN_KEY_PREFIX}${accountId}`);
    } catch (e) {
      if (e instanceof PosError && (e.details as { accountCode?: string } | undefined)?.accountCode === 'missing-verifier') {
        this.rememberPin(accountId);
        return null;
      }
      throw e;
    }
    if (verifier !== null) this.rememberPin(accountId);
    else if (this.secrets.get(`access/pin-cleared.${accountId}`) === '1') {
      this.s.db.run('DELETE FROM access_station_settings WHERE key = ?', `${PIN_REQUIRED_PREFIX}${accountId}`);
    }
    return verifier;
  }

  /** Relu à chaque statut : le coffre actif peut changer sans rouvrir l'espace. */
  private pinAccountIds(): Set<string> | null {
    let keys: string[];
    try {
      keys = this.secrets ? [...this.secrets.keys('pin.'), ...this.secrets.keys(PIN_KEY_PREFIX)] : [];
    } catch {
      return null; // Coffre verrouillé/illisible : état indéterminé, jamais « sans code ».
    }
    const out = new Set(this.s.db.all<{ key: string }>('SELECT key FROM access_station_settings WHERE key GLOB ?', `${PIN_REQUIRED_PREFIX}*`).map((r) => r.key.slice(PIN_REQUIRED_PREFIX.length)));
    for (const id of out) {
      if (this.secrets?.get(`access/pin-cleared.${id}`) === '1') {
        this.s.db.run('DELETE FROM access_station_settings WHERE key = ?', `${PIN_REQUIRED_PREFIX}${id}`);
        out.delete(id);
      }
    }
    for (const k of keys) {
      if (!k.startsWith(PIN_KEY_PREFIX)) continue;
      const id = k.slice(PIN_KEY_PREFIX.length);
      // Le coffre contient aussi les codes d'autres espaces : ne marquer que les comptes d'ici.
      if (this.load().accounts.some((a) => a.id === id)) {
        this.rememberPin(id);
        out.add(id);
      }
    }
    return out;
  }

  /** Vrai si le compte choisi sur ce poste peut modifier les comptes (chemin de récupération d'un code oublié). */
  private callerCanManageAccounts(profileId: string): boolean {
    const caller = this.callerAccount(profileId);
    return !!caller && this.decideFor('access.updateAccount', WORKSPACE_TARGET, caller).allowed;
  }

  /** Refuse l'essai tant que la temporisation court (`accountCode: 'throttled'`, `retryAfterMs`). */
  private pinGate(accountId: string): void {
    const f = this.pinFailures.get(accountId);
    if (!f) return;
    const wait = f.notBefore - Date.now();
    if (wait > 0) {
      throw new PosError('VALIDATION', `Trop de tentatives : patientez encore ${Math.ceil(wait / 1000)} s avant de réessayer.`, {
        accountCode: 'throttled',
        retryAfterMs: wait,
      });
    }
  }

  /** Enregistre un échec et rend le délai à attendre avant l'essai suivant (progressif, borné à 30 s). */
  private pinFail(accountId: string): number {
    if (!this.pinFailures.has(accountId) && this.pinFailures.size >= PIN_FAIL_CAP) {
      const oldest = this.pinFailures.keys().next().value;
      if (oldest !== undefined) this.pinFailures.delete(oldest);
    }
    const f = this.pinFailures.get(accountId) ?? { count: 0, notBefore: 0 };
    f.count += 1;
    const delay = Math.min(PIN_FAIL_BASE_MS * 2 ** (f.count - 1), PIN_FAIL_MAX_MS);
    f.notBefore = Date.now() + delay;
    this.pinFailures.delete(accountId);
    this.pinFailures.set(accountId, f);
    return delay;
  }

  /**
   * Épreuve exigée avant le choix d'un compte (CH-96) : code vérifié si le compte en a un, invitation à en
   * poser un sous la politique `require_code` sinon. Aucune écriture n'a lieu tant que l'épreuve n'est pas
   * passée. Un code **fourni** (même inutile) n'est jamais ignoré en silence : faux → refus tracé.
   */
  private assertCodeForSelect(profile: Actor, account: AccessAccount, secret: string | undefined): void {
    const verifier = this.readPinVerifier(account.id);
    if (verifier === null) {
      if (this.pinRequired(account.id)) throw this.pinMissingError();
      if (secret !== undefined) throw this.pinRefusedError(account, profile);
      if (this.stationPolicy()) {
        throw new PosError(
          'VALIDATION',
          `Ce poste exige un code par compte : « ${account.name} » n’en a pas encore ici. Définissez-le pour choisir ce compte (il ne sera demandé que sur ce poste ; le premier code posé déclare le compte comme étant le vôtre).`,
          { accountCode: 'setup-required' },
        );
      }
      return;
    }
    if (secret === undefined) {
      throw new PosError('VALIDATION', `Le compte « ${account.name} » est protégé par un code sur ce poste : indiquez-le pour le choisir.`, { accountCode: 'required' });
    }
    this.pinGate(account.id);
    if (verifyPin(secret, verifier)) {
      this.pinFailures.delete(account.id);
      return;
    }
    const retryAfterMs = this.pinFail(account.id);
    this.recordDenial(ACCESS_RULES.get('access.selectAccount')!, WORKSPACE_TARGET, this.currentAccount(profile.id), `Code local refusé pour le choix du compte « ${account.name} ».`);
    throw new PosError('VALIDATION', 'Code incorrect.', { accountCode: 'invalid', retryAfterMs });
  }

  /** Un code fourni pour un compte qui n'en a pas : refus honnête, jamais ignoré (pas de « vrai de toute façon »). */
  private pinRefusedError(account: AccessAccount, profile: Actor): PosError {
    this.recordDenial(ACCESS_RULES.get('access.selectAccount')!, WORKSPACE_TARGET, this.currentAccount(profile.id), `Code fourni au choix du compte « ${account.name} », qui n’en a pas sur ce poste.`);
    return new PosError('VALIDATION', `Le compte « ${account.name} » n’a pas de code sur ce poste.`, { accountCode: 'unexpected' });
  }

  /**
   * Définit ou change le code local d'un compte (`access.setAccountCode`) : pose libre quand aucun code
   * n'existe ; changement sous preuve du code actuel (`currentSecret`) ou par un compte qui peut modifier
   * les comptes (réinitialisation d'un code oublié — tracée, jamais de passe).
   */
  setAccountCode(profile: Actor, p: { accountId: string; secret: string; currentSecret?: string }): null {
    if (!this.isTeam()) throw new PosError('VALIDATION', 'Cet espace n’est pas un espace d’équipe : il n’y a pas de compte à protéger.');
    const account = this.load().accounts.find((a) => a.id === p.accountId);
    if (!account) throw new PosError('NOT_FOUND', 'Compte introuvable.');
    if (!this.secrets) {
      throw new PosError('UNSUPPORTED', 'Aucun coffre de secrets n’est disponible sur ce poste : le code ne peut pas être conservé (jamais en clair dans l’espace).');
    }
    const verifier = this.readPinVerifier(account.id);
    const byManager = this.callerCanManageAccounts(profile.id);
    const previous = verifier !== null || this.pinRequired(account.id);
    if (previous) {
      if (verifier === null && !byManager) throw this.pinMissingError();
      let proven = false;
      if (p.currentSecret !== undefined && verifier !== null) {
        this.pinGate(account.id);
        if (verifyPin(p.currentSecret, verifier)) {
          proven = true;
          this.pinFailures.delete(account.id);
        } else {
          const retryAfterMs = this.pinFail(account.id);
          if (!byManager) {
            this.recordDenial(ACCESS_RULES.get('access.setAccountCode')!, WORKSPACE_TARGET, this.currentAccount(profile.id), `Code actuel refusé au changement de code du compte « ${account.name} ».`);
            throw new PosError('VALIDATION', 'Code actuel incorrect.', { accountCode: 'invalid', retryAfterMs });
          }
        }
      }
      if (!proven && !byManager) {
        throw new PosError(
          'FORBIDDEN',
          `Changer le code du compte « ${account.name} » demande son code actuel (« code actuel ») ou la capacité de gérer les comptes — chemin prévu pour un code oublié, tracé.`,
          { accountCode: 'current-required' },
        );
      }
    }
    // L'empreinte d'abord : une trace « code défini » sans code posé serait un mensonge ; l'inverse (code posé,
    // trace annulée) reste un fait réel — le code est bien là.
    this.secrets.set(`${PIN_KEY_PREFIX}${account.id}`, makePinVerifier(p.secret));
    this.pinFailures.delete(account.id);
    this.write(() => {
      this.rememberPin(account.id);
      this.s.record({
        projectId: null,
        entityKind: 'access_account',
        entityId: account.id,
        action: 'access.account_code_set',
        changes: [{ field: 'accountCode', before: previous ? 'défini' : null, after: 'défini' }],
        data: { summary: previous ? `Code local du compte « ${account.name} » changé sur ce poste` : `Code local défini pour le compte « ${account.name} » sur ce poste` },
      });
    });
    return null;
  }

  /**
   * Retire le code local d'un compte (`access.clearAccountCode`) : sous preuve du code (`secret`) ou par un
   * compte qui peut modifier les comptes — chemin de récupération d'un code oublié, tracé et sans passe.
   */
  clearAccountCode(profile: Actor, p: { accountId: string; secret?: string }): null {
    if (!this.isTeam()) throw new PosError('VALIDATION', 'Cet espace n’est pas un espace d’équipe : il n’y a pas de compte à protéger.');
    const account = this.load().accounts.find((a) => a.id === p.accountId);
    if (!account) throw new PosError('NOT_FOUND', 'Compte introuvable.');
    const verifier = this.readPinVerifier(account.id);
    if (verifier === null && !this.pinRequired(account.id)) throw new PosError('VALIDATION', `Le compte « ${account.name} » n’a pas de code sur ce poste.`);
    const byManager = this.callerCanManageAccounts(profile.id);
    if (verifier === null && !byManager) throw this.pinMissingError();
    let proven = false;
    if (p.secret !== undefined && verifier !== null) {
      this.pinGate(account.id);
      if (verifyPin(p.secret, verifier)) {
        proven = true;
      } else {
        const retryAfterMs = this.pinFail(account.id);
        this.recordDenial(ACCESS_RULES.get('access.clearAccountCode')!, WORKSPACE_TARGET, this.currentAccount(profile.id), `Code refusé au retrait du code du compte « ${account.name} ».`);
        if (!byManager) throw new PosError('VALIDATION', 'Code incorrect.', { accountCode: 'invalid', retryAfterMs });
      }
    }
    if (!proven && !byManager) {
      throw new PosError(
        'FORBIDDEN',
        `Retirer le code du compte « ${account.name} » demande ce code ou la capacité de gérer les comptes — chemin prévu pour un code oublié, tracé ; aucun autre retrait.`,
        { accountCode: 'current-required' },
      );
    }
    this.secrets!.delete(`${PIN_KEY_PREFIX}${account.id}`);
    this.pinFailures.delete(account.id);
    this.write(() => {
      this.s.db.run('DELETE FROM access_station_settings WHERE key = ?', `${PIN_REQUIRED_PREFIX}${account.id}`);
      this.s.record({
        projectId: null,
        entityKind: 'access_account',
        entityId: account.id,
        action: 'access.account_code_cleared',
        changes: [{ field: 'accountCode', before: 'défini', after: null }],
        data: { summary: `Code local du compte « ${account.name} » retiré sur ce poste${proven ? '' : ' par un compte qui peut modifier les comptes (code oublié ou départ)'}` },
      });
    });
    return null;
  }

  /** Politique du poste pour cet espace : un code local est-il exigé pour choisir un compte (`access_station_settings`). */
  private stationPolicy(): boolean {
    return this.s.db.get<{ value: string }>(`SELECT value FROM access_station_settings WHERE key = 'require_code'`)?.value === '1';
  }

  /** Règle la politique du poste (`access.setStationPolicy`) : donnée propre au poste, tracée, jamais répliquée. */
  setStationPolicy(profile: Actor, requireCode: boolean): AccessStatus {
    if (!this.isTeam()) throw new PosError('VALIDATION', 'Cet espace n’est pas un espace d’équipe : il n’y a pas de compte à choisir.');
    const before = this.stationPolicy();
    this.write(() => {
      this.s.db.run(`INSERT INTO access_station_settings (key, value) VALUES ('require_code', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, requireCode ? '1' : '0');
      this.s.record({
        projectId: null,
        entityKind: 'workspace',
        entityId: this.s.info.id,
        action: 'access.station_policy_set',
        changes: [{ field: 'requireCode', before, after: requireCode }],
        data: {
          summary: `Exigence d’un code local à la sélection d’un compte ${requireCode ? 'activée' : 'désactivée'} sur ce poste (réglage propre au poste ; les codes définis restent exigés)`,
        },
      });
    });
    return this.status(profile);
  }

  /* ------------------------------------------------------------ Comptes */

  accounts(): AccessAccount[] {
    return this.load().accounts;
  }

  createAccount(name: string, note?: string): AccessAccount {
    // Entités des tables répliquées : identifiant par `newEntityId()` (imposé au rejeu, P3-1).
    const id = this.s.newEntityId();
    this.write(() => {
      if (this.load().accounts.some((a) => same(a.name, name))) throw new PosError('CONFLICT', `Un compte porte déjà le nom « ${name} ».`);
      const now = this.s.now();
      this.s.db.run(
        'INSERT INTO access_accounts (id, name, active, note, created_at, created_by, updated_at, updated_by) VALUES (?, ?, 1, ?, ?, ?, ?, ?)',
        id,
        name,
        note ?? '',
        now,
        this.s.actor.name,
        now,
        this.s.actor.name,
      );
      this.s.record({ projectId: null, entityKind: 'access_account', entityId: id, action: 'access.account_created', changes: [{ field: 'name', before: null, after: name }], data: { summary: `Compte « ${name} » créé` } });
      this.invalidate();
    });
    return this.accounts().find((a) => a.id === id)!;
  }

  updateAccount(p: { id: string; rev: number; name?: string | undefined; note?: string | undefined; active?: boolean | undefined }): AccessAccount {
    this.write(() => {
      const current = this.load().accounts.find((a) => a.id === p.id);
      if (!current) throw new PosError('NOT_FOUND', 'Compte introuvable.');
      if (current.rev !== p.rev) throw new PosError('CONFLICT', 'Ce compte a été modifié entre-temps. Rechargez puis recommencez.');
      if (p.name !== undefined && this.load().accounts.some((a) => a.id !== p.id && same(a.name, p.name!))) {
        throw new PosError('CONFLICT', `Un compte porte déjà le nom « ${p.name} ».`);
      }
      const next = { name: p.name ?? current.name, note: p.note ?? current.note, active: p.active ?? current.active };
      const changes = [
        ...(next.name !== current.name ? [{ field: 'name', before: current.name, after: next.name }] : []),
        ...(next.note !== current.note ? [{ field: 'note', before: current.note, after: next.note }] : []),
        ...(next.active !== current.active ? [{ field: 'active', before: current.active, after: next.active }] : []),
      ];
      if (changes.length === 0) return;
      if (next.name !== current.name) {
        // Le nom du compte donne son sens à « @moi » (revues R1-K-2, R2-K-4, décision (a)) : renommer un compte qui détient
        // une règle « @moi », ou lui donner un nom déjà présent comme valeur d'un objet, exige « toutes les capacités ».
        const hasMe = heldPermissions(this.load(), p.id).some((h) => h.rule !== null && JSON.stringify(h.rule).includes(`"${ME}"`));
        const usedName = this.nameUsedInItems(next.name);
        if (hasMe || usedName) {
          this.assertDelegation(
            'access.updateAccount',
            [{ grant: { kind: 'all' }, scope: { kind: 'workspace' }, rule: null }],
            hasMe ? 'renommer un compte qui détient une règle « @moi » (son nom désigne ses objets)' : `donner à ce compte le nom « ${next.name} », déjà utilisé comme valeur d’un objet (règles « @moi »)`,
            null,
          );
        }
      }
      if (next.active !== current.active) {
        // Désactiver retire toutes les permissions du compte, le réactiver les rend : seulement si on les détient soi-même.
        this.assertDelegation('access.updateAccount', heldPermissions(this.load(), p.id), next.active ? 'réactiver ce compte (ses permissions lui seraient rendues)' : 'désactiver ce compte (ses permissions lui seraient retirées)', null);
      }
      this.s.db.run(
        'UPDATE access_accounts SET name = ?, note = ?, active = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?',
        next.name,
        next.note,
        next.active ? 1 : 0,
        this.s.now(),
        this.s.actor.name,
        p.id,
      );
      this.invalidate();
      if (!next.active) this.assertManageable();
      const what = next.active !== current.active ? (next.active ? 'réactivé' : 'désactivé') : 'modifié';
      this.s.record({
        projectId: null,
        entityKind: 'access_account',
        entityId: p.id,
        action: 'access.account_updated',
        changes,
        data: { summary: `Compte « ${next.name} » ${what}${next.name !== current.name ? ` (ancien nom « ${current.name} »)` : ''}` },
      });
    });
    return this.accounts().find((a) => a.id === p.id)!;
  }

  /* ------------------------------------------------------------ Rôles */

  roles(): AccessRole[] {
    return this.load().roles;
  }

  private freeRoleName(base: string): string {
    const names = this.load().roles.map((r) => r.name);
    if (!names.some((n) => same(n, base))) return base;
    for (let i = 2; ; i++) if (!names.some((n) => same(n, `${base} (${i})`))) return `${base} (${i})`;
  }

  /** Contrôle des permissions d'un rôle : capacités, groupes, projets et objets existants. */
  validatePermissions(perms: AccessPermission[]): Issue[] {
    const issues: Issue[] = [];
    const groups = new Set(ACCESS_GROUPS.map((g) => g.key));
    perms.forEach((p, i) => {
      const path = `permissions[${i}]`;
      if (p.grant.kind === 'capability' && !ACCESS_RULES.has(p.grant.method)) issues.push({ path, message: `Capacité inconnue : « ${p.grant.method} ».` });
      if (p.grant.kind === 'group' && !groups.has(p.grant.group)) issues.push({ path, message: `Groupe de capacités inconnu : « ${p.grant.group} ».` });
      const projectId = p.scope.kind === 'project' ? p.scope.projectId : p.scope.kind === 'type' ? p.scope.projectId : undefined;
      if (projectId && !this.lookup.isProject(projectId) && !this.receivedReplayCovers({ projectId })) issues.push({ path, message: `Projet introuvable : ${projectId}.` });
      if (
        p.scope.kind === 'object' &&
        !this.lookup.item(p.scope.objectId) &&
        !this.lookup.isProject(p.scope.objectId) &&
        !this.lookup.projectOfEntity(p.scope.objectId) &&
        !this.receivedReplayCovers(WORKSPACE_TARGET)
      ) {
        issues.push({ path, message: `Objet introuvable : ${p.scope.objectId}.` });
      }
    });
    return issues;
  }

  private insertRole(p: { name: string; description: string; permissions: AccessPermission[]; fromPreset: string | null }): AccessRole {
    const id = this.s.newEntityId();
    const now = this.s.now();
    this.s.db.run(
      'INSERT INTO access_roles (id, name, description, permissions, from_preset, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id,
      p.name,
      p.description,
      JSON.stringify(p.permissions),
      p.fromPreset,
      now,
      this.s.actor.name,
      now,
      this.s.actor.name,
    );
    this.s.record({
      projectId: null,
      entityKind: 'access_role',
      entityId: id,
      action: 'access.role_created',
      changes: [
        { field: 'name', before: null, after: p.name },
        { field: 'permissions', before: null, after: this.permissionTexts(p.permissions) },
      ],
      data: { summary: `Rôle « ${p.name} » créé${p.fromPreset ? ` (copie du préréglage « ${findPreset(p.fromPreset)?.name ?? p.fromPreset} »)` : ''} : ${p.permissions.length} permission(s)` },
    });
    this.invalidate();
    return this.roles().find((r) => r.id === id)!;
  }

  private permissionTexts(perms: AccessPermission[]): string[] {
    return perms.map((p) => permissionText(p, this.labelOf, this.projectName));
  }

  createRole(p: { name: string; description?: string | undefined; permissions?: AccessPermission[] | undefined; fromPreset?: string | undefined; fromRole?: string | undefined }): AccessRole {
    let role!: AccessRole;
    this.write(() => {
      if (this.load().roles.some((r) => same(r.name, p.name))) throw new PosError('CONFLICT', `Un rôle porte déjà le nom « ${p.name} ».`);
      let permissions = p.permissions ?? [];
      let description = p.description ?? '';
      let fromPreset: string | null = null;
      if (p.fromPreset) {
        const preset = findPreset(p.fromPreset);
        if (!preset) throw new PosError('NOT_FOUND', `Préréglage introuvable : « ${p.fromPreset} ».`);
        permissions = p.permissions ?? preset.permissions.map((x) => structuredClone(x));
        description = p.description ?? preset.description;
        fromPreset = preset.key;
      } else if (p.fromRole) {
        const source = this.load().roles.find((r) => r.id === p.fromRole);
        if (!source) throw new PosError('NOT_FOUND', 'Rôle à copier introuvable.');
        permissions = p.permissions ?? structuredClone(source.permissions);
        description = p.description ?? source.description;
      }
      const issues = this.validatePermissions(permissions);
      if (issues.length) throw new PosError('VALIDATION', 'Permissions invalides.', issues);
      this.assertDelegation('access.createRole', AccessService.granted(permissions), 'créer un rôle qui accorde une permission qu’il ne détient pas', null);
      role = this.insertRole({ name: p.name, description, permissions, fromPreset });
    });
    return role;
  }

  updateRole(p: { id: string; rev: number; name?: string | undefined; description?: string | undefined; permissions?: AccessPermission[] | undefined }): AccessRole {
    this.write(() => {
      const current = this.load().roles.find((r) => r.id === p.id);
      if (!current) throw new PosError('NOT_FOUND', 'Rôle introuvable.');
      if (current.rev !== p.rev) throw new PosError('CONFLICT', 'Ce rôle a été modifié entre-temps. Rechargez puis recommencez.');
      if (p.name !== undefined && this.load().roles.some((r) => r.id !== p.id && same(r.name, p.name!))) throw new PosError('CONFLICT', `Un rôle porte déjà le nom « ${p.name} ».`);
      if (p.permissions) {
        const issues = this.validatePermissions(p.permissions);
        if (issues.length) throw new PosError('VALIDATION', 'Permissions invalides.', issues);
      }
      const next = { name: p.name ?? current.name, description: p.description ?? current.description, permissions: p.permissions ?? current.permissions };
      const beforeTexts = this.permissionTexts(current.permissions);
      const afterTexts = this.permissionTexts(next.permissions);
      const permsChanged = JSON.stringify(current.permissions) !== JSON.stringify(next.permissions);
      const changes = [
        ...(next.name !== current.name ? [{ field: 'name', before: current.name, after: next.name }] : []),
        ...(next.description !== current.description ? [{ field: 'description', before: current.description, after: next.description }] : []),
        ...(permsChanged ? [{ field: 'permissions', before: beforeTexts, after: afterTexts }] : []),
      ];
      if (changes.length === 0) return;
      if (permsChanged) {
        const key = (x: AccessPermission) => JSON.stringify(x);
        const before = new Set(current.permissions.map(key));
        const after = new Set(next.permissions.map(key));
        const touched = [...next.permissions.filter((x) => !before.has(key(x))), ...current.permissions.filter((x) => !after.has(key(x)))];
        this.assertDelegation('access.updateRole', AccessService.granted(touched), 'ajouter ou retirer dans ce rôle une permission qu’il ne détient pas', null);
      }
      this.s.db.run(
        'UPDATE access_roles SET name = ?, description = ?, permissions = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?',
        next.name,
        next.description,
        JSON.stringify(next.permissions),
        this.s.now(),
        this.s.actor.name,
        p.id,
      );
      this.invalidate();
      if (permsChanged) this.assertManageable();
      const added = afterTexts.filter((t) => !beforeTexts.includes(t));
      const removed = beforeTexts.filter((t) => !afterTexts.includes(t));
      this.s.record({
        projectId: null,
        entityKind: 'access_role',
        entityId: p.id,
        action: 'access.role_updated',
        changes,
        data: {
          summary: `Rôle « ${next.name} » modifié${added.length ? ` ; ajout : ${added.join(' ; ')}` : ''}${removed.length ? ` ; retrait : ${removed.join(' ; ')}` : ''}`,
        },
      });
    });
    return this.roles().find((r) => r.id === p.id)!;
  }

  deleteRole(id: string, rev: number): null {
    this.write(() => {
      const current = this.load().roles.find((r) => r.id === id);
      if (!current) throw new PosError('NOT_FOUND', 'Rôle introuvable.');
      if (current.rev !== rev) throw new PosError('CONFLICT', 'Ce rôle a été modifié entre-temps. Rechargez puis recommencez.');
      const used = this.load().assignments.filter((a) => a.roleId === id).length;
      if (used > 0) throw new PosError('CONFLICT', `Le rôle « ${current.name} » est attribué ${used} fois : retirez d’abord ses attributions.`);
      this.s.db.run('DELETE FROM access_roles WHERE id = ?', id);
      this.s.record({
        projectId: null,
        entityKind: 'access_role',
        entityId: id,
        action: 'access.role_deleted',
        changes: [
          { field: 'name', before: current.name, after: null },
          { field: 'permissions', before: this.permissionTexts(current.permissions), after: null },
        ],
        data: { summary: `Rôle « ${current.name} » supprimé` },
      });
      this.invalidate();
    });
    return null;
  }

  /* ------------------------------------------------------------ Attributions */

  assignments(): AccessAssignment[] {
    return this.load().assignments;
  }

  private insertAssignment(account: AccessAccount, role: AccessRole, scope: AssignmentScope): AccessAssignment {
    const id = this.s.newEntityId();
    this.s.db.run(
      'INSERT INTO access_assignments (id, account_id, role_id, scope_kind, project_id, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
      id,
      account.id,
      role.id,
      scope.kind,
      scope.kind === 'project' ? scope.projectId : '',
      this.s.now(),
      this.s.actor.name,
    );
    const where = scopeText(scope, this.projectName);
    this.s.record({
      projectId: scope.kind === 'project' ? scope.projectId : null,
      entityKind: 'access_assignment',
      entityId: id,
      action: 'access.assigned',
      changes: [{ field: 'assignment', before: null, after: `${account.name} — ${role.name} — ${where}` }],
      data: { summary: `Rôle « ${role.name} » attribué à « ${account.name} » sur ${where}`, accountId: account.id, roleId: role.id },
    });
    this.invalidate();
    return this.assignments().find((a) => a.id === id)!;
  }

  assign(accountId: string, roleId: string, scope: AssignmentScope): AccessAssignment {
    let out!: AccessAssignment;
    this.write(() => {
      const state = this.load();
      const account = state.accounts.find((a) => a.id === accountId);
      if (!account) throw new PosError('NOT_FOUND', 'Compte introuvable.');
      const role = state.roles.find((r) => r.id === roleId);
      if (!role) throw new PosError('NOT_FOUND', 'Rôle introuvable.');
      // Existence du projet cible : pas re-vérifiée pour un rejeu reçu couvrant la cible (lot L3.3, « le point
      // fait foi » — un poste qui ne détient pas le projet applique quand même l'attribution décidée au point).
      if (scope.kind === 'project' && !this.lookup.isProject(scope.projectId) && !this.receivedReplayCovers({ projectId: scope.projectId })) throw new PosError('NOT_FOUND', 'Projet introuvable.');
      const dup = state.assignments.some(
        (a) => a.accountId === accountId && a.roleId === roleId && a.scope.kind === scope.kind && (scope.kind === 'workspace' || (a.scope.kind === 'project' && a.scope.projectId === scope.projectId)),
      );
      if (dup) throw new PosError('CONFLICT', `« ${account.name} » a déjà le rôle « ${role.name} » sur ${scopeText(scope, this.projectName)}.`);
      const wanted = role.permissions.map((x) => asGranted(x, scope)).filter((x): x is GrantedPermission => x !== null);
      this.assertDelegation('access.assign', wanted, `attribuer le rôle « ${role.name} » sur ${scopeText(scope, this.projectName)}`, scope.kind === 'project' ? scope.projectId : null);
      out = this.insertAssignment(account, role, scope);
    });
    return out;
  }

  unassign(id: string): null {
    this.write(() => {
      const state = this.load();
      const asg = state.assignments.find((a) => a.id === id);
      if (!asg) throw new PosError('NOT_FOUND', 'Attribution introuvable.');
      const account = state.accounts.find((a) => a.id === asg.accountId);
      const role = state.roles.find((r) => r.id === asg.roleId);
      const wanted = (role?.permissions ?? []).map((x) => asGranted(x, asg.scope)).filter((x): x is GrantedPermission => x !== null);
      this.assertDelegation('access.unassign', wanted, `retirer le rôle « ${role?.name ?? '?'} » sur ${scopeText(asg.scope, this.projectName)}`, asg.scope.kind === 'project' ? asg.scope.projectId : null);
      this.s.db.run('DELETE FROM access_assignments WHERE id = ?', id);
      this.invalidate();
      this.assertManageable();
      const where = scopeText(asg.scope, this.projectName);
      this.s.record({
        projectId: asg.scope.kind === 'project' ? asg.scope.projectId : null,
        entityKind: 'access_assignment',
        entityId: id,
        action: 'access.unassigned',
        changes: [{ field: 'assignment', before: `${account?.name} — ${role?.name} — ${where}`, after: null }],
        data: { summary: `Rôle « ${role?.name ?? '?'} » retiré à « ${account?.name ?? '?'} » sur ${where}`, accountId: asg.accountId, roleId: asg.roleId },
      });
    });
    return null;
  }

  /**
   * Anti-blocage : en mode équipe, au moins un compte actif doit garder la gestion des droits sur tout l'espace ;
   * sinon le changement est refusé (et annulé par la transaction).
   */
  private assertManageable(): void {
    if (!this.isTeam()) return;
    const state = this.load();
    const active = state.accounts.filter((a) => a.active);
    const manages = active.some((a) => this.decideFor(MANAGE_CAPABILITY, WORKSPACE_TARGET, a).allowed);
    // Avec la règle anti-élévation, seul un compte qui détient « toutes les capacités » sur tout l'espace peut les rendre
    // (ou revenir au mode individuel) : il doit toujours en rester un actif (revue R1-K-1).
    const holdsAll = active.some((a) => heldPermissions(state, a.id).some((h) => h.grant.kind === 'all' && h.scope.kind === 'workspace' && h.rule === null));
    if (!manages || !holdsAll) {
      throw new PosError(
        'VALIDATION',
        'Changement refusé : après lui, plus aucun compte actif ne détiendrait « toutes les capacités » sur tout l’espace et la gestion des droits (« Attribuer un rôle »). Personne ne pourrait plus les rendre ni revenir au mode individuel. Gardez au moins un compte actif qui les détient, sans règle.',
      );
    }
  }

  /* ------------------------------------------------------------ Aperçu */

  /**
   * Aperçu demandé pour le compte choisi sur ce poste (second tour d'`acces-resume-projet`) : `access.myPermissions`,
   * ou `access.effective` du compte courant lui-même (profil vu au dernier contrôle d'appel, `guardProfileId`). Ses
   * textes ne nomment alors que les projets de sa liste, comme ses refus (`check`). Sans compte en mode équipe (aucun
   * choix sur le poste — `access.effective` exige un compte) : liste vide, aucun nom. Vue d'un autre compte par un
   * gestionnaire : noms réels, inchangée.
   */
  private ownView(account: AccessAccount | null): boolean {
    if (!this.isTeam()) return false;
    if (!account) return true;
    return this.guardProfileId !== null && this.currentAccount(this.guardProfileId)?.id === account.id;
  }

  /**
   * Aperçu d'un compte ; sans compte en mode individuel : le propriétaire a toutes les capacités. `modules` : modules
   * installés (pour le port `guestsOf`, lot L4) — interne, hors du contrat d'appel.
   */
  effective(accountId: string | null, projectId?: string, modules?: readonly BackendModule[]): EffectivePermissions {
    const account = accountId ? this.load().accounts.find((a) => a.id === accountId) : null;
    if (accountId && !account) throw new PosError('NOT_FOUND', 'Compte introuvable.');
    const copies = this.copiesPort(modules);
    const copy = projectId && !this.lookup.isProject(projectId) ? copies?.projectCopy(this.s, projectId) : null;
    if (projectId && !this.lookup.isProject(projectId) && !copy) throw new PosError('NOT_FOUND', 'Projet introuvable.');
    const state = this.load();
    const individual = !this.isTeam() && !accountId;
    // Liste des projets du compte affiché, une fois par aperçu : réception, conséquences et noms (second tour).
    const lists = this.listedMemo(account ?? null);
    const own = this.ownView(account ?? null);
    const names = new Map<string, string>();
    const projectName: ProjectNames = (id) => {
      if (!names.has(id)) names.set(id, own && !lists(id) ? MASKED_PROJECT : this.projectName(id));
      return names.get(id)!;
    };
    const capabilities = [...ACCESS_RULES.values()].map((rule) => {
      const ordinary = individual
        ? { method: rule.method, label: rule.label, nature: rule.nature, group: rule.group, status: rule.status, decision: 'granted' as const, reasons: [], explanation: 'Mode individuel : le propriétaire de l’espace a toutes les capacités.' }
        : effectiveCapability({ rule, account: account ?? null, state, projectName, projectId: projectId ?? null });
      if (!copy || rule.status === 'always') return ordinary;
      const granted = copies && copyReadGranted({
        account: individual ? { id: this.s.actor.id, active: true } : account ?? null,
        method: rule.method,
        rule,
        target: { projectId: null, unresolved: copy.projectId },
        held: this.copyHeld(copies),
      });
      return {
        ...ordinary,
        decision: granted ? 'granted' as const : 'denied' as const,
        reasons: [],
        explanation: granted
          ? 'Lecture de la copie partielle reçue sur ce poste ; seuls les éléments copiés sont accessibles.'
          : 'Cette copie partielle est en lecture seule ; cette opération ne fait pas partie des lectures disponibles sur la copie.',
      };
    });
    const counts = { always: 0, granted: 0, partial: 0, denied: 0 };
    for (const c of capabilities) counts[c.decision] += 1;
    const reach = this.isTeam() && account ? this.projectReaches(account, this.guestPort(modules), lists) : [];
    return {
      notices: ACCESS_NOTICES,
      consequences: this.isTeam() && account ? this.consequences(account, reach, lists) : [],
      account: account ? { id: account.id, name: account.name, active: account.active } : null,
      // Copie détenue par ce poste : son nom (la copie reçue est l'autorisation) ; sinon même nom que les textes.
      target: projectId ? { kind: 'project', projectId, projectName: copy?.name ?? projectName(projectId) } : { kind: 'workspace' },
      capabilities,
      counts,
      reach,
    };
  }
}

/**
 * Lectures qui couvrent un fichier de l'espace (revue M2-K-1) : celles de l'élément dont il dépend, d'après le dossier
 * des fichiers gérés, et « Ouvrir un fichier de l'espace ». Un fichier sans élément connu : cette dernière seule.
 */
export function fileReaders(rel: string | null | undefined): string[] {
  const folder = rel?.split('/')[0] === 'files' ? rel.split('/')[1] : undefined;
  const byFolder: Record<string, string[]> = {
    documents: ['items.get', 'documents.get', 'documents.pathToOpen'],
    meetings: ['items.get', 'meetings.get'],
    imports: ['imports.get'],
    connectors: ['connectors.get'],
  };
  return [...(folder ? byFolder[folder] ?? [] : []), 'shell.openPath'];
}

