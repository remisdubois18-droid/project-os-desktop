/**
 * Rendu d'un texte riche (T7c, EDITEUR) : éléments React `p`, `h3`, `ul`, `ol`, `li`, `strong`, `em`, `u`, TEXTE SEULEMENT, et
 * pour un lien vers une adresse sûre (jugée par `rich-text-links.ts`) un bouton `RichLinkButton`, sans adresse dans le DOM, dont
 * l'ouverture est confirmée par le processus principal. Aucun HTML n'est écrit à partir du texte, aucune image : une balise écrite
 * s'affiche telle quelle.
 */
import { parseRichText, type RichSpan } from '../../../core/domain/rich-text';
import { RichLinkButton } from '../../components/rich-editor/RichLinkButton';
import './rich-text.css';

function Spans({ spans }: { spans: readonly RichSpan[] }) {
  return (
    <>
      {spans.map((s, i) =>
        s.kind === 'strong' ? <strong key={i}>{s.text}</strong>
        : s.kind === 'em' ? <em key={i}>{s.text}</em>
        : s.kind === 'u' ? <u key={i}>{s.text}</u>
        : s.kind === 'link' ? <RichLinkButton key={i} text={s.text} address={s.href} />
        : s.text,
      )}
    </>
  );
}

export function RichText({ text, id, labelledBy }: { text: string; id?: string | undefined; labelledBy?: string | undefined }) {
  const blocks = parseRichText(text);
  return (
    <div className="rich-text" data-testid="rich-text" id={id} role="group" aria-labelledby={labelledBy}>
      {blocks.map((b, i) => {
        if (b.kind === 'heading') return <h3 key={i}><Spans spans={b.spans} /></h3>;
        if (b.kind === 'paragraph') return <p key={i}><Spans spans={b.spans} /></p>;
        const items = b.items.map((it, j) => (
          <li key={j}>
            <Spans spans={it} />
          </li>
        ));
        return b.ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>;
      })}
    </div>
  );
}
