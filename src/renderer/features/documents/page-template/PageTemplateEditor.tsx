/** Éditeur d'un modèle de page (D-736, D-737) : la même feuille que dans un projet, images comprises, sans donnée de projet. */
import { useRef, useState } from 'react';
import type { NativePictures } from '../../../../core/contracts/api/documents';
import { initialDraft, type DraftBlock } from '../../../../core/documents/native-draft';
import { pageBlocksOf, pagePicturesOf, pageTemplateFromDraft, type WorkTemplateOf } from '../../../../core/work-templates';
import { PagePictures } from '../../../components/page-picture';
import { PageEditor } from '../../../components/rich-editor/page/PageEditor';
import { TemplateFrame } from '../../../components/templates/TemplateFrame';
import { useTemplateDraft } from '../../../components/templates/use-template-draft';
import type { WorkTemplateEditorProps } from '../../types';
import { PageWidget } from '../PageWidget';

interface Page {
  draft: readonly DraftBlock[];
  pictures: NativePictures;
}
export const EMPTY_PAGE = 'Cette page est vide : écrivez au moins un titre ou une phrase, puis enregistrez.';
const PREPARING = 'Une image se prépare encore. Attendez un instant, puis enregistrez.';

export function PageTemplateEditor({ template, content, onClose, onCopied, onRestored }: WorkTemplateEditorProps<WorkTemplateOf<'page'>>) {
  const [blocks] = useState(() => pageBlocksOf(content));
  const [first] = useState<Page>(() => ({ draft: initialDraft({ blocks }), pictures: pagePicturesOf(content) }));
  const isPreparing = useRef(false);
  const draft = useTemplateDraft<Page>({
    template,
    content: first,
    ownUndo: true,
    ready: (page) => {
      if (isPreparing.current) return { problem: PREPARING };
      const made = pageTemplateFromDraft(page.draft, page.pictures);
      return made ? { template: { family: 'work', content: made }, clean: page } : { problem: EMPTY_PAGE };
    },
    onClose,
    onCopied,
  });
  const { pictures } = draft.content;
  return (
    <TemplateFrame family="work" draft={draft} kind="Modèle de page" testId="page-template-editor" onRestored={onRestored}>
      <p className="small muted">Laissez vide ce qui change d’un projet à l’autre. Le titre de chaque page se donne à sa création.</p>
      <div className="native-edit">
        <PagePictures pictures={pictures}>
          <PageEditor
            renderWidget={(view) => <PageWidget {...view} />}
            draft={first.draft}
            blocks={blocks}
            pictures={pictures}
            onPicture={(id, picture) => draft.setContent((c) => ({ ...c, pictures: { ...c.pictures, [id]: picture } }))}
            onPreparing={(busy) => {
              isPreparing.current = busy;
            }}
            onChange={(next) => draft.setContent((c) => ({ ...c, draft: next }))}
            label="Mise en forme du modèle"
          />
        </PagePictures>
      </div>
    </TemplateFrame>
  );
}
