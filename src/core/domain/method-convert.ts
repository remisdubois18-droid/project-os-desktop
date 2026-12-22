/**
 * Conversion d'une définition de méthode au format 2 (audit du 21/12/2026, STU-05 ; D-470). Fonction pure.
 *
 * Seul un fichier de méthode au format 2 se signe (enveloppe 2, ADR-0030). Une définition du format 1 dont seul le numéro de format
 * passe à 2 est une définition du format 2 valide, interprétée à l'identique (`method-v2.ts`) : la conversion ne touche donc à rien
 * d'autre. Elle retire seulement, comme `minimalForm`, les membres vides égaux à l'absence.
 *
 * Elle s'applique à ce qui s'écrit dans un brouillon et au moment de publier un brouillon encore au format 1 ; jamais à une version
 * publiée, qui ne change pas, ni à une méthode importée, gardée telle que le fichier la déclare.
 */
import type { MethodDefinition } from '../contracts/method';
import { METHOD_FORMAT_VERSION_V2 } from '../contracts/method-v2';
import { minimalForm, readDeclared } from './method-reader';

/**
 * La même méthode, au format 2. Ne modifie pas son entrée, ne lève jamais. Une définition que le format 2 n'accepterait pas (version
 * ancienne d'une forme inattendue) garde le numéro qu'elle déclare : les contrôles ordinaires disent alors ce qui ne va pas, jamais
 * « créée par une version plus récente ».
 */
export function toFormat2(def: MethodDefinition): MethodDefinition {
  const minimal = minimalForm(def);
  if (minimal.formatVersion !== 1) return minimal;
  const converted: MethodDefinition = { ...minimal, formatVersion: METHOD_FORMAT_VERSION_V2 };
  return readDeclared(converted).ok ? converted : minimal;
}
