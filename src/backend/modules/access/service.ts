/**
 * Service du module « access » (chantier K, UC-36) : mode d'équipe, comptes, rôles, attributions, compte choisi sur le
 * poste, décision d'accès et audit. Toute écriture passe par `tx()` et `record()` (historique en ajout seul) ; chaque
 * refus est tracé (`access.denied`). Aucun secret ni empreinte d'authentification n'est stocké dans l'espace.
 *
 * Limite écrite : sans point de synchronisation (lot C3), le contrôle est local ; il ne protège pas contre une personne
 * qui accède directement aux fichiers de l'espace, et le choix du compte n'est pas authentifié.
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
import type { Actor, FieldValues } from '../../../core/contracts/entities';
import type { DependencyOverview } from '../../../core/contracts/api/portfolio';
import { typesWithTrait } from '../../../core/domain/method-model';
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
  selectorCovers,
  ME,
  maskDependencyOverview,
  type GrantedPermission,
  scopeText,
  type AccessState,
  type CallTarget,
  type CapabilityRule,
  type TargetLookup,
} from '../../../core/access';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, MeetingGuestPorts, ServiceWriteDecision, ServiceWriteInput, StationCopiesPorts } from '../types';
import { relativeWithin } from '../../util/paths';
import { copyReadGranted, guestReadGranted, projectReach } from './reach';

/** Règles de toutes les méthodes connues (catalogue déduit, RC-03), calculées une fois. */
export const ACCESS_RULES: Map<string, CapabilityRule> = buildRules(API_MODULE_PARAMS);

export const LIMIT_NOTICE =
  'Contrôle local : il guide chaque membre et trace les refus, mais il ne protège pas contre une personne qui accède directement aux fichiers de l’espace. Le choix du compte sur ce poste n’est pas authentifié. Avec un point de synchronisation, chaque opération envoyée est revalidée par le point pour le compte de son jeton (jeton par compte) ; sans point, le contrôle reste local.';

/** Règles et limites à lire avec l'aperçu des permissions (relance 1 : élévation, K-4, K-5, fichiers). */
export const ACCESS_NOTICES: string[] = [
  'Pas d’élévation de privilèges : un compte n’accorde, ne modifie ou ne retire (rôles, attributions, activation d’un compte) que des permissions qu’il détient lui-même, sur la même portée ou une portée plus étroite ; « toutes les capacités », donc un rôle administrateur, ne s’accorde que par un compte qui les détient sur tout l’espace ; le retour au mode individuel aussi, ainsi que le renommage d’un compte qui détient une règle « @moi » ou vers un nom déjà utilisé comme valeur d’un objet. Au moins un compte actif garde toujours « toutes les capacités » sur tout l’espace.',
  'Limites de la délégation : une règle « @moi » accordée à un autre compte s’applique aux objets de ce compte ; un groupe ou une nature est contrôlé sur le catalogue du jour (une méthode précisée plus tard dans ce groupe sera accordée par le rôle).',
  'Écritures indirectes : pour un connecteur, un import, une extension ou un assistant, la permission de l’opération globale est exigée, puis chaque objet écrit par le noyau est contrôlé pour le compte qui a configuré ou lancé l’opération (écart EC-44, mission 3). Limite : un module qui écrit sans passer par ce contrôle y échappe (mécanisme coopératif) ; les définitions de l’espace (méthodes) n’y passent pas.',
  'Listes filtrées : projets (lisibles, ou avec une lecture limitée à un type ou un objet du projet), historique (événements des projets lisibles ; hors projet, lecture de tout l’espace), cibles de dépendance (projets lisibles). Dépendances (onglet et graphe exporté) : un objet n’y est nommé que si le compte peut lire cet objet, ou son projet, ou a « Lire les dépendances » attribué sans condition sur ce projet précisément ; sinon il est présenté comme « élément d’un projet non accessible », dans l’onglet d’un projet comme dans le portefeuille entier (une permission sur tout l’espace ou sous condition ne suffit pas). Non filtrées : les définitions de l’espace (méthodes, modèles de documents, exemples de configuration des réunions, origine des contributions d’extension), visibles avec une lecture sur n’importe quelle portée.',
  'Fichiers (ouvrir, montrer dans le dossier, examiner, fichier source copié par une pièce jointe, un import, une nouvelle version ou un connecteur) : chemin réel dans le dossier de l’espace (règle commune) ; portée du projet de l’élément dont l’identifiant figure dans le chemin ; un modèle de document connu de l’historique est accordé par une lecture sur n’importe quelle portée ; un autre fichier de l’espace sans élément connu (base…) exige une lecture sur tout l’espace ; un fichier source copié doit être couvert par une lecture de l’élément dont il dépend ; un fichier hors de l’espace ne s’ouvre pas, mais peut être examiné ou copié. Un refus ne nomme pas un projet absent de la liste des projets du compte. Limite : un chemin réseau vers le poste lui-même (\\\\localhost\\C$\\…) ou un lecteur substitué est vu hors de l’espace ; sous macOS, la casse n’est pas ignorée.',
  'Liste des projets et refus : un compte voit un projet dans sa liste s’il peut « Lire un projet » ou lire un type ou un objet de ce projet ; un refus ne nomme que les projets de cette liste. Un compte en écriture seule, ou qui lit un projet sous une règle « @moi », peut donc lire ou écrire dans un projet absent de sa liste : ses refus y disent « (projet non visible) ». Les conséquences pour le compte affiché sont indiquées au-dessus de l’aperçu.',
  'Enregistrements et extraction des actions : une permission limitée à une réunion (objet) ou au type « réunion » couvre ses enregistrements et transcriptions, et donc leur transcription ; préparer ou lancer l’extraction des actions par un assistant demande « Préparer » ou « Envoyer une demande à un assistant » sur le projet, parce qu’elle crée des propositions dans le projet.',
  LIMIT_NOTICE,
];

/** Délai pendant lequel un refus identique n'est pas réinscrit (le suivant indique le nombre de répétitions). */
const DENIAL_REPEAT_MS = 60_000;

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

  constructor(private readonly s: WorkspaceSession) {}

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
    return this.currentAccount(profileId);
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
    const visible = (id: string) => this.decideFor('projects.get', { projectId: id }, account).allowed || this.readsWithin(account, id);
    const verdict = decideServiceWrite({
      rule: ACCESS_RULES.get(input.method),
      method: input.method,
      operationKind: input.operation.kind,
      operationAccountName: input.operation.accountName,
      account,
      target,
      state,
      projectName: (id) => (visible(id) ? this.projectName(id) : '(projet non visible)'),
    });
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
    const canManage = !t.team || (!!current && this.decideFor(MANAGE_CAPABILITY, WORKSPACE_TARGET, current).allowed);
    return {
      team: t.team,
      enabledAt: t.enabledAt,
      enabledBy: t.enabledBy,
      currentAccount: current && current.active ? { id: current.id, name: current.name } : null,
      selectableAccounts: t.team ? this.load().accounts.filter((a) => a.active).map((a) => ({ id: a.id, name: a.name })) : [],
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

  private decideFor(method: string, target: CallTarget, account: AccessAccount | null) {
    const rule = ACCESS_RULES.get(method)!;
    return decide({ rule, target, account, state: this.load(), projectName: this.projectName });
  }

  /* ------------------------------------------------------------ Contrôle d'un appel */

  /** Contrôle d'un appel d'API en mode équipe : lève `FORBIDDEN` avec une explication, et trace le refus. */
  check(method: string, params: unknown, profile: Actor, modules: readonly BackendModule[] = []): void {
    if (!this.isTeam()) return;
    this.guardModules = modules; // même liste que `ctx.app.modules` — relue par `filterResult` (copies, L5-3b).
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
    // figure dans la liste des projets du compte (même règle que `filterResult`) ; sinon message neutre. La trace du refus
    // garde le projet réel.
    const visible = (id: string) => this.decideFor('projects.get', { projectId: id }, account).allowed || this.readsWithin(account, id);
    const shownName = (id: string) => (visible(id) ? this.projectName(id) : '(projet non visible)');
    let decision = decide({ rule, target, account, state: this.load(), projectName: shownName });
    let refusedTarget = target;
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
        decide({ rule: ACCESS_RULES.get(m)!, target: fileTarget, account, state: this.load(), projectName: shownName }).allowed,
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
        break;
      }
    }
    if (decision.allowed) return;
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
   * garde que ceux que le compte peut lire (« Lire un projet »). Les autres listes de l'espace accordées à toute portée
   * sont des définitions de l'espace (méthodes, modèles), non filtrées (limite écrite dans l'aperçu).
   */
  filterResult(method: string, result: unknown, profile: Actor): unknown {
    if (!this.isTeam()) return result;
    // Graphe des dépendances (MC19-K-8) : extrémités d'un projet illisible masquées.
    if (method === 'portfolio.dependencies' && result && typeof result === 'object') return this.maskDependencies(result as DependencyOverview, profile);
    if (!Array.isArray(result)) return result;
    const account = this.callerAccount(profile.id);
    const readable = new Map<string, boolean>();
    const canRead = (method: string, projectId: string | null) => {
      const key = `${method}|${projectId}`;
      if (!readable.has(key)) readable.set(key, this.decideFor(method, projectId ? { projectId } : WORKSPACE_TARGET, account).allowed);
      return readable.get(key)!;
    };
    switch (method) {
      case 'projects.list':
        // Projet gardé s'il est lisible, ou si le compte y a une lecture de portée plus étroite (type, objet) (R1-K-8) ;
        // ou s'il est détenu en copie partielle par ce poste (lot L5-3b — la copie reçue est l'autorisation).
        return result.filter((p: { id: string }) => canRead('projects.get', p.id) || this.readsWithin(account, p.id) || this.copyProjectHeld(p.id));
      case 'history.list':
        // Même règle événement par événement que `filterHistoryEvents` (factorisée pour `GET /v1/history` du point).
        return this.filterHistoryEvents(account, result as { projectId: string | null; entityId: string }[]);
      case 'portfolio.targets':
        // Objets candidats des seuls projets lisibles (R1-K-6).
        return result.filter((t: { projectId?: string }) => !t.projectId || canRead('projects.get', t.projectId));
      default:
        return result;
    }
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
  private projectReaches(account: AccessAccount, guests: MeetingGuestPorts | null): ProjectReachEntry[] {
    const rows = this.s.db.all<{ id: string; name: string }>('SELECT id, name FROM projects ORDER BY name COLLATE NOCASE, id');
    const visible: ProjectReachEntry[] = [];
    const masked: ProjectReachEntry[] = [];
    for (const p of rows) {
      const listed = this.decideFor('projects.get', { projectId: p.id }, account).allowed || this.readsWithin(account, p.id);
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
  private consequences(account: AccessAccount, reach: ProjectReachEntry[]): string[] {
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
    const listed = new Set(projects.filter((id) => this.decideFor('projects.get', { projectId: id }, account).allowed || this.readsWithin(account, id)));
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
      out.push(`Aucun projet dans la liste de ce compte (il lui faut « Lire un projet » ou une lecture d’un type ou d’un objet du projet) : ses refus disent « (projet non visible) »${touched.size ? `, y compris pour ${touched.size === 1 ? 'le projet' : `les ${touched.size} projets`} où il a des droits (écriture seule, règle « @moi »…)` : ''}.`);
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

  selectAccount(profile: Actor, accountId: string): AccessStatus {
    if (!this.isTeam()) throw new PosError('VALIDATION', 'Cet espace n’est pas un espace d’équipe : il n’y a pas de compte à choisir.');
    const account = this.load().accounts.find((a) => a.id === accountId);
    if (!account) throw new PosError('NOT_FOUND', 'Compte introuvable.');
    if (!account.active) throw new PosError('VALIDATION', `Le compte « ${account.name} » est désactivé : il ne peut pas être choisi.`);
    const before = this.currentAccount(profile.id);
    if (before?.id !== account.id) {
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
   * Aperçu d'un compte ; sans compte en mode individuel : le propriétaire a toutes les capacités. `modules` : modules
   * installés (pour le port `guestsOf`, lot L4) — interne, hors du contrat d'appel.
   */
  effective(accountId: string | null, projectId?: string, modules?: readonly BackendModule[]): EffectivePermissions {
    const account = accountId ? this.load().accounts.find((a) => a.id === accountId) : null;
    if (accountId && !account) throw new PosError('NOT_FOUND', 'Compte introuvable.');
    if (projectId && !this.lookup.isProject(projectId)) throw new PosError('NOT_FOUND', 'Projet introuvable.');
    const state = this.load();
    const individual = !this.isTeam() && !accountId;
    const capabilities = [...ACCESS_RULES.values()].map((rule) =>
      individual
        ? { method: rule.method, label: rule.label, nature: rule.nature, group: rule.group, status: rule.status, decision: 'granted' as const, reasons: [], explanation: 'Mode individuel : le propriétaire de l’espace a toutes les capacités.' }
        : effectiveCapability({ rule, account: account ?? null, state, projectName: this.projectName, projectId: projectId ?? null }),
    );
    const counts = { always: 0, granted: 0, partial: 0, denied: 0 };
    for (const c of capabilities) counts[c.decision] += 1;
    const reach = this.isTeam() && account ? this.projectReaches(account, this.guestPort(modules)) : [];
    return {
      notices: ACCESS_NOTICES,
      consequences: this.isTeam() && account ? this.consequences(account, reach) : [],
      account: account ? { id: account.id, name: account.name, active: account.active } : null,
      target: projectId ? { kind: 'project', projectId, projectName: this.projectName(projectId) } : { kind: 'workspace' },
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

