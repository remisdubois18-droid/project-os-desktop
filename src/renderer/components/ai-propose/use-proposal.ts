/**
 * « Décrire, et laisser l'IA proposer » (D-719) : la suite commune au plan de projet, au schéma et à la méthode. Écrire son besoin, voir ce qui
 * part, envoyer, relire. L'état vit chez l'écran appelant : il survit au passage par une autre fenêtre.
 */
import { useEffect, useRef, useState } from 'react';
import type { Proposed, ProposeInput, ProposePreview } from '../../../core/contracts/api/assistantPropose';
import type { ProviderConfig } from '../../../core/contracts/api/providers';
import { consentAssistants } from '../../../core/providers/consent';
import { localFirst } from '../../../core/providers/local-first';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';

export const PROPOSE_ENTRY = 'Décrire et laisser l’IA proposer…';

/** Connexions d'IA de texte activées. */
export const textConnections = (configs: readonly ProviderConfig[]): ProviderConfig[] => configs.filter((c) => c.enabled && c.capability !== 'transcription');
/** Celles dont l'accord nomme l'assistant « Administration » : ses données sont celles qui partent ici. */
export const adminConnections = (configs: readonly ProviderConfig[]): ProviderConfig[] => textConnections(configs).filter((c) => consentAssistants(c.consent).includes('administration'));

const useConfigs = () => useQuery(() => call('providers.list', {}), [], (n) => n.some((x) => x.entityKind === 'provider')).data ?? [];
/** L'IA est facultative : sans service branché, aucun écran ne la propose. */
export const useHasAssistant = (): boolean => textConnections(useConfigs()).length > 0;

/** Ce que la demande porte en plus de la description et de la connexion. */
type Rest<T> = T extends unknown ? Omit<T, 'configId' | 'need'> : never;
export type ProposalSubject = Rest<ProposeInput>;
export type ProposedOf<K extends Proposed['kind']> = Extract<Proposed, { kind: K }>;

export type ProposalPhase = 'need' | 'preview' | 'sending' | 'result';

export function useProposal<K extends Proposed['kind']>(kind: K) {
  const connections = adminConnections(useConfigs());
  const [need, setNeed] = useState('');
  const [chosen, setChosen] = useState('');
  const [preview, setPreview] = useState<{ sent: ProposePreview; input: ProposeInput } | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [result, setResult] = useState<ProposedOf<K> | null>(null);
  const [error, setError] = useState<ApiError | { message: string } | null>(null);
  const isBusy = useRef(false);
  const inFlight = useRef<string | null>(null);
  /** Demande quittée : une réponse arrivée malgré l'arrêt ne se montre plus. */
  const isLeft = useRef(false);
  const connection = connections.find((c) => c.id === chosen) ?? localFirst(connections);

  const stop = () => {
    if (inFlight.current === null) return;
    setIsStopping(true);
    void call('assistantPropose.cancel', { configId: inFlight.current }).catch(() => undefined);
  };
  // La fenêtre fermée pendant l'envoi arrête la demande : sa réponse n'aurait plus de place.
  useEffect(
    () => () => {
      if (inFlight.current !== null) void call('assistantPropose.cancel', { configId: inFlight.current }).catch(() => undefined);
    },
    [],
  );

  const once = async (work: () => Promise<void>) => {
    if (isBusy.current) return;
    isBusy.current = true;
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      isBusy.current = false;
    }
  };
  const look = (subject: ProposalSubject) =>
    once(async () => {
      if (!connection || need.trim() === '') return;
      const input = { ...subject, configId: connection.id, need: need.trim() } as ProposeInput;
      setIsReading(true);
      try {
        setPreview({ sent: await call('assistantPropose.preview', input), input });
      } finally {
        setIsReading(false);
      }
    });
  const send = () =>
    once(async () => {
      if (!preview) return;
      const { sent, input } = preview;
      setIsSending(true);
      inFlight.current = input.configId;
      isLeft.current = false;
      try {
        const r = await call('assistantPropose.propose', { ...input, fingerprint: sent.fingerprint });
        if (isLeft.current) return;
        if (r.proposed?.kind === kind) setResult(r.proposed as ProposedOf<K>);
        else setError({ message: r.error ?? 'Rien n’est proposé.' });
      } finally {
        // Un aperçu ne vaut que pour un envoi.
        inFlight.current = null;
        setPreview(null);
        setIsSending(false);
        setIsStopping(false);
      }
    });
  /** Retour à la description, gardée telle quelle. */
  const again = () => {
    setPreview(null);
    setResult(null);
    setError(null);
  };
  /** Fenêtre quittée alors que l'écran appelant reste : seule la description est gardée. */
  const leave = () => {
    isLeft.current = true;
    stop();
    again();
  };
  const phase: ProposalPhase = isSending ? 'sending' : result ? 'result' : preview ? 'preview' : 'need';
  return { connections, connection, setConnection: setChosen, need, setNeed, preview: preview?.sent ?? null, result, error, phase, isReading, isStopping, look, send, stop, again, leave };
}
export type Proposal<K extends Proposed['kind']> = ReturnType<typeof useProposal<K>>;
