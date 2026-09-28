/**
 * CONTRAT DE MODULE « sync » — responsable : Chantier K — Collaboration (UC-42 : point de synchronisation de l'équipe).
 * Les méthodes de ce module sont préfixées par `sync.`. Seul le responsable du module modifie ce fichier.
 * Décisions R-02, R-03, R-22 (hébergement au choix de l'équipe, aucun fournisseur imposé) ; aucun identifiant ni jeton
 * dans l'espace, la sauvegarde ou l'export ; rien n'est activé pour un espace individuel (`docs/conception/COLLABORATION.md`).
 *
 * Mission 2 (squelette) : l'adresse du point et son profil d'hébergement sont rangés dans l'espace ; le jeton, dans le
 * coffre du poste, lié à l'adresse (`bindSecret`) ; un essai de connexion vérifie le protocole. **Aucune donnée métier
 * n'est répliquée** : état « conçu » (`src/core/providers/status.ts`).
 */
import { z } from 'zod';
import type { ProviderStatus } from '../../providers/status';
import { noParams, type ModuleApi } from './common';

/** Profils d'hébergement décrits par leurs faits (R-22, `COLLABORATION.md` §3.1) ; aucun n'est imposé ni recommandé. */
export const SYNC_HOSTING_PROFILES = ['poste', 'serveur-local', 'cloud'] as const;
export type SyncHostingProfile = (typeof SYNC_HOSTING_PROFILES)[number];

export interface SyncHostingProfileFacts {
  key: SyncHostingProfile;
  label: string;
  /** Où sont les données. */
  location: string;
  /** Qui exploite et sécurise. */
  operator: string;
  security: string;
  retention: string;
  /** État du profil (repris de `TECH.etats-integration`) : jamais présenté comme fonctionnel sans test. */
  status: ProviderStatus;
}

export interface SyncStatus {
  /** Vrai seulement pour un espace d'équipe (module `access`) ; rien n'est activé pour un espace individuel. */
  available: boolean;
  reason: string | null;
  point: {
    url: string;
    profile: SyncHostingProfile;
    /** Destination lisible (ce poste ou hors du poste). */
    destination: string;
    updatedAt: string;
    updatedBy: string;
  } | null;
  /** Jeton sur ce poste : absent, présent pour cette adresse, ou saisi pour une autre adresse (jamais envoyé). */
  token: 'absent' | 'ok' | 'other-address' | 'unavailable';
  /** État de la fonction : « conçu » (aucune réplication dans cette version). */
  status: ProviderStatus;
  statusLabel: string;
}

export interface SyncTestResult {
  ok: boolean;
  message: string;
  protocol: string | null;
  /** Écart entre l'heure du point et celle du poste, en millisecondes (horodatage logique, ADR-K3). */
  clockOffsetMs: number | null;
}

export const syncParams = {
  'sync.status': noParams,
  'sync.profiles': noParams,
  /**
   * Adresse et profil du point (espace d'équipe seulement). HTTPS toujours exigé hors de la boucle locale (décision de
   * la coordination, revue M2-K-2) : le jeton ne part jamais en clair.
   */
  'sync.configure': z.strictObject({
    url: z.string().trim().min(1).max(500),
    profile: z.enum(SYNC_HOSTING_PROFILES),
  }),
  /** Oublie l'adresse du point (le jeton de ce poste est aussi effacé). */
  'sync.forget': noParams,
  /** Jeton du point, conservé dans le coffre de ce poste seulement, lié à l'adresse configurée. */
  'sync.setToken': z.strictObject({ token: z.string().min(24).max(4096) }),
  'sync.clearToken': noParams,
  /** Essai de connexion au point (protocole et heure seulement ; aucune donnée métier). */
  'sync.test': noParams,
} as const;

export interface SyncResults {
  'sync.status': SyncStatus;
  'sync.profiles': SyncHostingProfileFacts[];
  'sync.configure': SyncStatus;
  'sync.forget': SyncStatus;
  'sync.setToken': SyncStatus;
  'sync.clearToken': SyncStatus;
  'sync.test': SyncTestResult;
}

export type SyncApi = ModuleApi<typeof syncParams, SyncResults>;
