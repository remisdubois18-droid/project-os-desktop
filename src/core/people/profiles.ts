/**
 * Profils à pourvoir et compétences (M-14 ; D-728 à D-730 ; UC-18, UC-16) — noyau pur.
 *
 * Un **profil** (« Développeur ») est une fiche de la liste des personnes qui n'est encore personne : un champ « personne », une affectation ou une
 * capacité le portent comme un nom ordinaire. Le confier à quelqu'un, dans un projet, écrit le nom de cette personne partout où ce projet le citait.
 *
 * Une **compétence** est un mot libre : demandée par un profil, notée pour une personne. Ni niveau, ni note, ni classement entre personnes.
 */
import { normalizeName } from '../domain/workcal-resolve';

export const SKILL_MAX = 60;
export const SKILLS_MAX = 30;

/** Casse, accents et espaces ne font pas deux compétences ; la ponctuation, si : « C », « C++ » et « C# » sont trois langages. */
export function skillKey(skill: string): string {
  return skill
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Compétences à enregistrer : chacune une fois, écrite comme elle l'est déjà ailleurs dans la liste (`known`), triées. */
export function settleSkills(wanted: readonly string[], known: readonly string[]): string[] {
  const spelling = new Map<string, string>();
  for (const k of known) if (!spelling.has(skillKey(k))) spelling.set(skillKey(k), k);
  const out = new Map<string, string>();
  for (const raw of wanted) {
    const skill = normalizeName(raw).replace(/\s+/g, ' ');
    const key = skillKey(skill);
    if (key !== '' && !out.has(key)) out.set(key, spelling.get(key) ?? skill);
  }
  return [...out.values()].sort(byFrench);
}

/** Compétences saisies d'un trait, séparées par des virgules ou des points-virgules. */
export const skillsIn = (text: string): string[] => text.split(/[,;]/).map((s) => s.trim()).filter((s) => s !== '');

/** Parmi les compétences demandées, celles que la personne a, et les autres ; dans l'ordre demandé. */
export function matchSkills(asked: readonly string[], owned: readonly string[]): { has: string[]; lacks: string[] } {
  const keys = new Set(owned.map(skillKey));
  return { has: asked.filter((s) => keys.has(skillKey(s))), lacks: asked.filter((s) => !keys.has(skillKey(s))) };
}

const byFrench = (a: string, b: string): number => a.localeCompare(b, 'fr', { sensitivity: 'base' }) || (a < b ? -1 : a > b ? 1 : 0);
