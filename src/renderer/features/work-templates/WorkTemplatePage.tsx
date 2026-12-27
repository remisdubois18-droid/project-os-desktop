/**
 * Un modèle de page, de rapport, de sondage ou de tâche, ouvert pour le corriger (D-736). La page « Modèles » y conduit ; l'éditeur de page vient du
 * module « documents », par le point d'extension `pageTemplateEditor`.
 */
import { useContext, useEffect } from 'react';
import type { WorkTemplateContent, WorkTemplateOf } from '../../../core/work-templates/model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { TEMPLATES_KEY } from '../../components/templates/template-gestures';
import { BACK_TO_TEMPLATES } from '../../components/templates/TemplateFrame';
import { OTHER_TEMPLATES_KEY } from '../../components/work-templates/use-work-templates';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { NavigationContext, sectionAnchorOf } from '../../shell/navigation';
import { TaskTemplateEditor } from '../projects/task-templates/TaskTemplateEditor';
import { pageTemplateEditor } from '../registry';
import type { WorkTemplateEditorProps } from '../types';
import { ReportTemplateEditor } from './ReportTemplateEditor';
import { SurveyTemplateEditor } from './SurveyTemplateEditor';
import '../../components/templates/templates.css';

export function WorkTemplatePage() {
  const navigation = useContext(NavigationContext);
  const anchor = navigation ? sectionAnchorOf(navigation.route, OTHER_TEMPLATES_KEY) : null;
  const id = anchor?.startsWith('modele-') ? anchor.slice('modele-'.length) : null;
  const toList = () => navigation?.navigate({ kind: 'section', key: TEMPLATES_KEY });
  // Sans modèle demandé, il n'y a rien à corriger ici : la liste est dans « Modèles ».
  useEffect(() => {
    if (id === null) toList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return id === null ? <Spinner /> : <OpenTemplate key={id} id={id} onClose={toList} onCopied={(copy) => navigation?.navigate({ kind: 'section', key: OTHER_TEMPLATES_KEY, anchor: `modele-${copy}` })} />;
}

function OpenTemplate({ id, onClose, onCopied }: { id: string; onClose: () => void; onCopied: (id: string) => void }) {
  // Lu une fois : un changement venu d'ailleurs ne remplace pas la saisie, il est dit à l'enregistrement.
  const read = useQuery(() => call('worktemplate.read', { id }), [id], () => false);
  if (!read.data) {
    return (
      <div className="page">
        <Button variant="ghost" onClick={onClose}>{BACK_TO_TEMPLATES}</Button>
        <ErrorBanner error={read.error} />
        {!read.error && <Spinner />}
      </div>
    );
  }
  const { content, ...template } = read.data;
  return <EditorOf key={template.rev} template={template} content={content} onClose={onClose} onCopied={onCopied} onRestored={read.reload} />;
}

function EditorOf({ content, ...rest }: WorkTemplateEditorProps<WorkTemplateContent>) {
  const page = pageTemplateEditor();
  switch (content.kind) {
    case 'page':
      return page ? page({ ...rest, content }) : null;
    case 'report':
      return <ReportTemplateEditor {...rest} content={content} />;
    case 'survey':
      return <SurveyTemplateEditor {...rest} content={content} />;
    case 'task':
      return <TaskTemplateEditor {...rest} content={content as WorkTemplateOf<'task'>} />;
  }
}
