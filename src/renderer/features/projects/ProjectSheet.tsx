/** Fiche projet : informations générales et champs définis par la méthode, dans ses sections (UC-08, EC-10). */
import { useRef, useState } from 'react';
import type { FieldValue, MethodVersionRecord, Project } from '../../../core/contracts/entities';
import { ApiError, call, toApiError } from '../../api/client';
import { useShownFields } from '../../components/use-shown-fields';
import { FieldInput } from '../../components/FieldInput';
import { fieldDiffers, focusField, issueTargetId, useDirtyGuard } from '../../components/leave-guard';
import { Badge, Button, ErrorBanner, FormField, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import { METHOD_VERSION_ANCHOR, useAnchorFocus } from '../../components/anchor-focus';
import type { ProjectContext } from '../types';
import { projectFormSections } from '../../../core/domain/method-model';
import { changeField } from '../../../core/domain/field-rules';
import { evaluateProjectRules } from '../../../core/domain/rules';
import { ClosurePanel } from './ClosurePanel';
import { jumpTo } from './SheetJumps';
import { FormSections } from './FormSections';
import { MigrationPanel } from './MigrationPanel';
import { ProjectTrashPanel } from './ProjectTrashPanel';
import { projectSheetPanels } from '../registry';
import { PanelBoundary } from './module-panel-list';
import { rebaseSheet, sheetValues, type SheetValues } from './sheet-rebase';
import { projectWritable } from '../../../core/domain/project-writable';

/** Encart de l'équipe (module team) : il reste visible sous la fiche (D-1188). */
const TEAM_PANEL = 'team';

/** Choix d'un champ « Référence à un élément » : éléments du projet du type visé, libellé « référence — titre » (comme ItemEditor). */
export function projectReferenceOptions(items: ProjectContext['items'], refType: string | undefined) {
  return items.filter((i) => i.typeKey === refType).map((i) => ({ id: i.id, label: `${i.ref} — ${i.title}` }));
}

export function ProjectSheet({ project, method, ctx, onAddField }: { project: Project; method: MethodVersionRecord; ctx: ProjectContext; /** Ajoute un champ à la fiche du projet (D-915). */ onAddField?: (() => void) | undefined }) {
  const toast = useToast();
  const [name, setName] = useState(project.name);
  const [code, setCode] = useState(project.code ?? '');
  const [description, setDescription] = useState(project.description);
  const [fields, setFields] = useState<Record<string, FieldValue>>(project.fields);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  // Le projet a changé pendant la saisie : champs non touchés repris, frappe gardée (la fiche ne se recrée plus à chaque version).
  const [base, setBase] = useState(project);
  const sent = useRef<SheetValues | null>(null);
  const [clash, setClash] = useState<string[]>([]);
  if (base !== project && base.rev !== project.rev) {
    const next = rebaseSheet({ name, code, description, fields }, sheetValues(base), sheetValues(project), sent.current);
    setBase(project);
    setName(next.values.name);
    setCode(next.values.code);
    setDescription(next.values.description);
    setFields(next.values.fields);
    setClash((c) => [...new Set([...c, ...next.clash])]);
  }
  const readOnly = !projectWritable(project, 'pilotage');
  const issues = new Map((error?.issues ?? []).map((i) => [i.path, i.message]));
  const shown = useShownFields(method.definition.projectFields, fields, { title: name }, project.id);
  const labelOf = (k: string) => ({ name: 'Nom du projet', code: 'Code', description: 'Description' })[k] ?? method.definition.projectFields.find((f) => `fields.${f.key}` === k)?.label ?? 'Autre champ';
  // Contrôles de la fiche (FUN-N27) : aperçu immédiat, la partie locale reste l'autorité à l'enregistrement.
  const ruleCheck = readOnly ? { errors: [], warnings: [] } : evaluateProjectRules(method.definition, { name, fields });

  // Saisie non enregistrée (UI-02) : diff effectif avec la fiche chargée — revenir aux valeurs enregistrées
  // n'est plus une modification. La garde protège le changement de contexte (onglet, section, projet).
  const dirty =
    name !== project.name ||
    code !== (project.code ?? '') ||
    description !== project.description ||
    method.definition.projectFields.some((f) => fieldDiffers(project.fields[f.key], fields[f.key]));
  const form = useRef<HTMLFormElement>(null);
  useDirtyGuard(!readOnly && dirty, async () => {
    if (form.current?.checkValidity()) return save();
    // Un champ obligatoire est vide : dit sous le champ, une fois la question refermée.
    setTimeout(() => form.current?.reportValidity());
    return false;
  });
  // NOV-01 : ouverte par « Remplir la fiche projet » (onglet Documents), la fiche déplie la section demandée et s'y place.
  const anchor = ctx.opening?.anchor;
  const openSection = anchor?.startsWith('fiche-section:') ? anchor.slice('fiche-section:'.length) : undefined;
  useAnchorFocus(openSection || anchor === METHOD_VERSION_ANCHOR ? anchor : null, true, ctx.opening ?? null);
  // D-1188 : la version de la méthode attend un geste : dit sur la ligne repliée.
  const [attention, setAttention] = useState<string | null>(null);
  const panels = (inTeam: boolean) =>
    projectSheetPanels()
      .filter((p) => (p.key === TEAM_PANEL) === inTeam)
      .map((p) => (
        <PanelBoundary key={p.key} panelKey={p.key}>
          {p.render({ project: ctx })}
        </PanelBoundary>
      ));

  const save = async (): Promise<boolean> => {
    if (inFlight.current) return false; // double soumission empêchée
    inFlight.current = true;
    setBusy(true);
    setError(null);
    sent.current = { name, code, description, fields };
    try {
      const patch: Record<string, FieldValue> = {};
      for (const f of method.definition.projectFields) {
        if (JSON.stringify(project.fields[f.key] ?? null) !== JSON.stringify(fields[f.key] ?? null)) patch[f.key] = fields[f.key] ?? null;
      }
      await call('projects.update', { id: project.id, rev: project.rev, name, code: code.trim() || null, description, fields: patch });
      setClash([]);
      toast.success('Fiche projet enregistrée');
      return true;
    } catch (err) {
      sent.current = null;
      const apiErr = toApiError(err);
      setError(apiErr);
      // Saisie conservée après l'échec ; focus sur le premier champ invalide une fois la section dépliée.
      requestAnimationFrame(() => focusField(issueTargetId(apiErr.issues[0]?.path, { name: 'ps-name', code: 'ps-code', description: 'ps-desc' }, 'ps-f-')));
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="sheet-layout">
    {/* D-814 : ces trois parties sont loin sous la fiche ; on y va d'ici. */}
    <nav className="sheet-jumps" aria-label="Aller plus bas dans la fiche">
      <span className="small muted">Aller à :</span>
      {[['.migration-panel', 'Version de la méthode'], ['.closure-panel', 'Clôture'], ['.ptrash-section', 'Suppression']].map(([target, label]) => (
        <button key={target} type="button" className="link-button" onClick={(e) => jumpTo(e.currentTarget.closest('.sheet-layout'), target!)}>
          {label}
        </button>
      ))}
    </nav>
    <form
      className="sheet"
      ref={form}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <ErrorBanner error={error} />
      {clash.length > 0 && dirty && (
        <p className="rule rule-warning" role="status" data-testid="sheet-changed-elsewhere">
          Modifié ailleurs pendant votre saisie : {clash.map((k) => `« ${labelOf(k)} »`).join(', ')}. Votre texte est gardé ici ; il remplacera l’autre si vous enregistrez.
        </p>
      )}
      {(ruleCheck.errors.length > 0 || ruleCheck.warnings.length > 0) && (
        <div className="rule-panel" role="status" aria-live="polite" data-testid="sheet-rules">
          {ruleCheck.errors.map((e) => (
            <div key={e.path} className="rule rule-error">
              <strong>À corriger :</strong> {e.message}
            </div>
          ))}
          {ruleCheck.warnings.map((w) => (
            <div key={w.path} className="rule rule-warning">
              <strong>À vérifier :</strong> {w.message}
            </div>
          ))}
        </div>
      )}
      <div className="form-grid">
        <FormField label="Nom du projet" htmlFor="ps-name" required>
          <input id="ps-name" value={name} onChange={(e) => setName(e.target.value)} disabled={readOnly} required />
        </FormField>
        <FormField label="Code" htmlFor="ps-code">
          <input id="ps-code" value={code} onChange={(e) => setCode(e.target.value)} disabled={readOnly} />
        </FormField>
        <div className="span-2">
          <FormField label="Description" htmlFor="ps-desc">
            <textarea id="ps-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} disabled={readOnly} />
          </FormField>
        </div>
      </div>
      {/* Champs de la méthode, dans les sections de la fiche projet (EC-10 : `projectForm`). */}
      <FormSections
        sections={projectFormSections({ ...method.definition, projectFields: shown })}
        hasError={(f) => issues.has(`fields.${f.key}`)}
        openSection={openSection}
        renderField={(f) => (
          <div key={f.key} className={f.type === 'longtext' ? 'span-2' : ''}>
            <FormField label={f.label} htmlFor={`ps-f-${f.key}`} required={f.required} hint={f.description} error={issues.get(`fields.${f.key}`)}>
              <FieldInput def={f} id={`ps-f-${f.key}`} value={fields[f.key]} siblings={fields} onChange={(v) => setFields(changeField(method.definition.projectFields, fields, f.key, v))} disabled={readOnly} referenceOptions={projectReferenceOptions(ctx.items, f.refType)} />
            </FormField>
          </div>
        )}
      />
      {!readOnly && onAddField && (
        <p>
          <button type="button" className="link-button" onClick={onAddField}>
            Ajouter un champ à cette fiche…
          </button>
        </p>
      )}
      <p className="muted small">
        Méthode : {method.name}, version {project.methodVersion} · créé par {project.createdBy} le {formatDateTime(project.createdAt)} · révision {project.rev}
      </p>
      {!readOnly && (
        <>
          <span className="muted small" role="status" data-testid="sheet-save-state">
            {busy ? 'Enregistrement en cours…' : dirty ? 'Modifications non enregistrées' : 'Toutes les modifications sont enregistrées'}
          </span>{' '}
          <Button data-shortcut="save" variant="primary" type="submit" disabled={busy}>
            {busy ? 'Enregistrement…' : 'Enregistrer la fiche'}
          </Button>
        </>
      )}
    </form>
    {panels(true)}
    <ClosurePanel ctx={ctx} project={project} />
    {/* D-1188 : gestes rares du projet et encarts des modules (`projectSheetPanels`), sous un seul repli. */}
    <details className="sheet-more" data-testid="sheet-more">
      <summary>
        Autres réglages du projet : version de la méthode, dossier, archive, suppression
        {attention && <Badge>{attention}</Badge>}
      </summary>
      <MigrationPanel project={project} methodName={method.name} onAttention={setAttention} />
      {panels(false)}
      <ProjectTrashPanel project={project} ctx={ctx} />
    </details>
    </div>
  );
}
