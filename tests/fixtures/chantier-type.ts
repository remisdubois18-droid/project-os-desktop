/** Méthode « Chantier type » des essais de changement de version : ses versions retirent un type, un statut, des champs, ou changent leur type. */
import type { FieldDef, FieldType, MethodDefinition } from '../../src/core/contracts/method';
import { methodeTotaux } from './totaux';

const CHAMPS: FieldDef[] = [
  { key: 'lot', label: 'Lot', type: 'reference', refType: 'lot' },
  { key: 'relecteur', label: 'Relecteur', type: 'person' },
  { key: 'equipe', label: 'Équipe', type: 'people' },
  { key: 'cause', label: 'Cause', type: 'enum', options: [{ key: 'panne', label: 'Panne' }, { key: 'usure', label: 'Usure normale' }] },
  { key: 'canaux', label: 'Canaux', type: 'multienum', options: [{ key: 'mail', label: 'Courriel' }, { key: 'tel', label: 'Téléphone' }] },
  { key: 'note', label: 'Note', type: 'number' },
  { key: 'urgent', label: 'Urgent', type: 'boolean' },
  { key: 'prevu', label: 'Prévu le', type: 'date' },
  { key: 'remarque', label: 'Remarque', type: 'text' },
];
type Fields = (fields: FieldDef[]) => FieldDef[];
export const sans = (...keys: string[]): Fields => (fields) => fields.filter((f) => !keys.includes(f.key));
export const enType = (key: string, type: FieldType, more: Partial<FieldDef> = {}): Fields => (fields) =>
  fields.map((f) => (f.key === key ? { key: f.key, label: f.label, type, ...(f.options && (type === 'enum' || type === 'multienum') ? { options: f.options } : {}), ...more } : f));

const PROJET: FieldDef[] = [{ key: 'commanditaire', label: 'Commanditaire', type: 'person' }, { key: 'comite', label: 'Comité', type: 'people' }];

/** « Chantier type » : des lots, et des actions qui citent des personnes. `lots: false` retire le type « Lot ». */
export function chantier(version: string, { champs = (f) => f, projet = PROJET, lots = true, bloquee = true }: { champs?: Fields; projet?: FieldDef[]; lots?: boolean; bloquee?: boolean } = {}): MethodDefinition {
  const base = methodeTotaux();
  const [lot, action] = base.objectTypes;
  return {
    ...base,
    key: 'essai.chantier',
    name: 'Chantier type',
    version,
    projectFields: projet,
    workflows: base.workflows.map((w) => ({ ...w, states: [...w.states, ...(bloquee ? [{ key: 'bloquee', label: 'Bloquée', category: 'active' as const }] : [])] })),
    objectTypes: [...(lots ? [{ ...lot!, refPrefix: 'LOT', rollups: [], workflow: 'suivi' }] : []), { ...action!, rollups: [], fields: champs(CHAMPS) }],
    views: [{ key: 'tableau', label: 'Kanban', kind: 'kanban', typeKeys: ['action'] }],
  };
}
