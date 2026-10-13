/**
 * Matrice format × opération × fidélité (FORMATS.md §2, R-02) produite à partir de l'inventaire et des déclarations.
 * Même calcul pour `docs/formats/MATRICE.md` (générée par le test de la matrice) et pour l'écran « Formats pris en
 * charge » : un format n'est jamais affiché couvert sans preuve. Logique pure, déterministe (aucune date).
 */
import { FORMAT_DECLARATIONS } from './declarations';
import { FORMAT_INVENTORY } from './inventory';
import {
  FAMILY_LABELS,
  FIDELITY_LABELS,
  FORMAT_FAMILIES,
  FORMAT_MODULES,
  FORMAT_OPERATIONS,
  OPERATION_LABELS,
  proofTag,
  type Fidelity,
  type FormatDeclaration,
  type FormatModule,
  type FormatOperation,
  type InventoryFormat,
} from './types';

export type CellState = 'covered' | 'partial' | 'untested' | 'todo' | 'undeclared' | 'na';

export interface MatrixCell {
  state: CellState;
  /** Fidélité prouvée (couvert) ou visée par le code (non testé). */
  fidelity?: Fidelity;
  /** Cible proposée par l'inventaire. */
  target?: Fidelity;
  proofs: string[];
  detail?: string;
  /** Couvert seulement avec un convertisseur facultatif du poste (mission 4 de L). */
  converter?: true;
  partial?: string;
}

export interface MatrixRow {
  format: InventoryFormat;
  /** Première ligne du format (plusieurs modules) : la note de l'inventaire n'est écrite qu'une fois (R1-L-13). */
  first: boolean;
  module: FormatModule;
  cells: Record<FormatOperation, MatrixCell>;
  limits: string[];
}

/** Lignes de la matrice : une par format et par module attendu, dans l'ordre de l'inventaire. */
export function buildMatrix(inventory: readonly InventoryFormat[] = FORMAT_INVENTORY, declarations: readonly FormatDeclaration[] = FORMAT_DECLARATIONS): MatrixRow[] {
  const declaringModules = new Set(declarations.map((d) => d.module));
  const rows: MatrixRow[] = [];
  for (const format of inventory) {
    for (const expected of format.expected) {
      const decl = declarations.find((d) => d.format === format.key && d.module === expected.module);
      const cells = {} as Record<FormatOperation, MatrixCell>;
      for (const op of FORMAT_OPERATIONS) {
        const target = expected.targets[op] ?? null;
        const declared = decl?.operations[op];
        if (declared?.state === 'covered' && declared.proofs.length > 0) {
          cells[op] = { state: declared.partial ? 'partial' : 'covered', ...(declared.partial ? { partial: declared.partial } : {}), fidelity: declared.fidelity, ...(target ? { target } : {}), proofs: [...declared.proofs], detail: declared.detail, ...(declared.converter ? { converter: true as const } : {}) };
        } else if (declared) {
          // Une déclaration « couverte » sans preuve n'est jamais affichée couverte.
          cells[op] = { state: 'untested', ...(declared.fidelity ? { fidelity: declared.fidelity } : {}), ...(target ? { target } : {}), proofs: [], detail: declared.detail };
        } else if (target === null) {
          cells[op] = { state: 'na', proofs: [] };
        } else if (!declaringModules.has(expected.module)) {
          cells[op] = { state: 'undeclared', target, proofs: [] };
        } else {
          cells[op] = { state: 'todo', target, proofs: [] };
        }
      }
      rows.push({ format, first: expected === format.expected[0], module: expected.module, cells, limits: decl?.limits ? [...decl.limits] : [] });
    }
  }
  return rows;
}

/** Libellé court d'une case (écran et matrice). */
export function cellLabel(cell: MatrixCell): string {
  switch (cell.state) {
    case 'partial':
      return `partiel F${cell.fidelity} — ${cell.partial}`;
    case 'covered':
      return cell.converter ? `couvert F${cell.fidelity} avec convertisseur` : `couvert F${cell.fidelity}`;
    case 'untested':
      return cell.fidelity ? `non testé (F${cell.fidelity} visé)` : 'non testé';
    case 'todo':
      return `à faire (cible F${cell.target})`;
    case 'undeclared':
      return `non déclaré par son module (cible F${cell.target})`;
    case 'na':
      return 'sans objet';
  }
}

/**
 * Libellé court d'une case pour l'écran (demande U-4 du chantier U, guide du ton : aucun code de fidélité dans le
 * tableau principal) ; le libellé complet (`cellLabel`, avec la fidélité) reste dans « Détails techniques » et dans
 * `docs/formats/MATRICE.md`.
 */
export function cellShortLabel(cell: MatrixCell): string {
  switch (cell.state) {
    case 'partial':
      return 'partiellement pris en charge';
    case 'covered':
      return cell.converter ? 'pris en charge avec convertisseur' : 'pris en charge';
    case 'untested':
      return 'non testé';
    case 'todo':
      return 'à faire';
    case 'undeclared':
      return 'non déclaré';
    case 'na':
      return 'sans objet';
  }
}

/**
 * Incohérences des déclarations : format inconnu, module non attendu pour ce format, doublon, opération sans objet
 * déclarée, case couverte sans preuve ou avec une preuve hors des tests. Vide si tout est cohérent.
 */
export function declarationProblems(inventory: readonly InventoryFormat[] = FORMAT_INVENTORY, declarations: readonly FormatDeclaration[] = FORMAT_DECLARATIONS): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const d of declarations) {
    const id = `${d.format}/${d.module}`;
    if (seen.has(id)) problems.push(`${id} : déclaré deux fois`);
    seen.add(id);
    const format = inventory.find((f) => f.key === d.format);
    if (!format) {
      problems.push(`${id} : format absent de l’inventaire`);
      continue;
    }
    const expected = format.expected.find((e) => e.module === d.module);
    if (!expected) {
      problems.push(`${id} : module non attendu pour ce format (ajoutez-le à l’inventaire par une demande au chantier L)`);
      continue;
    }
    for (const op of FORMAT_OPERATIONS) {
      const o = d.operations[op];
      if (!o) continue;
      if ((expected.targets[op] ?? null) === null) problems.push(`${id} : ${op} déclaré alors que l’inventaire le dit sans objet`);
      if (o.state === 'covered') {
        if (o.proofs.length === 0) problems.push(`${id} : ${op} couvert sans preuve`);
        for (const p of o.proofs) if (!/^tests\/(unit|integration)\/[\w./-]+\.test\.ts$/.test(p)) problems.push(`${id} : ${op} : preuve hors des tests Vitest (${p})`);
      }
    }
  }
  return problems;
}

/** Preuves à vérifier : chaque fichier cité doit contenir la marque de la case. */
export function requiredProofs(declarations: readonly FormatDeclaration[] = FORMAT_DECLARATIONS): { file: string; tag: string }[] {
  const out: { file: string; tag: string }[] = [];
  for (const d of declarations) {
    for (const op of FORMAT_OPERATIONS) {
      const o = d.operations[op];
      if (o?.state === 'covered') for (const file of o.proofs) out.push({ file, tag: proofTag(d.format, op) });
    }
  }
  return out;
}

const md = (s: string) => s.replace(/\|/g, '\\|');

function cellMarkdown(cell: MatrixCell): string {
  const label = cellLabel(cell);
  if (cell.state === 'covered') return `**${label}**${cell.target && cell.target > (cell.fidelity ?? 0) ? ` [cible F${cell.target}]` : ''}`;
  return label;
}

/** Texte complet de `docs/formats/MATRICE.md`. */
export function renderMatrixMarkdown(rows: MatrixRow[] = buildMatrix()): string {
  const lines: string[] = [];
  lines.push('# Matrice des formats — format × opération × fidélité');
  lines.push('');
  lines.push('<!-- Fichier GÉNÉRÉ par `tests/unit/formats-matrix.test.ts` à partir de `src/core/formats/**` : ne pas modifier à la main.');
  lines.push('     Régénération : `npm run formats:matrice` ; régénérée par qui intègre. -->');
  lines.push('');
  lines.push('Décisions R-02 et R-20 ; définitions : `docs/conception/FORMATS.md` §2. Opérations : I = importer, P = prévisualiser,');
  lines.push('G = générer, E = exporter. Fidélité : ' + ([1, 2, 3] as Fidelity[]).map((f) => `F${f} ${FIDELITY_LABELS[f]}`).join(', ') + '.');
  lines.push('');
  lines.push('États : **couvert Fn** = prouvé par les tests cités (fichiers exécutés par le test de la matrice ; la marque');
  lines.push('`formats:<format>:<opération>` figure dans le titre d’un test réellement passé) ;');
  lines.push('« partiel Fn » = seul le sous-ensemble indiqué est pris en charge ; les formats exclus restent visibles ;');
  lines.push('« non testé » = accepté par le code sans preuve ; « à faire » = cible de l’inventaire, rien de livré ;');
  lines.push('« non déclaré par son module » = le module responsable n’a pas encore publié ses déclarations (jamais « couvert ») ;');
  lines.push('« sans objet » = opération non attendue de ce module ; **couvert Fn avec convertisseur** = disponible seulement si un');
  lines.push('convertisseur facultatif (LibreOffice déjà installé) est présent sur le poste : la chaîne du produit est prouvée avec un');
  lines.push('convertisseur simulé et sans convertisseur (« à faire » affiché, rien d’écrit), la conversion réelle dépend du convertisseur.');
  lines.push('L’ouverture dans les applications Microsoft sous Windows n’est pas qualifiée ; les preuves de lecture ou de conversion LibreOffice sous Linux sont précisées par format ci-dessous.');
  for (const family of FORMAT_FAMILIES) {
    const familyRows = rows.filter((r) => r.format.family === family);
    if (familyRows.length === 0) continue;
    lines.push('');
    lines.push(`## ${FAMILY_LABELS[family]}`);
    lines.push('');
    lines.push('| Format | Extensions | Module (responsable) | I | P | G | E | Lot |');
    lines.push('|---|---|---|---|---|---|---|---|');
    for (const r of familyRows) {
      const mod = FORMAT_MODULES[r.module];
      const notes = r.first ? [r.format.note, r.format.technicalNote].filter(Boolean).join(' ; ') : '';
      const label = notes ? `${r.format.label} — ${notes}` : r.format.label;
      lines.push(
        `| ${md(label)} | ${r.format.extensions.map((e) => `\`${e}\``).join(', ')} | ${mod.label} (${mod.owner}) | ${FORMAT_OPERATIONS.map((op) => md(cellMarkdown(r.cells[op]))).join(' | ')} | ${r.format.lot} |`,
      );
    }
  }
  const covered = rows.filter((r) => FORMAT_OPERATIONS.some((op) => r.cells[op].state !== 'na' && r.cells[op].state !== 'todo' && r.cells[op].state !== 'undeclared'));
  if (covered.length) {
    lines.push('');
    lines.push('## Preuves et limites des formats déclarés');
    for (const r of covered) {
      lines.push('');
      lines.push(`### ${r.format.label} (${r.format.extensions.join(', ')}) — ${FORMAT_MODULES[r.module].label}`);
      lines.push('');
      for (const op of FORMAT_OPERATIONS) {
        const c = r.cells[op];
        if (c.state !== 'covered' && c.state !== 'partial' && c.state !== 'untested') continue;
        const proofs = c.proofs.length ? ` — preuves : ${c.proofs.map((p) => `\`${p}\``).join(', ')} (marque \`${proofTag(r.format.key, op)}\`)` : '';
        lines.push(`- ${OPERATION_LABELS[op]} : ${cellLabel(c)} — ${md(c.detail ?? '')}${proofs}`);
      }
      for (const l of r.limits) lines.push(`- Limite : ${l}`);
    }
  }
  lines.push('');
  return lines.join('\n');
}

/**
 * Extensions acceptées comme modèle par le module Documents, déduites des déclarations (import déclaré) : filtres
 * des boîtes de dialogue et contrôles de l'interface ; le module refuse de toute façon ce qu'aucun adaptateur ne lit.
 */
export function templateExtensions(declarations: readonly FormatDeclaration[] = FORMAT_DECLARATIONS, inventory: readonly InventoryFormat[] = FORMAT_INVENTORY): string[] {
  // Formats importés seulement par conversion (mission 4, FMT-5) : exclus (modèles des packs et des extensions toujours
  // dans un format lu nativement ; choix réversible, à revoir) ; voir `convertedTemplateExtensions`.
  return declarations
    .filter((d) => d.module === 'documents' && d.operations.import && d.operations.generate && !isConverted(d))
    .flatMap((d) => inventory.find((f) => f.key === d.format)?.extensions ?? []);
}

const isConverted = (d: FormatDeclaration) => d.operations.import?.state === 'covered' && d.operations.import.converter === true;

/** Extensions importées comme modèle **par conversion** (convertisseur facultatif du poste ; mission 4, FMT-5). */
export function convertedTemplateExtensions(declarations: readonly FormatDeclaration[] = FORMAT_DECLARATIONS, inventory: readonly InventoryFormat[] = FORMAT_INVENTORY): string[] {
  return declarations
    .filter((d) => d.module === 'documents' && d.operations.import && d.importAsTemplate === true && isConverted(d))
    .flatMap((d) => inventory.find((f) => f.key === d.format)?.extensions ?? []);
}
