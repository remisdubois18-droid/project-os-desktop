/**
 * Texte d'un commentaire avec ses mentions mises en évidence (BAO-21, étape 1). Le texte est rendu comme du texte (React l'échappe :
 * aucun HTML n'est interprété, aucun lien) ; une mention reconnue (`core/mentions`, nom exact ou alias confirmé des personnes de
 * l'écran) est balisée `<mark class="mention">`, en gras et soulignée : pas seulement une couleur. Hors contexte des personnes :
 * le texte seul, comme avant.
 */
import { createElement, useMemo } from 'react';
import { mentionSegments } from '../../../core/mentions';
import { usePeople } from '../people-context';
import './mentions.css';

export function MentionText({ text, className, as = 'p' }: { text: string; className?: string; as?: 'p' | 'span' | 'div' }) {
  const people = usePeople();
  const segments = useMemo(() => (people && people.length > 0 ? mentionSegments(text, people) : null), [text, people]);
  const children = segments
    ? segments.map((s, i) =>
        s.mention ? (
          <mark key={i} className="mention" data-mention={people![s.mention.person]!.name}>
            {s.text}
          </mark>
        ) : (
          s.text
        ),
      )
    : text;
  return createElement(as, { className }, children);
}
