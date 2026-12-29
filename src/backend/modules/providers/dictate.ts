/**
 * Dictée courte (D-1104) : un son de moins d'une minute, lu par le moteur de ce poste seulement. Aucune connexion à un service, aucun accord d'envoi :
 * rien ne part. Le fichier de travail, dans le dossier privé du poste, est effacé avant de rendre le texte ; ni ligne, ni événement.
 */
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOCAL_STT_PASSAGES_SUFFIX } from '../../../core/contracts/api/recordings';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { DICTATION_MAX_MS, DICTATION_MAX_WAV_BYTES, localWavProblem } from '../../../core/providers/localStt';
import { engineReadiness, LocalSttError, runLocalTranscription } from './localEngine';

/** Au-delà, la dictée est abandonnée : taper la tâche va plus vite. */
const DICTATION_TIMEOUT_MS = 90_000;

/** Phrase dictée, prête pour l'ajout rapide : une seule ligne, sans le point final que le moteur ajoute. */
export const dictatedPhrase = (text: string): string => text.replace(/\s+/g, ' ').trim().replace(/(?<!\.)\.$/, '');

export async function dictate(wav: Uint8Array, privateDir: string): Promise<{ text: string }> {
  if (wav.byteLength > DICTATION_MAX_WAV_BYTES) throw new PosError('VALIDATION', 'Cette dictée est trop longue : une minute au plus.');
  const problem = localWavProblem(wav);
  if (problem) throw new PosError('VALIDATION', `Le son dicté est refusé (${problem}).`);
  const ready = engineReadiness();
  if (!ready.ok) throw new PosError('CONFLICT', ready.runtime ? 'Le modèle de transcription n’est pas installé sur ce poste.' : 'Le moteur de transcription n’est pas installé sur ce poste.');
  const path = join(privateDir, `${newId()}.wav`);
  try {
    writeFileSync(path, wav, { flag: 'wx', mode: 0o600 });
    const out = await runLocalTranscription({ wavPath: path, language: 'fr', maxSeconds: DICTATION_MAX_MS / 1000 + 1, threads: 2 }, DICTATION_TIMEOUT_MS);
    return { text: dictatedPhrase(out.text) };
  } catch (e) {
    if (e instanceof PosError) throw e;
    throw new PosError('CONFLICT', e instanceof LocalSttError ? `La dictée n’a pas été lue : ${e.message}` : 'La dictée n’a pas été lue. Recommencez, ou écrivez la tâche.');
  } finally {
    rmSync(path, { force: true });
    // Le moteur y note chaque passage au fur et à mesure : le texte dicté ne reste pas non plus.
    rmSync(path + LOCAL_STT_PASSAGES_SUFFIX, { force: true });
  }
}
