/** Points d'accès des canaux de discussion (D-588) : compte rendu publié d'une réunion, fiche d'un élément. */
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { ChannelSend, useReadyChannels } from '../../../components/channel-send/ChannelSend';
import type { ItemFieldMarks, MeetingPanel, MeetingPanelContext } from '../../types';

function MeetingChannelPanel({ ctx }: { ctx: MeetingPanelContext }) {
  const projectId = ctx.project.project.id;
  const ready = useReadyChannels(projectId).length > 0;
  const meeting = useQuery(() => (ready ? call('meetings.get', { meetingId: ctx.meetingId }) : Promise.resolve(null)), [ctx.meetingId, ready], (n) => n.some((x) => x.entityKind === 'meeting' || x.entityId === ctx.meetingId));
  const versions = [...(meeting.data?.minutesVersions ?? [])].sort((a, b) => b.version - a.version);
  if (!ready || versions.length === 0) return null;
  return (
    <section className="card" aria-label="Compte rendu dans un canal" data-channel-minutes>
      <h3>Compte rendu dans un canal</h3>
      <p className="small">Le compte rendu publié peut aller dans un canal du projet : résumé, décisions et actions.</p>
      <ChannelSend projectId={projectId} choices={versions.map((v) => ({ key: v.id, label: `Compte rendu, version ${v.version}`, content: { kind: 'minutes', meetingId: ctx.meetingId, version: v.version, minutesId: v.id } }))} />
    </section>
  );
}

export const channelMeetingPanels: MeetingPanel[] = [{ key: 'connectors-channels', order: 36, render: (ctx) => <MeetingChannelPanel ctx={ctx} /> }];

export const channelItemMarks: ItemFieldMarks[] = [
  {
    key: 'connectors-channels',
    order: 90,
    render: (ctx) => <ChannelSend projectId={ctx.projectId} choices={[{ key: 'item', label: 'Cet élément', content: { kind: 'item', itemId: ctx.item.id } }]} disabledReason={ctx.dirty ? 'Enregistrez d’abord la fiche.' : undefined} />,
  },
];
