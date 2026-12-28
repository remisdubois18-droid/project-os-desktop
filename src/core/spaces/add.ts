/**
 * Ajout d'espaces à une définition de méthode (D-783). Fonctions pures : l'écriture (nouvelle version, publication, passage du projet)
 * est faite par `ProjectSpaceService`.
 */
import type { MethodDefinition } from '../contracts/method';
import { validateMethodDefinition } from '../domain/method-validation';
import { alreadyThere, PROJECT_SPACES, type ProjectSpace } from './catalog';
import { clashingType, withFreePrefixes } from './graft';

export type SpaceResult = { definition: MethodDefinition; refusal: null } | { definition: null; refusal: string };

/** La même méthode sans aucun type : ce que l'espace y pose est la forme qu'il attend. Les réglages restent : une partie déjà réglée n'est pas attendue. */
function bare(def: MethodDefinition): MethodDefinition {
  return { ...def, objectTypes: [], workflows: [], views: [] };
}

export function addSpace(def: MethodDefinition, space: ProjectSpace): SpaceResult {
  const added = space.add(def);
  if ('refusal' in added) return { definition: null, refusal: added.refusal };
  const definition = withFreePrefixes(def, added);
  const expected = space.add(bare(def));
  const clash = 'refusal' in expected ? null : clashingType(definition, expected);
  if (clash) return { definition: null, refusal: alreadyThere(clash) };
  const v = validateMethodDefinition(definition);
  if (!v.ok) return { definition: null, refusal: `La méthode ne peut pas recevoir cet espace : ${v.issues[0]?.message ?? 'sa définition contient une erreur.'}` };
  return { definition, refusal: null };
}

/** Ajoute plusieurs espaces, dans l'ordre du catalogue. Un espace déjà présent est laissé tel quel. */
export function addSpaces(def: MethodDefinition, methodKey: string, ids: readonly string[]): SpaceResult {
  let out = def;
  for (const space of PROJECT_SPACES) {
    if (!ids.includes(space.id) || space.isPresent(out, methodKey)) continue;
    const r = addSpace(out, space);
    if (!r.definition) return r;
    out = r.definition;
  }
  return { definition: out, refusal: null };
}

export interface SpaceAdditions {
  /** Types ajoutés, au pluriel : « Fournisseurs ». */
  types: string[];
  /** Champs ajoutés à un type ou à la fiche du projet : « Action : Points ». */
  fields: string[];
}

export function spaceAdditions(before: MethodDefinition, after: MethodDefinition): SpaceAdditions {
  const known = new Map(before.objectTypes.map((t) => [t.key, new Set(t.fields.map((f) => f.key))]));
  const projectFields = new Set(before.projectFields.map((f) => f.key));
  return {
    types: after.objectTypes.filter((t) => !known.has(t.key)).map((t) => t.pluralLabel),
    fields: [
      ...after.projectFields.filter((f) => !projectFields.has(f.key)).map((f) => `Fiche du projet : ${f.label}`),
      ...after.objectTypes.flatMap((t) => {
        const had = known.get(t.key);
        return had ? t.fields.filter((f) => !had.has(f.key)).map((f) => `${t.label} : ${f.label}`) : [];
      }),
    ],
  };
}
