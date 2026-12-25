/**
 * « Envoyer dans un canal… » (D-588) : le même geste depuis les communications, le compte rendu publié et la fiche d'un élément.
 * Le bouton n'existe que si le projet a un canal prêt sur ce poste : rien ne s'ajoute à l'écran des autres projets.
 *
 * Toujours en deux temps : aperçu rendu par le serveur, puis accord et envoi avec son empreinte. Changer de canal ou de contenu
 * efface l'aperçu et l'accord ; un envoi, réussi ou refusé, aussi.
 */
import { useId, useRef, useState } from 'react';
import { CHANNEL_TOOL_LABELS } from '../../../core/connectors/channels/tools';
import type { ChannelContent, ChannelPreview, ChannelSummary } from '../../../core/contracts/api/connectors-canaux';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import '../send-by-mail/send-by-mail.css';
import { plural } from '../text';
import { useToast } from '../toast';
import { Button, ErrorBanner, FormField, Modal } from '../ui';
import { useRunner } from '../use-runner';

export interface ChannelChoice {
  key: string;
  label: string;
  /** `null` : texte écrit dans la fenêtre. */
  content: ChannelContent | null;
}

/** Canaux du projet qui ont leur adresse sur ce poste. */
export function useReadyChannels(projectId: string): ChannelSummary[] {
  const q = useQuery(() => call('connectors.channels', { projectId }), [projectId], (n) => n.some((x) => x.entityKind === 'connector_channel'));
  return (q.data ?? []).filter((c) => c.ready);
}

export function ChannelSend({ projectId, choices, disabledReason }: { projectId: string; choices: ChannelChoice[]; disabledReason?: string | undefined }) {
  const channels = useReadyChannels(projectId);
  const [open, setOpen] = useState(false);
  if (channels.length === 0 || choices.length === 0) return null;
  return (
    <>
      <Button size="sm" disabled={disabledReason !== undefined} title={disabledReason} onClick={() => setOpen(true)} data-channel-send>
        Envoyer dans un canal…
      </Button>
      {open && <ChannelSendDialog channels={channels} choices={choices} onClose={() => setOpen(false)} />}
    </>
  );
}

function ChannelSendDialog({ channels, choices, onClose }: { channels: ChannelSummary[]; choices: ChannelChoice[]; onClose: () => void }) {
  const uid = useId();
  const toast = useToast();
  const [channelId, setChannelId] = useState(channels[0]!.id);
  const [choiceKey, setChoiceKey] = useState(choices[0]!.key);
  const [text, setText] = useState('');
  const [shown, setShown] = useState<{ content: ChannelContent; preview: ChannelPreview } | null>(null);
  const [consent, setConsent] = useState(false);
  const { busy, error, run } = useRunner({ once: true });
  // Pendant l'envoi, la fenêtre reste : son résultat, même incertain, doit être lu.
  const [sending, setSending] = useState(false);
  const close = () => {
    if (!sending) onClose();
  };
  // Numéro de la saisie : un aperçu rendu après un changement n'est pas montré.
  const entry = useRef(0);
  const channel = channels.find((c) => c.id === channelId) ?? channels[0]!;
  const choice = choices.find((c) => c.key === choiceKey) ?? choices[0]!;
  const reset = () => {
    entry.current += 1;
    setShown(null);
    setConsent(false);
  };
  const content: ChannelContent | null = choice.content ?? (text.trim() ? { kind: 'text', text: text.trim() } : null);
  const ask = () =>
    run(async () => {
      if (!content) return;
      reset();
      const mine = entry.current;
      const preview = await call('connectors.channelPreview', { id: channel.id, content });
      if (mine === entry.current) setShown({ content, preview });
    });
  const send = () =>
    run(async () => {
      if (!shown || !consent) return;
      const { preview, content: sent } = shown;
      setSending(true);
      try {
        await call('connectors.channelSend', { id: preview.channelId, content: sent, fingerprint: preview.fingerprint, consent: true });
      } catch (e) {
        // Un aperçu ne sert qu'une fois : le suivant se redemande.
        reset();
        throw e;
      } finally {
        setSending(false);
      }
      toast.success(`Message envoyé dans « ${preview.label} »`);
      onClose();
    });
  return (
    <Modal
      title="Envoyer dans un canal"
      onClose={close}
      footer={
        <>
          <Button disabled={sending} onClick={close}>
            Fermer
          </Button>
          {shown ? (
            <Button variant="primary" disabled={busy || !consent} onClick={() => void send()}>
              {sending ? 'Envoi en cours…' : 'Envoyer'}
            </Button>
          ) : (
            <Button variant="primary" disabled={busy || !content} onClick={() => void ask()}>
              Voir le message
            </Button>
          )}
        </>
      }
    >
      <div className="send-mail send-mail-plain">
        {channels.length > 1 ? (
          <FormField label="Canal" htmlFor={`${uid}-c`}>
            <select id={`${uid}-c`} value={channel.id} disabled={busy} onChange={(e) => { setChannelId(e.target.value); reset(); }}>
              {channels.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label} ({CHANNEL_TOOL_LABELS[c.tool]})
                </option>
              ))}
            </select>
          </FormField>
        ) : (
          <p className="small">
            Canal : <strong>{channel.label}</strong> ({CHANNEL_TOOL_LABELS[channel.tool]})
          </p>
        )}
        {choices.length > 1 && (
          <FormField label="Contenu" htmlFor={`${uid}-k`}>
            <select id={`${uid}-k`} value={choice.key} disabled={busy} onChange={(e) => { setChoiceKey(e.target.value); reset(); }}>
              {choices.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </FormField>
        )}
        {choice.content === null && (
          <FormField label="Texte" htmlFor={`${uid}-t`}>
            <textarea id={`${uid}-t`} rows={5} value={text} disabled={busy} onChange={(e) => { setText(e.target.value); reset(); }} />
          </FormField>
        )}
        {shown && (
          <div className="send-mail-preview" aria-label="Message exact" data-channel-preview>
            <p className="small">
              Envoyé à {shown.preview.host} : toutes les personnes du canal « {shown.preview.label} » pourront le lire.
            </p>
            <pre className="small" data-channel-readable>
              {shown.preview.readable}
            </pre>
            {shown.preview.omitted > 0 && (
              <p className="small" role="note">
                Message raccourci pour tenir dans la taille permise : {plural(shown.preview.omitted, 'ligne laissée', 'lignes laissées')} de côté.
              </p>
            )}
            <details>
              <summary className="small">Données exactes envoyées ({shown.preview.size.toLocaleString('fr-FR')} octets)</summary>
              <pre className="small" data-channel-body>
                {shown.preview.body}
              </pre>
            </details>
            <label className="send-mail-check">
              <input type="checkbox" checked={consent} disabled={busy} onChange={(e) => setConsent(e.target.checked)} /> J’accepte que ce message soit publié dans ce canal.
            </label>
          </div>
        )}
        <ErrorBanner error={error} />
      </div>
    </Modal>
  );
}
