/**
 * Réponse d'un assistant (UC-41, tranche ap-T5) : **texte brut** seulement (jamais de balisage interprété : un élément,
 * une image ou un lien écrits par le modèle s'affichent comme du texte), sources citées, mentions fixes et
 * avertissements. Une source n'ouvre une fiche que si le serveur l'a vérifiée **et** que l'objet figure dans le projet
 * affiché ; une source forgée est montrée « non vérifiée », sans bouton. Une réponse sans aucune source vérifiée est
 * affichée comme telle. La réponse n'est pas officielle : aucune écriture n'en découle.
 */
import type { AskSourceRef } from '../../../core/contracts/api/providers';
import { Badge } from '../../components/ui';

export interface AnswerViewProps {
  text: string;
  sources: readonly AskSourceRef[];
  notices: readonly string[];
  warnings: readonly string[];
  /** Objets du projet affiché : seuls ceux-là peuvent être ouverts. */
  knownItemIds: readonly string[];
  onOpenItem: (id: string) => void;
}

/** Source tenue pour vérifiée à l'écran : vérifiée par le serveur et, si elle porte un objet, un objet du projet affiché. */
const effectivelyVerified = (s: AskSourceRef, known: ReadonlySet<string>) => s.verified && (s.itemId === null || known.has(s.itemId));

export function AnswerView({ text, sources, notices, warnings, knownItemIds, onOpenItem }: AnswerViewProps) {
  const known = new Set(knownItemIds);
  const noVerified = !sources.some((s) => effectivelyVerified(s, known));
  return (
    <div className="providers-answer" data-no-verified-source={noVerified ? 'oui' : 'non'}>
      {noVerified && (
        <p>
          <Badge tone="warning">Aucune source vérifiée</Badge>
        </p>
      )}
      <p className="providers-answer-text" data-answer-text style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
        {text}
      </p>
      {sources.length > 0 && (
        <div>
          <strong className="small">Sources citées</strong>
          <ul className="small providers-sources">
            {sources.map((s) => {
              const verified = effectivelyVerified(s, known);
              return (
                <li key={s.ref} data-source={s.ref}>
                  {s.ref} — {verified ? 'vérifiée' : 'non vérifiée'}
                  {verified && s.itemId !== null && (
                    <>
                      {' '}
                      <button type="button" className="link-button" onClick={() => onOpenItem(s.itemId!)}>
                        Voir {s.ref}
                      </button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {notices.length > 0 && (
        <ul className="small muted providers-notices">
          {notices.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {warnings.length > 0 && (
        <ul className="small providers-warnings">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
