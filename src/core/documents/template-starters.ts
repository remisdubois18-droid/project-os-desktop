/**
 * Points de départ d'un modèle créé dans Project OS (D-622, D-623) : des formes neutres, jamais une règle propre à une organisation.
 * Les données employées existent dans toute méthode ; une liste n'est posée que si le modèle est déjà rattaché. Logique pure.
 */
import type { Binding, SourceCatalog } from '../contracts/api/documents';
import type { NativeEditBlock } from '../contracts/api/documents-native';
import type { CreatedFormat, SheetCellDesign, SheetDesign, TemplateDesign } from '../contracts/api/documents-template-editor';
import { PAGE_STARTERS } from './page-docx';
import { PHASES_LIST } from './sources';
import { DEFAULT_ACCENT } from './template-design';
import { insertList, insertScalar, type ListChoice } from './template-slots';

type Lists = Pick<SourceCatalog, 'lists'>;

export interface TemplateStarter {
  key: string;
  label: string;
  /** Ce que le modèle contient au départ, en une phrase. */
  hint: string;
}

export interface StarterContent {
  blocks?: NativeEditBlock[];
  design?: TemplateDesign;
  bindings: Binding[];
}

const EMPTY_HINT = { docx: 'Un titre, puis une page blanche.', xlsx: 'Une feuille vide.', pptx: 'Une diapositive de titre.' } as const;

export const TEMPLATE_STARTERS: Readonly<Record<CreatedFormat, readonly TemplateStarter[]>> = {
  docx: [
    { key: 'vide', label: 'Page vide', hint: EMPTY_HINT.docx },
    { key: 'fiche', label: 'Fiche du projet', hint: 'Nom, code, description et chiffres du projet, déjà reliés.' },
    ...PAGE_STARTERS.filter((s) => s.key !== 'vide').map(({ key, label, hint }) => ({ key, label, hint })),
  ],
  xlsx: [
    { key: 'vide', label: 'Classeur vide', hint: EMPTY_HINT.xlsx },
    { key: 'suivi', label: 'Tableau de suivi', hint: 'Un titre, la date, puis un tableau rempli depuis le projet.' },
    { key: 'grille', label: 'Grille à remplir', hint: 'Un tableau à colonnes, à compléter dans Excel.' },
  ],
  pptx: [
    { key: 'vide', label: 'Présentation vide', hint: EMPTY_HINT.pptx },
    { key: 'avancement', label: 'Point d’avancement', hint: 'Titre, chiffres du projet, étapes et points à retenir.' },
    { key: 'decision', label: 'Demande de décision', hint: 'Contexte, solutions possibles, décision attendue.' },
  ],
};

/** Données présentes dans toute méthode. */
const COMMON = {
  project: { source: 'project.name', label: 'Projet — Nom' },
  code: { source: 'project.code', label: 'Projet — Code' },
  description: { source: 'project.description', label: 'Projet — Description' },
  date: { source: 'generation.date', label: 'Date de génération' },
  author: { source: 'generation.author', label: 'Auteur de la génération' },
  open: { source: 'stats.open', label: 'Nombre d’éléments — Ouverts' },
  done: { source: 'stats.done', label: 'Nombre d’éléments — Terminés' },
  overdue: { source: 'stats.overdue', label: 'Nombre d’éléments — En retard' },
} as const;

/** Étapes du projet si la méthode en a, sinon sa première liste. */
export function firstList(catalog: Lists | null): ListChoice | null {
  const l = catalog?.lists.find((x) => x.typeKey === PHASES_LIST) ?? catalog?.lists.find((x) => !x.typeKey.startsWith('@'));
  return l ? { typeKey: l.typeKey, label: l.label, filter: 'all', columns: l.columns.slice(0, 5) } : null;
}

class Writer {
  bindings: Binding[] = [];
  readonly value = (k: keyof typeof COMMON): string => {
    const r = insertScalar(this.bindings, new Set(), COMMON[k]);
    this.bindings = r.bindings;
    return r.text;
  };
  readonly list = (choice: ListChoice | null): { label: string; header: string[]; row: string[] } | null => {
    if (!choice) return null;
    const r = insertList(this.bindings, new Set(), choice);
    this.bindings = r.bindings;
    return { label: choice.label, header: r.header, row: r.row };
  };
}

const text = (t = ''): NativeEditBlock => ({ kind: 'text', text: t });
const h = (t: string): NativeEditBlock => ({ kind: 'heading', text: t, level: 1 });
const field = (label: string, t: string): NativeEditBlock => ({ kind: 'field', label, text: t });
const line = (look: SheetCellDesign['look'], cells: readonly string[]): SheetCellDesign[] => cells.map((t) => ({ text: t, ...(look ? { look } : {}) }));

function word(key: string, name: string, w: Writer, catalog: Lists | null): NativeEditBlock[] {
  if (key === 'fiche') {
    const blocks: NativeEditBlock[] = [{ kind: 'title', text: name }, field('Projet', w.value('project')), field('Code', w.value('code')), field('Date', w.value('date')), h('Description'), text(w.value('description')), h('Avancement'), field('Éléments ouverts', w.value('open')), field('Éléments terminés', w.value('done')), field('Éléments en retard', w.value('overdue'))];
    const l = w.list(firstList(catalog));
    return l ? [...blocks, h(l.label), { kind: 'table', columns: l.header, rows: [{ cells: l.row }] }, text()] : [...blocks, text()];
  }
  return [{ kind: 'title', text: name }, ...(PAGE_STARTERS.find((s) => s.key === key) ?? PAGE_STARTERS[0]!).blocks];
}

function sheet(key: string, name: string, w: Writer, catalog: Lists | null): SheetDesign {
  const widths = [28, 28, 18, 18, 18];
  if (key === 'suivi') {
    const top = [line('title', [name]), line(undefined, ['Projet', w.value('project')]), line(undefined, ['Date', w.value('date')]), []];
    const l = w.list(firstList(catalog));
    return { name: 'Suivi', widths: l ? l.header.map((_, i) => widths[i] ?? 18) : widths, rows: [...top, ...(l ? [line('header', l.header), line('cell', l.row)] : [line('header', ['Sujet', 'Responsable', 'Échéance', 'État', 'Remarque'])])] };
  }
  if (key === 'grille') return { name: 'Grille', widths, rows: [line('title', [name]), [], line('header', ['Critère', 'Observation', 'Note', 'À faire', 'Pour le']), ...Array.from({ length: 6 }, () => line('cell', ['', '', '', '', '']))] };
  return { name: 'Feuille 1', widths, rows: [line('title', [name]), [], line(undefined, ['', '', '', '', '']), line(undefined, ['', '', '', '', ''])] };
}

function deck(key: string, name: string, w: Writer, catalog: Lists | null): Extract<TemplateDesign, { kind: 'pptx' }>['slides'] {
  const cover = { kind: 'title' as const, title: name, subtitle: key === 'vide' ? '' : `${w.value('project')}, ${w.value('date')}` };
  if (key === 'avancement') {
    const figures = { kind: 'table' as const, title: 'Où en est le projet', columns: ['Ouverts', 'Terminés', 'En retard'], rows: [[w.value('open'), w.value('done'), w.value('overdue')]] };
    const l = w.list(firstList(catalog));
    return [cover, figures, ...(l ? [{ kind: 'table' as const, title: l.label, columns: l.header, rows: [l.row] }] : []), { kind: 'bullets', title: 'À retenir', items: ['Ce qui avance bien', 'Ce qui demande votre attention', 'Prochaines étapes'] }];
  }
  if (key === 'decision') {
    return [cover, { kind: 'bullets', title: 'Contexte', items: ['Ce qui se passe', 'Pourquoi décider maintenant'] }, { kind: 'table', title: 'Solutions possibles', columns: ['Solution', 'Avantages', 'Limites', 'Coût'], rows: [['', '', '', ''], ['', '', '', '']] }, { kind: 'bullets', title: 'Décision attendue', items: ['Ce que nous proposons', 'Ce qui se passe ensuite'] }];
  }
  return [cover];
}

/** Contenu de départ d'un modèle nommé `name` ; `catalog` : données de la méthode choisie, si elle l'est. */
export function starterContent(format: CreatedFormat, key: string, name: string, catalog: Lists | null): StarterContent {
  const w = new Writer();
  if (format === 'docx') {
    const blocks = word(key, name, w, catalog);
    return { blocks, bindings: w.bindings };
  }
  const design: TemplateDesign = format === 'xlsx' ? { kind: 'xlsx', accent: DEFAULT_ACCENT, sheets: [sheet(key, name, w, catalog)] } : { kind: 'pptx', accent: DEFAULT_ACCENT, slides: deck(key, name, w, catalog) };
  return { design, bindings: w.bindings };
}
