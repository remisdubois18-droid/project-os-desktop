/**
 * Registre des champs touchés par la personne depuis l'ouverture de l'espace (FDP-04, D-465) : ce qu'il faut mettre à l'abri si
 * l'espace se verrouille au milieu d'une saisie. Règles pures, sans page : `typing-shelter.ts` y branche les vrais champs.
 *
 * Une saisie est à garder si elle a changé et n'est pas déjà enregistrée. Quand un formulaire déclaré (`leave-guard.ts`) a des
 * modifications, tous ses champs touchés comptent, même ceux d'une étape précédente ou d'une fenêtre refermée ; sinon seuls
 * comptent les textes encore à l'écran, tous les champs d'une fenêtre ouverte (étapes précédentes comprises), et les choix d'une page
 * qu'aucune écriture n'a suivis.
 */
import { readDuration } from '../../core/domain/quick-add';
import type { UnsavedAboutRef } from '../../core/contracts/api/ui';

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
  /** Pendant l'écriture (D-1400) : l'éditeur tient déjà sa propre copie, ou la saisie ne se garde jamais (bulletin anonyme). */
  apart?(): boolean;
  /** L'éditeur vient de mettre toute sa saisie à l'abri pour le verrouillage (`draft-copy.tsx`) : ses champs n'ont pas à être recopiés. */
  sheltered?(): boolean;
  /** Champ d'une ligne, hors de tout formulaire : souvent un réglage de l'affichage (date d'un filtre, nombre de jours). */
  brief?: boolean;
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
  /** Parmi eux, ceux déjà partis dans un envoi réussi quand l'écran a vidé le champ : aucune question ne les attend. */
  gone: Set<string>;
  /** Rang où le champ a été vu pour la première fois. */
  seen: number;
  /** Rang de la dernière frappe ou du dernier choix ; 0 : champ seulement visité. */
  touched: number;
  /** `copy` : dans une copie de secours ; `write` : dans une écriture réussie. */
  kept: 'copy' | 'write' | null;
  /** Une écriture a réussi après la dernière frappe : un choix enregistré tout seul (son texte n'est pas celui envoyé). */
  followed: boolean;
  /** Une écriture faite depuis le même formulaire a réussi après la dernière frappe : un texte repris puis vidé est parti avec elle. */
  answered: boolean;
  /** Dernière frappe partie dans un envoi réussi, même sans rien écrire dans l'espace (export, message envoyé). */
  sent: boolean;
  /** L'écran a déjà écrit lui-même une copie de ce champ (réunion) : il continue, le filet commun n'en fait pas une seconde. */
  ownCopy?: boolean;
}

/** Saisie relevée à un instant : garde sa valeur même si le champ disparaît ensuite (sortie de champ qui referme l'éditeur). */
export interface Snapshot {
  key: object;
  about: UnsavedAboutRef | null;
  fields: KeptField[];
  /** Un texte y a été écrit : une copie faite de seuls choix ne vaut pas une annonce après un arrêt. */
  typed: boolean;
}

/** `lock` : l'espace va se fermer, tout ce qui attend part ; `net` : pendant l'écriture, ce qu'un arrêt brutal ferait perdre (D-1400). */
export type CollectFor = 'lock' | 'net';

/** D'où part un envoi. Une valeur égale tapée ailleurs n'est pas partie avec lui. */
export interface SentFrom {
  /** Écran qui enregistre chaque champ seul : l'envoi ne porte que ces champs-là. */
  own?: boolean | undefined;
  /** Parmi les champs dont la valeur est dans l'envoi, ceux du formulaire où le geste a été fait. */
  near?: ((keys: readonly object[]) => readonly object[]) | undefined;
}

/** Envoi en route, ou écrit dans un lot pas encore validé. */
export interface Sending extends SentFrom {
  params: unknown;
  /** Rang du départ : une frappe faite ensuite n'y est pas. */
  at: number;
}

const selfSaved = new WeakSet<object>();
/** Marque l'envoi d'un écran qui enregistre chaque champ seul (`SentFrom.own`) ; rend l'envoi tel quel. */
export function selfSaving<T extends object>(params: T): T {
  selfSaved.add(params);
  return params;
}
export const isSelfSaving = (params: unknown): boolean => typeof params === 'object' && params !== null && selfSaved.has(params);

let clock = 0;
/** Rang croissant commun aux frappes et aux formulaires : une frappe d'avant l'ouverture d'un formulaire n'est pas à lui. */
export const nextRank = (): number => ++clock;

/** Repères techniques, jamais tapés : identifiants, numéros de version et de rang. */
const ID_KEY = /^id$|[a-z](Ids?|Keys?)$/;
const COUNTER_KEY = /^(rev|version|position|index|rank|seq|offset)$|[a-z](Rev|Version)$/;
const technical = (key: string, value: unknown): boolean => ID_KEY.test(key) || (typeof value === 'number' && COUNTER_KEY.test(key));

/** Textes et nombres d'un objet envoyé à la partie locale, à toute profondeur, sans les repères techniques. */
function textsOf(value: unknown, out: string[], depth = 0): string[] {
  if (typeof value === 'string') out.push(value);
  else if (typeof value === 'number') out.push(String(value));
  // Octets d'un son ou d'un fichier déposé : aucune saisie, et des millions de cases.
  else if (value !== null && typeof value === 'object' && !ArrayBuffer.isView(value) && depth < 12) for (const [k, v] of Object.entries(value)) if (!technical(k, v)) textsOf(v, out, depth + 1);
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
    this.entries.set(key, { field, label: field.label(), initial: value, last: value, pieces: [], gone: new Set(), seen: nextRank(), touched: 0, kept: null, followed: false, answered: false, sent: false });
  }

  /** Après une frappe ou un choix. */
  touch(key: object, make: () => TrackedField): void {
    let e = this.entries.get(key);
    if (!e) {
      const field = make();
      e = { field, label: field.label(), initial: undefined, last: null, pieces: [], gone: new Set(), seen: nextRank(), touched: 0, kept: null, followed: false, answered: false, sent: false };
      this.entries.set(key, e);
    }
    e.last = e.field.read();
    e.label = e.field.label() || e.label;
    e.touched = nextRank();
    e.kept = null;
    e.followed = false;
    e.answered = false;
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
    if (now === '' && e.last && !e.kept && e.field.kind !== 'secret') {
      e.pieces.push(e.last);
      if (e.sent) e.gone.add(e.last);
      else e.gone.delete(e.last);
    }
    e.last = now;
  }

  /** Oublie les champs disparus de l'écran quand aucun formulaire n'a de modification : fermés, enregistrés ou abandonnés. */
  prune(anyDirtyForm: boolean): void {
    if (anyDirtyForm) return;
    for (const [key, e] of this.entries) if (!e.field.present()) this.entries.delete(key);
  }

  /**
   * Envoi réussi : les saisies qu'il contient sont gardées (`copy` : copie de secours ; `write` : vraie écriture). `sentAt` : rang du
   * départ de l'envoi, une frappe faite ensuite n'y est pas ; `from` : d'où il part.
   */
  saved(params: unknown, how: 'copy' | 'write', sentAt = Infinity, from: SentFrom = {}): void {
    const texts = textsOf(params, []).map(squash);
    const holds = (e: Entry, text: string): boolean => contained(text, texts, how === 'copy' || e.field.kind === 'rich') || (how === 'write' && sameAmount(text, texts));
    if (how === 'write') {
      for (const e of this.reached({ own: from.own }, sentAt, () => true)) e.followed = true;
      for (const e of this.reached(from, sentAt, () => true)) e.answered = true;
    }
    for (const e of this.reached(from, sentAt, holds)) {
      e.pieces = e.pieces.filter((p) => !holds(e, p));
      if (e.last !== '' && e.pieces.length === 0 && holds(e, e.last!)) {
        e.kept = how;
        if (how === 'copy') e.ownCopy = true;
      }
    }
  }

  /** Saisies faites avant l'envoi, dont il porte une valeur (`holds`) et qui sont de l'endroit d'où il part. */
  private reached(from: SentFrom, sentAt: number, holds: (e: Entry, text: string) => boolean): Entry[] {
    const hits = [...this.entries].filter(([, e]) => {
      if (e.touched === 0 || e.touched > sentAt || e.last === null || e.field.kind === 'secret') return false;
      if (from.own && e.field.saving() === null) return false;
      return [...e.pieces, e.last].some((text) => holds(e, text));
    });
    // Un texte seul est départagé : un choix de même valeur, dans une fenêtre de confirmation, reprend souvent un texte tapé en dessous.
    const typed = (entry: Entry): boolean => entry.field.kind !== 'choice';
    const near = from.near && new Set(from.near(hits.filter(([, entry]) => typed(entry)).map(([key]) => key)));
    return hits.filter(([key, entry]) => !near || !typed(entry) || near.has(key)).map(([, e]) => e);
  }

  /** Envoi réussi, quel qu'il soit : pour la question posée à la fermeture d'une fenêtre (`typedIn`), pas pour la mise à l'abri. */
  passed(sending: Sending): void {
    const { holds, entries } = this.carried(sending);
    for (const e of entries) {
      e.pieces = e.pieces.filter((p) => !holds(e, p));
      if (e.last !== '' && holds(e, e.last!)) e.sent = true;
    }
  }

  /** Saisies parties dans cet envoi. */
  private carried(sending: Sending): { holds: (e: Entry, text: string) => boolean; entries: Entry[] } {
    const texts = textsOf(sending.params, []).map(squash);
    const holds = (e: Entry, text: string): boolean => given(text, texts, e.field.kind === 'rich');
    return { holds, entries: this.reached(sending, sending.at, holds) };
  }

  /**
   * Un texte tapé dans ces champs, encore à l'écran, serait-il perdu avec leur fenêtre ? Ni enregistré ni envoyé, ni en route (`flying` :
   * envois en cours). Une case, une liste ou un mot de passe se refont d'un geste ; un champ que l'écran enregistre seul répond pour lui-même.
   */
  typedIn(here: (key: object) => boolean, flying: readonly Sending[]): boolean {
    const moving = flying.map((s) => this.carried(s));
    for (const [key, e] of this.entries) {
      const { kind } = e.field;
      if (e.touched === 0 || (kind !== 'text' && kind !== 'rich') || !e.field.connected() || !here(key) || e.field.saving() !== null) continue;
      this.settleCleared(e);
      const lost = (text: string): boolean => text.trim() !== '' && !moving.some((m) => m.entries.includes(e) && m.holds(e, text));
      // Champ vidé par l'écran sans envoi de ce formulaire ensuite : le texte est dans le formulaire, qui attend encore.
      if (!e.answered && !e.sent && e.pieces.some((text) => !e.gone.has(text) && lost(text))) return true;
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
  collect(since: number | null, why: CollectFor = 'lock'): Snapshot[] {
    const net = why === 'net';
    const out: Snapshot[] = [];
    const add = (key: object, e: Entry, fields: KeptField[]): void => {
      const typed = (e.field.kind === 'text' || e.field.kind === 'rich') && fields.some((f) => f.value !== null && f.value.trim() !== '');
      out.push({ key, about: e.field.about(), fields, typed });
    };
    const apart = (e: Entry): boolean => (net ? e.ownCopy === true || e.field.apart?.() === true : e.field.sheltered?.() === true);
    const live = [...this.entries].filter(([, e]) => !apart(e) && (e.touched > 0 || (since !== null && this.filled(e, since))));
    // Champs d'un écran qui enregistre seul : son mot suffit, quelle que soit la valeur de départ (une échéance refusée peut lui être égale).
    for (const [key, e] of this.entries) {
      const saving = e.field.saving();
      // Fenêtre refermée : la personne a enregistré ou abandonné.
      if (saving === null || saving === 'saved' || e.kept === 'copy' || !e.field.present()) continue;
      if (apart(e)) continue;
      const connected = e.field.connected();
      if (saving === 'unreadable') {
        if (connected && !net) add(key, e, [{ label: e.label, value: INCOMPLETE_INPUT }]);
        continue;
      }
      const value = connected ? e.field.read() : e.last;
      if (e.touched === 0 || value === null || (!connected && this.replaced(key, e))) continue;
      add(key, e, [{ label: e.label, value: e.field.kind === 'secret' ? null : value }]);
    }
    for (const [key, e] of live) {
      if (e.field.saving() !== null) continue;
      if (e.touched === 0) {
        const value = e.field.read();
        if (value !== null) add(key, e, [{ label: e.label, value }]);
        continue;
      }
      this.settleCleared(e);
      const connected = e.field.connected();
      if (!connected && this.replaced(key, e)) continue;
      const inForm = since !== null && e.touched > since;
      if (e.kept === 'copy' || (e.kept === 'write' && !inForm)) continue;
      if (!inForm && !this.standing(e, connected)) continue;
      // Hors d'un formulaire modifié : déjà envoyé (export, message), ou réglage de l'affichage.
      if (net && !inForm && (e.sent || (e.field.brief && !e.field.inDialog && !e.field.awaitsButton()))) continue;
      if (e.field.kind === 'secret') {
        if (e.last) add(key, e, [{ label: e.label, value: null }]);
        continue;
      }
      const pieces = net && (e.answered || e.sent) ? [] : e.pieces.filter((p) => !net || !e.gone.has(p));
      const fields: KeptField[] = pieces.map((p) => ({ label: e.label, value: p }));
      const changed = e.field.kind === 'rich' ? inForm || e.last !== e.initial : e.last !== e.initial;
      if (e.last !== null && changed && (inForm || e.last !== '')) fields.push({ label: e.label, value: e.last });
      if (fields.length > 0) add(key, e, fields);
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
