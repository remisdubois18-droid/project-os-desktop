/** Ce qui est sur le poste et ce qui est ailleurs, jugé sur le texte d'un chemin ; et le chemin choisi, rendu à la place de celui du poste. */
import { homedir, tmpdir } from 'node:os';
import { isAbsolute, sep } from 'node:path';
import { isNetworkPath } from '../util/paths';
import { locationOf } from './location';

/** Le chemin est sur un autre disque que ceux du poste (`own` : ses dossiers déjà connus), ou sur un serveur. Rien n'est lu. */
export function isAwayFrom(path: string, own: readonly (string | null | undefined)[]): boolean {
  if (!(isAbsolute(path) || isNetworkPath(path))) return false;
  const at = locationOf(path);
  return ![...own, homedir(), tmpdir()].some((mine) => typeof mine === 'string' && locationOf(mine) === at);
}

/** La valeur, dont chaque texte porte le dossier choisi au lieu de son image sur le poste. `back` : dossier du poste, dossier choisi. */
export function onPaths<T>(value: T, back: readonly [string, string][]): T {
  if (back.length === 0) return value;
  const given = (text: string): string => back.reduce((t, [local, chosen]) => t.split(`${local}${sep}`).join(chosen.endsWith(sep) ? chosen : `${chosen}${sep}`).split(local).join(chosen), text);
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return given(v);
    if (Array.isArray(v)) return v.map(walk);
    if (v === null || typeof v !== 'object' || Object.getPrototypeOf(v) !== Object.prototype) return v;
    return Object.fromEntries(Object.entries(v).map(([k, inner]) => [k, walk(inner)]));
  };
  return walk(value) as T;
}
