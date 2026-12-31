/**
 * D-1449 : ranger des éléments par groupe en recopiant à chaque fois la liste déjà rangée coûte le carré du nombre d'éléments d'un groupe. L'outil commun
 * `pushTo` (`src/core/domain/grouping.ts`, D-1329) ajoute sans recopier. Cet essai refuse toute nouvelle recopie, et la liste des places restantes ne peut
 * que raccourcir.
 *
 * Une place refusée ici : écrire `pushTo(groupes, clé, valeur)` au lieu de recopier la liste.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { expect, it } from 'vitest';
import { parseSync } from 'vite';

/** Places qui restent, avec leur nombre. Un fichier corrigé quitte la liste. */
const RESTE: Readonly<Record<string, number>> = {
  // La liste gardée est aussi celle que l'écran affiche : elle doit être une autre à chaque ajout, sinon l'écran ne se refait pas.
  'src/renderer/features/imports/DocumentsImport.tsx': 1,
  // Fichiers en cours de changement dans d'autres chantiers du 31/12 : à remplacer à la prochaine modification.
  'src/core/agile/scope-changes.ts': 1,
  'src/core/documents/wordml-native.ts': 3,
  'src/core/domain/board-flow.ts': 1,
  'src/core/income/compute.ts': 1,
  'src/core/portfolio/workload.ts': 1,
  'src/core/resources/cost.ts': 1,
  'src/core/sitelog/compute.ts': 1,
  'src/core/visits/compute.ts': 1,
};

interface Node {
  type: string;
  start: number;
  end: number;
  [cle: string]: unknown;
}

/** Nombre de `X.set(clé, [...(X.get(clé) ?? []), valeur])` dans un fichier. */
export function recopies(ou: string, source: string): number {
  const { program, errors } = parseSync(ou, source);
  if (errors.length) throw new Error(`${ou} illisible : ${errors[0]!.message}`);
  const texte = (n: Node): string => source.slice(n.start, n.end);
  const estRecopie = (n: Node): boolean => {
    const appelee = n.callee as Node | undefined;
    const [cle, liste, ...autres] = (n.arguments ?? []) as Node[];
    if (n.type !== 'CallExpression' || appelee?.type !== 'MemberExpression' || (appelee.property as Node).name !== 'set' || !cle || liste?.type !== 'ArrayExpression' || autres.length) return false;
    const [debut, ...ajouts] = liste.elements as (Node | null)[];
    if (debut?.type !== 'SpreadElement' || ajouts.length !== 1 || ajouts[0]?.type === 'SpreadElement') return false;
    let lue = debut.argument as Node;
    while (lue.type === 'ParenthesizedExpression') lue = lue.expression as Node;
    return lue.type === 'LogicalExpression' && texte(lue.left as Node) === `${texte(appelee.object as Node)}.get(${texte(cle)})`;
  };
  let nombre = 0;
  const parcourt = (n: Node): void => {
    if (estRecopie(n)) nombre += 1;
    for (const v of Object.values(n)) for (const e of Array.isArray(v) ? v : [v]) if (e !== null && typeof e === 'object' && typeof (e as Node).type === 'string') parcourt(e as Node);
  };
  parcourt(program as unknown as Node);
  return nombre;
}

it('reconnaît une liste recopiée, et laisse le reste', () => {
  expect(recopies('a.ts', 'm.set(k, [...(m.get(k) ?? []), v]); for (const x of l) g.set(x.a, [...(g.get(x.a) ?? []), x]);')).toBe(2);
  expect(recopies('a.ts', 'pushTo(m, k, v); m.set(k, [...(m.get(k) ?? []), ...plusieurs]); m.set(k, [...(autre.get(k) ?? []), v]); m.set(k, [v]);')).toBe(0);
});

it('aucune liste recopiée à chaque ajout, hors des places qui restent', () => {
  const racine = join(__dirname, '../..');
  const trouve: Record<string, number> = {};
  for (const f of readdirSync(join(racine, 'src'), { recursive: true, withFileTypes: true })) {
    if (!f.isFile() || !/\.tsx?$/.test(f.name) || f.name.endsWith('.d.ts')) continue;
    const chemin = join(f.parentPath, f.name);
    const source = readFileSync(chemin, 'utf8');
    if (!source.includes('.set(') || !source.includes('[...(')) continue;
    const ou = relative(racine, chemin).split(sep).join('/');
    const nombre = recopies(ou, source);
    if (nombre > 0) trouve[ou] = nombre;
  }
  const ecarts = [...new Set([...Object.keys(trouve), ...Object.keys(RESTE)])].flatMap((ou) => {
    const [n, permis] = [trouve[ou] ?? 0, RESTE[ou] ?? 0];
    if (n > permis) return [`${ou} : ${n} liste(s) recopiée(s) à chaque ajout, ${permis} permise(s). Écrire pushTo(groupes, clé, valeur).`];
    return n < permis ? [`${ou} : corrigé, mettre ${n} au lieu de ${permis} dans RESTE (0 : retirer la ligne).`] : [];
  });
  expect(ecarts).toEqual([]);
});
