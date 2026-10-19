/** Entrée de catalogue : messagerie IMAP et SMTP. Rangement par outil (tranche CF0). */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const imapSmtpEntries: readonly ConnectorCatalogDescriptor[] = [
  {
    id: 'imap-smtp',
    label: 'Messagerie IMAP / SMTP',
    family: 'Messagerie',
    standard: 'IMAP (RFC 9051), SMTP (RFC 5321)',
    transport: 'network',
    capabilities: [
      'lecture seule : derniers messages d’une boîte (EXAMINE, BODY.PEEK) ; rien n’est marqué lu, déplacé ni supprimé',
      'message → proposition d’objet (action, décision…) à valider ; un message n’est proposé qu’une fois',
      'envoi : aperçu exact, accord explicite, trace sans le texte',
      'liaison : TLS, STARTTLS, en clair vers ce poste seulement (sauf accord) ; mot de passe d’application dans le coffre du poste',
      'limites : pièces jointes non reprises ; OAuth non fait',
    ],
    status: 'simulated',
    evidence: 'tests/integration/connectors-mail.test.ts',
  },
];
