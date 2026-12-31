/**
 * Texte d'un commentaire (D-1390) : mentions mises en évidence, adresses à cliquer. Tout est posé par React, jamais lu comme du HTML. Une adresse
 * de site passe par le bouton des textes riches : le processus principal la rejuge, montre l'hôte réel et l'adresse entière, puis demande. Un
 * lien de fiche ne quitte pas l'application (D-1105) : il montre la fiche, après la question d'usage si une saisie serait perdue.
 */
import { useContext, useMemo, useState } from 'react';
import { textParts, type TextLink } from '../../../core/domain/text-links';
import { itemLink } from '../../../core/ui/launch-request';
import { MentionText } from '../../components/mentions';
import { RichLinkButton } from '../../components/rich-editor/RichLinkButton';
import { NavigationContext } from '../../shell/navigation';
import { routeOfLink } from '../../shell/open-link';
import { COMMENT_OPEN_ITEM } from './card-notes-text';

function ItemLinkButton({ link }: { link: Extract<TextLink, { kind: 'item' }> }) {
  const navigation = useContext(NavigationContext);
  const [why, setWhy] = useState<string | null>(null);
  const open = async (): Promise<void> => {
    const found = await routeOfLink(link);
    if ('why' in found) return setWhy(found.why);
    setWhy(null);
    // L'écran quitté, ou la fiche remplacée, pose sa question : la poser ici la ferait venir deux fois.
    navigation?.navigate(found.route);
  };
  return (
    <>
      <button type="button" className="rich-link" data-item-link="" title={`${COMMENT_OPEN_ITEM} : ${itemLink(link.projectId, link.itemId)}`} onClick={() => void open()}>
        {COMMENT_OPEN_ITEM}
      </button>
      {why && (
        <span className="rich-link-error" role="alert">
          {' '}
          {why}
        </span>
      )}
    </>
  );
}

export function CommentText({ text }: { text: string }) {
  const parts = useMemo(() => textParts(text), [text]);
  if (parts.every((p) => p.link === null)) return <MentionText className="card-comment-text" text={text} />;
  return (
    <p className="card-comment-text">
      {parts.map(({ text: piece, link }, i) =>
        link === null ? <MentionText key={i} as="span" text={piece} /> : link.kind === 'web' ? <RichLinkButton key={i} text={piece} address={link.href} /> : <ItemLinkButton key={i} link={link} />,
      )}
    </p>
  );
}
