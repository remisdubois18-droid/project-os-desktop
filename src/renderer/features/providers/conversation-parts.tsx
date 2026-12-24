/**
 * Petites commandes communes aux conversations avec l'assistant (D-582) : arrêter la demande en cours, copier un texte,
 * montrer la consommation du mois.
 */
import { useEffect, useState } from 'react';
import type { AskPreview } from '../../../core/contracts/api/providers';
import { plural } from '../../../core/domain/text';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button } from '../../components/ui';
import { PreviewView } from './ProjectAssistantPanel';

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

/** Une question n'écrit rien au Journal : la conversation prévient elle-même la ligne de consommation quand elle finit. */
const usageListeners = new Set<() => void>();
export const usageChanged = (): void => usageListeners.forEach((l) => l());
/** Prévient à la fin de chaque demande ; rend de quoi arrêter. */
export const onUsageChanged = (l: () => void): (() => void) => {
  usageListeners.add(l);
  return () => void usageListeners.delete(l);
};

/** Consommation du mois, telle que dite par le service ; rien tant qu'aucune demande n'est partie. */
export function UsageLine({ configId }: { configId: string }) {
  const usage = useQuery(() => call('providers.usage', undefined), [], (n) => n.some((x) => x.entityKind === 'provider' || x.entityKind === 'provider_run'));
  const { reload } = usage;
  useEffect(() => onUsageChanged(reload), [reload]);
  const u = usage.data?.find((x) => x.configId === configId);
  if (!u) return null;
  const count = (n: number) => n.toLocaleString('fr-FR');
  return (
    <p className="small muted" data-usage>
      Questions et comptes rendus de ce mois-ci : {plural(u.requests, 'demande', 'demandes')}, {count(u.inputTokens)} jetons envoyés et {count(u.outputTokens)} reçus (un jeton vaut environ trois quarts d’un mot).
      {u.unknown > 0 && ` Consommation inconnue pour ${plural(u.unknown, 'demande', 'demandes')}.`}
    </p>
  );
}
