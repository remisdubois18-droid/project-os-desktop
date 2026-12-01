/**
 * Module backend « access » — responsable : Chantier K — Collaboration (UC-36, préparation d'UC-42).
 * Migrations : identifiants `access.NNNN_nom`. Méthodes d'API : `access.*` (contrat : src/core/contracts/api/access.ts).
 * Point d'application des permissions : crochet `guardApi` (src/backend/modules/types.ts), appelé pour tout appel d'API.
 *
 * Mode individuel (aucun passage en équipe) : le crochet ne fait rien, comportement strictement inchangé. Mode équipe :
 * refus par défaut, décision par `src/core/access` (catalogue déduit, RC-03), refus expliqué (`FORBIDDEN`) et tracé.
 *
 * CH-96 (SEC-B-15) : code local d'un compte sur le poste — la vue du coffre `ctx.secrets` (clés `access/…`,
 * empreinte scrypt seulement) est passée au service à chaque point d'entrée contextué ; `onSessionOpen` peut créer
 * l'instance sans contexte, `attachSecrets` la complète ensuite.
 */
import type { AccessApi } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import type { SecretStore } from '../../app/secrets';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { accessMigrations } from './migrations';
import { AccessService, ACCESS_RULES, INVITATION_EVENT_KIND, RECOVERY_EVENT_KIND, type CodeRequirementMode } from './service';
import { ACCESS_GROUPS, ACCESS_PRESETS, catalogEntries } from '../../../core/access';

/**
 * Service du module pour une session d'espace. `secrets` : vue du coffre limitée au module (`ctx.secrets`) ;
 * sans contexte (point de synchronisation, `onSessionOpen`), le service fonctionne sans coffre — aucun code
 * local n'y est alors possible, conformément à son absence d'usage.
 */
export const accessService = (s: WorkspaceSession, secrets?: SecretStore, codeRequirement?: CodeRequirementMode): AccessService => {
  const svc = s.service('access', (x) => new AccessService(x, secrets));
  if (secrets) svc.attachSecrets(secrets);
  if (codeRequirement) svc.setCodeRequirementMode(codeRequirement);
  return svc;
};

/** Appels exemptés de la garde par compte attendu : ils relisent ou changent le compte courant de l'écran. */
const ACCOUNT_REFRESH_METHODS: ReadonlySet<string> = new Set(['access.status', 'access.myPermissions', 'access.selectAccount', 'access.leaveAccount', 'access.claimAccount', 'access.recoverAdministrator']);

function createAccessHandlers(ctx: ModuleContext): Handlers<keyof AccessApi & string> {
  // Décision des écritures de service (point 4 de la mission 3 ; D3-3, EC-44) : installée par ce seul module ; en mode
  // individuel, elle permet tout (comportement inchangé).
  ctx.writes.setAuthorizer((input, session) => accessService(session, ctx.secrets).authorizeServiceWrite(input));
  const svc = () => accessService(ctx.requireSession(), ctx.secrets, ctx.app.opts.codeRequirement);
  const profile = () => ctx.app.profile();
  return {
    'access.status': () => svc().status(profile()),
    'access.enableTeam': (p) => svc().enableTeam(profile(), p.accountName),
    'access.disableTeam': async (p) => {
      // Mission 3 : le retour au mode individuel n'est pas répliqué (non capté) ; il est refusé tant que ce poste est
      // inscrit au point (il divergerait des autres postes). Nœud lu par la méthode du module `sync` (A3L-3).
      const node = await ctx.app.call('sync.node');
      if (node.state === 'registered') {
        throw new PosError('VALIDATION', 'Ce poste est inscrit au point de synchronisation de l’équipe : oubliez d’abord le point (« Point de synchronisation »), puis revenez au mode individuel.');
      }
      return svc().disableTeam(profile(), p.reason);
    },
    'access.selectAccount': (p) => svc().selectAccount(profile(), p.accountId, p.secret),
    'access.leaveAccount': () => svc().leaveAccount(profile()),
    'access.setAccountCode': (p) => svc().setAccountCode(profile(), p),
    'access.clearAccountCode': (p) => svc().clearAccountCode(profile(), p),
    'access.setStationPolicy': (p) => svc().setStationPolicy(profile(), p),
    'access.issueInvitation': (p) => svc().issueInvitation(profile(), p),
    'access.revokeInvitation': (p) => svc().revokeInvitation(profile(), p),
    'access.claimAccount': async (p) => {
      // D-G : le titulaire du jeton du point **confirmé** (nœud du coffre, `sync.node`) prend son compte sans invitation.
      // Toute autre situation (point absent, titulaire inconnu, lecture impossible) : l'invitation est exigée.
      let holder: string | null = null;
      try {
        const node = await ctx.app.call('sync.node');
        holder = node.state === 'registered' ? (node.tokenAccountId ?? null) : null;
      } catch {
        holder = null;
      }
      return svc().claimAccount(profile(), p, holder);
    },
    'access.generateRecoveryKey': (p) => svc().generateRecoveryKey(profile(), p),
    'access.confirmRecoveryKey': (p) => svc().confirmRecoveryKey(profile(), p),
    'access.recoverAdministrator': (p) => svc().recoverAdministrator(profile(), p),
    'access.revokeRecoveryKey': (p) => svc().revokeRecoveryKey(profile(), p),
    'access.catalog': () => ({ capabilities: catalogEntries(ACCESS_RULES), groups: ACCESS_GROUPS }),
    'access.presets': () => ACCESS_PRESETS.map((p) => structuredClone(p)),
    'access.accounts': () => svc().accounts(),
    'access.createAccount': (p) => svc().createAccount(p.name, p.note),
    'access.updateAccount': (p) => svc().updateAccount(p),
    'access.roles': () => svc().roles(),
    // S1 (D-275) : le profil est déclaré au contrat ; la tranche du stockage le construit. D'ici là, refus net, rien d'écrit.
    'access.createRole': (p) => {
      if (p.profile !== undefined) throw new PosError('UNSUPPORTED', 'Les profils de droits ne sont pas encore disponibles dans cette version.');
      return svc().createRole(p);
    },
    'access.updateRole': (p) => {
      if (p.profile !== undefined) throw new PosError('UNSUPPORTED', 'Les profils de droits ne sont pas encore disponibles dans cette version.');
      return svc().updateRole(p);
    },
    'access.deleteRole': (p) => svc().deleteRole(p.id, p.rev),
    'access.assignments': () => svc().assignments(),
    'access.assign': (p) => svc().assign(p.accountId, p.roleId, p.scope),
    'access.unassign': (p) => svc().unassign(p.id),
    'access.effective': (p) => svc().effective(p.accountId, p.projectId, ctx.app.modules),
    'access.myPermissions': (p) => {
      const s = svc();
      return s.effective(s.isTeam() ? (s.currentAccount(profile().id)?.id ?? null) : null, p?.projectId, ctx.app.modules);
    },
    'access.projectReaderCount': (p) => svc().projectReaderCount(p.projectId),
    'access.projectShares': (p) => svc().projectShares(p.projectId),
    'access.ownerlessProjects': () => svc().ownerlessProjects(),
    'access.shareProject': (p) => {
      // G0 (D-274 (1)) : l'accès personnalisé est déclaré au contrat ; la tranche G1b le construit. D'ici là, refus net, rien d'écrit.
      if (p.level === 'custom') throw new PosError('UNSUPPORTED', 'L’accès personnalisé (grille des droits) n’est pas encore disponible dans cette version.');
      if (p.level === 'profile') throw new PosError('UNSUPPORTED', 'Les profils de droits ne sont pas encore disponibles dans cette version.');
      return svc().shareProject({ projectId: p.projectId, accountId: p.accountId, level: p.level });
    },
    'access.transferProjectOwner': (p) => svc().transferProjectOwner(p),
  };
}

export const accessModule: BackendModule = {
  id: 'access',
  migrations: accessMigrations,
  createHandlers: createAccessHandlers,
  /**
   * Réplication (mission 3 ; conception de K) : comptes, rôles, attributions et réglage d'équipe sont du contenu de
   * l'espace, identiques sur tous les postes (mêmes droits partout, rejeu sous le compte auteur) ; le compte choisi sur
   * un poste lui est propre. Jamais captés : choix du compte (poste), passage en équipe et retour au mode individuel
   * (faits avant l'inscription ; limite écrite dans la fiche, ADR-K6).
   * CH-96 : les codes locaux vivent dans le coffre du poste (jamais dans l'espace) ; la politique « code exigé » et
   * son réglage et les marqueurs non secrets de protection `pin_required.*` sont propres au poste
   * (`access_station_settings`, méthodes jamais captées — les paramètres `secret`
   * des épreuves ne sont de toute façon jamais transmis à la capture, `SECRET_PARAM`).
   */
  replication: {
    replicatedTables: ['access_settings', 'access_accounts', 'access_roles', 'access_assignments'],
    stationTables: ['access_local_choices', 'access_station_settings'],
    uncapturedMethods: [
      'access.selectAccount',
      'access.leaveAccount',
      'access.enableTeam',
      'access.disableTeam',
      'access.setAccountCode',
      'access.clearAccountCode',
      'access.setStationPolicy',
      // Invitation (UC-36 / UC-42, D-52 O2) : propre au poste (empreinte au coffre du poste, repère dans ses réglages).
      'access.issueInvitation',
      'access.revokeInvitation',
      'access.claimAccount',
      // Clé de récupération (UC-36, D-52 O5) : propre au poste (empreinte dans ses réglages, code au coffre du poste) ; la valeur
      // de la clé et les saisies ne sont jamais transmises à la capture (paramètres en `…Secret`).
      'access.generateRecoveryKey',
      'access.confirmRecoveryKey',
      'access.recoverAdministrator',
      'access.revokeRecoveryKey',
    ],
    // Journal de l'invitation et de la clé de récupération : propre au poste, jamais compté dans la concordance avec le point
    // (ni l'invitation ni la clé ne traversent la jonction ; l'empreinte de la clé vit dans les réglages du poste).
    stationEventKinds: [INVITATION_EVENT_KIND, RECOVERY_EVENT_KIND],
  },
  /**
   * Portées (R-48, lot L0) : toutes d'espace, mêmes droits partout ; une attribution de projet reste d'espace (sa ligne
   * n'a pas de clé vers `projects`, ADR-K11 v4 §A.2, MC64-K-1).
   */
  tableScopes: { access_settings: { kind: 'workspace' }, access_accounts: { kind: 'workspace' }, access_roles: { kind: 'workspace' }, access_assignments: { kind: 'workspace' } },
  onSessionOpen(session) {
    // À l'ouverture, l'acteur est le profil du poste ; en mode équipe, l'historique porte le compte choisi sur ce poste.
    accessService(session).syncActor(session.actor);
  },
  /**
   * Indicateur de données par projet (EC-21) : vrai en espace d'équipe, où chaque projet a une liste d'accès. L'interface
   * n'affiche l'onglet « Partage » que dans ce cas (en mode individuel, il n'est pas affiché).
   */
  hasProjectData: (session) => accessService(session).isTeam(),
  /** Le créateur d'un projet en est le propriétaire (P1a, RC-16) ; sans effet hors équipe. */
  afterProjectCreate: (session, e) => accessService(session).grantCreatorOwnership(e.project.id),
  guardApi: (ctx) => (call) => {
    const session = ctx.app.currentSession;
    if (!session || session.isClosed) return;
    const svc = accessService(session, ctx.secrets);
    if (!svc.isTeam()) return;
    // Garde par compte attendu (U-16 (a)) : avant toute décision, et sans inscription au Journal (aucun appel n'a été
    // fait au nom du nouveau compte). Les appels qui servent à relire ou changer le compte en sont exemptés.
    if (call.expectedAccountId !== undefined && !ACCOUNT_REFRESH_METHODS.has(call.method)) {
      const current = svc.currentAccount(ctx.app.profile().id)?.id ?? null;
      if (current !== call.expectedAccountId) {
        throw new PosError('CONFLICT', 'Le compte de ce poste a changé : rechargez l’écran.', { reason: 'account_changed' });
      }
    }
    svc.check(call.method, call.params, ctx.app.profile(), ctx.app.modules);
  },
  filterApiResult: (ctx) => (call, result) => {
    const session = ctx.app.currentSession;
    if (!session || session.isClosed) {
      // Une recherche (T10) rend un résultat brut non filtré : sans session, jamais rendu tel quel (l'espace s'est fermé pendant la lecture).
      if (call.method === 'search.run') throw new PosError('CONFLICT', 'L’espace de travail s’est fermé : relancez la recherche.');
      return result;
    }
    return accessService(session, ctx.secrets).filterResult(call.method, result, ctx.app.profile(), call.params);
  },
};
