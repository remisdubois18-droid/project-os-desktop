/** Ce que contient un modèle archivé (D-735) : à lire avant de le restaurer. */
import { templateOutline, type TemplateFamily } from '../../../core/templates';
import { useQuery } from '../../api/hooks';
import { readTemplate } from '../../components/templates/template-gestures';
import { Button, ErrorBanner, Modal, Spinner } from '../../components/ui';
import '../../components/templates/templates.css';

export function TemplateContentDialog({ family, id, title, onClose }: { family: TemplateFamily; id: string; title: string; onClose: () => void }) {
  const read = useQuery(async () => templateOutline((await readTemplate(family, id)).template), [family, id], () => false);
  return (
    <Modal title={`Contenu de « ${title} »`} onClose={onClose} wide footer={<Button onClick={onClose}>Fermer</Button>}>
      <ErrorBanner error={read.error} />
      {read.data === undefined && !read.error && <Spinner />}
      {read.data !== undefined && <p className="template-outline">{read.data}</p>}
    </Modal>
  );
}
