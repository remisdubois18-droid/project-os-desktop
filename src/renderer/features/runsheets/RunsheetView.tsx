/**
 * Un déroulé (D-790) : la préparation, puis le jour J. En cours, le haut de la page dit ce qui se fait maintenant et ce qui vient ; le tableau
 * montre l'heure prévue, l'heure réelle et l'heure attendue. Un seul bouton principal : le prochain geste.
 */
import { useState, type ReactNode } from 'react';
import type { Item, Project } from '../../../core/contracts/entities';
import { delayText, durationText, runsheetTiming, stepWord, type StepTiming } from '../../../core/runsheets/forecast';
import { RUNSHEET_STATE_LABELS, runsheetState, type Runsheet, type RunsheetStep, type RunsheetTrack } from '../../../core/runsheets/model';
import { call } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import { Sign } from '../../components/icons';
import { KeyFigures } from '../../components/KeyFigures';
import { MenuButton, type MenuEntry } from '../../components/Menu';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { Badge, Button, EmptyState, ErrorBanner } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { dayOf, dayText, hourOf, STATE_TONES, stoppedWord, useNow } from './data';
import { CorrectDialog, SheetDialog, ShiftDialog, SkipDialog, StepDialog } from './dialogs';
import './runsheets.css';

/** Le lancement devient le geste principal douze heures avant le début prévu. */
const LAUNCH_SOON_MS = 12 * 3_600_000;

type Open =
  | { kind: 'edit' | 'copy' }
  | { kind: 'step'; track: RunsheetTrack; step?: RunsheetStep }
  | { kind: 'shift' | 'skip' | 'correct'; step: RunsheetStep };

interface Props {
  sheet: Runsheet;
  project: Pick<Project, 'id' | 'code' | 'name'>;
  writable: boolean;
  removable: boolean;
  /** Éléments à qui lier le déroulé. */
  items: readonly Pick<Item, 'id' | 'ref' | 'title'>[];
  onOpenItem?: (id: string) => void;
  /** Montre un autre déroulé (copie), ou aucun (suppression). */
  onShow(id: string | null): void;
}

export function RunsheetView({ sheet, project, writable, removable, items, onOpenItem, onShow }: Props) {
  const runner = useRunner({ once: true });
  const [open, setOpen] = useState<Open | null>(null);
  const state = runsheetState(sheet);
  const live = state === 'running' || state === 'back';
  const now = useNow(sheet.endedAt === null);
  const timing = runsheetTiming(sheet, now);
  const day = dayOf(sheet.startAt);
  const id = sheet.id;
  const act = writable && sheet.endedAt === null;
  const backSteps = sheet.steps.filter((s) => s.track === 'back').length;
  const soon = timing.main.length > 0 && now >= Date.parse(sheet.startAt) - LAUNCH_SOON_MS;

  const step = (method: 'startStep' | 'endStep' | 'reopenStep' | 'removeStep', s: RunsheetStep) => void runner.run(() => call(`runsheet.${method}`, { id, stepId: s.id }));
  const launch = async () => {
    const early = Math.round((Date.parse(sheet.startAt) - Date.now()) / 60_000);
    const when = early > 0 ? `Le début est prévu dans ${durationText(early)}. ` : '';
    if (await askConfirm({ title: 'Lancer le déroulé ?', message: `${when}L’heure de lancement sera notée, et le début prévu ne changera plus.`, confirmLabel: 'Lancer', cancelLabel: 'Annuler', danger: false })) void runner.run(() => call('runsheet.start', { id }));
  };
  const goBack = async (gate?: RunsheetStep) => {
    const message = backSteps > 0 ? 'Les étapes qui restent ne seront pas faites. Celles du retour en arrière commencent maintenant.' : 'Les étapes qui restent ne seront pas faites. Aucune étape de retour en arrière n’est préparée : vous pourrez en ajouter.';
    if (!(await askConfirm({ title: 'Revenir en arrière ?', message, confirmLabel: 'Revenir en arrière', cancelLabel: 'Annuler' }))) return;
    void runner.run(() => (gate ? call('runsheet.decide', { id, stepId: gate.id, decision: 'back' }) : call('runsheet.goBack', { id })));
  };
  const close = async () => {
    const left = timing.total - timing.settled;
    const message = left > 0 ? `${left === 1 ? 'Une étape n’est pas faite' : `${left} étapes ne sont pas faites`}. Le déroulé se terminera sans ${left === 1 ? 'elle' : 'elles'}.` : 'Toutes les étapes sont faites.';
    if (await askConfirm({ title: 'Terminer le déroulé ?', message, confirmLabel: 'Terminer le déroulé', cancelLabel: 'Annuler', danger: false })) void runner.run(() => call('runsheet.close', { id }), 'Déroulé terminé');
  };
  const remove = async () => {
    if (!(await askConfirm({ title: 'Supprimer ce déroulé ?', message: `« ${sheet.title} », ses étapes et ses heures réelles sont supprimés. Ce geste ne s’annule pas.`, confirmLabel: 'Supprimer', cancelLabel: 'Annuler' }))) return;
    if (await runner.run(() => call('runsheet.remove', { id }), 'Déroulé supprimé')) onShow(null);
  };

  const untouched = sheet.steps.every((s) => s.startedAt === null && s.endedAt === null);
  const entries: MenuEntry[] = [
    ...(act ? [{ key: 'edit', label: 'Modifier le déroulé…', onSelect: () => setOpen({ kind: 'edit' }) }] : []),
    ...(writable ? [{ key: 'copy', label: 'Copier le déroulé…', onSelect: () => setOpen({ kind: 'copy' }) }] : []),
    ...(act && state === 'running' ? [{ key: 'back', label: 'Revenir en arrière…', separatorBefore: true, onSelect: () => void goBack() }] : []),
    ...(writable && (sheet.endedAt !== null || (state === 'running' && untouched) || (state === 'back' && !sheet.steps.some((s) => s.decision === 'back' || (s.track === 'back' && (s.startedAt !== null || s.endedAt !== null)))))
      ? [{ key: 'reopen', label: sheet.endedAt !== null ? 'Rouvrir le déroulé' : state === 'back' ? 'Annuler le retour en arrière' : 'Remettre en préparation', onSelect: () => void runner.run(() => call('runsheet.reopen', { id })) }]
      : []),
    ...(writable && removable ? [{ key: 'remove', label: 'Supprimer le déroulé…', separatorBefore: true, onSelect: () => void remove() }] : []),
  ];

  const rowMenu = (t: StepTiming): MenuEntry[] => {
    const s = t.step;
    const timed = s.startedAt !== null || s.endedAt !== null;
    const current = s.track === 'main' ? state === 'running' : state === 'back';
    return [
      ...(act && t.state !== 'dropped' ? [{ key: 'edit', label: 'Modifier…', onSelect: () => setOpen({ kind: 'step', track: s.track, step: s }) }] : []),
      ...(act && t.state === 'todo' ? [{ key: 'shift', label: 'Décaler la suite…', onSelect: () => setOpen({ kind: 'shift', step: s }) }] : []),
      ...(act && current && t.state === 'todo' && s.kind === 'step' ? [{ key: 'start', label: 'Commencer l’étape', onSelect: () => step('startStep', s) }, { key: 'done', label: 'Marquer faite', onSelect: () => step('endStep', s) }] : []),
      ...(act && current && (t.state === 'todo' || t.state === 'running') ? [{ key: 'skip', label: 'Passer l’étape…', onSelect: () => setOpen({ kind: 'skip', step: s }) }] : []),
      ...(writable && timed ? [{ key: 'correct', label: 'Heures réelles et note…', onSelect: () => setOpen({ kind: 'correct', step: s }) }] : []),
      ...(act && timed && (current || s.decision === 'back') ? [{ key: 'reopen', label: s.kind === 'gate' ? 'Annuler la décision' : 'Remettre à faire', onSelect: () => step('reopenStep', s) }] : []),
      ...(act && !timed ? [{ key: 'remove', label: 'Supprimer l’étape', separatorBefore: true, onSelect: () => step('removeStep', s) }] : []),
    ];
  };

  const row = (t: StepTiming) => {
    const s = t.step;
    const late = t.delayMin !== null && t.delayMin > 0 && t.state !== 'dropped';
    const menu = rowMenu(t);
    return (
      <tr key={s.id} className={`runsheet-row is-${t.state}`} data-step={s.title} data-state={t.state}>
        <td className="runsheet-hour">{t.plannedStart === null ? `+ ${durationText(s.offsetMin)}` : hourOf(t.plannedStart, day)}</td>
        <td className="runsheet-hour" data-actual>
          {t.start !== null && (t.state === 'done' || t.state === 'running') ? (
            <>
              {hourOf(t.start, day)}
              {t.state === 'done' && s.kind === 'step' && t.end !== null && ` à ${hourOf(t.end, day)}`}
            </>
          ) : t.state === 'dropped' && s.startedAt !== null ? (
            hourOf(s.startedAt, day)
          ) : live && t.start !== null && late ? (
            <span className="muted">vers {hourOf(t.start, day)}</span>
          ) : (
            '—'
          )}
          {live || sheet.endedAt !== null ? late && <span className="runsheet-late">{delayText(t.delayMin!)}</span> : null}
        </td>
        <td>
          <span className="runsheet-title">
            {s.kind === 'gate' && (
              <span className="runsheet-gate">
                <Sign kind="blocked" /> Point de décision
              </span>
            )}
            {s.title}
          </span>
          {s.details && <span className="runsheet-text">{s.details}</span>}
          {s.note && <span className="runsheet-text">Note : {s.note}</span>}
        </td>
        <td>{s.assignee ?? <span className="muted">—</span>}</td>
        <td className="runsheet-hour">{durationText(s.durationMin)}</td>
        <td>
          <Badge tone={t.state === 'running' ? 'info' : s.decision === 'back' ? 'warning' : t.state === 'done' ? 'success' : undefined}>{stepWord(t)}</Badge>
        </td>
        <td className="runsheet-menu">{menu.length > 0 && <MenuButton label={<Sign kind="more" />} ariaLabel={`Gestes de « ${s.title} »`} bare floating size="sm" entries={menu} />}</td>
      </tr>
    );
  };
  const table = (rows: StepTiming[], label: string) => (
    <div className="table-wrap">
      <table className="table runsheet-table" aria-label={label}>
        <thead>
          <tr>
            <th scope="col">Prévu</th>
            <th scope="col">Réel</th>
            <th scope="col">Étape</th>
            <th scope="col">Responsable</th>
            <th scope="col">Durée</th>
            <th scope="col">État</th>
            <th scope="col">
              <span className="sr-only">Gestes</span>
            </th>
          </tr>
        </thead>
        <tbody>{rows.map(row)}</tbody>
      </table>
    </div>
  );
  const who = (s: RunsheetStep) => (s.assignee ? <span className="muted">{s.assignee}</span> : null);

  /** Le jour J : ce qui se fait maintenant, puis la suite. Le premier geste est le bouton principal. */
  const nowCard = (): ReactNode => {
    const gate = timing.next?.kind === 'gate' ? timing.next : null;
    const over = timing.total > 0 && timing.running.length === 0 && timing.next === null;
    const next = timing.next && (state === 'back' ? timing.back : timing.main).find((t) => t.step.id === timing.next!.id);
    return (
      <section className="runsheet-now" aria-label="Maintenant" data-testid="runsheet-now">
        {timing.running.map((s, i) => (
          <div key={s.id} className="runsheet-now-line">
            <span className="runsheet-now-what">
              <span className="muted">En cours depuis {hourOf(s.startedAt!, day)}</span>
              <strong>{s.title}</strong>
              {who(s)}
            </span>
            {act && (
              <Button variant={i === 0 ? 'primary' : 'secondary'} disabled={runner.busy} onClick={() => step('endStep', s)}>
                Terminer l’étape
              </Button>
            )}
          </div>
        ))}
        {next && (
          <div className="runsheet-now-line">
            <span className="runsheet-now-what">
              <span className="muted">
                {gate ? 'À décider' : 'Ensuite'}, prévu à {hourOf(next.plannedStart!, day)}
                {next.delayMin! > 0 && ` (${delayText(next.delayMin!)})`}
              </span>
              <strong>{next.step.title}</strong>
              {who(next.step)}
            </span>
            {act &&
              (gate ? (
                <span className="runsheet-choice">
                  <Button disabled={runner.busy} onClick={() => void goBack(gate)}>
                    On revient en arrière…
                  </Button>
                  <Button variant={timing.running.length === 0 ? 'primary' : 'secondary'} disabled={runner.busy} onClick={() => void runner.run(() => call('runsheet.decide', { id, stepId: gate.id, decision: 'continue' }))}>
                    On continue
                  </Button>
                </span>
              ) : (
                <Button variant={timing.running.length === 0 ? 'primary' : 'secondary'} disabled={runner.busy} onClick={() => step('startStep', next.step)}>
                  Commencer l’étape
                </Button>
              ))}
          </div>
        )}
        {(over || timing.total === 0) && (
          <div className="runsheet-now-line">
            <strong>{over ? 'Toutes les étapes sont faites.' : state === 'back' ? 'Aucune étape de retour en arrière n’est préparée.' : 'Ce déroulé n’a plus d’étape.'}</strong>
            {act && (
              <Button variant="primary" disabled={runner.busy} onClick={() => void close()}>
                Terminer le déroulé
              </Button>
            )}
          </div>
        )}
      </section>
    );
  };

  const tone = timing.delayMin > 0 ? ('warning' as const) : undefined;
  return (
    <article className="runsheet" data-testid="runsheet" aria-label={sheet.title}>
      <header className="runsheet-head">
        <div>
          <h2>{sheet.title}</h2>
          <p className="muted">
            <Badge tone={STATE_TONES[state]}>{RUNSHEET_STATE_LABELS[state]}</Badge> Début prévu le {dayText(sheet.startAt)} à {hourOf(sheet.startAt)}
            {sheet.startedAt !== null && `, lancé à ${hourOf(sheet.startedAt, day)}`}
            {sheet.endedAt !== null && `, terminé à ${hourOf(sheet.endedAt, day)}`}.{' '}
            {sheet.itemId !== null &&
              (sheet.itemLabel === null ? (
                'L’élément lié est à la corbeille.'
              ) : onOpenItem ? (
                <button type="button" className="link-button" onClick={() => onOpenItem(sheet.itemId!)}>
                  {sheet.itemLabel}
                </button>
              ) : (
                sheet.itemLabel
              ))}
          </p>
          {stoppedWord(sheet) && (
            <p data-testid="runsheet-stopped">
              <Badge tone="warning">{stoppedWord(sheet)}</Badge> Les étapes de ce déroulé ne sont plus rappelées. Supprimez-le s’il ne sert plus.
            </p>
          )}
        </div>
        <div className="runsheet-actions">
          {sheet.steps.length > 0 && <RegisterExportButton register="runsheets" project={project} runsheetId={id} />}
          {entries.length > 0 && <MenuButton label="Autres gestes" floating entries={entries} />}
          {act && live && !(timing.next === null && timing.running.length === 0) && (
            <Button disabled={runner.busy} onClick={() => void close()}>
              Terminer le déroulé…
            </Button>
          )}
          {act && state === 'preparation' && timing.main.length > 0 && (
            <Button variant={soon ? 'primary' : 'secondary'} disabled={runner.busy} onClick={() => void launch()}>
              Lancer le déroulé…
            </Button>
          )}
        </div>
      </header>
      <ErrorBanner error={runner.error} />
      {sheet.notes && <p className="runsheet-notes">{sheet.notes}</p>}
      {(timing.total > 0 || state === 'back') && (
        <KeyFigures
          testId="runsheet"
          label="Où en est l’opération"
          figures={[
            ...(live ? [{ key: 'now', label: 'Il est', value: hourOf(now) }] : []),
            ...(timing.expectedEnd !== null
              ? [{ key: 'end', label: sheet.endedAt !== null ? 'Dernière étape finie' : live ? 'Fin attendue' : 'Fin prévue', value: hourOf(timing.expectedEnd, day), ...(live || sheet.endedAt !== null ? { note: `prévue à ${hourOf(timing.plannedEnd!, day)}, ${delayText(timing.delayMin)}`, tone } : {}) }]
              : []),
            { key: 'steps', label: state === 'back' || state === 'rolled_back' ? 'Étapes du retour' : 'Étapes', value: state === 'preparation' ? timing.total : `${timing.settled} sur ${timing.total}` },
          ]}
        />
      )}
      {live && nowCard()}

      <section aria-labelledby={`${id}-main`}>
        <div className="runsheet-section">
          <h3 id={`${id}-main`}>Étapes</h3>
          {act && state !== 'back' && timing.main.length > 0 && (
            <Button size={live ? 'sm' : undefined} variant={state === 'preparation' && !soon ? 'primary' : 'secondary'} onClick={() => setOpen({ kind: 'step', track: 'main' })}>
              Ajouter une étape
            </Button>
          )}
        </div>
        {timing.main.length > 0 ? (
          table(timing.main, 'Étapes du déroulé')
        ) : (
          <EmptyState
            title="Aucune étape"
            action={
              act && (
                <Button variant="primary" onClick={() => setOpen({ kind: 'step', track: 'main' })}>
                  Ajouter une étape
                </Button>
              )
            }
          >
            <p>Écrivez l’opération dans l’ordre : qui fait quoi, à quelle heure, et à quel moment on décide de continuer.</p>
          </EmptyState>
        )}
      </section>
      {(timing.main.length > 0 || timing.back.length > 0) && (
        <section aria-labelledby={`${id}-back`}>
          <div className="runsheet-section">
            <h3 id={`${id}-back`}>Si on revient en arrière</h3>
            {act && (
              <Button size="sm" onClick={() => setOpen({ kind: 'step', track: 'back' })}>
                Ajouter une étape de retour
              </Button>
            )}
          </div>
          {timing.back.length > 0 ? table(timing.back, 'Étapes du retour en arrière') : <p className="muted">Rien n’est préparé. Notez ici comment remettre l’ancienne situation, et en combien de temps.</p>}
        </section>
      )}

      {open?.kind === 'edit' && <SheetDialog projectId={project.id} mode="edit" from={sheet} start={sheet} items={items} onClose={() => setOpen(null)} onDone={() => setOpen(null)} />}
      {open?.kind === 'copy' && (
        <SheetDialog
          projectId={project.id}
          mode="copy"
          from={sheet}
          start={{ ...sheet, title: `${sheet.title} (répétition)` }}
          onClose={() => setOpen(null)}
          onDone={(r) => {
            setOpen(null);
            onShow(r.id);
          }}
        />
      )}
      {open?.kind === 'step' && <StepDialog sheet={sheet} track={open.track} {...(open.step ? { step: open.step } : {})} onClose={() => setOpen(null)} />}
      {open?.kind === 'shift' && <ShiftDialog sheet={sheet} step={open.step} onClose={() => setOpen(null)} />}
      {open?.kind === 'skip' && <SkipDialog sheet={sheet} step={open.step} onClose={() => setOpen(null)} />}
      {open?.kind === 'correct' && <CorrectDialog sheet={sheet} step={open.step} onClose={() => setOpen(null)} />}
    </article>
  );
}
