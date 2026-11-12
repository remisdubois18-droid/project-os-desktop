/**
 * Signature facultative du fichier de méthode (SM-35, ADR-0030) : **aucun mécanisme neuf**. Ce fichier ne fait qu'appeler ceux du
 * fichier de projet (F1B) : la clé de ce poste (`ensureOwnSigner`), la signature (`signHeader`), le jugement unique de l'état d'un
 * signataire (`makeJudge`, `signatureView`). La signature couvre l'enveloppe entière sans elle-même (`signedMessage`, donc le code
 * de contrôle compris) ; elle atteste d'où vient le fichier et qu'il n'a pas changé, elle n'autorise rien.
 *
 * Les fonctions de F1B sont typées par l'en-tête d'un fichier de projet mais ne lisent que `formatVersion`, `signature` et l'objet
 * sans `signature` : `asSignable` convertit le type, en un seul endroit (Demande D2 de la fiche : les élargir à `object`).
 */
import { PosError } from '../../../core/contracts/errors';
import type { PackSignatureView } from '../../../core/contracts/api/studio';
import { PROJECT_FILE_PHRASES, type ProjectFileHeader } from '../../../core/contracts/project-file';
import { SIGNATURE_PHRASES } from '../../../core/contracts/project-signature';
import { packSignatureSentence, serializePack, withSignature, type MethodPack } from '../../../core/studio/pack';
import type { SecretStore } from '../../app/secrets';
import type { WorkspaceSession } from '../../workspace/session';
import { METHOD_PACK_SIGNATURE_DOMAIN } from '../../../core/contracts/project-signature';
import { makeJudge, signatureView } from '../projectfile/judge';
import { ensureOwnSigner, signHeader } from '../projectfile/signature';

const asSignable = (value: object): ProjectFileHeader => value as unknown as ProjectFileHeader;

/** Signe un fichier de méthode (enveloppe 2) avec la clé de ce poste, créée au premier geste qui signe. Coffre verrouillé : l'erreur du coffre remonte, rien n'est écrit. */
export function signPack(s: WorkspaceSession, secrets: SecretStore | undefined, pack: MethodPack): MethodPack {
  // Le format 1 est refusé avant toute clé : la phrase de `withSignature` (aucune clé créée pour rien).
  withSignature(pack, null);
  if (!secrets) throw new PosError('VALIDATION', PROJECT_FILE_PHRASES.signing_unavailable, { reason: 'signing_unavailable' });
  const signer = ensureOwnSigner(secrets, () => s.now());
  // La signature porte sur le fichier tel qu'il sera lu : le texte écrit, relu (jamais l'objet en mémoire).
  const written = JSON.parse(serializePack(pack)) as object;
  return withSignature(pack, signHeader(asSignable(written), signer, METHOD_PACK_SIGNATURE_DOMAIN));
}

/**
 * Jugement d'un fichier lu (aperçu et import). `raw` : le fichier tel que lu. Non signé : montré tel quel, importable. Signature fausse
 * ou personne qu'on ne reconnaît plus : refus, phrase fixe de F1B, rien du fichier cité. Autres états : montrés, importables.
 */
export function judgePack(s: WorkspaceSession, secrets: SecretStore | undefined, raw: Record<string, unknown>, author: string): PackSignatureView {
  const judgement = makeJudge(s, secrets, METHOD_PACK_SIGNATURE_DOMAIN)(asSignable(raw));
  if (judgement.state === 'invalid') throw new PosError('VALIDATION', SIGNATURE_PHRASES.signature_invalid, { reason: 'signature_invalid' });
  if (judgement.state === 'retired') throw new PosError('VALIDATION', SIGNATURE_PHRASES.signer_retired, { reason: 'signer_retired' });
  const view = signatureView(judgement, { createdBy: { name: author } } as Pick<ProjectFileHeader, 'createdBy'>);
  return { ...view, sentence: packSignatureSentence(view) };
}
