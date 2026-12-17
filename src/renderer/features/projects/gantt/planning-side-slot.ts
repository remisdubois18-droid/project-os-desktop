/**
 * Place sous la bascule « Frise | Gantt » (D-440) : le Gantt y pose sa liste « Échelle ». La bascule flotte à droite et la ligne du bouton
 * « Filtrer » s'arrête avant elle : sous la bascule, la place était vide ; l'y mettre ne fait pas descendre le diagramme.
 * `null` hors de la bascule (ou avant qu'elle soit posée) : le Gantt montre la liste au bout de sa ligne d'outils.
 */
import { createContext } from 'react';

export const PlanningSideSlot = createContext<HTMLElement | null>(null);
