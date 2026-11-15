/**
 * D229-CAPTURE-ARRET, point F3 de la revue de D229-CAPTURE-FERMETURE (UC-30, R-31).
 *
 * `RecordingService.dispose()` (fermeture de l'espace) est synchrone et lance la fermeture de chaque écrivain sans
 * l'attendre. Si cette fermeture échoue (`writer.abort` rejette : descripteur déjà invalide, disque retiré…), l'échec ne
 * doit laisser aucun rejet non traité (qui ferait tomber le processus principal selon le réglage de Node), et la
 * libération doit aller jusqu'au bout : micro désarmé et écrivain oublié pour chaque capture.
 */
import { describe, expect, it } from 'vitest';
import type { MediaGate } from '../../src/backend/app/media-gate';
import { RecordingService } from '../../src/backend/modules/recordings/service';
import type { AppendWriter } from '../../src/backend/util/files';
import type { WorkspaceSession } from '../../src/backend/workspace/session';

describe('D229-CAPTURE-ARRET (F3) : dispose() quand la fermeture d’un écrivain échoue', () => {
  it('aucun rejet non traité ; chaque micro désarmé, chaque écrivain fermé en gardant le partiel puis oublié', async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => void unhandled.push(reason);
    process.on('unhandledRejection', onUnhandled);
    try {
      const disarmed: string[] = [];
      const media: MediaGate = { armMicrophone: () => undefined, disarmMicrophone: (id) => void disarmed.push(id) };
      // Session jamais lue par `dispose()` : un objet vide suffit (tout accès à la base échouerait).
      const svc = new RecordingService({} as WorkspaceSession, () => Promise.reject(new Error('aucun appel imbriqué')), media);
      const aborts: { id: string; keepPartial: boolean | undefined }[] = [];
      const failing = (id: string): AppendWriter => ({
        partialPath: `/inexistant/${id}.project-os-partial`,
        size: 10,
        append: () => Promise.reject(new Error('non attendu')),
        finish: () => Promise.reject(new Error('non attendu')),
        abort: (o) => {
          aborts.push({ id, keepPartial: o?.keepPartial });
          return Promise.reject(new Error(`fermeture du descripteur refusée (${id})`));
        },
      });
      const writers = (svc as unknown as { writers: Map<string, AppendWriter> }).writers;
      writers.set('capture-a', failing('capture-a')).set('capture-b', failing('capture-b'));

      expect(() => svc.dispose()).not.toThrow();
      // Les rejets non traités sont signalés après la file des micro-tâches : deux tours de boucle laissent le temps.
      await new Promise((done) => setTimeout(done, 20));
      await new Promise((done) => setImmediate(done));

      expect(unhandled).toEqual([]);
      expect(aborts).toEqual([
        { id: 'capture-a', keepPartial: true },
        { id: 'capture-b', keepPartial: true },
      ]);
      expect(disarmed).toEqual(['capture-a', 'capture-b']);
      expect(writers.size).toBe(0);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });
});
