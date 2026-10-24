/**
 * Emplacements d'écran des genres réseau (tranche CF0 de la fiche `connecteurs-familles`) : libellé du protocole,
 * libellé de l'adresse, et sous-formulaire de source. Les sous-formulaires des sources (CardDAV, Git, LDAP, flux) sont
 * **vides** : ils ne rendent rien et ne protègent rien (la règle d'usage du service refuse ces genres) ; chacun est
 * rempli par sa tranche (CF3, CF7, CF3b, CF-F). Le sous-formulaire REST est rempli par CF1a, piloté par le descripteur
 * offert par le catalogue chargé (`catalog`, transmis par `ConnectionForm`). Le choix « Depuis un outil » n'est proposé
 * que si `offeredSourceKinds(catalogue)` n'est pas vide (`source-choice.ts`) : jamais en CF1a.
 */
import type { ReactNode } from 'react';
import type { ConnectorCatalogEntry, RemoteConfig, RemoteKind } from '../../../../core/contracts/api/connectors';
import { CarddavForm } from './CarddavForm';
import { FeedForm } from './FeedForm';
import { GitForm } from './GitForm';
import { LdapForm } from './LdapForm';
import { RestSourceForm } from './RestSourceForm';

/** Valeurs d'une source REST (`remote.source`) ; les genres standard n'en ont pas. */
export type SourceValues = NonNullable<RemoteConfig['source']>;

export interface SourceFormProps {
  /** Valeurs en cours de saisie, `null` si aucune. */
  value: SourceValues | null;
  onChange(value: SourceValues | null): void;
  /** Identifiant de base des champs (accessibilité). */
  idBase: string;
  /** Catalogue chargé par `ConnectionForm` (`connectors.catalog`) : seules ses entrées activables offrent un descripteur. */
  catalog: readonly ConnectorCatalogEntry[];
}

export interface RemoteKindSlot {
  /** Nom du protocole affiché. */
  protocol: string;
  /** Libellé de l'adresse d'une connexion de ce genre (fiche d'une connexion). */
  location: string;
  /** Sous-formulaire de source (`null` : WebDAV et CalDAV n'en ont pas). */
  Form: ((props: SourceFormProps) => ReactNode) | null;
}

export const REMOTE_KIND_SLOTS: Record<RemoteKind, RemoteKindSlot> = {
  webdav: { protocol: 'WebDAV', location: 'Fichier sur le serveur', Form: null },
  caldav: { protocol: 'CalDAV', location: 'Agenda sur le serveur', Form: null },
  rest: { protocol: 'API REST', location: 'Adresse de l’outil', Form: RestSourceForm },
  carddav: { protocol: 'CardDAV', location: 'Carnet d’adresses sur le serveur', Form: CarddavForm },
  git: { protocol: 'Git', location: 'Dépôt sur le serveur', Form: GitForm },
  ldap: { protocol: 'LDAP', location: 'Annuaire', Form: LdapForm },
  feed: { protocol: 'RSS ou Atom', location: 'Adresse du flux', Form: FeedForm },
};

/** Emplacement d'un genre rangé ; un genre inconnu de cette version (connexion venue d'une version plus récente) reste lisible. */
export function remoteKindSlot(kind: string): RemoteKindSlot {
  return (REMOTE_KIND_SLOTS as Record<string, RemoteKindSlot | undefined>)[kind] ?? { protocol: kind, location: 'Adresse sur le serveur', Form: null };
}
