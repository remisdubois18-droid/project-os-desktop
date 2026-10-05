/**
 * CONTRAT DE MODULE « ui » — responsable : Chantier U — Ergonomie (décisions R-50, R-51 ; fiche
 * `docs/chantiers/U-ergonomie.md`).
 * Les méthodes de ce module sont préfixées par `ui.`. Seul le responsable du module modifie ce fichier.
 * Préférences d'interface du compte courant (menu, « Mon travail », tableaux de bord des projets) et modèles de
 * disposition (« Essentiel », « Complet », modèle d'équipe proposé, jamais imposé). Une préférence ne donne aucun droit :
 * masquer une rubrique n'est pas une protection, les droits restent contrôlés par le noyau (R-51).
 * Pré-câblage P-U1 (moment A du 2026-10-05) : aucune méthode tant que l'étude ADR-U1 n'est pas relue.
 */
import { type ModuleApi } from './common';

export const uiParams = {} as const;

export interface UiResults {}

export type UiApi = ModuleApi<typeof uiParams, UiResults>;
