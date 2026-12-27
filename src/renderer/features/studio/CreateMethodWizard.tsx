/**
 * SM-25 : « Créer ma méthode » ouvre l'assistant en 7 pages (`WizardPages.tsx`) ; l'assistant ci-dessous, inchangé, reste accessible
 * par « Préciser davantage » (`DetailedWizard`). Les deux rendent un brouillon, jamais une version publiée.
 *
 * Assistant « Créer ma méthode » (E1-METHODE-GUIDEE, tranche guidée d'UC-07, sans relations) : une page à la fois, des questions
 * en mots simples, un récapitulatif, puis un brouillon ordinaire que l'éditeur actuel (« réglages détaillés ») ouvre tel quel.
 * Les réponses, la navigation et la création sont des fonctions pures de `guided-flow.ts` et `core/studio/guided.ts` ; ce fichier
 * ne contient que l'affichage et les gestes.
 */
import { useRef, useState } from 'react';
import {
  describeAnswers,
  emptyAnswers,
  FREE_BOARD_DASHBOARD_NOTE,
  infosOf,
  isFreeBoard,
  kindLabel,
  mainKind,
  offeredInfos,
  shownInfos,
  stageLabels,
  stagesOf,
  viewAvailability,
  type ExtraInfo,
  type GuidedAnswers,
  type GuidedGenre,
  type GuidedView,
  type InfoKind,
  type KindId,
  type StageKind,
  type StagePlan,
  type StandardInfo,
} from '../../../core/studio/guided';
import { FREE_BOARD_MESSAGE } from '../../../core/studio/simulation';
import type { WizardAnswers } from '../../../core/studio/wizard-model';
import { WORKFLOW_MODELS } from '../../../core/studio/workflow-models';
import { toApiError, type ApiError } from '../../api/client';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { afterLeaveGuards, useDirtyGuard } from '../../components/leave-guard';
import { uniqueMethodKey } from './CreateDialogs';
import {
  createGuidedMethod,
  eachLabel,
  infoKinds,
  nextPosition,
  normalizePosition,
  pageProblem,
  PAGE_TITLES,
  pluralLower,
  positionLabel,
  previousPosition,
  startPosition,
  withGenre,
  withInfo,
  withOtherNames,
  withStages,
  withView,
  type WizardPosition,
} from './guided-flow';
import { GUIDED_API, StepsWizard } from './WizardPages';
import './studio-guided.css';

const GENRE_CHOICES: { genre: GuidedGenre; label: string; hint?: string }[] = [
  { genre: 'action', label: 'Des actions' },
  { genre: 'decision', label: 'Des décisions' },
  { genre: 'risque', label: 'Des risques', hint: 'Risques : valeurs d’exemple à relire avant de vous en servir.' },
  { genre: 'document', label: 'Des documents' },
  { genre: 'reunion', label: 'Des réunions' },
  { genre: 'autre', label: 'Autre chose' },
];

const INFO_LABELS: Record<StandardInfo, string> = {
  description: 'Description',
  responsable: 'Responsable',
  echeance: 'Échéance',
  debut: 'Début',
  priorite: 'Priorité',
  lieu: 'Lieu',
  participants: 'Participants',
};

const INFO_KIND_CHOICES: { kind: InfoKind; label: string }[] = [
  { kind: 'text', label: 'Texte court' },
  { kind: 'longtext', label: 'Texte long' },
  { kind: 'number', label: 'Nombre' },
  { kind: 'date', label: 'Date' },
  { kind: 'boolean', label: 'Oui ou non' },
  { kind: 'enum', label: 'Liste de choix' },
  { kind: 'person', label: 'Personne' },
  { kind: 'url', label: 'Lien' },
];

const STAGE_KIND_CHOICES: { kind: StageKind; label: string }[] = [
  { kind: 'todo', label: 'Pas commencée' },
  { kind: 'active', label: 'En cours' },
  { kind: 'blocked', label: 'Bloquée' },
  { kind: 'done', label: 'Terminée' },
  { kind: 'cancelled', label: 'Abandonnée' },
];

const VIEW_CHOICES: { view: GuidedView; label: string }[] = [
  { view: 'list', label: 'Liste' },
  { view: 'kanban', label: 'Tableau (Kanban)' },
  { view: 'timeline', label: 'Planning' },
  { view: 'calendar', label: 'Calendrier' },
];

const STARTER_STAGES: StagePlan = {
  kind: 'custom',
  ordered: true,
  stages: [
    { name: 'À faire', kind: 'todo' },
    { name: 'En cours', kind: 'active' },
    { name: 'Terminée', kind: 'done' },
  ],
};

const infoLabel = (kind: KindId, info: StandardInfo): string => (kind === 'document' && info === 'responsable' ? 'Rédacteur' : INFO_LABELS[info]);

/* ------------------------------------------------------------------------------------------------------ Pages */

function NamePage({ a, onChange }: { a: GuidedAnswers; onChange: (a: GuidedAnswers) => void }) {
  return (
    <>
      <h3>Comment s’appelle votre méthode ?</h3>
      <FormField label="Nom de la méthode" htmlFor="wizard-name" required>
        <input id="wizard-name" value={a.name} maxLength={120} onChange={(e) => onChange({ ...a, name: e.target.value })} data-autofocus="true" />
      </FormField>
      <FormField label="À quoi sert-elle ? (facultatif)" htmlFor="wizard-description">
        <textarea id="wizard-description" rows={3} value={a.description} maxLength={5000} onChange={(e) => onChange({ ...a, description: e.target.value })} />
      </FormField>
    </>
  );
}

function GenresPage({ a, onChange }: { a: GuidedAnswers; onChange: (a: GuidedAnswers) => void }) {
  const names = a.otherNames;
  return (
    <>
      <h3>Que voulez-vous suivre dans vos projets ?</h3>
      <p className="muted">Cochez tout ce qui vous sert. Vous pourrez tout changer ensuite.</p>
      <fieldset className="wizard-group">
        <legend className="sr-only">Ce que vous voulez suivre</legend>
        {GENRE_CHOICES.map((c) => (
          <div key={c.genre} className="wizard-choice">
            <label className="checkbox">
              <input type="checkbox" checked={a.genres.includes(c.genre)} onChange={(e) => onChange(withGenre(a, c.genre, e.target.checked))} />
              {c.label}
            </label>
            {c.hint && <div className="hint">{c.hint}</div>}
          </div>
        ))}
      </fieldset>
      {a.genres.includes('autre') && (
        <fieldset className="wizard-group">
          <legend>Le nom de ce que vous suivez (trois au plus)</legend>
          {names.map((n, i) => (
            <div key={i} className="wizard-row">
              <label htmlFor={`wizard-other-${i}`} className="sr-only">
                Nom de ce que vous suivez ({i + 1})
              </label>
              <input id={`wizard-other-${i}`} value={n} maxLength={120} placeholder="Par exemple : Contrat" onChange={(e) => onChange(withOtherNames(a, names.map((x, j) => (j === i ? e.target.value : x))))} />
              {names.length > 1 && (
                <Button size="sm" aria-label={`Retirer le nom ${i + 1}`} onClick={() => onChange(withOtherNames(a, names.filter((_, j) => j !== i), i))}>
                  Retirer
                </Button>
              )}
            </div>
          ))}
          {names.length < 3 && <Button size="sm" onClick={() => onChange(withOtherNames(a, [...names, '']))}>Ajouter un autre nom</Button>}
        </fieldset>
      )}
    </>
  );
}

function StagesEditor({ plan, onChange }: { plan: Extract<StagePlan, { kind: 'custom' }>; onChange: (p: StagePlan) => void }) {
  const set = (stages: typeof plan.stages) => onChange({ ...plan, stages });
  return (
    <div className="wizard-stages">
      <ol className="wizard-list">
        {plan.stages.map((s, i) => (
          <li key={i} className="wizard-row">
            <label htmlFor={`wizard-stage-${i}`} className="sr-only">
              Nom du statut {i + 1}
            </label>
            <input id={`wizard-stage-${i}`} value={s.name} maxLength={120} onChange={(e) => set(plan.stages.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
            <label htmlFor={`wizard-stage-kind-${i}`} className="sr-only">
              Sorte du statut {i + 1}
            </label>
            <select id={`wizard-stage-kind-${i}`} value={s.kind} onChange={(e) => set(plan.stages.map((x, j) => (j === i ? { ...x, kind: e.target.value as StageKind } : x)))}>
              {STAGE_KIND_CHOICES.map((c) => (
                <option key={c.kind} value={c.kind}>
                  {c.label}
                </option>
              ))}
            </select>
            <Button size="sm" aria-label={`Retirer le statut ${i + 1}`} onClick={() => set(plan.stages.filter((_, j) => j !== i))}>
              Retirer
            </Button>
          </li>
        ))}
      </ol>
      <Button size="sm" onClick={() => set([...plan.stages, { name: '', kind: 'active' }])}>
        Ajouter un statut
      </Button>
      <fieldset className="wizard-group">
        <legend>Comment passer d’un statut à l’autre ?</legend>
        <label className="checkbox">
          <input type="radio" name="wizard-ordered" checked={plan.ordered} onChange={() => onChange({ ...plan, ordered: true })} />
          Dans l’ordre
        </label>
        <label className="checkbox">
          <input type="radio" name="wizard-ordered" checked={!plan.ordered} onChange={() => onChange({ ...plan, ordered: false })} />
          Librement
        </label>
      </fieldset>
    </div>
  );
}

const PLAN_VALUE = (plan: StagePlan): string => (plan.kind === 'model' ? plan.modelId : plan.kind === 'custom' ? '__custom' : '__default');
const PLAN_FROM_VALUE = (value: string, current: StagePlan): StagePlan =>
  value === '__default' ? { kind: 'default' } : value === '__custom' ? (current.kind === 'custom' ? current : STARTER_STAGES) : { kind: 'model', modelId: value };

function StagesPage({ a, onChange }: { a: GuidedAnswers; onChange: (a: GuidedAnswers) => void }) {
  const main = mainKind(a);
  const kinds = infoKinds(a);
  const others = kinds.filter((k) => k !== main);
  return (
    <>
      <h3>{main ? `Comment avancent vos ${pluralLower(a, main)} ?` : 'Comment avancent vos éléments ?'}</h3>
      {main && (
        <fieldset className="wizard-group">
          <legend className="sr-only">Façon d’avancer</legend>
          {(() => {
            const free = isFreeBoard(a, main) || stagesOf(a, main).kind === 'free';
            const plan = stagesOf(a, main);
            const canFree = main === 'action' || main.startsWith('autre:');
            return (
              <>
                <label className="checkbox">
                  <input type="radio" name="wizard-way" checked={!free} onChange={() => onChange(withStages(a, main, { kind: 'default' }))} />
                  Des statuts fixes
                </label>
                {!free && (
                  <div className="wizard-indent">
                    <FormField label="Modèle de statuts" htmlFor="wizard-model" hint={(stageLabels(a, main) ?? []).join(' → ') || undefined}>
                      <select id="wizard-model" value={PLAN_VALUE(plan)} onChange={(e) => onChange(withStages(a, main, PLAN_FROM_VALUE(e.target.value, plan)))}>
                        <option value="__default">Les statuts proposés</option>
                        {WORKFLOW_MODELS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                        <option value="__custom">Écrire mes statuts</option>
                      </select>
                    </FormField>
                    {plan.kind === 'custom' && <StagesEditor plan={plan} onChange={(p) => onChange(withStages(a, main, p))} />}
                  </div>
                )}
                {canFree && (
                  <>
                    <label className="checkbox">
                      <input type="radio" name="wizard-way" checked={free} onChange={() => onChange(withStages(a, main, { kind: 'free' }))} />
                      Un tableau libre : je crée mes colonnes dans chaque projet
                    </label>
                    {free && (
                      <div className="wizard-indent banner banner-info" role="note">
                        <p>{FREE_BOARD_MESSAGE}</p>
                        <p>{FREE_BOARD_DASHBOARD_NOTE}</p>
                      </div>
                    )}
                  </>
                )}
              </>
            );
          })()}
        </fieldset>
      )}
      {others.map((k) => {
        const plan = stagesOf(a, k);
        const labels = stageLabels(a, k);
        return (
          <div key={k} className="wizard-other">
            <strong>Vos {pluralLower(a, k)}</strong>
            <p className="muted">{labels ? `Statuts proposés : ${labels.join(', ')}.` : 'Pas de statuts.'}</p>
            <details>
              <summary>Changer</summary>
              <FormField label={`Modèle de statuts pour vos ${pluralLower(a, k)}`} htmlFor={`wizard-model-${k}`}>
                <select id={`wizard-model-${k}`} value={PLAN_VALUE(plan) === '__custom' ? '__default' : PLAN_VALUE(plan)} onChange={(e) => onChange(withStages(a, k, PLAN_FROM_VALUE(e.target.value, { kind: 'default' })))}>
                  <option value="__default">Les statuts proposés</option>
                  {WORKFLOW_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </FormField>
            </details>
          </div>
        );
      })}
    </>
  );
}

function ExtraInfoForm({ kind, onAdd }: { kind: KindId; onAdd: (e: ExtraInfo) => void }) {
  const [name, setName] = useState('');
  const [sort, setSort] = useState<InfoKind>('text');
  const [required, setRequired] = useState(false);
  const [choices, setChoices] = useState('');
  const document = kind === 'document';
  const add = () => {
    onAdd({ name: name.trim(), kind: sort, required: !document && required, choices: sort === 'enum' ? choices.split('\n').map((c) => c.trim()).filter((c) => c !== '') : [] });
    setName('');
    setRequired(false);
    setChoices('');
  };
  return (
    <fieldset className="wizard-group wizard-add">
      <legend>Ajouter une information</legend>
      <FormField label="Nom de l’information" htmlFor="wizard-extra-name">
        <input id="wizard-extra-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
      </FormField>
      <FormField label="Sorte d’information" htmlFor="wizard-extra-kind">
        <select id="wizard-extra-kind" value={sort} onChange={(e) => setSort(e.target.value as InfoKind)}>
          {INFO_KIND_CHOICES.map((c) => (
            <option key={c.kind} value={c.kind}>
              {c.label}
            </option>
          ))}
        </select>
      </FormField>
      {sort === 'enum' && (
        <FormField label="Choix de la liste (un par ligne)" htmlFor="wizard-extra-choices">
          <textarea id="wizard-extra-choices" rows={3} value={choices} onChange={(e) => setChoices(e.target.value)} />
        </FormField>
      )}
      {!document && (
        <label className="checkbox">
          <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} />
          Obligatoire
        </label>
      )}
      <Button size="sm" disabled={name.trim() === ''} onClick={add}>
        Ajouter l’information
      </Button>
    </fieldset>
  );
}

function InfosPage({ a, sub, onChange }: { a: GuidedAnswers; sub: number; onChange: (a: GuidedAnswers) => void }) {
  const kind = infoKinds(a)[sub];
  if (kind === undefined) return null;
  const checked = infosOf(a, kind);
  const extra = a.kinds[kind]?.extra ?? [];
  const setExtra = (next: ExtraInfo[]) => onChange({ ...a, kinds: { ...a.kinds, [kind]: { ...a.kinds[kind], extra: next } } });
  const always = kind === 'decision' ? ['Décideur', 'Date de décision'] : kind === 'reunion' ? ['Date'] : [];
  return (
    <>
      <h3>Quelles informations voulez-vous remplir pour chaque {eachLabel(a, kind)} ?</h3>
      {infoKinds(a).length > 1 && (
        <p className="muted">
          {kindLabel(a, kind)} : {sub + 1} sur {infoKinds(a).length}
        </p>
      )}
      <fieldset className="wizard-group">
        <legend className="sr-only">Informations proposées</legend>
        {shownInfos(a, kind).map((info) => (
          <label key={info} className="checkbox">
            <input type="checkbox" checked={checked.includes(info)} onChange={(e) => onChange(withInfo(a, kind, info, e.target.checked))} />
            {infoLabel(kind, info)}
          </label>
        ))}
      </fieldset>
      {always.length > 0 && <p className="muted">Ces informations sont toujours demandées : {always.join(', ')}.</p>}
      {offeredInfos(kind).length === 0 && <p className="muted">Aucune information à choisir ici.</p>}
      {extra.length > 0 && (
        <ul className="wizard-list">
          {extra.map((e, i) => (
            <li key={i} className="wizard-row">
              <span>
                {e.name} <span className="muted">({INFO_KIND_CHOICES.find((c) => c.kind === e.kind)?.label.toLowerCase()}{e.required ? ', obligatoire' : ''})</span>
              </span>
              <Button size="sm" aria-label={`Retirer l’information ${e.name}`} onClick={() => setExtra(extra.filter((_, j) => j !== i))}>
                Retirer
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ExtraInfoForm key={kind} kind={kind} onAdd={(e) => setExtra([...extra, e])} />
    </>
  );
}

function DocumentsPage({ a, onChange }: { a: GuidedAnswers; onChange: (a: GuidedAnswers) => void }) {
  const names = a.documentNames;
  return (
    <>
      <h3>Quelles sortes de documents voulez-vous produire ?</h3>
      <p className="muted">Par exemple « Compte rendu » ou « Rapport ». Laissez vide pour une seule sorte, « Document ». Vos modèles s’importent ensuite dans « Modèles de documents ».</p>
      {names.map((n, i) => (
        <div key={i} className="wizard-row">
          <label htmlFor={`wizard-doc-${i}`} className="sr-only">
            Nom de la sorte de document {i + 1}
          </label>
          <input id={`wizard-doc-${i}`} value={n} maxLength={120} onChange={(e) => onChange({ ...a, documentNames: names.map((x, j) => (j === i ? e.target.value : x)) })} />
          <Button size="sm" aria-label={`Retirer la sorte de document ${i + 1}`} onClick={() => onChange({ ...a, documentNames: names.filter((_, j) => j !== i) })}>
            Retirer
          </Button>
        </div>
      ))}
      {names.length < 10 && <Button size="sm" onClick={() => onChange({ ...a, documentNames: [...names, ''] })}>Ajouter une sorte de document</Button>}
    </>
  );
}

function ViewsPage({ a, onChange }: { a: GuidedAnswers; onChange: (a: GuidedAnswers) => void }) {
  const main = mainKind(a);
  if (!main) return null;
  const free = isFreeBoard(a, main);
  const avail = viewAvailability(a);
  return (
    <>
      <h3>Comment voulez-vous voir vos {pluralLower(a, main)} ?</h3>
      <fieldset className="wizard-group">
        <legend className="sr-only">Façons de voir</legend>
        {VIEW_CHOICES.map((c) => {
          const forced = free && c.view === 'kanban';
          const disabled = !avail[c.view].available || forced;
          return (
            <div key={c.view} className="wizard-choice">
              <label className="checkbox">
                <input type="checkbox" checked={forced || (a.views.includes(c.view) && avail[c.view].available)} disabled={disabled} onChange={(e) => onChange(withView(a, c.view, e.target.checked))} />
                {c.label}
              </label>
              {!avail[c.view].available && <div className="hint">{avail[c.view].reason}</div>}
              {forced && <div className="hint">Un tableau libre se voit toujours en tableau.</div>}
            </div>
          );
        })}
      </fieldset>
    </>
  );
}

function RecapPage({ a }: { a: GuidedAnswers }) {
  let lines: string[] = [];
  try {
    lines = describeAnswers(a);
  } catch {
    lines = ['Les réponses ne permettent pas encore de décrire la méthode : revenez en arrière pour les compléter.'];
  }
  return (
    <>
      <h3>Voici votre méthode</h3>
      <ul className="wizard-recap">
        {lines.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
    </>
  );
}

/** Contenu de la page courante (rendu pur : essayé en rendu statique). */
export function WizardBody({ answers, position, onChange }: { answers: GuidedAnswers; position: WizardPosition; onChange: (a: GuidedAnswers) => void }) {
  const pos = normalizePosition(answers, position);
  switch (pos.page) {
    case 'nom':
      return <NamePage a={answers} onChange={onChange} />;
    case 'genres':
      return <GenresPage a={answers} onChange={onChange} />;
    case 'etapes':
      return <StagesPage a={answers} onChange={onChange} />;
    case 'infos':
      return <InfosPage a={answers} sub={pos.sub} onChange={onChange} />;
    case 'documents':
      return <DocumentsPage a={answers} onChange={onChange} />;
    case 'vues':
      return <ViewsPage a={answers} onChange={onChange} />;
    case 'recap':
      return <RecapPage a={answers} />;
  }
}

/* ------------------------------------------------------------------------------------------------------ Fenêtre */

/** Contenu de la fenêtre : fil d'étapes, erreur de création, page courante et, si « Suivant » est refusé, la raison. */
export function WizardContent({
  answers,
  position,
  error,
  onChange,
}: {
  answers: GuidedAnswers;
  position: WizardPosition;
  error: ApiError | null;
  onChange: (a: GuidedAnswers) => void;
}) {
  const pos = normalizePosition(answers, position);
  const problem = pageProblem(answers, pos);
  return (
    <div className="wizard">
      <p className="wizard-progress" aria-live="polite">
        {positionLabel(answers, pos)} — {PAGE_TITLES[pos.page]}
      </p>
      <ErrorBanner error={error} title={error ? 'Création impossible' : undefined} />
      <WizardBody answers={answers} position={pos} onChange={onChange} />
      {problem !== null && (
        <p className="wizard-reason" role="status">
          {problem}
        </p>
      )}
    </div>
  );
}

/** Boutons du pied de fenêtre : « Suivant » est désactivé tant que la page a une raison de refus. */
export function WizardButtons({
  answers,
  position,
  busy,
  onCancel,
  onBack,
  onNext,
  onCreate,
}: {
  answers: GuidedAnswers;
  position: WizardPosition;
  busy: boolean;
  onCancel: () => void;
  onBack: () => void;
  onNext: () => void;
  onCreate: () => void;
}) {
  const pos = normalizePosition(answers, position);
  const problem = pageProblem(answers, pos);
  return (
    <>
      <Button disabled={busy} onClick={onCancel}>
        Annuler
      </Button>
      <Button disabled={busy || pos.page === 'nom'} onClick={onBack}>
        Retour
      </Button>
      {pos.page === 'recap' ? (
        <Button variant="primary" disabled={busy || problem !== null} onClick={onCreate}>
          Créer le brouillon
        </Button>
      ) : (
        <Button variant="primary" disabled={busy || problem !== null} onClick={onNext}>
          Suivant
        </Button>
      )}
    </>
  );
}

export interface CreatedMethod {
  key: string;
  version: string;
  name: string;
  /** Assistant en 7 pages, « Créer et essayer ma méthode » : l'écran ouvre l'essai quand il sait le faire (Demande D1 de SM-25). */
  tryNow?: boolean;
}

const INITIAL: GuidedAnswers = { ...emptyAnswers(), views: ['list', 'kanban'] };

/** L'assistant actuel (questions sur ce que l'on suit), offert par « Préciser davantage » ; le nom et « À quels projets » déjà écrits sont repris (V-12). */
function DetailedWizard({ initialName, appliesTo, onClose, onCreated }: { initialName: string; appliesTo: string; onClose: () => void; onCreated: (m: CreatedMethod) => void }) {
  const [answers, setAnswers] = useState<GuidedAnswers>({ ...INITIAL, name: initialName });
  const [position, setPosition] = useState<WizardPosition>(startPosition());
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const snapshot = JSON.stringify(answers);
  // Verrouillage de l'espace (FDP-04) : étapes, statuts et informations ajoutés ou retirés par des boutons.
  useDirtyGuard(() => appliesTo.trim() !== '' || snapshot !== JSON.stringify({ ...INITIAL, name: initialName }), undefined, 'refuse');

  const pos = normalizePosition(answers, position);
  const problem = pageProblem(answers, pos);
  const close = () => {
    if (!busy) afterLeaveGuards(onClose);
  };
  const change = (next: GuidedAnswers) => {
    setError(null);
    setAnswers(next);
  };
  // Un seul brouillon, même au double clic : le verrou est posé avant le premier appel.
  const create = async () => {
    if (lock.current || problem !== null) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const made = await createGuidedMethod(GUIDED_API, answers, (name, keys) => uniqueMethodKey(name, keys.map((key) => ({ key }))), appliesTo);
      onCreated({ ...made, name: answers.name.trim() });
    } catch (e) {
      setError(toApiError(e));
      lock.current = false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Créer ma méthode"
      onClose={close}
      ownQuestion
      wide
      footer={
        <WizardButtons
          answers={answers}
          position={pos}
          busy={busy}
          onCancel={close}
          onBack={() => setPosition(previousPosition(answers, pos))}
          onNext={() => setPosition(nextPosition(answers, pos))}
          onCreate={() => void create()}
        />
      }
    >
      {appliesTo.trim() !== '' && (
        <p className="small muted" data-wizard-applies-kept>
          Votre réponse à « À quels projets s’applique-t-elle ? » est gardée : elle sera enregistrée avec le brouillon.
        </p>
      )}
      <WizardContent answers={answers} position={pos} error={error} onChange={change} />
    </Modal>
  );
}

/** « Créer ma méthode » : l'assistant en 7 pages, ou l'assistant actuel après « Préciser davantage ». */
/** `initial` : réponses proposées par l'IA (D-721), à relire page par page. */
export function CreateMethodWizard({ initial, onClose, onCreated }: { initial?: WizardAnswers | undefined; onClose: () => void; onCreated: (m: CreatedMethod) => void }) {
  const [detailed, setDetailed] = useState<{ name: string; appliesTo: string } | null>(null);
  if (detailed !== null) return <DetailedWizard initialName={detailed.name} appliesTo={detailed.appliesTo} onClose={onClose} onCreated={onCreated} />;
  return <StepsWizard initial={initial} onClose={onClose} onCreated={onCreated} onDetail={setDetailed} />;
}
