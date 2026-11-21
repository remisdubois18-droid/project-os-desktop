/**
 * Phrase type du message qui accompagne un compte rendu (chantier BAO-9, relance D-264/D-265, étape R-1 ; UC-25) :
 * texte prérempli, modifiable à chaque envoi, **le même** dans les deux panneaux d'envoi de la réunion (messagerie du
 * projet et Outlook, Q6 : « Oui, la même »). La phrase est rendue par `minutesMailBody` (`core/connectors/send-choice.ts`).
 *
 * R-2 (D-265) : la phrase réglée par le projet, sinon par l'espace, passe avant celle du produit (`useMinutesPhrases` de
 * `PhraseSettings.tsx`, lue sans trace ; sans droit de lecture : la phrase du produit) ; cette aide-ci n'appelle rien ; elle suit la même règle « texte touché ».
 *
 * Attente (relance 2 de R-2, m5) : tant que les réglages ne sont pas lus (`waiting`), le champ ne montre rien (ni la phrase du
 * produit, ni un texte provisoire) et le panneau le rend inactif ; un texte déjà modifié reste montré tel quel.
 *
 * Règle : tant que la personne n'a pas touché au texte, il suit la phrase (une autre version jointe re-rend la phrase) ;
 * dès qu'elle l'a modifié, il n'est plus jamais remplacé ; « Reprendre la phrase type » le rétablit. Rien de ce qui
 * est saisi au champ n'est gardé, et rien n'est appelé : le texte n'est qu'une valeur du champ, couverte ensuite par
 * l'aperçu exact, l'accord et l'empreinte, comme tout texte saisi.
 */
import { useState } from 'react';
import { Button } from '../ui';

/** Texte montré : celui que la personne a écrit, sinon la phrase type (`custom === null` : texte non touché) ; rien pendant l'attente. */
export function shownBody(custom: string | null, phrase: string, waiting = false): string {
  return custom ?? (waiting ? '' : phrase);
}

export interface PhraseBody {
  /** Texte du champ, envoyé tel quel après l'aperçu et l'accord. */
  body: string;
  /** La personne a modifié le texte : il ne suit plus la phrase type. */
  touched: boolean;
  edit(value: string): void;
  restore(): void;
}

/** Texte du champ « Texte », prérempli de la phrase type et suivant ses changements tant qu'il n'est pas touché. */
export function usePhraseBody(phrase: string, waiting = false): PhraseBody {
  const [custom, setCustom] = useState<string | null>(null);
  return { body: shownBody(custom, phrase, waiting), touched: custom !== null, edit: (value) => setCustom(value), restore: () => setCustom(null) };
}

/** Aide sous le champ, et « Reprendre la phrase type » quand le texte a été modifié. */
export function PhraseRestore({ touched, disabled, onRestore }: { touched: boolean; disabled?: boolean; onRestore: () => void }) {
  return (
    <div className="send-mail-actions" data-send-mail-phrase={touched ? 'modifiee' : 'type'}>
      <span className="small">{touched ? 'Texte modifié : il ne suit plus la phrase type.' : 'Texte prérempli d’une phrase type, modifiable avant l’aperçu.'}</span>
      {touched && (
        <Button size="sm" disabled={disabled} onClick={onRestore}>
          Reprendre la phrase type
        </Button>
      )}
    </div>
  );
}
