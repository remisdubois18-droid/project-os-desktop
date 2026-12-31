/**
 * Filet commun à tous les écrans (D-1400) : ce qui est en train d'être écrit, et que rien n'a encore enregistré, est gardé toutes les
 * quelques secondes dans la base chiffrée (`ui.keepUnsaved`, `running`). Un arrêt brutal ne perd alors que la dernière frappe : le texte est
 * proposé à la réouverture, comme après un verrouillage. Rien ne se voit à l'écran tant que tout va bien.
 *
 * Une copie par fiche, refaite sous le même identifiant ; elle part dès qu'il n'y a plus rien à perdre (enregistré, envoyé, abandonné).
 * Les écrans qui gardent leur propre brouillon n'y passent pas (`data-own-copy`), un bulletin anonyme non plus. Règles pures, sans page :
 * `typing-shelter.ts` y branche le registre des frappes.
 */
import type { UnsavedAboutRef } from '../../core/contracts/api/ui';
import type { KeptField, Snapshot } from './typing-ledger';
import { pushTo } from '../../core/domain/grouping';

/** `ms` : délai au plus entre une frappe et sa copie ; `settledMs` : après un enregistrement, pour retirer la copie devenue inutile. */
export const NET_PACE = { ms: 5_000, settledMs: 300, afterFailureMs: 30_000 };

export interface NetSteps {
  /** Saisies qu'un arrêt ferait perdre maintenant. */
  waiting(): readonly Snapshot[];
  /** Écrit la copie d'une fiche (`null` : page sans fiche), la même que `id` s'il est donné ; rend son identifiant. */
  keep(id: string | null, fields: KeptField[], about: UnsavedAboutRef | null): Promise<string>;
  discard(id: string): Promise<unknown>;
  /** Des copies restent alors que l'espace est ouvert (écran en panne) : l'accueil les propose tout de suite. */
  left(): void;
}

export const recordKey = (about: UnsavedAboutRef | null): string => (about ? `${about.kind}:${about.id}` : '');

/** Saisies rangées par fiche, dans l'ordre où elles ont été relevées. */
export function byRecord(all: readonly Snapshot[]): Snapshot[][] {
  const groups = new Map<string, Snapshot[]>();
  for (const x of all) pushTo(groups, recordKey(x.about), x);
  return [...groups.values()];
}

/**
 * Copies tenues par l'écriture en cours dans cette fenêtre : elles n'attendent personne, l'écran d'accueil ne les propose pas. Une copie retirée
 * y reste : la liste de l'écran, relue avant, la dirait perdue.
 */
const held = new Set<string>();
export const heldByNet = (id: string): boolean => held.has(id);

export class TypingNet {
  private readonly copies = new Map<string, { id: string; written: string }>();
  private tail: Promise<unknown> = Promise.resolve();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private paused = false;

  constructor(private readonly steps: NetSteps) {}

  private stopTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private queue<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.tail.then(fn, fn);
    this.tail = next.catch(() => undefined);
    return next;
  }

  private later(ms: number): void {
    if (!this.paused) this.timer ??= setTimeout(() => this.look(), ms);
  }

  /** Frappe ou choix. Un délai déjà lancé n'est pas repoussé : une frappe continue est copiée aussi. */
  touched(): void {
    this.later(NET_PACE.ms);
  }

  /** Une écriture a réussi : une copie devenue inutile part tout de suite, sans attendre le prochain relevé. */
  settled(): void {
    if (this.copies.size === 0) return;
    this.stopTimer();
    this.later(NET_PACE.settledMs);
  }

  private look(): void {
    this.timer = null;
    void this.queue(() => this.write());
  }

  /** `failed` : un écran vient de tomber en panne. Un texte qui n'est plus à l'écran n'a pas été abandonné, sa copie reste. */
  private async write(failed = false): Promise<void> {
    if (this.paused) return;
    // Une copie faite de seuls choix ne vaut pas une annonce après un arrêt : ils se refont d'un geste.
    const groups = byRecord(this.steps.waiting()).filter((g) => g.some((x) => x.typed));
    const now = new Map(groups.map((g) => [recordKey(g[0]!.about), JSON.stringify(g.flatMap((x) => x.fields))]));
    let left = false;
    for (const [key, copy] of [...this.copies]) {
      if (failed ? now.get(key) === copy.written : now.has(key)) continue;
      this.copies.delete(key);
      if (failed) {
        held.delete(copy.id);
        left = true;
      } else await this.remove(copy.id);
    }
    if (left) this.steps.left();
    let refused = false;
    for (const group of groups) {
      const { about } = group[0]!;
      const key = recordKey(about);
      const known = this.copies.get(key);
      if (known?.written === now.get(key)) continue;
      try {
        const id = await this.steps.keep(known?.id ?? null, group.flatMap((x) => x.fields), about);
        held.add(id);
        this.copies.set(key, { id, written: now.get(key)! });
      } catch {
        // Disque plein, espace fermé entre-temps : la saisie reste à l'écran, un nouvel essai vient plus tard.
        refused = true;
      }
    }
    if (this.copies.size > 0 || refused) this.later(refused ? NET_PACE.afterFailureMs : NET_PACE.ms);
  }

  private async remove(id: string): Promise<void> {
    await this.steps.discard(id).catch(() => undefined);
  }

  /** L'espace va se verrouiller : la mise à l'abri reprend ces copies (une par fiche) sous le même identifiant. */
  async handOver(): Promise<Map<string, string>> {
    this.paused = true;
    this.stopTimer();
    await this.tail;
    const ids = new Map([...this.copies].map(([key, c]) => [key, c.id]));
    this.stop();
    return ids;
  }

  /** L'espace reste ouvert : le filet reprend. */
  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.touched();
  }

  /**
   * Sortie choisie par la personne : ce qui n'est pas enregistré est abandonné, les copies aussi. Si l'espace reste finalement ouvert, le
   * filet reprend plus tard. Sans effet pendant une mise à l'abri, qui tient déjà les copies.
   */
  async forget(): Promise<void> {
    if (this.paused) return;
    this.stopTimer();
    await this.queue(async () => {
      this.stopTimer();
      const ids = [...this.copies.values()].map((c) => c.id);
      this.copies.clear();
      for (const id of ids) await this.remove(id);
    });
    this.later(NET_PACE.afterFailureMs);
  }

  /** L'application s'arrête sans que la personne ait répondu : dernière copie, proposée à la réouverture. */
  async now(): Promise<void> {
    if (this.paused) return;
    this.stopTimer();
    await this.queue(() => this.write());
  }

  /** Un écran est tombé en panne (`error-boundary.tsx`). */
  screenFailed(): void {
    if (this.paused || this.copies.size === 0) return;
    this.stopTimer();
    void this.queue(() => this.write(true));
  }

  stop(): void {
    this.stopTimer();
    this.paused = true;
    for (const c of this.copies.values()) held.delete(c.id);
    this.copies.clear();
  }
}

let running: TypingNet | null = null;
/** Filet de l'espace ouvert ; `null` : aucun espace ouvert. */
export const typingNet = {
  get: (): TypingNet | null => running,
  set: (next: TypingNet | null): void => void (running = next),
};
