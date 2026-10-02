/**
 * Citation d'enregistrement (Q3 du propriétaire, ADK9-6, point (h) de l'ADR-K8 côté M) : dans tous les modes, le passage
 * de la transcription qui justifie une action extraite reste sur le poste (`recording_excerpts`, table propre au poste) ;
 * la proposition, répliquée en mode équipe, ne porte que cette mention. Constante de M pour l'instant : elle rejoindra
 * `recordingShares.ts` au lot du contrat unique.
 */
export const RECORDING_EXCERPT_NOTICE = 'issue d’un enregistrement non partagé';
