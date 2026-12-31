/**
 * Enregistrement automatique de la fiche d'un élément existant (D-478, ERG-07) : chaque champ part dès qu'on le quitte (ou dès le choix),
 * seul, avec la version lue. Sans écran ni React : la fiche lui signale les gestes (`edit`, `leave`) et affiche son état (`snapshot`).
 *
 * Règles tenues ici :
 * - un seul envoi à la fois : le suivant attend le retour du précédent, un changement de statut aussi (`exclusive`) ;
 * - rien ne part si la valeur n'a pas changé ;
 * - une saisie incohérente reste à l'écran et n'est pas envoyée ; les autres champs partent quand même si, ensemble, ils passent les
 *   contrôles de la partie locale (`choosePatch`, mêmes fonctions du noyau ; la partie locale reste l'autorité) ;
 * - un champ changé ailleurs entre-temps, avec une autre valeur, attend le choix de la personne (`resolve`) ;
 * - la saisie n'est retirée qu'une fois enregistrée ; tant que le champ a le curseur, le texte tapé reste tel quel (curseur et Ctrl+Z
 *   intacts), même si la valeur enregistrée est débarrassée de ses espaces de bord.
 */
import type { Issue } from '../../../core/contracts/errors';
import type { FieldValue, Item } from '../../../core/contracts/entities';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import { conditionFields } from '../../../core/domain/conditions';
import { applyFormulas } from '../../../core/domain/expressions';
import { applyFieldPatch, missingRequired, type ItemNames } from '../../../core/domain/fields';
import { dependentIssues } from '../../../core/domain/field-rules';
import { evaluateRules } from '../../../core/domain/rules';
import { pushTo } from '../../../core/domain/grouping';
import { ApiError, toApiError } from '../../api/client';
import { citedFields } from './item-issues';
import { conflictOf, fieldKeyOf, inConflict, keyLabel, normalValue, sameValue, savedValue, type EditConflict, type ItemContent, type ItemKey } from './item-merge';

/** Pause de frappe après laquelle un long texte part sans attendre qu'on quitte le champ. */
export const LONG_TEXT_PAUSE_MS = 3000;
/** Texte tapé d'une traite : il part quand même, au plus tard ce temps après sa première lettre non enregistrée. */
export const LONG_TEXT_MAX_WAIT_MS = 20_000;
/** Liste parcourue aux flèches : la valeur part quand on s'arrête, pas à chaque ligne traversée. */
export const KEYBOARD_CHOICE_PAUSE_MS = 800;
/** Relectures de suite après un refus « modifié ailleurs », avant de le dire à la personne. */
const MAX_REREADS = 5;

/** Moment du départ : tout de suite (choix), en quittant le champ (texte), ou après une pause (long texte, liste au clavier). */
export type SendWhen = 'now' | 'leave' | { pauseMs: number };

/** Seuls les champs modifiés, au format de `items.update`. */
export interface ItemPatch {
  title?: string;
  phase?: string | null;
  fields?: Record<string, FieldValue>;
}

export function patchOf(type: ObjectTypeDef, values: ReadonlyMap<ItemKey, FieldValue>): ItemPatch {
  const patch: ItemPatch = {};
  for (const [key, value] of values) {
    const normal = normalValue(type, key, value);
    if (key === 'title') patch.title = String(normal ?? '');
    else if (key === 'phase') patch.phase = normal as string | null;
    else (patch.fields ??= {})[fieldKeyOf(key)!] = normal;
  }
  return patch;
}

/** Contrôles que la partie locale fera sur l'élément une fois ces valeurs posées (`items.update`) ; vide : tout passe. */
export function checkPatch(type: ObjectTypeDef, item: ItemContent & Pick<Item, 'state'>, values: ReadonlyMap<ItemKey, FieldValue>): Issue[] {
  const patch = patchOf(type, values);
  const title = patch.title ?? item.title;
  const applied = applyFieldPatch(type.fields, item.fields, patch.fields ?? {});
  const computed = applyFormulas(type.fields, applied.values, title);
  const issues = [...applied.issues];
  if (!title.trim()) issues.push({ path: 'title', message: 'Le titre est obligatoire.' });
  issues.push(...[...missingRequired(type.fields, computed, { title, state: item.state }), ...dependentIssues(type.fields, computed, Object.keys(patch.fields ?? {}))].filter((m) => !issues.some((i) => i.path === m.path)));
  return issues.length ? issues : evaluateRules(type, { title, state: item.state, fields: computed }).errors;
}

export interface PatchChoice {
  /** Champs qui partent ensemble. */
  send: ItemKey[];
  /** Champs retenus, avec les anomalies qui les retiennent. */
  held: Map<ItemKey, Issue[]>;
}

function conditionCauses(type: ObjectTypeDef, issue: Issue): string[] {
  const def = type.fields.find((f) => issue.path === `fields.${f.key}`);
  return [def?.requiredWhen, def?.visibleWhen].flatMap((c) => (c ? conditionFields(c) : [])).map((k) => (k === 'title' || k === 'state' ? k : `fields.${k}`));
}

/**
 * Champs de la saisie en cause dans une anomalie : le champ nommé, ou ceux que cite la règle. Un champ exigé sous condition (D-595) est
 * exigé à cause des champs que lit sa condition : sans eux, il ne l'est plus.
 */
function culprits(type: ObjectTypeDef, issue: Issue, keys: Iterable<ItemKey>): ItemKey[] {
  const cited = issue.path?.startsWith('rules.') ? citedFields(type, issue.path.slice('rules.'.length)) : [issue.path, ...conditionCauses(type, issue)];
  return [...keys].filter((k) => cited.includes(k));
}

/**
 * Le plus de champs possible qui passent ensemble les contrôles : tous, sinon sans les champs en cause ; un champ retenu à cause d'un
 * autre est ensuite repris s'il passe sans lui.
 */
export function choosePatch(type: ObjectTypeDef, item: ItemContent & Pick<Item, 'state'>, values: ReadonlyMap<ItemKey, FieldValue>): PatchChoice {
  const keep = new Map(values);
  let issues = checkPatch(type, item, keep);
  while (issues.length > 0 && keep.size > 0) {
    const out = new Set(issues.flatMap((i) => culprits(type, i, keep.keys())));
    // Anomalie qu'aucun champ saisi n'explique directement (champ calculé, élément déjà incohérent) : on repart de rien.
    if (out.size === 0) keep.clear();
    for (const k of out) keep.delete(k);
    issues = checkPatch(type, item, keep);
  }
  for (let progress = true; progress; ) {
    progress = false;
    for (const [key, value] of values) {
      if (keep.has(key) || checkPatch(type, item, new Map([...keep, [key, value]])).length > 0) continue;
      keep.set(key, value);
      progress = true;
    }
  }
  // Élément déjà incohérent que la saisie ne répare pas : la partie locale refuserait tout.
  if (checkPatch(type, item, keep).length > 0) keep.clear();
  const held = new Map<ItemKey, Issue[]>();
  for (const [key, value] of values) {
    if (!keep.has(key)) held.set(key, checkPatch(type, item, new Map([...keep, [key, value]])));
  }
  return { send: [...keep.keys()], held };
}

interface Draft {
  value: FieldValue;
  /** Valeur enregistrée au premier changement (ou au dernier envoi réussi) : sert à voir un changement fait ailleurs. */
  base: FieldValue;
  /** Prêt à partir ; faux pendant la frappe. */
  ready: boolean;
  /** Déjà enregistré, gardé tel que tapé tant que le champ a le curseur. */
  settled: boolean;
  /** Refus de la partie locale pour cette valeur ; `own` : ce champ est en cause (sinon, un autre champ). */
  refused: { issues: Issue[]; own: boolean } | null;
  /** Séjour du curseur pendant lequel la saisie a eu lieu : un seul pas d'annulation par séjour. */
  visit: number;
  timer: ReturnType<typeof setTimeout> | null;
  /** Première frappe encore en attente d'une pause (`Date.now()`) ; `null` : rien n'attend. */
  waitingSince: number | null;
  /** Champ dont le changement a entraîné celui-ci : il part avec lui. */
  with: ItemKey | null;
}

type Changes = Map<ItemKey, { before: FieldValue; after: FieldValue }>;

interface UndoStep {
  visits: Set<number>;
  changes: Changes;
}

export interface AutosaveSnapshot {
  item: Item | null;
  /** Valeurs à montrer à la place de celles de l'élément. */
  values: ReadonlyMap<ItemKey, FieldValue>;
  /** Une saisie diffère de ce qui est enregistré, ou un envoi est en cours. */
  dirty: boolean;
  /** Champs dont la valeur montrée n'est pas (encore) enregistrée ; `unreadable` : date ou nombre à moitié tapé. */
  unsaved: ReadonlyMap<ItemKey, 'waiting' | 'unreadable'>;
  sending: boolean;
  savedAt: Date | null;
  /** Saisies terminées que quelque chose empêche d'enregistrer, dans l'ordre de saisie. */
  held: ReadonlyMap<ItemKey, Issue[]>;
  conflicts: readonly EditConflict[];
  /** Dernier envoi en échec sans rapport avec une valeur (disque plein, projet fermé…). */
  failure: ApiError | null;
  /** Une frappe, bonne à enregistrer, attend encore (champ non quitté) ou est en route. */
  pending: boolean;
  canUndo: boolean;
  /** Suite du dernier « Annuler la modification », en clair ; `null` dès la saisie suivante. */
  undone: { labels: string[]; skipped: string[]; saved: boolean; refused: string | null } | null;
  /** Augmente quand un champ doit être remonté (texte illisible effacé d'un champ de nombre ou de date). */
  resets: ReadonlyMap<ItemKey, number>;
}

export interface AutosaveDeps {
  update(params: { id: string; rev: number } & ItemPatch): Promise<Item>;
  read(): Promise<Item>;
  typeOf(item: Item): ObjectTypeDef | undefined;
  phaseLabel(key: string | null): string;
  /** Éléments du projet : un champ de lien en conflit dit l'élément, pas « élément lié » des deux côtés. */
  names(): ItemNames;
  onSaved?(item: Item): void;
  /** Saisie valide partie après la fermeture de la fiche et refusée : à dire, avec la valeur perdue. */
  onLost?(item: Item, lost: { key: ItemKey; label: string; value: FieldValue }[], error: ApiError | null): void;
  now?(): Date;
}

export const UNREADABLE_MESSAGE = 'Saisie incomplète : terminez-la ou effacez-la.';
export const DELETED_MESSAGE = 'Cet élément vient d’être supprimé : restaurez-le pour enregistrer cette saisie.';

export class ItemAutosave {
  private item: Item | null = null;
  private later: Item | null = null;
  private readonly drafts = new Map<ItemKey, Draft>();
  private readonly unreadable = new Set<ItemKey>();
  private readonly resets = new Map<ItemKey, number>();
  private undoSteps: UndoStep[] = [];
  private failure: ApiError | null = null;
  private savedAt: Date | null = null;
  private undone: AutosaveSnapshot['undone'] = null;
  private op: Promise<unknown> | null = null;
  private sending = false;
  /** Champs de l'envoi en cours : ce qui est enregistré pour eux n'est pas encore connu. */
  private flying: ReadonlySet<ItemKey> = new Set();
  private visit = 0;
  private rereads = 0;
  private readonly listeners = new Set<() => void>();
  private cached: AutosaveSnapshot | null = null;

  constructor(private readonly deps: AutosaveDeps) {}

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  snapshot = (): AutosaveSnapshot => (this.cached ??= this.build());

  /** Version lue de l'élément ; une lecture plus ancienne qu'un enregistrement déjà revenu est ignorée. */
  receive(item: Item): void {
    if (this.item && this.item.id === item.id && item.rev < this.item.rev) return;
    // Relecture revenue avant la réponse de notre propre envoi : elle attend, sinon notre valeur passerait pour une modification faite ailleurs.
    if (this.sending) {
      this.later = item;
      return;
    }
    const moved = this.item !== null && item.rev !== this.item.rev;
    this.adopt(item);
    if (moved) for (const d of this.drafts.values()) if (d.refused && !d.refused.own) d.refused = null;
    this.emit();
    this.pump();
  }

  /** Changement d'un champ par la personne. */
  /** `along` : champs changés par le même geste (choix d'une liste dépendante, D-595) ; ils partent et s'annulent avec lui. */
  edit(key: ItemKey, value: FieldValue, when: SendWhen, along: readonly [ItemKey, FieldValue][] = []): void {
    const { item } = this;
    const type = this.type();
    if (!item || !type || item.deletedAt) return;
    // Un choix (liste, case) est une modification à lui seul ; une frappe continue le séjour du curseur.
    if (when === 'now') this.visit += 1;
    // La dernière saisie est la dernière de la liste : c'est elle que « Annuler la modification » retire d'abord.
    for (const [k, v] of [...along, [key, value] as const]) {
      const d = this.drafts.get(k) ?? this.newDraft(item, k);
      if (d.settled) d.base = savedValue(item, k);
      d.value = v;
      d.settled = false;
      d.visit = this.visit;
      this.drafts.delete(k);
      this.drafts.set(k, d);
      this.touch(d);
      d.refused = null;
      d.ready = when === 'now';
      d.with = k === key ? null : key;
    }
    const d = this.drafts.get(key)!;
    if (typeof when === 'object') {
      d.waitingSince ??= Date.now();
      d.timer = setTimeout(() => this.commit(key), Math.max(0, Math.min(when.pauseMs, d.waitingSince + LONG_TEXT_MAX_WAIT_MS - Date.now())));
    }
    this.emit();
    if (d.ready) this.pump();
  }

  /**
   * Valeur posée à la place de la saisie du champ (estimation d'une charge, D-1346), même d'un texte à moitié tapé. Attend l'envoi ; vrai si
   * la fiche a bien enregistré cette valeur.
   */
  async put(key: ItemKey, value: FieldValue): Promise<boolean> {
    if (this.unreadable.has(key)) this.drop(key);
    this.edit(key, value, 'now');
    await this.idle();
    const type = this.type();
    return !!this.item && !!type && sameValue(type, key, value, savedValue(this.item, key));
  }

  /** Texte que le champ de nombre ou de date ne sait pas lire (« 12e », date à moitié tapée) : jamais enregistré comme « vide ». */
  setUnreadable(key: ItemKey, unreadable: boolean): void {
    if (unreadable === this.unreadable.has(key)) return;
    if (unreadable) {
      if (!this.item || this.item.deletedAt) return;
      this.unreadable.add(key);
      if (!this.drafts.has(key)) this.drafts.set(key, this.newDraft(this.item, key));
      this.drafts.get(key)!.settled = false;
    } else this.unreadable.delete(key);
    this.emit();
  }

  /** Le curseur quitte le champ : la saisie part. */
  leave(key: ItemKey): void {
    this.visit += 1;
    this.commit(key);
    if (this.drafts.get(key)?.settled) {
      this.drop(key);
      this.emit();
    }
  }

  /** Envoie tout ce qui peut l'être et attend la fin ; vrai s'il ne reste rien à perdre. */
  async flush(): Promise<boolean> {
    this.failure = null;
    this.rereads = 0;
    for (const d of this.drafts.values()) {
      this.stop(d);
      d.ready = true;
      if (d.refused && !d.refused.own) d.refused = null;
    }
    this.emit();
    this.pump();
    await this.idle();
    return !this.blocked();
  }

  /** Quelque chose empêche d'enregistrer la saisie du moment (saisie incohérente, conflit, échec) ; ce qui peut partir ne compte pas. */
  blocked(): boolean {
    const plan = this.plan(true);
    return plan.held.size > 0 || plan.conflicts.length > 0 || (this.failure !== null && plan.send.length > 0);
  }

  /** Choix de la personne pour un champ changé des deux côtés. */
  resolve(key: ItemKey, keep: 'mine' | 'theirs'): void {
    const d = this.drafts.get(key);
    if (!d || !this.item) return;
    if (keep === 'theirs') this.drop(key);
    else {
      d.base = savedValue(this.item, key);
      d.ready = true;
      this.touch(d);
    }
    this.emit();
    this.pump();
  }

  /**
   * Revient en arrière d'un pas : la dernière saisie retenue est retirée, sinon la dernière modification enregistrée est défaite (nouvel
   * enregistrement, l'historique garde les deux). Un champ changé ailleurs depuis garde sa valeur. Rend le champ remis en place.
   */
  async undo(): Promise<ItemKey | null> {
    await this.flush();
    const { item } = this;
    const type = this.type();
    if (!item || !type) return null;
    const waiting = [...this.drafts].filter(([, d]) => !d.settled).map(([k]) => k);
    const last = waiting.at(-1);
    if (last !== undefined) {
      this.drop(last);
      this.failure = null;
      this.undone = { labels: [keyLabel(type, last)], skipped: [], saved: false, refused: null };
      this.emit();
      this.pump();
      await this.idle();
      return last;
    }
    const step = this.undoSteps.pop();
    if (!step) return null;
    const labels: string[] = [];
    const skipped: string[] = [];
    let first: ItemKey | null = null;
    const back: ItemKey[] = [];
    for (const [key, change] of step.changes) {
      const now = savedValue(item, key);
      if (!sameValue(type, key, now, change.after)) {
        skipped.push(keyLabel(type, key));
        continue;
      }
      first ??= key;
      labels.push(keyLabel(type, key));
      back.push(key);
      this.drafts.set(key, { ...this.newDraft(item, key), value: change.before, ready: true, visit: UNDO_VISIT });
    }
    this.emit();
    this.pump();
    await this.idle();
    const refused = back.filter((k) => this.drafts.has(k) && !this.drafts.get(k)!.settled);
    if (refused.length > 0) {
      // La valeur d'avant n'est plus acceptée (autre champ changé depuis) ou l'envoi a échoué : la fiche garde ce qui est enregistré, le pas reste à refaire.
      const { held } = this.plan(true);
      const reason = this.failure?.message ?? held.get(refused[0]!)?.[0]?.message ?? 'ce champ a changé ailleurs.';
      for (const k of refused) this.drop(k);
      this.failure = null;
      this.undoSteps.push({ visits: step.visits, changes: new Map(refused.map((k) => [k, step.changes.get(k)!])) });
      this.undone = { labels: back.filter((k) => !refused.includes(k)).map((k) => keyLabel(type, k)), skipped, saved: back.length > refused.length, refused: reason };
    } else this.undone = { labels, skipped, saved: labels.length > 0, refused: null };
    this.emit();
    return first;
  }

  /** Retire la saisie non enregistrée (« Abandonner les modifications »). */
  abandon(): void {
    for (const key of [...this.drafts.keys()]) this.drop(key);
    this.failure = null;
    this.emit();
  }

  /**
   * Autre écriture de la même fiche (changement de statut) : après l'envoi en cours, avant le suivant. `write` reçoit la version à jour
   * et rend l'élément écrit.
   */
  async exclusive(write: (item: Item) => Promise<Item>): Promise<Item> {
    while (this.op) await this.op;
    // La place est prise avant d'écrire : une saisie faite entre-temps attend.
    const run = Promise.resolve().then(() => write(this.item!));
    const done = run.then(
      (saved) => this.receiveOwn(saved),
      () => undefined,
    );
    this.op = done;
    await done;
    this.op = null;
    this.pump();
    return run;
  }

  /** La fiche se ferme : ce qui peut partir part ; un refus tardif d'une saisie valide est dit. */
  async release(): Promise<void> {
    // La personne a déjà vu l'échec et accepté de quitter : rien n'est renvoyé dans son dos.
    if (this.failure) this.abandon();
    const known = this.plan(true);
    const given = new Set<ItemKey>([...known.held.keys(), ...known.conflicts.map((c) => c.key)]);
    await this.flush();
    const type = this.type();
    if (!this.item || !type) return;
    const lost = [...this.drafts].filter(([k, d]) => !d.settled && !given.has(k)).map(([k, d]) => ({ key: k, label: keyLabel(type, k), value: d.value }));
    if (lost.length) this.deps.onLost?.(this.item, lost, this.failure);
  }

  /* ------------------------------------------------------------------ */

  private type(): ObjectTypeDef | undefined {
    return this.item ? this.deps.typeOf(this.item) : undefined;
  }

  /** Prend cette version ; un champ déjà enregistré puis changé ailleurs montre la version à jour. */
  private adopt(item: Item): void {
    this.item = item;
    const type = this.type();
    if (type) for (const [key, d] of [...this.drafts]) if (d.settled && !sameValue(type, key, d.value, savedValue(item, key))) this.drop(key);
  }

  private newDraft(item: Item, key: ItemKey): Draft {
    const value = savedValue(item, key);
    return { value, base: value, ready: false, settled: false, refused: null, visit: this.visit, timer: null, waitingSince: null, with: null };
  }

  /** Éléments du projet relus : un conflit déjà affiché se redit avec leurs noms. */
  namesChanged(): void {
    if (this.snapshot().conflicts.length > 0) this.emit();
  }

  private emit(): void {
    this.cached = null;
    for (const l of this.listeners) l();
  }

  private stop(d: Draft): void {
    if (d.timer) clearTimeout(d.timer);
    d.timer = null;
  }

  /** Nouvelle action de la personne : les empêchements qui ne tiennent pas à un champ précis sont à réessayer. */
  private touch(d: Draft): void {
    this.stop(d);
    this.failure = null;
    this.rereads = 0;
    this.undone = null;
    for (const other of this.drafts.values()) if (other.refused && !other.refused.own) other.refused = null;
  }

  private drop(key: ItemKey): void {
    const d = this.drafts.get(key);
    if (d) this.stop(d);
    this.drafts.delete(key);
    if (this.unreadable.delete(key)) this.resets.set(key, (this.resets.get(key) ?? 0) + 1);
  }

  /** La saisie du champ part sans que le curseur le quitte (pause de frappe, fenêtre passée à l'arrière-plan). */
  commit(key: ItemKey): void {
    const d = this.drafts.get(key);
    if (!d) return;
    this.stop(d);
    d.waitingSince = null;
    d.ready = true;
    for (const other of this.drafts.values()) if (other.with === key) other.ready = true;
    const type = this.type();
    // Valeur revenue à celle d'avant, sans changement ailleurs : rien à enregistrer. Pendant l'envoi de ce champ, c'est la valeur envoyée
    // qui va être enregistrée : la saisie attend la réponse, puis repart.
    if (type && this.item && !this.flying.has(key) && !this.unreadable.has(key) && sameValue(type, key, d.value, savedValue(this.item, key))) d.settled = true;
    this.emit();
    this.pump();
  }

  private async idle(): Promise<void> {
    while (this.op) await this.op;
  }

  /** Ce qui partirait maintenant et ce qui est retenu ; `all` compte aussi la frappe en cours. */
  private plan(all = false): { send: ItemKey[]; held: Map<ItemKey, Issue[]>; conflicts: EditConflict[] } {
    const { item } = this;
    const type = this.type();
    const held = new Map<ItemKey, Issue[]>();
    const conflicts: EditConflict[] = [];
    if (!item || !type) return { send: [], held, conflicts };
    const values = new Map<ItemKey, FieldValue>();
    for (const [key, d] of this.drafts) {
      if (d.settled) continue;
      if (inConflict(type, item, key, d.base, d.value)) conflicts.push(conflictOf(type, item, key, d.value, this.deps.phaseLabel, this.deps.names()));
      else if (!d.ready && !all) continue;
      else if (this.unreadable.has(key)) held.set(key, [{ path: key, message: UNREADABLE_MESSAGE }]);
      else if (d.refused) held.set(key, d.refused.issues);
      else if (!sameValue(type, key, d.value, savedValue(item, key))) values.set(key, d.value);
    }
    if (values.size === 0) return { send: [], held, conflicts };
    if (item.deletedAt) {
      for (const key of values.keys()) held.set(key, [{ path: key, message: DELETED_MESSAGE }]);
      return { send: [], held, conflicts };
    }
    const choice = choosePatch(type, item, values);
    for (const [k, issues] of choice.held) held.set(k, issues);
    return { send: choice.send, held, conflicts };
  }

  private pump(): void {
    if (this.op || this.failure || this.plan().send.length === 0) return;
    // Le premier envoi part tout de suite, dans le geste même : la fermeture de l'espace ne peut pas passer devant.
    const run = this.sendAll();
    this.op = run;
    void run.then(() => {
      this.op = null;
      this.emit();
      this.pump();
    });
  }

  private async sendAll(): Promise<void> {
    this.sending = true;
    for (let send = this.plan().send; send.length > 0 && !this.failure; send = this.plan().send) {
      this.emit();
      await this.sendOnce(send);
      if (this.later && this.later.rev >= this.item!.rev) this.adopt(this.later);
      this.later = null;
    }
    this.sending = false;
  }

  private async sendOnce(keys: ItemKey[]): Promise<void> {
    const item = this.item!;
    const type = this.type()!;
    const sent = new Map(keys.map((k) => [k, this.drafts.get(k)!.value]));
    const visits = new Set(keys.map((k) => this.drafts.get(k)!.visit));
    this.flying = new Set(keys);
    try {
      const saved = await this.deps.update({ id: item.id, rev: item.rev, ...patchOf(type, sent), ...([...visits].every((v) => v === UNDO_VISIT) ? { undo: true as const } : {}) });
      this.rereads = 0;
      this.savedAt = this.deps.now?.() ?? new Date();
      this.remember(type, visits, new Map(keys.map((k) => [k, { before: savedValue(item, k), after: savedValue(saved, k) }])));
      for (const [key, value] of sent) {
        const d = this.drafts.get(key);
        const now = savedValue(saved, key);
        if (!d) continue;
        d.base = now;
        // Frappe reprise pendant l'envoi : la nouvelle valeur attend son tour.
        if (d.value !== value && !sameValue(type, key, d.value, now)) continue;
        this.stop(d);
        d.settled = true;
        if (d.visit !== this.visit || !sameValue(type, key, d.value, now)) this.drop(key);
      }
      this.receiveOwn(saved);
      this.deps.onSaved?.(saved);
    } catch (e) {
      await this.refuse(toApiError(e), sent, type);
    } finally {
      this.flying = new Set();
    }
  }

  /** Version rendue par notre propre écriture : sans repasser par `pump` (l'appelant enchaîne). */
  private receiveOwn(saved: Item): void {
    if (!this.item || saved.rev >= this.item.rev) this.item = saved;
    this.emit();
  }

  private async refuse(error: ApiError, sent: ReadonlyMap<ItemKey, FieldValue>, type: ObjectTypeDef): Promise<void> {
    if (error.code === 'CONFLICT' && this.rereads < MAX_REREADS) {
      this.rereads += 1;
      try {
        const fresh = await this.deps.read();
        if (this.item && fresh.rev >= this.item.rev) this.adopt(fresh);
        return;
      } catch (e) {
        this.failure = toApiError(e);
        return;
      }
    }
    if (error.code !== 'VALIDATION' || error.issues.length === 0) {
      this.failure = error;
      return;
    }
    const own = new Map<ItemKey, Issue[]>();
    for (const issue of error.issues) for (const key of culprits(type, issue, sent.keys())) pushTo(own, key, issue);
    for (const [key, value] of sent) {
      const d = this.drafts.get(key);
      if (!d || d.value !== value) continue;
      // Un champ en cause est retenu ; les autres repartent sans lui. Aucun champ en cause : tous attendent la correction de l'autre champ.
      if (own.has(key)) d.refused = { issues: own.get(key)!, own: true };
      else if (own.size === 0) d.refused = { issues: error.issues, own: false };
    }
  }

  /**
   * Pas d'annulation : les champs partis ensemble (deux dates liées) reviennent ensemble ; un même séjour dans un champ (long texte
   * enregistré par morceaux) ne fait qu'un pas.
   */
  private remember(type: ObjectTypeDef, visits: Set<number>, changes: Changes): void {
    if (visits.has(UNDO_VISIT)) return;
    const top = this.undoSteps.at(-1);
    if (!top || ![...visits].some((v) => top.visits.has(v))) {
      this.undoSteps.push({ visits, changes });
      return;
    }
    for (const v of visits) top.visits.add(v);
    for (const [key, { before, after }] of changes) {
      const start = top.changes.get(key)?.before ?? before;
      if (sameValue(type, key, start, after)) top.changes.delete(key);
      else top.changes.set(key, { before: start, after });
    }
    if (top.changes.size === 0) this.undoSteps.pop();
  }

  private build(): AutosaveSnapshot {
    const type = this.type();
    const { held, conflicts } = this.plan();
    const unsaved = new Map<ItemKey, 'waiting' | 'unreadable'>();
    for (const [key, d] of this.drafts) if (!d.settled && (!type || !this.item || d.refused !== null || !sameValue(type, key, d.value, savedValue(this.item, key)))) unsaved.set(key, 'waiting');
    for (const c of conflicts) unsaved.set(c.key, 'waiting');
    for (const key of this.flying) unsaved.set(key, 'waiting');
    for (const key of this.unreadable) unsaved.set(key, 'unreadable');
    return {
      item: this.item,
      values: new Map([...this.drafts].map(([k, d]) => [k, d.value])),
      dirty: unsaved.size > 0 || this.sending,
      unsaved,
      sending: this.sending,
      savedAt: this.savedAt,
      held,
      conflicts,
      failure: this.failure,
      pending: this.sending || [...this.drafts].some(([k, d]) => type && this.item && !d.settled && !held.has(k) && !conflicts.some((c) => c.key === k) && !sameValue(type, k, d.value, savedValue(this.item, k))),
      canUndo: this.undoSteps.length > 0 || unsaved.size > 0,
      undone: this.undone,
      resets: new Map(this.resets),
    };
  }
}

/** Séjour réservé aux annulations : elles ne s'annulent pas elles-mêmes. */
const UNDO_VISIT = -1;
