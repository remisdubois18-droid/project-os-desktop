/**
 * Qui a parlé (D-1073) : séparation des voix d'un enregistrement déjà transcrit, par le moteur du poste. Le son préparé est
 * écrit dans le dossier privé du poste le temps du calcul, puis effacé ; le moteur ne rend que des tours de parole numérotés.
 */
import { join } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { LOCAL_STT_MAX_WAV_BYTES, localWavProblem } from '../../../core/providers/localStt';
import { rmSync, writeFileSync } from '../../util/fs';
import { startTranscriptionRun } from '../../util/transcription-run';
import { LocalSttError, runVoiceSeparation } from '../providers/localEngine';

export async function separateTurns(p: { recordingId: string; wav: Uint8Array; voices: number | null; privateDir: string }) {
  if (p.wav.byteLength > LOCAL_STT_MAX_WAV_BYTES) throw new PosError('VALIDATION', 'Le son préparé est trop long : les voix n’ont pas été séparées.');
  const problem = localWavProblem(p.wav);
  if (problem) throw new PosError('VALIDATION', `Le son préparé est refusé (${problem}).`);
  const run = startTranscriptionRun({ recordingId: p.recordingId, audioSeconds: Math.max(0, p.wav.byteLength - 44) / 32000 });
  const wavPath = join(p.privateDir, `${newId()}.wav`);
  try {
    writeFileSync(wavPath, p.wav, { flag: 'wx', mode: 0o600 });
    return await runVoiceSeparation({ wavPath, voices: p.voices }, { progress: (done, of, phase) => run.update(phase === 'voices' ? 'voices' : 'loading', done, of), onCancelable: (cancel) => run.onCancel(cancel) });
  } catch (e) {
    if (e instanceof LocalSttError && e.kind === 'cancelled') throw new PosError('CANCELLED', 'Reconnaissance des voix annulée : le texte n’a pas changé.', { kind: 'cancelled' });
    if (e instanceof LocalSttError) throw new PosError('CONFLICT', `Les voix n’ont pas pu être séparées : ${e.message}`, { kind: e.kind });
    throw e;
  } finally {
    rmSync(wavPath, { force: true });
    run.finish();
  }
}
