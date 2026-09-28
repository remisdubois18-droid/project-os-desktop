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
import { capabilityPermission, type ExtensionRunLimits } from '../../../core/extensions';
import type { BackendApp } from '../../app/backend-app';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import type { HostCall, HostReply } from './host-port';

const idSchema = z.string().min(1).max(64);
const PARAMS: Record<string, z.ZodType> = {
  'projects.get': z.strictObject({ projectId: idSchema }),
  'items.list': z.strictObject({ projectId: idSchema, typeKeys: z.array(z.string().min(1).max(120)).min(1).max(50).optional() }),
  'items.get': z.strictObject({ id: idSchema }),
};

const CallSchema = z.strictObject({
  token: z.string().min(1).max(200),
  seq: z.number().int().min(0).max(1_000_000),
  capability: z.string().min(1).max(64),
  params: z.unknown(),
});

interface GrantRow {
  id: string;
  scope: string;
}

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
  return { id: i.id, projectId: i.projectId, ref: i.ref, typeKey: i.typeKey, title: i.title, state: i.state, fields: i.fields, phase: i.phase, createdAt: i.createdAt, updatedAt: i.updatedAt };
}

export class RunBroker {
  private active = true;
  private closedReason = '';
  private readonly stats: BrokerStats = { calls: 0, refused: 0 };
  private journalSeq = 0;

  constructor(
    private readonly app: BackendApp,
    private readonly s: WorkspaceSession,
    readonly run: { id: string; extensionId: string; version: string; permissions: string[]; token: string; limits: ExtensionRunLimits; actorId: string },
    /** Appelé quand une limite du courtier est atteinte : l'exécution doit être arrêtée. */
    private readonly onLimit: (message: string) => void,
  ) {}

  get isActive(): boolean {
    return this.active;
  }

  counts(): BrokerStats {
    return { ...this.stats };
  }

  /** Ferme le courtier : tout appel ultérieur (jeton rejoué compris) est refusé et tracé. */
  close(reason: string): void {
    if (!this.active) return;
    this.active = false;
    this.closedReason = reason;
  }

  /** Traite un appel du code isolé. Ne lève jamais : un refus est une réponse. */
  async handle(raw: HostCall | unknown): Promise<HostReply> {
    const parsed = CallSchema.safeParse(raw);
    const capability = parsed.success ? parsed.data.capability : typeof (raw as { capability?: unknown })?.capability === 'string' ? String((raw as { capability: string }).capability).slice(0, 64) : '?';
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
      if (this.stats.calls + this.stats.refused >= this.run.limits.maxCalls) {
        this.onLimit(`Limite de ${this.run.limits.maxCalls} appels par exécution atteinte : exécution arrêtée.`);
        throw new Refusal('limit', `Limite de ${this.run.limits.maxCalls} appels par exécution atteinte.`);
      }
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
      const { data, coveredBy } = await this.perform(call.capability, p.data as Record<string, unknown>, scopes, (t) => (target = t));
      // Retrait ou arrêt survenu pendant la lecture : rien ne sort. La portée est revérifiée sur les accords relus, pour
      // chaque donnée rendue (un seul des accords retiré suffit à retenir ce qu'il couvrait, essai E4).
      if (!this.active) throw new Refusal('token', 'Exécution arrêtée pendant l’appel : le résultat n’est pas transmis.');
      if (!coveredBy(this.scopes(permission))) throw new Refusal('permission', `Un accord « ${permission} » a été retiré pendant l’appel : le résultat n’est pas transmis.`);
      const size = Buffer.byteLength(JSON.stringify(data) ?? 'null', 'utf8');
      if (size > this.run.limits.maxReplyBytes) throw new Refusal('limit', `Réponse trop volumineuse (${size} octets ; ${this.run.limits.maxReplyBytes} au plus) : précisez la demande.`);
      // Rien ne sort sans trace : si l'appel ne peut pas être tracé, il est refusé.
      if (!this.journal(capability, target, true, null, 'Accepté.')) return { ok: false, error: { code: 'journal', message: 'L’appel n’a pas pu être tracé : il est refusé.' } };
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

  /** Portées des accords en vigueur, relues en base (jamais mises en cache), dans le modèle de K. */
  private scopes(permission: string): EffectiveScope[] {
    return this.s.db
      .all<GrantRow>('SELECT id, scope FROM extension_grants WHERE extension_id = ? AND permission = ? AND revoked_at IS NULL', this.run.extensionId, permission)
      .flatMap((g) => {
        const scope = parseJson<AccessScope | null>(g.scope, null);
        const effective = scope ? intersectScope({ kind: 'workspace' }, scope) : null;
        return effective ? [effective] : [];
      });
  }

  /** Projet et type d'un objet, lus en base pour décider de la portée SANS appeler l'API (aucune donnée rendue). */
  private peekItem(id: string): { projectId: string; typeKey: string } | null {
    const r = this.s.db.get<{ project_id: string; type_key: string }>('SELECT project_id, type_key FROM items WHERE id = ?', id);
    return r ? { projectId: r.project_id, typeKey: r.type_key } : null;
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
  ): Promise<{ data: unknown; coveredBy: (fresh: EffectiveScope[]) => boolean }> {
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
        return { data: kept.map(itemView), coveredBy: (fresh) => kept.every((i) => coversIn(fresh, target(i))) };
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
        return { data: itemView(item), coveredBy: (fresh) => coversIn(fresh, target) };
      }
      default:
        throw new Refusal('unknown_capability', `Capacité inconnue (« ${capability} »).`);
    }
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
