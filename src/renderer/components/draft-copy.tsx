/**
 * Brouillon d'un document (page Word, présentation, classeur, tableau blanc, schéma), d'une méthode du Studio, d'un commentaire, ou d'un autre
 * objet dont le contenu se construit (formulaire, sondage, analyse, modèle : D-1401), gardé pendant l'écriture : un arrêt brutal ne perd que
 * les dernières secondes (`backend/modules/ui/drafts.ts`). Rien n'est repris d'office : `WaitingDrafts` le propose à la personne à la
 * réouverture. Les autres écrans sont tenus par le filet commun (`typing-net.ts`), qui laisse de côté un cadre marqué `ownCopy`.
 *
 * Une écriture tient une seule copie, la sienne : elle ne remplace jamais une copie qui attend une réponse. La copie part quand tout est
 * enregistré, ou quand la personne abandonne (`drop`). Un écran retiré avec un texte non enregistré la laisse : ce peut être une panne.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ApiResult } from '../../core/contracts/api';
import type { DraftKind, WaitingDraft } from '../../core/contracts/api/ui';
import { call, toApiError } from '../api/client';
import { useQuery } from '../api/hooks';
import { registerBeforeClose } from './before-close';
import { askConfirm } from './confirm-dialog';
import { closeAccepted, type KeptCopy } from './leave-guard';
import { formatDateTime } from './dates';
import { useToast } from './toast';
import { Button } from './ui';

/** Délai entre deux copies ; plus long pour un texte lourd (images comprises), dont chaque copie coûte. */
export const DRAFT_PACE = { ms: 5_000, heavyMs: 20_000, heavyFrom: 1_000_000 };

export type DraftCopy = ApiResult<'ui.readDraft'>;

export interface DraftSubject {
  kind: DraftKind;
  /** Élément du document ou du fil de commentaires, ou « clé@version » d'une méthode. */
  subjectId: string;
}

/** Copies tenues par une écriture ouverte en ce moment : elles n'attendent personne. */
const held = new Set<string>();
const watchers = new Set<() => void>();
let turn = 0;
const changed = () => {
  turn++;
  for (const w of watchers) w();
};
const subscribe = (w: () => void) => {
  watchers.add(w);
  return () => void watchers.delete(w);
};

/** Ce que l'écran donne à garder, relu à chaque copie. */
export interface DraftSource extends DraftSubject {
  baseVersion: number;
  /** Quelque chose n'est pas enregistré. */
  dirty: boolean;
  read: () => string;
}

/** Tient la copie d'une écriture : une à la fois, dans l'ordre des demandes. Sans React, pour être essayé seul. */
export class DraftKeeper {
  private id: string | null = null;
  private tail: Promise<unknown> = Promise.resolve();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private wait = DRAFT_PACE.ms;
  private dropped = false;
  private live = true;
  /** Il y a eu quelque chose à garder depuis la dernière suppression. */
  private had = false;

  /** `dropOnExit` : la personne qui ferme l'application sans enregistrer abandonne sa saisie, la copie part avec elle. */
  constructor(private source: DraftSource, private readonly onFailed: (failed: boolean) => void, private readonly dropOnExit = false) {}

  /** L'une après l'autre : la seconde copie connaît le repère de la première, et une suppression ne double jamais une écriture. */
  private queue(fn: () => Promise<unknown>): Promise<unknown> {
    this.tail = this.tail.then(fn, fn);
    return this.tail;
  }

  private stopTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  /** Écrit tout de suite, avant un verrouillage ; `false` : la copie a été refusée. */
  async keepNow(): Promise<boolean> {
    if (!this.source.dirty) return true;
    return (await this.write(true)) === true;
  }

  private write(open: boolean): Promise<unknown> {
    this.stopTimer();
    const { kind, subjectId, baseVersion, read } = this.source;
    const content = read();
    this.wait = content.length > DRAFT_PACE.heavyFrom ? DRAFT_PACE.heavyMs : DRAFT_PACE.ms;
    return this.queue(async () => {
      try {
        const kept = await call('ui.keepDraft', { ...(this.id ? { id: this.id } : {}), kind, subjectId, baseVersion, content, open });
        this.id = kept.id;
        if (open) held.add(kept.id);
        if (this.live) this.onFailed(false);
        return true;
      } catch (e) {
        // Espace fermé pendant l'écriture : il n'y a plus d'écran à prévenir.
        if (this.live && toApiError(e).code !== 'WORKSPACE_NOT_OPEN') this.onFailed(true);
        return false;
      }
    });
  }

  /** État donné par l'écran, sans rien écrire. */
  see(source: DraftSource): void {
    this.source = source;
  }

  /** Le texte, ou la version d'où il part, a changé. */
  touched(): void {
    if (!this.source.dirty) {
      if (this.had) this.drop();
      return;
    }
    this.had = true;
    this.dropped = false;
    // Un délai déjà lancé n'est pas repoussé : une frappe continue est copiée aussi.
    this.timer ??= setTimeout(() => void this.write(true), this.wait);
  }

  /** Tout est enregistré, ou la personne abandonne : la copie est supprimée. */
  drop(): void {
    this.stopTimer();
    this.dropped = true;
    this.had = false;
    if (this.live) this.onFailed(false);
    void this.queue(async () => {
      const id = this.id;
      if (!id) return;
      this.id = null;
      await call('ui.discardDraft', { id }).catch(() => undefined);
      held.delete(id);
      changed();
    });
  }

  /** L'écriture continue une copie reprise. */
  adopt(id: string): void {
    this.id = id;
    this.had = true;
    held.add(id);
    changed();
  }

  open(): () => void {
    this.live = true;
    return registerBeforeClose(() => {
      if (this.dropOnExit && closeAccepted()) this.drop();
      return this.timer === null ? this.tail : this.write(true);
    });
  }

  /** L'écran s'en va. Avec un texte non enregistré : dernière copie, qui attendra dans le document. */
  leave(): void {
    this.live = false;
    this.stopTimer();
    if (this.source.dirty && !this.dropped) void this.write(false);
    void this.queue(async () => {
      if (!this.id) return;
      held.delete(this.id);
      changed();
    });
  }
}

export interface DraftCopyState extends KeptCopy {
  /** Dernière copie refusée : l'écran dit que le texte n'est pas protégé. */
  failed: boolean;
  drop: () => void;
  adopt: (id: string) => void;
  keepNow: () => Promise<boolean>;
}

/** `stamp` change à chaque modification ; `adopted` : copie reprise dès l'ouverture ; `dropOnExit` : voir `DraftKeeper`. */
export function useDraftCopy({ stamp, adopted, dropOnExit, ...source }: DraftSource & { stamp: unknown; adopted?: string | undefined; dropOnExit?: boolean }): DraftCopyState {
  const [failed, setFailed] = useState(false);
  const [, redraw] = useState(0);
  const latest = useRef(stamp);
  latest.current = stamp;
  const sheltered = useRef<{ stamp: unknown } | null>(null);
  const [keeper] = useState(() => new DraftKeeper(source, setFailed, dropOnExit));
  keeper.see(source);
  const { dirty, baseVersion } = source;
  useEffect(() => {
    if (adopted) keeper.adopt(adopted);
  }, [adopted, keeper]);
  useEffect(() => keeper.touched(), [dirty, stamp, baseVersion, keeper]);
  useEffect(() => {
    const stop = keeper.open();
    return () => {
      stop();
      keeper.leave();
    };
  }, [keeper]);
  const keepNow = async () => {
    const at = { stamp: latest.current };
    const isKept = await keeper.keepNow();
    sheltered.current = isKept ? at : null;
    // La marque du cadre (`ownCopy`) le dit aux champs.
    redraw((n) => n + 1);
    return isKept;
  };
  return { failed, isSheltered: () => sheltered.current !== null && Object.is(sheltered.current.stamp, latest.current), drop: () => keeper.drop(), adopt: (id) => keeper.adopt(id), keepNow };
}

/**
 * Marque du cadre d'un éditeur qui tient sa copie : le filet commun n'en fait pas une seconde, sauf si celle-ci est refusée. `sheltered` : elle
 * vaut aussi pour le verrouillage.
 */
export const ownCopy = (copy: Pick<DraftCopyState, 'failed' | 'isSheltered'>): { 'data-own-copy'?: 'running' | 'sheltered' } => (copy.failed ? {} : { 'data-own-copy': copy.isSheltered() ? 'sheltered' : 'running' });

/** Dit que le texte en cours n'est pas protégé d'un arrêt ; rien sinon. */
export function DraftNotKept({ copy }: { copy: DraftCopyState }) {
  if (!copy.failed) return null;
  return (
    <p className="small" role="status" data-draft-not-kept>
      Le brouillon n’a pas pu être gardé en cas d’arrêt. Enregistrez souvent.
    </p>
  );
}

/** Copies qui attendent une réponse : celles d'un document ou d'une méthode, ou (sans `of`) celles qu'un arrêt a coupées. */
export function useWaitingDrafts(of?: DraftSubject): { drafts: WaitingDraft[]; reload: () => void } {
  const at = useSyncExternalStore(subscribe, () => turn, () => turn);
  const q = useQuery(() => call('ui.waitingDrafts', of ? { of: { kind: of.kind, subjectId: of.subjectId } } : {}), [of?.kind, of?.subjectId, at], () => false);
  return { drafts: (q.data ?? []).filter((d) => !held.has(d.id)), reload: q.reload };
}

/** Objets sans versions montrées (D-687, D-1401) : leur numéro interne ne se dit pas. `null` : un formulaire pas encore enregistré. */
const UNVERSIONED: Partial<Record<DraftKind, { changed: string; stays: string }>> = {
  diagram: { changed: 'Le modèle a changé depuis.', stays: 'Le modèle enregistré reste.' },
  'project-template': { changed: 'Le modèle a changé depuis.', stays: 'Le modèle enregistré reste.' },
  'work-template': { changed: 'Le modèle a changé depuis.', stays: 'Le modèle enregistré reste.' },
  form: { changed: 'Le formulaire a changé depuis.', stays: 'Les formulaires enregistrés restent.' },
  survey: { changed: 'Le sondage a changé depuis.', stays: 'Le sondage enregistré reste.' },
  analysis: { changed: 'L’analyse a changé depuis.', stays: 'L’analyse enregistrée reste.' },
};

export const confirmDropDraft = (d: Pick<WaitingDraft, 'at' | 'kind'>): Promise<boolean> =>
  askConfirm({
    title: 'Supprimer ce brouillon ?',
    message: `Le texte écrit le ${formatDateTime(d.at)} sera effacé pour de bon. ${UNVERSIONED[d.kind]?.stays ?? (d.kind === 'comment' ? 'Les commentaires publiés restent.' : 'Les versions enregistrées restent.')}`,
    confirmLabel: 'Supprimer',
    cancelLabel: 'Garder',
  });

/** Schéma ou tableau blanc : deux dessins ne se fusionnent pas. Si une version est arrivée depuis, la personne l'accepte avant de reprendre. */
export const confirmOlderDraft = async (draft: Pick<DraftCopy, 'baseVersion'>, latest: number): Promise<boolean> =>
  draft.baseVersion >= latest ||
  askConfirm({
    title: `Reprendre sans la version ${latest} ?`,
    message: `Votre brouillon part de la version ${draft.baseVersion}. Une fois enregistré, il deviendra la version ${latest + 1}, sans les changements de la version ${latest}. Celle-ci reste dans l’historique.`,
    confirmLabel: 'Reprendre mon brouillon',
    cancelLabel: 'Garder l’écran actuel',
    danger: false,
  });

export async function dropWaitingDraft(id: string): Promise<void> {
  await call('ui.discardDraft', { id });
  changed();
}

function waitingSince(kind: DraftSubject['kind'], base: number, latest: number | undefined): string {
  if (kind === 'comment') return 'Il n’est pas publié.';
  const isOlder = latest !== undefined && latest > base;
  const plain = UNVERSIONED[kind];
  if (plain) return isOlder ? plain.changed : kind === 'diagram' ? 'Il n’est pas dans le modèle.' : 'Reprenez-le pour continuer.';
  return isOlder ? `Il part de la version ${base} ; la version ${latest} est arrivée depuis.` : 'Il n’est dans aucune version.';
}

/** Rendu par `onResume` : le brouillon dit la même chose que ce qui est enregistré. */
export const SAME_AS_SAVED = 'same-as-saved';

/** « Un texte non enregistré du … » en tête du document : la personne reprend ou supprime. */
export function WaitingDrafts({ kind, subjectId, latestVersion, resumeLabel = 'Reprendre ce texte', closed, onResume }: DraftSubject & { resumeLabel?: string; /** Pourquoi rien ne se reprend ici ; le brouillon reste gardé. */ closed?: string | undefined; /** Dernière version connue, pour dire qu'une autre est arrivée depuis. */ latestVersion?: number | undefined; onResume: (copy: DraftCopy) => unknown }) {
  const { drafts } = useWaitingDrafts({ kind, subjectId });
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const resume = async (id: string) => {
    if ((await onResume(await call('ui.readDraft', { id }))) !== SAME_AS_SAVED) return;
    await dropWaitingDraft(id);
    toast.info('Ce texte est déjà enregistré.');
  };
  const act = (title: string, fn: () => Promise<void>) => {
    setBusy(true);
    fn()
      .catch((e: unknown) => {
        toast.error(title, [toApiError(e).message]);
        changed();
      })
      .finally(() => setBusy(false));
  };
  return (
    <>
      {drafts.map((d) => (
        <section key={d.id} className="banner banner-info" aria-label={`Brouillon du ${formatDateTime(d.at)}`} data-waiting-draft={d.id}>
          <p>
            <strong>Un {kind === 'comment' ? 'commentaire commencé' : 'texte non enregistré'} du {formatDateTime(d.at)} vous attend.</strong>{' '}
            {closed ? `${closed} Il reste gardé jusque-là.` : waitingSince(kind, d.baseVersion, latestVersion)}
          </p>
          <div className="documents-actions">
            {!closed && <Button size="sm" disabled={busy} onClick={() => act('Reprise impossible', () => resume(d.id))}>
              {resumeLabel}
            </Button>}
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void confirmDropDraft(d).then((yes) => yes && act('Suppression impossible', () => dropWaitingDraft(d.id)))}>
              Supprimer…
            </Button>
          </div>
        </section>
      ))}
    </>
  );
}
