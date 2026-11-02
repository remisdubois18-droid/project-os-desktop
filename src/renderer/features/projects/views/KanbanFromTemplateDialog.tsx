/**
 * Fenêtre « Ajouter une carte depuis un modèle… » (T5b, UC-16, UC-37) : choix d'un modèle de carte (type, nombre de cases, étiquettes),
 * **titre prérempli et modifiable**, « Créer la carte ». La carte arrive en bas de la colonne. La limite de la colonne est dite ici,
 * jamais un refus. Affichage et saisie seulement : l'écran du tableau crée (par la suite d'opérations de la copie). Focus : à l'ouverture
 * sur le choix du modèle ; à la fin sur le message de résultat ; à la fermeture sur l'entrée du menu qui l'a ouverte (par `Modal`).
 */
import { useEffect, useRef, useState } from 'react';
import type { BoardTemplateRecord } from '../../../../core/contracts/api/boards';
import { cleanLine } from '../../../../core/domain/board-paste';
import { Button, FormField, Modal } from '../../../components/ui';
import {
  FROM_TEMPLATE_BOTTOM,
  FROM_TEMPLATE_BUSY,
  FROM_TEMPLATE_CANCEL,
  FROM_TEMPLATE_CHOOSE,
  FROM_TEMPLATE_CLOSE,
  FROM_TEMPLATE_CREATE,
  FROM_TEMPLATE_EMPTY_TITLE,
  FROM_TEMPLATE_NONE,
  FROM_TEMPLATE_STEPS,
  FROM_TEMPLATE_TITLE_FIELD,
  fromTemplateTitle,
  templateSummary,
} from './kanban-template-messages';

export interface FromTemplateOutcome {
  /** Phrases dites à la personne (carte créée, étiquettes retrouvées ou non, cases, rangement…). */
  sentences: string[];
  created: boolean;
}

export interface KanbanFromTemplateDialogProps {
  columnLabel: string;
  /** Modèles actifs, lisibles, dont le type est dans ce tableau. */
  templates: BoardTemplateRecord[];
  typeLabel: (typeKey: string) => string;
  hasSteps: (typeKey: string) => boolean;
  /** Phrase de limite de la colonne (déjà atteinte ou dépassée), ou `null`. */
  limitNote: string | null;
  create: (template: BoardTemplateRecord, title: string) => Promise<FromTemplateOutcome>;
  onClose: () => void;
}

export function KanbanFromTemplateDialog({ columnLabel, templates, typeLabel, hasSteps, limitNote, create, onClose }: KanbanFromTemplateDialogProps) {
  const [chosenId, setChosenId] = useState(templates[0]?.id ?? '');
  const chosen = templates.find((t) => t.id === chosenId) ?? templates[0] ?? null;
  const [title, setTitle] = useState(() => (chosen ? cleanLine(chosen.title) : ''));
  const [titleOf, setTitleOf] = useState(chosen?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<FromTemplateOutcome | null>(null);
  const [error, setError] = useState('');
  const result = useRef<HTMLDivElement>(null);
  // Le titre prérempli suit le modèle choisi tant qu'on ne l'a pas modifié à la main.
  if (chosen && titleOf !== chosen.id) {
    setTitleOf(chosen.id);
    setTitle(cleanLine(chosen.title));
  }
  useEffect(() => {
    if (outcome) result.current?.focus();
  }, [outcome]);

  const submit = async () => {
    if (!chosen || busy) return;
    const text = cleanLine(title);
    if (text === '') {
      setError(FROM_TEMPLATE_EMPTY_TITLE);
      return;
    }
    setError('');
    setBusy(true);
    try {
      setOutcome(await create(chosen, text));
    } finally {
      setBusy(false);
    }
  };

  const footer = outcome ? (
    <Button variant="primary" onClick={onClose} data-testid="from-template-close">
      {FROM_TEMPLATE_CLOSE}
    </Button>
  ) : (
    <>
      <Button onClick={onClose}>{FROM_TEMPLATE_CANCEL}</Button>
      <Button variant="primary" onClick={() => void submit()} disabled={!chosen || busy} {...(busy ? { 'aria-busy': true } : {})} data-testid="from-template-create">
        {busy ? FROM_TEMPLATE_BUSY : FROM_TEMPLATE_CREATE}
      </Button>
    </>
  );

  return (
    <Modal title={fromTemplateTitle(columnLabel)} onClose={onClose} footer={footer}>
      <div className="kanban-from-template" data-testid="from-template-dialog">
        {templates.length === 0 || !chosen ? (
          <p data-testid="from-template-none">{FROM_TEMPLATE_NONE}</p>
        ) : outcome ? (
          <div ref={result} tabIndex={-1} role="status" data-testid="from-template-result">
            {outcome.sentences.map((s, i) => (
              <p key={i}>{s}</p>
            ))}
          </div>
        ) : (
          <>
            <FormField label={FROM_TEMPLATE_CHOOSE} htmlFor="from-template-choice">
              <select id="from-template-choice" value={chosen.id} onChange={(e) => setChosenId(e.target.value)} data-autofocus data-testid="from-template-choice">
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} — {templateSummary(typeLabel(t.typeKey), t.entries.length, t.labelNames.length)}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label={FROM_TEMPLATE_TITLE_FIELD} htmlFor="from-template-title">
              <input id="from-template-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), void submit())} autoComplete="off" aria-invalid={error ? true : undefined} data-testid="from-template-title" />
            </FormField>
            {error && (
              <p role="alert" className="small">
                {error}
              </p>
            )}
            <p className="small muted">
              {FROM_TEMPLATE_BOTTOM}
              {hasSteps(chosen.typeKey) ? ` ${FROM_TEMPLATE_STEPS}` : ''}
            </p>
            {limitNote && (
              <p className="small" data-testid="from-template-limit">
                {limitNote}
              </p>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
