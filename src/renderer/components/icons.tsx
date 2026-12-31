/**
 * Icônes de l'interface (chantier U ; décision Q-22 du propriétaire : « mettre des icones pour avoir quelque chose de
 * visuel en plus du texte mais ne pas surcharger le menu et les pages » ; bibliothèque `lucide-react`, Q-23, licence
 * ISC). **Seul fichier** qui importe `lucide-react`, par noms d'icônes (contrôle des frontières et contrôle après
 * regroupement) : toute icône employée est déclarée ici.
 *
 * Règles (R-42, `docs/ergonomie/CHARTE.md` §6) :
 * 1. une icône par entrée principale du menu ; aucune sur les sous-entrées (projets) ni dans les lignes de tableau ;
 * 2. dans les pages : au plus une dans le titre, et dans les états vides, bandeaux et messages d'état où elle double un
 *    mot ; aucune icône décorative sur chaque carte ou chaque bouton ;
 * 3. une seule famille, un seul trait (`STROKE`), deux tailles (`ICON_SIZE`), couleur du texte (`currentColor`) ; couleur
 *    d'état seulement quand l'icône double un mot d'état ;
 * 4. toujours `aria-hidden` : le texte reste le nom accessible ;
 * 5. toutes déclarées dans ce fichier ;
 * 6. un caractère (▸, ▾, ✓, ⌕…) ne sert jamais d'icône : il change de dessin d'un poste à l'autre.
 */
import {
  Heading,
  PanelRight,
  Pilcrow,
  Columns2,
  Square,
  SeparatorHorizontal,
  Milestone,
  Hash,
  Sigma,
  Archive,
  Calculator,
  ArchiveRestore,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bell,
  BookOpen,
  Bot,
  Briefcase,
  CalendarClock,
  CalendarDays,
  ChartColumn,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleCheck,
  CircleHelp,
  CircleX,
  ClipboardList,
  Clock,
  CloudLightning,
  CloudSun,
  Timer,
  Contact,
  DoorOpen,
  Download,
  Ellipsis,
  FileText,
  FileType,
  FolderKanban,
  FolderLock,
  FolderOpen,
  Gauge,
  Gavel,
  GripVertical,
  Hand,
  Handshake,
  History,
  Import,
  Inbox,
  Info,
  KeyRound,
  Keyboard,
  ListIndentDecrease,
  ListIndentIncrease,
  LayoutDashboard,
  LayoutTemplate,
  ListChecks,
  ListOrdered,
  Lock,
  Map as MapIcon,
  Menu,
  MessageSquare,
  MessagesSquare,
  Network,
  NotebookPen,
  Mic,
  Package,
  Table,
  Presentation,
  Mail,
  PencilRuler,
  Palette,
  Image,
  Paperclip,
  Pause,
  PiggyBank,
  Plug,
  Puzzle,
  Redo2,
  RefreshCw,
  Rocket,
  Scale,
  Search,
  Server,
  Settings,
  Share2,
  ShieldAlert,
  Sparkles,
  SquareCheck,
  SquareKanban,
  Shapes,
  Star,
  StickyNote,
  Sun,
  Tag,
  Target,
  TextAlignStart,
  TriangleAlert,
  Undo2,
  UserPlus,
  Users,
  Wallet,
  Waypoints,
  Workflow,
  X,
  type LucideIcon,
} from 'lucide-react';

/** Deux tailles seulement : `sm` (menu, bandeaux, notifications) et `md` (états vides, titres). */
export const ICON_SIZE = { sm: 16, md: 20 } as const;
/** Un seul trait pour toute l'interface. */
export const STROKE = 1.75;

/** Icône des entrées principales du menu, par clé de rubrique (clés du cadre et rubriques des modules). */
const MENU_ICONS: Record<string, LucideIcon> = {
  'shell:my-work': ListChecks,
  'shell:projects': FolderKanban,
  'shell:meetings': CalendarDays,
  'shell:help': CircleHelp,
  portfolio: Briefcase,
  'portfolio-roadmap': MapIcon,
  'portfolio-releases': Rocket,
  'portfolio-workload': Gauge,
  'portfolio-budget': CalendarRange,
  'portfolio-dependencies': Waypoints,
  'portfolio-priorities': ListOrdered,
  'portfolio-programs': Target,
  'portfolio-selection': PiggyBank,
  'portfolio-arbitrations': Gavel,
  'all-tasks': SquareKanban,
  // Audit du 2026-12-11 (FUN-02) : rubrique « Demandes ».
  requests: Inbox,
  reports: ChartColumn,
  decisions: Scale,
  'all-risks': TriangleAlert,
  suppliers: Handshake,
  bookings: DoorOpen,
  imports: Import,
  connectors: Plug,
  'studio-home': PencilRuler,
  studio: Workflow,
  'creer:docx': FileText,
  'creer:xlsx': Table,
  'creer:pptx': Presentation,
  'creer:message': Mail,
  'creer:project': FolderKanban,
  'creer:task': ListChecks,
  'creer:page': NotebookPen,
  'creer:report': ChartColumn,
  'creer:survey': ClipboardList,
  'creer:abacus': Calculator,
  'creer:method': Workflow,
  'creer:form': ClipboardList,
  'creer:diagram': Shapes,
  'creer:mindmap': Network,
  'creer:procedure': Waypoints,
  'creer:whiteboard': StickyNote,
  'diagram-templates': Shapes,
  charter: Palette,
  'creer:project-template': FolderKanban,
  'creer:from-project': FolderKanban,
  'creer:from-method': Workflow,
  'creer:describe': Sparkles,
  'project-templates': FolderKanban,
  'work-templates': LayoutTemplate,
  packs: Package,
  extensions: Puzzle,
  providers: Bot,
  'lecture-ia': BookOpen,
  'assistant-ia': Sparkles,
  recordings: Mic,
  documents: FileText,
  'documents-formats': FileType,
  'team-setup': UserPlus,
  access: Users,
  sync: RefreshCw,
  hosting: Server,
  journal: History,
  // FDP-09 (D-469) : « Durées de conservation ».
  conservation: CalendarClock,
  backup: ArchiveRestore,
  // D-375 : rubriques qui avaient le repli neutre (un rond vide dans le menu, lu comme un oubli).
  people: Contact,
  team: Users,
  'documents-folder': FolderOpen,
  sharing: Share2,
  'disques-montes': FolderLock,
  workdays: CalendarClock,
  'quick-add': Keyboard,
  apparence: Palette,
  vault: KeyRound,
  updates: Download,
  // DSA-19 : espaces du menu du projet (`ProjectSpace`).
  // Frise : parties de l'application, dans la barre de gauche.
  'partie:journee': ListChecks,
  'partie:portefeuille': Briefcase,
  'partie:projet': FolderKanban,
  'partie:rappels': Bell,
  'partie:studio': Workflow,
  'partie:parametres': Settings,
  'projet:tableau': LayoutDashboard,
  'projet:taches': ClipboardList,
  'projet:planning': CalendarRange,
  'projet:risques': ShieldAlert,
  'projet:reunions': MessagesSquare,
  'projet:budget': Wallet,
  'projet:documents': FileText,
  'projet:fiche': Info,
};

/** Rubrique d'un module sans icône déclarée : repère neutre (une icône par entrée principale, règle 1). */
const MENU_FALLBACK: LucideIcon = Circle;

/** Icônes d'état : elles doublent toujours un mot (règle 2). */
const STATE_ICONS = {
  info: Info,
  success: CircleCheck,
  warning: TriangleAlert,
  error: CircleX,
} satisfies Record<string, LucideIcon>;

export type StateIcon = keyof typeof STATE_ICONS;

function render(Glyph: LucideIcon, size: keyof typeof ICON_SIZE, className: string) {
  return <Glyph size={ICON_SIZE[size]} strokeWidth={STROKE} aria-hidden="true" focusable="false" className={className} />;
}

/** Icône d'une entrée principale du menu (couleur du texte de l'entrée). */
export function MenuIcon({ entryKey }: { entryKey: string }) {
  return render(MENU_ICONS[entryKey] ?? MENU_FALLBACK, 'sm', 'icon icon-menu');
}

/** Vrai si la rubrique a une icône déclarée (essais). */
export const hasMenuIcon = (entryKey: string): boolean => entryKey in MENU_ICONS;

/** Icône d'état : bandeau, notification, état vide ; toujours à côté du mot qu'elle double. */
export function StatusIcon({ kind, size = 'sm' }: { kind: StateIcon; size?: keyof typeof ICON_SIZE }) {
  return render(STATE_ICONS[kind], size, `icon icon-${kind}`);
}

/** Signes : un geste (déplier, trier, chercher) ou un résultat ; remplacent les caractères ▸ ▾ ✓ ⌕ (règle 6). */
const SIGNS = {
  open: ChevronDown,
  closed: ChevronRight,
  up: ArrowUp,
  down: ArrowDown,
  indent: ListIndentIncrease,
  outdent: ListIndentDecrease,
  yes: Check,
  no: X,
  warning: TriangleAlert,
  search: Search,
  star: Star,
  starred: Star,
  recording: Circle,
  paused: Pause,
  menu: Menu,
  undo: Undo2,
  redo: Redo2,
  blocked: Hand,
  late: Clock,
  person: UserPlus,
  more: Ellipsis,
  description: TextAlignStart,
  cases: SquareCheck,
  comments: MessageSquare,
  files: Paperclip,
  image: Image,
  labels: Tag,
  archive: Archive,
  grip: GripVertical,
  folder: FolderOpen,
  lock: Lock,
  timer: Timer,
  bell: Bell,
  back: ChevronLeft,
  previous: ArrowLeft,
  next: ArrowRight,
  aside: PanelRight,
  beside: Columns2,
  centered: Square,
  'block-title': Heading,
  'block-text': Pilcrow,
  'block-table': Table,
  'block-columns': Columns2,
  'block-callout': Square,
  'block-chart': ChartColumn,
  'block-break': SeparatorHorizontal,
  'block-timeline': Milestone,
  'block-shape': Shapes,
  'block-figure': Hash,
  'block-sum': Sigma,
  'block-color': Palette,
  'weather-good': Sun,
  'weather-watch': CloudSun,
  'weather-bad': CloudLightning,
} satisfies Record<string, LucideIcon>;

/** Signe à côté d'un texte qui dit la même chose, ou d'un bouton dont l'état est annoncé (`aria-expanded`, `aria-sort`). */
export function Sign({ kind }: { kind: keyof typeof SIGNS }) {
  return render(SIGNS[kind], 'sm', `icon sign sign-${kind}`);
}

/** Résultat d'un contrôle dans une liste : le signe se voit, le mot se lit. */
export function CheckSign({ ok }: { ok: boolean }) {
  return (
    <>
      <Sign kind={ok ? 'yes' : 'no'} />
      <span className="sr-only">{ok ? 'Réussi : ' : 'Échec : '}</span>
    </>
  );
}
