/**
 * D-1446 : une sous-question qui relit toute une table pour chaque ligne de la question passe inaperçue sur un petit espace, et fige l'application sur un
 * gros (VIT-25 et VIT-27 de l'audit du 31/12 : trois minutes à 33 000 éléments). Cet essai demande à la base le plan de lecture de chaque question écrite
 * dans le code, sur un espace neuf, et refuse cette forme.
 *
 * Une question refusée ici se corrige de l'une de ces façons : citer dans la sous-question toutes les colonnes de tête d'un index (`project_id` avant
 * `parent_id`), ou lire l'autre table une seule fois (`NOT IN (SELECT …)` sur une colonne jamais vide).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { parseSync } from 'vite';
import { testEnv, type TestEnv } from '../helpers/backend';

/** Question gardée telle quelle : son début, et pourquoi elle reste courte. */
const GARDEES: { debut: string; pourquoi: string }[] = [
  { debut: 'SELECT i.id, i.type_key, i.state FROM automation_due_occurrences o', pourquoi: 'une seule échéance d’une seule série' },
  { debut: 'SELECT folder_id, folder, real_folder FROM project_copy_folders c', pourquoi: 'quelques dossiers par projet' },
  { debut: 'DELETE FROM project_files_aside AS f', pourquoi: 'un fichier par import, quelques dizaines par espace' },
  { debut: 'SELECT i.id, i.ref, i.title, i.type_key, i.state, i.project_id, MAX(r.at) AS at FROM form_receipts r', pourquoi: 'VIT-25, corrigé par le chantier des données : ligne à retirer une fois réuni' },
];

interface Node {
  type: string;
  start: number;
  [cle: string]: unknown;
}
interface Question {
  ou: string;
  sql: string;
}

const DEBUT = /^\s*(SELECT|WITH|DELETE|UPDATE|INSERT|REPLACE)\s/;
const enfants = (n: Node): Node[] => Object.values(n).flatMap((v) => (Array.isArray(v) ? v : [v])).filter((v): v is Node => v !== null && typeof v === 'object' && typeof (v as Node).type === 'string');

/** Questions écrites en entier dans un fichier ; celles qui se composent à la volée (nom de table reçu…) ne se lisent pas ici. */
function questionsDe(ou: string, source: string): Question[] {
  const { program, errors } = parseSync(ou, source);
  if (errors.length) throw new Error(`${ou} illisible : ${errors[0]!.message}`);
  const constantes = new Map<string, Node>();
  const parcourt = (n: Node, voir: (n: Node) => boolean): void => {
    if (voir(n)) for (const e of enfants(n)) parcourt(e, voir);
  };
  const racine = program as unknown as Node;
  parcourt(racine, (n) => {
    const nom = n.id as Node | undefined;
    if (n.type === 'VariableDeclarator' && nom?.type === 'Identifier' && n.init) constantes.set(nom.name as string, n.init as Node);
    return true;
  });
  const texte = (n: Node, fond = 0): string | null => {
    if (fond > 6) return null;
    if (n.type === 'Literal') return typeof n.value === 'string' ? n.value : null;
    if (n.type === 'TemplateLiteral') {
      const trous = (n.expressions as Node[]).map((e) => texte(e, fond + 1));
      return trous.includes(null) ? null : (n.quasis as { value: { cooked: string } }[]).map((q, i) => q.value.cooked + (trous[i] ?? '')).join('');
    }
    if (n.type === 'BinaryExpression' && n.operator === '+') {
      const [a, b] = [texte(n.left as Node, fond + 1), texte(n.right as Node, fond + 1)];
      return a === null || b === null ? null : a + b;
    }
    if (n.type === 'Identifier') return constantes.has(n.name as string) ? texte(constantes.get(n.name as string)!, fond + 1) : null;
    return null;
  };
  const out: Question[] = [];
  parcourt(racine, (n) => {
    if (n.type === 'Identifier') return false;
    const sql = texte(n);
    if (sql === null || !DEBUT.test(sql)) return true;
    out.push({ ou: `${ou}:${source.slice(0, n.start).split('\n').length}`, sql: sql.replace(/\s+/gu, ' ').trim() });
    return false;
  });
  return out;
}

const RACINE = join(__dirname, '..', '..');
const fichiers = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? fichiers(join(d, e.name)) : e.name.endsWith('.ts') ? [join(d, e.name)] : []));

interface Pas {
  id: number;
  parent: number;
  detail: string;
}
/**
 * Table relue en entier pour chaque ligne : lecture complète (`SCAN`) sous une sous-question qui dépend de la ligne (`CORRELATED`), ou `EXISTS (…)` que la
 * base joint d'elle-même à ce qui précède (`SCAN c EXISTS`).
 */
function relues(plan: Pas[]): string[] {
  const par = new Map(plan.map((p) => [p.id, p]));
  const dessous = (p: Pas): boolean => {
    for (let q = par.get(p.parent); q; q = par.get(q.parent)) if (q.detail.startsWith('CORRELATED')) return true;
    return false;
  };
  const jointe = (p: Pas): boolean => p.detail.endsWith(' EXISTS') && plan.find((q) => q.parent === p.parent) !== p;
  return plan.filter((p) => p.detail.startsWith('SCAN ') && !/^SCAN (json_each|json_tree|CONSTANT|\d+[- ])|VIRTUAL TABLE/.test(p.detail) && (dessous(p) || jointe(p))).map((p) => p.detail);
}
/** Valeurs qu'attend une question : `?1` répété n'en est qu'une. */
function attendues(sql: string): number {
  const reperes = sql.replace(/'[^']*'/g, '').match(/\?\d*/g) ?? [];
  return reperes.reduce((n, r) => (r === '?' ? n + 1 : Math.max(n, Number(r.slice(1)))), 0);
}

let env: TestEnv;
afterEach(() => env.cleanup());

it('aucune question ne relit une table entière pour chaque ligne', async () => {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Plans' });
  const { db } = app.requireSession();
  const plan = (sql: string): Pas[] => db.all<Pas>(`EXPLAIN QUERY PLAN ${sql}`, ...Array.from({ length: attendues(sql) }, () => null));

  // La forme est bien reconnue, et ses deux corrections passent.
  expect(relues(plan('SELECT id FROM items i WHERE NOT EXISTS (SELECT 1 FROM items c WHERE c.parent_id = i.id)'))).toHaveLength(1);
  expect(relues(plan('SELECT id FROM items i WHERE NOT EXISTS (SELECT 1 FROM items c WHERE c.project_id = i.project_id AND c.parent_id = i.id)'))).toEqual([]);
  expect(relues(plan('SELECT id FROM items WHERE id NOT IN (SELECT item_id FROM card_files)'))).toEqual([]);
  expect(relues(plan('SELECT id FROM items i WHERE EXISTS (SELECT 1 FROM items c WHERE c.parent_id = i.id OR c.title = ?1 OR c.ref = ?1)'))).toHaveLength(1);
  expect(relues(plan('SELECT id FROM items i WHERE EXISTS (SELECT 1 FROM items c WHERE c.project_id = i.project_id AND c.parent_id = i.id)'))).toEqual([]);

  const trouvees: string[] = [];
  const illisibles: string[] = [];
  let lues = 0;
  for (const f of fichiers(join(RACINE, 'src', 'backend'))) {
    for (const { ou, sql } of questionsDe(relative(RACINE, f).split(sep).join('/'), readFileSync(f, 'utf8'))) {
      let tables: string[];
      try {
        tables = relues(plan(sql));
      } catch (e) {
        illisibles.push(`${ou} ${String(e)}`);
        continue;
      }
      lues++;
      if (tables.length > 0 && !GARDEES.some((g) => sql.startsWith(g.debut))) trouvees.push(`${ou} (${tables.join(', ')}) ${sql}`);
    }
  }
  expect(trouvees).toEqual([]);
  // Table créée au besoin, texte incomplet : quelques dizaines. Un essai qui ne lirait presque plus rien passerait sans rien garder.
  expect(lues).toBeGreaterThan(2_000);
  expect(illisibles.length, illisibles.join('\n')).toBeLessThan(80);
}, 60_000);
