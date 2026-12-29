/**
 * Assistant « Créer ma méthode » en 7 pages (SM-25, E03) : l'affichage et les gestes. Les réponses, les contrôles et la création sont
 * des fonctions pures de `core/studio/wizard-model.ts` et de `wizard-flow.ts`. Jamais de publication : « Créer et essayer ma méthode »
 * écrit un brouillon (un seul `createDraft`) puis rend la main à l'écran du Studio, qui ouvre le brouillon.
 */
import { WordHelp } from '../../components/word-help';
import { useRef, useState } from 'react';
import { effectLabel } from '../../../core/studio/rule-editing';
import { OBLIGATION_EFFECTS, type ObligationEffectKind } from '../../../core/contracts/method-v2';
import {
  availableRuleTemplates,
  ruleTargetChoices,
  wizardLevels,
  wizardRuleLevel,
  WIZARD_FOLLOWS,
  wizardSteps,
  type WizardAnswers,
  type WizardItem,
  type WizardTemplateKey,
} from '../../../core/studio/wizard-model';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { METHOD_APPLIES_TO_MAX } from '../../../core/contracts/api/core';
import { sameNameWarning } from '../../../core/studio/gallery';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { afterLeaveGuards, useDirtyGuard } from '../../components/leave-guard';
import { askConfirm } from '../../components/confirm-dialog';
import { plural } from '../../components/text';
import { uniqueMethodKey } from './CreateDialogs';
import type { GuidedApi } from './guided-flow';
import { createWizardMethod, nextPage, pageLabel, pageProblem, previousPage, removeItem, setStepsText, tryProblem, WIZARD_PAGE_COUNT, WIZARD_PAGE_TITLES } from './wizard-flow';
import { emptyWizardAnswers } from '../../../core/studio/wizard-model';
import './studio-guided.css';

export interface CreatedWizardMethod {
  key: string;
  version: string;
  name: string;
  /**
   * « Créer et essayer ma méthode » : l'écran du Studio ouvre l'essai quand il sait le faire (Demande D1 de la fiche SM-25). `false` :
   * « Préciser davantage » (STU-02), le brouillon s'ouvre dans l'éditeur, sans essai.
   */
  tryNow: boolean;
}

/**
 * STU-02 (audit du 21/12/2026) : ce que « Préciser davantage » ferait perdre si le brouillon ne peut pas encore être créé (l'autre
 * assistant ne reprend que le nom et « À quels projets », V-12). `null` : rien de saisi au-delà de ces deux réponses.
 */
export function detailLoss(a: WizardAnswers): string | null {
  const parts: string[] = [];
  const steps = wizardSteps(a).length;
  // Seules les validations d'étapes encore écrites comptent (effacer des étapes laisse leurs anciennes positions).
  const validations = Object.keys(a.validations).filter((k) => Number(k) < steps).length;
  if (steps) parts.push(plural(steps, 'étape', 'étapes'));
  if (validations) parts.push(plural(validations, 'validation', 'validations'));
  if (a.documents.length) parts.push(plural(a.documents.length, 'document', 'documents'));
  if (a.meetings.length) parts.push(plural(a.meetings.length, 'réunion', 'réunions'));
  if (a.levelsText.trim()) parts.push('vos niveaux');
  if (a.rules.length) parts.push('vos choix de la page 7');
  if (!parts.length) return null;
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}` : parts[0]!;
  return `Vos réponses (${list}) ne peuvent pas encore former un brouillon et seraient perdues : l’autre assistant pose d’autres questions et ne reprend que le nom et « À quels projets s’applique-t-elle ? ». Continuer ?`;
}

/** Les appels que la création utilise (les mêmes pour les deux assistants). */
export const GUIDED_API: GuidedApi = {
  validate: async (definition) => (await call('methods.validate', { definition })).issues,
  // Les clés que ne portent plus que des brouillons archivés restent réservées : elles sont sautées.
  listKeys: async () => [
    ...(await call('methods.list', { includeDrafts: true })).map((m) => m.key),
    ...(await call('methods.archivedDrafts', {})).map((d) => d.key),
  ],
  createDraft: (p) => call('methods.createDraft', p),
};

type Change = (a: WizardAnswers) => void;

/* ------------------------------------------------------------------------------------------------------ Pages */

function NamePage({ a, onChange }: { a: WizardAnswers; onChange: Change }) {
  // STU-06 : un nom déjà porté par une autre méthode est signalé (jamais refusé), avec un nom libre proposé.
  const methods = useQuery(() => call('methods.list', { includeDrafts: true }), [], exceptProjectContent);
  const homonym = sameNameWarning(a.name, methods.data ?? []);
  return (
    <>
      <h3>Comment s’appelle votre méthode ?</h3>
      <FormField label="Nom de la méthode" htmlFor="wz-name" required>
        <input id="wz-name" value={a.name} maxLength={120} onChange={(e) => onChange({ ...a, name: e.target.value })} data-autofocus="true" />
      </FormField>
      {homonym && (
        <div className="banner banner-warning small" role="status" data-studio-homonym>
          Une méthode {homonym.origin} s’appelle déjà « {homonym.taken} » : deux méthodes porteraient le même nom.{' '}
          <Button size="sm" onClick={() => onChange({ ...a, name: homonym.suggestion })}>
            Nommer « {homonym.suggestion} »
          </Button>
        </div>
      )}
      <FormField label="À quels projets s’applique-t-elle ? (facultatif)" htmlFor="wz-applies" hint="Ce texte aide à choisir la bonne méthode ; il ne change rien au fonctionnement des projets.">
        <textarea id="wz-applies" rows={3} value={a.appliesTo} onChange={(e) => onChange({ ...a, appliesTo: e.target.value })} />
      </FormField>
      <fieldset className="wizard-follows">
        <legend>En plus des actions, que suivront vos projets ?</legend>
        {WIZARD_FOLLOWS.map((f) => (
          <label key={f.key} className="checkbox">
            <input type="checkbox" checked={a.follows.includes(f.key)} onChange={(e) => onChange({ ...a, follows: WIZARD_FOLLOWS.map((x) => x.key).filter((k) => (k === f.key ? e.target.checked : a.follows.includes(k))) })} />
            {f.label}
          </label>
        ))}
        <p className="hint muted small">Tout se change ensuite dans l’éditeur.</p>
      </fieldset>
    </>
  );
}

function StepsPage({ a, onChange }: { a: WizardAnswers; onChange: Change }) {
  const steps = wizardSteps(a);
  return (
    <>
      <h3>Quelles sont vos grandes étapes ?</h3>
      <FormField label="Vos étapes, une par ligne" htmlFor="wz-steps" hint="Écrivez-les dans l’ordre.">
        <textarea id="wz-steps" rows={7} value={a.stepsText} onChange={(e) => onChange(setStepsText(a, e.target.value))} data-autofocus="true" />
      </FormField>
      {a.stepNotice ? (
        <p className="wizard-preview" role="status">
          {a.stepNotice}
        </p>
      ) : null}
      <p className="wizard-preview" aria-live="polite">
        {steps.length === 0 ? 'Aperçu : aucune étape pour le moment.' : `Aperçu : ${steps.join(' → ')} (${steps.length} ${steps.length > 1 ? 'étapes' : 'étape'})`}
      </p>
    </>
  );
}

function ValidationsPage({ a, onChange }: { a: WizardAnswers; onChange: Change }) {
  const steps = wizardSteps(a);
  const set = (i: number, label: string | null) => {
    const validations = { ...a.validations };
    if (label === null) delete validations[i];
    else validations[i] = label;
    onChange({ ...a, validations });
  };
  return (
    <>
      <h3>Certaines étapes doivent-elles être validées ?</h3>
      <p className="muted">Cochez les étapes qui s’arrêtent sur un point de validation : une personne décide avant de passer à la suite.</p>
      {steps.length === 0 && <p className="muted">Écrivez d’abord vos étapes à la page 2.</p>}
      <ul className="wizard-list">
        {steps.map((s, i) => {
          const on = a.validations[i] !== undefined;
          return (
            <li key={i} className="wizard-row">
              <label className="checkbox">
                <input type="checkbox" checked={on} onChange={(e) => set(i, e.target.checked ? `Validation : ${s}`.slice(0, 120) : null)} />
                Valider l’étape « {s} »
              </label>
              {on && (
                <>
                  <label htmlFor={`wz-point-${i}`}>Nom du point</label>
                  <input id={`wz-point-${i}`} value={a.validations[i]} maxLength={120} onChange={(e) => set(i, e.target.value)} />
                </>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

const END_OF_PROJECT = 'fin';

/** Documents attendus (page 4) et réunions attendues (page 5) : même saisie, deux listes. */
function ItemsPage({ a, list, onChange }: { a: WizardAnswers; list: 'documents' | 'meetings'; onChange: Change }) {
  const documents = list === 'documents';
  const steps = wizardSteps(a);
  const items = a[list];
  const set = (i: number, patch: Partial<WizardItem>) => onChange({ ...a, [list]: items.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  return (
    <>
      <h3>{documents ? 'Quels documents sont attendus ?' : 'Quelles réunions sont attendues ?'}</h3>
      <p className="muted">
        {documents ? 'Si l’étape a une validation, un document obligatoire doit être fourni avant de passer à la suite.' : 'Si l’étape a une validation, une réunion obligatoire doit être tenue avant de passer à la suite.'} Sinon, c’est un simple rappel.
      </p>
      <ul className="wizard-list">
        {items.map((it, i) => {
          const pointName = it.step !== null ? a.validations[it.step] : undefined;
          return (
            <li key={i} className="wizard-item">
              <div className="wizard-row">
                <label htmlFor={`wz-${list}-${i}`} className="sr-only">
                  Nom {documents ? 'du document' : 'de la réunion'} {i + 1}
                </label>
                <input id={`wz-${list}-${i}`} value={it.label} maxLength={120} placeholder={documents ? 'Par exemple : Dossier d’étude' : 'Par exemple : Réunion de lancement'} onChange={(e) => set(i, { label: e.target.value })} />
                <label htmlFor={`wz-${list}-step-${i}`} className="sr-only">
                  Étape {documents ? 'du document' : 'de la réunion'} {i + 1}
                </label>
                <select id={`wz-${list}-step-${i}`} value={it.step === null ? END_OF_PROJECT : String(it.step)} onChange={(e) => set(i, { step: e.target.value === END_OF_PROJECT ? null : Number(e.target.value) })}>
                  {steps.map((s, j) => (
                    <option key={j} value={String(j)}>
                      {s}
                    </option>
                  ))}
                  {it.step !== null && it.step >= steps.length && <option value={String(it.step)}>Une étape qui n’existe plus</option>}
                  <option value={END_OF_PROJECT}>À la fin du projet</option>
                </select>
                <label className="checkbox">
                  <input type="checkbox" checked={it.required} onChange={(e) => set(i, { required: e.target.checked })} />
                  Obligatoire
                </label>
                <Button size="sm" aria-label={`Retirer ${documents ? 'le document' : 'la réunion'} ${i + 1}`} onClick={() => onChange(removeItem(a, list, i))}>
                  Retirer
                </Button>
              </div>
              {pointName !== undefined && <p className="hint wizard-indent">Demandé pour « {pointName} ».</p>}
            </li>
          );
        })}
      </ul>
      <Button size="sm" className="wizard-add" onClick={() => onChange({ ...a, [list]: [...items, { label: '', step: steps.length > 0 ? 0 : null, required: false }] })}>
        Ajouter {documents ? 'un document' : 'une réunion'}
      </Button>
      {items.length === 0 && <p className="muted">{documents ? 'Aucun document attendu' : 'Aucune réunion attendue'} pour le moment : vous pourrez en ajouter plus tard.</p>}
    </>
  );
}

function LevelsPage({ a, onChange }: { a: WizardAnswers; onChange: Change }) {
  return (
    <>
      <div className="title-with-help">
        <h3>Vos projets ont-ils des niveaux de criticité ?</h3>
        <WordHelp word="criticite" />
      </div>
      <FormField label="Vos niveaux, un par ligne (facultatif)" htmlFor="wz-levels" hint="Du niveau le plus bas au plus haut. Laissez vide si votre méthode n’en a pas.">
        <textarea id="wz-levels" rows={5} value={a.levelsText} onChange={(e) => onChange({ ...a, levelsText: e.target.value })} data-autofocus="true" />
      </FormField>
    </>
  );
}

/**
 * STU-16 (audit du 21/12/2026) : modèles de règles que l'assistant ne peut jamais offrir (ils lisent une question de la fiche du projet
 * qu'il ne crée pas), reconnus par la règle du noyau elle-même : indisponibles même avec des niveaux et une validation. Ils ne sont plus
 * montrés grisés ; une phrase dit qu'ils s'ajoutent dans l'éditeur.
 */
export function rulesOutsideWizard(): ReadonlySet<WizardTemplateKey> {
  const full = availableRuleTemplates({ ...emptyWizardAnswers(), levelsText: 'Bas\nHaut', validations: { 0: 'Validation' } });
  return new Set(full.filter((o) => !o.available).map((o) => o.key));
}

function RulesPage({ a, onChange }: { a: WizardAnswers; onChange: Change }) {
  const outside = rulesOutsideWizard();
  const all = availableRuleTemplates(a);
  const offers = all.filter((o) => !outside.has(o.key));
  const later = all.filter((o) => outside.has(o.key)).map((o) => `« ${o.label} »`);
  const targets = ruleTargetChoices(a);
  const patch = (key: WizardTemplateKey, p: Partial<(typeof a.rules)[number]> | null) => {
    const others = a.rules.filter((r) => r.template !== key);
    const mine = a.rules.find((r) => r.template === key);
    onChange({ ...a, rules: p === null ? others : [...others, { template: key, target: '', effect: 'require', ...mine, ...p }] });
  };
  return (
    <>
      <h3>Certaines règles de la méthode changent-elles selon le projet ?</h3>
      <p className="muted">Choisissez un modèle, puis ce qu’il change. Vous pourrez en ajouter d’autres et les préciser dans l’éditeur.</p>
      <ul className="wizard-list">
        {offers.map((o) => {
          const rule = a.rules.find((r) => r.template === o.key);
          return (
            <li key={o.key} className="wizard-item">
              <label className="checkbox">
                <input type="checkbox" checked={rule !== undefined} disabled={!o.available} onChange={(e) => patch(o.key, e.target.checked ? {} : null)} />
                {o.label}
              </label>
              <p className="hint wizard-indent">{o.available ? o.help : o.why}</p>
              {rule && (
                <div className="wizard-row wizard-indent">
                  {o.key === 'criticite' && (
                    <>
                      <label htmlFor="wz-rule-level">À partir du niveau</label>
                      <select id="wz-rule-level" value={wizardRuleLevel(a, rule)} onChange={(e) => patch(o.key, { level: wizardLevels(a)[Number(e.target.value)]! })}>
                        {wizardLevels(a).slice(1).map((l, i) => (
                          <option key={i} value={i + 1}>
                            {l}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                  <label htmlFor={`wz-rule-target-${o.key}`}>Élément visé</label>
                  <select id={`wz-rule-target-${o.key}`} value={rule.target} onChange={(e) => patch(o.key, { target: e.target.value })}>
                    <option value="">Choisir…</option>
                    {targets.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <label htmlFor={`wz-rule-effect-${o.key}`}>Ce qui change</label>
                  <select id={`wz-rule-effect-${o.key}`} value={rule.effect} onChange={(e) => patch(o.key, { effect: e.target.value as ObligationEffectKind })}>
                    {OBLIGATION_EFFECTS.map((k) => (
                      <option key={k} value={k}>
                        {effectLabel(k, rule.target.startsWith('meeting:') ? 'meeting' : 'deliverable')}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {targets.length === 0 && <p className="muted">Aucun document ni aucune réunion à viser pour le moment : ajoutez-en aux pages 4 et 5.</p>}
      {later.length > 0 && (
        <p className="muted small" data-wizard-rules-later>
          Dans l’éditeur, d’autres modèles ({later.length > 1 ? `${later.slice(0, -1).join(', ')} et ${later.at(-1)}` : later[0]}) s’ajoutent une fois la question correspondante posée sur la fiche du projet.
        </p>
      )}
    </>
  );
}

function PageBody({ page, a, onChange }: { page: number; a: WizardAnswers; onChange: Change }) {
  switch (page) {
    case 0:
      return <NamePage a={a} onChange={onChange} />;
    case 1:
      return <StepsPage a={a} onChange={onChange} />;
    case 2:
      return <ValidationsPage a={a} onChange={onChange} />;
    case 3:
      return <ItemsPage a={a} list="documents" onChange={onChange} />;
    case 4:
      return <ItemsPage a={a} list="meetings" onChange={onChange} />;
    case 5:
      return <LevelsPage a={a} onChange={onChange} />;
    default:
      return <RulesPage a={a} onChange={onChange} />;
  }
}

/* ------------------------------------------------------------------------------------------------------ Fenêtre */

export function StepsWizard({ initial, onClose, onCreated, onDetail }: { initial?: WizardAnswers | undefined; onClose: () => void; onCreated: (m: CreatedWizardMethod) => void; onDetail: (kept: { name: string; appliesTo: string }) => void }) {
  const [answers, setAnswers] = useState<WizardAnswers>(() => initial ?? emptyWizardAnswers());
  const [page, setPage] = useState(0);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const snapshot = JSON.stringify(answers);
  // Verrouillage de l'espace (FDP-04) : étapes et règles ajoutées ou retirées par des boutons.
  useDirtyGuard(() => snapshot !== JSON.stringify(emptyWizardAnswers()), undefined, 'refuse');

  const problem = pageProblem(answers, page);
  const cannotTry = tryProblem(answers, page);
  const close = () => {
    if (!busy) afterLeaveGuards(onClose);
  };
  const change = (next: WizardAnswers) => {
    setError(null);
    setAnswers(next);
  };
  // Un seul brouillon, même au double clic : le verrou est posé avant le premier appel.
  const create = async (tryNow = true, checked = false) => {
    if (lock.current || (!checked && cannotTry !== null)) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const made = await createWizardMethod(GUIDED_API, answers, (name, keys) => uniqueMethodKey(name, keys.map((key) => ({ key }))));
      onCreated({ ...made, name: answers.name.trim(), tryNow });
    } catch (e) {
      setError(toApiError(e));
      lock.current = false;
    } finally {
      setBusy(false);
    }
  };

  /**
   * STU-02 : « Préciser davantage » ne perd plus rien. Brouillon possible : il est créé avec toutes les réponses et s'ouvre dans
   * l'éditeur, où tout se précise. Sinon, rien de saisi au-delà du nom : l'autre assistant, comme avant. Sinon : confirmation qui dit
   * ce qui serait perdu ; « Revenir à mes réponses » ne change rien.
   */
  const detail = async () => {
    if (busy) return;
    // Relecture : revenu en page 1 avec des réponses complètes, le brouillon se crée aussi (la règle de création est celle de la page 2).
    if (tryProblem(answers, Math.max(page, 1)) === null) {
      await create(false, true);
      return;
    }
    // V-12 : « À quels projets » part avec le brouillon de l'autre assistant ; trop long, il serait refusé à la fin : dit tout de suite.
    if (answers.appliesTo.trim().length > METHOD_APPLIES_TO_MAX) {
      setPage(0);
      return;
    }
    const loss = detailLoss(answers);
    if (loss && !(await askConfirm({ title: 'Changer d’assistant ?', message: loss, confirmLabel: 'Continuer sans mes réponses', cancelLabel: 'Revenir à mes réponses' }))) return;
    onDetail({ name: answers.name, appliesTo: answers.appliesTo });
  };

  return (
    <Modal
      title="Créer ma méthode"
      onClose={close}
      ownQuestion
      wide
      footer={
        <>
          <Button disabled={busy} onClick={close}>
            Annuler
          </Button>
          <Button disabled={busy || page === 0} onClick={() => setPage(previousPage(page))}>
            Retour
          </Button>
          <Button
            disabled={busy}
            onClick={() => void detail()}
            title={tryProblem(answers, Math.max(page, 1)) === null ? 'Crée le brouillon avec toutes vos réponses et l’ouvre dans l’éditeur, pour tout préciser.' : 'Ouvre l’assistant détaillé (il reprend le nom et « À quels projets s’applique-t-elle ? »).'}
          >
            Préciser davantage
          </Button>
          {page >= 1 && (
            <Button disabled={busy || cannotTry !== null} {...(page === WIZARD_PAGE_COUNT - 1 ? { variant: 'primary' as const } : {})} onClick={() => void create()}>
              Créer et essayer ma méthode
            </Button>
          )}
          {page < WIZARD_PAGE_COUNT - 1 && (
            <Button variant="primary" disabled={busy || problem !== null} onClick={() => setPage(nextPage(page))}>
              Suivant
            </Button>
          )}
        </>
      }
    >
      <div className="wizard">
        <p className="wizard-progress" aria-live="polite">
          {pageLabel(page)} — {WIZARD_PAGE_TITLES[page]}
        </p>
        <ErrorBanner error={error} title={error ? 'Création impossible' : undefined} />
        <PageBody page={page} a={answers} onChange={change} />
        {(problem ?? (page >= 1 ? cannotTry : null)) !== null && (
          <p className="wizard-reason" role="status">
            {problem ?? cannotTry}
          </p>
        )}
      </div>
    </Modal>
  );
}
