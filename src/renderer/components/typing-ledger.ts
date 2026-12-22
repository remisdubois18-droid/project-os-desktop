/**
 * Registre des champs touchés par la personne depuis l'ouverture de l'espace (FDP-04, D-465) : ce qu'il faut mettre à l'abri si
 * l'espace se verrouille au milieu d'une saisie. Règles pures, sans page : `typing-shelter.ts` y branche les vrais champs.
 *
 * Une saisie est à garder si elle a changé et n'est pas déjà enregistrée. Quand un formulaire déclaré (`leave-guard.ts`) a des
 * modifications, tous ses champs touchés comptent, même ceux d'une étape précédente ou d'une fenêtre refermée ; sinon seuls
 * comptent les textes encore à l'écran, et tous les champs d'une fenêtre ouverte.
 */
export type FieldKind = 'text' | 'rich' | 'choice' | 'secret';

export interface TrackedField {
  /** Identifiant dans la page (`id`), vide sans lui : un champ redessiné sous le même identifiant reste le même champ. */
  readonly id: string;
  readonly kind: FieldKind;
  /** Champ d'une fenêtre ouverte par-dessus l'écran. */
  readonly inDialog: boolean;
  label(): string;
  connected(): boolean;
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
  /** Rang de la dernière frappe ou du dernier choix ; 0 : champ seulement visité. */
  touched: number;
  /** `copy` : dans une copie de secours ; `write` : dans une écriture réussie. */
  kept: 'copy' | 'write' | null;
}

/** Saisie relevée à un instant : garde sa valeur même si le champ disparaît ensuite (sortie de champ qui referme l'éditeur). */
export interface Snapshot {
  key: object;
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

/** Valeur présente dans l'envoi : seule, ou ligne par ligne dans un texte plus long (texte riche, copie de tout un écran). */
function contained(value: string, texts: readonly string[]): boolean {
  const v = squash(value);
  if (v === '') return true;
  if (texts.includes(v)) return true;
  const lines = value.split('\n').map(squash).filter(Boolean);
  // Trop court pour être reconnu dans un texte plus long (« 1 », « ok ») : seule l'égalité compte, l'erreur garderait trop peu.
  return lines.join('').length >= 8 && texts.some((t) => lines.every((l) => t.includes(l) || t.includes(JSON.stringify(l).slice(1, -1))));
}

export class TypingLedger {
  private readonly entries = new Map<object, Entry>();

  /** Avant une frappe ou un choix : la valeur de départ est notée. */
  visit(key: object, make: () => TrackedField): void {
    const known = this.entries.get(key);
    if (known) return this.settleCleared(known);
    const field = make();
    const value = field.read();
    this.entries.set(key, { field, label: field.label(), initial: value, last: value, pieces: [], touched: 0, kept: null });
  }

  /** Après une frappe ou un choix. */
  touch(key: object, make: () => TrackedField): void {
    let e = this.entries.get(key);
    if (!e) {
      const field = make();
      e = { field, label: field.label(), initial: undefined, last: null, pieces: [], touched: 0, kept: null };
      this.entries.set(key, e);
    }
    e.last = e.field.read();
    e.label = e.field.label() || e.label;
    e.touched = nextRank();
    e.kept = null;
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
    for (const [key, e] of this.entries) if (!e.field.connected()) this.entries.delete(key);
  }

  /** Envoi réussi : les saisies qu'il contient sont gardées (`copy` : copie de secours ; `write` : vraie écriture). */
  saved(params: unknown, how: 'copy' | 'write'): void {
    const texts = textsOf(params, []).map(squash);
    for (const e of this.entries.values()) {
      if (e.touched === 0 || e.last === null || e.field.kind === 'secret') continue;
      e.pieces = e.pieces.filter((p) => !contained(p, texts));
      if (e.last !== '' && e.pieces.length === 0 && contained(e.last, texts)) e.kept = how;
    }
  }

  /** Au moins un champ touché depuis le rang donné : le formulaire ouvert à ce rang a une saisie que ce registre connaît. */
  knows(since: number): boolean {
    for (const e of this.entries.values()) if (e.touched > since) return true;
    return false;
  }

  /** Saisies à garder maintenant ; `since` : rang du plus ancien formulaire modifié, `null` sans formulaire modifié. */
  collect(since: number | null): Snapshot[] {
    const out: Snapshot[] = [];
    const live = [...this.entries].filter(([, e]) => e.touched > 0);
    for (const [key, e] of live) {
      this.settleCleared(e);
      const connected = e.field.connected();
      // Champ redessiné sous le même identifiant : la version à l'écran, plus récente, remplace l'ancienne.
      if (!connected && e.field.id && live.some(([k, o]) => k !== key && o.field.id === e.field.id && o.touched > e.touched)) continue;
      const inForm = since !== null && e.touched > since;
      if (e.kept === 'copy' || (e.kept === 'write' && !inForm)) continue;
      if (!inForm && !(connected && (e.field.kind === 'text' || e.field.kind === 'rich' || e.field.inDialog))) continue;
      if (e.field.kind === 'secret') {
        if (e.last) out.push({ key, fields: [{ label: e.label, value: null }] });
        continue;
      }
      const fields = e.pieces.map((p) => ({ label: e.label, value: p }));
      const changed = e.field.kind === 'rich' ? inForm || e.last !== e.initial : e.last !== e.initial;
      if (e.last !== null && changed && (inForm || e.last !== '')) fields.push({ label: e.label, value: e.last });
      if (fields.length > 0) out.push({ key, fields });
    }
    return out;
  }

  /** La saisie relevée est-elle maintenant enregistrée ou copiée ailleurs ? */
  isKept(key: object): boolean {
    return this.entries.get(key)?.kept != null;
  }

  isConnected(key: object): boolean {
    return this.entries.get(key)?.field.connected() === true;
  }

  clear(): void {
    this.entries.clear();
  }
}
