/**
 * Refus du lecteur de bases LibreOffice propre à Project OS (D-751). La page isolée ne rend qu'une clé de cette liste : la phrase
 * montrée vient d'ici, côté partie locale, jamais du fichier reçu.
 */
import type { OdbStatusCode } from '../../contracts/api/imports';

const REOPEN = 'Ouvrez-la dans LibreOffice Base, enregistrez-la, fermez-la, puis recommencez.';

export const ODB_READ_ERRORS = {
  corrupt: { code: 'CORRUPT_SOURCE', message: 'Les données de cette base LibreOffice sont illisibles ou abîmées. Rien n’est importé.' },
  journal: { code: 'CORRUPT_SOURCE', message: `Cette base garde des changements que Project OS ne sait pas relire sans risque d’erreur. ${REOPEN}` },
  version: { code: 'DRIVER_OPTIONS_UNSUPPORTED', message: `Cette base LibreOffice est rangée d’une façon que Project OS ne lit pas. ${REOPEN}` },
  encrypted: { code: 'ENCRYPTED_UNSUPPORTED', message: 'Cette base LibreOffice est chiffrée : elle n’est pas lue.' },
  table: { code: 'EXTERNAL_TABLE', message: 'Aucune table à importer dans cette base LibreOffice. Les vues et les tables reliées à un autre fichier ne sont pas lues.' },
  rows: { code: 'LIMIT_EXCEEDED', message: 'Cette table dépasse 5 000 lignes, la limite d’un import. Rien n’est importé.' },
  limits: { code: 'LIMIT_EXCEEDED', message: 'Cette base LibreOffice est trop grande ou trop complexe pour être lue. Rien n’est importé.' },
} as const satisfies Record<string, { code: OdbStatusCode; message: string }>;
export type OdbReadErrorKey = keyof typeof ODB_READ_ERRORS;

export class OdbReadError extends Error {
  constructor(readonly key: OdbReadErrorKey) {
    super(key);
  }
}
export const fail = (key: OdbReadErrorKey): never => {
  throw new OdbReadError(key);
};
