/**
 * Un modèle de page, de rapport, de sondage ou de tâche, ouvert pour le corriger (D-736). La page « Modèles » y conduit ; l'éditeur de page vient du
 * module « documents », par le point d'extension `pageTemplateEditor`.
 */
import { useContext, useEffect } from 'react';
import type { WorkTemplateContent, WorkTemplateOf } from '../../../core/work-templates/model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { BACK_TO_TEMPLATES } from '../../components/templates/TemplateFrame';
import { useOpenTemplate } from '../../components/templates/use-open-template';
import { OTHER_TEMPLATES_KEY } from '../../components/work-templates/use-work-templates';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { NavigationContext, sectionAnchorOf } from '../../shell/navigation';
import { TaskTemplateEditor } from '../projects/task-templates/TaskTemplateEditor';
import { pageTemplateEditor } from '../registry';
import type { WorkTemplateEditorProps } from '../types';
import { AbacusEditor } from './AbacusEditor';
import { ReportTemplateEditor } from './ReportTemplateEditor';
import { SurveyTemplateEditor } from './SurveyTemplateEditor';
import '../../components/templates/templates.css';

export function WorkTemplatePage() {
  const navigation = useContext(NavigationContext);
  const { open, setOpen, toTemplates } = useOpenTemplate(OTHER_TEMPLATES_KEY, () => {});
  const isAsked = navigation !== null && sectionAnchorOf(navigation.route, OTHER_TEMPLATES_KEY) !== null;
  // Arrivé sans modèle demandé, il n'y a rien à corriger ici : la liste est dans « Modèles ». Un modèle déjà ouvert reste ouvert.
  useEffect(() => {
    if (!isAsked && open === null) toTemplates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAsked, open]);
  return open === null ? <Spinner /> : <OpenTemplate key={open} id={open} onClose={toTemplates} onCopied={setOpen} />;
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
    case 'abacus':
      return <AbacusEditor {...rest} content={content} />;
  }
}
