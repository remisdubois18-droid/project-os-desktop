/**
 * « Ajouter un champ » depuis une fiche du projet (D-915) : un nom, un genre, une place. L'aperçu est calculé sans rien écrire ; l'ajout
 * prépare la méthode, la publie et y fait passer le projet en une fois, comme une rubrique ajoutée (D-783).
 */
import { useEffect, useState } from 'react';
import type { SpaceScope } from '../../../core/contracts/api/core';
import type { Project } from '../../../core/contracts/entities';
import { QUICK_FIELD_TYPES, type MethodDefinition, type QuickFieldType } from '../../../core/contracts/method';
import { hasChoices, sheetOf, type AddedField } from '../../../core/studio/add-field';
import { FIELD_TYPE_LABELS } from '../../../core/studio/method-words';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { useLockGuard } from '../../components/leave-guard';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { usePrefs } from '../../shell/menu/usePreferences';
import { Preview } from './AddSpaceDialog';
import { CARRY_FAILED, carryDashboard, dashboardToCarry } from './dashboard-carry';

export const ADD_FIELD_TITLE = 'Ajouter un champ';
const NO_SECTION = '';

/** `typeKey` nul : la fiche du projet. `onAdded` reçoit le projet passé à sa nouvelle version ; la fenêtre ne se ferme pas d'elle-même. */
export function AddFieldDialog({ project, def, typeKey, onClose, onAdded }: { project: Project; def: MethodDefinition; typeKey: string | null; onClose: () => void; onAdded: (moved: Project) => void }) {
  const toast = useToast();
  const prefs = usePrefs();
  const sheet = sheetOf(def, typeKey);
  const sections = sheet?.form?.sections ?? [];
  const [label, setLabel] = useState('');
  const [type, setType] = useState<QuickFieldType>('text');
  const [choices, setChoices] = useState('');
  const [section, setSection] = useState(sections.at(-1)?.key ?? NO_SECTION);
  const [picked, setPicked] = useState<SpaceScope | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const options = choices.split('\n').map((o) => o.trim()).filter(Boolean);
  const complete = label.trim() !== '' && (!hasChoices(type) || options.length > 0);
  const field: AddedField = { typeKey, label: label.trim(), type, section: section || null, ...(hasChoices(type) ? { options } : {}) };
  // L'aperçu attend une pause dans la frappe ; l'accord porte sur la saisie du moment, jamais sur un aperçu en retard.
  const wanted = complete ? JSON.stringify(field) : '';
  const [asked, setAsked] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setAsked(wanted), 250);
    return () => clearTimeout(t);
  }, [wanted]);
  const preview = useQuery(
    () => (asked ? call('projects.fieldPlan', { id: project.id, field: JSON.parse(asked) as AddedField, ...(picked ? { scope: picked } : {}) }) : Promise.resolve(null)),
    [project.id, project.rev, asked, picked],
  );
  const dirty = label.trim() !== '' || choices.trim() !== '';
  useLockGuard(dirty, 'refuse');
  const plan = complete && !preview.error ? preview.data : null;
  const ready = !!plan && asked === wanted && !preview.loading && !preview.failed && plan.plan.blocking.length === 0;

  const add = async () => {
    if (!plan || !ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { project: moved } = await call('projects.addField', { id: project.id, rev: project.rev, field, scope: plan.scope });
      onAdded(moved);
      toast.success(`Champ ajouté : « ${field.label} »`);
      const layout = moved.methodKey === project.methodKey ? null : dashboardToCarry(prefs, project.methodKey, moved.methodKey);
      if (layout && prefs) await carryDashboard(prefs, layout, moved.methodKey).catch((e: Error) => toast.error(CARRY_FAILED.title, [CARRY_FAILED.detail, e.message]));
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={ADD_FIELD_TITLE}
      onClose={onClose}
      unsaved={dirty && !busy}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="add-field-form" disabled={busy || !ready}>
            {busy ? 'Ajout en cours…' : 'Ajouter ce champ'}
          </Button>
        </>
      }
    >
      <form
        id="add-field-form"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <p>{typeKey === null ? 'Le champ paraîtra dans la fiche du projet.' : `Le champ paraîtra dans la fiche de chaque élément « ${sheet?.label ?? ''} ».`} Rien ne change avant votre accord.</p>
        <ErrorBanner error={error} />
        <div className="form-grid">
          <FormField label="Nom du champ" htmlFor="add-field-label" required>
            <input id="add-field-label" value={label} maxLength={120} autoFocus disabled={busy} onChange={(e) => setLabel(e.target.value)} />
          </FormField>
          <FormField label="Genre" htmlFor="add-field-type">
            <select id="add-field-type" value={type} disabled={busy} onChange={(e) => setType(e.target.value as QuickFieldType)}>
              {QUICK_FIELD_TYPES.filter((t) => t !== 'file' || typeKey !== null).map((t) => (
                <option key={t} value={t}>
                  {FIELD_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </FormField>
          {hasChoices(type) && (
            <div className="span-2">
              <FormField label="Choix, un par ligne" htmlFor="add-field-choices" required>
                <textarea id="add-field-choices" rows={4} value={choices} disabled={busy} onChange={(e) => setChoices(e.target.value)} />
              </FormField>
            </div>
          )}
          {sections.length > 0 && (
            <FormField label="Section de la fiche" htmlFor="add-field-section">
              <select id="add-field-section" value={section} disabled={busy} onChange={(e) => setSection(e.target.value)}>
                {sections.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
                <option value={NO_SECTION}>Hors section</option>
              </select>
            </FormField>
          )}
        </div>
      </form>
      {plan && plan.scopes.length > 1 && (
        <fieldset className="add-space-scope">
          <legend>Pour quels projets ?</legend>
          {plan.scopes.map((x) => (
            <label key={x} className="checkbox">
              <input type="radio" name="add-field-scope" checked={plan.scope === x} disabled={busy} onChange={() => setPicked(x)} />
              {x === 'project' ? 'Pour ce projet seulement' : 'Pour la méthode : les autres projets pourront l’avoir ensuite'}
            </label>
          ))}
        </fieldset>
      )}
      {complete && !busy && <ErrorBanner error={preview.error} />}
      {plan && <Preview preview={plan} scope={plan.scope} otherProjects={plan.otherProjects} />}
    </Modal>
  );
}
