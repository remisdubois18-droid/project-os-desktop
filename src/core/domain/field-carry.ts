/**
 * Valeur d'un champ dont le type change avec la version de la méthode (UC-14, D-613). Elle est reprise seulement si la conversion est exacte
 * et se relit : rien n'est deviné, rien n'est arrondi. `null` : elle ne se reprend pas ; le plan l'annonce et l'instantané la garde.
 */
import type { FieldValue } from '../contracts/entities';
import type { FieldDef } from '../contracts/method';
import { PERSON_NAME_MAX } from '../people';
import { displayValue, namesIn, splitNames } from './fields';
import { withoutUnit } from './number-format';
import { parseDate, parseNumber } from './values';

const isText = (f: FieldDef): boolean => f.type === 'text' || f.type === 'longtext';

export function carryValue(from: FieldDef, to: FieldDef, value: FieldValue): FieldValue | null {
  if (from.type === to.type || (isText(from) && isText(to))) return value;
  if (isText(to)) return textOf(from, value);
  if (isText(from)) return typeof value === 'string' ? readText(to, value) : null;
  const pair = `${from.type} → ${to.type}`;
  if (pair === 'enum → multienum') return typeof value === 'string' ? [value] : null;
  if (pair === 'person → people') return namesIn(value);
  // Le type désigné doit rester le même : le passage de version ne relit pas chaque élément cité.
  if (pair === 'reference → references') return from.refType === to.refType && typeof value === 'string' ? [value] : null;
  if (pair === 'references → reference') return from.refType === to.refType && Array.isArray(value) && value.length === 1 ? value[0]! : null;
  // Une liste ne devient une seule valeur que si elle n'en a qu'une.
  if (pair === 'multienum → enum' || pair === 'people → person') return Array.isArray(value) && value.length === 1 ? value[0]! : null;
  return null;
}

/** Forme lisible, et que `readText` relit : « 3,5 », « 24/12/2026 », « Oui », le libellé d'un choix. */
function textOf(from: FieldDef, value: FieldValue): string | null {
  switch (from.type) {
    case 'number':
      return String(value).replace('.', ',');
    case 'people':
      return namesIn(value).join(', ');
    case 'multienum': {
      const labels = (Array.isArray(value) ? value : []).map((key) => displayValue({ ...from, type: 'enum' }, key));
      return labels.length > 1 && labels.some((l) => l.includes(',')) ? null : labels.join(', ');
    }
    // L'identifiant d'un élément lié ne veut rien dire dans un texte ; le nom d'un fichier n'y mènerait plus à rien.
    case 'reference':
    case 'references':
    case 'file':
      return null;
    default:
      return displayValue(from, value);
  }
}

function readText(to: FieldDef, raw: string): FieldValue | null {
  const text = raw.trim();
  switch (to.type) {
    case 'url':
      return raw;
    // Une phrase trop longue pour un nom n'est pas une personne : la liste des personnes la refuserait.
    case 'person':
      return text.length > PERSON_NAME_MAX ? null : raw;
    // Séparation d'un import.
    case 'people': {
      const names = splitNames(raw);
      return names.some((n) => n.length > PERSON_NAME_MAX) ? null : names;
    }
    case 'number':
      return exactNumber(withoutUnit(to, text));
    case 'date': {
      // Les deux formes que l'application écrit ; jour avant mois, comme partout (D-47).
      const read = /^(\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})$/.test(text) ? parseDate(text) : null;
      return read?.ok ? read.value : null;
    }
    case 'enum':
      return optionOf(to, text);
    case 'multienum': {
      const one = optionOf(to, text);
      if (one !== null) return [one];
      const keys = text.split(',').map((part) => optionOf(to, part.trim()));
      return keys.includes(null) ? null : (keys as string[]);
    }
    default:
      return null;
  }
}

/** Option désignée par son libellé ou sa clé, mot pour mot ; `null` : aucune, ou plusieurs. */
function optionOf(to: FieldDef, text: string): string | null {
  const found = (to.options ?? []).filter((o) => o.label.trim() === text || o.key === text);
  return found.length === 1 ? found[0]!.key : null;
}

/** « 1.234 » se lit mille deux cent trente-quatre ou un virgule deux. */
const TWO_READINGS = /^-?[1-9]\d{0,2}\.\d{3}$/;

/** Nombre qui se réécrit comme il a été lu : ni zéro de tête, ni chiffre de trop, ni symbole perdu. */
function exactNumber(text: string): number | null {
  const read = parseNumber(text);
  if (!read.ok || TWO_READINGS.test(text)) return null;
  const plain = text.replace(/\s/g, '').replace(',', '.');
  const written = /^-?\d+\.\d+$/.test(plain) ? plain.replace(/\.?0+$/, '') : plain;
  return String(read.value) === written ? read.value : null;
}
