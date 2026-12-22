/**
 * Description courte (STU-21, audit du 21/12/2026) : 25 mots visibles au plus, la suite sous « En savoir plus ». Un texte qui tient
 * déjà en une phrase courte s'affiche tel quel, sans bouton.
 */
import { shortText } from '../../core/ui/lexique';
import { MoreHelp } from './MoreHelp';

export function ShortText({ text, testId }: { text: string; testId?: string }) {
  const { head, rest } = shortText(text);
  if (!rest) return <p {...(testId ? { 'data-testid': testId } : {})}>{head}</p>;
  return (
    <MoreHelp lead={head} {...(testId ? { testId } : {})}>
      <p>{rest}</p>
    </MoreHelp>
  );
}
