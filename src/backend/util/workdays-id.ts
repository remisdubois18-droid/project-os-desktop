import { sha256 } from './hash';

/** Identifiant de la ligne des jours de travail d'une personne, tiré de son nom : le même sur tous les ordinateurs, et ce que contrôle l'équipe (D-1482). */
export const workdaysPersonId = (name: string): string => `n:${sha256(name).slice(0, 16)}`;
