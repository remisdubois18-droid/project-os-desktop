/**
 * Pièces communes aux conversations avec l'assistant (D-582) : aperçu à confirmer, champ de la question, arrêt de la demande en
 * cours, copie d'un texte, consommation du mois.
 */
import { useState } from 'react';
import type { AskPreview } from '../../../core/contracts/api/providers';
import { plural } from '../../../core/domain/text';
import { ASK_QUESTION_MAX } from '../../../core/providers/ask';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, FormField } from '../../components/ui';
import { questionTooLong, useAskEnded } from './conversation-store';
import { PreviewView } from './ProjectAssistantPanel';

const count = (n: number) => n.toLocaleString('fr-FR');

/** Aperçu exact de ce qui part, avant « Envoyer à … » : à la première question, puis quand ce qui part a changé. */
export function PendingPreview({ preview, changed, busy, onSend, onCancel }: { preview: AskPreview; changed: boolean; busy: boolean; onSend: () => void; onCancel: () => void }) {
  return (
    <div className="assistant-pending" data-pending-preview>
      <p className="small">
        {changed ? (
          <>
            <strong>Ce qui part a changé</strong> depuis l’aperçu que vous avez accepté. Voici exactement ce qui part maintenant.
          </>
        ) : (
          <>
            <strong>Avant la première question de cette conversation</strong>, voici exactement ce qui part.
          </>
        )}{' '}
        Les questions suivantes de la même conversation partiront directement.
      </p>
      <PreviewView preview={preview} />
      <div className="providers-actions">
        <Button variant="primary" disabled={busy} onClick={onSend}>
          {busy ? 'Envoi en cours…' : `Envoyer à ${preview.config.label}`}
        </Button>
        <Button disabled={busy} onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </div>
  );
}

/** Champ de la question. Un texte trop long n'est jamais coupé : son compte est dit et rien ne part, Ctrl + Entrée compris. */
export function QuestionForm({ id, value, onChange, busy, ready, onSend }: { id: string; value: string; onChange: (question: string) => void; busy: boolean; ready: boolean; onSend: () => void }) {
  const tooLong = questionTooLong(value);
  return (
    <>
      <FormField
        label="Votre question"
        htmlFor={id}
        hint="Ctrl + Entrée pour envoyer. La question et la réponse sont gardées sur ce poste."
        error={tooLong ? 'Question trop longue : raccourcissez-la pour l’envoyer. Rien n’a été coupé.' : undefined}
      >
        <textarea
          id={id}
          rows={3}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              onSend();
            }
          }}
        />
      </FormField>
      {tooLong && (
        <p className="small" data-question-count>
          {count(value.trim().length)} signes sur {count(ASK_QUESTION_MAX)}.
        </p>
      )}
      <div className="providers-actions">
        <Button variant="primary" disabled={busy || !ready || !value.trim() || tooLong} onClick={onSend}>
          {busy ? 'Envoi en cours…' : 'Envoyer'}
        </Button>
      </div>
    </>
  );
}

/** Arrêt de la demande en cours ; la fin de la demande, elle, revient par `providers.ask`. */
export function StopButton({ configId }: { configId: string }) {
  const [asked, setAsked] = useState(false);
  return (
    <Button
      size="sm"
      disabled={asked}
      onClick={() => {
        setAsked(true);
        void call('providers.cancelAsk', { configId }).then(
          (r) => !r.cancelled && setAsked(false),
          () => setAsked(false),
        );
      }}
    >
      {asked ? 'Arrêt…' : 'Arrêter'}
    </Button>
  );
}

/** Copie d'un texte par le processus principal (l'écran n'a pas accès au presse-papiers), dite à l'écran et à la lecture vocale. */
export function CopyButton({ text, label, name }: { text: string; label: string; name?: string }) {
  const [said, setSaid] = useState('');
  return (
    <>
      <Button
        size="sm"
        {...(name ? { 'aria-label': name } : {})}
        onClick={() =>
          void call('shell.copyText', { text }).then(
            () => setSaid('Copié.'),
            () => setSaid('La copie n’a pas fonctionné : sélectionnez le texte à la main.'),
          )
        }
      >
        {label}
      </Button>
      <span className="small muted" role="status">
        {said}
      </span>
    </>
  );
}

/** « Voir ce qui est parti » sous une question ; une réponse gardée puis reprise n'a plus d'aperçu. */
export function SentDetails({ preview }: { preview: AskPreview | null }) {
  if (!preview) return <p className="small muted">Réponse gardée, reprise dans cette conversation.</p>;
  return (
    <details className="providers-details" data-turn-sent>
      <summary>Voir ce qui est parti</summary>
      <PreviewView preview={preview} />
    </details>
  );
}

/** Consommation du mois, telle que dite par le service ; rien tant qu'aucune demande n'est partie. */
export function UsageLine({ configId }: { configId: string }) {
  const usage = useQuery(() => call('providers.usage', undefined), [], (n) => n.some((x) => x.entityKind === 'provider' || x.entityKind === 'provider_run'));
  useAskEnded(usage.reload);
  const u = usage.data?.find((x) => x.configId === configId);
  if (!u) return null;
  return (
    <p className="small muted" data-usage>
      Questions et comptes rendus de ce mois-ci : {plural(u.requests, 'demande', 'demandes')}, {count(u.inputTokens)} jetons envoyés et {count(u.outputTokens)} reçus (un jeton vaut environ trois quarts d’un mot).
      {u.unknown > 0 && ` Consommation inconnue pour ${plural(u.unknown, 'demande', 'demandes')}.`}
    </p>
  );
}
