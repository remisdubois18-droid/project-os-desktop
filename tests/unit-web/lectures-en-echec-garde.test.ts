/**
 * Garde des lectures d'écran (reste de RCI-03, audit du 21/12/2026) : une lecture en échec est dite par son écran, ou par l'encart
 * commun « Une partie de cet écran n'a pas pu être chargée ». `useQuery` signale seul tout échec que personne ne consulte ; cet essai
 * refuse les deux façons de le faire taire :
 *  1. l'avaler dans la fonction de lecture (`.catch(() => [])`, `try … catch` sans relance) ;
 *  2. consulter `error` ou `status` sans rien montrer (`ready: q.error !== null`) : `failed` sert à cela.
 * Hors de portée, à la relecture : un `throw` sous condition, une méthode d'objet, une phrase « Aucun… » écrite avec `!q.error`.
 * Les exceptions sont nommées, avec leur raison ; une exception devenue inutile rougit aussi.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { parseSync } from 'vite';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '../../src/renderer');

/** Échec avalé par la fonction de lecture, mais dit par l'écran (ou qui n'est pas un échec). Clé : fichier#fonction de lecture, ou #variable. */
const SWALLOWED: Readonly<Record<string, string>> = {
  'api/me.ts#currentPerson': 'personne non lue : « Mon travail » s’affiche alors en entier, étapes de déroulé comprises ; les rappels suivent leur règle commune (D-643)',
  'features/all-risks/data.ts#useQuery': 'projets non lus nommés et comptés en haut de la page',
  'features/all-tasks/data.ts#q': 'projets non lus nommés et comptés en haut de la page',
  'features/suppliers/data.ts#useQuery': 'projets non lus nommés et comptés en haut de la page',
  'features/communications/data.ts#loadChosenPoint': 'point disparu ou illisible : « introuvable » est dit, jamais un autre point à sa place',
  'features/complements/LevelingTab.tsx#loadLevelDays': 'jours non lus : aucun lissage proposé, la raison est dite',
  'features/documents/TemplatePreview.tsx#useQuery': 'projets non lus comptés et dits sous la liste des réunions',
  'features/documents/opened-documents.ts#useQuery': '« ouvert par » est un avis, relu toutes les quinze secondes : rien n’est montré plutôt qu’une erreur',
  'features/history/JournalPage.tsx#loadProjectMethods': 'méthode retirée de l’espace : libellés généraux, la liste des projets n’est pas avalée',
  'features/meetings/AllMeetingsPage.tsx#loadAllMeetings': 'projets non lus comptés et dits dans la page',
  'features/projects/ClosurePanel.tsx#expected': 'demande de décision : la méthode seule, comme le dit le texte à copier',
  'features/projects/DecisionRequestDialog.tsx#readDecisionDocuments': 'pièce illisible citée comme telle dans la demande',
  'features/projects/ExpectedDocuments.tsx#readEvidenceFacts': 'pièce sans fait : la preuve est dite « non vérifiable »',
  'features/projects/views/automation-run.ts#dueDaysFrom': 'calcul, pas une lecture : jours refusés, l’échéance n’est pas posée et la phrase le dit',
  'features/projects/views/team-others.ts#readOtherTasks': 'projets non lus comptés et dits au-dessus du plan de l’équipe',
  'features/projects/views/use-automations.ts#loadDueDays': 'jours non lus : l’échéance n’est pas posée, la phrase le dit',
  'features/projects/views/use-current-person.ts#loadScreenScope': 'liste des personnes non lue : le nom du profil, règle D-319',
  'features/projects/views/use-current-person.ts#readScreenScope': 'même lecture que `useCurrentPerson`, qui dit l’échec sur le même écran',
  'features/projects/views/use-plan-days.ts#loadPlanDays': 'jours non lus : « les barres ne sont pas hachurées » est dit',
  'features/projects/views/use-plan-days.ts#loadTeamCalendar': 'jours non lus : les écarts restent en jours du calendrier, et c’est dit',
  'features/providers/FormulaByAssistant.tsx#readFormulaRuns': 'envois illisibles : dit à la place du tableau',
  'features/raid/raid-data.ts#loadReviewCalendar': 'jours non lus : dit par la note des revues',
  'features/reports/diffuse-steps.ts#readCarriers': 'porteur non relu : « non repris », et la fenêtre de diffusion le dit',
  'features/projects/recent-projects.ts#readRecentNavs': 'raccourcis vers les derniers projets : sans eux, la recherche dit de nommer un projet, comme avant',
  'shell/menu/project-favorites.ts#useQuery': 'favori d’un projet illisible : il ne se montre pas, les autres restent ; ouvrir ce projet dit l’échec (D-1417)',
  'shell/looks.ts#getLook': 'choix gardé sur ce poste, pas une lecture de l’espace : stockage refusé, la présentation de départ sert',
  'features/my-work/data.ts#loadProject': 'données non lues comptées et dites en tête de « Mon travail »',
  'features/projects/ExpectedDocuments.tsx#readSectionsToWrite': 'nombre de sections, simple repère : un fichier Word que l’éditeur ne sait pas lire n’en a pas',
  'features/projects/ItemEditor.tsx#syncs': 'connexion d’un autre poste (`absentHere`) seulement ; toute autre erreur est levée',
  'features/sharing/RelayBanner.tsx#q': 'dates portées non lues : dit à leur place',
  'features/timesheets/TimesheetTab.tsx#q': 'jours de travail non lus : dit au-dessus de la feuille',
  'features/timesheets/replan.ts#loadReplan': 'charge non lue : « reste non lu » dit sur la ligne',
  'features/timesheets/week-all.ts#loadWeekAll': 'projets et jours de travail non lus : dits au-dessus de la grille',
  'features/studio-home/StudioHomePage.tsx#read': 'sorte de modèle illisible : l’erreur est dite au-dessus de la liste, les autres sortes restent montrées',
  'features/studio/MethodProjects.tsx#checks': 'projet non examiné : il est nommé dans la fenêtre avec la raison, et ne peut pas être passé',
  'shell/WorkspaceLayout.tsx#useQuery': 'protection non lue : le bouton « Verrouiller » n’est pas proposé, et « Protection et mots de passe » dit la raison (D-888)',
};
/** `error` consulté sans être montré sur place. Clé : fichier#variable. */
const SILENT: Readonly<Record<string, string>> = {
  'features/documents/opened-documents.ts#{…}': 'même avis : la lecture ne peut pas échouer, elle rend une liste vide',
};

interface Node {
  type: string;
  start: number;
  end: number;
  [key: string]: unknown;
}
const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && typeof (v as Node).type === 'string';
const isFunction = (n: Node): boolean => /Function/.test(n.type);
const nameOf = (v: unknown): string | null => (isNode(v) && v.type === 'Identifier' ? (v.name as string) : null);
function children(n: Node): Node[] {
  return Object.entries(n).flatMap(([k, v]) => (k === 'typeAnnotation' || k === 'typeArguments' ? [] : Array.isArray(v) ? v.filter(isNode) : isNode(v) ? [v] : []));
}
function walk(n: Node, visit: (n: Node, above: readonly Node[]) => void, above: readonly Node[] = []): void {
  visit(n, above);
  const next = [...above, n];
  for (const c of children(n)) walk(c, visit, next);
}
function some(n: Node, test: (n: Node) => boolean): boolean {
  return test(n) || children(n).some((c) => some(c, test));
}

/** Échec avalé : `.catch(…)`, `.then(ok, ko)` ou `try … catch`, sans rien relancer. */
function swallows(n: Node): boolean {
  if (n.type === 'TryStatement') return isNode(n.handler) && !some(n.handler, (x) => x.type === 'ThrowStatement');
  if (n.type !== 'CallExpression' || !isNode(n.callee) || n.callee.type !== 'MemberExpression') return false;
  const method = nameOf(n.callee.property);
  const handler = (n.arguments as Node[])[method === 'catch' ? 0 : 1];
  if (method !== 'catch' && !(method === 'then' && handler)) return false;
  return !handler || !some(handler, (x) => x.type === 'ThrowStatement');
}

interface Source {
  file: string;
  text: string;
  program: Node;
}
function parse(file: string, text: string): Source {
  const { program, errors } = parseSync(file, text);
  if (errors.length > 0) throw new Error(`${file} illisible : ${errors[0]!.message}`);
  return { file, text, program: program as unknown as Node };
}

/** Fonctions nommées de premier niveau : une fonction de lecture passée ou appelée dans `useQuery` est cherchée ici. */
function topFunctions(s: Source): Map<string, Node> {
  const out = new Map<string, Node>();
  for (const st of s.program.body as Node[]) {
    const d = st.type === 'ExportNamedDeclaration' && isNode(st.declaration) ? st.declaration : st;
    if (d.type === 'FunctionDeclaration') out.set(nameOf(d.id)!, d);
    if (d.type === 'VariableDeclaration') for (const v of d.declarations as Node[]) if (nameOf(v.id) && isNode(v.init) && isFunction(v.init)) out.set(nameOf(v.id)!, v.init);
  }
  return out;
}
/** Noms importés d'un autre fichier du rendu : nom local → [fichier, nom exporté]. */
function imports(s: Source, files: ReadonlyMap<string, Source>): Map<string, [Source, string]> {
  const out = new Map<string, [Source, string]>();
  for (const st of s.program.body as Node[]) {
    if (st.type !== 'ImportDeclaration' || !isNode(st.source)) continue;
    const from = st.source.value as string;
    if (!from.startsWith('.')) continue;
    const base = posix.join('/', s.file, '..', from).slice(1);
    const target = files.get(`${base}.ts`) ?? files.get(`${base}.tsx`);
    if (target) for (const sp of st.specifiers as Node[]) if (sp.type === 'ImportSpecifier') out.set(nameOf(sp.local)!, [target, nameOf(sp.imported)!]);
  }
  return out;
}

/** L'échec est montré : dans du JSX, transmis sous le nom d'une erreur, ou il décide d'un affichage. */
function displayed(use: Node, above: readonly Node[], fn: Node, depth = 0): boolean {
  let below = use;
  for (let i = above.length - 1; i >= 0; i--) {
    const p = above[i]!;
    if (p.type === 'JSXExpressionContainer' || p.type === 'JSXSpreadAttribute' || p.type === 'ThrowStatement') return true;
    if (p.type === 'CallExpression' && (p.arguments as Node[]).includes(below)) return true;
    if (p.type === 'Property' && p.value === below && /error|fail|problem|unread|status/i.test(nameOf(p.key) ?? '')) return true;
    if (p.type === 'IfStatement' && p.test === below) return isNode(p.consequent) && some(p.consequent, (x) => x.type.startsWith('JSX'));
    if (p.type === 'ConditionalExpression' && [p.consequent, p.alternate].some((x) => isNode(x) && some(x, (y) => y.type.startsWith('JSX')))) return true;
    if (p.type === 'VariableDeclarator') {
      const name = nameOf(p.id);
      if (!name || depth > 3) return true;
      let shown = false;
      walk(fn, (n, a) => {
        if (n.type === 'Identifier' && n.name === name && n !== p.id && !(a.at(-1)?.type === 'MemberExpression' && a.at(-1)!.property === n)) shown ||= displayed(n, a, fn, depth + 1);
      });
      return shown;
    }
    if (isFunction(p) && p === fn) return false;
    below = p;
  }
  return false;
}

export interface Findings {
  reads: number;
  swallowed: Set<string>;
  silent: Set<string>;
}
export function audit(sources: readonly Source[]): Findings {
  const files = new Map(sources.map((s) => [s.file, s]));
  const found: Findings = { reads: 0, swallowed: new Set(), silent: new Set() };
  const seen = new Set<Node>();
  /** Suit les fonctions de lecture appelées, d'un fichier à l'autre (deux sauts : au-delà, ce sont des aides générales). */
  const follow = (s: Source, body: Node, label: string, hops: number): void => {
    if (seen.has(body)) return;
    seen.add(body);
    if (some(body, swallows)) found.swallowed.add(`${s.file}#${label}`);
    if (hops === 0) return;
    const own = topFunctions(s);
    const from = imports(s, files);
    walk(body, (n, a) => {
      const name = nameOf(n);
      if (!name || a.at(-1)?.type === 'Property' || (a.at(-1)?.type === 'MemberExpression' && a.at(-1)!.property === n)) return;
      if (own.has(name)) follow(s, own.get(name)!, name, hops - 1);
      const [target, exported] = from.get(name) ?? [];
      const fn = target && topFunctions(target).get(exported!);
      if (fn) follow(target, fn, exported!, hops - 1);
    });
  };
  for (const s of sources) {
    if (!s.text.includes('useQuery')) continue;
    walk(s.program, (n, above) => {
      if (n.type !== 'CallExpression' || nameOf(n.callee) !== 'useQuery') return;
      found.reads++;
      const variable = [...above].reverse().find((a) => !a.type.startsWith('TS'));
      const fn = above.findLast(isFunction);
      const name = variable?.type === 'VariableDeclarator' ? nameOf(variable.id) : null;
      // `const { data, error } = useQuery(…)` : l'usage de l'erreur ne se suivrait plus ; garder la lecture entière.
      if (variable?.type === 'VariableDeclarator' && isNode(variable.id) && variable.id.type === 'ObjectPattern') found.silent.add(`${s.file}#{…}`);
      follow(s, (n.arguments as Node[])[0]!, name ?? 'useQuery', 2);
      if (!name || !fn) return;
      let uses = 0;
      let shown = false;
      walk(fn, (m, a) => {
        if (m.type !== 'MemberExpression' || nameOf(m.object) !== name || !/^(error|status)$/.test(nameOf(m.property) ?? '')) return;
        uses++;
        shown ||= displayed(m, a, fn);
      });
      if (uses > 0 && !shown) found.silent.add(`${s.file}#${name}`);
    });
  }
  return found;
}

const sources = (readdirSync(ROOT, { recursive: true }) as string[])
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => /\.tsx?$/.test(f) && f !== 'api/hooks.ts')
  .sort()
  .map((f) => parse(f, readFileSync(join(ROOT, f), 'utf8')));

describe('lectures d’écran : jamais un échec tu', () => {
  const found = audit(sources);

  it('toutes les lectures passent par `useQuery`, relevées ici', () => {
    expect(found.reads).toBeGreaterThan(400);
  });
  it('aucune fonction de lecture n’avale son échec, hors exceptions nommées', () => {
    expect([...found.swallowed].sort()).toEqual(Object.keys(SWALLOWED).sort());
  });
  it('aucun écran ne consulte `error` sans rien montrer (utiliser `failed`)', () => {
    expect([...found.silent].sort()).toEqual(Object.keys(SILENT).sort());
  });
});

describe('la garde rougit sur une lecture nouvelle qui se tait', () => {
  const check = (text: string, helper = '') => {
    const f = audit([parse('features/x/X.tsx', text), parse('features/x/data.ts', helper)]);
    return [...f.swallowed, ...f.silent];
  };
  const screen = (body: string) => `import { loadList } from './data';\nexport function X() { ${body} }`;

  it('échec avalé sur place, dans une fonction du fichier, ou dans un autre fichier', () => {
    expect(check(screen(`const q = useQuery(() => call('a.b').catch(() => []), []); return <p>{q.data}</p>;`))).toEqual(['features/x/X.tsx#q']);
    expect(check(screen(`const q = useQuery(async () => { try { return await call('a.b'); } catch { return null; } }, []); return <p>{q.data}</p>;`))).toEqual(['features/x/X.tsx#q']);
    expect(check(screen(`const q = useQuery(loadList, []); return <p>{q.data}</p>;`), `export async function loadList() { return call('a.b').then((x) => x, () => []); }`)).toEqual(['features/x/data.ts#loadList']);
  });
  it('erreur consultée sans rien montrer', () => {
    expect(check(screen(`const q = useQuery(() => call('a.b'), []); const ready = q.data || q.error !== null; return ready ? <p>{q.data}</p> : null;`))).toEqual([]);
    expect(check(screen(`const q = useQuery(() => call('a.b'), []); return { ready: q.error !== null };`))).toEqual(['features/x/X.tsx#q']);
    expect(check(screen(`const q = useQuery(() => call('a.b'), []); if (q.error) return null; return <p>{q.data}</p>;`))).toEqual(['features/x/X.tsx#q']);
  });
  it('lecture nommée autrement, et résultat éclaté en morceaux', () => {
    expect(check(`import { getList } from './data';\nexport function X() { const q = useQuery(() => getList(), []); return <p>{q.data}</p>; }`, `export const getList = () => call('a.b').catch(() => []);`)).toEqual(['features/x/data.ts#getList']);
    expect(check(screen(`const { data, error } = useQuery(() => call('a.b'), []); if (error) return null; return <p>{data}</p>;`))).toEqual(['features/x/X.tsx#{…}']);
  });
  it('échec montré par l’écran, laissé à l’encart, ou relancé : accepté', () => {
    expect(check(screen(`const q = useQuery(() => call('a.b'), []); return <><ErrorBanner error={q.error} />{q.data}</>;`))).toEqual([]);
    expect(check(screen(`const q = useQuery(() => call('a.b'), []); return q.failed ? null : <p>{q.data}</p>;`))).toEqual([]);
    expect(check(screen(`const q = useQuery(() => call('a.b').catch((e) => { throw toApiError(e); }), []); return <p>{q.data}</p>;`))).toEqual([]);
  });
});
