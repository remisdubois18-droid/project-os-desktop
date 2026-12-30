/** « Reprendre ce texte… » sur une ligne de l'Historique qui a changé un long texte (D-1362). Rien sur les autres. */
import { useState } from 'react';
import type { HistoryEvent } from '../../../core/contracts/entities';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import { Button, formatDateTime } from '../../components/ui';
import { pastTexts, type PastText } from './past-texts';
import { PastTextDialog } from './PastTextDialog';

/** La fiche ouverte, qui tient elle-même le texte de ses champs ; un texte de réunion s'écrit toujours directement. */
export interface OpenSheet {
  textOf: (field: string) => string;
  /** Ce champ a une saisie pas encore enregistrée : elle n'est pas dans l'Historique. */
  isUnsaved: (field: string) => boolean;
  take: (field: string, text: string) => void;
}

export function PastTextButtons({ ev, type, sheet }: { ev: HistoryEvent; type: ObjectTypeDef | undefined; sheet?: OpenSheet | undefined }) {
  const [past, setPast] = useState<PastText | null>(null);
  const texts = pastTexts(ev, type);
  if (texts.length === 0) return null;
  const at = past?.place;
  const held = sheet && at?.kind === 'field' ? { now: sheet.textOf(at.field), isUnsaved: sheet.isUnsaved(at.field), onTake: (text: string) => sheet.take(at.field, text) } : {};
  return (
    <span className="past-text-buttons">
      {texts.map((t) => (
        <Button key={t.label} size="sm" variant="ghost" aria-label={`Reprendre ce texte : ${t.label}, ${formatDateTime(ev.at)}`} onClick={() => setPast(t)}>
          {texts.length === 1 ? 'Reprendre ce texte…' : `Reprendre « ${t.label} »…`}
        </Button>
      ))}
      {past && <PastTextDialog past={past} when={`le ${formatDateTime(ev.at)}${ev.actorName ? ` par ${ev.actorName}` : ''}`} {...held} onClose={() => setPast(null)} />}
    </span>
  );
}
