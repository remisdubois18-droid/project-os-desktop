/**
 * Registre des champs touchés par la personne depuis l'ouverture de l'espace (FDP-04, D-465) : ce qu'il faut mettre à l'abri si
 * l'espace se verrouille au milieu d'une saisie. Règles pures, sans page : `typing-shelter.ts` y branche les vrais champs.
 *
 * Une saisie est à garder si elle a changé et n'est pas déjà enregistrée. Quand un formulaire déclaré (`leave-guard.ts`) a des
 * modifications, tous ses champs touchés comptent, même ceux d'une étape précédente ou d'une fenêtre refermée ; sinon seuls
 * comptent les textes encore à l'écran, tous les champs d'une fenêtre ouverte (étapes précédentes comprises), et les choix d'une page
 * qu'aucune écriture n'a suivis.
 */
import type { UnsavedAboutRef } from '../../core/contracts/api/ui';
import { readDuration } from '../../core/domain/quick-add';

export type FieldKind = 'text' | 'rich' | 'choice' | 'secret';

/** Où en est la valeur montrée, dit par un écran qui enregistre chaque champ seul ; `unreadable` : date ou nombre à moitié tapé. */
export type FieldSaving = 'saved' | 'waiting' | 'unreadable';

/** Écrit dans la copie à la place d'une date ou d'un nombre à moitié tapé : la page n'en donne pas le texte. */
export const INCOMPLETE_INPUT = 'Saisie incomplète : à retaper.';

export interface TrackedField {
  /** Identifiant dans la page (`id`), vide sans lui : un champ redessiné sous le même identifiant reste le même champ. */
  readonly id: string;
  readonly kind: FieldKind;
  /** Champ d'une fenêtre ouverte par-dessus l'écran. */
  readonly inDialog: boolean;
  label(): string;
  /** Fiche où est le champ (V-13) ; `null` : page sans fiche. */
  about(): UnsavedAboutRef | null;
  connected(): boolean;
  /** Encore à l'écran, ou sa fenêtre l'est : une étape précédente d'une fenêtre ouverte n'est ni enregistrée ni abandonnée. */
  present(): boolean;
  /** Choix d'une page qui attend un bouton (« Enregistrer », « Créer »…) : pas un tri ni un filtre. */
  awaitsButton(): boolean;
  /** Dit par l'écran quand il enregistre chaque champ seul ; `null` : il ne dit rien, le registre juge d'après les frappes et les envois. */
  saving(): FieldSaving | null;
  /** Valeur telle que la personne la lit ; `null` : rien à garder (bouton radio qui n'est plus choisi). */
  read(): string | null;
}

export interface KeptField {
  label: string;
  /** `null` : mot de passe ou clé, jamais recopié. */
  value: string | null;
}

interface Entry {
  field: TrackedField;
  label: string;
  /** Valeur avant la première frappe ; `undefined` : jamais vue. */
  initial: string | null | undefined;
  last: string | null;
  /** Textes validés puis vidés par l'écran (« Ajouter », Entrée dans une liste de valeurs) : ils vivent dans le formulaire. */
  pieces: string[];
  /** Rang où le champ a été vu pour la première fois. */
  seen: number;
  /** Rang de la dernière frappe ou du dernier choix ; 0 : champ seulement visité. */
  touched: number;
  /** `copy` : dans une copie de secours ; `write` : dans une écriture réussie. */
  kept: 'copy' | 'write' | null;
  /** Une écriture a réussi après la dernière frappe : un choix enregistré tout seul (son texte n'est pas celui envoyé). */
  followed: boolean;
  /** Dernière frappe partie dans un envoi réussi, même sans rien écrire dans l'espace (export, message envoyé). */
  sent: boolean;
}

/** Saisie relevée à un instant : garde sa valeur même si le champ disparaît ensuite (sortie de champ qui referme l'éditeur). */
export interface Snapshot {
  key: object;
  about: UnsavedAboutRef | null;
  fields: KeptField[];
}

let clock = 0;
/** Rang croissant commun aux frappes et aux formulaires : une frappe d'avant l'ouverture d'un formulaire n'est pas à lui. */
export const nextRank = (): number => ++clock;

/** Textes d'un objet envoyé à la partie locale, à toute profondeur. */
function textsOf(value: unknown, out: string[], depth = 0): string[] {
  if (typeof value === 'string') out.push(value);
  else if (typeof value === 'number') out.push(String(value));
  else if (value !== null && typeof value === 'object' && depth < 12) for (const v of Object.values(value)) textsOf(v, out, depth + 1);
  return out;
}

const squash = (s: string): string => s.replace(/\s+/g, ' ').trim();

/**
 * Valeur présente dans l'envoi : seule ; ou, avec `within` (texte riche et ses marques, copie de tout un écran), ligne par ligne dans un
 * texte plus long. Dans le doute, elle n'y est pas : une copie de trop vaut mieux qu'une saisie perdue.
 */
function contained(value: string, texts: readonly string[], within: boolean): boolean {
  const v = squash(value);
  if (v === '') return true;
  if (texts.includes(v)) return true;
  if (!within) return false;
  const lines = value.split('\n').map(squash).filter(Boolean);
  // Trop court pour être reconnu dans un texte plus long (« 1 », « ok ») : seule l'égalité compte, l'erreur garderait trop peu.
  return lines.join('').length >= 8 && texts.some((t) => lines.every((l) => t.includes(l) || t.includes(JSON.stringify(l).slice(1, -1))));
}

/** Même nombre, écrit autrement : « 1 234,50 » tapé, 1234.5 envoyé. */
function sameNumber(value: string, texts: readonly string[]): boolean {
  const n = value.replace(/\s/g, '').replace(',', '.');
  return /^[+-]?\d+(\.\d+)?$/.test(n) && texts.some((t) => t !== '' && Number(t) === Number(n));
}

/** « 35 min » tapé, 35 envoyé ; un entier nu et court, trop banal, ne prouve rien. */
function sameAmount(value: string, texts: readonly string[]): boolean {
  const minutes = /\p{L}/u.test(value) ? readDuration(value) : null;
  return minutes === null ? !/^\s*\d{1,2}\s*$/.test(value) && sameNumber(value, texts) : texts.includes(String(minutes));
}

/** Texte parti tel quel dans l'envoi, ou nombre écrit autrement. */
const given = (value: string, texts: readonly string[], within: boolean): boolean => contained(value, texts, within) || sameNumber(value, texts);

export class TypingLedger {
  private readonly entries = new Map<object, Entry>();

  /** Avant une frappe ou un choix : la valeur de départ est notée. */
  visit(key: object, make: () => TrackedField): void {
    const known = this.entries.get(key);
    if (known) return this.settleCleared(known);
    const field = make();
    const value = field.read();
    this.entries.set(key, { field, label: field.label(), initial: value, last: value, pieces: [], seen: nextRank(), touched: 0, kept: null, followed: false, sent: false });
  }

  /** Après une frappe ou un choix. */
  touch(key: object, make: () => TrackedField): void {
    let e = this.entries.get(key);
    if (!e) {
      const field = make();
      e = { field, label: field.label(), initial: undefined, last: null, pieces: [], seen: nextRank(), touched: 0, kept: null, followed: false, sent: false };
      this.entries.set(key, e);
    }
    e.last = e.field.read();
    e.label = e.field.label() || e.label;
    e.touched = nextRank();
    e.kept = null;
    e.followed = false;
    e.sent = false;
  }

  /** Contenu d'une zone de texte riche redessiné : une frappe, sauf si l'écran ne fait que réafficher ce qui est déjà gardé. */
  redrawn(key: object): void {
    const e = this.entries.get(key);
    if (!e || !e.field.connected() || (e.kept && e.field.read() === e.last)) return;
    this.touch(key, () => e.field);
  }

  /** Champ vidé par l'écran depuis la dernière frappe : le texte a été repris par le formulaire, il reste à garder. */
  private settleCleared(e: Entry): void {
    if (e.touched === 0 || !e.field.connected()) return;
    const now = e.field.read();
    if (now === '' && e.last && !e.kept && e.field.kind !== 'secret') e.pieces.push(e.last);
    e.last = now;
  }

  /** Oublie les champs disparus de l'écran quand aucun formulaire n'a de modification : fermés, enregistrés ou abandonnés. */
  prune(anyDirtyForm: boolean): void {
    if (anyDirtyForm) return;
    for (const [key, e] of this.entries) if (!e.field.present()) this.entries.delete(key);
  }

  /**
   * Envoi réussi : les saisies qu'il contient sont gardées (`copy` : copie de secours ; `write` : vraie écriture). `sentAt` : rang du
   * départ de l'envoi, une frappe faite ensuite n'y est pas.
   */
  saved(params: unknown, how: 'copy' | 'write', sentAt = Infinity): void {
    const texts = textsOf(params, []).map(squash);
    for (const e of this.entries.values()) {
      if (e.touched === 0 || e.touched > sentAt || e.last === null || e.field.kind === 'secret') continue;
      if (how === 'write') e.followed = true;
      const within = how === 'copy' || e.field.kind === 'rich';
      e.pieces = e.pieces.filter((p) => !contained(p, texts, within));
      if (e.last !== '' && e.pieces.length === 0 && (contained(e.last, texts, within) || (how === 'write' && sameAmount(e.last, texts)))) e.kept = how;
    }
  }

  /** Envoi réussi, quel qu'il soit : pour la question posée à la fermeture d'une fenêtre (`typedIn`), pas pour la mise à l'abri. */
  passed(params: unknown, sentAt: number): void {
    const texts = textsOf(params, []).map(squash);
    for (const e of this.entries.values()) {
      if (e.touched === 0 || e.touched > sentAt || e.last === null || e.field.kind === 'secret') continue;
      e.pieces = e.pieces.filter((p) => !given(p, texts, e.field.kind === 'rich'));
      if (e.last !== '' && given(e.last, texts, e.field.kind === 'rich')) e.sent = true;
    }
  }

  /**
   * Un texte tapé dans ces champs, encore à l'écran, serait-il perdu avec leur fenêtre ? Ni enregistré ni envoyé, ni en route (`flying` :
   * envois en cours). Une case, une liste ou un mot de passe se refont d'un geste ; un champ que l'écran enregistre seul répond pour lui-même.
   */
  typedIn(here: (key: object) => boolean, flying: readonly unknown[]): boolean {
    const texts = flying.flatMap((p) => textsOf(p, [])).map(squash);
    for (const [key, e] of this.entries) {
      const { kind } = e.field;
      if (e.touched === 0 || (kind !== 'text' && kind !== 'rich') || !e.field.connected() || !here(key) || e.field.saving() !== null) continue;
      this.settleCleared(e);
      const lost = (text: string): boolean => text.trim() !== '' && !given(text, texts, kind === 'rich');
      // Champ vidé par l'écran sans envoi ensuite : le texte est dans le formulaire, qui attend encore.
      if (!e.followed && !e.sent && e.pieces.some(lost)) return true;
      if (e.last !== null && e.last !== e.initial && !e.kept && !e.sent && lost(e.last)) return true;
    }
    return false;
  }

  /** Saisies parties dans une copie qui reste (`ui.keepUnsaved`) alors que l'espace ne s'est finalement pas verrouillé. */
  copied(keys: readonly object[]): void {
    for (const k of keys) {
      const e = this.entries.get(k);
      if (e) e.kept = 'copy';
    }
  }

  /** Champ jamais touché, changé depuis qu'il est affiché : rempli par un bouton (« Fichier existant… »). */
  private filled(e: Entry, since: number): boolean {
    return e.touched === 0 && e.seen > since && e.field.kind !== 'secret' && e.field.connected() && e.field.read() !== e.initial;
  }

  /** Au moins un champ changé depuis le rang donné : le formulaire ouvert à ce rang a une saisie que ce registre connaît. */
  knows(since: number): boolean {
    for (const e of this.entries.values()) if (e.touched > since || this.filled(e, since) || e.field.saving() === 'unreadable') return true;
    return false;
  }

  /** Saisies à garder maintenant ; `since` : rang du plus ancien formulaire modifié, `null` sans formulaire modifié. */
  collect(since: number | null): Snapshot[] {
    const out: Snapshot[] = [];
    const live = [...this.entries].filter(([, e]) => e.touched > 0 || (since !== null && this.filled(e, since)));
    // Champs d'un écran qui enregistre seul : son mot suffit, quelle que soit la valeur de départ (une échéance refusée peut lui être égale).
    for (const [key, e] of this.entries) {
      const saving = e.field.saving();
      // Fenêtre refermée : la personne a enregistré ou abandonné.
      if (saving === null || saving === 'saved' || e.kept === 'copy' || !e.field.present()) continue;
      const connected = e.field.connected();
      if (saving === 'unreadable') {
        if (connected) out.push({ key, about: e.field.about(), fields: [{ label: e.label, value: INCOMPLETE_INPUT }] });
        continue;
      }
      const value = connected ? e.field.read() : e.last;
      if (e.touched === 0 || value === null || (!connected && this.replaced(key, e))) continue;
      out.push({ key, about: e.field.about(), fields: [{ label: e.label, value: e.field.kind === 'secret' ? null : value }] });
    }
    for (const [key, e] of live) {
      if (e.field.saving() !== null) continue;
      if (e.touched === 0) {
        const value = e.field.read();
        if (value !== null) out.push({ key, about: e.field.about(), fields: [{ label: e.label, value }] });
        continue;
      }
      this.settleCleared(e);
      const connected = e.field.connected();
      if (!connected && this.replaced(key, e)) continue;
      const inForm = since !== null && e.touched > since;
      if (e.kept === 'copy' || (e.kept === 'write' && !inForm)) continue;
      if (!inForm && !this.standing(e, connected)) continue;
      if (e.field.kind === 'secret') {
        if (e.last) out.push({ key, about: e.field.about(), fields: [{ label: e.label, value: null }] });
        continue;
      }
      const fields = e.pieces.map((p) => ({ label: e.label, value: p }));
      const changed = e.field.kind === 'rich' ? inForm || e.last !== e.initial : e.last !== e.initial;
      if (e.last !== null && changed && (inForm || e.last !== '')) fields.push({ label: e.label, value: e.last });
      if (fields.length > 0) out.push({ key, about: e.field.about(), fields });
    }
    return out;
  }

  /**
   * Champ redessiné sous le même identifiant et le même nom : la version à l'écran, plus récente, remplace l'ancienne. Un autre nom, c'est
   * une autre saisie (note d'une autre case de la feuille de temps).
   */
  private replaced(key: object, e: Entry): boolean {
    return e.field.id !== '' && [...this.entries].some(([k, o]) => k !== key && o.field.id === e.field.id && o.label === e.label && o.touched > e.touched);
  }

  /** Sans formulaire déclaré : la saisie attend-elle encore un geste de la personne ? */
  private standing(e: Entry, connected: boolean): boolean {
    if (e.field.inDialog) return e.field.present();
    if (!connected) return false;
    return e.field.kind === 'text' || e.field.kind === 'rich' || (e.field.kind === 'choice' && !e.followed && e.field.awaitsButton());
  }

  /** La saisie relevée est-elle maintenant enregistrée ou copiée ailleurs ? */
  isKept(key: object): boolean {
    const e = this.entries.get(key);
    return e !== undefined && (e.kept !== null || e.field.saving() === 'saved');
  }

  isConnected(key: object): boolean {
    return this.entries.get(key)?.field.connected() === true;
  }

  clear(): void {
    this.entries.clear();
  }
}
