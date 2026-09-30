/**
 * CONTRAT DE MODULE « hosting » — responsable : Chantier O — Hébergement du point (vague 7, UC-42, lot C6 de
 * `docs/conception/COLLABORATION.md` ; décisions R-03, R-22, R-39).
 * Les méthodes de ce module sont préfixées par `hosting.`. Seul le responsable du module modifie ce fichier.
 * Point de synchronisation lancé sur ce poste ou installé chez un exploitant choisi par l'équipe : état, démarrage,
 * arrêt, sauvegarde du dossier du point. Aucun hébergement n'est obligatoire ; aucun fournisseur ni abonnement imposé.
 * Le protocole, la réplication et le serveur du point restent au chantier K (`sync.*`, `src/core/sync/**`,
 * `src/backend/sync-server/**`) : ce module ne les réécrit pas, il les lance et les administre.
 * Chemins locaux (`directory`, `archivePath`, `certificatePath`, `keyPath`) : jamais captés par la réplication.
 */
import { type ModuleApi } from './common';

export const hostingParams = {} as const;

export interface HostingResults {}

export type HostingApi = ModuleApi<typeof hostingParams, HostingResults>;
