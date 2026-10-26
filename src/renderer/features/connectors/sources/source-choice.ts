/**
 * Choix « Depuis un outil » et requête de création d'une source (fiche `connecteurs-familles` §3.2, CF1a, point 11) :
 * **fonctions pures**, sans React ni appel, qui n'importent que `src/core/**` (jamais `registry.ts`, qui charge les
 * composants), pour être essayées sans document simulé.
 *
 * - `restDescriptorsOffered` : descripteurs fournis dont une entrée **activable** du catalogue porte l'identifiant **et**
 *   la version ;
 * - `offeredSourceKinds` : genres de source proposés : `rest` s'il y a un descripteur offert, un genre standard si son
 *   entrée est activable. **Vide en CF1a** (aucune entrée activable) : le choix est caché ;
 * - `sourceCreateRequest` : paramètres exacts de `connectors.create` pour une source : tableur, genre choisi avec
 *   `source`, colonne des identifiants distants, sens entrant, tous les maîtres « la source ».
 */
import { SOURCE_REMOTE_KINDS, type ConnectorCatalogEntry, type RemoteConfig, type SourceRemoteKind, type SpreadsheetConfig, type WebdavAuth } from '../../../../core/contracts/api/connectors';
import { SOURCE_ID_COLUMN, type RestSourceDescriptor } from '../../../../core/connectors/descriptor';
import { PROVIDED_DESCRIPTORS } from '../../../../core/connectors/descriptors/index';

/** Vue d'une entrée du catalogue telle que la rend `connectors.catalog`. */
export type CatalogView = Pick<ConnectorCatalogEntry, 'id' | 'activatable' | 'descriptor'>;
type SourceValues = NonNullable<RemoteConfig['source']>;

export function restDescriptorsOffered(catalog: readonly CatalogView[], provided: readonly RestSourceDescriptor[] = PROVIDED_DESCRIPTORS): RestSourceDescriptor[] {
  return provided.filter((d) => catalog.some((e) => e.activatable && e.descriptor?.id === d.id && e.descriptor.version === d.version));
}

/** Aide de l'adresse de base d'une source : celle du descripteur choisi (le premier offert tant que rien n'est choisi), sinon rien. */
export function sourceAddressHint(catalog: readonly CatalogView[], value: SourceValues | null, provided: readonly RestSourceDescriptor[] = PROVIDED_DESCRIPTORS): string | undefined {
  const offered = restDescriptorsOffered(catalog, provided);
  const chosen = offered.find((d) => d.id === value?.descriptor) ?? (value ? undefined : offered[0]);
  return chosen?.baseUrl.hint || undefined;
}

export function offeredSourceKinds(catalog: readonly CatalogView[], provided: readonly RestSourceDescriptor[] = PROVIDED_DESCRIPTORS): SourceRemoteKind[] {
  return SOURCE_REMOTE_KINDS.filter((k) => (k === 'rest' ? restDescriptorsOffered(catalog, provided).length > 0 : catalog.some((e) => e.id === k && e.activatable)));
}

export interface SourceCreateInput {
  projectId: string;
  label: string;
  typeKey: string;
  kind: SourceRemoteKind;
  /** Adresse de base de l'outil. */
  url: string;
  auth: WebdavAuth;
  username?: string | undefined;
  timeoutSeconds?: number | undefined;
  allowInsecure?: boolean | undefined;
  /** Valeurs d'une source REST (`null` pour un genre standard). */
  source: SourceValues | null;
  /** Correspondances colonne ↔ champ (le maître est toujours « la source »). */
  fields: { target: string; column: string }[];
  valueMappings?: SpreadsheetConfig['valueMappings'];
}

export interface SourceCreateRequest {
  projectId: string;
  kind: 'spreadsheet';
  label: string;
  remote: RemoteConfig;
  spreadsheet: SpreadsheetConfig;
}

export function sourceCreateRequest(i: SourceCreateInput): SourceCreateRequest {
  return {
    projectId: i.projectId,
    kind: 'spreadsheet',
    label: i.label,
    remote: {
      kind: i.kind,
      url: i.url,
      auth: i.auth,
      ...(i.username ? { username: i.username } : {}),
      ...(i.timeoutSeconds ? { timeoutSeconds: i.timeoutSeconds } : {}),
      ...(i.allowInsecure ? { allowInsecure: true } : {}),
      ...(i.kind === 'rest' && i.source ? { source: i.source } : {}),
    },
    spreadsheet: {
      typeKey: i.typeKey,
      idColumn: SOURCE_ID_COLUMN,
      direction: 'incoming',
      fields: i.fields.map((f) => ({ target: f.target, column: f.column, master: 'file' as const })),
      ...(i.valueMappings ? { valueMappings: i.valueMappings } : {}),
    },
  };
}
