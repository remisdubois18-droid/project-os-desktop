/**
 * Éditeur d'un modèle de projet (D-697) : les rôles, puis les éléments dans leur ordre, avec leurs jours, ce qu'ils attendent et qui les tient. Un
 * élément s'ouvre d'un clic. Rien n'est écrit avant « Enregistrer ».
 */
import { useDeferredValue, useMemo, useState } from 'react';
import type { ProjectTemplate } from '../../../../core/contracts/api/projecttemplates';
import { createWorkCalendar } from '../../../../core/domain/workdays';
import { changeField } from '../../../../core/domain/field-rules';
import { fitTemplate, nameRoles, planFromTemplate, setPhaseEnd, type ProjectTemplateContent, type TemplateLosses } from '../../../../core/project-templates';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { projectSheetFields } from '../../../../core/vat';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { BACK_TO_TEMPLATES, TemplateFrame } from '../../../components/templates/TemplateFrame';
import { useTemplateDraft } from '../../../components/templates/use-template-draft';
import { Button, ErrorBanner, FormField, Spinner } from '../../../components/ui';
import { FieldInput } from '../../../components/FieldInput';
import type { CopyCall } from '../project-copy/project-copy-run';
import { readTemplateMethod } from './project-template-run';
import { TemplateExtras } from './TemplateExtras';
import { hasNameless, NAMELESS_ROLE, TemplateComposer } from './TemplateComposer';
import { readDay, shownDay } from './TemplateItemDialog';
import { lossSentences, METHOD_GONE } from './template-texts';

export function ProjectTemplateEditor({ id, onClose, onCopied }: { id: string; onClose: () => void; onCopied: (id: string) => void }) {
  // Lu une fois : un changement venu d'ailleurs ne remplace pas la saisie, il est dit à l'enregistrement.
  const read = useQuery(async () => {
    const { content, ...template } = await call('projecttemplate.read', { id });
    const method = await readTemplateMethod(call as unknown as CopyCall, content);
    return { template, name: content.methodName, method };
  }, [id], () => false);
  const { data } = read;
  if (data?.method) {
    const { record, content, lost } = data.method;
    return <Editor key={data.template.rev} template={data.template} def={record.definition} content={{ ...content, methodVersion: record.version, methodName: record.name }} lost={lost} onClose={onClose} onCopied={onCopied} onRestored={read.reload} />;
  }
  return (
    <div className="page">
      <header className="template-frame-head">
        <Button variant="ghost" onClick={onClose}>{BACK_TO_TEMPLATES}</Button>
        {data && <h1>{data.template.title}</h1>}
      </header>
      <ErrorBanner error={read.error} />
      {data ? <p className="rule rule-warning" role="alert">{METHOD_GONE} Méthode attendue : « {data.name} ».</p> : !read.error && <Spinner />}
    </div>
  );
}

const EVERY_DAY = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5, 6, 7] });

/** Ce que la méthode exige et que ni le modèle ni un rôle ne dit : le projet ne pourrait pas être créé. */
export function templateGaps(content: ProjectTemplateContent, def: MethodDefinition): { title: string; message: string }[] {
  const planned = planFromTemplate({ content, def, startsOn: '2100-01-01', calendar: EVERY_DAY, people: new Map(content.roles.map((r) => [r.key, `Rôle ${r.key}`])) });
  return planned.ok ? planned.obstacles : [];
}

/** Le jour tapé, posé dès qu'il se lit ; vide : aucune fin prévue. */
function PhaseEnd({ id, label, day, onChange }: { id: string; label: string; day: number | null; onChange: (day: number | null) => void }) {
  const [text, setText] = useState(day === null ? '' : shownDay(day));
  // « Annuler » change le jour sans passer par la case.
  const [shown, setShown] = useState(day);
  if (shown !== day) {
    setShown(day);
    if (readDay(text) !== day) setText(day === null ? '' : shownDay(day));
  }
  const isWrong = text.trim() !== '' && readDay(text) === null;
  return (
    <FormField label={label} htmlFor={id} error={isWrong ? 'Écrivez un nombre entier, sauf 0.' : undefined}>
      <input
        id={id}
        type="number"
        step={1}
        value={text}
        placeholder="Aucune"
        onChange={(e) => {
          setText(e.target.value);
          const n = readDay(e.target.value);
          if (n !== null || e.target.value.trim() === '') onChange(n);
        }}
      />
    </FormField>
  );
}

function Editor({ template, def, content: first, lost: lostBefore, onClose, onCopied, onRestored }: {
  template: Omit<ProjectTemplate, 'content'>;
  def: MethodDefinition;
  content: ProjectTemplateContent;
  lost: TemplateLosses;
  onClose: () => void;
  onCopied: (id: string) => void;
  onRestored: () => void;
}) {
  const [lost, setLost] = useState(lostBefore);
  const draft = useTemplateDraft<ProjectTemplateContent>({
    family: 'project',
    template,
    content: first,
    // Un rôle sans nom ni usage ne se garde pas ; deux rôles du même nom n'en font qu'un.
    ready: (c) => {
      if (hasNameless(c)) return { problem: NAMELESS_ROLE };
      const clean = nameRoles(c, new Map());
      return { template: { family: 'project', content: clean }, clean };
    },
    refit: (c) => {
      const fitted = fitTemplate(c, def);
      setLost(fitted.lost);
      return { ...fitted.content, methodVersion: first.methodVersion, methodName: first.methodName };
    },
    onClose,
    onCopied,
  });
  const { content, setContent } = draft;
  const [meeting, setMeeting] = useState<number | 'new' | null>(null);
  // Un champ de la fiche vidé reste montré : on peut le remplir de nouveau.
  const [sheetKeys] = useState(() => new Set(Object.keys(first.projectFields)));
  // Refait tout le projet d'essai : jamais pendant la frappe.
  const settled = useDeferredValue(content);
  const gaps = useMemo(() => templateGaps(settled, def), [settled, def]);
  const sheetFields = projectSheetFields(def).filter((f) => sheetKeys.has(f.key));
  const losses = lossSentences(lost);
  return (
    <TemplateFrame family="project" draft={draft} kind="Modèle de projet" className="project-template-editor" testId="project-template-editor" onRestored={onRestored}>
      {losses.length > 0 && <p className="rule rule-warning" role="status">La méthode a changé depuis ce modèle. Si vous enregistrez, ceci sera retiré : {losses.join(' ')}</p>}
      {content.items.length === 0 && (content.meetings || content.flows) && <p className="rule rule-warning" role="status">Ajoutez au moins un élément : un modèle qui n’en a pas ne se propose pas à la création d’un projet.</p>}
      {gaps.length > 0 && (
        <p className="rule rule-warning" role="status" data-testid="project-template-gaps">
          <strong>À compléter pour créer un projet :</strong> {gaps.slice(0, 3).map((g) => `« ${g.title} » : ${g.message}`).join(' ')}{gaps.length > 3 && ` Et ${gaps.length - 3} de plus.`}
        </p>
      )}
      <TemplateComposer content={content} def={def} onChange={setContent} onOpenMeeting={setMeeting} />
      <TemplateExtras content={content} def={def} editing={meeting} setEditing={setMeeting} onChange={setContent} />
      {def.phases.length > 0 && (
        <section aria-labelledby="pte-phases">
          <h2 id="pte-phases">Fin prévue des étapes</h2>
          <p className="small muted">Facultatif. Le jour se compte depuis le début du projet.</p>
          <div className="project-template-phases">
            {def.phases.map((p) => (
              <PhaseEnd key={p.key} id={`pte-ph-${p.key}`} label={p.label} day={content.phases.find((x) => x.phaseKey === p.key)?.day ?? null} onChange={(day) => setContent((c) => setPhaseEnd(c, p.key, day))} />
            ))}
          </div>
        </section>
      )}
      {sheetFields.length > 0 && (
        <section aria-labelledby="pte-sheet">
          <h2 id="pte-sheet">Fiche des projets créés</h2>
          {sheetFields.map((f) => (
            <FormField key={f.key} label={f.label} htmlFor={`pte-f-${f.key}`}>
              <FieldInput
                def={f}
                id={`pte-f-${f.key}`}
                value={content.projectFields[f.key]}
                siblings={content.projectFields}
                onChange={(v) => {
                  const next = changeField(projectSheetFields(def), content.projectFields, f.key, v);
                  setContent({ ...content, projectFields: Object.fromEntries(Object.entries(next).filter(([, x]) => x !== null && x !== '' && !(Array.isArray(x) && x.length === 0))) });
                }}
              />
            </FormField>
          ))}
        </section>
      )}
      <FormField label="Description des projets créés" htmlFor="pte-description" hint="Facultative. Elle se change ensuite dans chaque projet.">
        <textarea id="pte-description" rows={3} maxLength={10000} value={content.description} onChange={(e) => setContent({ ...content, description: e.target.value })} />
      </FormField>
    </TemplateFrame>
  );
}
