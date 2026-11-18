/**
 * Modèles à emplacements accentués du chantier B2 : le corpus des formats (`tests/fixtures/formats/*`, mêmes emplacements
 * pour tous les formats) dont trois noms sont réécrits avec des accents — `responsable` → `échéance`, `redacteur` →
 * `rédacteur`, la liste `actions` → `éléments` (colonnes `réf`, `titre`, `échéance`).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Binding } from '../../../src/core/contracts/api/documents';
import { CORPUS_DIR } from '../formats/corpus';
import { writeZip, zipEntries } from '../formats/odf-builder';

export interface AccentFormat {
  ext: string;
  /** Fichier du corpus, relatif à `tests/fixtures/formats/`. */
  file: string;
  rtf?: boolean;
  /** Relecture des valeurs générées (écarts) : faux pour `.odp` (`.pptx` relu par ses repères, FMT-PPTX). */
  readsBack: boolean;
}

export const ACCENT_FORMATS: AccentFormat[] = [
  { ext: 'docx', file: 'texte/note.docx', readsBack: true },
  { ext: 'odt', file: 'texte/note.odt', readsBack: true },
  { ext: 'ods', file: 'tableur/note.ods', readsBack: true },
  { ext: 'odp', file: 'presentation/note.odp', readsBack: false },
  { ext: 'xlsx', file: 'tableur/note.xlsx', readsBack: true },
  { ext: 'pptx', file: 'presentation/note.pptx', readsBack: true },
  { ext: 'rtf', file: 'texte/note.rtf', rtf: true, readsBack: true },
];

const SUBS: [RegExp, string][] = [
  [/\{\{responsable\}\}/g, '{{échéance}}'],
  [/\{\{redacteur\}\}/g, '{{rédacteur}}'],
  [/\{\{actions\.ref\}\}/g, '{{éléments.réf}}'],
  [/\{\{actions\.titre\}\}/g, '{{éléments.titre}}'],
  [/\{\{actions\.echeance\}\}/g, '{{éléments.échéance}}'],
];

/** Même réécriture dans un RTF : lettres accentuées en `\'xx` (page de codes 1252). */
const RTF_SUBS: [RegExp, string][] = [
  [/responsable/g, "\\'e9ch\\'e9ance"],
  [/\{\\\{redacteur/g, "{\\{r\\'e9dacteur"],
  [/actions\.ref/g, "\\'e9l\\'e9ments.r\\'e9f"],
  [/actions\.titre/g, "\\'e9l\\'e9ments.titre"],
  [/actions\.echeance/g, "\\'e9l\\'e9ments.\\'e9ch\\'e9ance"],
];

/** Écrit dans `dir` la version accentuée du modèle du corpus ; rend son chemin. */
export function writeAccentTemplate(f: AccentFormat, dir: string): string {
  const source = join(CORPUS_DIR, f.file);
  const out = join(dir, `Note accentuée.${f.ext}`);
  if (f.rtf) {
    let text = readFileSync(source, 'latin1');
    for (const [re, to] of RTF_SUBS) text = text.replace(re, to);
    writeFileSync(out, Buffer.from(text, 'latin1'));
    return out;
  }
  const entries = zipEntries(source).map((e) => {
    if (!/\.(xml|rels)$/.test(e.name)) return { name: e.name, data: e.data };
    let text = e.data.toString('utf8');
    for (const [re, to] of SUBS) text = text.replace(re, to);
    return { name: e.name, data: Buffer.from(text, 'utf8') };
  });
  return writeZip(out, entries);
}

/** Emplacements attendus du modèle accentué. */
export const ACCENT_SLOTS = ['date', 'objectif', 'projet', 'reference', 'statut', 'éléments', 'échéance', 'rédacteur'];

/** Correspondances complètes du modèle accentué (« échéance » et « rédacteur » reliés à une donnée présente). */
export const ACCENT_BINDINGS = [
  { slot: 'projet', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' },
  { slot: 'objectif', kind: 'scalar', source: 'project.fields.objectif', label: 'Projet — Objectif' },
  { slot: 'échéance', kind: 'scalar', source: 'project.fields.objectif', label: 'Projet — Objectif' },
  { slot: 'rédacteur', kind: 'scalar', source: 'doc.title', label: 'Note — Titre' },
  { slot: 'statut', kind: 'scalar', source: 'doc.state', label: 'Note — Statut' },
  { slot: 'reference', kind: 'scalar', source: 'doc.ref', label: 'Note — Référence' },
  { slot: 'date', kind: 'scalar', source: 'generation.date', label: 'Date de génération' },
  {
    slot: 'éléments',
    kind: 'list',
    typeKey: 'action',
    label: 'Actions',
    filter: 'open',
    columns: [
      { column: 'réf', source: 'ref', label: 'Référence' },
      { column: 'titre', source: 'title', label: 'Titre' },
      { column: 'échéance', source: 'fields.echeance', label: 'Échéance' },
    ],
  },
] as unknown as Binding[];
