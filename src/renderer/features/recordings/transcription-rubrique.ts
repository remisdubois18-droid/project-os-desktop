/**
 * Libellé d'une rubrique du menu, lu dans le registre (A1 : le menu peut renommer « Services d’IA »). Un texte qui renvoie
 * à une autre rubrique ne recopie jamais son nom (C2).
 */
import { workspaceSections } from '../registry';

export function rubriqueLabel(key: string, fallback: string): string {
  try {
    return workspaceSections().find((s) => s.key === key)?.label ?? fallback;
  } catch {
    return fallback;
  }
}
