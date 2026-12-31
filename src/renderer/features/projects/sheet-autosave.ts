/**
 * Fiche projet : chaque champ s'enregistre quand on le quitte, comme la fiche d'une tâche (UXE-16, D-1513). Un seul envoi à la fois, toujours sur la
 * dernière version connue du projet ; une saisie refusée n'est pas renvoyée tant que rien ne change. Sans React.
 */
import type { FieldValue, Project } from '../../../core/contracts/entities';
import type { FieldDef } from '../../../core/contracts/method';
import type { ApiError } from '../../api/client';
import { toApiError } from '../../api/client';
import { fieldDiffers } from '../../components/leave-guard';
import { SAVE_IDLE, SAVE_SENDING, SAVE_TYPING, clockText, type SaveState } from './item-save-text';
import { sheetValues, type SheetDone, type SheetValues } from './sheet-rebase';

export interface SheetPatch {
  id: string;
  rev: number;
  name?: string;
  code?: string | null;
  description?: string;
  fields?: Record<string, FieldValue>;
}

/** Valeur d'un champ de la fiche par sa clé : `name`, `code`, `description`, `fields.<clé>`. */
export const sheetValue = (v: SheetValues, key: string): FieldValue | undefined => (key.startsWith('fields.') ? v.fields[key.slice('fields.'.length)] : v[key as 'name' | 'code' | 'description']);

export function withSheetValue(v: SheetValues, key: string, value: FieldValue | undefined): SheetValues {
  if (!key.startsWith('fields.')) return { ...v, [key]: value ?? '' };
  return { ...v, fields: { ...v.fields, [key.slice('fields.'.length)]: value ?? null } };
}

export interface SheetSnapshot {
  /** Dernière version connue du projet : celle de l'écran, ou celle que l'enregistrement vient de rendre. */
  known: Project;
  sending: boolean;
  savedAt: Date | null;
  failure: ApiError | null;
  /** Ce qui empêche l'envoi, en mots. */
  held: string | null;
  /** Dernière saisie envoyée : ce qu'elle a changé, et les valeurs d'avant. */
  undo: { before: SheetValues; after: SheetValues; keys: string[] } | null;
}

export class SheetAutosave {
  private state: SheetSnapshot;
  private running: Promise<boolean> | null = null;
  private refused: string | null = null;
  /** Dernier enregistrement confirmé par une réponse, et la version qu'il a donnée. */
  private done: (SheetDone & { rev: number }) | null = null;

  constructor(
    project: Project,
    private readonly defs: () => readonly FieldDef[],
    private readonly send: (patch: SheetPatch) => Promise<Project>,
    private readonly changed: (s: SheetSnapshot) => void,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.state = { known: project, sending: false, savedAt: null, failure: null, held: null, undo: null };
  }

  snapshot(): SheetSnapshot {
    return this.state;
  }

  private set(next: Partial<SheetSnapshot>): void {
    this.state = { ...this.state, ...next };
    this.changed(this.state);
  }

  /**
   * Le projet affiché a changé (autre écran, autre ordinateur) : la version la plus récente fait foi. Pendant un envoi, elle attend la réponse : on ne
   * sait pas encore si elle vient de lui. Pendant un rendu : ne prévient personne.
   */
  learn(project: Project): Project {
    if (!this.state.sending && project.rev > this.state.known.rev) this.state = { ...this.state, known: project };
    return this.state.known;
  }

  /** Enregistrement confirmé que l'écran, resté à la version `rev`, n'a pas encore repris : ce n'est pas une saisie à garder (`rebaseSheet`). */
  doneSince(rev: number): SheetDone | null {
    return this.done && this.done.rev > rev ? this.done : null;
  }

  /** Clés dont la valeur diffère de ce qui est enregistré. */
  keys(v: SheetValues): string[] {
    const saved = sheetValues(this.state.known);
    // Le service range la valeur (espaces retirés) : ce qui vient d'être enregistré n'est plus une modification, même avant l'affichage de sa réponse.
    const done = this.done?.rev === this.state.known.rev ? this.done.typed : null;
    const same = (from: SheetValues, k: string) => !fieldDiffers(sheetValue(from, k), sheetValue(v, k));
    return ['name', 'code', 'description', ...this.defs().map((f) => `fields.${f.key}`)].filter((k) => !same(saved, k) && !(done && same(done, k)));
  }

  /**
   * Enregistre la saisie du moment. `values` et `gate` sont relus après l'envoi en cours, qui finit d'abord. `asked` : la personne l'a demandé
   * (« Réessayer », « Enregistrer et quitter »), une saisie déjà refusée repart. Vrai si plus rien n'est à enregistrer.
   */
  async commit(values: () => SheetValues, gate: () => string | null, asked = false): Promise<boolean> {
    while (this.running) await this.running;
    const v = values();
    const keys = this.keys(v);
    if (keys.length === 0) {
      if (this.state.held || this.state.failure) this.set({ held: null, failure: null });
      return true;
    }
    const held = gate();
    if (held) {
      this.set({ held, failure: null });
      return false;
    }
    const { known } = this.state;
    const attempt = JSON.stringify([known.rev, keys.map((k) => [k, sheetValue(v, k) ?? null])]);
    if (!asked && this.refused === attempt) return false;
    this.running = this.write(known, v, keys, attempt);
    try {
      return await this.running;
    } finally {
      this.running = null;
    }
  }

  private async write(known: Project, v: SheetValues, keys: string[], attempt: string): Promise<boolean> {
    this.set({ sending: true, held: null });
    const fields: Record<string, FieldValue> = {};
    for (const k of keys) if (k.startsWith('fields.')) fields[k.slice('fields.'.length)] = sheetValue(v, k) ?? null;
    try {
      const saved = await this.send({
        id: known.id,
        rev: known.rev,
        ...(keys.includes('name') ? { name: v.name } : {}),
        ...(keys.includes('code') ? { code: v.code.trim() || null } : {}),
        ...(keys.includes('description') ? { description: v.description } : {}),
        ...(Object.keys(fields).length > 0 ? { fields } : {}),
      });
      this.refused = null;
      this.done = { typed: v, saved: sheetValues(saved), rev: saved.rev };
      // Même version rendue : rien n'avait changé une fois la saisie rangée (espace au bout, champ resté vide). Le retour en arrière garde sa cible.
      const same = saved.rev === known.rev;
      this.set({ known: saved, sending: false, failure: null, savedAt: this.now(), ...(same ? {} : { undo: { before: sheetValues(known), after: sheetValues(saved), keys } }) });
      return true;
    } catch (err) {
      this.refused = attempt;
      this.set({ sending: false, failure: toApiError(err) });
      return false;
    }
  }

  /** Attend l'envoi en cours, s'il y en a un. */
  async settled(): Promise<void> {
    while (this.running) await this.running;
  }

  /** Valeurs d'avant le dernier enregistrement, posées sur la saisie du moment ; un champ changé ailleurs depuis garde sa valeur. */
  undone(v: SheetValues): SheetValues | null {
    const last = this.state.undo;
    if (!last) return null;
    const saved = sheetValues(this.state.known);
    let next = v;
    for (const k of last.keys) if (!fieldDiffers(sheetValue(saved, k), sheetValue(last.after, k))) next = withSheetValue(next, k, sheetValue(last.before, k));
    return next;
  }
}

/** La phrase unique du bas de la fiche, dans les mêmes mots que la fiche d'une tâche. */
export function sheetSaveState(s: SheetSnapshot, dirty: boolean): SaveState {
  if (s.failure) return { kind: 'failed', text: `Non enregistré : ${s.failure.message}` };
  if (s.held && dirty) return { kind: 'blocked', text: `Non enregistré : ${s.held}` };
  if (s.sending) return { kind: 'sending', text: SAVE_SENDING };
  if (dirty) return { kind: 'typing', text: SAVE_TYPING };
  return s.savedAt ? { kind: 'saved', text: `Enregistré à ${clockText(s.savedAt)}` } : { kind: 'idle', text: SAVE_IDLE };
}
