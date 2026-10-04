/**
 * Synchronisation d'un espace d'équipe — logique pure (chantier K, missions 2 et 3, UC-42 ; ADR-K3, ADR-K6) :
 * horodatage logique hybride, ordre des opérations, journal, protocole. Aucune entrée-sortie ; l'identifiant de nœud est
 * un paramètre (attribué par le point, gardé dans le coffre du poste, D3-1).
 */
export * from './hlc';
export * from './operations';
export * from './journal';
export * from './protocol';
export * from './fingerprint';

/** Identifiant du protocole du point de synchronisation : déclaration unique, partagée par le point et le client (M2-K-6). */
export const SYNC_PROTOCOL = 'project-os-sync/1';
export * from './conflicts';
