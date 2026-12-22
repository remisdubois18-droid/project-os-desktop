/**
 * Informations attendues par les modèles de documents fournis et que la méthode ne fournit pas (D-356, suite de D-352) —
 * logique pure, montrée au Studio avant la publication d'une méthode.
 *
 * Pour chaque modèle que « Créer ce livrable » sert dans un projet (`PROJECT_DELIVERABLES` : note de cadrage, relevé de décisions,
 * procès-verbal de mise en production, dossier d'exploitation ; les autres modèles fournis se relient à la main), la règle est
 * **celle de ce geste** (`proposeDeliverableBindings`, liaison par le nom, sans correspondance déjà enregistrée), appliquée au premier
 * type Document de la méthode, comme l'onglet Documents d'un projet :
 * - « à rédiger à la main » : emplacement sans aucune donnée de même nom dans la méthode (repli « à rédiger dans le document »
 *   ou tableau à remplir) ;
 * - « à relier » : donnée de même nom inutilisable seule (plusieurs données de ce nom, ou liste dont une colonne ne se relie pas) ;
 *   « Créer ce livrable » s'arrête alors et demande de la relier dans « Modèles de documents ».
 * Un titre de rubrique qui couvre deux emplacements (« Besoin et objectifs ») compte pour une rubrique, à rédiger dès que l'un manque.
 * Les emplacements saisis par une personne (décision, date de la décision, signataires, réserves d'un procès-verbal :
 * `HUMAN_SLOTS`) ne sont jamais signalés : ils ne sont pas une donnée que la méthode devrait fournir.
 *
 * Rien n'est écrit ni bloqué : c'est un avertissement. Le noyau reste l'autorité à la génération.
 */
import type { TemplateSlot } from '../contracts/api/documents';
import type { MethodDefinition } from '../contracts/method';
import { HUMAN_SLOTS, DELIVERABLE_TEMPLATES, humanizeSlot, PROJECT_DELIVERABLES, proposeDeliverableBindings, slotLabels } from './library-deliverables';
import { previewLibrary, type LibraryTemplate } from './library';

export interface DeliverableGap {
  /** Clé du modèle fourni (ex. `generique.note_cadrage`). */
  key: string;
  /** Nom du modèle, sans la mention « (modèle générique) ». */
  name: string;
  /** Rubriques du document qui viennent d'une donnée (hors saisies réservées à une personne). */
  total: number;
  /** Rubriques du document sans aucune donnée correspondante dans la méthode : elles seront à rédiger à la main. */
  toWrite: string[];
  /** Rubriques dont la donnée existe mais ne se relie pas seule (plusieurs données de même nom, liste incomplète). */
  toLink: string[];
}

export type DeliverableGaps =
  /** La méthode n'a aucun type Document : aucun document fourni ne peut être créé dans ses projets. */
  | { documentType: false }
  | { documentType: true; typeLabel: string; templates: DeliverableGap[] };

/** Libellés uniques, dans l'ordre du document (ordre des blocs, `labels`), puis les emplacements qu'aucun bloc ne nomme. */
function labelsOf(slots: readonly string[], order: readonly TemplateSlot[], labels: Map<string, string>): string[] {
  const wanted = new Set(slots.filter((s) => !HUMAN_SLOTS.includes(s)));
  const ordered = [...labels.keys(), ...order.map((s) => s.slot).filter((s) => !labels.has(s))];
  const out: string[] = [];
  for (const slot of ordered) {
    if (!wanted.has(slot)) continue;
    const label = labels.get(slot) ?? humanizeSlot(slot);
    if (!out.includes(label)) out.push(label);
  }
  return out;
}

/** Emplacements des modèles fournis, lus une fois (le catalogue ne change pas pendant l'exécution). */
let slotCache: Map<string, TemplateSlot[]> | null = null;
function slotsOf(t: LibraryTemplate): TemplateSlot[] {
  slotCache ??= new Map();
  let slots = slotCache.get(t.key);
  if (!slots) {
    slots = [...previewLibrary(t).slots];
    slotCache.set(t.key, slots);
  }
  return slots;
}

/**
 * Chaque modèle fourni, avec les rubriques que la méthode ne remplit pas (`toWrite`, `toLink` vides : tout est rempli).
 */
export function deliverableGaps(def: MethodDefinition): DeliverableGaps {
  const docType = def.objectTypes.find((t) => t.traits.includes('document'));
  if (!docType) return { documentType: false };
  const templates: DeliverableGap[] = [];
  for (const t of DELIVERABLE_TEMPLATES.filter((x) => PROJECT_DELIVERABLES.some((d) => d.key === x.key))) {
    const slots = slotsOf(t);
    const proposal = proposeDeliverableBindings(t.key, slots, [], def, docType);
    const labels = slotLabels(t);
    const toWrite = labelsOf(proposal.redacted, slots, labels);
    const toLink = labelsOf(proposal.remaining, slots, labels).filter((l) => !toWrite.includes(l));
    const total = labelsOf(
      slots.map((s) => s.slot),
      slots,
      labels,
    ).length;
    templates.push({ key: t.key, name: t.name.replace(/\s*\(modèle générique\)\s*$/, ''), total, toWrite, toLink });
  }
  return { documentType: true, typeLabel: docType.label, templates };
}
