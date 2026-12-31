/**
 * Région « Canaux de discussion » de la page « Connecteurs » (D-588) : relier un canal d'un projet par l'adresse de son webhook,
 * remplacer cette adresse, retirer le canal, relire la trace des envois. L'adresse est un mot de passe : saisie masquée, gardée
 * au coffre du poste, jamais montrée ensuite.
 */
import { useId, useState } from 'react';
import { CHANNEL_ADDRESS_HELP, CHANNEL_TOOL_LABELS, CHANNEL_TOOLS, type ChannelTool } from '../../../../core/connectors/channels/tools';
import type { ChannelContentKind, ChannelSend, ChannelSummary } from '../../../../core/contracts/api/connectors-canaux';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { MoreHelp } from '../../../components/MoreHelp';
import { Badge, Button, ErrorBanner, FormField, formatDateTime } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { AccountHead } from '../AccountSection';
import { AutoNotices } from './AutoNotices';

const KINDS: Record<ChannelContentKind, string> = { progress: 'Point d’avancement', minutes: 'Compte rendu', item: 'Élément', text: 'Texte', auto: 'Avis automatique' };
const OUTCOMES: Record<ChannelSend['outcome'], { label: string; tone: 'success' | 'danger' | 'warning' }> = {
  sent: { label: 'Envoyé', tone: 'success' },
  failed: { label: 'Échec', tone: 'danger' },
  unknown: { label: 'Issue inconnue', tone: 'warning' },
};
const SECRET_HINT = 'Elle est gardée dans le coffre de ce poste et ne sera plus montrée.';

function NewChannel({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const uid = useId();
  const projects = useQuery(() => call('projects.list', { status: ['active'] }), []);
  const [projectId, setProjectId] = useState('');
  const [label, setLabel] = useState('');
  const [tool, setTool] = useState<ChannelTool>('teams');
  const [address, setAddress] = useState('');
  const { busy, error, run } = useRunner();
  const chosen = projectId || projects.data?.[0]?.id || '';
  const submit = () =>
    run(async () => {
      await call('connectors.channelCreate', { projectId: chosen, label: label.trim(), tool, address: address.trim() });
      onDone();
    });
  return (
    <section className="connectors-card" aria-labelledby={`${uid}-t`}>
      <h3 id={`${uid}-t`}>Nouveau canal</h3>
      <div className="connectors-grid">
        <FormField label="Projet" htmlFor={`${uid}-p`}>
          <select id={`${uid}-p`} value={chosen} onChange={(e) => setProjectId(e.target.value)}>
            {(projects.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Outil" htmlFor={`${uid}-o`}>
          <select id={`${uid}-o`} value={tool} onChange={(e) => setTool(e.target.value as ChannelTool)}>
            {CHANNEL_TOOLS.map((t) => (
              <option key={t} value={t}>
                {CHANNEL_TOOL_LABELS[t]}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Nom du canal" htmlFor={`${uid}-l`}>
          <input id={`${uid}-l`} value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} />
        </FormField>
        <FormField label="Adresse du webhook" htmlFor={`${uid}-a`} hint={`${CHANNEL_ADDRESS_HELP[tool]} ${SECRET_HINT}`}>
          <input id={`${uid}-a`} type="password" autoComplete="off" value={address} onChange={(e) => setAddress(e.target.value)} />
        </FormField>
      </div>
      <ErrorBanner error={error} />
      <div className="connectors-actions">
        <Button variant="primary" disabled={busy || !label.trim() || !address.trim() || !chosen} onClick={() => void submit()}>
          Relier le canal
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </section>
  );
}

function ChannelCard({ c }: { c: ChannelSummary }) {
  const uid = useId();
  const [address, setAddress] = useState('');
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const sends = useQuery(() => call('connectors.channelSends', { id: c.id }), [c.id], (n) => n.some((x) => x.entityKind === 'connector_channel'));
  const { busy, error, run } = useRunner();
  const save = () =>
    run(async () => {
      await call('connectors.channelSetAddress', { id: c.id, address: address.trim() });
      setAddress('');
      setEditing(false);
    });
  const archive = () =>
    run(async () => {
      await call('connectors.channelArchive', { id: c.id, rev: c.rev });
    });
  return (
    <li className="connectors-account" data-channel={c.label}>
      <AccountHead name={c.label} state={<Badge tone={c.ready ? 'success' : 'warning'}>{c.ready ? 'Adresse enregistrée' : 'Adresse à saisir'}</Badge>}>
        {c.ready && !editing && (
          <Button size="sm" onClick={() => setEditing(true)}>
            Remplacer l’adresse
          </Button>
        )}
        {!confirming && (
          <Button size="sm" onClick={() => setConfirming(true)}>
            Retirer…
          </Button>
        )}
      </AccountHead>
      <p className="small">
        {CHANNEL_TOOL_LABELS[c.tool]}, projet « {c.projectName} »{c.host ? ` — ${c.host}` : ''}
      </p>
      {(editing || !c.ready) && (
        <div className="connectors-entry">
          <FormField label="Adresse du webhook" htmlFor={`${uid}-a`} hint={SECRET_HINT}>
            <input id={`${uid}-a`} type="password" autoComplete="off" value={address} onChange={(e) => setAddress(e.target.value)} />
          </FormField>
          <Button disabled={busy || !address.trim()} onClick={() => void save()}>
            Enregistrer dans le coffre
          </Button>
        </div>
      )}
      <ErrorBanner error={error} />
      {c.ready || c.auto ? <AutoNotices c={c} /> : null}
      {confirming && (
        <div className="connectors-actions" role="group" aria-label={`Retirer « ${c.label} »`}>
          <span className="small">L’adresse sera effacée de ce poste. La trace des envois reste.</span>
          <Button variant="danger" size="sm" disabled={busy} onClick={() => void archive()}>
            Retirer le canal
          </Button>
          <Button size="sm" onClick={() => setConfirming(false)}>
            Garder
          </Button>
        </div>
      )}
      {(sends.data ?? []).length > 0 && (
        <details>
          <summary className="small">Derniers envois ({sends.data!.length})</summary>
          <ul className="connectors-lines small">
            {sends.data!.map((s) => (
              <li key={s.id}>
                {formatDateTime(s.at)} — {KINDS[s.kind]}, par {s.by} <Badge tone={OUTCOMES[s.outcome].tone}>{OUTCOMES[s.outcome].label}</Badge>
                {s.error ? ` ${s.error}` : ''}
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

/** Rien n'est affiché sans canal ni création en cours (S4, D-450). */
export function ChannelsPanel({ creating, onCreatingChange }: { creating: boolean; onCreatingChange: (creating: boolean) => void }) {
  const uid = useId();
  const channels = useQuery(() => call('connectors.channels'), [], (n) => n.some((x) => x.entityKind === 'connector_channel' || x.entityKind === 'connector_check' || x.entityKind === 'project'));
  if (!creating && !channels.error && (channels.data ?? []).length === 0) return null;
  return (
    <section className="connectors-region" aria-labelledby={`${uid}-title`}>
      <h2 id={`${uid}-title`}>Canaux de discussion</h2>
      <MoreHelp lead="Envoyez un point d’avancement ou un compte rendu dans un canal, après l’avoir relu. Un canal peut aussi prévenir tout seul, si vous l’activez.">
        <p>Testé sur serveur simulé. Votre service informatique peut devoir autoriser les webhooks. Project OS ne lit jamais le canal.</p>
      </MoreHelp>
      {creating && <NewChannel onDone={() => onCreatingChange(false)} onCancel={() => onCreatingChange(false)} />}
      <ErrorBanner error={channels.error} />
      <ul className="connectors-accounts">
        {(channels.data ?? []).map((c) => (
          <ChannelCard key={`${c.id}-${c.rev}-${c.ready}`} c={c} />
        ))}
      </ul>
    </section>
  );
}
