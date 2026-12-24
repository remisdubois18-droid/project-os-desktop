/**
 * Geste commun « créer un élément relié » (mandat D-288, tranche X-Q ; CH-RA, CH-TR, S22) : `items.create`, puis `links.create`
 * (genre `CHAIN_LINK_KIND`, défini une seule fois dans `core/raid/treatments.ts`, de l'élément créé vers l'élément d'origine). Partagé par l'onglet RAID et l'onglet Recette, il vit ici parce
 * qu'un module de `features/` n'en importe pas un autre (`scripts/check-boundaries.mjs` ; précédent : `restore-item.tsx`).
 *
 * - Verrou contre le double clic : tant qu'une étape court, un second appel rend la même promesse (aucun second élément).
 * - À l'écran, créer et relier sont un seul lot (DATA-01, D-351) : un lien refusé n'écrit pas non plus l'élément. Sans lot (essais) :
 *   lien en panne, l'élément créé est gardé et dit ; « Relier à nouveau » ne rejoue que le lien ; un nouveau « créer » sur ce geste ne
 *   recrée jamais l'élément (reprise).
 * - « Annuler » : `items.delete` avec la révision de création (corbeille, restaurable ; un élément modifié depuis est refusé par
 *   le noyau et gardé, avec son lien), puis `links.delete` du lien posé.
 * Les écritures passent par la fonction `call` donnée. Le noyau contrôle chaque appel.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { ApiParams, ApiResult } from '../../core/contracts/api';
import type { FieldValue, Item, Link, Project } from '../../core/contracts/entities';
import type { MethodDefinition } from '../../core/contracts/method';
import { hasItemRight, itemRightNote } from '../../core/domain/project-writable';
import { CHAIN_LINK_KIND } from '../../core/raid/treatments';
import { atomicWhy, toApiError, undoNotSavedSentence, withBatch, type Atomic } from '../api/client';
import { focusAfterGesture } from './gesture-focus';
import { plural } from './text';
import { Button } from './ui';

type Written = 'items.create' | 'links.create' | 'items.delete' | 'links.delete';
export type LinkedCall = <M extends Written>(method: M, params: ApiParams<M>) => Promise<ApiResult<M>>;

export interface LinkedInput {
  projectId: string;
  /** Élément d'origine (risque, exécution) : cible du lien. */
  sourceId: string;
  draft: { typeKey: string; title: string; fields: Record<string, FieldValue> };
  /** Genre du lien, de l'élément créé vers l'élément d'origine ; absent : lien simple (`CHAIN_LINK_KIND`). */
  kind?: string;
}

/** `idle` : rien de créé ; `failed` : création refusée ; `linked` : créé et relié ; `unlinked` : créé, lien en panne ; `undone` : annulé ; `kept` : modifié depuis, gardé. */
export type LinkedPhase = 'idle' | 'failed' | 'linked' | 'unlinked' | 'undone' | 'kept';

export interface LinkedSnapshot {
  phase: LinkedPhase;
  item: Item | null;
  link: Link | null;
  error: string | null;
  /** Liens retirés par « Annuler ». */
  removedLinks: number;
}

const IDLE: LinkedSnapshot = { phase: 'idle', item: null, link: null, error: null, removedLinks: 0 };

/** Suite d'écritures d'un geste, sans JSX (essayée seule) ; `onChange` reçoit chaque état. */
export class LinkedCreation {
  private snap: LinkedSnapshot = IDLE;
  private running: Promise<LinkedSnapshot> | null = null;
  private input: LinkedInput | null = null;

  /**
   * `atomic` (l'écran : `withBatch`, DATA-01, D-351) : créer et relier forment un seul lot, de même que « Annuler » (corbeille et retrait du
   * lien) ; un refus ou une coupure n'écrit rien, jamais un élément sans son lien. Sans lui (essais), les étapes se gardent une à une.
   */
  constructor(
    private readonly call: LinkedCall,
    private readonly onChange: (s: LinkedSnapshot) => void = () => undefined,
    private readonly atomic?: Atomic<LinkedCall>,
  ) {}

  get snapshot(): LinkedSnapshot {
    return this.snap;
  }

  get busy(): boolean {
    return this.running !== null;
  }

  private set(next: LinkedSnapshot): LinkedSnapshot {
    this.snap = next;
    this.onChange(next);
    return next;
  }

  /** Une seule étape à la fois : un second appel pendant qu'une étape court rend la même promesse. */
  private once(step: () => Promise<LinkedSnapshot>): Promise<LinkedSnapshot> {
    if (this.running) return this.running;
    const p = step().finally(() => {
      this.running = null;
    });
    this.running = p;
    return p;
  }

  private async linkStep(item: Item): Promise<LinkedSnapshot> {
    const input = this.input!;
    try {
      const link = await this.call('links.create', { projectId: input.projectId, fromId: item.id, toId: input.sourceId, kind: input.kind ?? CHAIN_LINK_KIND });
      return this.set({ ...this.snap, phase: 'linked', item, link, error: null });
    } catch (e) {
      return this.set({ ...this.snap, phase: 'unlinked', item, link: null, error: toApiError(e).message });
    }
  }

  /** Crée puis relie ; si l'élément existe déjà (lien en panne, ou déjà relié), ne le recrée jamais. */
  create(input: LinkedInput): Promise<LinkedSnapshot> {
    return this.once(async () => {
      const kept = this.snap.item && this.snap.phase !== 'undone' ? this.snap.item : null;
      if (kept) return this.snap.link ? this.snap : this.linkStep(kept);
      this.input = input;
      this.set({ ...IDLE });
      if (this.atomic) {
        try {
          const made = await this.atomic(async (c) => {
            const item = await c('items.create', { projectId: input.projectId, typeKey: input.draft.typeKey, title: input.draft.title, fields: input.draft.fields });
            const link = await c('links.create', { projectId: input.projectId, fromId: item.id, toId: input.sourceId, kind: input.kind ?? CHAIN_LINK_KIND });
            return { item, link };
          });
          return this.set({ ...IDLE, phase: 'linked', item: made.item, link: made.link });
        } catch (e) {
          return this.set({ ...IDLE, phase: 'failed', error: toApiError(e).message });
        }
      }
      let item: Item;
      try {
        item = await this.call('items.create', { projectId: input.projectId, typeKey: input.draft.typeKey, title: input.draft.title, fields: input.draft.fields });
      } catch (e) {
        return this.set({ ...IDLE, phase: 'failed', error: toApiError(e).message });
      }
      this.set({ ...IDLE, phase: 'unlinked', item });
      return this.linkStep(item);
    });
  }

  /** « Relier à nouveau » : seulement le lien, pour l'élément déjà créé. */
  relink(): Promise<LinkedSnapshot> {
    return this.once(async () => (this.snap.item && !this.snap.link && this.snap.phase === 'unlinked' ? this.linkStep(this.snap.item) : this.snap));
  }

  /** « Annuler » : corbeille avec la révision de création, puis retrait du lien posé. */
  undo(): Promise<LinkedSnapshot> {
    return this.once(async () => {
      const { item, link } = this.snap;
      if (!item || (this.snap.phase !== 'linked' && this.snap.phase !== 'unlinked')) return this.snap;
      if (this.atomic) {
        // Seul un refus de `items.delete` lui-même dit « modifié depuis » : un lot expiré ou refusé à la validation (`CONFLICT` aussi) n'a rien vérifié.
        let changedSince = false;
        try {
          await this.atomic(async (c) => {
            try {
              await c('items.delete', { id: item.id, rev: item.rev });
            } catch (e) {
              changedSince = toApiError(e).code === 'CONFLICT';
              throw e;
            }
            if (link) await c('links.delete', { id: link.id });
          });
          return this.set({ ...this.snap, phase: 'undone', link: null, error: null, removedLinks: link ? 1 : 0 });
        } catch (e) {
          if (changedSince) return this.set({ ...this.snap, phase: 'kept', error: null });
          return this.set({ ...this.snap, error: undoNotSavedSentence(atomicWhy(e)) });
        }
      }
      try {
        await this.call('items.delete', { id: item.id, rev: item.rev });
      } catch (e) {
        const err = toApiError(e);
        if (err.code === 'CONFLICT') return this.set({ ...this.snap, phase: 'kept', error: null });
        return this.set({ ...this.snap, error: err.message });
      }
      if (!link) return this.set({ ...this.snap, phase: 'undone', error: null, removedLinks: 0 });
      try {
        await this.call('links.delete', { id: link.id });
        return this.set({ ...this.snap, phase: 'undone', link: null, error: null, removedLinks: 1 });
      } catch (e) {
        return this.set({ ...this.snap, phase: 'undone', error: `le lien n’a pas été retiré : ${toApiError(e).message}`, removedLinks: 0 });
      }
    });
  }
}

export interface LinkedViewProps {
  /** Texte du bouton et nom accessible (qui nomme l'élément d'origine). */
  label: string;
  ariaLabel: string;
  sourceRef: string;
  snapshot: LinkedSnapshot;
  busy: boolean;
  /** Phrase dite après la création (par exemple : le risque garde son état). */
  note?: string | undefined;
  /**
   * Faux : le geste n'est plus offert (par exemple : un problème est déjà relié au risque). Seul le bouton initial est masqué ; un
   * geste déjà engagé garde sa confirmation, sa phrase, « Ouvrir » et « Annuler » (le composant reste monté, avec son état).
   */
  offered?: boolean | undefined;
  /** Pourquoi « Annuler » est grisé : mettre à la corbeille demande la Suppression dans un projet partagé (D-535). */
  undoNote?: string | null | undefined;
  /** Zone du geste : le focus y reste quand son bouton est remplacé. */
  box?: RefObject<HTMLDivElement | null> | undefined;
  onCreate: () => void;
  onRelink: () => void;
  onUndo: () => void;
  onOpen: (id: string) => void;
}

/** Rendu d'un geste selon son état (sans état propre : essayé par un rendu statique). */
export function LinkedCreateView(p: LinkedViewProps) {
  const { snapshot: s, busy } = p;
  const item = s.item;
  const open = item && (
    <Button size="sm" onClick={() => p.onOpen(item.id)}>
      Ouvrir {item.ref}
    </Button>
  );
  const undo = (
    <Button size="sm" disabled={busy || !!p.undoNote} title={p.undoNote ?? undefined} onClick={p.onUndo}>
      Annuler
    </Button>
  );
  if (item && s.phase === 'linked') {
    return (
      <div ref={p.box} className="linked-create" role="status" aria-live="polite">
        <span>
          Élément {item.ref} créé et relié à {p.sourceRef}.{p.note ? ` ${p.note}` : ''}
        </span>{' '}
        {open} {undo}
        {s.error && <span className="small"> {s.error}</span>}
      </div>
    );
  }
  if (item && s.phase === 'unlinked') {
    return (
      <div ref={p.box} className="linked-create" role="alert">
        <span>
          Élément {item.ref} créé, mais le lien avec {p.sourceRef} n’a pas été posé{s.error ? ` : ${s.error}` : ''}.
        </span>{' '}
        <Button size="sm" variant="primary" disabled={busy} onClick={p.onRelink}>
          Relier à nouveau
        </Button>{' '}
        {open} {undo}
      </div>
    );
  }
  if (item && s.phase === 'kept') {
    return (
      <div ref={p.box} className="linked-create" role="status" aria-live="polite">
        <span>Élément {item.ref} modifié depuis sa création : il est gardé, avec son lien.</span> {open}
      </div>
    );
  }
  const offered = p.offered !== false;
  if (!offered && s.phase === 'idle') return null;
  const button = offered && (
    <Button size="sm" disabled={busy} aria-label={p.ariaLabel} aria-busy={busy || undefined} onClick={p.onCreate}>
      {p.label}
    </Button>
  );
  return (
    <div ref={p.box} className="linked-create">
      {button}
      {s.phase === 'failed' && (
        <span role="alert" className="small">
          {' '}
          Rien n’a été créé : {s.error}
        </span>
      )}
      {item && s.phase === 'undone' && (
        <span role="status" className="small">
          {' '}
          Élément {item.ref} mis à la corbeille (restaurable) ; {plural(s.removedLinks, 'lien retiré', 'liens retirés', 'aucun lien à retirer')}
          {s.error ? ` ; ${s.error}` : ''}.
        </span>
      )}
    </div>
  );
}

/** Droits du geste dans un projet partagé (D-535) : créer, puis « Annuler » qui met à la corbeille. L'appelant vérifie l'élément d'origine, que le lien touche aussi. */
export const linkedRights = (project: Pick<Project, 'teamRights'>, def: MethodDefinition, typeKey: string) => ({ offered: hasItemRight(project, def, typeKey), undoNote: itemRightNote(project, def, typeKey, 'delete') });

/** Geste complet : état gardé par la ligne, une `LinkedCreation` par geste (verrou compris). */
export function LinkedCreate(p: Omit<LinkedViewProps, 'snapshot' | 'busy' | 'box' | 'onCreate' | 'onRelink' | 'onUndo'> & { call: LinkedCall; input: () => LinkedInput | null }) {
  const [snapshot, setSnapshot] = useState<LinkedSnapshot>(IDLE);
  const [busy, setBusy] = useState(false);
  const ref = useRef<LinkedCreation | null>(null);
  if (!ref.current) ref.current = new LinkedCreation(p.call, setSnapshot, withBatch as unknown as Atomic<LinkedCall>);
  const g = ref.current;
  const box = useRef<HTMLDivElement>(null);
  const pressed = useRef<Element | null>(null);
  const run = (step: () => Promise<LinkedSnapshot>) => {
    if (g.busy) return;
    pressed.current = document.activeElement;
    setBusy(true);
    void step().finally(() => setBusy(false));
  };
  // Geste fini et affiché : « Ouvrir … », ou le geste de nouveau offert après « Annuler », prend le focus du bouton pressé.
  useEffect(() => {
    if (busy || !pressed.current) return;
    focusAfterGesture(box.current, pressed.current);
    pressed.current = null;
  }, [busy]);
  return (
    <LinkedCreateView
      {...p}
      snapshot={snapshot}
      busy={busy}
      box={box}
      onCreate={() => {
        const input = p.input();
        if (input) run(() => g.create(input));
      }}
      onRelink={() => run(() => g.relink())}
      onUndo={() => run(() => g.undo())}
    />
  );
}
