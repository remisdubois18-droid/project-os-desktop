/**
 * Section « Boutons » de la fiche d'une carte (T11a, UC-16, UC-37) : les boutons de carte du tableau où la carte est affichée, « Appuyer », le message
 * « Annuler » juste après, un bouton grisé garde sa phrase (`aria-describedby`). Un bouton qui archive passe par l'aperçu « Appliquer / Ne rien
 * faire ». Absente : carte à étapes, type absent de tout tableau Kanban, copie reçue. Projet clos, archivé ou carte supprimée : la section se lit, rien ne s'appuie. Aucun état de l'ancienne carte n'est gardé
 * (l'appelant pose `key={item.id}`). Un bouton ne change jamais l'étape de la carte ni un nombre du projet (D-66, D-69).
 */
import { useRef, useState } from 'react';
import type { ButtonRecord } from '../../../core/contracts/api/automations';
import type { LabelState } from '../../../core/contracts/api/labels';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { needsPreview, type ButtonSpec } from '../../../core/domain/automation-steps';
import { call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button } from '../../components/ui';
import { isCopy } from './copy-text';
import { ButtonEditorDialog } from './views/ButtonEditorDialog';
import { DueRepeatSection } from './DueRepeatSection';
import { PreviewDialog, RunMessage, type RunNote } from './views/AutomationsDialog';
import { useAutomations, type PreviewState } from './views/use-automations';
import type { ButtonContext } from './views/automation-run';
import { DUE_PAUSED_NOTE, DUE_PROJECT_PAUSED_NOTE } from './views/automation-due-messages';
import { RepeatRead } from './status-repeat/RepeatRead';
import { BUTTON_NEW_CARD, BUTTON_PRESS, BUTTON_READ_ONLY, CARD_NONE, CARD_SECTION, runDone, runRefused, undoSentence } from './views/automation-messages';
import './views/automation.css';
import { boardHolds, labelledCards } from '../../../core/domain/project-boards';
import { itemWritable } from '../../../core/domain/project-writable';

export function CardAutomations({ item, def, projectId, assignments, readOnly = false }: { /** Fiche en consultation : la répétition seule. */ readOnly?: boolean; item: Item; def: MethodDefinition; projectId: string; assignments: LabelState['assignments'] }) {
  const type = def.objectTypes.find((t) => t.key === item.typeKey);
  const view = def.views.find((v) => v.kind === 'kanban' && v.typeKeys.includes(item.typeKey));
  const project = useQuery(() => call('projects.get', { id: projectId }).then((d) => d?.project ?? null), [projectId]);
  const applicable = !!type && !type.workflow && !!view && project.data != null && !isCopy(project.data);
  const writable = applicable && !item.deletedAt && itemWritable(project.data!, def, item.typeKey);
  const ui = useAutomations({ projectId, viewKey: view?.key ?? '', def, skip: !applicable, writable });
  const [note, setNote] = useState<RunNote | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [editor, setEditor] = useState<ButtonContext | null>(null);
  const message = useRef<HTMLDivElement>(null);
  const focusMessage = () => window.setTimeout(() => message.current?.focus(), 30);
  if (!applicable || ui.hidden || !ui.ready || ui.state === null) return null;
  if (readOnly) return <RepeatRead itemId={item.id} state={ui.state} notes={{ repeatPaused: DUE_PAUSED_NOTE, projectPaused: DUE_PROJECT_PAUSED_NOTE }} />;

  // Boutons de tous les tableaux où est la carte, tableaux ajoutés au projet compris (D-606).
  const boards = new Set(def.views.filter((v) => v.kind === 'kanban' && boardHolds(v, labelledCards(v, assignments))(item)).map((v) => v.key));
  const buttons = ui.state.buttons.filter((b) => b.scope === 'card' && boards.has(b.viewKey) && b.archivedAt === null);
  const run = async (b: ButtonRecord, spec: ButtonSpec) => {
    setBusy(true);
    try {
      const r = await ui.press(b, spec, item.id);
      setPreview(null);
      if (!r.started) setNote({ text: runRefused(b.title, r.refusal ?? 'le bouton n’a pas pu démarrer'), undo: null });
      else setNote({ text: runDone(b.title, r), undo: r.run && r.effects.cards.length > 0 ? { run: r.run, button: b.title } : null });
    } catch (e) {
      setPreview(null);
      setNote({ text: runRefused(b.title, toApiError(e).message), undo: null });
    } finally {
      setBusy(false);
      focusMessage();
    }
  };
  const press = async (b: ButtonRecord) => {
    if (!b.spec) return;
    if (needsPreview(b.spec)) {
      setBusy(true);
      try {
        const p = await ui.preview(b, item.id);
        if (p) setPreview(p);
      } catch (e) {
        setNote({ text: runRefused(b.title, toApiError(e).message), undo: null });
        focusMessage();
      } finally {
        setBusy(false);
      }
    } else await run(b, b.spec);
  };
  const undo = async () => {
    if (!note?.undo) return;
    const { run: r, button } = note.undo;
    setBusy(true);
    try {
      setNote({ text: undoSentence(button, await ui.undo(r)), undo: null });
    } catch (e) {
      setNote({ text: toApiError(e).message, undo: null });
    } finally {
      setBusy(false);
      focusMessage();
    }
  };

  return (
    <section className="card-automations" data-testid="card-automations" aria-labelledby="card-automations-title">
      <h3 id="card-automations-title">{CARD_SECTION}</h3>
      {buttons.length === 0 && <p className="small muted">{CARD_NONE}</p>}
      <ul className="automation-list">
        {buttons.map((b) => {
          const reason = !b.spec ? 'Ce bouton est illisible : mettez-le de côté et recréez-le.' : ui.writable ? null : BUTTON_READ_ONLY;
          const why = `card-automation-why-${b.id}`;
          return (
            <li key={b.id} className="automation-row" data-testid="card-automation-row">
              <span className="automation-row-title">{b.title}</span>
              <Button size="sm" variant="primary" disabled={busy || reason !== null || b.paused} aria-describedby={reason !== null || b.paused ? why : undefined} onClick={() => void press(b)} data-testid="card-automation-press" aria-label={`${BUTTON_PRESS} : ${b.title}`}>
                {BUTTON_PRESS}
              </Button>
              {(reason !== null || b.paused) && (
                <span id={why} className="small automation-steps-line">
                  {reason ?? 'Ce bouton est en pause.'}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <RunMessage note={note} messageRef={message} busy={busy} onClose={() => setNote(null)} onUndo={() => void undo()} />
      {ui.writable && (
        <Button
          size="sm"
          data-testid="card-automation-new"
          onClick={() => void ui.board().then(setEditor)}
        >
          {BUTTON_NEW_CARD}
        </Button>
      )}
      {preview && <PreviewDialog state={preview} busy={busy} onApply={() => void run(preview.button, preview.spec)} onClose={() => setPreview(null)} />}
      {editor && (
        <ButtonEditorDialog
          scope="card"
          columns={editor.columns}
          templates={editor.templates}
          labelNames={editor.labels.map((l) => l.name)}
          onClose={() => setEditor(null)}
          onSave={async (title, spec) => {
            try {
              await ui.save({ scope: 'card', title, spec });
              setEditor(null);
              return null;
            } catch (e) {
              return toApiError(e).message;
            }
          }}
        />
      )}
      <DueRepeatSection item={item} def={def} projectId={projectId} ui={ui} writable={writable} />
    </section>
  );
}
