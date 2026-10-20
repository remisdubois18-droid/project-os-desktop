import { parseGrantScope } from './grant-scope';
/**
 * Courtier de capacités d'une exécution d'extension (R-17, lot X2 ; ADR-N2 de la fiche du chantier N) : seul canal du
 * code isolé vers l'application. Pour chaque appel, dans cet ordre : jeton de l'exécution active, forme de l'appel,
 * limites, capacité connue du catalogue, état de l'extension, permission demandée par la version exécutée ET accordée
 * (relue en base à chaque appel : un retrait est effectif immédiatement), portée dans le modèle UNIQUE du produit
 * (`AccessScope` et `scopeCovers` du chantier K, CH-35 : une portée « type » ou « objet » ne couvre pas la fiche du
 * projet), compte inchangé depuis le début de l'exécution. Un objet hors portée et un objet absent reçoivent la même
 * réponse. Les appels refusés comptent dans la limite d'appels. Les lectures
 * passent par l'API (`app.call`) : le contrôle d'accès du compte (chantier K) s'applique aussi. Chaque appel, accepté ou
 * refusé, est tracé (`extension_calls`). Lecture seule en X2 : aucune capacité d'écriture n'existe.
 */
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { Item } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { intersectScope, scopeCovers, type EffectiveScope } from '../../../core/access';
import type { AccessScope } from '../../../core/contracts/api/access';
import { closeSync, constants as fsConstants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { basename } from 'node:path';
import type { ExtensionGrantHost, ExtensionNetwork } from '../../../core/contracts/api/extensions';
import {
  CALL_PARAMS_MAX_BYTES,
  CAPABILITY_NAME_PATTERN,
  extensionWriteAppliable,
  extensionWriteCategories,
  type ExtensionPendingReason,
  type ExtensionWriteKind,
  PANEL_RENDERS_PER_RUN,
  panelDescriptionSchema,
  panelLinkedItems,
  type PanelDescription,
  CHOICE_WAIT_MAX_MS,
  CHOSEN_FILE_MAX_BYTES,
  CHOSEN_FILE_TITLE_MAX,
  EFFECT_CAPABILITIES,
  CHOSEN_FILES_PER_RUN,
  NETWORK_REQUESTS_PER_RUN,
  NETWORK_REQUEST_BODY_MAX_BYTES,
  NETWORK_RESPONSE_MAX_BYTES,
  NETWORK_TIMEOUT_MS,
  REFUSED_WRITE_CAPABILITIES,
  REFUSED_WRITE_MESSAGE,
  capabilityPermission,
  type ExtensionRunLimits,
} from '../../../core/extensions';
import { boundedFetch, scrubSecrets, TransportError } from '../../../core/providers/transport';
import { originOf } from '../../../core/providers/endpoint';
import { isWithinDirectory, realPathOf } from '../../util/paths';
import { withinCeiling, type Ceiling } from './ceiling';
import { INDIVIDUAL_STATION, grantOnStation, type StationView } from './station';
import { extensionFetchFor, type AddressRefusal } from './network';
import { parseGrantHosts } from './grant-hosts';
import { readDecider } from './reads';
import type { BackendApp } from '../../app/backend-app';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { FIXED_CLOCK, type HostCall, type HostReply, type RunClock } from './host-port';

const idSchema = z.string().min(1).max(64);
const PARAMS: Record<string, z.ZodType> = {
  'projects.get': z.strictObject({ projectId: idSchema }),
  'items.list': z.strictObject({ projectId: idSchema, typeKeys: z.array(z.string().min(1).max(120)).min(1).max(50).optional() }),
  'items.get': z.strictObject({ id: idSchema }),
  // Propositions du noyau (P3-6) : création (défaut), modification ou changement d'état d'un objet existant. `baseRev` :
  // révision LUE par l'extension (`rev` de `items.get`/`items.list`) ; les valeurs attendues sont lues par le noyau.
  'proposals.create': z.union([
    z.strictObject({
      kind: z.literal('create').optional(),
      projectId: idSchema,
      targetTypeKey: z.string().min(1).max(120),
      title: z.string().trim().min(1).max(500),
      fields: z.record(z.string(), z.unknown()).optional(),
      /** Extrait qui justifie la proposition (affiché à la personne qui valide). */
      excerpt: z.string().max(4000).optional(),
    }),
    z.strictObject({
      kind: z.literal('update'),
      itemId: idSchema,
      baseRev: z.number().int().min(1),
      title: z.string().trim().min(1).max(500).optional(),
      fields: z.record(z.string(), z.unknown()).optional(),
      excerpt: z.string().max(4000).optional(),
    }),
    z.strictObject({
      kind: z.literal('transition'),
      itemId: idSchema,
      baseRev: z.number().int().min(1),
      to: z.string().min(1).max(64),
      excerpt: z.string().max(4000).optional(),
    }),
  ]),
  'files.choose': z.strictObject({
    title: z.string().max(120).optional(),
    extensions: z.array(z.string().regex(/^[a-z0-9]{1,10}$/i)).max(10).optional(),
  }),
  // Description validée à part (schéma fermé de `panel.ts`, message précis) : ici, tout objet.
  'ui.render': z.record(z.string(), z.unknown()),
  'network.fetch': z.strictObject({
    url: z.string().min(1).max(2000),
    method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']).optional(),
    headers: z.record(z.string().max(100), z.string().max(4000)).optional(),
    body: z.string().optional(),
  }),
};

/** En-têtes jamais transmis : ceux du transport, et tout identifiant ambiant (cookies) ou mandataire. */
const FORBIDDEN_HEADERS = /^(host|cookie|cookie2|connection|content-length|transfer-encoding|te|trailer|upgrade|keep-alive|expect|proxy-.*|origin|referer|via|forwarded|x-forwarded-.*)$/i;
/** En-têtes de réponse rendus au code. */
const RESPONSE_HEADERS = ['content-type', 'content-length', 'location', 'retry-after', 'etag', 'last-modified'];

const CallSchema = z.strictObject({
  token: z.string().min(1).max(200),
  seq: z.number().int().min(0).max(1_000_000),
  // Motif des capacités (M2R3-N-5) : 1 à 64 caractères parmi a-z, 0-9, « . », « _ ».
  capability: z.string().regex(CAPABILITY_NAME_PATTERN),
  params: z.unknown(),
});

interface GrantRow {
  id: string;
  scope: string;
  hosts: string | null;
  node: string | null;
}

/** Pseudo-systèmes de fichiers jamais lus pour une extension (M2-N-8). */
const SYSTEM_PSEUDO_DIRS = ['/proc', '/sys', '/dev'];

/** Réponse identique pour une donnée absente, hors portée ou refusée au compte : l'existence n'est pas révélée. */
const UNAVAILABLE = 'Donnée introuvable ou hors du périmètre accordé : l’appel est refusé.';

export interface BrokerStats {
  calls: number;
  refused: number;
}

/** Refus d'un appel : code stable, message en français, jamais de donnée ; `trace` : détail gardé au seul journal. */
class Refusal extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly trace?: string,
  ) {
    super(message);
  }
}

/**
 * Réponse unique quand la décision dépend des données (objet ou projet absent, hors de la portée de l'accord, refusé
 * par le contrôle d'accès du compte) : le code isolé n'apprend ni l'existence d'une donnée, ni un nom, ni la portée des
 * rôles du compte (revue R1-N-1). Le texte exact du refus reste au journal des appels.
 */
const unavailable = (trace?: string) => new Refusal('unavailable', UNAVAILABLE, trace);

/** Fiche de projet réduite remise au code (pas de définition de méthode, pas de révision). */
function projectView(p: { id: string; code: string | null; name: string; description: string; status: string; fields: unknown; methodKey: string; methodVersion: string; currentPhase: string | null }) {
  return { id: p.id, code: p.code, name: p.name, description: p.description, status: p.status, fields: p.fields, methodKey: p.methodKey, methodVersion: p.methodVersion, currentPhase: p.currentPhase };
}

function itemView(i: Item) {
  // `rev` : révision lue, à rendre dans une proposition de modification ou de changement d'état (P3-6).
  return { id: i.id, projectId: i.projectId, ref: i.ref, rev: i.rev, typeKey: i.typeKey, title: i.title, state: i.state, fields: i.fields, phase: i.phase, createdAt: i.createdAt, updatedAt: i.updatedAt };
}

export class RunBroker {
  private active = true;
  private closedReason = '';
  private readonly stats: BrokerStats = { calls: 0, refused: 0 };
  private journalSeq = 0;
  private filesChosen = 0;
  private networkRequests = 0;
  private renders = 0;
  /** Appels commencés et pas encore comptés (RX-7) : la limite d'appels tient aussi avec des appels simultanés. */
  private inflight = 0;
  /** Dernière description acceptée par `ui.render` (publiée par le service à l'issue `completed` seulement). */
  private draft: PanelDescription | null = null;
  /**
   * Révisions d'objets remises au code pendant l'exécution (`items.get`, `items.list`), clé `objet:révision` : une
   * proposition de modification ou de changement d'état n'est **créée** que si sa révision de base en fait partie
   * (LN3-1) ; sinon, réponse unique, aucun appel au noyau. L'application par politique la revérifie (défense en
   * profondeur, M3-N-3).
   */
  private readonly served = new Set<string>();

  constructor(
    private readonly app: BackendApp,
    private readonly s: WorkspaceSession,
    readonly run: {
      id: string;
      extensionId: string;
      extensionName?: string;
      version: string;
      permissions: string[];
      token: string;
      limits: ExtensionRunLimits;
      actorId: string;
      /** Hôtes déclarés par la version exécutée (`network.hosts`). */
      network?: ExtensionNetwork | null;
      /** La version exécutée déclare relayer la sortie d'une IA (EC-53) : jamais d'application par politique. */
      relaysAiOutput?: boolean;
      /** Nœud de ce poste au lancement (EC-46) : seuls les accords en vigueur sur ce poste ouvrent quelque chose. */
      station?: StationView;
      /** Lancement de l'exécution (mission 3) : décide des capacités liées à une personne présente. */
      trigger?: 'manual' | 'schedule' | 'panel';
      /** Panneau d'où l'exécution est lancée (`trigger: 'panel'`) : emplacement et projet affiché. */
      panel?: { placement: 'project' | 'workspace'; projectId: string | null } | null;
    },
    /** Appelé quand une limite du courtier est atteinte : l'exécution doit être arrêtée. */
    private readonly onLimit: (message: string) => void,
  ) {}

  get isActive(): boolean {
    return this.active;
  }

  counts(): BrokerStats {
    return { ...this.stats };
  }

  /** Description à publier (dernier `ui.render` accepté), ou `null`. */
  panelDraft(): PanelDescription | null {
    return this.draft;
  }

  /** Ferme le courtier : tout appel ultérieur (jeton rejoué compris) est refusé et tracé. */
  close(reason: string): void {
    if (!this.active) return;
    this.active = false;
    this.closedReason = reason;
  }

  /** Traite un appel du code isolé. Ne lève jamais : un refus est une réponse. */
  async handle(raw: HostCall | unknown, clock: RunClock = FIXED_CLOCK): Promise<HostReply> {
    const parsed = CallSchema.safeParse(raw);
    const capability = parsed.success ? parsed.data.capability : typeof (raw as { capability?: unknown })?.capability === 'string' ? String((raw as { capability: string }).capability).slice(0, 64).replace(/[^\x20-\x7e]/g, '?') : '?';
    let target = '';
    try {
      if (!parsed.success) throw new Refusal('malformed', 'Appel mal formé : il est refusé.');
      const call = parsed.data;
      if (!this.tokenMatches(call.token)) throw new Refusal('token', 'Jeton de capacité inconnu ou d’une autre exécution : l’appel est refusé.');
      if (!this.active) throw new Refusal('token', `Jeton d’une exécution terminée ou arrêtée (${this.closedReason || 'fin de l’exécution'}) : l’appel est refusé.`);
      if (this.s.actor.id !== this.run.actorId) {
        this.onLimit('changement de compte pendant l’exécution');
        throw new Refusal('account', 'Le compte a changé pendant l’exécution : elle est arrêtée.');
      }
      // Appels acceptés ET refusés comptent : des refus en série ne contournent pas la limite.
      if (this.stats.calls + this.stats.refused + this.inflight >= this.run.limits.maxCalls) {
        this.onLimit(`Limite de ${this.run.limits.maxCalls} appels par exécution atteinte : exécution arrêtée.`);
        throw new Refusal('limit', `Limite de ${this.run.limits.maxCalls} appels par exécution atteinte.`);
      }
      // Taille des paramètres mesurée en JSON (M2R1-N-4) : refus clair, bien avant la limite des messages de l'hôte.
      const paramBytes = Buffer.byteLength(JSON.stringify(call.params ?? null) ?? 'null', 'utf8');
      if (paramBytes > CALL_PARAMS_MAX_BYTES) throw new Refusal('limit', `Paramètres trop volumineux (${paramBytes} octets en JSON ; ${CALL_PARAMS_MAX_BYTES / 1024} Kio au plus).`);
      // Écritures autres que la proposition de création : refus clair (D2-8).
      if (REFUSED_WRITE_CAPABILITIES.has(call.capability)) throw new Refusal('write_refused', REFUSED_WRITE_MESSAGE);
      const permission = capabilityPermission(call.capability);
      if (permission === null) throw new Refusal('unknown_capability', `Capacité inconnue (« ${call.capability} ») : seules les lectures accordées sont possibles.`);
      const schema = PARAMS[call.capability]!;
      const p = schema.safeParse(call.params);
      if (!p.success) throw new Refusal('malformed', `Paramètres invalides pour « ${call.capability} ».`);
      const state = this.s.db.get<{ state: string }>('SELECT state FROM extensions WHERE id = ?', this.run.extensionId)?.state;
      if (state !== 'active') throw new Refusal('disabled', 'L’extension n’est plus active : l’appel est refusé.');
      if (!this.run.permissions.includes(permission)) {
        throw new Refusal('permission', `La version exécutée ne demande pas la permission « ${permission} » : l’appel est refusé.`);
      }
      const scopes = this.scopes(permission);
      if (scopes.length === 0) throw new Refusal('permission', `La permission « ${permission} » n’est pas accordée (ou a été retirée) : l’appel est refusé.`);
      this.inflight++;
      let performed: Awaited<ReturnType<RunBroker['perform']>>;
      try {
        performed = await this.perform(call.capability, p.data as Record<string, unknown>, scopes, (t) => (target = t), permission, clock);
      } finally {
        this.inflight--;
      }
      const { data, coveredBy, note, served } = performed;
      // Retrait, arrêt ou changement de compte survenu pendant la lecture : rien ne sort (RX-4). La portée est revérifiée
      // sur les accords relus, pour chaque donnée rendue (un seul des accords retiré suffit à retenir ce qu'il couvrait).
      const withheld = !this.active
        ? new Refusal('token', 'Exécution arrêtée pendant l’appel : le résultat n’est pas transmis.')
        : this.s.actor.id !== this.run.actorId
          ? new Refusal('account', 'Le compte a changé pendant l’appel : le résultat n’est pas transmis.')
          : !coveredBy(this.scopes(permission))
          ? new Refusal('permission', `Un accord « ${permission} » a été retiré pendant l’appel : le résultat n’est pas transmis.`)
          : null;
      if (withheld && EFFECT_CAPABILITIES.has(call.capability)) {
        // Capacité à effet (proposition créée, requête envoyée) : l'effet a eu lieu, il est tracé comme tel ; seul le
        // résultat est retenu (M2-N-6).
        this.journal(capability, target, true, 'result_withheld', `Effectué${note ? ` (${note})` : ''}, résultat retenu : ${withheld.message}`);
        this.stats.calls++;
        return { ok: false, error: { code: withheld.code, message: `L’appel a été effectué, mais son résultat n’est pas transmis : ${withheld.message}` } };
      }
      if (withheld) throw withheld;
      const size = Buffer.byteLength(JSON.stringify(data) ?? 'null', 'utf8');
      if (size > this.run.limits.maxReplyBytes) throw new Refusal('limit', `Réponse trop volumineuse (${size} octets ; ${this.run.limits.maxReplyBytes} au plus) : précisez la demande.`);
      // Rien ne sort sans trace : si l'appel ne peut pas être tracé, il est refusé.
      // `note` : texte exact d'une application refusée ou retenue (M3-N-1) — au journal seulement, jamais au code.
      if (!this.journal(capability, target, true, null, note ?? 'Accepté.')) return { ok: false, error: { code: 'journal', message: 'L’appel n’a pas pu être tracé : il est refusé.' } };
      for (const r of served ?? []) this.served.add(`${r.id}:${r.rev}`);
      this.stats.calls++;
      return { ok: true, data };
    } catch (e) {
      // Toute erreur de l'API (refus du compte, absence…) devient la réponse unique ; son texte reste au journal.
      const refusal =
        e instanceof Refusal
          ? e
          : PosError.is(e)
            ? unavailable(`${e.code} : ${e.message}`)
            : new Refusal('error', 'Erreur interne pendant l’appel : il est refusé.', e instanceof Error ? e.message : String(e));
      this.stats.refused++;
      this.journal(capability, target, false, refusal.code, refusal.trace ? `${refusal.message} [${refusal.trace}]` : refusal.message);
      return { ok: false, error: { code: refusal.code, message: refusal.message } };
    }
  }

  private tokenMatches(token: string): boolean {
    const a = Buffer.from(token, 'utf8');
    const b = Buffer.from(this.run.token, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  /** Plafond des accords de l'espace, relu à chaque appel. */
  private ceiling(): Ceiling {
    const r = this.s.db.get<{ ceiling: string | null }>('SELECT ceiling FROM extension_policy WHERE id = 1');
    return !r || r.ceiling === null ? null : parseJson<Ceiling>(r.ceiling, []);
  }

  /**
   * Accords en vigueur, relus en base (jamais mis en cache), dans le modèle de K, **limités au plafond** de l'espace
   * (`scopeContains` de K) : un accord hors plafond n'ouvre rien.
   */
  private activeGrants(permission: string): { scope: EffectiveScope; hosts: ExtensionGrantHost[] | null }[] {
    const ceiling = this.ceiling();
    return this.s.db
      .all<GrantRow>('SELECT id, scope, hosts, node FROM extension_grants WHERE extension_id = ? AND permission = ? AND revoked_at IS NULL', this.run.extensionId, permission)
      .flatMap((g) => {
        if (!grantOnStation(g.node, this.run.station ?? INDIVIDUAL_STATION)) return [];
        const scope = parseGrantScope(g.scope);
        const effective = scope ? intersectScope({ kind: 'workspace' }, scope) : null;
        if (!effective || !withinCeiling(this.s, ceiling, permission, scope!)) return [];
        return [{ scope: effective, hosts: parseGrantHosts(g.hosts) }];
      });
  }

  /** Origine accordée (réseau local accordé si l'un des accords en vigueur l'accorde « local ») ; `null` sinon. */
  private grantedHost(permission: string, origin: string): { local: boolean } | null {
    const found = this.activeGrants(permission).flatMap((g) => (g.hosts ?? []).filter((h) => h.origin === origin));
    return found.length === 0 ? null : { local: found.some((h) => h.local) };
  }

  /** Accords en vigueur d'une permission avec leur identifiant (politique d'application, `data.apply`). */
  private activeGrantRows(permission: string): { id: string; scope: EffectiveScope | null }[] {
    const ceiling = this.ceiling();
    return this.s.db
      .all<GrantRow>('SELECT id, scope, hosts, node FROM extension_grants WHERE extension_id = ? AND permission = ? AND revoked_at IS NULL ORDER BY granted_at, id', this.run.extensionId, permission)
      .flatMap((g) => {
        if (!grantOnStation(g.node, this.run.station ?? INDIVIDUAL_STATION)) return [];
        const scope = parseGrantScope(g.scope);
        if (!scope || !withinCeiling(this.s, ceiling, permission, scope)) return [];
        return [{ id: g.id, scope: intersectScope({ kind: 'workspace' }, scope) }];
      });
  }

  private scopes(permission: string): EffectiveScope[] {
    return this.activeGrants(permission).map((g) => g.scope);
  }

  /** Projet et type d'un objet, lus en base pour décider de la portée SANS appeler l'API (aucune donnée rendue). */
  private peekItem(id: string): { projectId: string; typeKey: string; deleted: boolean } | null {
    const r = this.s.db.get<{ project_id: string; type_key: string; deleted_at: string | null }>('SELECT project_id, type_key, deleted_at FROM items WHERE id = ?', id);
    return r ? { projectId: r.project_id, typeKey: r.type_key, deleted: r.deleted_at !== null } : null;
  }

  /**
   * Exécute une lecture. La portée de l'accord est décidée AVANT tout appel à l'API dès que la cible est connue : une
   * donnée hors de l'accord n'atteint jamais le contrôle d'accès du compte (aucun refus de K sur un projet étranger à
   * l'accord, aucun texte de K rendu). Rend aussi `coveredBy`, qui revérifie la donnée rendue sur des accords relus.
   */
  private async perform(
    capability: string,
    p: Record<string, unknown>,
    scopes: EffectiveScope[],
    setTarget: (t: string) => void,
    permission: string,
    clock: RunClock,
  ): Promise<{ data: unknown; coveredBy: (fresh: EffectiveScope[]) => boolean; note?: string; served?: { id: string; rev: number }[] }> {
    const outOfScope = () => new Refusal('scope', 'Donnée hors du périmètre accordé : l’appel est refusé.');
    const coversIn = (list: EffectiveScope[], target: { projectId: string; typeKey?: string; objectId?: string }) => list.some((s) => scopeCovers(s, target));
    /** Projets des objets désignés par des portées « objet » (lus en base, sans API). */
    const objectProjects = new Map<string, string | null>();
    const objectProject = (objectId: string) => {
      if (!objectProjects.has(objectId)) objectProjects.set(objectId, this.peekItem(objectId)?.projectId ?? null);
      return objectProjects.get(objectId)!;
    };
    /** Une portée peut-elle couvrir quelque chose dans ce projet (et ce type, s'il est demandé) ? Décidé par `scopeCovers`. */
    const reachable = (projectId: string, typeKey?: string) =>
      scopes.some((s) => {
        // Portée « objet » : seulement le projet de cet objet (aucune interrogation d'un projet étranger à l'accord).
        if (s.kind === 'object' && objectProject(s.objectId) !== projectId) return false;
        return scopeCovers(s, { projectId, typeKey: typeKey ?? (s.kind === 'type' ? s.typeKey : undefined), objectId: s.kind === 'object' ? s.objectId : undefined });
      });
    switch (capability) {
      case 'projects.get': {
        const projectId = p.projectId as string;
        setTarget(`projet ${projectId}`);
        // Fiche du projet : comportement de K — seule une portée « espace » ou « projet » la couvre.
        if (!coversIn(scopes, { projectId })) throw outOfScope();
        const detail = await this.app.call('projects.get', { id: projectId });
        return { data: projectView(detail.project), coveredBy: (fresh) => coversIn(fresh, { projectId }) };
      }
      case 'items.list': {
        const projectId = p.projectId as string;
        const asked = p.typeKeys as string[] | undefined;
        setTarget(`objets du projet ${projectId}${asked ? ` (types ${asked.join(', ')})` : ''}`);
        if (asked ? asked.some((t) => !reachable(projectId, t)) : !reachable(projectId)) {
          // Sous une portée « objet », ce refus dépend d'une donnée (le projet de l'objet) : réponse unique (R2-N-7).
          throw scopes.some((x) => x.kind === 'object') ? unavailable('hors de la portée de l’accord (portée « objet »)') : outOfScope();
        }
        const items = await this.app.call('items.list', { projectId, ...(asked ? { typeKeys: asked } : {}) });
        const target = (i: Item) => ({ projectId: i.projectId, typeKey: i.typeKey, objectId: i.id });
        // Aucun objet hors portée ne sort, quel que soit le filtrage de l'API.
        const kept = items.filter((i) => i.deletedAt === null && coversIn(scopes, target(i)));
        return { data: kept.map(itemView), coveredBy: (fresh) => kept.every((i) => coversIn(fresh, target(i))), served: kept.map((i) => ({ id: i.id, rev: i.rev })) };
      }
      case 'items.get': {
        const id = p.id as string;
        setTarget(`objet ${id}`);
        const peek = this.peekItem(id);
        const target = peek ? { projectId: peek.projectId, typeKey: peek.typeKey, objectId: id } : null;
        // Absent ou hors de l'accord : même réponse, sans appel à l'API.
        if (!target || !coversIn(scopes, target)) throw unavailable(target ? 'hors de la portée de l’accord' : 'objet absent');
        const item = await this.app.call('items.get', { id });
        if (item.deletedAt !== null) throw unavailable('objet supprimé');
        return { data: itemView(item), coveredBy: (fresh) => coversIn(fresh, target), served: [{ id: item.id, rev: item.rev }] };
      }
      case 'proposals.create':
        return this.proposeCreation(p, scopes, setTarget);
      case 'files.choose':
        // Aucun dialogue du système sans une personne qui a lancé l'exécution (REP-20260929-0905-N-7, point 4).
        if (this.run.trigger === 'schedule') {
          setTarget('fichier : exécution planifiée');
          throw new Refusal('trigger', 'Choix d’un fichier impossible dans une exécution planifiée : aucune fenêtre ne s’ouvre sans qu’une personne ait lancé l’exécution.');
        }
        return this.chooseFile(p, setTarget, clock);
      case 'network.fetch':
        return this.networkFetch(p, permission, setTarget);
      case 'ui.render':
        return this.uiRender(p, setTarget);
      default:
        throw new Refusal('unknown_capability', `Capacité inconnue (« ${capability} »).`);
    }
  }

  /**
   * `ui.panel` (ADR-N8) : description du panneau d'où l'exécution est lancée, seulement dans une exécution lancée depuis
   * ce panneau par une personne ; au plus `PANEL_RENDERS_PER_RUN` rendus (le dernier remplace) ; schéma fermé ; portée
   * de l'accord couvrant l'emplacement ; chaque lien vérifié comme `items.get` (accords `data.read`, projet du panneau,
   * lecture par le compte de l'exécution), refus = description entière refusée avec la réponse unique. Rien n'est publié
   * ici : le service publie à l'issue.
   */
  private uiRender(p: Record<string, unknown>, setTarget: (t: string) => void) {
    const panel = this.run.panel;
    setTarget(`panneau (${panel ? (panel.placement === 'project' ? `projet ${panel.projectId}` : 'accueil de l’espace') : 'aucun'})`);
    if (this.run.trigger !== 'panel' || !panel) {
      throw new Refusal('trigger', 'Un panneau ne se décrit que dans une exécution lancée depuis ce panneau par une personne.');
    }
    if (this.renders >= PANEL_RENDERS_PER_RUN) throw new Refusal('limit', `Au plus ${PANEL_RENDERS_PER_RUN} rendus de panneau par exécution.`);
    this.renders++;
    const covered = (fresh: EffectiveScope[]) => fresh.some((x) => x.kind === 'workspace' || (panel.placement === 'project' && x.kind === 'project' && x.projectId === panel.projectId));
    if (!covered(this.scopes('ui.panel'))) throw new Refusal('scope', 'Panneau hors de la portée accordée : le rendu est refusé.');
    const parsed = panelDescriptionSchema.safeParse(p);
    if (!parsed.success) {
      const issue = parsed.error.issues[0]!;
      throw new Refusal('malformed', `Description de panneau invalide (${issue.path.join('.') || 'racine'} : ${issue.message}) : le rendu est refusé.`);
    }
    // Liens : seulement si la version exécutée demande aussi `data.read` (RX-3) ; sinon, aucun lien n'est admis.
    const reads = this.run.permissions.includes('data.read') ? this.scopes('data.read') : [];
    // Lecture du compte de l'exécution (chantier `sec-fuites-modules`, correctif B ; `handle` a vérifié que le compte
    // actif est celui de l'exécution) : décision à blanc, sans trace ; mode individuel : tout est lu.
    const account = readDecider(this.s, 'extension');
    for (const itemId of panelLinkedItems(parsed.data)) {
      const peek = this.peekItem(itemId);
      // Objet supprimé, ou que le compte ne lit pas : comme absent (M3-N-7), même réponse unique et même trace.
      const target = peek && !peek.deleted && account.item(itemId) ? { projectId: peek.projectId, typeKey: peek.typeKey, objectId: itemId } : null;
      // Lien d'un panneau de projet : objets de ce projet seulement ; toujours dans les accords de lecture.
      const allowed = target && (panel.placement !== 'project' || target.projectId === panel.projectId) && reads.some((x) => scopeCovers(x, target));
      if (!allowed) throw unavailable(`lien vers ${target ? 'un objet hors de la portée du panneau ou de l’accord' : 'un objet absent'}`);
    }
    this.draft = parsed.data;
    return { data: { accepted: true }, coveredBy: covered };
  }

  /**
   * `data.write` : propositions du noyau (D2-8, P3-6) — création, modification ou changement d'état d'un objet
   * existant — ouvertes dans l'**opération de service** de l'exécution (compte qui l'a lancée ; source lisible
   * « Extension « nom » version » écrite ici, jamais par le code) ; `sourceKind: 'extension'`, `sourceId: null`, extrait
   * préfixé par le courtier. Portée décidée AVANT l'appel (objet visé lu en base, sans API). Rien n'est écrit dans l'état
   * officiel, sauf application par une politique accordée (`data.apply`, RC-01, RC-04) hors des catégories sensibles de
   * la liste commune (`sensitive.ts`) ; sinon, la proposition attend la validation d'une personne.
   */
  private async proposeCreation(p: Record<string, unknown>, scopes: EffectiveScope[], setTarget: (t: string) => void) {
    const kind = (p.kind as ExtensionWriteKind | undefined) ?? 'create';
    let target: { projectId: string; typeKey: string; objectId?: string };
    let params: Record<string, unknown>;
    if (kind === 'create') {
      target = { projectId: p.projectId as string, typeKey: p.targetTypeKey as string };
      setTarget(`proposition de création (${target.typeKey}) dans le projet ${target.projectId}`);
      if (!scopes.some((x) => scopeCovers(x, target))) throw new Refusal('scope', 'Création hors du périmètre accordé : la proposition est refusée.');
      params = { projectId: target.projectId, targetTypeKey: target.typeKey, payload: { title: p.title as string, ...(p.fields ? { fields: p.fields as Record<string, never> } : {}) } };
    } else {
      const itemId = p.itemId as string;
      setTarget(`proposition de ${kind === 'update' ? 'modification' : 'changement d’état'} de l’objet ${itemId}`);
      const peek = this.peekItem(itemId);
      // Objet absent ou hors de l'accord : même réponse, sans appel à l'API (l'existence n'est pas révélée).
      if (!peek || !scopes.some((x) => scopeCovers(x, { projectId: peek.projectId, typeKey: peek.typeKey, objectId: itemId }))) {
        throw unavailable(peek ? 'objet hors de la portée de l’accord data.write' : 'objet absent');
      }
      target = { projectId: peek.projectId, typeKey: peek.typeKey, objectId: itemId };
      // LN3-1 : révision de base remise à l'extension pendant cette exécution (lue sous `data.read`), exigée AVANT tout
      // appel au noyau ; sinon réponse unique, rien de créé (aucun oracle sur la révision, les valeurs ou l'état).
      if (!this.served.has(`${itemId}:${p.baseRev as number}`)) throw unavailable('révision de base non remise à l’extension pendant cette exécution');
      params =
        kind === 'update'
          ? {
              kind: 'update',
              projectId: peek.projectId,
              itemId,
              baseRev: p.baseRev as number,
              payload: { ...(p.title !== undefined ? { title: p.title as string } : {}), ...(p.fields ? { fields: p.fields as Record<string, never> } : {}) },
            }
          : { kind: 'transition', projectId: peek.projectId, itemId, baseRev: p.baseRev as number, to: p.to as string };
    }
    // `sourceId` désigne un objet du noyau source (lien « produit par ») : une extension n'en est pas un, il vaut donc
    // `null` (fixé ici) ; l'extension et l'exécution sont nommées dans l'extrait et dans la source lisible.
    const who = `Extension « ${this.run.extensionName ?? this.run.extensionId} » ${this.run.version} (exécution ${this.run.id})`;
    const excerpt = typeof p.excerpt === 'string' && p.excerpt.trim() ? `${who} : ${p.excerpt.trim()}` : who;
    const operation = {
      kind: 'extension' as const,
      operationId: this.run.id,
      accountId: this.s.actor.id,
      accountName: this.s.actor.name,
      label: `Extension « ${this.run.extensionName ?? this.run.extensionId} » ${this.run.version}`,
    };
    const covered = (fresh: EffectiveScope[]) => fresh.some((x) => scopeCovers(x, target));
    const outcome = await this.s.runServiceOperation(operation, async () => {
      const proposal = await this.app.call('proposals.create', { ...params, sourceKind: 'extension', sourceId: null, sourceExcerpt: excerpt.slice(0, 10_000) } as never);
      const applied = this.applyByPolicy(proposal, kind, target, kind === 'create' ? null : (p.baseRev as number));
      return { proposal, applied };
    });
    const { proposal, applied } = outcome;
    return {
      data: {
        id: proposal.id,
        kind,
        status: applied.status ?? proposal.status,
        ...(applied.itemId ? { itemId: applied.itemId } : {}),
        // Code fermé seulement (M3-N-1) : aucun texte du noyau ni du contrôle d'accès n'est remis au code.
        ...(applied.pending ? { pendingReason: applied.pending } : {}),
      },
      coveredBy: covered,
      ...(applied.note ? { note: applied.note } : {}),
    };
  }

  /**
   * Application par politique (RC-01, RC-04 ; ADR-N9) : seulement si un accord `data.apply` en vigueur, dans le plafond,
   * couvre l'objet visé ; si un accord `data.write` le couvre aussi ; hors des catégories sensibles confirmées
   * (`sensitive.ts`) ; jamais quand la version relaie la sortie d'une IA (EC-53, D-08) ni tant qu'un accord
   * `network.hosts` en vigueur couvre des hôtes non vides (SEC-G-1, CH-86) ; et, pour une modification ou un
   * changement d'état, si la révision de base est une révision **remise à l'extension pendant cette exécution**
   * (`items.get`, `items.list` ; M3-N-3). Le noyau refuse aussi une transition vers un état terminé ou qui exige un
   * commentaire, et le contrôle d'accès du compte s'applique : **tout** refus laisse la proposition en attente
   * (M3-N-2). Au code : un code fermé (`pending`, M3-N-1) ; le texte exact va au seul journal des appels (`note`).
   * Dans l'opération de service en cours (même source). Jamais `proposals.accept` : aucune décision humaine n'est
   * simulée.
   */
  private applyByPolicy(
    proposal: { id: string; status: string },
    kind: ExtensionWriteKind,
    target: { projectId: string; typeKey: string; objectId?: string },
    baseRev: number | null,
  ): { status?: string; itemId?: string; pending?: ExtensionPendingReason; note?: string } {
    if (!this.run.permissions.includes('data.apply')) return {};
    if (this.run.relaysAiOutput) return { pending: 'confirmation_required', note: 'Accepté, en attente : l’extension relaie la sortie d’un assistant (IA), validation par une personne (D-08).' };
    // SEC-G-1 (CH-86, décision du propriétaire) : tant qu'un accord « Réseau : hôtes déclarés » en vigueur couvre des
    // hôtes non vides, le contenu peut venir du réseau (sortie d'assistant comprise) — jamais d'application directe :
    // la proposition attend l'acceptation d'une personne, consignée avec le compte autorisé (proposals.accept). Un
    // manifeste déclarant les deux permissions est refusé à l'inspection (constat bloquant `apply_network`) ; ce
    // verrou couvre les accords encore en vigueur (version installée avant la règle, accord donné pendant
    // l'exécution) et est relu en base à chaque appel — il est levé dès le retrait de l'accord réseau.
    if (this.activeGrants('network.hosts').some((g) => (g.hosts ?? []).length > 0)) {
      return { pending: 'confirmation_required', note: 'Accepté, en attente : l’extension a un accord « Réseau : hôtes déclarés » en vigueur — tout contenu obtenu par le réseau exige une acceptation humaine consignée (SEC-G-1).' };
    }
    const policy = this.activeGrantRows('data.apply').find((g) => g.scope && scopeCovers(g.scope, target));
    if (!policy) return {};
    if (!this.scopes('data.write').some((x) => scopeCovers(x, target))) {
      return { pending: 'confirmation_required', note: 'Accepté, en attente : accord « Proposer des écritures » absent, validation par une personne.' };
    }
    const categories = extensionWriteCategories(kind);
    if (!extensionWriteAppliable(categories)) return { pending: 'confirmation_required', note: `Accepté, en attente : opération sensible (${categories.join(', ')}), validation par une personne.` };
    // Défense en profondeur : la révision servie est déjà exigée avant la création (LN3-1).
    if (kind !== 'create' && (baseRev === null || !target.objectId || !this.served.has(`${target.objectId}:${baseRev}`))) {
      return { pending: 'not_read', note: `Accepté, en attente : révision de base ${baseRev ?? '?'} non remise à l’extension pendant cette exécution, validation par une personne.` };
    }
    try {
      const r = this.s.proposals.applyByPolicy({ id: proposal.id, policyRef: `extension:${this.run.extensionId}:accord:${policy.id}` });
      return { status: r.proposal.status, itemId: r.item.id, note: 'Accepté, appliqué par politique.' };
    } catch (e) {
      // Tout refus (noyau, règle bloquante, contrôle d'accès de K, erreur imprévue) : proposition laissée en attente.
      const text = PosError.is(e) ? `${e.code} : ${e.message}` : e instanceof Error ? e.message : String(e);
      return { pending: 'refused', note: `Accepté, application refusée : ${text}`.slice(0, 2000) };
    }
  }

  /**
   * `files.choose` : la personne choisit un fichier dans le dialogue du système (`shell.chooseFile`, aucun nouveau
   * dialogue) ; son contenu est remis en lecture seule, borné. Refusés : lien symbolique, fichier spécial, fichier du
   * dossier de l'espace ou du dossier des réglages (coffre des secrets), fichier trop volumineux. Aucun chemin n'est
   * rendu au code, seulement le nom du fichier.
   */
  private async chooseFile(p: Record<string, unknown>, setTarget: (t: string) => void, clock: RunClock) {
    if (this.filesChosen >= CHOSEN_FILES_PER_RUN) throw new Refusal('limit', `Au plus ${CHOSEN_FILES_PER_RUN} choix de fichier par exécution.`);
    this.filesChosen++;
    const exts = p.extensions as string[] | undefined;
    // Titre fourni par l'extension : présenté comme SON texte (entre guillemets, borné, sans caractère de contrôle),
    // jamais comme un message de l'application (M2-N-8).
    const own = typeof p.title === 'string' ? p.title.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').trim().slice(0, CHOSEN_FILE_TITLE_MAX) : '';
    const title = `Extension « ${this.run.extensionName ?? this.run.extensionId} » — choisir un fichier à lui remettre${own ? ` ; texte de l’extension : « ${own} »` : ''}`;
    // Attente de la personne : la durée maximale d'exécution est suspendue (le calcul du code reste compté par l'hôte),
    // et le choix a sa propre limite (M2-N-4). Un choix fait après cette limite n'est jamais lu.
    const resume = clock.pause();
    let timer: NodeJS.Timeout | null = null;
    let chosen: string | null;
    try {
      chosen = await Promise.race([
        this.app.call('shell.chooseFile', { title, ...(exts && exts.length ? { filters: [{ name: 'Fichiers', extensions: exts }] } : {}) }),
        new Promise<never>((_r, reject) => {
          timer = setTimeout(() => reject(new Refusal('limit', `Aucun fichier choisi dans le délai (${CHOICE_WAIT_MAX_MS / 1000} s) : le choix est abandonné ; un choix fait ensuite n’est pas lu.`)), CHOICE_WAIT_MAX_MS);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
      resume();
    }
    if (!chosen) {
      setTarget('fichier : aucun choisi');
      return { data: { chosen: false }, coveredBy: (fresh: EffectiveScope[]) => fresh.length > 0 };
    }
    const name = basename(chosen);
    setTarget(`fichier « ${name} »`);
    return { data: this.readChosen(chosen, name), coveredBy: (fresh: EffectiveScope[]) => fresh.length > 0 };
  }

  /**
   * Lecture d'un fichier choisi (M2-N-8) : fichier ordinaire seulement (ni lien, ni dossier, ni fichier spécial, contrôlé
   * sur le descripteur ouvert) ; hors des pseudo-systèmes de fichiers `/proc`, `/sys`, `/dev` ; hors du dossier de
   * l'espace ouvert, des espaces connus du poste (récents, dernier ouvert) et des réglages (coffre des secrets) ; lu par
   * un flux borné (la taille annoncée n'est pas crue).
   */
  private readChosen(chosen: string, name: string): { chosen: true; name: string; size: number; base64: string } {
    let st;
    try {
      st = lstatSync(chosen);
    } catch {
      throw new Refusal('file', 'Fichier choisi illisible.');
    }
    if (st.isSymbolicLink() || !st.isFile()) throw new Refusal('file', 'Seul un fichier ordinaire peut être lu (ni lien, ni dossier, ni fichier spécial).');
    const real = realPathOf(chosen);
    if (process.platform !== 'win32' && SYSTEM_PSEUDO_DIRS.some((dir) => isWithinDirectory(dir, real))) {
      throw new Refusal('file', 'Fichier du système (/proc, /sys, /dev) : il ne peut pas être remis à une extension.');
    }
    const settings = this.app.settings.get();
    const forbidden = [this.s.info.directory, this.app.opts.settingsDir, ...settings.recent.map((r) => r.directory), settings.lastWorkspace].filter(
      (d): d is string => typeof d === 'string' && d.length > 0,
    );
    if (forbidden.some((dir) => isWithinDirectory(realPathOf(dir), real))) {
      throw new Refusal('file', 'Ce fichier appartient à un espace de travail du poste ou aux réglages de l’application : il ne peut pas être remis à une extension.');
    }
    let fd: number;
    try {
      fd = openSync(real, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0) | (fsConstants.O_NONBLOCK ?? 0));
    } catch {
      throw new Refusal('file', 'Fichier choisi illisible.');
    }
    try {
      if (!fstatSync(fd).isFile()) throw new Refusal('file', 'Seul un fichier ordinaire peut être lu (ni lien, ni dossier, ni fichier spécial).');
      const buf = Buffer.alloc(CHOSEN_FILE_MAX_BYTES + 1);
      let total = 0;
      for (;;) {
        const n = readSync(fd, buf, total, buf.length - total, null);
        if (n === 0) break;
        total += n;
        if (total > CHOSEN_FILE_MAX_BYTES) throw new Refusal('file', `Fichier trop volumineux (${CHOSEN_FILE_MAX_BYTES / 1024} Kio au plus).`);
      }
      const bytes = buf.subarray(0, total);
      return { chosen: true, name, size: total, base64: bytes.toString('base64') };
    } catch (e) {
      if (e instanceof Refusal) throw e;
      throw new Refusal('file', 'Fichier choisi illisible.');
    } finally {
      closeSync(fd);
    }
  }

  /**
   * `network.hosts` : requête HTTPS vers une origine déclarée par la version exécutée ET accordée ; faite par
   * l'application avec le transport borné commun (`boundedFetch`) et une connexion contrôlée sur l'adresse résolue
   * (`network.ts`). Aucun cookie ni identifiant de l'application ; messages et journal passés par `scrubSecrets`.
   */
  private async networkFetch(p: Record<string, unknown>, permission: string, setTarget: (t: string) => void) {
    if (this.networkRequests >= NETWORK_REQUESTS_PER_RUN) throw new Refusal('limit', `Au plus ${NETWORK_REQUESTS_PER_RUN} requêtes réseau par exécution.`);
    const headers = (p.headers as Record<string, string> | undefined) ?? {};
    const secrets = Object.values(headers);
    const scrub = (t: string) => scrubSecrets(t, secrets);
    let u: URL;
    try {
      u = new URL(p.url as string);
    } catch {
      throw new Refusal('network', 'Adresse illisible.');
    }
    const origin = originOf(u.href);
    const method = (p.method as string | undefined) ?? 'GET';
    setTarget(scrub(`${method} ${origin ?? '?'}${u.pathname}`));
    if (u.protocol !== 'https:') throw new Refusal('network', 'HTTPS seulement : la requête est refusée.');
    if (u.username || u.password) throw new Refusal('network', 'Aucun identifiant dans l’adresse.');
    const declared = (this.run.network?.hosts ?? []).find((h) => h.origin === origin);
    if (!declared) throw new Refusal('network', `Hôte non déclaré par l’extension (${origin}) : la requête est refusée.`);
    const granted = this.grantedHost(permission, origin!);
    if (!granted) throw new Refusal('network', `Hôte non accordé (${origin}) : la requête est refusée.`);
    // Réseau local joignable seulement si l'origine est DÉCLARÉE « hôte local » par la version exécutée ET ACCORDÉE
    // « local » (M2-N-1) : une mise à jour ne l'ouvre jamais d'elle-même.
    const allowLocal = declared.local && granted.local;
    const body = p.body as string | undefined;
    if (body !== undefined && Buffer.byteLength(body, 'utf8') > NETWORK_REQUEST_BODY_MAX_BYTES) throw new Refusal('limit', `Corps de requête trop volumineux (${NETWORK_REQUEST_BODY_MAX_BYTES / 1024} Kio au plus).`);
    const sent: Record<string, string> = { 'user-agent': 'ProjectOS-Extension' };
    for (const [k, v] of Object.entries(headers)) if (!FORBIDDEN_HEADERS.test(k)) sent[k.toLowerCase()] = v;
    this.networkRequests++;
    const refusal: AddressRefusal = { reason: null };
    try {
      const res = await boundedFetch(
        extensionFetchFor(this.app, allowLocal, refusal),
        { method, url: u.href, headers: sent, ...(body !== undefined ? { body } : {}) },
        { timeoutMs: NETWORK_TIMEOUT_MS, maxBytes: NETWORK_RESPONSE_MAX_BYTES },
      );
      const type = res.headers.get('content-type') ?? '';
      const textual = /^(text\/|application\/(json|xml|[a-z.+-]*\+json|[a-z.+-]*\+xml|javascript|x-www-form-urlencoded))/i.test(type);
      const bodyOut = Buffer.from(res.body);
      const out: Record<string, string> = {};
      // En-têtes rendus au code tels que reçus : le masquage des secrets ne vaut que pour le journal et les messages
      // (M2-N-5).
      for (const h of RESPONSE_HEADERS) {
        const v = res.headers.get(h);
        if (v !== null) out[h] = v;
      }
      return {
        data: { status: res.status, headers: out, ...(textual ? { text: bodyOut.toString('utf8') } : { base64: bodyOut.toString('base64') }) },
        // Hôte retiré de l'accord pendant la requête : rien ne sort.
        coveredBy: () => {
          const now = this.grantedHost(permission, origin!);
          return now !== null && (!allowLocal || now.local);
        },
      };
    } catch (e) {
      // Texte fermé au code (RX-5) : ni adresse résolue ni message du système ; le détail reste au seul journal.
      if (refusal.reason) throw new Refusal('network', 'Adresse refusée (réseau local ou réservé) : la requête n’est pas envoyée.', scrub(`Adresse refusée : ${refusal.reason}.`));
      if (e instanceof TransportError) throw new Refusal('network', scrub(e.message));
      throw new Refusal('network', 'Requête impossible.', scrub(`Requête impossible : ${e instanceof Error ? e.message : String(e)}`));
    }
  }

  /**
   * Requêtes du processus isolé coupées par l'isolation (session de l'hôte) pendant l'exécution (X4-3, critère
   * « tentative tracée » du plan §4) : une ligne au journal des appels, refusée, code `isolation_blocked`.
   */
  traceIsolationBlocked(count: number): void {
    if (count <= 0) return;
    this.journal('isolation', 'requêtes du processus isolé', false, 'isolation_blocked', `${count} requête(s) du processus isolé coupée(s) par l’isolation (session de l’hôte) : rien n’est sorti.`);
  }

  /** Trace d'un appel (numérotation propre au journal : un `seq` rejoué ou fabriqué ne peut rien écraser). */
  private journal(capability: string, target: string, allowed: boolean, code: string | null, message: string): boolean {
    const seq = ++this.journalSeq;
    try {
      this.s.tx(() =>
        this.s.db.run(
          'INSERT INTO extension_calls (run_id, seq, at, capability, target, allowed, code, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          this.run.id, seq, this.s.now(), capability.slice(0, 64), target.slice(0, 300), allowed ? 1 : 0, code, message.slice(0, 1000),
        ),
      );
      return true;
    } catch (e) {
      // Espace fermé entre-temps, ou panne de la base : l'appel n'est pas tracé, il est donc refusé.
      if (!this.s.isClosed) console.error('[extensions] trace d’un appel impossible', e);
      return false;
    }
  }
}
