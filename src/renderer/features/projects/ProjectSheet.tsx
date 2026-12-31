/** Fiche projet : informations générales et champs définis par la méthode, dans ses sections (UC-08, EC-10). */
import { useEffect, useRef, useState } from 'react';
import type { FieldValue, MethodVersionRecord, Project } from '../../../core/contracts/entities';
import { call } from '../../api/client';
import { useShownFields } from '../../components/use-shown-fields';
import { FieldInput } from '../../components/FieldInput';
import { focusField, issueTargetId, trackSend, useDirtyGuard } from '../../components/leave-guard';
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
import { SheetAutosave, sheetSaveState, sheetValue, withSheetValue } from './sheet-autosave';
import { SheetSaveBar } from './SheetSaveBar';
import { projectWritable } from '../../../core/domain/project-writable';

/** Encart de l'équipe (module team) : il reste visible sous la fiche (D-1188). */
const TEAM_PANEL = 'team';

/** Clé d'un champ (`name`, `fields.<clé>`) d'après l'identifiant de sa case. */
const sheetKeyOf = (id: string): string => (id === 'ps-desc' ? 'description' : id.replace(/^ps-f-/, 'fields.').replace(/^ps-/, ''));

/** Choix d'un champ « Référence à un élément » : éléments du projet du type visé, libellé « référence — titre » (comme ItemEditor). */
export function projectReferenceOptions(items: ProjectContext['items'], refType: string | undefined) {
  return items.filter((i) => i.typeKey === refType).map((i) => ({ id: i.id, label: `${i.ref} — ${i.title}` }));
}

/** Champ de la fiche où l'on écrit encore, par sa clé. */
function writingIn(form: HTMLFormElement | null): string | null {
  const at = document.activeElement;
  return at && form?.contains(at) && at.id.startsWith('ps-') ? sheetKeyOf(at.id) : null;
}

export function ProjectSheet({ project, method, ctx, onAddField }: { project: Project; method: MethodVersionRecord; ctx: ProjectContext; /** Ajoute un champ à la fiche du projet (D-915). */ onAddField?: (() => void) | undefined }) {
  const toast = useToast();
  const [name, setName] = useState(project.name);
  const [code, setCode] = useState(project.code ?? '');
  const [description, setDescription] = useState(project.description);
  const [fields, setFields] = useState<Record<string, FieldValue>>(project.fields);
  // UXE-16 : chaque champ s'enregistre quand on le quitte, comme la fiche d'une tâche.
  const [, redraw] = useState(0);
  const defs = useRef(method.definition.projectFields);
  defs.current = method.definition.projectFields;
  const shownNow = useRef(false);
  const engine = useRef<SheetAutosave | null>(null);
  engine.current ??= new SheetAutosave(
    project,
    () => defs.current,
    (patch) => call('projects.update', patch),
    (state) => {
      if (shownNow.current) redraw((n) => n + 1);
      else if (state.failure) toast.error(`La fiche du projet « ${project.name} » n’a pas été enregistrée`, [state.failure.message]);
    },
  );
  const autosave = engine.current;
  const current = autosave.learn(project);
  const auto = autosave.snapshot();
  const error = auto.failure;
  // Le projet a changé pendant la saisie : champs non touchés repris, frappe gardée (la fiche ne se recrée plus à chaque version).
  const form = useRef<HTMLFormElement>(null);
  const [base, setBase] = useState(project);
  const [clash, setClash] = useState<string[]>([]);
  if (base !== current && base.rev !== current.rev) {
    const next = rebaseSheet({ name, code, description, fields }, sheetValues(base), sheetValues(current), autosave.doneSince(base.rev), writingIn(form.current));
    setBase(current);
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

  const values: SheetValues = { name, code, description, fields };
  const touched = autosave.keys(values);
  const dirty = touched.length > 0;
  /** Champs changés ici et ailleurs, à des valeurs différentes : la personne choisit, rien n'est écrasé tout seul. */
  const clashing = clash.filter((k) => touched.includes(k));
  if (clashing.length < clash.length) setClash(clashing); // l'autre valeur retapée ici : le choix est fait, il ne revient pas à la frappe suivante
  /** Ce qui empêche d'enregistrer, en mots ; relu au moment d'envoyer. */
  const gate = (): string | null => {
    if (clashing.length > 0) return 'choisissez la valeur à garder, en haut de la fiche.';
    const wrong = form.current?.querySelector(':is(input, select, textarea):invalid');
    if (wrong) return `${wrong.id ? `« ${labelOf(sheetKeyOf(wrong.id))} »` : 'un champ'}, à corriger.`;
    return ruleCheck.errors.length > 0 ? 'corrigez d’abord ce qui est signalé en haut de la fiche.' : null;
  };
  const live = useRef({ values, gate });
  live.current = { values, gate };
  const commit = (asked = false, of?: SheetValues): Promise<boolean> => {
    const sent = autosave.commit(() => of ?? live.current.values, () => live.current.gate(), asked);
    trackSend(sent); // quitter l'écran attend cet envoi au lieu de poser la question
    return sent;
  };
  // Saisie non enregistrée (UI-02) : revenir aux valeurs enregistrées n'est plus une modification. La question ne vient que si l'enregistrement est empêché.
  useDirtyGuard(
    () => !readOnly && autosave.keys(live.current.values).length > 0,
    async () => {
      if (await commit(true)) return true;
      // Un champ à corriger : dit sous le champ, une fois la question refermée.
      setTimeout(() => {
        form.current?.reportValidity();
        focusField(issueTargetId(autosave.snapshot().failure?.issues[0]?.path, { name: 'ps-name', code: 'ps-code', description: 'ps-desc' }, 'ps-f-'));
      });
      return false;
    },
  );
  useEffect(() => {
    shownNow.current = true;
    return () => void (shownNow.current = false);
  }, []);
  // Valeur posée hors du champ (liste ouverte par-dessus la fiche), ou projet relu après un refus : enregistrée tout de suite, sauf si l'on écrit encore.
  const settle = useRef(() => {});
  settle.current = () => {
    if (!readOnly && dirty && !auto.sending && !form.current?.contains(document.activeElement)) void commit();
  };
  useEffect(() => settle.current(), [name, code, description, fields, current.rev, auto.sending, clashing.length]);
  const keep = (mine: boolean) => {
    const saved = sheetValues(current);
    const next = mine ? values : clashing.reduce((v, k) => withSheetValue(v, k, sheetValue(saved, k)), values);
    setName(next.name);
    setCode(next.code);
    setDescription(next.description);
    setFields(next.fields);
    setClash([]);
  };
  const undo = async () => {
    await autosave.settled(); // un champ quitté pour cliquer ici vient de partir : c'est lui, la dernière modification
    const typed = live.current.values;
    const kept = autosave.keys(typed); // saisie refusée ou empêchée : c'est elle qu'on retire, pas l'enregistrement d'avant
    const saved = sheetValues(autosave.snapshot().known);
    const next = kept.length > 0 ? kept.reduce((v, k) => withSheetValue(v, k, sheetValue(saved, k)), typed) : autosave.undone(typed);
    if (!next) return;
    setName(next.name);
    setCode(next.code);
    setDescription(next.description);
    setFields(next.fields);
    void commit(true, next);
  };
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
      data-autosave
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void commit(true);
      }}
      onBlur={() => {
        if (!readOnly && autosave.keys(live.current.values).length > 0) void commit();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.defaultPrevented && e.target instanceof HTMLInputElement && !readOnly && dirty) void commit();
      }}
    >
      <ErrorBanner error={error} />
      {clashing.length > 0 && (
        <div className="rule rule-warning sheet-clash" role="status" data-testid="sheet-changed-elsewhere">
          <span>Modifié ailleurs pendant votre saisie : {clashing.map((k) => `« ${labelOf(k)} »`).join(', ')}. Votre texte est gardé ici, pas encore enregistré.</span>
          <Button size="sm" onClick={() => keep(true)}>Garder ma saisie</Button>
          <Button size="sm" onClick={() => keep(false)}>Prendre l’autre valeur</Button>
        </div>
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
        <FormField label="Nom du projet" htmlFor="ps-name" required error={issues.get('name')}>
          <input id="ps-name" value={name} onChange={(e) => setName(e.target.value)} disabled={readOnly} required />
        </FormField>
        <FormField label="Code" htmlFor="ps-code" error={issues.get('code')}>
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
        Méthode : {method.name}, version {project.methodVersion} · créé par {project.createdBy} le {formatDateTime(project.createdAt)} · révision {current.rev}
      </p>
      {!readOnly && <SheetSaveBar state={sheetSaveState(auto, dirty)} canUndo={auto.undo !== null} onRetry={() => void commit(true)} onUndo={() => void undo()} />}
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
