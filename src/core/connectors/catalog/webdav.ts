/** Entrée de catalogue : fichiers sur un serveur WebDAV (dont Nextcloud). Rangement par outil (tranche CF0). */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const webdavEntries: readonly ConnectorCatalogDescriptor[] = [
  {
    id: 'webdav',
    label: 'Fichiers sur un serveur WebDAV (dont Nextcloud)',
    family: 'Fichiers',
    standard: 'WebDAV (RFC 4918) : GET, PUT conditionnel (ETag), PROPFIND',
    transport: 'network',
    capabilities: [
      'tableur d’échange CSV ou XLSX : import, export, synchronisation',
      'agenda ICS : export',
      'conflits : modification concurrente détectée (ETag), jamais écrasée',
      'authentification : aucune, mot de passe d’application (Basic) ou jeton',
      'reprise : relancer l’analyse ; version précédente conservée dans l’Espace de travail',
      'limites : taille des fichiers d’échange',
    ],
    status: 'simulated',
    evidence: 'tests/integration/connectors-webdav.test.ts',
  },
  {
    id: 'webdav-documents',
    label: 'Dossier Nextcloud ou WebDAV (documents)',
    family: 'Fichiers',
    standard: 'WebDAV (RFC 4918) : PROPFIND, GET, PUT conditionnel',
    transport: 'network',
    capabilities: [
      'déposer un document après aperçu et accord, sans jamais remplacer un fichier',
      'parcourir les dossiers, reprendre un fichier sur ce poste',
      'authentification : mot de passe d’application, gardé au coffre du poste',
      'limites : 50 Mo par fichier, 2 000 éléments montrés par dossier',
    ],
    status: 'simulated',
    evidence: 'tests/integration/conn-storage-webdav.test.ts',
  },
];
