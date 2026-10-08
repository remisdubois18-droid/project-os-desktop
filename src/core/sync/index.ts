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

/**
 * Identifiant du protocole 1 du point de synchronisation (M2-K-6). R-48 lot L2 : le point annonce et exige
 * `SYNC_PROTOCOL_V2` (`protocol.ts`) ; cette valeur sert à reconnaître un point ancien (refus lisible) et à garder la
 * forme 1 des réponses aux demandes qui n'annoncent pas « /2 » (`POS_PROTOCOL_HEADER`).
 */
export const SYNC_PROTOCOL = 'project-os-sync/1';
export * from './conflicts';
