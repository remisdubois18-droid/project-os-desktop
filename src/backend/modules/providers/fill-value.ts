/**
 * Valeur d'un champ lue dans la réponse de l'assistant (chantier IA-ANON, étape 3 ; relance 1 : tous les champs non
 * calculés) — fonctions **pures**. La réponse (déjà retraduite sur le poste) est convertie **selon le type du champ**,
 * sans rien deviner : un nombre par la règle unique du noyau (`parseNumber`, CH-06), une date au format AAAA-MM-JJ,
 * une liste à l'**option exacte** (libellé ou clé), un booléen « Oui » ou « Non ». La valeur convertie passe ensuite
 * par la validation ordinaire des champs (`normalizeFieldValue` : bornes, longueur, adresse web) ; l'écriture, elle,
 * reste un `items.update` ordinaire. Une réponse qui ne se convertit pas n'est jamais écrite.
 */
import type { FieldValue } from '../../../core/contracts/entities';
import type { FieldDef } from '../../../core/contracts/method';
import { isIsoDate } from '../../../core/domain/dates';
import { displayValue, normalizeFieldValue } from '../../../core/domain/fields';
import { parseNumber } from '../../../core/domain/values';
import { amountReadings } from '../../../core/providers/anonymize';

const FILL_TEXT_MAX = 500;
const FILL_LONG_MAX = 20000;

export type FillConversion = { ok: true; value: Exclude<FieldValue, null> } | { ok: false; empty: boolean; reason: string };

const refused = (reason: string): FillConversion => ({ ok: false, empty: false, reason });

/** Valeur actuelle d'un champ écrite en texte, pour la joindre à la demande (elle sera masquée comme le reste). */
export function currentAsText(def: FieldDef, value: FieldValue | undefined): string | null {
  if (value === undefined || value === null || value === '') return null;
  // Une date reste au format de la réponse attendue (AAAA-MM-JJ), les autres valeurs à leur libellé d'affichage.
  const text = def.type === 'date' ? String(value) : displayValue(def, value);
  return text.trim() ? text : null;
}

/**
 * Réponse d'une liste lue **dans le texte masqué** (relance 2) : une ligne qui recopie exactement une option telle
 * qu'elle est partie (masquée) désigne cette option, quelle que soit l'écriture du nom qu'elle porte ; toute autre ligne
 * est retraduite et devra, à la conversion, être exactement une option. Une ligne qui recopie une écriture sous
 * laquelle **deux options** sont parties (« Jean Martin » et « MARTIN Jean », « 500 € » et « 500,00 € ») ne désigne
 * aucune des deux : `null`, à l'appelant de refuser — jamais la première option (relance 3).
 */
export function optionReply(raw: string, sent: readonly string[], options: readonly string[], restore: (text: string) => string): string | null {
  const unique = new Map<string, string | null>();
  sent.forEach((masked, i) => unique.set(masked, unique.has(masked) ? null : (options[i] ?? null)));
  const lines: string[] = [];
  for (const line of raw.replace(/\r\n?/g, '\n').split('\n')) {
    const option = unique.get(line.replace(/^\s*-\s*/, '').replace(/\s+/g, ' ').trim());
    if (option === null) return null;
    lines.push(option ?? restore(line));
  }
  return lines.join('\n');
}

export function convertFillReply(def: FieldDef, reply: string): FillConversion {
  const raw = reply.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  const line = raw.replace(/\s+/g, ' ').trim();
  if (!line) return { ok: false, empty: true, reason: '' };
  let candidate: unknown;
  switch (def.type) {
    case 'longtext':
      candidate = raw.trim().slice(0, FILL_LONG_MAX).trim();
      break;
    case 'text':
      candidate = line.slice(0, FILL_TEXT_MAX).trim();
      break;
    case 'person':
    case 'url':
      if (raw.trim().includes('\n')) return refused(def.type === 'person' ? 'une seule personne, sur une seule ligne, est attendue' : 'une seule adresse web est attendue');
      if (line.length > FILL_TEXT_MAX) return refused('la réponse est trop longue pour ce champ');
      candidate = line;
      break;
    case 'number': {
      // Un montant retraduit (« 12 500 euros », « 12 k€ ») est un nombre écrit avec sa devise : sa valeur est prise
      // (relance 2), sauf écriture à deux lectures (« 12.500 € » : 12 500 ou 12,5) — dans le doute, rien n'est écrit.
      const amount = amountReadings(line);
      if (amount) {
        if (amount.length !== 1) return refused('ce montant peut se lire de deux façons');
        candidate = amount[0];
        break;
      }
      const parsed = parseNumber(line);
      if (!parsed.ok) return refused('un nombre seul est attendu');
      candidate = parsed.value;
      break;
    }
    case 'date':
      if (!isIsoDate(line)) return refused('une date valide au format AAAA-MM-JJ est attendue');
      candidate = line;
      break;
    case 'boolean': {
      const word = line.toLowerCase();
      if (word !== 'oui' && word !== 'non') return refused('« Oui » ou « Non » est attendu');
      candidate = word === 'oui';
      break;
    }
    case 'enum': {
      const option = (def.options ?? []).find((o) => o.label === line) ?? (def.options ?? []).find((o) => o.key === line);
      if (!option) return refused('la réponse n’est pas une option de la liste');
      candidate = option.key;
      break;
    }
    case 'multienum': {
      const keys: string[] = [];
      for (const part of raw.split('\n').map((l) => l.replace(/^\s*-\s*/, '').trim()).filter(Boolean)) {
        const option = (def.options ?? []).find((o) => o.label === part) ?? (def.options ?? []).find((o) => o.key === part);
        if (!option) return refused('une ligne de la réponse n’est pas une option de la liste');
        keys.push(option.key);
      }
      candidate = keys;
      break;
    }
    default:
      return refused('ce type de champ n’est pas rempli par l’assistant');
  }
  const { value, issue } = normalizeFieldValue(def, candidate);
  if (issue) return refused(issue.replace(/\.$/, ''));
  if (value === null) return { ok: false, empty: true, reason: '' };
  return { ok: true, value };
}
