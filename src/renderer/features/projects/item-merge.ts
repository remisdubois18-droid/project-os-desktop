/**
 * Saisie d'une fiche face à une modification faite ailleurs (RCI-01, audit du 21/12/2026). Au premier changement, la fiche fige la
 * version lue (`EditBase`) et ne retient que les champs touchés, tels que saisis. Les champs non touchés suivent la version à jour ;
 * seuls les champs touchés qui diffèrent de la version à jour sont envoyés. Un champ touché qui a aussi changé ailleurs depuis la
 * base, avec une autre valeur que la saisie, est un conflit (y compris une saisie revenue à la valeur de départ) : il est nommé, et
 * rien ne l'écrase sans l'accord de la personne. Fonctions pures, sans écran.
 */
import type { FieldValue, Item } from '../../../core/contracts/entities';
import type { FieldDef } from '../../../core/contracts/method';
import { displayValue } from '../../../core/domain/fields';
import { fieldDiffers } from '../../components/leave-guard';

/** Version de l'élément lue au premier changement de la saisie. */
export interface EditBase {
  rev: number;
  title: string;
  phase: string | null;
  fields: Record<string, FieldValue>;
}

export function baseOf(item: Pick<Item, 'rev' | 'title' | 'phase' | 'fields'>): EditBase {
  return { rev: item.rev, title: item.title, phase: item.phase ?? null, fields: item.fields };
}

/** Vrai quand l'élément a changé ailleurs depuis le début de la saisie. */
export function changedElsewhere(base: EditBase | null, fresh: Pick<Item, 'rev'> | null): boolean {
  return !!base && !!fresh && fresh.rev !== base.rev;
}

export interface EditConflict {
  key: string;
  label: string;
  /** Valeur de la version à jour, lisible. */
  theirs: string;
  /** Valeur saisie dans la fiche, lisible. */
  mine: string;
}

/** Valeur lisible dans un bandeau : « vide », ou entre guillemets, coupée au-delà de 80 signes (description longue). */
const SHOWN_MAX = 80;
const shown = (s: string) => {
  const t = s.replace(/\s+/g, ' ').trim();
  if (t === '') return 'vide';
  return `« ${t.length > SHOWN_MAX ? `${t.slice(0, SHOWN_MAX - 1)}…` : t} »`;
};
/** Étape lisible : son libellé, ou « aucune étape ». */
const shownPhase = (label: string) => (label.trim() === '' ? 'aucune étape' : shown(label));

/**
 * Champs changés des deux côtés : ailleurs depuis la base, et dans la fiche avec une valeur différente de la version à jour. Les
 * champs calculés n'en sont jamais (ils ne sont pas envoyés).
 */
export function editConflicts(p: {
  base: EditBase | null;
  fresh: Pick<Item, 'rev' | 'title' | 'phase' | 'fields'> | null;
  defs: readonly FieldDef[];
  fields: Record<string, FieldValue>;
  title: string | null;
  phase: string | null | undefined;
  titleLabel: string;
  phaseLabel: (key: string | null) => string;
}): EditConflict[] {
  const { base, fresh } = p;
  if (!base || !fresh || !changedElsewhere(base, fresh)) return [];
  const out: EditConflict[] = [];
  if (p.title !== null && fresh.title !== base.title && fresh.title !== p.title) out.push({ key: 'title', label: p.titleLabel, theirs: shown(fresh.title), mine: shown(p.title) });
  const freshPhase = fresh.phase ?? null;
  if (p.phase !== undefined && freshPhase !== base.phase && freshPhase !== p.phase) out.push({ key: 'phase', label: 'Étape', theirs: shownPhase(p.phaseLabel(freshPhase)), mine: shownPhase(p.phaseLabel(p.phase)) });
  for (const def of p.defs) {
    if (def.formula || !(def.key in p.fields)) continue;
    const mine = p.fields[def.key];
    const theirs = fresh.fields[def.key];
    if (fieldDiffers(base.fields[def.key], theirs) && fieldDiffers(theirs, mine)) {
      out.push({ key: def.key, label: def.label, theirs: shown(displayValue(def, theirs)), mine: shown(displayValue(def, mine)) });
    }
  }
  return out;
}

export const CHANGED_ELSEWHERE_TITLE = 'Cet élément a été modifié ailleurs pendant votre saisie.';
export const CHANGED_ELSEWHERE_TEXT = 'Vos changements sont gardés et seront comparés à la version à jour ; les champs que vous n’avez pas modifiés montrent déjà cette version.';
export const CONFLICT_INTRO = 'Modifiés des deux côtés :';
/** Message de la partie locale remplacé : la fiche se relit seule, il n'y a rien à recharger à la main. */
export const SAVE_CONFLICT_MESSAGE = 'Cet élément venait d’être modifié ailleurs : la fiche montre maintenant la version à jour, avec vos changements. Vérifiez-les puis enregistrez à nouveau.';

/** Une ligne par conflit : « Échéance : version à jour « 28/02/2027 », votre saisie « 10/01/2027 » ». */
export function conflictLine(c: EditConflict): string {
  return `${c.label} : version à jour ${c.theirs}, votre saisie ${c.mine}`;
}

/** Texte de la fenêtre de confirmation avant d'enregistrer par-dessus une modification faite ailleurs. */
export function conflictConfirmMessage(conflicts: readonly EditConflict[]): string {
  return [
    conflicts.length > 1 ? 'Ces champs ont aussi été modifiés ailleurs pendant votre saisie :' : 'Ce champ a aussi été modifié ailleurs pendant votre saisie :',
    ...conflicts.map((c) => `• ${conflictLine(c)}`),
    '',
    'Enregistrer remplacera la version à jour par votre saisie pour ces champs. Les autres champs modifiés ailleurs sont gardés.',
  ].join('\n');
}
