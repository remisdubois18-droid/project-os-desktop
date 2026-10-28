/**
 * Modèle d'exemple « Tableau de suivi » relié au type « Document » (A2-METHODES-DOCUMENT, UC-23 à UC-25) — logique pure.
 * Le modèle fourni `generique.suivi` liste les actions du projet avec responsable, échéance et statut : il se relie
 * entièrement aux données d'une méthode fournie sans inventer de donnée ni ajouter de champ. Les libellés des
 * correspondances viennent de `sourceCatalog` (jamais écrits à la main). Si une source manque (copie de méthode retouchée,
 * champ renommé), il n'y a pas de modèle d'exemple pour cette méthode, avec la raison : aucun lien n'est deviné.
 */
import type { Binding, ListColumnBinding } from '../contracts/api/documents';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { typesWithTrait } from '../domain/method-model';
import { sourceCatalog } from './sources';

/** Clé du modèle de la bibliothèque générique dont l'exemple est une copie. */
export const EXAMPLE_LIBRARY_KEY = 'generique.suivi';
/** Nom donné à la copie dans l'espace. */
export const EXAMPLE_MODEL_NAME = 'Tableau de suivi (exemple)';

export type ExampleBindings = { ok: true; bindings: Binding[] } | { ok: false; reason: string };

/** Colonnes du tableau du modèle (emplacement `elements`) et colonne de l'élément listé qui les alimente. */
const COLUMNS: ReadonlyArray<{ column: string; source: string; field?: string }> = [
  { column: 'ref', source: 'ref' },
  { column: 'titre', source: 'title' },
  { column: 'responsable', source: 'fields.responsable', field: 'responsable' },
  { column: 'echeance', source: 'fields.echeance', field: 'echeance' },
  { column: 'statut', source: 'state' },
];

const NO_EXAMPLE = 'Pas de modèle d’exemple pour cette méthode';

export function exampleModelBindings(def: MethodDefinition, docType: ObjectTypeDef): ExampleBindings {
  const listed = typesWithTrait(def, 'action').find((t) => t.key !== docType.key);
  if (!listed) return { ok: false, reason: `${NO_EXAMPLE} : elle n’a pas de type d’actions à lister.` };
  for (const c of COLUMNS) {
    if (c.field && !listed.fields.some((f) => f.key === c.field)) {
      return { ok: false, reason: `${NO_EXAMPLE} : le type « ${listed.label} » n’a pas de champ « ${c.field === 'responsable' ? 'Responsable' : 'Échéance'} » à relier.` };
    }
  }
  const catalog = sourceCatalog(def, docType);
  const list = catalog.lists.find((l) => l.typeKey === listed.key);
  const scalar = (source: string) => catalog.scalars.find((s) => s.source === source);
  const project = scalar('project.name');
  const date = scalar('generation.date');
  if (!list || !project || !date) return { ok: false, reason: `${NO_EXAMPLE} : une donnée à relier est introuvable dans la méthode.` };
  const columns: ListColumnBinding[] = [];
  for (const c of COLUMNS) {
    const option = list.columns.find((o) => o.source === c.source);
    if (!option) return { ok: false, reason: `${NO_EXAMPLE} : la colonne « ${c.column} » est introuvable dans la méthode.` };
    columns.push({ column: c.column, source: c.source, label: option.label });
  }
  return {
    ok: true,
    bindings: [
      { slot: 'projet', kind: 'scalar', source: project.source, label: project.label },
      { slot: 'date', kind: 'scalar', source: date.source, label: date.label },
      { slot: 'elements', kind: 'list', typeKey: listed.key, label: list.label, filter: 'all', columns },
    ],
  };
}
