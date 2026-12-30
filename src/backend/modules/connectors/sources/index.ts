/**
 * Modules de source d'enregistrements entrante (fiche `connecteurs-familles` §2.3 et §2.18, tranche CF1a) : un module par
 * genre réseau de source (`SOURCE_REMOTE_KINDS`), chacun dans son fichier, qui déclare ses **capacités**. La règle d'usage
 * (`usable.ts`, règle 1) lit `sourceOf(kind)?.capabilities.implemented` : un genre n'est traité par la version que si son
 * module le dit. CF1a écrit ce fichier une fois ; CF3, CF3b, CF-F et CF7 passent `implemented` à vrai **dans leur propre
 * fichier** (`carddav.ts`, `ldap.ts`, `feed.ts`, `git.ts`), sans toucher ce fichier ni `usable.ts`.
 *
 * Lecture seule en CF1a : aucun module n'écrit (`writes: false`) ; la lecture et le test de connexion n'envoient que des
 * `GET`. Le contexte de lecture est construit par le service (`service.ts`) : la configuration réseau rangée, le secret
 * du coffre, le descripteur **que la règle d'usage a jugé** (`UsageContext.descriptorOf`), les valeurs rangées, les
 * colonnes reliées (forme canonique) et le budget restant de l'analyse.
 */
import type { RemoteConfig, SourceRemoteKind } from '../../../../core/contracts/api/connectors';
import type { RestSourceDescriptor, SourceUnread } from '../../../../core/connectors/descriptor';
import type { SheetTable } from '../../../../core/connectors/spreadsheet';
import { carddavSource } from './carddav';
import { feedSource } from './feed';
import { gitSource } from './git';
import { ldapSource } from './ldap';
import { restSource } from './rest';

export interface SourceReadContext {
  /** Configuration réseau rangée : adresse de base, authentification, identifiant, délai, `source`. */
  remote: RemoteConfig;
  /** Valeur du coffre (`null` : aucune authentification). */
  secret: string | null;
  /** Autre jeton, quand l'outil refuse celui-ci avant son échéance (connexion par la page de l'outil, D-1267). */
  renew?: (refused: string) => Promise<string>;
  /** Descripteur jugé par la règle d'usage (règles 5 et 6) : le même objet que celui que la règle a contrôlé. */
  descriptor: RestSourceDescriptor;
  /** Valeurs rangées de la source (`remote.source`). */
  values: { params: Record<string, string>; filters?: Record<string, string> | undefined };
  /** Colonnes reliées (`config.spreadsheet.fields[].column`) : seules elles entrent dans la forme canonique. */
  linked: string[];
  /**
   * Budget restant : octets (reste de `CONNECTOR_MAX_BYTES`, passé tel quel en `maxBytes` à chaque échange, seule borne
   * d'octets) et fin du budget de temps de l'analyse (horloge du poste, ms).
   */
  budget: { maxBytes: number; deadline: number };
}

/** Lecture complète d'une source. */
export interface SourceReading {
  /** Tableau normalisé (identifiant, puis colonnes du descripteur), lignes dans l'ordre canonique. */
  table: SheetTable;
  /** Forme canonique (identifiant et colonnes reliées, lignes triées, JSON à clés triées). */
  canonical: string;
  /** Empreinte SHA-256 de la forme canonique. */
  sha256: string;
  /** Taille de la forme canonique, en octets. */
  size: number;
  pages: number;
  records: number;
  /** Quota restant annoncé par l'outil à la dernière réponse ; `null` : inconnu (jamais déduit). */
  quotaRemaining: number | null;
  /**
   * Cellules des colonnes reliées coupées à `SOURCE_CELL_MAX` caractères pendant la lecture (signalées par l'analyse, hors
   * de l'empreinte d'application) ; une colonne non reliée coupée n'est pas comptée.
   */
  cut: number;
  /** Enregistrements reçus mais illisibles, laissés de côté (D-1021) : jamais pris pour des enregistrements disparus. */
  unread: SourceUnread[];
}

export interface ProbeStep {
  label: string;
  ok: boolean;
  detail: string;
}

export interface SourceModule {
  capabilities: { implemented: boolean; writes: boolean };
  read(ctx: SourceReadContext): Promise<SourceReading>;
  probe(ctx: SourceReadContext): Promise<ProbeStep[]>;
}

const MODULES: Record<SourceRemoteKind, SourceModule> = {
  rest: restSource,
  carddav: carddavSource,
  git: gitSource,
  ldap: ldapSource,
  feed: feedSource,
};

/** Module d'un genre de source, `null` pour un genre qui n'est pas une source (WebDAV, CalDAV, genre inconnu). */
export function sourceOf(kind: string): SourceModule | null {
  return Object.prototype.hasOwnProperty.call(MODULES, kind) ? MODULES[kind as SourceRemoteKind] : null;
}
