/**
 * Réponse d'un assistant (UC-41, tranche ap-T5) : **texte brut** seulement (jamais de balisage interprété : un élément,
 * une image ou un lien écrits par le modèle s'affichent comme du texte), sources citées, mentions fixes et
 * avertissements. Une source n'ouvre une fiche que si le serveur l'a vérifiée **et** que l'objet figure dans le projet
 * affiché ; une source forgée est montrée « non vérifiée », sans bouton. Une réponse sans aucune source vérifiée est
 * affichée comme telle. La réponse n'est pas officielle : aucune écriture n'en découle.
 */
import type { AskSourceRef } from '../../../core/contracts/api/providers';
import { CLAIMS_WARNING } from '../../../core/providers/check-claims';
import { plural } from '../../components/text';
import { Badge } from '../../components/ui';
import { CopyButton } from '../../components/CopyButton';

export interface AnswerViewProps {
  text: string;
  sources: readonly AskSourceRef[];
  notices: readonly string[];
  warnings: readonly string[];
  /** Objets du projet affiché : seuls ceux-là peuvent être ouverts. */
  knownItemIds: readonly string[];
  onOpenItem: (id: string) => void;
  /** Titre d'un objet du projet (montré à côté de sa référence), `null` s'il est inconnu. */
  titleOf?: (itemId: string) => string | null;
  /**
   * Conversation de l'assistant IA (chantier ASSISTANT-IA-CLAUDE) : une réponse sans aucune source vérifiée est
   * **refusée** à l'écran (critère du constat AI-02) ; son texte reste consultable sous un dépli, signalé comme tel.
   */
  refuseUnsourced?: boolean;
  /**
   * Assistant « Tous les projets » (D-354) : une source vérifiée porte son projet et sa désignation (fournis par le
   * serveur depuis ce qui a été envoyé) ; elle est ouverte par cette fonction, dans n'importe quel projet. Sans elle,
   * seule une source d'un objet du projet affiché s'ouvre.
   */
  onOpenSource?: (source: AskSourceRef) => void;
  /** Texte du refus d'une réponse sans source vérifiée ; par défaut, celui d'un projet. */
  refusalText?: string;
}

/** Texte de la réponse refusée faute de source vérifiée. */
export const UNSOURCED_REFUSAL = 'Je ne trouve aucun élément de ce projet qui appuie une réponse : je préfère ne pas répondre. Reformulez la question, ou vérifiez que les éléments utiles sont bien dans le projet.';

/** Source tenue pour vérifiée à l'écran : vérifiée par le serveur et, si elle porte un objet, un objet du projet affiché. */
const effectivelyVerified = (s: AskSourceRef, known: ReadonlySet<string>) => s.verified && (s.itemId === null || known.has(s.itemId));

/** Une source dont la réponse dit autre chose n'est pas dite « vérifiée » (D-1013). */
const sourceWord = (s: AskSourceRef, verified: boolean) => (!verified ? 'non vérifiée' : s.gaps?.length ? 'existe, mais la réponse ne la suit pas' : 'vérifiée');

function Gaps({ gaps }: { gaps: readonly string[] | undefined }) {
  if (!gaps?.length) return null;
  return (
    <ul className="providers-gaps" data-gaps>
      {gaps.map((g) => (
        <li key={g}>{g}</li>
      ))}
    </ul>
  );
}

export function AnswerView({ text, sources, notices, warnings, knownItemIds, onOpenItem, titleOf, refuseUnsourced, onOpenSource, refusalText }: AnswerViewProps) {
  const known = new Set(knownItemIds);
  const isVerified = (s: AskSourceRef) => (onOpenSource ? s.verified : effectivelyVerified(s, known));
  const noVerified = !sources.some(isVerified);
  const gaps = sources.filter(isVerified).flatMap((s) => s.gaps ?? []);
  // Le nombre d'écarts est déjà en tête de la réponse.
  const shownWarnings = gaps.length > 0 ? warnings.filter((w) => w !== CLAIMS_WARNING(gaps.length)) : warnings;
  const body = (
    <p className="providers-answer-text" data-answer-text style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
      {text}
    </p>
  );
  return (
    <div className="providers-answer" data-no-verified-source={noVerified ? 'oui' : 'non'}>
      {noVerified && (
        <p>
          <Badge tone="warning">Aucune source vérifiée</Badge>
        </p>
      )}
      {gaps.length > 0 && (
        <p data-answer-gaps={gaps.length}>
          <Badge tone="danger">{plural(gaps.length, 'écart', 'écarts')}</Badge> La réponse ne dit pas la même chose que vos éléments : voyez les sources citées.
        </p>
      )}
      {noVerified && refuseUnsourced ? (
        <>
          <p data-unsourced-refusal>{refusalText ?? UNSOURCED_REFUSAL}</p>
          <details className="providers-details">
            <summary>Voir quand même la réponse non sourcée</summary>
            {body}
          </details>
        </>
      ) : (
        <>
          {body}
          <div className="providers-actions">
            <CopyButton text={text} label="Copier la réponse" />
          </div>
        </>
      )}
      {sources.length > 0 && (
        <div>
          <strong className="small">Sources citées</strong>
          <ul className="small providers-sources">
            {sources.map((s) => {
              const verified = onOpenSource ? s.verified : effectivelyVerified(s, known);
              if (onOpenSource) {
                return (
                  <li key={s.ref} data-source={s.ref}>
                    {s.ref}
                    {verified && s.label ? ` · ${s.label}` : ''} — {sourceWord(s, verified)}
                    {verified && (s.projectId ?? s.itemId) && (
                      <>
                        {' '}
                        <button type="button" className="link-button" onClick={() => onOpenSource({ ...s })}>
                          {s.itemId ? `Voir ${s.ref}` : `Ouvrir le projet (${s.ref})`}
                        </button>
                      </>
                    )}
                    {verified && <Gaps gaps={s.gaps} />}
                  </li>
                );
              }
              return (
                <li key={s.ref} data-source={s.ref}>
                  {s.ref}
                  {verified && ((s.itemId !== null && titleOf?.(s.itemId)) || s.label) ? ` · ${(s.itemId !== null && titleOf?.(s.itemId)) || s.label}` : ''} — {sourceWord(s, verified)}
                  {verified && s.itemId !== null && (
                    <>
                      {' '}
                      <button type="button" className="link-button" onClick={() => onOpenItem(s.itemId!)}>
                        Voir {s.ref}
                      </button>
                    </>
                  )}
                  {verified && <Gaps gaps={s.gaps} />}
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
      {shownWarnings.length > 0 && (
        <ul className="small providers-warnings">
          {shownWarnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
