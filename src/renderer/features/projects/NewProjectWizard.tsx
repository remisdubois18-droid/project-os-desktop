/**
 * Création guidée d'un projet (UC-04, UC-05) : 1) le type du projet, dont la méthode se déduit (D-990), ou une méthode choisie à la main,
 * 2) informations minimales, avec paramètres avancés facultatifs sans perte de saisie,
 * 3) seulement si la méthode en propose : éléments de départ décochables, créés après le projet (Q-STU-4, stu-T7).
 *
 * Mandat D-288, tranche x-e (EXT-E4, étape x-e-rex) : aux étapes 1 et 2, l'encart « Enseignements des projets clos » montre les
 * bilans, les retours d'expérience et le registre des enseignements des projets clos (ou archivés) **de la même méthode**
 * (`ClosedLessons.tsx`, D-309 puis D-805), chacun à ouvrir d'un clic ; rien n'est recopié dans le nouveau projet.
 */
import { shortText } from '../../../core/ui/lexique';
import { createsExpected } from '../../../core/domain/auto-create';
import { offeredFlows } from '../../../core/domain/method-flows';
import { sameNameProjects } from '../../../core/domain/project-homonyms';
import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { FieldValue, FieldValues, MethodVersionRecord } from '../../../core/contracts/entities';
import type { FieldDef, MethodDefinition, StarterItemDef } from '../../../core/contracts/method';
import { choiceOrigin, methodToUse } from '../../../core/studio/gallery';
import { libraryChoices, libraryEntry } from '../../../core/studio/library';
import type { MethodLibraryEntry } from '../../../core/methods/library';
import { findStarterMeeting, isStarterMeeting, starterCheckedByDefault, starterFailureUncertain, starterFieldsToAsk, starterItems, starterRequest } from '../../../core/studio/starter-items';
import { applyFormulas } from '../../../core/domain/expressions';
import { changeField } from '../../../core/domain/field-rules';
import { initialFieldValues, isEmpty, missingRequired } from '../../../core/domain/fields';
import { compareSemver } from '../../../core/domain/semver';
import { plural } from '../../../core/domain/text';
import { ApiError, call, toApiError, withBatch, type CallFn } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { FieldInput } from '../../components/FieldInput';
import { usePeople, withPeopleList, type PersonChoice } from '../../components/people-context';
import { useShownFields } from '../../components/use-shown-fields';
import { Button, ConfirmClose, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { fieldDiffers, focusField, issueTargetId, useDirtyGuard } from '../../components/leave-guard';
import { useExtensionOrigins } from './extension-origins';
import { ClosedLessons } from './ClosedLessons';
import { latestPublishedMethods, projectCopyKeys } from './method-choices';
import { askConfirm } from '../../components/confirm-dialog';
import { Sign } from '../../components/icons';
import { lazyScreen } from '../../components/lazy-screen';
import { offeredTypes, typeOfMethod, type OfferedType, type ProjectStart } from '../../../core/project-types';
import { ProjectTypeChoice, startId } from './ProjectTypeChoice';
import './project-types.css';
import { isLinkField } from '../../../core/domain/link-fields';

const CreateFromTemplateDialog = lazyScreen(() => import('./project-templates/CreateFromTemplateDialog'), 'CreateFromTemplateDialog');

/** D-356 : phrase du groupe des méthodes prêtes à l'emploi de « Nouveau projet ». */
export const WIZARD_LIBRARY_NOTE =
  'Choisie ici, une méthode est ajoutée à l’Espace de travail quand vous continuez ; elle sera ensuite proposée pour vos autres projets. Ses valeurs sont des exemples, modifiables en copiant la méthode.';

/** UXI-12 : copies de méthode faites en ajoutant une rubrique à un seul projet, rangées à part. */
export const PROJECT_COPIES_TITLE = 'Copies faites pour un projet';

/** Méthode proposée par défaut pour un nouveau projet (R4). */
const RECOMMENDED_FIRST_METHOD = 'builtin.simple';

/**
 * UI-07 : phrase « obligatoire » de l'étape 2, calculée sur la définition de la méthode choisie — jamais
 * « seul le nom » quand la méthode impose d'autres champs de fiche projet. `null` : définition pas encore lue.
 */
export function requiredFieldsSentence(record: MethodVersionRecord | undefined): string | null {
  if (!record) return null;
  const required = record.definition.projectFields.filter((f) => f.required && !f.visibleWhen).map((f) => f.label);
  const depends = record.definition.projectFields.some((f) => f.requiredWhen || (f.required && f.visibleWhen)) ? ' D’autres peuvent le devenir selon vos réponses.' : '';
  return required.length === 0 ? `Seul le nom du projet est obligatoire.${depends}` : `Champs obligatoires : ${['Nom du projet', ...required].join(', ')}.${depends}`;
}

/**
 * Champ de la fiche projet à la création. Un champ « Référence à un élément » ne peut rien proposer : le projet n'a
 * encore aucun élément. Il est donc expliqué plutôt que montré comme un menu vide (CORR-UC07-REFERENCE).
 */
export function WizardProjectField({ def, value, siblings, onChange, error }: { def: FieldDef; value: FieldValue | undefined; siblings?: FieldValues; onChange: (v: FieldValue) => void; error?: string | undefined }) {
  const id = `np-f-${def.key}`;
  if (isLinkField(def)) {
    return (
      <FormField label={def.label} htmlFor={id} required={def.required} hint={def.description} error={error}>
        <p id={id} className="muted">
          À renseigner après la création, dans la fiche du projet.
          {def.required &&
            ' Ce champ est obligatoire dans cette méthode : il ne peut pas être rempli ici, donc le projet ne peut pas être créé avec elle. Choisissez une autre méthode ou demandez à son auteur de rendre ce champ facultatif.'}
        </p>
      </FormField>
    );
  }
  return (
    <FormField label={def.label} htmlFor={id} required={def.required} hint={def.description} error={error}>
      <FieldInput def={def} id={id} value={value} siblings={siblings} onChange={onChange} />
    </FormField>
  );
}

/**
 * ERG-08 (audit du 21/12/2026) : champ de la fiche montré d'emblée à l'étape 2 — obligatoire, personne (responsable) ou date de
 * fin ; les autres sont repliés sous « Compléter le cadrage maintenant ».
 */
export function isKeyField(f: FieldDef): boolean {
  return !!f.required || f.type === 'person' || (f.type === 'date' && /\bfin\b|_fin\b|\bend\b|_end\b/i.test(`${f.key} ${f.label}`));
}

/**
 * D-644 : personne seule dans l'Espace de travail, son nom est proposé pour qui mène le projet (« Chef de projet »,
 * « Responsable… »). Les autres rôles (commanditaire, demandeur) restent vides : ce choix ne se devine pas.
 */
export function ownRole(defs: readonly FieldDef[], people: readonly PersonChoice[] | null): Record<string, FieldValue> {
  const me = people?.length === 1 && people[0]!.self ? people[0]!.name : null;
  const named = (word: RegExp) => defs.find((f) => f.type === 'person' && word.test(f.label));
  const role = me ? (named(/^chef\b/i) ?? named(/^responsable\b/i)) : undefined;
  return me && role ? { [role.key]: me } : {};
}

/** NOV-09 (audit du 21/12/2026) : première phrase d'une description de méthode ; le reste va sous « Voir le détail ». */
export function firstSentence(text: string): { head: string; rest: string } {
  // STU-21 : 25 mots visibles au plus, même règle que dans « Méthodes ».
  return shortText(text);
}

/** Une méthode fournie garde l'explication lue avant son premier usage ; les droits, seuls dans sa description, passent dans le détail. */
export function methodWords(m: { key: string; version: string; description: string }): { head: string; rest: string } {
  const entry = libraryEntry(m.key, m.version);
  if (!entry || entry.definition.description !== m.description) return firstSentence(m.description);
  const { head, rest } = firstSentence(entry.idea);
  return { head, rest: [rest, m.description].filter(Boolean).join(' ') };
}

/** NOV-09 : sous la méthode choisie, la suite de sa description, son contenu, ses vues et ses étapes, repliés sous « Voir le détail ». */
function MethodSummary({ definition, rest }: { definition: MethodDefinition | undefined; rest: string }) {
  if (!definition) return null;
  const d = definition;
  return (
    <details className="method-summary" data-method-detail>
      <summary>Voir le détail</summary>
      {rest && <p className="muted">{rest}</p>}
      <div>
        <strong>Contenu :</strong> {d.objectTypes.map((t) => t.pluralLabel).join(', ') || 'aucun type d’élément'}
      </div>
      <div>
        <strong>Vues :</strong> {d.views.map((v) => v.label).join(', ') || 'aucune'}
      </div>
      <div>
        <strong>Étapes :</strong> {d.phases.length ? d.phases.map((p) => p.label).join(' → ') : 'aucune étape imposée'}
      </div>
    </details>
  );
}

/**
 * Résultat de la création d'un élément de départ : créé, ou raison de l'échec (message et problèmes par champ). `uncertain`
 * (L1-B2) : échec sans réponse certaine (réponse perdue, panne interne) — l'élément a pu être créé malgré tout.
 */
export type StarterOutcome = { ok: true } | { ok: false; message: string; issues: { path?: string | undefined; message: string }[]; uncertain?: true };

/**
 * Crée les éléments de départ `pending` un par un, au nom de la personne (stu-T7). Mandat D-288, L1-B : **un seul appel par
 * élément**, l'étape comprise — une réunion naît dans son étape (`meetings.schedule` avec `phase`, une transaction) ; un échec
 * n'a donc rien créé et un nouvel essai ne la crée qu'une fois. Un élément déjà créé (`outcomes`) n'est jamais renvoyé.
 * L1-B2 : après un échec **incertain** d'une réunion (réponse perdue, panne interne : `starterFailureUncertain`), le nouvel
 * essai relit d'abord les réunions du projet ; une réunion de même identité (`findStarterMeeting`) vaut création, rien n'est
 * renvoyé ; une relecture impossible ne renvoie rien non plus (l'échec reste incertain).
 * `running` (garde de l'étape) : un lancement pendant un autre (double clic, deux essais simultanés) est ignoré et rend
 * `null`. `onProgress` reçoit les résultats après chaque élément.
 */
export async function createStarterItems(args: {
  def: MethodDefinition;
  projectId: string;
  pending: readonly StarterItemDef[];
  asked: Record<string, Record<string, FieldValue>>;
  outcomes: Record<string, StarterOutcome>;
  running: { current: boolean };
  onProgress?: ((outcomes: Record<string, StarterOutcome>) => void) | undefined;
}): Promise<Record<string, StarterOutcome> | null> {
  if (args.running.current) return null;
  args.running.current = true;
  try {
    const next = { ...args.outcomes };
    for (const item of args.pending) {
      if (next[item.key]?.ok === true) continue;
      const req = starterRequest(args.def, item, args.projectId, args.asked[item.key] ?? {});
      const before = next[item.key];
      if (req.method === 'meetings.schedule' && before?.ok === false && before.uncertain) {
        try {
          const found = findStarterMeeting(item, await call('meetings.list', { projectId: args.projectId }));
          if (found) {
            next[item.key] = { ok: true };
            args.onProgress?.({ ...next });
            continue;
          }
        } catch (err) {
          const e = toApiError(err);
          next[item.key] = { ok: false, message: `Impossible de vérifier si la réunion a déjà été créée (${e.message}) : rien n’a été renvoyé.`, issues: [], uncertain: true };
          args.onProgress?.({ ...next });
          continue;
        }
      }
      try {
        if (req.method === 'meetings.schedule') await call('meetings.schedule', req.params as never);
        else await call('items.create', req.params as never);
        next[item.key] = { ok: true };
      } catch (err) {
        const e = toApiError(err);
        next[item.key] = { ok: false, message: e.message, issues: e.issues, ...(starterFailureUncertain(err instanceof ApiError ? err : null) ? { uncertain: true as const } : {}) };
      }
      args.onProgress?.({ ...next });
    }
    return next;
  } finally {
    args.running.current = false;
  }
}

/**
 * Étape « Éléments de départ » (stu-T7, Q-STU-4) : le projet existe déjà ; chaque élément coché est créé un par un, au nom
 * de la personne. Un échec n'annule ni le projet ni les éléments déjà
 * créés : il est listé avec sa raison et peut être réessayé. Rien n'est créé pour un élément décoché. Fermer l'étape après
 * l'avoir modifiée demande confirmation (UI-02) ; impossible pendant la création.
 */
function StarterItemsStep({ def, projectId, onDone }: { def: MethodDefinition; projectId: string; onDone: () => void }) {
  const items = useMemo(() => starterItems(def), [def]);
  const initial = useMemo(() => Object.fromEntries(items.map((i) => [i.key, starterCheckedByDefault(i)])), [items]);
  const [checked, setChecked] = useState<Record<string, boolean>>(initial);
  const [asked, setAsked] = useState<Record<string, Record<string, FieldValue>>>({});
  const [outcomes, setOutcomes] = useState<Record<string, StarterOutcome>>({});
  const [missing, setMissing] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  /** Envoi en cours, lu sans attendre le rendu suivant : un second clic dans le même instant ne relance rien (L1-B). */
  const running = useRef(false);
  const listRef = useRef<HTMLUListElement>(null);
  const isMeeting = (i: StarterItemDef) => isStarterMeeting(def, i);
  const pending = items.filter((i) => checked[i.key] && outcomes[i.key]?.ok !== true);
  const failures = items.filter((i) => outcomes[i.key]?.ok === false);
  const touched =
    Object.values(outcomes).some((o) => o.ok) ||
    items.some((i) => checked[i.key] !== initial[i.key]) ||
    Object.values(asked).some((vals) => Object.values(vals).some((v) => !isEmpty(v as never)));

  /** `explicit` : bouton « Passer cette étape » / « Terminer » ; sinon Échap, croix ou fond du dialogue. */
  const close = (explicit: boolean) => {
    if (busy) return; // création en cours : l'étape reste ouverte jusqu'à la fin
    const losing = pending.length > 0 && (!explicit || touched);
    if (losing) {
      // L1-B2 : une réunion non créée reste proposée, dans son étape, par « Planifier une réunion » (onglet Réunions).
      const message = pending.some(isMeeting)
        ? 'Quitter sans créer les éléments de départ cochés ? Une réunion prévue restera proposée, dans son étape, par « Planifier une réunion » (rubrique « Réunions » du projet) ; les autres éléments ne seront plus proposés.'
        : 'Quitter sans créer les éléments de départ cochés ? Ils ne seront plus proposés pour ce projet.';
      void askConfirm({ title: 'Quitter sans créer les éléments de départ ?', message, confirmLabel: 'Quitter sans créer', cancelLabel: 'Rester ici' }).then((yes) => {
        if (yes) onDone();
      });
      return;
    }
    onDone();
  };

  const focusFirst = (selector: string) => requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(selector)?.focus());

  const createChecked = async () => {
    if (running.current) return; // double clic : l'envoi en cours suffit
    // Champs obligatoires demandés (personne, date) : contrôlés avant tout envoi.
    const empty = new Set<string>();
    for (const item of pending) {
      for (const f of starterFieldsToAsk(def, item)) if (isEmpty((asked[item.key]?.[f.key] ?? null) as never)) empty.add(`${item.key}/${f.key}`);
    }
    setMissing(empty);
    if (empty.size > 0) {
      focusFirst('[aria-invalid="true"]');
      return;
    }
    setBusy(true);
    const next = await createStarterItems({ def, projectId, pending, asked, outcomes, running, onProgress: setOutcomes });
    if (!next) return; // un autre envoi était en cours : c'est lui qui termine l'étape
    setBusy(false);
    if (items.every((i) => !checked[i.key] || next[i.key]?.ok === true)) onDone();
    else focusFirst('[data-starter-failed] input[type="checkbox"]');
  };

  return (
    <Modal
      title="Nouveau projet — éléments de départ"
      onClose={() => close(false)}
      ownQuestion
      wide
      footer={
        <>
          <Button disabled={busy} onClick={() => close(true)}>
            {Object.values(outcomes).some((o) => o.ok) ? 'Terminer' : 'Passer cette étape'}
          </Button>
          <Button variant="primary" disabled={busy || pending.length === 0} onClick={() => void createChecked()}>
            {busy ? 'Création en cours…' : failures.length > 0 ? 'Réessayer les éléments en échec' : 'Créer les éléments cochés'}
          </Button>
        </>
      }
    >
      <p className="muted small" data-testid="wizard-step">
        Étape 3 sur 3
      </p>
      <p>
        Le projet est créé. La méthode propose ces éléments pour démarrer : décochez ceux dont vous n’avez pas besoin. Ce sont
        des exemples, modifiables ensuite.
      </p>
      {failures.length > 0 && (
        <p className="banner banner-warning" role="status">
          {plural(failures.length, 'élément n’a pas pu être créé : la raison est indiquée dessous', 'éléments n’ont pas pu être créés : la raison est indiquée sous chacun')}. Le projet et les autres éléments sont gardés.
        </p>
      )}
      <ul className="starter-items" aria-label="Éléments de départ" ref={listRef}>
        {items.map((item) => {
          const type = def.objectTypes.find((t) => t.key === item.typeKey);
          const phase = typeof item.phase === 'string' ? def.phases.find((p) => p.key === item.phase)?.label : undefined;
          const outcome = outcomes[item.key];
          const toAsk = starterFieldsToAsk(def, item);
          const fieldIssue = (key: string) =>
            missing.has(`${item.key}/${key}`)
              ? 'Obligatoire.'
              : outcome?.ok === false
                ? outcome.issues.find((i) => i.path === `fields.${key}` || i.path === key || (key === type?.roles?.date && i.path === 'date'))?.message
                : undefined;
          return (
            <li key={item.key} data-starter={item.key} {...(outcome?.ok === false ? { 'data-starter-failed': '' } : {})}>
              <label>
                <input
                  type="checkbox"
                  checked={!!checked[item.key]}
                  disabled={busy || outcome?.ok === true}
                  onChange={(e) => setChecked({ ...checked, [item.key]: e.target.checked })}
                />{' '}
                {item.title}{' '}
                <span className="muted small">
                  · {type?.label ?? item.typeKey}
                  {phase ? ` · étape « ${phase} »` : item.phase === null ? ' · hors étape' : ''}
                </span>
              </label>
              {item.description && <p className="muted small">{item.description}</p>}
              {checked[item.key] && outcome?.ok !== true &&
                toAsk.map((f) => {
                  const err = fieldIssue(f.key);
                  return (
                    <FormField key={f.key} label={`${f.label} — ${item.title}`} htmlFor={`np-s-${item.key}-${f.key}`} required error={err}>
                      <FieldInput
                        def={f}
                        id={`np-s-${item.key}-${f.key}`}
                        value={asked[item.key]?.[f.key]}
                        aria-invalid={err ? true : undefined}
                        onChange={(v) => setAsked({ ...asked, [item.key]: { ...(asked[item.key] ?? {}), [f.key]: v } })}
                      />
                    </FormField>
                  );
                })}
              {outcome?.ok === true && <p className="small">Créé.</p>}
              {outcome?.ok === false && (
                <p className="field-error">
                  Non créé : {outcome.message}
                  {outcome.issues.length > 0 && ` ${outcome.issues.map((i) => i.message).join(' ')}`}
                  {outcome.uncertain && isMeeting(item) && ' La réponse n’a pas été confirmée : un nouvel essai vérifie d’abord que la réunion n’existe pas déjà.'}
                </p>
              )}
              {outcome?.ok === false && isMeeting(item) && (
                <p className="muted small">Si vous quittez cette étape, la réunion reste proposée, dans son étape, par « Planifier une réunion » (rubrique « Réunions » du projet).</p>
              )}
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}

/** Statut d'un projet homonyme, en toutes lettres (sans code pour le distinguer). */
const STATUS_WORDS: Record<string, string> = { active: 'actif', closed: 'clôturé', archived: 'archivé' };

export function NewProjectWizard({
  onClose,
  onCreated,
  initialMethod,
  fromRequest,
}: {
  onClose: () => void;
  onCreated: (id: string) => void;
  /**
   * Projet créé pour une demande acceptée (audit du 2026-12-11, FUN-02) : nom et description préremplis ; `link` rattache le
   * projet à la demande **dans le même lot** que sa création (D-314) — le projet n'existe que si le rattachement réussit.
   */
  fromRequest?:
    | {
        ref: string;
        name: string;
        description: string;
        link: (call: CallFn, projectId: string) => Promise<void>;
        /**
         * Audit du 2026-12-16, FUN-N16 : valeurs de la fiche proposées par la demande pour les champs de la méthode choisie
         * (`requestProjectFields`) ; appliquées à chaque méthode lue, sans écraser une saisie, modifiables avant la création.
         */
        fields?: (def: MethodDefinition) => Record<string, FieldValue>;
      }
    | undefined;
  /**
   * Méthode et version déjà choisies (SM-12, E13 : « Utiliser » d'une carte de la page « Méthodes ») : la création s'ouvre à
   * l'étape des informations ; « Retour » permet d'en changer. Si la version n'est plus proposée, l'étape du choix s'ouvre comme
   * sans cette entrée.
   */
  initialMethod?: { key: string; version: string } | undefined;
}) {
  const methods = useQuery(() => call('methods.list'), [], exceptProjectContent);
  const [step, setStep] = useState<1 | 2>(initialMethod ? 2 : 1);
  /** Projet créé dont la méthode propose des éléments de départ : l'étape 3 s'affiche avant `onCreated`. */
  const [startedProject, setStartedProject] = useState<{ id: string; definition: MethodDefinition } | null>(null);
  const [methodKey, setMethodKey] = useState<string | null>(initialMethod?.key ?? null);
  const [version, setVersion] = useState<string | null>(initialMethod?.version ?? null);
  const initialChecked = useRef(false);
  useEffect(() => {
    if (!initialMethod || initialChecked.current || !methods.data) return;
    initialChecked.current = true;
    if (methodToUse(methods.data, initialMethod)) return;
    setStep(1);
    setMethodKey(null);
    setVersion(null);
  }, [methods.data, initialMethod]);
  const [name, setName] = useState(fromRequest?.name ?? '');
  // FUN-N24 : avertissement (jamais un refus) quand un projet de l'espace porte déjà ce nom, actif, clôturé ou archivé.
  const existingProjects = useQuery(() => call('projects.list', { status: ['active', 'closed', 'archived'] }), []);
  const homonyms = sameNameProjects(name, existingProjects.data ?? []);
  const [code, setCode] = useState('');
  const [description, setDescription] = useState(fromRequest?.description ?? '');
  const [advanced, setAdvanced] = useState(false);
  /** ERG-08 : bloc « Compléter le cadrage maintenant » déplié par la personne. */
  const [moreOpen, setMoreOpen] = useState(false);
  const [fields, setFields] = useState<Record<string, FieldValue>>({});
  const people = usePeople();
  const peopleList = useQuery(() => call('people.list', undefined), []);
  /** Valeurs proposées (demande, FUN-N16 ; soi-même, D-644) pour la méthode lue : elles ne comptent pas comme une saisie à protéger. */
  const suggested = useRef<Record<string, FieldValue>>({});
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const choices = useMemo(() => latestPublishedMethods(methods.data ?? []), [methods.data]);
  const copyKeys = useMemo(() => projectCopyKeys(methods.data ?? []), [methods.data]);
  const copies = choices.filter((m) => copyKeys.has(m.key));
  /**
   * D-356 : méthodes prêtes à l'emploi pas encore dans l'espace, proposées dans un groupe replié ; choisie, l'une d'elles est
   * ajoutée à l'espace (`methods.importDefinition`, même ajout que « Méthodes prêtes à l’emploi… » du Studio) au moment de
   * « Continuer ».
   */
  const canAddLibrary = true;
  /** Catalogue avec brouillons : une méthode de la bibliothèque présente seulement en brouillon n'est pas reproposée. */
  const allMethods = useQuery(() => (canAddLibrary ? call('methods.list', { includeDrafts: true }) : Promise.resolve([])), [canAddLibrary, methods.data], exceptProjectContent);
  const library = useMemo(() => (canAddLibrary && allMethods.data ? libraryChoices(allMethods.data) : []), [canAddLibrary, allMethods.data]);
  const [libraryPick, setLibraryPick] = useState<string | null>(null);
  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(new Set());
  const picked = library.find((e) => e.definition.key === libraryPick) ?? null;
  const [libraryError, setLibraryError] = useState<ApiError | null>(null);
  const [adding, setAdding] = useState(false);
  const addingRef = useRef(false);
  const origins = useExtensionOrigins();
  // R4 (chantier U, constat 15) : la méthode simple fournie est proposée d'abord (« Pour démarrer vite ») ; choix
  // réversible en attendant une règle partagée dans `method-choices.ts` (demande U-7).
  const recommended = choices.find((c) => c.origin === 'builtin' && c.key === RECOMMENDED_FIRST_METHOD) ?? choices[0];
  const selectedKey = methodKey ?? recommended?.key ?? null;
  const versions = (methods.data ?? []).filter((m) => m.key === selectedKey && m.status === 'published').sort((a, b) => compareSemver(b.version, a.version));
  const selectedVersion = version ?? versions[0]?.version ?? null;
  const read = useQuery(
    () => (selectedKey && selectedVersion ? call('methods.get', { key: selectedKey, version: selectedVersion }) : Promise.resolve(undefined)),
    [selectedKey, selectedVersion],
    exceptProjectContent,
  );
  /** Méthode choisie, une fois lue ; jamais la précédente, que `useQuery` garde pendant la lecture ou après un échec. */
  const chosen = read.data?.key === selectedKey && read.data?.version === selectedVersion ? read.data : undefined;
  const fieldIssues = new Map((error?.issues ?? []).map((i) => [i.path, i.message]));
  const declaredFields = chosen?.definition.projectFields ?? [];
  const projectFields = useShownFields(declaredFields, fields, { title: name }, `${selectedKey}@${selectedVersion}`);
  const setField = (key: string, value: FieldValue) => setFields(changeField(declaredFields, fields, key, value));
  /** ERG-08 : un champ replié porte une erreur : le bloc se montre. */
  const foldedError = projectFields.some((f) => !isKeyField(f) && fieldIssues.has(`fields.${f.key}`));
  // Requis exacts de la méthode choisie (UI-07) : mêmes valeurs que `projects.create` — défauts de la
  // définition puis saisie, puis formules — et même règle `missingRequired`. Prévision d'écran seulement :
  // la validation du noyau reste l'autorité à la création.
  const requiredMissing = useMemo(() => {
    if (!chosen) return [];
    const defs = chosen.definition.projectFields;
    const values = applyFormulas(defs, initialFieldValues(defs, fields).values, name);
    return missingRequired(defs, values, { title: name });
  }, [chosen, fields, name]);

  // D-990 : types proposés, d'après les méthodes et les modèles de cet Espace de travail.
  const templates = useQuery(() => call('projecttemplate.list', {}), [], (n) => n.some((x) => x.entityKind === 'project_template'));
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const types = useMemo(
    () =>
      methods.data && allMethods.data
        ? offeredTypes({
            methods: choices.filter((m) => !copyKeys.has(m.key)),
            library,
            defaultKey: recommended?.key ?? null,
            // Sans version publiée de sa méthode, un modèle ne mène à aucun projet (`readTemplateMethod`).
            templates: (templates.data ?? []).filter((t) => t.items > 0 && choices.some((m) => m.key === t.methodKey)),
            derivedFrom: new Map([...allMethods.data, ...choices].map((m) => [m.key, m.derivedFromKey])),
          })
        : null,
    [methods.data, allMethods.data, choices, copyKeys, library, recommended, templates.data],
  );

  // Garde de sortie (UI-02) : diff effectif — nom, code, description ou un champ de la fiche projet renseigné.
  const dirty =
    name !== (fromRequest?.name ?? '') ||
    code !== '' ||
    description !== (fromRequest?.description ?? '') ||
    Object.keys(fields).some((k) => fieldDiffers(suggested.current[k], fields[k]));
  const inFlight = useRef(false);
  const createdOk = useRef(false); // projet créé : plus rien à perdre — la navigation qui suit part sans dialogue
  const [confirmExit, setConfirmExit] = useState(false);
  /** « Créer le projet et fermer » proposé seulement à l'étape des informations, formulaire valide (UI-02) —
   *  tous les champs obligatoires de la méthode choisie renseignés, pas seulement le nom (UI-07). */
  const starters = useMemo(() => (chosen ? starterItems(chosen.definition) : []), [chosen]);
  const offered = useMemo(() => (chosen ? offeredFlows(chosen.definition) : []), [chosen]);
  // Le choix vaut pour cette méthode et cette version : une autre repart d'une case décochée.
  const [flowsOf, setFlowsOf] = useState<string | null>(null);
  const flowsKey = `${selectedKey}@${selectedVersion}`;
  const withFlows = flowsOf === flowsKey;
  // UXI-11 : à l'étape du choix, le nombre d'étapes est celui de la méthode cochée ; rien n'est annoncé tant qu'elle n'est pas lue, ni tant
  // que la personne n'a pas choisi : le choix fait d'avance dirait « sur 2 » avant un type qui en a 3.
  const stepsOf = picked && step === 1 ? starterItems(picked.definition) : starters;
  const decided = methodKey !== null || picked !== null;
  const totalSteps = (templateId || !decided) && step === 1 ? null : !chosen && !(picked && step === 1) ? null : stepsOf.length > 0 ? 3 : 2;
  // « Créer le projet et fermer » (garde de sortie) sauterait l'étape des éléments de départ : non proposé si la méthode
  // en a (stu-T7) ; la garde ne propose alors que de rester ou d'abandonner.
  const canSave = step === 2 && chosen !== undefined && name.trim() !== '' && selectedKey !== null && selectedVersion !== null && requiredMissing.length === 0 && starters.length === 0;
  const createAndClose = async () => (await create()) !== null;
  useDirtyGuard(() => !createdOk.current && dirty, canSave ? createAndClose : undefined);
  const requestClose = () => {
    if (!dirty) onClose();
    else setConfirmExit(true);
  };

  /** Crée le projet ; rend l'identifiant créé, ou `null` (erreur affichée, saisie conservée). */
  const create = async (): Promise<string | null> => {
    if (inFlight.current || !selectedKey || !selectedVersion) return null; // double soumission empêchée
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const params = {
        name,
        methodKey: selectedKey,
        methodVersion: selectedVersion,
        ...(code.trim() ? { code } : {}),
        ...(description.trim() ? { description } : {}),
        fields,
      };
      const link = fromRequest?.link;
      const added = withFlows ? offered : [];
      // Documents et réunions que la méthode crée d'office (D-767) : dans le même lot que le projet.
      const expected = chosen !== undefined && createsExpected(chosen.definition);
      const p = link || added.length > 0 || expected
        ? await withBatch(async (inBatch) => {
            const created = await inBatch('projects.create', params);
            if (link) await link(inBatch, created.id);
            // Automatismes de la méthode (D-634) : créés avec le projet, ou rien n'est créé.
            for (const f of added) await inBatch('flow.save', { projectId: created.id, name: f.name, spec: f.spec });
            if (expected) await inBatch('phases.createExpected', { projectId: created.id });
            return created;
          })
        : await call('projects.create', params);
      createdOk.current = true;
      return p.id;
    } catch (err) {
      const apiErr = toApiError(err);
      setError(apiErr);
      // Une erreur sur un champ avancé (code du projet) ouvre la section pour la montrer.
      if (apiErr.issues.some((i) => i.path === 'code')) setAdvanced(true);
      // Focus sur le premier champ invalide (section « Paramètres avancés » dépliée si besoin).
      requestAnimationFrame(() => focusField(issueTargetId(apiErr.issues[0]?.path, { name: 'np-name', code: 'np-code', description: 'np-desc' }, 'np-f-')));
      return null;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };


  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const id = await create();
    if (!id) return;
    // Définition figée au moment de la création : celle de la version du projet, même si une autre est publiée ensuite.
    if (starters.length > 0 && chosen) setStartedProject({ id, definition: chosen.definition });
    else onCreated(id);
  };

  /** Un modèle crée son projet dans sa propre fenêtre : rien de ce qui est déjà saisi ici n'y passerait. */
  const shownTypes = useMemo(
    () => (!fromRequest && !dirty ? types : (types ?? []).map((t) => ({ ...t, starts: t.starts.filter((s) => s.kind !== 'template') })).filter((t) => t.starts.length > 0)),
    [types, fromRequest, dirty],
  );
  const methodInUse = picked ? { key: picked.definition.key } : choices.find((m) => m.key === selectedKey);
  const template = (shownTypes ?? []).flatMap((t) => t.starts).find((s) => s.kind === 'template' && s.id === templateId);
  const chosenType = template ? shownTypes?.find((t) => t.starts.includes(template)) : methodInUse && shownTypes?.find((t) => t.type.key === typeOfMethod(methodInUse).key);
  const chooseStart = (s: ProjectStart) => {
    if (s.kind === 'template') return setTemplateId(s.id);
    if (s.kind === 'library') chooseLibrary(s.key);
    else chooseMethod(s.key);
  };
  const chooseType = (t: OfferedType) => chooseStart(t.starts[0]!);

  /** Méthode changée à l'étape 1 : les champs que la nouvelle méthode ne connaît pas sont perdus — averti d'abord. */
  const chooseMethod = (key: string) => {
    // Retour à la méthode déjà retenue (après un choix dans le groupe des prêtes à l'emploi) : rien ne change, ni version ni champs.
    if (key === selectedKey) {
      setTemplateId(null);
      setLibraryPick(null);
      setLibraryError(null);
      return;
    }
    const filled = Object.keys(fields).some((k) => fieldDiffers(suggested.current[k], fields[k]));
    const apply = () => {
      setMethodKey(key);
      setVersion(null);
      setTemplateId(null);
      setLibraryPick(null);
      setLibraryError(null);
    };
    if (!filled) return apply();
    void askConfirm({ title: 'Changer de méthode ?', message: 'Changer de méthode : les valeurs saisies dans des champs que la nouvelle méthode ne connaît pas seront perdues. Continuer ?', confirmLabel: 'Changer de méthode', cancelLabel: 'Garder la méthode' }).then((yes) => {
      if (yes) apply();
    });
  };
  /** Méthode prête à l'emploi choisie : même avertissement que `chooseMethod` si des champs sont déjà remplis. */
  const chooseLibrary = (key: string) => {
    const filled = Object.keys(fields).some((k) => fieldDiffers(suggested.current[k], fields[k]));
    const apply = () => {
      setTemplateId(null);
      setLibraryPick(key);
      setLibraryError(null);
    };
    if (!filled) return apply();
    void askConfirm({ title: 'Changer de méthode ?', message: 'Changer de méthode : les valeurs saisies dans des champs que la nouvelle méthode ne connaît pas seront perdues. Continuer ?', confirmLabel: 'Changer de méthode', cancelLabel: 'Garder la méthode' }).then((yes) => {
      if (yes) apply();
    });
  };

  const methodsOpen = openGroups.has('wizard-methods');
  // Un groupe ouvert le reste quand la personne choisit une méthode dans l'autre.
  const rememberGroup = (id: string, open: boolean) =>
    setOpenGroups((prev) => {
      if (prev.has(id) === open) return prev;
      const next = new Set(prev);
      if (open) next.add(id);
      else next.delete(id);
      return next;
    });
  /** Un groupe replié de méthodes prêtes à l'emploi, ouvert quand la méthode choisie s'y trouve ; rien si toutes sont déjà dans l'espace. */
  const libraryGroup = (testId: string, title: string, note: string, entries: readonly MethodLibraryEntry[]) =>
    entries.length > 0 && (
      <details
        className="method-library"
        data-testid={testId}
        open={openGroups.has(testId) || entries.some((e) => e.definition.key === libraryPick)}
        onToggle={(ev) => rememberGroup(testId, ev.currentTarget.open)}
      >
        <summary>
          {title} ({entries.length})
        </summary>
        <p className="muted small">{note}</p>
        <fieldset className="method-choices">
          <legend className="sr-only">{title}, pas encore dans l’Espace de travail</legend>
          {entries.map((e) => (
            <Fragment key={e.definition.key}>
              <label className={e.definition.key === libraryPick ? 'method-choice selected' : 'method-choice'} data-library-choice={e.definition.key}>
                <input type="radio" name="method" value={e.definition.key} checked={e.definition.key === libraryPick && !template} disabled={adding} onChange={() => chooseLibrary(e.definition.key)} />
                <span className="method-choice-body">
                  <span className="method-choice-title">{e.definition.name}</span>
                  <span className="muted">{firstSentence(e.idea).head}</span>
                </span>
              </label>
              {methodsOpen && e.definition.key === libraryPick && <MethodSummary definition={e.definition} rest={firstSentence(e.idea).rest} />}
            </Fragment>
          ))}
        </fieldset>
      </details>
    );

  /** Une méthode de l'Espace de travail, à cocher. */
  const methodChoice = (m: (typeof choices)[number]) => (
    <Fragment key={m.key}>
      <label className={m.key === selectedKey ? 'method-choice selected' : 'method-choice'}>
        <input
          type="radio"
          name="method"
          value={m.key}
          checked={m.key === selectedKey && !libraryPick && !template}
          disabled={adding}
          onChange={() => chooseMethod(m.key)}
        />
        <span className="method-choice-body">
          <span className="method-choice-title">
            {m.name}
            {choiceOrigin(m, choices) && <span className="muted" data-method-origin> · {choiceOrigin(m, choices)}</span>}
            {origins.method(m.key, m.version) && <span className="muted" data-origin="extension"> · {origins.method(m.key, m.version)}</span>}
          </span>
          {/* NOV-09 : une phrase par méthode ; la suite sous « Voir le détail » de la méthode choisie. Version : dans « Paramètres avancés ». */}
          <span className="muted">{methodWords(m).head}</span>
        </span>
      </label>
      {/* Hors du libellé du bouton radio : le détail déplié n'entre pas dans son nom lu. */}
      {methodsOpen && m.key === selectedKey && !libraryPick && <MethodSummary definition={chosen?.definition} rest={methodWords(m).rest} />}
    </Fragment>
  );

  /** « Continuer » : une méthode prête à l'emploi est d'abord ajoutée à l'espace, puis choisie ; un refus est montré, rien d'autre ne change. */
  const next = async () => {
    if (template) return setComposing(true);
    if (!picked) {
      setMethodKey(selectedKey);
      return setStep(2);
    }
    if (addingRef.current) return; // double clic : l'ajout en cours suffit
    addingRef.current = true;
    setAdding(true);
    setLibraryError(null);
    try {
      const r = await call('methods.importDefinition', { definition: picked.definition });
      methods.reload();
      setMethodKey(r.record.key);
      setVersion(r.record.version);
      setLibraryPick(null);
      setStep(2);
    } catch (e) {
      setLibraryError(toApiError(e));
    } finally {
      addingRef.current = false;
      setAdding(false);
    }
  };

  // Champs gardés au changement de méthode : seulement ceux que la nouvelle version connaît (les autres, signalés,
  // sont retirés dès que la version choisie est lue).
  const prunedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!chosen || !selectedKey || prunedFor.current === `${selectedKey}@${selectedVersion}`) return;
    prunedFor.current = `${selectedKey}@${selectedVersion}`;
    const known = new Set(chosen.definition.projectFields.map((f) => f.key));
    const proposals = fromRequest?.fields?.(chosen.definition) ?? {};
    const previous = suggested.current;
    suggested.current = proposals;
    // Une valeur encore égale à la proposition précédente est remplacée par celle de la nouvelle méthode ; une saisie est gardée.
    setFields((fs) => ({
      ...proposals,
      ...Object.fromEntries(Object.entries(fs).filter(([k, v]) => known.has(k) && fieldDiffers(previous[k], v))),
    }));
  }, [chosen, selectedKey, selectedVersion, fromRequest]);

  // Soi-même comme responsable (D-644), une fois par méthode et seulement quand la liste des personnes est vraiment lue : avant, tout
  // espace paraît n'avoir qu'une personne. Une valeur déjà là, saisie ou reprise d'une demande, reste.
  const ownFor = useRef<string | null>(null);
  useEffect(() => {
    if (!chosen || !peopleList.data || peopleList.failed || !people || ownFor.current === flowsKey) return;
    ownFor.current = flowsKey;
    const own = ownRole(chosen.definition.projectFields, withPeopleList(people, peopleList.data));
    suggested.current = { ...own, ...suggested.current };
    setFields((fs) => ({ ...own, ...fs }));
  }, [chosen, flowsKey, people, peopleList.data, peopleList.failed]);

  if (startedProject) {
    return <StarterItemsStep def={startedProject.definition} projectId={startedProject.id} onDone={() => onCreated(startedProject.id)} />;
  }

  if (composing && template?.kind === 'template') {
    return <CreateFromTemplateDialog templateId={template.id} onClose={() => setComposing(false)} onMade={onClose} onOpen={onCreated} />;
  }

  /** Résumé de la méthode retenue, sous le type : le mot « méthode » n'arrive qu'ici. */
  const words = picked ? { name: picked.definition.name, ...firstSentence(picked.idea) } : chosen ? { name: chosen.name, ...methodWords(chosen) } : null;

  return (
    <>
    <Modal
      title={`${fromRequest ? `Projet pour la demande ${fromRequest.ref}` : 'Nouveau projet'} — ${step === 1 ? 'type de projet' : 'informations'}`}
      onClose={requestClose}
      ownQuestion
      wide
      footer={
        step === 1 ? (
          <>
            <Button onClick={requestClose}>Annuler</Button>
            <Button variant="primary" disabled={(!selectedKey && !picked) || adding} onClick={() => void next()}>
              {adding ? 'Ajout de la méthode…' : picked && methodsOpen && !template ? 'Ajouter la méthode et continuer' : 'Continuer'}
            </Button>
          </>
        ) : (
          <>
            <span className="muted small footer-left" role="status" data-testid="wizard-save-state">
              {busy ? 'Création en cours…' : dirty ? 'Modifications non enregistrées' : ''}
            </span>
            <Button onClick={requestClose}>Annuler</Button>
            <Button onClick={() => setStep(1)}>Retour</Button>
            <Button variant="primary" type="submit" form="new-project-form" disabled={busy || !name.trim() || !chosen} aria-describedby={name.trim() ? undefined : 'np-name-hint'}>
              Créer le projet
            </Button>
          </>
        )
      }
    >
      {/* UI-07 : étape annoncée à l'écran (« Étape 1 sur 2 », « Étape 2 sur 2 »). */}
      <p className="muted small" data-testid="wizard-step">
        {totalSteps ? `Étape ${step} sur ${totalSteps}` : `Étape ${step}`}
      </p>
      {methods.loading && !methods.data && <Spinner />}
      <ErrorBanner error={methods.error} />
      {step === 1 && !shownTypes && !methods.error && !allMethods.error && <Spinner />}
      {step === 1 && shownTypes && <ProjectTypeChoice types={shownTypes} chosen={chosenType} start={template ? startId(template) : methodInUse ? `methode:${methodInUse.key}` : null} disabled={adding} onType={chooseType} onStart={chooseStart} />}
      {step === 1 && libraryError && <ErrorBanner error={libraryError} />}
      {step === 1 && !template && words && (
        <div className="project-type-method" data-testid="wizard-method-used">
          <p>
            Méthode utilisée : <strong>{words.name}</strong>. <span className="muted">{words.head}</span>
          </p>
          {!methodsOpen && <MethodSummary definition={picked?.definition ?? chosen?.definition} rest={words.rest} />}
        </div>
      )}
      {step === 1 && (
        <details className="method-library" data-testid="wizard-methods" open={methodsOpen} onToggle={(ev) => ev.target === ev.currentTarget && rememberGroup('wizard-methods', ev.currentTarget.open)}>
          <summary>Choisir une autre méthode</summary>
          <fieldset className="method-choices">
            <legend>Méthode du projet</legend>
            {choices.filter((m) => !copyKeys.has(m.key)).map(methodChoice)}
          </fieldset>
          {copies.length > 0 && (
            <details
              className="method-library"
              data-testid="wizard-project-copies"
              open={openGroups.has('wizard-project-copies') || (!libraryPick && copies.some((m) => m.key === selectedKey))}
              onToggle={(ev) => rememberGroup('wizard-project-copies', ev.currentTarget.open)}
            >
              <summary>
                {PROJECT_COPIES_TITLE} ({copies.length})
              </summary>
              <p className="muted small">Une rubrique ajoutée à un seul projet crée une copie de sa méthode. Choisissez-en une pour repartir des mêmes rubriques.</p>
              <fieldset className="method-choices">
                <legend className="sr-only">{PROJECT_COPIES_TITLE}</legend>
                {copies.map(methodChoice)}
              </fieldset>
            </details>
          )}
          {libraryGroup('wizard-library', 'Plus de méthodes prêtes à l’emploi', WIZARD_LIBRARY_NOTE, library.filter((e) => !e.projectType))}
        </details>
      )}
      {step === 1 && selectedKey && !libraryPick && !template && <ClosedLessons methodKey={selectedKey} />}
      {step === 2 && (
        <form id="new-project-form" onSubmit={submit}>
          <ErrorBanner error={error} />
          {chosen && (
            <p className="muted">
              Méthode : <strong>{chosen.name}</strong>
              {requiredFieldsSentence(chosen) ? `. ${requiredFieldsSentence(chosen)}` : '.'}
            </p>
          )}
          <FormField label="Nom du projet" htmlFor="np-name" required error={fieldIssues.get('name')} hint={name.trim() ? undefined : 'Donnez un nom au projet pour pouvoir le créer.'}>
            <input id="np-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} autoFocus aria-describedby={homonyms.length > 0 ? 'np-name-homonym' : undefined} />
          </FormField>
          {homonyms.length > 0 && (
            <p id="np-name-homonym" className="small text-warning" role="status" data-testid="np-name-homonym">
              {homonyms.length > 1 ? `${homonyms.length} projets portent déjà ce nom` : 'Un projet porte déjà ce nom'}
              {` (${homonyms.map((p) => (p.code ? p.code : STATUS_WORDS[p.status])).join(', ')})`}. Vous pouvez le créer quand même ; donnez-lui un code (« Paramètres
              avancés ») pour les distinguer dans les listes.
            </p>
          )}
          {/* ERG-08 (audit du 21/12/2026) : visibles, les champs obligatoires, le responsable et la date de fin ; le reste du
              cadrage (description, objectifs, contexte…) est replié et se complète aussi plus tard dans la Fiche projet. Un champ
              replié en erreur rouvre le bloc. Code et version de la méthode restent dans « Paramètres avancés ». */}
          {projectFields.filter(isKeyField).map((f) => (
            <WizardProjectField key={f.key} def={f} value={fields[f.key]} siblings={fields} onChange={(v) => setField(f.key, v)} error={fieldIssues.get(`fields.${f.key}`)} />
          ))}
          <details className="wizard-more" data-wizard-more open={moreOpen || foldedError || undefined} onToggle={(e) => setMoreOpen((e.currentTarget as HTMLDetailsElement).open)}>
            <summary>Compléter le cadrage maintenant (facultatif)</summary>
            <p className="muted small">Vous pourrez aussi remplir ces champs plus tard, dans la Fiche projet.</p>
            <FormField label="Description" htmlFor="np-desc">
              <textarea id="np-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
            </FormField>
            {projectFields
              .filter((f) => !isKeyField(f))
              .map((f) => (
                <WizardProjectField key={f.key} def={f} value={fields[f.key]} siblings={fields} onChange={(v) => setField(f.key, v)} error={fieldIssues.get(`fields.${f.key}`)} />
              ))}
          </details>
          {offered.length > 0 && (
            <div className="wizard-flows" data-testid="wizard-flows">
              <label className="checkbox">
                <input type="checkbox" checked={withFlows} aria-describedby="np-flows" onChange={(e) => setFlowsOf(e.target.checked ? flowsKey : null)} />
                {offered.length > 1 ? `Ajouter les ${offered.length} automatismes proposés par la méthode` : 'Ajouter l’automatisme proposé par la méthode'}
              </label>
              <p className="muted small" id="np-flows">
                {offered.map((f) => f.name).join(' ; ')}. Vous pourrez aussi les ajouter plus tard, dans « Automatismes ».
              </p>
            </div>
          )}
          <button type="button" className="disclosure" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>
            <Sign kind={advanced ? 'open' : 'closed'} /> Paramètres avancés
          </button>
          <div hidden={!advanced} className="advanced">
            <div className="form-grid">
              <FormField label="Code du projet" htmlFor="np-code" hint="Identifiant court et unique, facultatif.">
                <input id="np-code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={40} />
              </FormField>
              <FormField label="Version de la méthode" htmlFor="np-version">
                <select id="np-version" value={selectedVersion ?? ''} onChange={(e) => setVersion(e.target.value)}>
                  {versions.map((v) => (
                    <option key={v.version} value={v.version}>
                      {v.version}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
          </div>
        </form>
      )}
      {step === 2 && selectedKey && <ClosedLessons methodKey={selectedKey} />}
    </Modal>
    {confirmExit && (
      <ConfirmClose
        onContinue={() => setConfirmExit(false)}
        onDiscard={() => {
          setConfirmExit(false);
          onClose();
        }}
        onSave={canSave ? () => void createAndClose().then((id) => id && onClose()) : undefined}
        busy={busy}
      />
    )}
    </>
  );
}
