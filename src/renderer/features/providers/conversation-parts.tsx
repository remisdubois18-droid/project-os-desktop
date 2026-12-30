/**
 * Pièces communes aux conversations avec l'assistant (D-582) : aperçu à confirmer, champ de la question, arrêt de la demande en
 * cours, copie d'un texte, consommation du mois.
 */
import { useEffect, useState } from 'react';
import type { AskPreview } from '../../../core/contracts/api/providers';
import { plural } from '../../../core/domain/text';
import { ASK_QUESTION_MAX } from '../../../core/providers/ask';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, FormField } from '../../components/ui';
import { questionTooLong, useAskEnded } from './conversation-store';
import { PreviewView } from './ProjectAssistantPanel';

const count = (n: number) => n.toLocaleString('fr-FR');

/** Combien de valeurs ont été remplacées avant l'envoi, par genre (D-1011) ; rien pour une IA de ce poste, qui reçoit tout en clair. */
export function maskedLine(masked: AskPreview['masked']): string | null {
  if (masked === null) return null;
  const total = masked.reduce((sum, m) => sum + m.count, 0);
  if (total === 0) return 'Aucune valeur masquée : ce poste n’en a reconnu aucune dans ce texte.';
  return `${plural(total, 'valeur masquée', 'valeurs masquées')} : ${masked.map((m) => `${count(m.count)} ${m.label}`).join(', ')}.`;
}

function MaskedLine({ masked }: { masked: AskPreview['masked'] }) {
  const line = maskedLine(masked);
  return line && <p className="small" data-masked-count>{line}</p>;
}

/** Aperçu exact de ce qui part, avant « Envoyer à … » : à la première question, puis quand ce qui part a changé. */
export function PendingPreview({ preview, changed, busy, onSend, onCancel }: { preview: AskPreview; changed: boolean; busy: boolean; onSend: () => void; onCancel: () => void }) {
  return (
    <div className="assistant-pending" data-pending-preview>
      <p className="small">
        {changed ? (
          <>
            <strong>Ce qui part a changé</strong> depuis l’aperçu que vous avez accepté. Voici exactement ce qui part maintenant.
          </>
        ) : preview.mustShow ? (
          <>
            <strong>Avant chaque question</strong>, voici exactement ce qui part.
          </>
        ) : (
          <>
            <strong>Avant la première question de cette conversation</strong>, voici exactement ce qui part.
          </>
        )}{' '}
        {preview.mustShow ? 'La règle d’un projet demande cet aperçu à chaque question.' : 'Les questions suivantes de la même conversation partiront directement.'}
      </p>
      <MaskedLine masked={preview.masked} />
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

const ARRIVING_EVERY_MS = 700;

/**
 * Attente d'une réponse. Quand le service l'écrit au fur et à mesure (D-1395), le texte se lit pendant qu'il arrive ; il n'est pas
 * encore vérifié, et la réponse vérifiée le remplace. Un lecteur d'écran n'annonce que celle-ci.
 */
export function ArrivingAnswer({ preview }: { preview: AskPreview | null }) {
  const [text, setText] = useState<string | null>(null);
  const configId = preview?.config.id;
  const fingerprint = preview?.fingerprint;
  useEffect(() => {
    if (!configId || !fingerprint) return;
    let left = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = () =>
      void call('providers.askPartial', { configId, fingerprint })
        .then((r) => !left && setText(r.text), () => undefined)
        .then(() => {
          if (!left) timer = setTimeout(read, ARRIVING_EVERY_MS);
        });
    read();
    return () => {
      left = true;
      clearTimeout(timer);
    };
  }, [configId, fingerprint]);
  return (
    <>
      {text && (
        <p className="providers-answer-text" aria-live="off" data-arriving-answer style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          {text}
        </p>
      )}
      <div className="providers-actions">
        <span className="muted small">{text ? 'Réponse en cours, pas encore vérifiée…' : 'L’assistant réfléchit…'}</span>
        {configId && <StopButton configId={configId} />}
      </div>
    </>
  );
}

/** Arrêt de la demande en cours ; la fin de la demande, elle, revient par `providers.ask`. */
function StopButton({ configId }: { configId: string }) {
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

/** « Voir ce qui est parti » sous une question ; une réponse gardée puis reprise n'a plus d'aperçu. */
export function SentDetails({ preview }: { preview: AskPreview | null }) {
  if (!preview) return <p className="small muted">Réponse gardée, reprise dans cette conversation.</p>;
  return (
    <>
      <MaskedLine masked={preview.masked} />
      <details className="providers-details" data-turn-sent>
        <summary>Voir ce qui est parti</summary>
        <PreviewView preview={preview} />
      </details>
    </>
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
