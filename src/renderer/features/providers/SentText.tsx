/**
 * Texte exact qui part vers l'IA, tel que l'aperçu le montre (IA-ANON ; SEC-N14, D-378) : pour un envoi en ligne, les
 * mots à majuscule restés en clair sont surlignés (`capitalsToCheck`) et comptés, pour qu'un nom que le poste ne connaît
 * pas se voie avant l'envoi. Rien n'est changé dans le texte : seul l'affichage marque ces mots.
 */
import { Fragment, type ReactNode } from 'react';
import { CAPITALS_NOTICE, capitalsToCheck, LOCAL_TITLE, MASKED_TITLE } from './anonymize-texts';

export function SentText({ text, outside }: { text: string; outside: boolean }) {
  const spans = outside ? capitalsToCheck(text) : [];
  const parts: ReactNode[] = [];
  let at = 0;
  spans.forEach((s, i) => {
    parts.push(<Fragment key={`t${i}`}>{text.slice(at, s.start)}</Fragment>);
    parts.push(
      <mark key={`m${i}`} className="providers-capital" data-capital-word>
        {text.slice(s.start, s.end)}
      </mark>,
    );
    at = s.end;
  });
  parts.push(<Fragment key="fin">{text.slice(at)}</Fragment>);
  return (
    <>
      {/* Un bloc `div` et non `pre` : l'aperçu garde un seul `pre`, celui du contenu technique de la requête. */}
      <div className="providers-pre" data-sent-text tabIndex={0} role="group" aria-label={outside ? MASKED_TITLE : LOCAL_TITLE}>
        {parts}
      </div>
      {spans.length > 0 && (
        <p className="small text-warning" data-capitals-notice>
          {CAPITALS_NOTICE(spans.length)}
        </p>
      )}
    </>
  );
}
