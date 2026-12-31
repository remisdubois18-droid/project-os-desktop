/**
 * Avis automatiques d'un canal (D-1350). Coupés, ils tiennent sur un bouton ; en marche, la destination et les informations envoyées
 * restent écrites à côté de « Arrêter ». L'accord se donne sur un exemple, et chaque changement de réglage le redemande.
 */
import { useId, useRef, useState } from 'react';
import { AUTO_EVENTS, AUTO_EVENT_LABELS, autoDefaultTypes, autoInformation, autoUnsureText, type AutoEvent, type AutoSpec } from '../../../../core/connectors/channels/auto';
import { CHANNEL_TOOL_LABELS } from '../../../../core/connectors/channels/tools';
import type { ChannelAutoPreview, ChannelSummary } from '../../../../core/contracts/api/connectors-canaux';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import '../../../components/send-by-mail/send-by-mail.css';
import { plural } from '../../../components/text';
import { useToast } from '../../../components/toast';
import { Badge, Button, ErrorBanner, Modal, formatDateTime } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';

const toggled = <T,>(list: readonly T[], value: T): T[] => (list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);

export function AutoNotices({ c }: { c: ChannelSummary }) {
  const [open, setOpen] = useState(false);
  const { busy, error, run } = useRunner();
  const auto = c.auto;
  const dialog = open && <AutoDialog c={c} onClose={() => setOpen(false)} />;
  const stop = () => run(() => call('connectors.channelAutoStop', { id: c.id }));
  const unsure = !!auto?.unsure && (
    <p className="small" role="note">
      {autoUnsureText(auto.unsure)}{' '}
      <Button size="sm" disabled={busy} onClick={() => void run(() => call('connectors.healthSeen', { family: 'channel', id: c.id }))}>
        J’ai vu
      </Button>
    </p>
  );
  if (!auto?.active) {
    return (
      <div className="connectors-entry" data-channel-auto="off">
        {auto?.stopped && (
          <p className="small" role="note">
            <Badge tone="danger">Avis automatiques arrêtés</Badge> {auto.stopped}
          </p>
        )}
        {unsure}
        <div className="connectors-actions">
          {c.ready && (
            <Button size="sm" onClick={() => setOpen(true)}>
              Prévenir automatiquement…
            </Button>
          )}
          {auto?.stopped && (
            <Button size="sm" disabled={busy} onClick={() => void stop()}>
              Laisser arrêté
            </Button>
          )}
        </div>
        <ErrorBanner error={error} />
        {dialog}
      </div>
    );
  }
  return (
    <div className="connectors-entry" data-channel-auto="on">
      <p className="small">
        <Badge tone="success">Avis automatiques en marche</Badge> depuis le {formatDateTime(auto.since)}, activés par {auto.by}. Seuls les changements faits par {auto.mine ? 'vous' : auto.by} sur cet ordinateur sont annoncés.
      </p>
      <p className="small">
        Vers {CHANNEL_TOOL_LABELS[c.tool]}
        {c.host ? ` (${c.host})` : ''} partent : {autoInformation(auto.spec.events).join(', ')}. Éléments suivis : {auto.typeLabels.join(', ')}.
      </p>
      {auto.waiting > 0 && <p className="small">{plural(auto.waiting, 'élément changé attend', 'éléments changés attendent')} le prochain message.</p>}
      {auto.problem && (
        <p className="small" role="note">
          {auto.problem.text}
          {auto.problem.again ? ' Project OS réessaiera.' : ''}
        </p>
      )}
      {unsure}
      <div className="connectors-actions">
        <Button size="sm" disabled={busy} onClick={() => void stop()}>
          Arrêter les avis
        </Button>
        {c.ready && (
          <Button size="sm" onClick={() => setOpen(true)}>
            Modifier les avis…
          </Button>
        )}
        {auto.mine && c.ready && auto.waiting > 0 && (
          <Button size="sm" disabled={busy} onClick={() => void run(() => call('connectors.channelAutoFlush', { id: c.id }))}>
            Envoyer maintenant
          </Button>
        )}
      </div>
      <ErrorBanner error={error} />
      {dialog}
    </div>
  );
}

function AutoDialog({ c, onClose }: { c: ChannelSummary; onClose: () => void }) {
  const uid = useId();
  const toast = useToast();
  const project = useQuery(() => call('projects.get', { id: c.projectId }), [c.projectId]);
  const def = project.data?.method.definition;
  const [picked, setPicked] = useState<string[] | null>(c.auto?.spec.types ?? null);
  const [events, setEvents] = useState<AutoEvent[]>(c.auto?.spec.events ?? ['created', 'state', 'date']);
  const [shown, setShown] = useState<{ spec: AutoSpec; preview: ChannelAutoPreview } | null>(null);
  const [consent, setConsent] = useState(false);
  const { busy, error, run } = useRunner({ once: true });
  // Un exemple rendu après un changement de réglage n'est pas montré.
  const entry = useRef(0);
  const change = (then: () => void) => {
    entry.current += 1;
    setShown(null);
    setConsent(false);
    then();
  };
  // Un type retiré de la méthode depuis l'accord n'est pas repris.
  const types = def ? (picked ?? autoDefaultTypes(def)).filter((t) => def.objectTypes.some((x) => x.key === t)) : [];
  const spec: AutoSpec = { types, events: AUTO_EVENTS.filter((e) => events.includes(e)) };
  const ask = () =>
    run(async () => {
      const mine = entry.current;
      const preview = await call('connectors.channelAutoPreview', { id: c.id, spec });
      if (mine === entry.current) setShown({ spec, preview });
    });
  const start = () =>
    run(async () => {
      if (!shown || !consent) return;
      try {
        await call('connectors.channelAutoStart', { id: c.id, spec: shown.spec, fingerprint: shown.preview.fingerprint, consent: true });
      } catch (e) {
        change(() => undefined);
        throw e;
      }
      toast.success(`Avis automatiques en marche vers « ${c.label} »`);
      onClose();
    });
  return (
    <Modal
      title={`Prévenir « ${c.label} » automatiquement`}
      onClose={onClose}
      footer={
        <>
          <Button disabled={busy} onClick={onClose}>
            Fermer
          </Button>
          {shown ? (
            <Button variant="primary" disabled={busy || !consent} onClick={() => void start()}>
              Activer les avis
            </Button>
          ) : (
            <Button variant="primary" disabled={busy || types.length === 0 || spec.events.length === 0} onClick={() => void ask()}>
              Voir un exemple
            </Button>
          )}
        </>
      }
    >
      <div className="send-mail send-mail-plain">
        <p>
          Destination : <strong>{c.label}</strong> ({CHANNEL_TOOL_LABELS[c.tool]}
          {c.host ? `, ${c.host}` : ''}), pour le projet « {c.projectName} ».
        </p>
        <ErrorBanner error={project.error} />
        <fieldset className="connectors-fieldset" disabled={busy}>
          <legend>Prévenir quand</legend>
          {AUTO_EVENTS.map((e) => (
            <label key={e} className="connectors-check">
              <input type="checkbox" checked={events.includes(e)} onChange={() => change(() => setEvents(toggled(events, e)))} /> {AUTO_EVENT_LABELS[e]}
            </label>
          ))}
        </fieldset>
        <fieldset className="connectors-fieldset" disabled={busy}>
          <legend>Pour ces éléments</legend>
          {(def?.objectTypes ?? []).map((t) => (
            <label key={t.key} className="connectors-check">
              <input type="checkbox" checked={types.includes(t.key)} onChange={() => change(() => setPicked(toggled(types, t.key)))} /> {t.pluralLabel}
            </label>
          ))}
        </fieldset>
        <div>
          <p id={`${uid}-i`}>Informations envoyées :</p>
          <ul aria-labelledby={`${uid}-i`} data-channel-information>
            {autoInformation(spec.events).map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
        {shown && (
          <div className="send-mail-preview" aria-label="Exemple de message" data-channel-example>
            <p className="small">Exemple inventé. Les vrais messages réunissent les changements de quelques minutes.</p>
            <pre className="small">{shown.preview.readable}</pre>
            <details>
              <summary className="small">Données exactes de l’exemple</summary>
              <pre className="small">{shown.preview.body}</pre>
            </details>
            <label className="send-mail-check">
              <input type="checkbox" checked={consent} disabled={busy} onChange={(e) => setConsent(e.target.checked)} /> J’accepte que Project OS envoie ces informations à {shown.preview.host} sans me redemander, jusqu’à ce
              que j’arrête les avis.
            </label>
          </div>
        )}
        <ErrorBanner error={error} />
      </div>
    </Modal>
  );
}
