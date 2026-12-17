/**
 * Projets de même nom (audit du 2026-12-16, FUN-N24) — logique pure.
 *
 * Deux projets peuvent porter le même nom (rien ne l'interdit : un projet reconduit, une seconde phase). Pour ne pas les confondre,
 * les listes courtes (menu de gauche, « Récents », « Favoris ») ajoutent au nom un signe distinctif quand il est partagé : le code du
 * projet s'il en a un, sinon sa date de création. L'assistant « Nouveau projet » prévient (sans bloquer) quand le nom est déjà pris.
 * Comparaison sans majuscules, accents ni espaces superflus.
 */
import type { Project } from '../contracts/entities';
import { dayOfInstant } from './obligations';
import { formatDateFr } from './dates';
import { foldText } from './text';

type Named = Pick<Project, 'id' | 'name' | 'code' | 'createdAt'>;

const nameKey = (name: string): string => foldText(name).replace(/\s+/g, ' ').trim();

/** Nom à afficher pour chaque projet : le nom seul, ou « nom (code) » / « nom (créé le …) » quand un autre projet porte le même nom. */
export function distinctProjectNames(projects: readonly Named[]): Map<string, string> {
  const groups = new Map<string, Named[]>();
  for (const p of projects) (groups.get(nameKey(p.name)) ?? groups.set(nameKey(p.name), []).get(nameKey(p.name))!).push(p);
  const out = new Map<string, string>();
  for (const group of groups.values()) {
    for (const p of group) {
      if (group.length < 2) out.set(p.id, p.name);
      else if (p.code?.trim()) out.set(p.id, `${p.name} (${p.code.trim()})`);
      else out.set(p.id, `${p.name} (créé le ${formatDateFr(dayOfInstant(p.createdAt))})`);
    }
  }
  return out;
}

/** Projets dont le nom est celui saisi (même nom au sens de `distinctProjectNames`) ; vide si le nom est vide. */
export function sameNameProjects<T extends Pick<Project, 'name'>>(name: string, projects: readonly T[]): T[] {
  const key = nameKey(name);
  return key ? projects.filter((p) => nameKey(p.name) === key) : [];
}
