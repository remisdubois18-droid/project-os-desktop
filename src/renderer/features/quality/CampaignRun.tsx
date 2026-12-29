/**
 * « Dérouler les tests » (D-950, D-951 ; UC-16) : une fenêtre qui montre les tests d'une campagne l'un après l'autre. À gauche la liste, à droite ce qu'il
 * faut vérifier et ce qui a été constaté. « Réussi et suivant » note le résultat et passe au test suivant ; « En échec… » montre d'abord
 * l'anomalie déjà remplie, à relire, puis écrit les deux ensemble. Chaque résultat est un geste de la personne, par le passage ordinaire de la
 * méthode ; ni la campagne, ni le cas de test ne changent d'état.
 *
 * Ce qui est saisi pour un test non noté reste dans la fenêtre pendant qu'on en regarde un autre ; la fermeture demande avant de le perdre.
 */
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import type { FieldValue, FieldValues, Item } from '../../../core/contracts/entities';
import type { FieldDef } from '../../../core/contracts/method';
import { toIsoDate } from '../../../core/domain/dates';
import { changeField, isRequiredNow } from '../../../core/domain/field-rules';
import { isEmpty } from '../../../core/domain/fields';
import { findType } from '../../../core/domain/method-model';
import { hasItemRight, itemRightNote } from '../../../core/domain/project-writable';
import { referenceChoices } from '../../../core/domain/reference-choices';
import { anomalyDraft, campaignRun, nextToRun, openAnomalies, resultFields, testDetails, testerField, verdictOptions, verdictRefusals, type AnomalyDraft, type RunTest } from '../../../core/quality/campaign-run';
import { OUTCOME_LABELS, type Outcome, type OutcomeCounts } from '../../../core/quality/campaigns';
import type { QualityConfig } from '../../../core/quality/config';
import { withBatch } from '../../api/client';
import { FieldInput } from '../../components/FieldInput';
import { usePeople } from '../../components/people-context';
import { ProgressBar } from '../../components/progress-bar';
import { plural } from '../../components/text';
import { Badge, Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import type { ProjectContext } from '../types';
import { refused, undoVerdict, writeVerdict, type Written } from './run-write';
import type { QualityCall } from './prepare';

export const OUTCOME_TONE: Record<Outcome, string> = { passed: 'success', failed: 'danger', todo: 'neutral', cancelled: 'muted' };

/** Ce qui ouvre la fenêtre : une campagne, et au besoin un test précis, avec son anomalie à créer. */
export interface RunRequest {
  campaignId: string;
  executionId?: string;
  anomaly?: boolean;
}

/** « 4 tests passés sur 12 : 3 réussis, 1 en échec. » */
export function runSentence(c: OutcomeCounts): string {
  const said = [c.passed && plural(c.passed, 'réussi', 'réussis'), c.failed && `${c.failed} en échec`, c.cancelled && plural(c.cancelled, 'abandonné', 'abandonnés')].filter(Boolean);
  const done = c.total - c.todo;
  return `${plural(done, 'test passé', 'tests passés', 'Aucun test passé')} sur ${c.total}${said.length ? ` : ${said.join(', ')}` : ''}.`;
}

/** Texte du bouton d'une campagne. */
export const runLabel = (c: Pick<OutcomeCounts, 'todo' | 'total'>): string => (c.todo === 0 ? 'Revoir les tests' : c.todo === c.total ? 'Dérouler les tests' : 'Reprendre les tests');

const same = (a: FieldValue | undefined, b: FieldValue | undefined) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null) || (isEmpty(a) && isEmpty(b));
const differences = (fields: readonly FieldDef[], before: FieldValues, after: FieldValues): FieldValues =>
  Object.fromEntries(fields.filter((f) => !f.formula && !same(before[f.key], after[f.key])).map((f) => [f.key, after[f.key] ?? null]));

type Done = Written & { noted: Outcome | null };

export function CampaignRun({ ctx, config, request, onClose }: { ctx: ProjectContext; config: QualityConfig; request: RunRequest; onClose: () => void }) {
  const def = ctx.method.definition;
  // Ce que cette fenêtre vient d'écrire, en attendant que la page le relise : la version la plus récente compte.
  const [written, setWritten] = useState<ReadonlyMap<string, Item>>(new Map());
  const newer = (i: Item) => {
    const w = written.get(i.id);
    return w && w.rev > i.rev ? w : i;
  };
  const items = ctx.items.map(newer);
  const { tests, counts } = campaignRun(def, config, items, request.campaignId);
  const campaign = items.find((i) => i.id === request.campaignId);

  /** Test choisi ; `null` : le premier à exécuter. `end` : plus rien à passer, le bilan est montré. */
  const [chosen, setChosen] = useState<string | null>(request.executionId ?? null);
  const [end, setEnd] = useState(false);
  const [step, setStep] = useState<'result' | 'failing' | 'anomaly'>(request.anomaly ? 'anomaly' : 'result');
  const [drafts, setDrafts] = useState<ReadonlyMap<string, FieldValues>>(new Map());
  const [comment, setComment] = useState('');
  const [done, setDone] = useState<Done | null>(null);
  const [said, setSaid] = useState('');
  const [lastTester, setLastTester] = useState<string | null>(null);
  const me = usePeople()?.find((p) => p.self)?.name ?? null;
  const { run, error, setError, busy } = useRunner({ once: true });

  const currentId = end ? null : (chosen ?? nextToRun(tests));
  const current = tests.find((t) => t.execution.id === currentId) ?? null;
  const execution = current?.execution;
  const type = execution && findType(def, execution.typeKey);
  const tester = execution ? testerField(def, execution) : null;
  const typed = execution ? drafts.get(execution.id) : undefined;
  const values: FieldValues = { ...execution?.fields, ...typed };
  // Testeur : la personne de l'application, ou celle choisie au test d'avant ; visible, et modifiable, avant d'être écrit.
  if (current?.outcome === 'todo' && tester && isEmpty(execution!.fields[tester.key]) && !(typed && tester.key in typed)) values[tester.key] = lastTester ?? me;
  const options = execution ? verdictOptions(def, config, execution) : {};
  const anomalyKey = config.anomalies?.typeKey;
  const canAnomaly = !!anomalyKey && hasItemRight(ctx.project, def, anomalyKey);

  /** Compte les gestes : revenir au même test (« Annuler », « Rejouer ») rend aussi le focus au titre. */
  const [moves, setMoves] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  useEffect(() => {
    // À l'ouverture, la fenêtre place elle-même le focus ; ensuite chaque test est lu depuis son titre, et un échec commence par le constat.
    if (first.current) {
      first.current = false;
      return;
    }
    const field = step === 'result' ? null : heading.current?.parentElement?.querySelector<HTMLElement>('form :is(textarea, input[type="text"])');
    (field ?? heading.current)?.focus();
  }, [currentId, step, moves]);

  const goTo = (id: string | null) => {
    setChosen(id);
    setEnd(id === null);
    setMoves((n) => n + 1);
    setStep('result');
    setComment('');
    setError(null);
  };
  const setValue = (field: FieldDef, value: FieldValue) => {
    if (!type || !execution) return;
    const next = changeField(type.fields, values, field.key, value);
    // Le testeur proposé n'est pas une saisie : il ne compte que s'il est changé.
    const proposed = tester && field.key !== tester.key && !(typed && tester.key in typed) ? tester.key : null;
    setDrafts(new Map(drafts).set(execution.id, Object.fromEntries(Object.entries(differences(type.fields, execution.fields, next)).filter(([k]) => k !== proposed))));
  };

  const write = async (outcome: 'passed' | 'failed' | 'todo' | null, anomaly: { title: string; fields: FieldValues } | null) => {
    if (!current || !execution || !type) return;
    const to = outcome ? options[outcome]!.to : null;
    const saved = await run(async () => {
      const reasons = to ? verdictRefusals(def, execution, to, values, comment, toIsoDate(new Date())) : [];
      if (reasons.length > 0) throw refused(reasons);
      return withBatch((inBatch) =>
        writeVerdict(inBatch as QualityCall, {
          execution,
          changed: outcome === 'todo' ? {} : differences(type.fields, execution.fields, values),
          to,
          comment,
          anomaly: anomaly ? { typeKey: anomalyKey!, ...anomaly } : null,
        }),
      );
    });
    if (!saved) return;
    setWritten((was) => new Map(was).set(saved.execution.id, saved.execution));
    if (outcome !== 'todo') setDrafts((was) => new Map([...was].filter(([id]) => id !== execution.id)));
    if (outcome === 'passed' || outcome === 'failed') {
      const name = tester && saved.execution.fields[tester.key];
      if (typeof name === 'string' && name !== '') setLastTester(name);
    }
    setDone({ ...saved, noted: outcome });
    const result = outcome ? `${execution.ref} : ${OUTCOME_LABELS[outcome].toLowerCase()}.` : '';
    setSaid([result, saved.anomaly ? `Anomalie ${saved.anomaly.ref} créée.` : ''].filter(Boolean).join(' '));
    if (outcome === 'todo' || outcome === null) goTo(execution.id);
    else goTo(nextToRun(tests, execution.id));
  };
  const undo = async () => {
    if (!done) return;
    const back = await run(() => withBatch((inBatch) => undoVerdict(inBatch as QualityCall, done, done.noted !== null)));
    if (!back) return;
    setWritten((was) => new Map(was).set(back.execution.id, back.execution));
    setSaid(`${done.execution.ref} : ${done.noted ? 'résultat annulé' : 'anomalie retirée'}.${back.kept ? ` L’anomalie ${back.kept.ref} a été modifiée depuis : elle est gardée.` : ''}`);
    setDone(null);
    goTo(done.execution.id);
  };
  const undoNote = done?.anomaly ? itemRightNote(ctx.project, def, done.anomaly.typeKey, 'delete') : null;
  /** Le second clic d'un double clic tomberait sur le test suivant : il ne note rien. */
  const once = (act: () => void) => (e: MouseEvent) => {
    if (e.detail < 2) act();
  };

  const follow = current ? nextToRun(tests, current.execution.id) : null;
  const draft = execution && step !== 'result' && canAnomaly ? anomalyDraft(def, config, { ...execution, fields: values }, items) : null;
  const known = execution && canAnomaly ? openAnomalies(def, config, items, execution) : [];
  const needsComment = !!(options.passed?.commentRequired || options.failed?.commentRequired);
  const unsaved = [...drafts.values()].some((d) => Object.values(d).some((v) => !isEmpty(v)));
  const formId = 'campaign-run-anomaly';

  return (
    <Modal
      wide
      title={`Dérouler ${campaign ? `${campaign.ref} — ${campaign.title}` : 'la campagne'}`}
      onClose={onClose}
      unsaved={unsaved}
      footer={
        current && step !== 'result' ? (
          <>
            <Button disabled={busy} onClick={() => goTo(current.execution.id)}>
              Revenir au résultat
            </Button>
            <Button variant="primary" type="submit" form={formId} disabled={busy}>
              {step === 'anomaly' ? 'Créer l’anomalie' : 'Noter l’échec et suivant'}
            </Button>
          </>
        ) : (
          <>
            <Button className="footer-left" onClick={onClose}>
              Fermer
            </Button>
            {current && follow && (
              <Button variant="ghost" disabled={busy} onClick={() => goTo(follow)}>
                {current.outcome === 'todo' ? 'Passer ce test' : 'Test suivant'}
              </Button>
            )}
            {options.failed && (
              <Button disabled={busy} onClick={once(() => (canAnomaly ? (setError(null), setStep('failing')) : void write('failed', null)))}>
                {canAnomaly ? 'En échec…' : 'En échec et suivant'}
              </Button>
            )}
            {options.passed && (
              <Button variant="primary" disabled={busy} onClick={once(() => void write('passed', null))}>
                Réussi et suivant
              </Button>
            )}
          </>
        )
      }
    >
      <div className="campaign-run" data-quality="derouler">
        <div className="campaign-run-progress">
          <p>{runSentence(counts)}</p>
          <ProgressBar done={counts.total - counts.todo} counted={counts.total} />
        </div>
        <p className="campaign-run-said" role="status">
          {said && <span>{said}</span>}
          {done?.anomaly && (
            <Button size="sm" onClick={() => ctx.openItem(done.anomaly!.id)}>
              Ouvrir {done.anomaly.ref}
            </Button>
          )}
          {done && (
            <Button size="sm" disabled={busy || !!undoNote} title={undoNote ?? undefined} onClick={() => void undo()}>
              Annuler
            </Button>
          )}
        </p>
        <div className="campaign-run-body">
          <nav aria-label="Tests de la campagne">
            <ul>
              {tests.map((t) => (
                <li key={t.execution.id}>
                  <button type="button" aria-current={t.execution.id === currentId ? 'step' : undefined} data-run-test={t.execution.ref} data-outcome={t.outcome} disabled={busy} onClick={() => goTo(t.execution.id)}>
                    <span className="campaign-run-name">{t.test ? `${t.test.ref} ${t.test.title}` : t.execution.title}</span>
                    <Badge tone={OUTCOME_TONE[t.outcome]}>{OUTCOME_LABELS[t.outcome]}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <section aria-labelledby="campaign-run-title">
            <h3 id="campaign-run-title" ref={heading} tabIndex={-1}>
              {!current ? (counts.todo > 0 ? `${plural(counts.todo, 'test reste', 'tests restent')} à passer` : 'Tous les tests de la campagne sont passés') : current.test ? `${current.test.ref} — ${current.test.title}` : current.execution.title}
            </h3>
            {!current && <RunEnd counts={counts} onResume={counts.todo > 0 ? () => goTo(nextToRun(tests)) : null} />}
            {current && execution && step === 'result' && (
              <>
                <TestToDo test={current} def={def} openItem={ctx.openItem} />
                {current.outcome !== 'todo' && options.todo && !options.todo.commentRequired && (
                  <p>
                    <Button size="sm" disabled={busy} onClick={once(() => void write('todo', null))}>
                      {options.todo.label}
                    </Button>
                  </p>
                )}
                {known.length > 0 && <KnownAnomalies items={known} openItem={ctx.openItem} />}
                {(options.passed || options.failed) && resultFields(def, config, execution, values).map((f) => <RunField key={`${execution.id}-${f.key}`} f={f} all={type!.fields} values={values} items={items} selfId={execution.id} prefix="run" onChange={(v) => setValue(f, v)} />)}
                {needsComment && (
                  <FormField label="Commentaire" htmlFor="run-comment" required hint="Demandé par la méthode pour ce résultat. Gardé dans l’historique du test.">
                    <textarea id="run-comment" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
                  </FormField>
                )}
                {current.outcome === 'failed' && canAnomaly && (
                  <p>
                    <Button size="sm" disabled={busy} onClick={() => (setError(null), setStep('anomaly'))}>
                      Créer une anomalie…
                    </Button>
                  </p>
                )}
              </>
            )}
            {current && execution && draft && (
              <FailureForm
                key={`${execution.id}-${step}`}
                id={formId}
                draft={draft}
                all={findType(def, draft.typeKey)!.fields}
                items={items}
                known={known}
                openItem={ctx.openItem}
                always={step === 'anomaly'}
                result={
                  step === 'failing'
                    ? resultFields(def, config, execution, values)
                        .slice(0, 1)
                        .map((f) => <RunField key={f.key} f={f} all={type!.fields} values={values} items={items} selfId={execution.id} prefix="run" onChange={(v) => setValue(f, v)} />)
                    : null
                }
                onSend={(anomaly) => void write(step === 'failing' ? 'failed' : null, anomaly)}
              />
            )}
            <ErrorBanner error={error} title="Rien n’a été enregistré." />
          </section>
        </div>
      </div>
    </Modal>
  );
}

function RunField({ f, all, values, items, selfId, prefix, onChange }: { f: FieldDef; all: FieldDef[]; values: FieldValues; items: Item[]; selfId?: string; prefix: string; onChange: (v: FieldValue) => void }) {
  const id = `${prefix}-${f.key}`;
  return (
    <FormField label={f.label} htmlFor={id} hint={f.description} required={isRequiredNow(f, all, values)}>
      <FieldInput def={f} id={id} value={values[f.key]} siblings={values} referenceOptions={referenceChoices(items, f.refType, selfId)} onChange={onChange} />
    </FormField>
  );
}

function TestToDo({ test, def, openItem }: { test: RunTest; def: ProjectContext['method']['definition']; openItem: (id: string) => void }) {
  const details = testDetails(def, test.test);
  return (
    <>
      <p className="campaign-run-state">
        <Badge tone={OUTCOME_TONE[test.outcome]}>{OUTCOME_LABELS[test.outcome]}</Badge>
        <button type="button" className="link-button" onClick={() => openItem(test.execution.id)}>
          Ouvrir la fiche {test.execution.ref}
        </button>
      </p>
      {details.length > 0 && (
        <dl className="campaign-run-details">
          {details.map((d) => (
            <div key={d.key}>
              <dt>{d.label}</dt>
              <dd>{d.text}</dd>
            </div>
          ))}
        </dl>
      )}
      {!test.test && <p className="muted">Le cas de test n’est pas visible ici.</p>}
    </>
  );
}

function KnownAnomalies({ items, openItem }: { items: Item[]; openItem: (id: string) => void }) {
  return (
    <p data-quality="anomalies-connues">
      {plural(items.length, 'anomalie déjà ouverte', 'anomalies déjà ouvertes')} sur ce test :{' '}
      {items.map((a) => (
        <button key={a.id} type="button" className="link-button campaign-run-known" onClick={() => openItem(a.id)}>
          {a.ref} {a.title}
        </button>
      ))}
    </p>
  );
}

function RunEnd({ counts, onResume }: { counts: OutcomeCounts; onResume: (() => void) | null }) {
  return (
    <>
      <p>{runSentence(counts)}</p>
      {onResume ? (
        <Button variant="primary" onClick={onResume}>
          Reprendre
        </Button>
      ) : (
        <p className="muted">Choisissez un test dans la liste pour le relire ou le rejouer. Le procès-verbal se demande sur la ligne de la campagne.</p>
      )}
    </>
  );
}

/** Échec d'un test : le constat, puis l'anomalie déjà remplie, à relire. Déjà suivie par une anomalie ouverte, elle n'est pas cochée d'avance. */
function FailureForm(p: {
  id: string;
  draft: AnomalyDraft;
  all: FieldDef[];
  items: Item[];
  known: Item[];
  openItem: (id: string) => void;
  /** Échec déjà noté : l'anomalie seule, sans case à cocher. */
  always: boolean;
  result: ReactNode;
  onSend: (anomaly: { title: string; fields: FieldValues } | null) => void;
}) {
  const [wanted, setWanted] = useState(p.always || p.known.length === 0);
  const [title, setTitle] = useState(p.draft.title);
  // Seulement ce que la personne change : la description suit le constat tant qu'elle n'y touche pas.
  const [edits, setEdits] = useState<FieldValues>({});
  const [shown] = useState(p.draft.shown);
  const values = { ...p.draft.fields, ...edits };
  return (
    <form
      id={p.id}
      className="campaign-run-failure"
      onSubmit={(e) => {
        e.preventDefault();
        p.onSend(wanted ? { title, fields: values } : null);
      }}
    >
      {p.result}
      {p.known.length > 0 && <KnownAnomalies items={p.known} openItem={p.openItem} />}
      {!p.always && (
        <label className="checkbox">
          <input type="checkbox" checked={wanted} onChange={(e) => setWanted(e.target.checked)} /> Créer une anomalie{p.known.length > 0 ? ' de plus' : ''}
        </label>
      )}
      {wanted && (
        <fieldset data-quality="anomalie-remplie">
          <legend>Anomalie, déjà remplie</legend>
          <FormField label="Titre" htmlFor="run-anomaly-title" required>
            <input id="run-anomaly-title" type="text" required maxLength={500} value={title} onChange={(e) => setTitle(e.target.value)} />
          </FormField>
          {shown.map((f) => (
            <RunField
              key={f.key}
              f={f}
              all={p.all}
              values={values}
              items={p.items}
              prefix="run-anomaly"
              onChange={(v) => {
                const next = changeField(p.all, values, f.key, v);
                setEdits({ ...edits, ...differences(p.all, values, next) });
              }}
            />
          ))}
        </fieldset>
      )}
    </form>
  );
}
