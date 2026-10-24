/**
 * Création guidée d'un projet (UC-04, UC-05) : 1) choix explicite d'une méthode et de sa version,
 * 2) informations minimales, avec paramètres avancés facultatifs sans perte de saisie,
 * 3) seulement si la méthode en propose : éléments de départ décochables, créés après le projet (Q-STU-4, stu-T7).
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { FieldValue, MethodVersionRecord, MethodVersionSummary } from '../../../core/contracts/entities';
import type { MethodDefinition, StarterItemDef } from '../../../core/contracts/method';
import { starterCheckedByDefault, starterFieldsToAsk, starterItems, starterRequest } from '../../../core/studio/starter-items';
import { applyFormulas } from '../../../core/domain/expressions';
import { initialFieldValues, missingRequired } from '../../../core/domain/fields';
import { compareSemver } from '../../../core/domain/semver';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { FieldInput } from '../../components/FieldInput';
import { Button, ConfirmClose, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { permissionFor, type Permission } from '../../components/permissions';
import { fieldDiffers, focusField, issueTargetId, useDirtyGuard } from '../../components/leave-guard';
import { useExtensionOrigins } from './extension-origins';
import { latestPublishedMethods } from './method-choices';

/** Méthode proposée par défaut pour un nouveau projet (R4). */
const RECOMMENDED_FIRST_METHOD = 'builtin.simple';

/**
 * UI-07 : phrase « obligatoire » de l'étape 2, calculée sur la définition de la méthode choisie — jamais
 * « seul le nom » quand la méthode impose d'autres champs de fiche projet. `null` : définition pas encore lue.
 */
export function requiredFieldsSentence(record: MethodVersionRecord | undefined): string | null {
  if (!record) return null;
  const required = record.definition.projectFields.filter((f) => f.required).map((f) => f.label);
  return required.length === 0 ? 'Seul le nom du projet est obligatoire.' : `Champs obligatoires : ${['Nom du projet', ...required].join(', ')}.`;
}

function MethodSummary({ record }: { record: MethodVersionRecord | undefined }) {
  if (!record) return null;
  const d = record.definition;
  return (
    <div className="method-summary">
      <div>
        <strong>Contenu :</strong> {d.objectTypes.map((t) => t.pluralLabel).join(', ') || 'aucun type d’objet'}
      </div>
      <div>
        <strong>Vues :</strong> {d.views.map((v) => v.label).join(', ') || 'aucune'}
      </div>
      <div>
        <strong>Phases :</strong> {d.phases.length ? d.phases.map((p) => p.label).join(' → ') : 'aucune phase imposée'}
      </div>
    </div>
  );
}

/** Résultat de la création d'un élément de départ : créé, ou raison de l'échec. */
type StarterOutcome = { ok: true } | { ok: false; message: string };

/**
 * Étape « Éléments de départ » (stu-T7, Q-STU-4) : le projet existe déjà ; chaque élément coché est créé un par un, au nom
 * de la personne et avec ses droits (droit lu sur le projet créé). Un échec n'annule ni le projet ni les éléments déjà
 * créés : il est listé avec sa raison et peut être réessayé. Rien n'est créé pour un élément décoché.
 */
function StarterItemsStep({ def, projectId, onDone }: { def: MethodDefinition; projectId: string; onDone: () => void }) {
  const items = useMemo(() => starterItems(def), [def]);
  const [checked, setChecked] = useState<Record<string, boolean>>(() => Object.fromEntries(items.map((i) => [i.key, starterCheckedByDefault(i)])));
  const [asked, setAsked] = useState<Record<string, Record<string, FieldValue>>>({});
  const [outcomes, setOutcomes] = useState<Record<string, StarterOutcome>>({});
  const [rights, setRights] = useState<{ items: Permission; meetings: Permission } | null>(null);
  const [busy, setBusy] = useState(false);
  const isMeeting = (i: StarterItemDef) => def.objectTypes.find((t) => t.key === i.typeKey)?.traits.includes('meeting') ?? false;
  useEffect(() => {
    let live = true;
    Promise.all([permissionFor('items.create', projectId), permissionFor('meetings.schedule', projectId)]).then(
      ([itemsRight, meetingsRight]) => live && setRights({ items: itemsRight, meetings: meetingsRight }),
      () => live && setRights({ items: 'partial', meetings: 'partial' }),
    );
    return () => {
      live = false;
    };
  }, [projectId]);
  const right = (i: StarterItemDef): Permission | null => (rights ? (isMeeting(i) ? rights.meetings : rights.items) : null);
  const pending = items.filter((i) => checked[i.key] && outcomes[i.key]?.ok !== true && right(i) !== 'no');
  const failures = items.filter((i) => outcomes[i.key]?.ok === false);

  const createChecked = async () => {
    setBusy(true);
    const next = { ...outcomes };
    for (const item of pending) {
      const req = starterRequest(def, item, projectId, asked[item.key] ?? {});
      try {
        if (req.method === 'meetings.schedule') await call('meetings.schedule', req.params as never);
        else await call('items.create', req.params as never);
        next[item.key] = { ok: true };
      } catch (err) {
        next[item.key] = { ok: false, message: toApiError(err).message };
      }
      setOutcomes({ ...next });
    }
    setBusy(false);
    if (items.every((i) => !checked[i.key] || next[i.key]?.ok === true || right(i) === 'no')) onDone();
  };

  return (
    <Modal
      title="Nouveau projet — éléments de départ"
      onClose={onDone}
      wide
      footer={
        <>
          <Button disabled={busy} onClick={onDone}>
            {Object.values(outcomes).some((o) => o.ok) ? 'Terminer' : 'Passer cette étape'}
          </Button>
          <Button variant="primary" disabled={busy || rights === null || pending.length === 0} onClick={() => void createChecked()}>
            {failures.length > 0 ? 'Réessayer les éléments en échec' : 'Créer les éléments cochés'}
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
      <ul className="starter-items" aria-label="Éléments de départ">
        {items.map((item) => {
          const type = def.objectTypes.find((t) => t.key === item.typeKey);
          const phase = typeof item.phase === 'string' ? def.phases.find((p) => p.key === item.phase)?.label : undefined;
          const r = right(item);
          const outcome = outcomes[item.key];
          const toAsk = starterFieldsToAsk(def, item);
          return (
            <li key={item.key} data-starter={item.key}>
              <label>
                <input
                  type="checkbox"
                  checked={!!checked[item.key] && r !== 'no'}
                  disabled={busy || r === 'no' || outcome?.ok === true}
                  onChange={(e) => setChecked({ ...checked, [item.key]: e.target.checked })}
                />{' '}
                {item.title} <span className="muted small">· {type?.label ?? item.typeKey}{phase ? ` · phase « ${phase} »` : ''}</span>
              </label>
              {item.description && <p className="muted small">{item.description}</p>}
              {r === 'no' && <p className="muted small">Votre compte ne peut pas créer ce type d’élément dans ce projet.</p>}
              {r === 'partial' && <p className="muted small">Création permise selon le type : un refus éventuel sera signalé.</p>}
              {checked[item.key] && r !== 'no' && outcome?.ok !== true &&
                toAsk.map((f) => (
                  <FormField key={f.key} label={f.label} htmlFor={`np-s-${item.key}-${f.key}`} required>
                    <FieldInput
                      def={f}
                      id={`np-s-${item.key}-${f.key}`}
                      value={asked[item.key]?.[f.key]}
                      onChange={(v) => setAsked({ ...asked, [item.key]: { ...(asked[item.key] ?? {}), [f.key]: v } })}
                    />
                  </FormField>
                ))}
              {outcome?.ok === true && <p className="small" role="status">Créé.</p>}
              {outcome?.ok === false && (
                <p className="field-error" role="alert">
                  Non créé : {outcome.message}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}

export function NewProjectWizard({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const methods = useQuery(() => call('methods.list'), []);
  const [step, setStep] = useState<1 | 2>(1);
  /** Projet créé dont la méthode propose des éléments de départ : l'étape 3 s'affiche avant `onCreated`. */
  const [startedProject, setStartedProject] = useState<string | null>(null);
  const [methodKey, setMethodKey] = useState<string | null>(null);
  const [version, setVersion] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [advanced, setAdvanced] = useState(false);
  const [fields, setFields] = useState<Record<string, FieldValue>>({});
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const choices = useMemo(() => latestPublishedMethods(methods.data ?? []), [methods.data]);
  const origins = useExtensionOrigins();
  // R4 (chantier U, constat 15) : la méthode simple fournie est proposée d'abord (« Pour démarrer vite ») ; choix
  // réversible en attendant une règle partagée dans `method-choices.ts` (demande U-7).
  const recommended = choices.find((c) => c.origin === 'builtin' && c.key === RECOMMENDED_FIRST_METHOD) ?? choices[0];
  const selectedKey = methodKey ?? recommended?.key ?? null;
  const versions = (methods.data ?? []).filter((m) => m.key === selectedKey && m.status === 'published').sort((a, b) => compareSemver(b.version, a.version));
  const selectedVersion = version ?? versions[0]?.version ?? null;
  const record = useQuery(
    () => (selectedKey && selectedVersion ? call('methods.get', { key: selectedKey, version: selectedVersion }) : Promise.resolve(undefined)),
    [selectedKey, selectedVersion],
  );
  const fieldIssues = new Map((error?.issues ?? []).map((i) => [i.path, i.message]));
  // Requis exacts de la méthode choisie (UI-07) : mêmes valeurs que `projects.create` — défauts de la
  // définition puis saisie, puis formules — et même règle `missingRequired`. Prévision d'écran seulement :
  // la validation du noyau reste l'autorité à la création.
  const requiredMissing = useMemo(() => {
    if (!record.data) return [];
    const defs = record.data.definition.projectFields;
    const values = applyFormulas(defs, initialFieldValues(defs, fields).values, name);
    return missingRequired(defs, values);
  }, [record.data, fields, name]);

  // Garde de sortie (UI-02) : diff effectif — nom, code, description ou un champ de la fiche projet renseigné.
  const dirty =
    name !== '' ||
    code !== '' ||
    description !== '' ||
    Object.keys(fields).some((k) => fieldDiffers(undefined, fields[k]));
  const inFlight = useRef(false);
  const createdOk = useRef(false); // projet créé : plus rien à perdre — la navigation qui suit part sans dialogue
  const [confirmExit, setConfirmExit] = useState(false);
  /** « Créer le projet et fermer » proposé seulement à l'étape des informations, formulaire valide (UI-02) —
   *  tous les champs obligatoires de la méthode choisie renseignés, pas seulement le nom (UI-07). */
  const canSave = step === 2 && name.trim() !== '' && selectedKey !== null && selectedVersion !== null && requiredMissing.length === 0;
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
      const p = await call('projects.create', {
        name,
        methodKey: selectedKey,
        methodVersion: selectedVersion,
        ...(code.trim() ? { code } : {}),
        ...(description.trim() ? { description } : {}),
        fields,
      });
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

  const starters = useMemo(() => (record.data ? starterItems(record.data.definition) : []), [record.data]);
  const totalSteps = starters.length > 0 ? 3 : 2;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const id = await create();
    if (!id) return;
    if (starters.length > 0) setStartedProject(id);
    else onCreated(id);
  };

  /** Méthode changée à l'étape 1 : les champs que la nouvelle méthode ne connaît pas sont perdus — averti d'abord. */
  const chooseMethod = (key: string) => {
    const filled = Object.keys(fields).some((k) => fieldDiffers(undefined, fields[k]));
    if (filled && !window.confirm('Changer de méthode : les valeurs saisies dans des champs que la nouvelle méthode ne connaît pas seront perdues. Continuer ?')) return;
    setMethodKey(key);
    setVersion(null);
  };
  // Champs gardés au changement de méthode : seulement ceux que la nouvelle version connaît (les autres, signalés,
  // sont retirés dès que la version choisie est lue).
  const prunedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!record.data || !selectedKey || prunedFor.current === `${selectedKey}@${selectedVersion}`) return;
    prunedFor.current = `${selectedKey}@${selectedVersion}`;
    const known = new Set(record.data.definition.projectFields.map((f) => f.key));
    setFields((fs) => Object.fromEntries(Object.entries(fs).filter(([k]) => known.has(k))));
  }, [record.data, selectedKey, selectedVersion]);

  if (startedProject && record.data) {
    return <StarterItemsStep def={record.data.definition} projectId={startedProject} onDone={() => onCreated(startedProject)} />;
  }

  return (
    <>
    <Modal
      title={step === 1 ? 'Nouveau projet — choisir une méthode' : 'Nouveau projet — informations'}
      onClose={requestClose}
      wide
      footer={
        step === 1 ? (
          <>
            <Button onClick={requestClose}>Annuler</Button>
            <Button variant="primary" disabled={!selectedKey} onClick={() => setStep(2)}>
              Continuer
            </Button>
          </>
        ) : (
          <>
            <span className="muted small footer-left" role="status" data-testid="wizard-save-state">
              {busy ? 'Création en cours…' : dirty ? 'Modifications non enregistrées' : ''}
            </span>
            <Button onClick={requestClose}>Annuler</Button>
            <Button onClick={() => setStep(1)}>Retour</Button>
            <Button variant="primary" type="submit" form="new-project-form" disabled={busy || !name.trim()}>
              Créer le projet
            </Button>
          </>
        )
      }
    >
      {/* UI-07 : étape annoncée à l'écran (« Étape 1 sur 2 », « Étape 2 sur 2 »). */}
      <p className="muted small" data-testid="wizard-step">
        Étape {step} sur {totalSteps}
      </p>
      {methods.loading && !methods.data && <Spinner />}
      <ErrorBanner error={methods.error} />
      {step === 1 && (
        <fieldset className="method-choices">
          <legend>Méthode du projet</legend>
          {choices.map((m) => (
            <label key={m.key} className={m.key === selectedKey ? 'method-choice selected' : 'method-choice'}>
              <input
                type="radio"
                name="method"
                value={m.key}
                checked={m.key === selectedKey}
                onChange={() => chooseMethod(m.key)}
              />
              <span className="method-choice-body">
                <span className="method-choice-title">
                  {m.name} <span className="muted">v{m.version}</span>
                  {m.origin !== 'builtin' && <span className="muted"> · méthode de l’espace</span>}
                  {origins.method(m.key, m.version) && <span className="muted" data-origin="extension"> · {origins.method(m.key, m.version)}</span>}
                </span>
                <span className="muted">{m.description}</span>
                {m.key === selectedKey && <MethodSummary record={record.data} />}
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {step === 2 && (
        <form id="new-project-form" onSubmit={submit}>
          <ErrorBanner error={error} />
          <p className="muted">
            Méthode : <strong>{record.data?.name}</strong> v{selectedVersion}
            {requiredFieldsSentence(record.data) ? `. ${requiredFieldsSentence(record.data)}` : '.'}
          </p>
          <FormField label="Nom du projet" htmlFor="np-name" required error={fieldIssues.get('name')}>
            <input id="np-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} autoFocus />
          </FormField>
          {/* R4 (chantier U, constat 16) : champs de la fiche projet (objectif, responsable, dates…) et description
              visibles ; seuls le code et la version de la méthode restent dans « Paramètres avancés ». */}
          <FormField label="Description" htmlFor="np-desc">
            <textarea id="np-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </FormField>
          {record.data?.definition.projectFields.map((f) => (
            <FormField key={f.key} label={f.label} htmlFor={`np-f-${f.key}`} required={f.required} hint={f.description} error={fieldIssues.get(`fields.${f.key}`)}>
              <FieldInput def={f} id={`np-f-${f.key}`} value={fields[f.key]} onChange={(v) => setFields({ ...fields, [f.key]: v })} />
            </FormField>
          ))}
          <button type="button" className="disclosure" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>
            {advanced ? '▾' : '▸'} Paramètres avancés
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
