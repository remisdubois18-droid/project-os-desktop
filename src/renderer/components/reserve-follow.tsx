/**
 * « Suivre ces réserves ? » (mandat D-288, tranche CH-RD ; D-293 Q27) : fenêtre, déroulé et résumé partagés par l'onglet des
 * étapes, la clôture et l'onglet Recette. Il vit ici parce qu'un module de `features/` n'en importe pas un autre (précédent :
 * `linked-create.tsx`, dont ce geste reprend le patron).
 *
 * - Une ligne par réserve du texte de la décision (`followLines`, noyau), préremplie et modifiable ; une ligne déjà suivie est
 *   décochée et non modifiable. Rien n'est écrit avant « Suivre les N réserves » ; « Ne rien suivre » ferme sans aucun appel.
 * - Déroulé (`ReserveFollowRun`, sans JSX) : pour chaque ligne cochée, dans l'ordre, `items.create` de la réserve (état
 *   initial), `items.create` de l'action « Lever la réserve : … » (état initial, jamais rangée au tableau), puis `links.create`
 *   action → réserve (`CHAIN_LINK_KIND`). Un seul déroulé à la fois ; panne : arrêt, phrase, « Reprendre » ou « Relier à
 *   nouveau » sans jamais recréer un élément déjà créé.
 * - « Annuler » (droits `items.delete` et `links.delete` à « oui ») : corbeille de chaque action et de chaque réserve avec sa
 *   révision de création, puis retrait des liens posés ; un élément modifié depuis (`CONFLICT`) est gardé avec son lien.
 * - Droits lus sans trace (`decisionFor`) à l'ouverture de la fenêtre seulement ; les appels passent sous le compte de cette
 *   lecture (`callFor`). Le noyau contrôle chaque appel (droits par type compris) : un refus arrête le déroulé, avec son motif.
 * - Avis non modal d'une méthode non éligible (tranche CH-RD-M, D-294) : le motif, puis la version publiée de la même méthode qui
 *   porte un type réserve et le geste exact de changement de version, ou, à défaut, la version de la bibliothèque à faire ajouter
 *   (`followUpgradeHint`, noyau). Versions lues après la décision seulement, jamais au rendu ; aucune écriture.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ApiParams, ApiResult } from '../../core/contracts/api';
import type { Item, Link, MilestoneDecision, Project } from '../../core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../core/contracts/method';
import { projectWritable } from '../../core/domain/project-writable';
import { compareSemver } from '../../core/domain/semver';
import { CHAIN_LINK_KIND } from '../../core/raid/treatments';
import {
  actionFollowDraft,
  decisionOrigin,
  decisionPlace,
  FOLLOWED_KIND,
  followedFrom,
  followLines,
  followTypes,
  followUpgradeHint,
  hasUnfollowed,
  latestDecision,
  MAX_RESERVE_LINES,
  norm,
  RESERVES_DECISION_LABEL,
  reserveFollowDraft,
  type FollowedReserve,
} from '../../core/quality/reserve-follow';
import { atomicWhy, call, callFor, toApiError, withBatch, type AccountPin, type Atomic } from '../api/client';
import { decisionFor, type Permission } from './permissions';
import { plural } from './text';
import { Button, Modal } from './ui';
import './reserve-follow.css';

type Written = 'items.create' | 'links.create' | 'items.delete' | 'links.delete' | 'items.get';
export type FollowCall = <M extends Written>(method: M, params: ApiParams<M>) => Promise<ApiResult<M>>;

export interface FollowInput {
  projectId: string;
  reserveType: ObjectTypeDef;
  actionType: ObjectTypeDef;
  /** Phrase de provenance (`decisionOrigin`). */
  origin: string;
  /** Lignes cochées, dans l'ordre, telles que la personne les a laissées. */
  lines: string[];
  /** Texte d'origine de chaque ligne dans la décision (même ordre) ; absent : le texte de la ligne. */
  sources?: (string | null)[] | undefined;
}

export interface FollowRow {
  line: string;
  /** Texte d'origine de la ligne dans la décision, s'il a été modifié dans la fenêtre. */
  source: string | null;
  reserve: Item | null;
  action: Item | null;
  link: Link | null;
}

/** `idle` : rien d'écrit ; `running` : écritures en cours ; `stopped` : arrêté sur une panne ; `done` : tout créé et relié ; `undone` : « Annuler » joué. */
export type FollowPhase = 'idle' | 'running' | 'stopped' | 'done' | 'undone';

export interface FollowUndo {
  removed: Item[];
  kept: { item: Item; why: string }[];
  removedLinks: number;
}

export interface FollowSnapshot {
  phase: FollowPhase;
  rows: FollowRow[];
  /** Ligne et étape de la panne, et son motif. */
  /** `rolledBack` : le déroulé était un seul lot (DATA-01, D-351), annulé en entier : rien n'est écrit, « Recommencer » refait tout. */
  failed: { index: number; step: 'reserve' | 'action' | 'link'; error: string; rolledBack?: true } | null;
  undo: FollowUndo | null;
}

const IDLE: FollowSnapshot = { phase: 'idle', rows: [], failed: null, undo: null };
/** Paire gardée par « Annuler » : la réserve et son action restent ensemble dès que l'une a été modifiée depuis sa création. */
export const keptPair = (reserve: Item, action: Item | null, modified: Item): string =>
  `${action ? `${reserve.ref} et ${action.ref} gardées` : `${reserve.ref} gardée`} : ${modified.ref} a été modifiée depuis, la paire reste avec son lien`;

/** Suite d'écritures du suivi, sans JSX (essayée seule) ; `onChange` reçoit chaque état. */
export class ReserveFollowRun {
  private snap: FollowSnapshot = IDLE;
  private running: Promise<FollowSnapshot> | null = null;
  private input: FollowInput | null = null;

  /**
   * `atomic` (l'écran : `withBatch`, DATA-01, D-351) : chaque déroulé (« Suivre », « Recommencer ») est un seul lot ; une panne ou une coupure
   * n'écrit rien. Sans lui (essais), les écritures se gardent une à une et « Reprendre » continue là où le déroulé s'est arrêté.
   */
  constructor(
    private readonly call: FollowCall,
    private onChange: (s: FollowSnapshot) => void = () => undefined,
    private readonly atomic?: Atomic<FollowCall>,
  ) {}

  /** Écouteur de l'état (la fenêtre rouverte reprend le même déroulé, gardé par l'écran). */
  listen(onChange: (s: FollowSnapshot) => void): void {
    this.onChange = onChange;
  }

  get snapshot(): FollowSnapshot {
    return this.snap;
  }

  get busy(): boolean {
    return this.running !== null;
  }

  private set(next: FollowSnapshot): FollowSnapshot {
    this.snap = next;
    this.onChange(next);
    return next;
  }

  /** Un seul déroulé à la fois : un second appel pendant qu'une étape court rend la même promesse. */
  private once(step: () => Promise<FollowSnapshot>): Promise<FollowSnapshot> {
    if (this.running) return this.running;
    const p = step().finally(() => {
      this.running = null;
    });
    this.running = p;
    return p;
  }

  private row(i: number, patch: Partial<FollowRow>): void {
    const rows = this.snap.rows.map((r, j) => (j === i ? { ...r, ...patch } : r));
    this.set({ ...this.snap, rows });
  }

  /** Va jusqu'au bout depuis l'état présent, en un seul lot si `atomic` est donné ; ne recrée jamais une réserve ni une action déjà créées. */
  private async proceed(): Promise<FollowSnapshot> {
    if (!this.atomic) return this.steps(this.call);
    const before = this.snap.rows;
    let stopped: FollowSnapshot['failed'] = null;
    try {
      await this.atomic(async (c) => {
        const s = await this.steps(c);
        if (s.phase !== 'done') {
          stopped = s.failed;
          throw new Error(s.failed?.error ?? 'Déroulé incomplet : annulé en entier.');
        }
        return s;
      });
      return this.snap;
    } catch (e) {
      const f = stopped as FollowSnapshot['failed'];
      return this.set({ ...this.snap, rows: before, phase: 'stopped', failed: f ? { ...f, rolledBack: true } : { index: 0, step: 'reserve', error: atomicWhy(e), rolledBack: true } });
    }
  }

  private async steps(call: FollowCall): Promise<FollowSnapshot> {
    const input = this.input!;
    this.set({ ...this.snap, phase: 'running', failed: null });
    for (let i = 0; i < this.snap.rows.length; i++) {
      const r = this.snap.rows[i]!;
      if (!r.reserve) {
        try {
          const d = reserveFollowDraft(input.reserveType, r.line, input.origin, r.source);
          this.row(i, { reserve: await call('items.create', { projectId: input.projectId, typeKey: d.typeKey, title: d.title, fields: d.fields }) });
        } catch (e) {
          return this.set({ ...this.snap, phase: 'stopped', failed: { index: i, step: 'reserve', error: toApiError(e).message } });
        }
      }
      const reserve = this.snap.rows[i]!.reserve!;
      if (!this.snap.rows[i]!.action) {
        try {
          const d = actionFollowDraft(input.actionType, reserve.ref, r.line, input.origin);
          this.row(i, { action: await call('items.create', { projectId: input.projectId, typeKey: d.typeKey, title: d.title, fields: d.fields }) });
        } catch (e) {
          return this.set({ ...this.snap, phase: 'stopped', failed: { index: i, step: 'action', error: toApiError(e).message } });
        }
      }
      const action = this.snap.rows[i]!.action!;
      if (!this.snap.rows[i]!.link) {
        try {
          this.row(i, { link: await call('links.create', { projectId: input.projectId, fromId: action.id, toId: reserve.id, kind: CHAIN_LINK_KIND }) });
        } catch (e) {
          return this.set({ ...this.snap, phase: 'stopped', failed: { index: i, step: 'link', error: toApiError(e).message } });
        }
      }
    }
    return this.set({ ...this.snap, phase: 'done', failed: null });
  }

  /** « Suivre les N réserves » : rien d'écrit avant cet appel. Déjà engagé : reprend (aucune recréation). */
  create(input: FollowInput): Promise<FollowSnapshot> {
    return this.once(async () => {
      if (this.snap.phase === 'done') return this.snap;
      if (this.snap.phase === 'idle' || this.snap.phase === 'undone') {
        if (input.lines.length === 0) return this.snap;
        this.input = input;
        this.gone = new Set();
        this.removed = [];
        this.unlinked = new Set();
        this.set({ ...IDLE, rows: input.lines.map((line, i) => ({ line, source: input.sources?.[i] ?? null, reserve: null, action: null, link: null })) });
      }
      return this.proceed();
    });
  }

  /** « Reprendre » ou « Relier à nouveau » : continue là où le déroulé s'est arrêté. */
  resume(): Promise<FollowSnapshot> {
    // Plus de reprise dès qu'une annulation a commencé : une action pourrait naître pour une réserve déjà à la corbeille.
    return this.once(async () => (this.snap.phase === 'stopped' && this.input && !this.snap.undo ? this.proceed() : this.snap));
  }

  /**
   * « Annuler tout » : pour chaque ligne, la réserve et l'action sont relues (`items.get`) ; si l'une a été modifiée depuis sa création,
   * **la paire** est gardée, avec son lien, et c'est dit. Sinon : corbeille de l'action puis de la réserve (révision de création), puis
   * retrait du lien. Un refus autre qu'une modification (droit, coupure) laisse « Annuler » offert pour réessayer, sans rejouer ce qui
   * est déjà retiré.
   */
  undo(): Promise<FollowSnapshot> {
    return this.once(async () => {
      if (this.snap.phase !== 'done' && this.snap.phase !== 'stopped') return this.snap;
      const kept: FollowUndo['kept'] = [];
      let retry = false;
      // Annulation commencée : la reprise n'est plus offerte (`resume`), même si cette passe est interrompue.
      this.set({ ...this.snap, undo: this.snap.undo ?? { removed: [], kept: [], removedLinks: 0 } });
      rows: for (const r of this.snap.rows) {
        const pair = [r.action, r.reserve].filter((x): x is Item => !!x && !this.gone.has(x.id));
        if (pair.length === 0) continue;
        if (!this.checked.has(r)) {
          for (const it of pair) {
            let now: Item;
            try {
              now = await this.call('items.get', { id: it.id });
            } catch (e) {
              retry = true;
              kept.push({ item: it, why: `${it.ref} non retirée : ${toApiError(e).message}` });
              continue rows;
            }
            if (now.rev !== it.rev || now.deletedAt) {
              kept.push({ item: r.reserve!, why: keptPair(r.reserve!, r.action, it) });
              continue rows;
            }
          }
          this.checked.add(r);
        }
        for (const it of pair) {
          try {
            await this.call('items.delete', { id: it.id, rev: it.rev });
            this.removed.push(it);
            this.gone.add(it.id);
          } catch (e) {
            const err = toApiError(e);
            if (err.code === 'CONFLICT') kept.push({ item: it, why: keptPair(r.reserve!, this.gone.has(r.action?.id ?? '') ? null : r.action, it) });
            else {
              retry = true;
              kept.push({ item: it, why: `${it.ref} non retirée : ${err.message}` });
            }
            continue rows;
          }
        }
      }
      for (const r of this.snap.rows) {
        if (!r.link || this.unlinked.has(r.link.id) || !this.gone.has(r.link.fromId) || !this.gone.has(r.link.toId)) continue;
        try {
          await this.call('links.delete', { id: r.link.id });
          this.unlinked.add(r.link.id);
        } catch (e) {
          retry = true;
          kept.push({ item: r.reserve!, why: `lien de ${r.reserve!.ref} non retiré : ${toApiError(e).message}` });
        }
      }
      const undo = { removed: [...this.removed], kept, removedLinks: this.unlinked.size };
      return this.set({ ...this.snap, phase: retry ? this.snap.phase : 'undone', failed: retry ? this.snap.failed : null, undo });
    });
  }

  /** Lignes relues sans modification (la relecture n'est pas refaite au nouvel essai). */
  private checked = new Set<FollowRow>();
  private gone = new Set<string>();
  private removed: Item[] = [];
  private unlinked = new Set<string>();
}

const STATUS_WORD = { open: 'ouverte', blocked: 'bloquante', lifted: 'levée', cancelled: 'annulée' } as const;

/**
 * Résumé d'une décision dans un historique : « Réserves suivies : RS-1 (ouverte), RS-2 (levée) », les actions reliées si on les
 * connaît, et « Suivre ces réserves… » s'il reste une ligne non suivie et si le projet s'écrit (`onFollow`).
 */
export function FollowSummary(p: {
  followed: readonly FollowedReserve[];
  /** Actions reliées par réserve (onglet Recette, qui lit les liens) ; absent : non dites. */
  actionsOf?: ((reserveId: string) => Item[]) | undefined;
  openItem?: ((id: string) => void) | undefined;
  onFollow?: (() => void) | null | undefined;
  /** Phrase dite à la place du bouton (projet clôturé, méthode non éligible). */
  note?: string | null | undefined;
}) {
  if (p.followed.length === 0 && !p.onFollow && !p.note) return null;
  const name = (it: Item) =>
    p.openItem ? (
      <button type="button" className="link-button" onClick={() => p.openItem!(it.id)}>
        {it.ref}
      </button>
    ) : (
      it.ref
    );
  return (
    <div className="reserve-follow-summary small" data-reserve-follow="resume">
      {p.followed.length > 0 && (
        <span data-reserve-follow="suivies">
          Réserves suivies :{' '}
          {p.followed.map((f, i) => {
            const actions = p.actionsOf?.(f.item.id) ?? [];
            return (
              <span key={f.item.id} data-reserve={f.item.ref}>
                {i > 0 ? ', ' : ''}
                {name(f.item)} ({STATUS_WORD[f.status]})
                {actions.length > 0 && (
                  <>
                    {' '}
                    — {plural(actions.length, 'action', 'actions')} :{' '}
                    {actions.map((a, j) => (
                      <span key={a.id}>
                        {j > 0 ? ', ' : ''}
                        {name(a)}
                      </span>
                    ))}
                  </>
                )}
              </span>
            );
          })}
        </span>
      )}{' '}
      {p.onFollow && (
        <Button size="sm" onClick={p.onFollow}>
          Suivre ces réserves…
        </Button>
      )}
      {p.note && <span className="muted">{p.note}</span>}
    </div>
  );
}

export interface FollowRights {
  create: Permission;
  link: Permission;
  remove: Permission;
  unlink: Permission;
  account: AccountPin;
  /** Lecture des droits en échec : son motif (aucun droit n'est alors supposé). */
  error?: string | undefined;
}

/** Droits du geste, lus sans trace à l'ouverture de la fenêtre (jamais au rendu d'un onglet). */
export async function readFollowRights(projectId: string): Promise<FollowRights> {
  const [create, link, remove, unlink] = await Promise.all(
    ['items.create', 'links.create', 'items.delete', 'links.delete'].map((m) => decisionFor(m, projectId)),
  );
  return { create: create!.permission, link: link!.permission, remove: remove!.permission, unlink: unlink!.permission, account: create!.account };
}

/** Le geste est offert : créer et relier ne sont pas refusés d'avance (`partial` : le noyau décide selon le type). */
export const canFollow = (r: FollowRights | null): boolean => !!r && r.create !== 'no' && r.link !== 'no';
export const NO_FOLLOW_RIGHT = 'Votre compte ne peut pas créer d’éléments ou poser de liens dans ce projet : les réserves restent en texte.';

export interface DraftLine {
  text: string;
  /** Texte de la ligne dans la décision (avant modification). */
  source: string;
  checked: boolean;
  followed: Item | null;
}

/** Lignes de départ de la fenêtre : préremplies, cochées sauf celles déjà suivies. */
export function draftLines(reserves: string, followed: readonly FollowedReserve[]): { lines: DraftLine[]; dropped: number } {
  const { lines, dropped } = followLines(reserves, followed);
  return { lines: lines.map((l) => ({ text: l.text, source: l.text, checked: !l.followed, followed: l.followed })), dropped };
}

/** Lignes à créer : cochées, non suivies, non vides ; une ligne rendue identique à une précédente (`norm` du noyau) n'est créée qu'une fois. */
const chosen = (lines: readonly DraftLine[]): DraftLine[] => {
  const seen = new Set<string>();
  return lines.filter((l) => {
    const k = norm(l.text);
    if (!l.checked || l.followed || k === '' || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};
export const chosenLines = (lines: readonly DraftLine[]): string[] => chosen(lines).map((l) => l.text.trim());

export interface FollowViewProps {
  place: string;
  decision: Pick<MilestoneDecision, 'decidedBy' | 'decidedAt'>;
  lines: DraftLine[];
  dropped: number;
  actionTypes: ObjectTypeDef[];
  actionTypeKey: string;
  rights: FollowRights | null;
  snapshot: FollowSnapshot;
  busy: boolean;
  onLine: (index: number, patch: Partial<DraftLine>) => void;
  onActionType: (key: string) => void;
  onFollow: () => void;
  onNothing: () => void;
  onResume: () => void;
  onUndo: () => void;
  onClose: () => void;
  onOpen?: ((id: string) => void) | undefined;
}

const refs = (items: (Item | null)[]) =>
  items
    .filter((x): x is Item => !!x)
    .map((x) => x.ref)
    .join(', ');

/** Compte rendu du déroulé (sans état propre : essayé par un rendu statique). */
export function FollowOutcome({
  snapshot: s,
  canUndo,
  busy,
  onResume,
  onUndo,
}: {
  snapshot: FollowSnapshot;
  canUndo: boolean;
  busy: boolean;
  onResume: () => void;
  onUndo: () => void;
}) {
  const done = s.rows.filter((r) => r.reserve && r.action && r.link);
  const undoReport = (u: FollowUndo) => (
    <>
      <p>
        {plural(u.removed.length, 'élément mis à la corbeille', 'éléments mis à la corbeille', 'Aucun élément mis à la corbeille')}
        {u.removed.length > 0 ? ` (${u.removed.length > 1 ? 'restaurables' : 'restaurable'}) : ${refs(u.removed)}` : ''} ;{' '}
        {plural(u.removedLinks, 'lien retiré', 'liens retirés', 'aucun lien retiré')}.
      </p>
      {u.kept.map((k) => (
        <p key={`${k.item.id}-${k.why}`}>{k.why.replace(/\.$/, '')}.</p>
      ))}
    </>
  );
  if (s.phase === 'undone' && s.undo) {
    return (
      <div role="status" aria-live="polite" data-reserve-follow="annule">
        {undoReport(s.undo)}
      </div>
    );
  }
  if (s.phase === 'idle') return null;
  if (s.phase === 'running') {
    return (
      <p role="status" aria-live="polite" data-reserve-follow="en-cours">
        Enregistrement en cours : {plural(done.length, 'réserve suivie', 'réserves suivies', 'aucune réserve suivie')} sur {s.rows.length}.
      </p>
    );
  }
  // « Annuler » interrompu par un refus autre qu'une modification : le compte rendu, et « Annuler » reste offert pour réessayer.
  const partialUndo = s.undo && (
    <div role="alert" data-reserve-follow="annulation-incomplete">
      {undoReport(s.undo)}
    </div>
  );
  const undo = canUndo && (
    <Button size="sm" disabled={busy} onClick={onUndo}>
      Annuler
    </Button>
  );
  if (s.phase === 'done') {
    return (
      <div role="status" aria-live="polite" data-reserve-follow="fait">
        <p>
          {plural(done.length, 'réserve suivie', 'réserves suivies')} : {refs(done.map((r) => r.reserve))}, {done.length > 1 ? 'chacune reliée' : 'reliée'} à
          son action au tableau ({refs(done.map((r) => r.action))}).
        </p>
        {partialUndo}
        {undo}
      </div>
    );
  }
  const f = s.failed;
  const line = f ? (s.rows[f.index]?.line ?? '') : '';
  return (
    <div role="alert" data-reserve-follow="panne">
      <p>
        {plural(done.length, 'réserve suivie', 'réserves suivies', 'Aucune réserve suivie')}
        {f ? ` ; « ${line} » n’a pas abouti : ${f.rolledBack ? f.error.replace(/[.\s]+$/, '') : f.error}` : ''}
        {f?.rolledBack
          ? '. Rien n’a été écrit'
          : f?.step === 'link'
          ? ` (${s.rows[f.index]!.reserve!.ref} et ${s.rows[f.index]!.action!.ref} sont créées, sans lien)`
          : f?.step === 'action'
            ? ` (${s.rows[f.index]!.reserve!.ref} est créée, sans action)`
            : ''}
        .
      </p>
      {!s.undo && (
        <>
          <Button size="sm" variant="primary" disabled={busy} onClick={onResume}>
            {f?.rolledBack ? 'Recommencer' : f?.step === 'link' ? 'Relier à nouveau' : 'Reprendre'}
          </Button>{' '}
        </>
      )}
      {undo}
      {partialUndo}
    </div>
  );
}

/** Fenêtre « Suivre ces réserves ? » (sans état propre : essayée par un rendu statique). */
export function ReserveFollowView(p: FollowViewProps) {
  const engaged = p.snapshot.phase !== 'idle';
  const chosen = chosenLines(p.lines);
  const allowed = canFollow(p.rights);
  const canUndo = !!p.rights && p.rights.remove === 'yes' && p.rights.unlink === 'yes';
  const footer: ReactNode = engaged ? (
    <Button variant="primary" disabled={p.busy} onClick={p.onClose}>
      Terminer
    </Button>
  ) : (
    <>
      <Button onClick={p.onNothing}>Ne rien suivre</Button>
      {allowed && (
        <Button variant="primary" disabled={p.busy || chosen.length === 0} aria-busy={p.busy || undefined} onClick={p.onFollow}>
          {chosen.length === 1 ? 'Suivre la réserve' : chosen.length === 0 ? 'Suivre les réserves' : `Suivre les ${chosen.length} réserves`}
        </Button>
      )}
    </>
  );
  return (
    <Modal title="Suivre ces réserves ?" onClose={engaged ? p.onClose : p.onNothing} footer={footer} wide>
      <div className="reserve-follow" data-reserve-follow="fenetre">
        <p className="small">
          Décision « {RESERVES_DECISION_LABEL} » — {p.place}, par {p.decision.decidedBy}. Chaque ligne cochée devient une réserve à suivre jusqu’à sa levée,
          avec une action « Lever la réserve : … » au tableau, reliée à elle ; les deux rappellent la décision. Décochez ce qui ne mérite pas de suivi.
        </p>
        {!p.rights && <p className="small muted">Lecture de vos droits…</p>}
        {p.rights && !allowed && (
          <p className="small" role="note" data-reserve-follow="sans-droit">
            {p.rights.error ? `Vos droits n’ont pas pu être lus (${p.rights.error}) : les réserves restent en texte.` : NO_FOLLOW_RIGHT}
          </p>
        )}
        <ol className="reserve-follow-lines" aria-label="Réserves de la décision">
          {p.lines.map((l, i) => (
            <li key={i} data-reserve-line={i + 1} data-followed={l.followed ? l.followed.ref : undefined}>
              <input
                type="checkbox"
                aria-label={`Suivre la réserve ${i + 1}`}
                checked={l.checked && !l.followed}
                disabled={!!l.followed || engaged}
                onChange={(e) => p.onLine(i, { checked: e.target.checked })}
              />
              <input
                type="text"
                aria-label={`Réserve ${i + 1}`}
                value={l.text}
                maxLength={5000}
                readOnly={!!l.followed || engaged}
                onChange={(e) => p.onLine(i, { text: e.target.value })}
              />
              {l.followed && <span className="small muted"> déjà suivie ({l.followed.ref})</span>}
            </li>
          ))}
        </ol>
        {p.dropped > 0 && (
          <p className="small" data-reserve-follow="au-dela">
            {plural(p.dropped, 'ligne de plus n’est pas proposée', 'lignes de plus ne sont pas proposées')} ({MAX_RESERVE_LINES} au plus) : elles restent dans
            le texte de la décision ; modifiez une ligne ci-dessus pour en reprendre une.
          </p>
        )}
        {p.actionTypes.length > 1 && (
          <p className="studio-label">
            <label htmlFor="reserve-follow-type">Type de l’action</label>{' '}
            <select id="reserve-follow-type" value={p.actionTypeKey} disabled={engaged} onChange={(e) => p.onActionType(e.target.value)}>
              {p.actionTypes.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </p>
        )}
        <FollowOutcome snapshot={p.snapshot} canUndo={canUndo} busy={p.busy} onResume={p.onResume} onUndo={p.onUndo} />
      </div>
    </Modal>
  );
}

export interface ReserveFollowDialogProps {
  projectId: string;
  decision: MilestoneDecision;
  /** Jalon en mots (`decisionPlace`). */
  place: string;
  /** Phrase de provenance (`decisionOrigin`). */
  origin: string;
  reserveType: ObjectTypeDef;
  actionTypes: ObjectTypeDef[];
  followed: readonly FollowedReserve[];
  onClose: () => void;
  onOpen?: ((id: string) => void) | undefined;
}

/**
 * Déroulés gardés au niveau du module, communs aux trois écrans (étapes, clôture, recette), par `projet:décision` : ils survivent au
 * changement d'onglet et au remontage d'un écran. Seule une relance de l'application les perd.
 */
const RUNS = new Map<string, KeptRun>();
const runKey = (projectId: string, decisionId: string) => `${projectId}:${decisionId}`;
/** Déroulé gardé pour cette décision, ou rien. */
export const keptRun = (projectId: string, decisionId: string): KeptRun | undefined => RUNS.get(runKey(projectId, decisionId));
/** Garde un déroulé (la fenêtre l'appelle dès qu'elle écrit). */
export const keepRun = (projectId: string, decisionId: string, kept: KeptRun): void => void RUNS.set(runKey(projectId, decisionId), kept);
/** Déroulé inachevé (panne, ou écritures en cours) : la fenêtre rouverte le reprend. */
const unfinished = (k: KeptRun | undefined): k is KeptRun => !!k && (k.run.snapshot.phase === 'stopped' || k.run.snapshot.phase === 'running' || k.run.busy);

/** Déroulé gardé pour une décision, avec les lignes telles que la personne les a laissées. */
export interface KeptRun {
  run: ReserveFollowRun;
  lines: DraftLine[];
  actionTypeKey: string;
}

/** Fenêtre complète : droits lus à l'ouverture, lignes modifiables, un `ReserveFollowRun` par décision (verrou compris). */
export function ReserveFollowDialog(p: ReserveFollowDialogProps) {
  // Déroulé inachevé (panne, ou écritures en cours), gardé au niveau du module (`RUNS`) : une fenêtre fermée, un onglet quitté ou un
  // écran remonté se rouvre sur le même déroulé (« Reprendre », « Relier à nouveau », « Annuler ») ; achevé ou annulé : nouvelle fenêtre.
  const [kept] = useState(() => {
    const k = keptRun(p.projectId, p.decision.id);
    return unfinished(k) ? k : null;
  });
  const [start] = useState(() => draftLines(p.decision.reserves ?? '', p.followed));
  const [lines, setLines] = useState<DraftLine[]>(kept?.lines ?? start.lines);
  const [actionTypeKey, setActionTypeKey] = useState(kept?.actionTypeKey ?? p.actionTypes[0]!.key);
  const [rights, setRights] = useState<FollowRights | null>(null);
  const [snapshot, setSnapshot] = useState<FollowSnapshot>(kept?.run.snapshot ?? IDLE);
  const [busy, setBusy] = useState(false);
  const runRef = useRef<ReserveFollowRun | null>(kept?.run ?? null);
  useEffect(() => {
    let live = true;
    runRef.current?.listen((s) => live && setSnapshot(s));
    readFollowRights(p.projectId)
      .then((r) => live && setRights(r))
      .catch((e: unknown) => live && setRights({ create: 'no', link: 'no', remove: 'no', unlink: 'no', account: undefined, error: toApiError(e).message }));
    return () => {
      live = false;
    };
  }, [p.projectId]);
  const run = () => {
    if (!runRef.current) {
      const pin = rights?.account;
      const call: FollowCall = (m, params) => (callFor as (a: AccountPin, m: unknown, p: unknown) => Promise<never>)(pin, m, params);
      runRef.current = new ReserveFollowRun(call, setSnapshot, withBatch as unknown as Atomic<FollowCall>);
    }
    keepRun(p.projectId, p.decision.id, { run: runRef.current, lines, actionTypeKey });
    return runRef.current;
  };
  const go = (step: (r: ReserveFollowRun) => Promise<FollowSnapshot>) => {
    const r = run();
    if (r.busy) return;
    setBusy(true);
    void step(r).finally(() => setBusy(false));
  };
  // Pas de fermeture pendant les écritures (la croix, Échap et « Terminer » attendent la fin de l'étape).
  const writing = busy || snapshot.phase === 'running' || !!runRef.current?.busy;
  const close = () => {
    if (!writing) p.onClose();
  };
  const actionType = p.actionTypes.find((t) => t.key === actionTypeKey) ?? p.actionTypes[0]!;
  return (
    <ReserveFollowView
      place={p.place}
      decision={p.decision}
      lines={lines}
      dropped={start.dropped}
      actionTypes={p.actionTypes}
      actionTypeKey={actionTypeKey}
      rights={rights}
      snapshot={snapshot}
      busy={writing}
      onLine={(i, patch) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)))}
      onActionType={setActionTypeKey}
      onFollow={() =>
        go((r) =>
          r.create({
            projectId: p.projectId,
            reserveType: p.reserveType,
            actionType,
            origin: p.origin,
            lines: chosenLines(lines),
            sources: chosen(lines).map((l) => (l.text.trim() === l.source ? null : l.source)),
          }),
        )
      }
      onNothing={close}
      onResume={() => go((r) => r.resume())}
      onUndo={() => go((r) => r.undo())}
      onClose={close}
      onOpen={p.onOpen}
    />
  );
}

/**
 * Suite d'un enregistrement de décision : `open` (fenêtre d'office : « Validé avec réserves », méthode éligible, projet modifiable,
 * au moins une ligne non suivie), `notice` (méthode non éligible : le motif, avis non modal), sinon `null`.
 */
export function followAfterDecision(p: {
  def: MethodDefinition;
  writable: boolean;
  items: readonly Item[];
  decisions: readonly MilestoneDecision[];
  at: { phaseKey: string | null; pointKey?: string | null; kind: MilestoneDecision['kind'] };
}): { open?: MilestoneDecision; notice?: string } | null {
  if (p.at.kind !== FOLLOWED_KIND) return null;
  const types = followTypes(p.def);
  if (!types.ok) return { notice: types.reason };
  if (!p.writable) return null;
  const d = latestDecision(p.decisions, p.at);
  return d?.reserves?.trim() && hasUnfollowed(d, followedFrom(p.def, d, p.items)) ? { open: d } : null;
}

/** Lecture des versions (client de l'interface, ou simulée par un essai). */
export type MethodsReader = {
  list: () => Promise<readonly { key: string; version: string; status: string }[]>;
  get: (key: string, version: string) => Promise<MethodDefinition>;
};
const methodsReader: MethodsReader = {
  list: () => call('methods.list'),
  get: async (key, version) => (await call('methods.get', { key, version })).definition,
};
/** Bibliothèque des méthodes prêtes à l'emploi (~1 Mo) : lue à la première demande, hors du démarrage (US-018). */
const libraryDefinitions = async (): Promise<readonly MethodDefinition[]> => {
  try {
    return (await import('../../core/methods/library')).METHOD_LIBRARY.map((e) => e.definition);
  } catch {
    return []; // Bibliothèque illisible : l'avis reste, sans proposition de la bibliothèque (jamais d'erreur à l'écran).
  }
};

/**
 * Complément de l'avis (CH-RD-M) : versions publiées de la même clé, plus récentes que celle du projet, lues une fois après la
 * décision ; puis `followUpgradeHint`. La bibliothèque n'est proposée que pour une version absente de l'espace (une version
 * présente mais dépréciée ne s'« ajoute » pas). Liste illisible : la bibliothèque seule ; une définition illisible parmi les
 * versions plus récentes : rien de plus que l'avis (on ne sait pas). Jamais d'erreur à l'écran pour un avis.
 */
export async function readUpgradeHint(def: MethodDefinition, read: MethodsReader = methodsReader): Promise<string | null> {
  let rows: readonly { key: string; version: string; status: string }[];
  try {
    rows = await read.list();
  } catch {
    return followUpgradeHint(def, [], await libraryDefinitions());
  }
  const newer = rows.filter((m) => m.key === def.key && compareSemver(m.version, def.version) > 0);
  const present = new Set(newer.map((m) => m.version));
  const got = await Promise.allSettled(newer.filter((m) => m.status === 'published').map((m) => read.get(m.key, m.version)));
  const published = got.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  const library = got.some((r) => r.status === 'rejected') ? [] : (await libraryDefinitions()).filter((d) => !present.has(d.version) || d.key !== def.key);
  return followUpgradeHint(def, published, library);
}

/** Avis non modal : « Réserves non suivies une à une. », le motif, puis le complément s'il y en a un. */
export function FollowNotice({ notice, hint, onClose }: { notice: string; hint: string | null; onClose: () => void }) {
  return (
    <div className="banner banner-info" role="status" data-reserve-follow="avis">
      <span>
        Réserves non suivies une à une. {notice}
        {hint ? <span data-reserve-follow="version"> {hint}</span> : null}
      </span>{' '}
      <Button size="sm" onClick={onClose}>
        Fermer l’avis
      </Button>
    </div>
  );
}

/** Méthode vide (aucun type) : `followTypes` la dit non éligible. */
const EMPTY_METHOD = { objectTypes: [], workflows: [], phases: [], views: [] } as unknown as MethodDefinition;

/** Phrase d'un projet clôturé (la clôture le met en lecture : rien ne peut être créé). */
export const CLOSED_FOLLOW_NOTE = 'Projet clôturé : ces réserves restent en texte. Rouvrez le projet pour les suivre une à une.';

export interface ReserveFollowHook {
  /** Résumé et bouton d'une décision (historique) ; `null` pour une décision sans réserves. */
  summary: (d: MilestoneDecision, actionsOf?: (reserveId: string) => Item[]) => ReactNode;
  /** Après un « Validé avec réserves » réussi : ouvre la fenêtre d'office, ou l'avis non modal si la méthode n'est pas éligible. */
  afterDecision: (decisions: readonly MilestoneDecision[], at: { phaseKey: string | null; pointKey?: string | null; kind: MilestoneDecision['kind'] }) => void;
  /** Fenêtre ouverte, ou rien. */
  dialog: ReactNode;
  /** Avis non modal (méthode non éligible), ou rien. */
  notice: ReactNode;
  /** Motif de non-éligibilité de la méthode ; `null` : éligible. */
  reason: string | null;
}

/**
 * Branchement commun aux écrans (étapes, clôture, recette) : une seule façon de résumer, d'offrir et d'ouvrir le suivi. Le projet
 * doit s'écrire (`projectWritable`) pour offrir le bouton ; projet clôturé : `CLOSED_FOLLOW_NOTE`. Aucune lecture au rendu.
 */
export function useReserveFollow(q: {
  /** Absente (écran rendu sans méthode, par exemple un essai) : rien n'est proposé. */
  def: MethodDefinition | undefined;
  project: Pick<Project, 'id' | 'status' | 'copy' | 'handedBack'>;
  items: readonly Item[];
  openItem?: ((id: string) => void) | undefined;
}): ReserveFollowHook {
  const p = { ...q, def: q.def ?? EMPTY_METHOD, items: q.items ?? [] };
  const [open, setOpen] = useState<MilestoneDecision | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const hintToken = useRef(0);
  const types = useMemo(() => followTypes(p.def), [q.def]);
  const writable = projectWritable(p.project);
  const summary = (d: MilestoneDecision, actionsOf?: (reserveId: string) => Item[]) => {
    if (d.kind !== FOLLOWED_KIND || !d.reserves?.trim() || !types.ok) return null;
    const followed = followedFrom(p.def, d, p.items);
    // Déroulé inachevé (panne) gardé au niveau du module pour cette décision : le bouton reste offert pour le reprendre.
    const left = hasUnfollowed(d, followed) || unfinished(keptRun(p.project.id, d.id));
    return (
      <FollowSummary
        followed={followed}
        actionsOf={actionsOf}
        openItem={p.openItem}
        onFollow={writable && left ? () => setOpen(d) : null}
        note={!writable && left && p.project.status === 'closed' ? CLOSED_FOLLOW_NOTE : null}
      />
    );
  };
  const afterDecision: ReserveFollowHook['afterDecision'] = (decisions, at) => {
    if (!q.def) return;
    const next = followAfterDecision({ def: p.def, writable, items: p.items, decisions, at });
    if (next?.open) setOpen(next.open);
    else if (next?.notice) {
      setNotice(next.notice);
      setHint(null);
      // Le geste nommé n'existe que pour un projet actif (panneau « Version de la méthode ») ; réponse tardive d'un avis fermé ou
      // remplacé ignorée (jeton).
      const token = (hintToken.current += 1);
      if (p.project.status === 'active') void readUpgradeHint(p.def).then((h) => (hintToken.current === token ? setHint(h) : undefined));
    }
  };
  const dialog =
    open && types.ok ? (
      <ReserveFollowDialog
        key={open.id}
        projectId={p.project.id}
        decision={open}
        place={decisionPlace(p.def, open)}
        origin={decisionOrigin(open, decisionPlace(p.def, open))}
        reserveType={types.reserveType}
        actionTypes={types.actionTypes}
        followed={followedFrom(p.def, open, p.items)}
        onClose={() => setOpen(null)}
        onOpen={p.openItem}
      />
    ) : null;
  const noticeEl = notice ? (
    <FollowNotice
      notice={notice}
      hint={hint}
      onClose={() => {
        setNotice(null);
        setHint(null);
        hintToken.current += 1;
      }}
    />
  ) : null;
  return { summary, afterDecision, dialog, notice: noticeEl, reason: types.ok ? null : types.reason };
}
