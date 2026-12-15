/**
 * Comment préparer le compte rendu (C1, UC-32) : « mes notes » (gabarit actuel), « le texte parlé » classé par point,
 * « un résumé rédigé par une IA ». Le choix reste à la personne ; rien n'est régénéré ni envoyé par ce bloc.
 */
import { useState } from 'react';
import type { MeetingDetail, MinutesMode as Mode, MinutesSourceInfo } from '../../../core/contracts/api/meetings';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, ErrorBanner } from '../../components/ui';
import { useRunner } from './common';
import { MinutesAiSummary, REACTIVATE_HINT, useSummaryConnections } from './MinutesAiSummary';
import { SpokenText } from './SpokenText';

export const MODE_LABELS: Record<Mode, string> = { notes: 'Mes notes', transcription: 'Le texte parlé', ia: 'Un résumé rédigé par une IA' };

export const MODE_HINTS: Record<Mode, string> = {
  notes: 'Le compte rendu reprend les notes que vous avez tapées, comme d’habitude.',
  transcription: 'Le texte de l’enregistrement est repris sous chaque point de l’ordre du jour. Vous indiquez où chaque point commence.',
  ia: 'Facultatif. Une section « Résumé proposé par une IA » est ajoutée, vide : rien n’est envoyé sans votre geste.',
};

export const NO_AI_REASON = 'Aucun service d’IA n’est activé pour les résumés : c’est facultatif, voir « Services d’IA ».';
export const NO_TRANSCRIPT_REASON = 'Aucune transcription de cette réunion sur ce poste.';

/** Raison pour laquelle un choix est grisé, `null` s'il est possible. */
export function disabledReason(mode: Mode, s: MinutesSourceInfo, aiReady: boolean): string | null {
  if (s.team) return mode === 'notes' ? null : 'Espace d’équipe : seul le brouillon tiré de vos notes est proposé (le texte parlé et le résumé restent sur le poste).';
  if (mode === 'transcription' && s.recordings.length === 0) return NO_TRANSCRIPT_REASON;
  if (mode === 'ia' && !aiReady) return NO_AI_REASON;
  return null;
}

/** Phrase sur le brouillon actuel : à partir de quel choix il a été préparé. */
export function draftBaseSentence(s: MinutesSourceInfo, hasDraft: boolean): string | null {
  if (!hasDraft || !s.draftBase) return null;
  const how = s.draftBase.mode === 'transcription' && s.draftBase.spokenIncluded ? 'du texte parlé' : s.draftBase.mode === 'ia' ? 'de vos notes, avec une section de résumé par une IA' : 'de vos notes';
  return `Le brouillon actuel a été préparé à partir ${how}.`;
}

export function MinutesMode({ detail, onChanged }: { detail: MeetingDetail; onChanged: () => void }) {
  const meetingId = detail.meeting.id;
  const src = useQuery(() => call('meetings.minutesSource', { meetingId }), [meetingId, detail.meeting.rev]);
  const { run, error, busy } = useRunner();
  const ai = useSummaryConnections();
  const aiReady = ai.connections.length > 0;
  const [asDefault, setAsDefault] = useState(false);
  const [open, setOpen] = useState<boolean | null>(null);
  const s = src.data;
  if (!s) return null;
  const hasSpoken = s.recordings.length > 0 && !s.team;
  const expanded = open ?? (s.effectiveMode !== 'notes' || s.chosenMode !== null && s.chosenMode !== 'notes' || hasSpoken);
  const current = s.chosenMode ?? s.effectiveMode;
  const editable = detail.editable.content;
  const change = async (mode: Mode) => {
    const r = await run(() => call('meetings.setMinutesMode', { meetingId, mode, ...(s.selectedRecordingId ? { recordingId: s.selectedRecordingId } : {}), ...(asDefault && mode !== 'ia' ? { asDefault: true } : {}) }));
    if (r) {
      src.reload();
      onChanged();
    }
  };
  const refresh = () => {
    src.reload();
    onChanged();
  };
  const base = draftBaseSentence(s, detail.minutesDraft !== null);
  return (
    <details className="meetings-block meetings-mode" open={expanded} onToggle={(e) => setOpen(e.currentTarget.open)} data-minutes-mode={s.effectiveMode}>
      <summary>
        <strong>Comment préparer ce compte rendu ?</strong> <Badge tone="neutral">{MODE_LABELS[s.effectiveMode]}</Badge>
      </summary>
      <ErrorBanner error={error} />
      <fieldset className="meetings-mode-choices" disabled={busy || !editable}>
        <legend className="small muted">Votre choix pour cette réunion</legend>
        {(['notes', 'transcription', 'ia'] as const).map((mode) => {
          const why = disabledReason(mode, s, aiReady);
          const id = `meetings-mode-${mode}`;
          return (
            <div key={mode} className="meetings-mode-choice">
              <input type="radio" name="meetings-mode" id={id} aria-describedby={`${id}-d`} checked={current === mode} disabled={why !== null} onChange={() => void change(mode)} />
              <label htmlFor={id}>{MODE_LABELS[mode]}</label>
              <div id={`${id}-d`} className="small muted">
                {MODE_HINTS[mode]}
                {why && <> <em>{why}</em></>}
                {mode === 'ia' && !aiReady && !s.team && <> <em>{REACTIVATE_HINT}</em></>}
              </div>
            </div>
          );
        })}
        {!s.team && (
          <label className="small">
            <input type="checkbox" checked={asDefault || s.isDefault} disabled={current === 'ia'} onChange={(e) => setAsDefault(e.target.checked)} /> Utiliser ce choix pour mes prochaines réunions
          </label>
        )}
      </fieldset>
      {s.fallbackReason && (
        <p className="small" role="status">
          {s.fallbackReason}
        </p>
      )}
      {base && <p className="small" role="status">{base} Pour appliquer un nouveau choix, utilisez les boutons du brouillon ci-dessous.</p>}
      {!base && detail.minutesDraft === null && <p className="small muted">Le choix sera appliqué quand vous générerez le brouillon.</p>}
      {hasSpoken && <SpokenText detail={detail} source={s} onChanged={refresh} />}
      {current === 'ia' && !s.team && <MinutesAiSummary detail={detail} source={s} connections={ai.connections} onChanged={refresh} />}
    </details>
  );
}
