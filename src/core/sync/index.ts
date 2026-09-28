/**
 * Synchronisation d'un espace d'équipe — logique pure (chantier K, mission 2, UC-42 ; ADR-K3) : horodatage logique
 * hybride et ordre des opérations. Aucune entrée-sortie, aucun identifiant de poste créé ni stocké (D2-5).
 */
export * from './hlc';
export * from './operations';

/** Identifiant du protocole du point de synchronisation : déclaration unique, partagée par le point et le client (M2-K-6). */
export const SYNC_PROTOCOL = 'project-os-sync/0';
