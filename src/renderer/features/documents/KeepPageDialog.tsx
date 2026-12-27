/** « Garder comme modèle… » depuis une page lue (D-715) : ses titres, ses textes, ses tableaux et ses images, sans ce qui vient du projet. */
import type { NativeBlock, NativePictures } from '../../../core/contracts/api/documents-native';
import { pageTemplateFrom, type PageLosses } from '../../../core/work-templates';
import { useQuery } from '../../api/hooks';
import { plural } from '../../components/text';
import { KeepTemplateDialog } from '../../components/work-templates/KeepTemplateDialog';
import { keptPage } from './page-template/kept-pictures';

export const NOTHING_TO_KEEP = 'Cette page n’a aucun texte qu’un modèle puisse garder.';

export function pageLeft(l: PageLosses, live = 0): string[] {
  return [
    ...(live > 0 ? ['Les listes et les graphiques montreront les données du projet où la page sera créée, si sa méthode a les mêmes vues.'] : []),
    ...(l.values > 0 ? [`${plural(l.values, 'valeur de ce document est vidée', 'valeurs de ce document sont vidées')}.`] : []),
    ...(l.images > 0 ? [`${plural(l.images, 'image ne se lit pas ici ou pèse trop : elle n’est pas reprise', 'images ne se lisent pas ici ou pèsent trop : elles ne sont pas reprises')}.`] : []),
    ...(l.passages > 0 ? [`${plural(l.passages, 'passage propre à Word n’est pas repris', 'passages propres à Word ne sont pas repris')}.`] : []),
    ...(l.boards > 0 ? [`${plural(l.boards, 'liste d’un tableau ajouté à ce projet n’est pas reprise', 'listes de tableaux ajoutés à ce projet ne sont pas reprises')}.`] : []),
    ...(l.queries > 0 ? [`${plural(l.queries, 'liste perd ses mots cherchés', 'listes perdent leurs mots cherchés')}.`] : []),
    ...(l.styled > 0 ? [`${plural(l.styled, 'passage perd', 'passages perdent')} le style, la police ou la taille donnés dans Word.`] : []),
    'L’en-tête, le pied de page et les commentaires ne sont pas repris.',
    'Les noms et les dates écrits dans le texte et les titres restent : relisez la page avant de la garder.',
  ];
}

export function KeepPageDialog({ blocks, pictures, title, projectId, onClose }: { blocks: readonly NativeBlock[]; pictures: NativePictures; title: string; projectId: string; onClose: () => void }) {
  // Une grande image se réduit avant d'entrer dans le modèle : la fenêtre attend, et ce qui est gardé ne change plus ensuite.
  const read = useQuery(async () => {
    const page = await keptPage(blocks, pictures);
    return pageTemplateFrom(page.blocks, page.pictures);
  }, [], () => false);
  const made = read.data ?? null;
  const content = made?.content ?? null;
  return <KeepTemplateDialog kind="page" name={title} projectId={projectId} content={content} refusal={read.error?.message ?? (made && !content ? NOTHING_TO_KEEP : null)} left={made ? pageLeft(made.lost, content?.blocks.filter((b) => b.kind === 'live').length) : []} onClose={onClose} />;
}
