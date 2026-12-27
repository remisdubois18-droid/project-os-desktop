/** « Garder comme modèle… » depuis une page lue (D-715) : ses titres, ses textes et ses tableaux, sans ce qui vient du projet. */
import type { NativeBlock } from '../../../core/contracts/api/documents-native';
import { pageTemplateFrom, type PageLosses } from '../../../core/work-templates';
import { plural } from '../../components/text';
import { KeepTemplateDialog } from '../../components/work-templates/KeepTemplateDialog';

export const NOTHING_TO_KEEP = 'Cette page n’a aucun texte qu’un modèle puisse garder.';

export function pageLeft(l: PageLosses, live = 0): string[] {
  return [
    ...(live > 0 ? ['Les listes et les graphiques montreront les données du projet où la page sera créée, si sa méthode a les mêmes vues.'] : []),
    ...(l.values > 0 ? [`${plural(l.values, 'valeur de ce document est vidée', 'valeurs de ce document sont vidées')}.`] : []),
    ...(l.images > 0 ? [`${plural(l.images, 'image n’est pas reprise', 'images ne sont pas reprises')}.`] : []),
    ...(l.passages > 0 ? [`${plural(l.passages, 'passage propre à Word n’est pas repris', 'passages propres à Word ne sont pas repris')}.`] : []),
    ...(l.boards > 0 ? [`${plural(l.boards, 'liste d’un tableau ajouté à ce projet n’est pas reprise', 'listes de tableaux ajoutés à ce projet ne sont pas reprises')}.`] : []),
    ...(l.queries > 0 ? [`${plural(l.queries, 'liste perd ses mots cherchés', 'listes perdent leurs mots cherchés')}.`] : []),
    ...(l.styled > 0 ? [`${plural(l.styled, 'passage perd', 'passages perdent')} le style, la police ou la taille donnés dans Word.`] : []),
    'L’en-tête, le pied de page et les commentaires ne sont pas repris.',
    'Les noms et les dates écrits dans le texte et les titres restent : relisez la page avant de la garder.',
  ];
}

export function KeepPageDialog({ blocks, title, projectId, onClose }: { blocks: readonly NativeBlock[]; title: string; projectId: string; onClose: () => void }) {
  const { content, lost } = pageTemplateFrom(blocks);
  return <KeepTemplateDialog kind="page" name={title} projectId={projectId} content={content} refusal={content ? null : NOTHING_TO_KEEP} left={pageLeft(lost, content?.blocks.filter((b) => b.kind === 'live').length)} onClose={onClose} />;
}
