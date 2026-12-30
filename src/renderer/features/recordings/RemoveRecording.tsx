/**
 * Supprimer un enregistrement à la main et en garder une copie (D-1246, UC-31). Une personne qui demande l'effacement de sa voix
 * n'a pas à attendre la durée de conservation : le son, les transcriptions (toutes leurs versions portent les mêmes paroles) ou les
 * deux partent d'un geste confirmé. Après un retrait d'accord, l'écran propose la suppression de ce qui reste de la réunion.
 */
import { useId, useState } from 'react';
import type { MeetingRecordingState, RecordingRemoval, RecordingRemoved, RecordingSummary } from '../../../core/contracts/api/recordings';
import { portableFileName } from '../../../core/domain/archive-paths';
import { call } from '../../api/client';
import { ErasedCopiesNotice } from '../../components/erased-copies';
import { plural } from '../../components/text';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';

export interface Remaining {
  sounds: number;
  /** Versions de transcription encore lisibles. */
  texts: number;
}

/** Ce qui reste des paroles de ces enregistrements. */
export function remainingOf(recs: readonly Pick<RecordingSummary, 'source' | 'audioDeletedAt' | 'transcripts'>[]): Remaining {
  return {
    sounds: recs.filter((r) => r.source !== 'transcript' && !r.audioDeletedAt).length,
    texts: recs.reduce((n, r) => n + r.transcripts.filter((t) => !t.deletedAt).length, 0),
  };
}

const texts = (n: number) => (n > 1 ? `les transcriptions (${n} versions)` : 'la transcription');
const sounds = (n: number) => (n > 1 ? `les ${n} sons` : 'le son');
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Choix proposés selon ce qui reste ; un seul choix : rien à demander, la fenêtre dit ce qui part. */
export function removalChoices(left: Remaining): { what: RecordingRemoval; label: string }[] {
  if (left.sounds && left.texts) {
    return [
      { what: 'all', label: `${capital(sounds(left.sounds))} et ${texts(left.texts)}` },
      { what: 'audio', label: `${capital(sounds(left.sounds))} seulement` },
      { what: 'transcripts', label: `${capital(texts(left.texts))} seulement` },
    ];
  }
  return left.sounds ? [{ what: 'audio', label: capital(sounds(left.sounds)) }] : left.texts ? [{ what: 'transcripts', label: capital(texts(left.texts)) }] : [];
}

/** Message après la suppression : ce qui est parti, et ce qui attend encore. */
export function removedSentence(r: RecordingRemoved): string {
  const parts = [...(r.sounds ? [plural(r.sounds, 'son supprimé', 'sons supprimés')] : []), ...(r.transcripts ? [plural(r.transcripts, 'texte de transcription supprimé', 'textes de transcription supprimés')] : [])];
  if (parts.length === 0) return 'Il ne restait rien à supprimer.';
  const wait = r.pending ? ` ${plural(r.pending, 'fichier son n’a pas pu être retiré du disque : il n’est plus lisible ici, et Project OS réessaiera', 'fichiers son n’ont pas pu être retirés du disque : ils ne sont plus lisibles ici, et Project OS réessaiera')} à la prochaine ouverture.` : '';
  return `${parts.join(', ')}.${wait}`;
}

export function RemoveRecordingDialog({ recs, title, onClose, onRemoved }: { recs: readonly RecordingSummary[]; title: string; onClose: () => void; onRemoved: (r: RecordingRemoved) => void }) {
  const uid = useId();
  const choices = removalChoices(remainingOf(recs));
  const [what, setWhat] = useState<RecordingRemoval>(choices[0]?.what ?? 'all');
  const { busy, error, run } = useRunner({ once: true });
  const remove = () =>
    run(async () => {
      const r = await call('recordings.remove', { recordingIds: recs.map((x) => x.id), what });
      onRemoved(r);
      return r;
    }, removedSentence);
  return (
    <Modal
      title={title}
      onClose={onClose}
      ownQuestion
      footer={
        <>
          <Button onClick={onClose} data-autofocus>
            Garder
          </Button>
          <Button variant="danger" disabled={busy || choices.length === 0} onClick={() => void remove()}>
            Supprimer définitivement
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      {choices.length > 1 ? (
        <fieldset className="recordings-box">
          <legend>Supprimer</legend>
          {choices.map((c) => (
            <label key={c.what} className="recordings-check">
              <input type="radio" name={`${uid}-what`} value={c.what} checked={what === c.what} onChange={() => setWhat(c.what)} /> {c.label}
            </label>
          ))}
        </fieldset>
      ) : (
        choices.map((c) => (
          <p key={c.what}>
            <strong>À supprimer :</strong> {c.label.charAt(0).toLowerCase() + c.label.slice(1)}.
          </p>
        ))
      )}
      <p>Rien ne pourra être récupéré dans Project OS.</p>
      <ul className="small">
        {what !== 'audio' && <li>Les citations des actions tirées du texte partent avec lui. Les actions, elles, restent.</li>}
        <li>Vos notes et le compte rendu restent. Relisez-les si une personne demande l’effacement de ses paroles.</li>
        <li>Le nom du fichier, sa date et l’auteur de la suppression restent affichés.</li>
      </ul>
    </Modal>
  );
}

/** Bas de la carte d'un enregistrement : copie du son, suppression. Rien quand il ne reste ni son ni texte. */
export function RecordingFiles({ rec, onChanged }: { rec: RecordingSummary; onChanged: () => void }) {
  const [asking, setAsking] = useState(false);
  const [erasedAt, setErasedAt] = useState<string | null>(null);
  const { busy, error, run } = useRunner({ once: true });
  const left = remainingOf([rec]);
  const copy = () =>
    run(
      async () => {
        const dot = rec.fileName.lastIndexOf('.');
        const [stem, ext] = dot > 0 ? [rec.fileName.slice(0, dot), rec.fileName.slice(dot + 1)] : [rec.fileName, 'wav'];
        const target = await call('shell.chooseSaveTarget', { title: 'Enregistrer une copie du son', defaultPath: `${portableFileName(stem, 'Son de la réunion', 120)}.${ext}`, filters: [{ name: 'Son ou vidéo', extensions: [ext] }] });
        return target && (await call('recordings.exportAudio', { recordingId: rec.id, targetPath: target.path, overwrite: target.replaceConfirmed }));
      },
      (r) => (r ? `Copie enregistrée : ${r.path}. Elle n’est pas chiffrée : gardez-la en lieu sûr.` : ''),
    );
  return (
    <div data-recording-files>
      <ErrorBanner error={error} />
      {(left.sounds > 0 || left.texts > 0) && (
        <div className="recordings-actions">
          {left.sounds > 0 && (
            <Button size="sm" disabled={busy} onClick={() => void copy()}>
              Enregistrer une copie du son…
            </Button>
          )}
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => setAsking(true)}>
            {left.sounds > 0 ? 'Supprimer cet enregistrement…' : 'Supprimer cette transcription…'}
          </Button>
        </div>
      )}
      {erasedAt && <ErasedCopiesNotice at={erasedAt} onClose={() => setErasedAt(null)} />}
      {asking && (
        <RemoveRecordingDialog
          recs={[rec]}
          title={left.sounds > 0 ? 'Supprimer cet enregistrement ?' : 'Supprimer cette transcription ?'}
          onClose={() => setAsking(false)}
          onRemoved={(r) => {
            setAsking(false);
            setErasedAt(r.at);
            onChanged();
          }}
        />
      )}
    </div>
  );
}

/** Accord retiré ou refusé alors que des paroles restent : les supprimer, sans attendre la durée de conservation. */
export function LeftAfterWithdrawal({ state, onChanged }: { state: Pick<MeetingRecordingState, 'recordingConsent' | 'consents' | 'recordings'>; onChanged: () => void }) {
  const [asking, setAsking] = useState(false);
  const recs = state.recordings.filter((r) => {
    const x = remainingOf([r]);
    return x.sounds + x.texts > 0;
  });
  const decided = state.consents.filter((c) => c.kind === 'recording');
  if (state.recordingConsent || !recs.length || !decided.some((c) => c.decision !== 'granted')) return null;
  return (
    <>
      <div className="banner banner-warning" role="status" data-left-after-withdrawal>
        <p>
          L’accord d’enregistrement n’est plus donné. {recs.length > 1 ? `${recs.length} enregistrements de cette réunion restent` : 'Un enregistrement de cette réunion reste'} sur ce poste. Rien n’est envoyé, mais les paroles y sont toujours.
        </p>
        <div className="recordings-actions">
          <Button size="sm" onClick={() => setAsking(true)}>
            {recs.length > 1 ? 'Supprimer ces enregistrements…' : 'Supprimer cet enregistrement…'}
          </Button>
        </div>
      </div>
      {/* Hors de l’encadré : la fenêtre en prendrait les couleurs, et un lecteur d’écran l’annoncerait comme un message. */}
      {asking && (
        <RemoveRecordingDialog
          recs={recs}
          title={recs.length > 1 ? 'Supprimer les enregistrements de cette réunion ?' : 'Supprimer cet enregistrement ?'}
          onClose={() => setAsking(false)}
          onRemoved={() => {
            setAsking(false);
            onChanged();
          }}
        />
      )}
    </>
  );
}
