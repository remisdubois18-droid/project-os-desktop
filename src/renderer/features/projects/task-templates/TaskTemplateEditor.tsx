/** Éditeur d'un modèle de tâche (D-736) : une tâche, ce qui est rangé dessous, leurs jours, leurs attentes et leurs rôles. */
import { useState } from 'react';
import { fitTemplate, nameRoles, type ProjectTemplateContent, type TemplateLosses } from '../../../../core/project-templates';
import type { MethodVersionRecord } from '../../../../core/contracts/entities';
import type { WorkTemplateOf } from '../../../../core/work-templates';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { BACK_TO_TEMPLATES, TemplateFrame } from '../../../components/templates/TemplateFrame';
import { useTemplateDraft } from '../../../components/templates/use-template-draft';
import { Button, ErrorBanner, Spinner } from '../../../components/ui';
import type { WorkTemplateEditorProps } from '../../types';
import type { CopyCall } from '../project-copy/project-copy-run';
import { readTemplateMethod } from '../project-templates/project-template-run';
import { hasNameless, NAMELESS_ROLE, TemplateComposer } from '../project-templates/TemplateComposer';
import { lossSentences, METHOD_GONE } from '../project-templates/template-texts';

type Props = WorkTemplateEditorProps<WorkTemplateOf<'task'>>;

export function TaskTemplateEditor(props: Props) {
  const { template, content, onClose } = props;
  const read = useQuery(async () => ({ method: await readTemplateMethod(call as unknown as CopyCall, content.task) }), [template.id, template.rev], () => false);
  if (read.data?.method) {
    const { record, content: task, lost } = read.data.method;
    return <Editor {...props} record={record} task={{ ...task, methodVersion: record.version, methodName: record.name }} lost={lost} />;
  }
  return (
    <div className="page">
      <header className="template-frame-head">
        <Button variant="ghost" onClick={onClose}>{BACK_TO_TEMPLATES}</Button>
        <h1>{template.title}</h1>
      </header>
      <ErrorBanner error={read.error} />
      {read.data ? <p className="rule rule-warning" role="alert">{METHOD_GONE} Méthode attendue : « {content.task.methodName} ».</p> : !read.error && <Spinner />}
    </div>
  );
}

function Editor({ template, record, task, lost: lostBefore, onClose, onCopied, onRestored }: Props & { record: MethodVersionRecord; task: ProjectTemplateContent; lost: TemplateLosses }) {
  const [lost, setLost] = useState(lostBefore);
  const draft = useTemplateDraft<ProjectTemplateContent>({
    family: 'work',
    template,
    content: task,
    ready: (c) => {
      if (hasNameless(c)) return { problem: NAMELESS_ROLE };
      // Une étape appartient au projet qui reçoit la tâche.
      const named = nameRoles(c, new Map());
      const clean = { ...named, items: named.items.map((i) => (i.phase === null ? i : { ...i, phase: null })) };
      return { template: { family: 'work', content: { kind: 'task', task: clean } }, clean };
    },
    refit: (c) => {
      const fitted = fitTemplate(c, record.definition);
      setLost(fitted.lost);
      return { ...fitted.content, methodVersion: record.version, methodName: record.name };
    },
    onClose,
    onCopied,
  });
  const losses = lossSentences(lost);
  return (
    <TemplateFrame family="work" draft={draft} kind={`Modèle de tâche · ${record.name}`} className="project-template-editor" testId="task-template-editor" onRestored={onRestored}>
      {losses.length > 0 && <p className="rule rule-warning" role="status">La méthode a changé depuis ce modèle. Si vous enregistrez, ceci sera retiré : {losses.join(' ')}</p>}
      <TemplateComposer content={draft.content} def={record.definition} single onChange={draft.setContent} />
    </TemplateFrame>
  );
}
