/**
 * D-588 — canaux de discussion contre un serveur simulé local (aucun canal réel : « testé sur serveur simulé »). Preuve des
 * entrées `canal-*` du catalogue. Vérifie : adresse au coffre seulement, aperçu exact et accord, contenus tirés du projet,
 * mentions neutralisées, refus et issues inconnues dits sans citer l'adresse, trace sans le texte.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { CHANNEL_TOOLS, type ChannelTool } from '../../src/core/connectors/channels/tools';
import type { ChannelContent } from '../../src/core/contracts/api/connectors-canaux';
import { testEnv, type TestEnv } from '../helpers/backend';
import { SECRET, startSimulatedChannels, type SimulatedChannels } from '../helpers/simulated/channel-server';

let sim: SimulatedChannels;
let env: TestEnv;
let app: BackendApp;
let secrets: MemorySecretStore;
let wsDir: string;
let projectId: string;
let clock: string;

beforeAll(async () => {
  sim = await startSimulatedChannels();
});
afterAll(() => sim.close());
beforeEach(async () => {
  sim.received.length = 0;
  sim.from.length = 0;
  sim.next = null;
  clock = '2026-12-24T09:00:00.000Z';
  env = testEnv();
  secrets = new MemorySecretStore();
  app = env.makeApp({ clock: () => new Date(clock), secrets });
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const db = () => app.requireSession().db;
const channel = (tool: ChannelTool = 'slack', project = projectId) => app.call('connectors.channelCreate', { projectId: project, label: `Équipe ${tool}`, tool, address: sim.address(tool) });
async function send(id: string, content: ChannelContent) {
  const preview = await app.call('connectors.channelPreview', { id, content });
  return { preview, sent: await app.call('connectors.channelSend', { id, content, fingerprint: preview.fingerprint, consent: true }) };
}
const TEXT: ChannelContent = { kind: 'text', text: 'Point de midi, salle B.' };
const filesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? filesUnder(p) : [p];
  });

describe('canaux de discussion (D-588)', () => {
  it('point d’avancement d’un projet par étapes : la fin d’étape prévue est citée', async () => {
    const id = (await app.call('projects.create', { name: 'Par étapes', methodKey: 'builtin.phases' })).id;
    const o = await app.call('phases.overview', { projectId: id });
    await app.call('phases.plan', { projectId: id, phaseKey: o.current!, plannedEnd: '2027-01-08', previousPlannedEnd: null });
    const c = await channel('slack', id);
    const { readable } = await app.call('connectors.channelPreview', { id: c.id, content: { kind: 'progress' } });
    expect(readable).toContain('le 08/01/2027');
    expect(readable).toContain(o.milestoneLabel!);
    expect(readable).not.toContain('Aucun jalon à venir');
  });

  it('l’adresse va au coffre du poste, jamais dans la base, le Journal ni une réponse', async () => {
    const c = await channel();
    expect(c).toMatchObject({ ready: true, host: `127.0.0.1:${sim.port}`, tool: 'slack', projectName: 'Refonte intranet' });
    expect(JSON.stringify([c, await app.call('connectors.channels')])).not.toContain(SECRET);
    expect(sim.received).toEqual([]);
    await send(c.id, TEXT);
    expect(secrets.get(`connectors/channel-${c.id}`)).toContain(SECRET);
    const tables = db().all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'");
    for (const t of tables) expect(JSON.stringify(db().all(`SELECT * FROM "${t.name}"`)), t.name).not.toContain(SECRET);
    await app.call('workspace.close');
    for (const f of filesUnder(wsDir)) expect(readFileSync(f).includes(SECRET), f).toBe(false);
  });

  it('chaque outil reçoit exactement le corps montré ; la trace ne garde pas le texte', async () => {
    for (const tool of CHANNEL_TOOLS) {
      const c = await channel(tool);
      const { preview, sent } = await send(c.id, TEXT);
      expect(sim.received.at(-1)!.raw, tool).toBe(preview.body);
      expect(sim.received.at(-1)!.type).toContain('application/json');
      expect(preview.readable).toContain('Point de midi, salle B.');
      expect(sent).toMatchObject({ outcome: 'sent', kind: 'text', error: null });
    }
    // Discord ne confirme une publication qu'avec « wait ».
    expect(sim.received.find((r) => r.url.startsWith('/api/webhooks'))!.url).toContain('wait=true');
    expect(JSON.stringify(db().all('SELECT * FROM connector_channel_sends'))).not.toContain('Point de midi');
    expect(JSON.stringify(db().all("SELECT * FROM events WHERE entity_kind = 'connector_channel'"))).not.toContain('Point de midi');
  });

  it('chaque message a sa liaison : aucune n’est gardée ouverte pour le suivant, qui partirait dans le vide si le service la fermait', async () => {
    const c = await channel();
    for (const text of ['Un', 'Deux', 'Trois']) expect((await send(c.id, { kind: 'text', text })).sent.outcome).toBe('sent');
    expect(new Set(sim.from).size).toBe(3);
  });

  it('rien ne part sans un aperçu à jour ; un accord ne sert qu’une fois', async () => {
    const c = await channel();
    const p = await app.call('connectors.channelPreview', { id: c.id, content: TEXT });
    const go = (content: ChannelContent, fingerprint = p.fingerprint) => app.call('connectors.channelSend', { id: c.id, content, fingerprint, consent: true });
    await expect(go({ kind: 'text', text: 'Autre texte' })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(go(TEXT, 'inventée')).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(sim.received).toEqual([]);
    // Double clic : un seul envoi.
    const both = await Promise.allSettled([go(TEXT), go(TEXT)]);
    expect(both.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    await expect(go(TEXT)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(sim.received).toHaveLength(1);
    // Adresse remplacée : l'ancien aperçu ne vaut plus.
    const q = await app.call('connectors.channelPreview', { id: c.id, content: { kind: 'text', text: 'Deuxième' } });
    await app.call('connectors.channelSetAddress', { id: c.id, address: sim.address('slack') });
    await expect(go({ kind: 'text', text: 'Deuxième' }, q.fingerprint)).rejects.toMatchObject({ code: 'CONFLICT' });
    // Aperçu trop ancien.
    const old = await app.call('connectors.channelPreview', { id: c.id, content: { kind: 'text', text: 'Troisième' } });
    clock = '2026-12-24T09:30:00.000Z';
    await expect(go({ kind: 'text', text: 'Troisième' }, old.fingerprint)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(sim.received).toHaveLength(1);
  });

  it('un élément modifié après l’aperçu n’est pas envoyé', async () => {
    const c = await channel();
    const item = await app.call('items.create', { projectId, typeKey: 'action', title: 'Relancer le prestataire' });
    const content: ChannelContent = { kind: 'item', itemId: item.id };
    const p = await app.call('connectors.channelPreview', { id: c.id, content });
    await app.call('items.update', { id: item.id, rev: item.rev, title: 'Relancer le fournisseur' });
    await expect(app.call('connectors.channelSend', { id: c.id, content, fingerprint: p.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(sim.received).toEqual([]);
    expect((await send(c.id, content)).preview.readable).toContain('Relancer le fournisseur');
  });

  it('un titre d’action ne notifie jamais tout un canal, ni ne cache l’adresse d’un lien', async () => {
    const title = '@channel @everyone <!everyone> <users/all> <@123> [ici](https://piege.test) {{DATE(2026)}}';
    const item = await app.call('items.create', { projectId, typeKey: 'action', title });
    for (const tool of CHANNEL_TOOLS) {
      const c = await channel(tool);
      const { preview } = await send(c.id, { kind: 'item', itemId: item.id });
      const texts: string[] = [];
      JSON.stringify(sim.received.at(-1)!.body, (_k, v: unknown) => (typeof v === 'string' && texts.push(v), v));
      for (const forbidden of ['@channel', '@everyone', '<!everyone>', '<users/all>', '<@123>', '](', '{{DATE'])
        for (const t of [...texts, preview.readable]) expect(t.includes(forbidden), `${tool} : ${forbidden} dans ${t}`).toBe(false);
    }
    expect(sim.received.find((r) => r.url.startsWith('/api/webhooks'))!.body).toMatchObject({ allowed_mentions: { parse: [] } });
  });

  it('point d’avancement et compte rendu publié viennent du projet, sans les notes de séance', async () => {
    const c = await channel('teams');
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Livrer la maquette', fields: { echeance: '2026-12-01' } });
    const progress = (await send(c.id, { kind: 'progress' })).preview.readable;
    expect(progress).toContain('Point d’avancement — Refonte intranet');
    expect(progress).toMatch(/En retard \(1\)\n• .*Livrer la maquette/);
    expect(progress).toContain('Prochains jalons');
    // D-620 : le retard suit le choix de la personne.
    expect(progress).toContain('17 jours de travail de retard');
    await app.call('ui.setPreferences', { scope: 'late', data: { format: 'project-os/ui-late', version: 1, unit: 'calendar' } });
    expect((await app.call('connectors.channelPreview', { id: c.id, content: { kind: 'progress' } })).readable).toContain('23 jours de retard');

    const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-12-20' })).meeting.id;
    const content: ChannelContent = { kind: 'minutes', meetingId, version: 1 };
    await expect(app.call('connectors.channelPreview', { id: c.id, content })).rejects.toThrow(/n’est pas publiée/);
    await app.call('meetings.updateNotes', { meetingId, generalNotes: 'Remarque confidentielle de séance' });
    await app.call('meetings.generateMinutes', { meetingId });
    await app.call('meetings.publishMinutes', { meetingId });
    const minutes = (await send(c.id, content)).preview.readable;
    expect(minutes).toContain('Compte rendu — Comité');
    expect(minutes).not.toContain('Remarque confidentielle');
    expect(await app.call('connectors.channelSends', { id: c.id })).toMatchObject([{ kind: 'minutes', itemId: meetingId }, { kind: 'progress', itemId: null }]);
  });

  it('la date d’un élément porte le nom de son champ ; « Échéance » reste celui d’une échéance', async () => {
    const c = await channel();
    const dated = async (typeKey: string, fields: Record<string, string>) => {
      const item = await app.call('items.create', { projectId, typeKey, title: 'Essai', fields });
      return (await app.call('connectors.channelPreview', { id: c.id, content: { kind: 'item', itemId: item.id } })).readable;
    };
    expect(await dated('action', { echeance: '2026-12-30' })).toContain('• Échéance : 30/12/2026');
    for (const [typeKey, field, line] of [
      ['decision', 'date_decision', '• Date de décision : 16/12/2026'],
      ['mise_en_production', 'debut', '• Date de bascule : 16/12/2026'],
    ] as const) {
      const text = await dated(typeKey, { [field]: '2026-12-16' });
      expect(text).toContain(line);
      expect(text).not.toContain('Échéance');
    }
  });

  it('une réunion part avec sa date, ses heures et son lieu, tels que montrés dans chaque outil', async () => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const meeting = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-12-26', hours: { start: '14:00', end: '15:30', timeZone: zone }, fields: { lieu: 'Salle B @channel' } })).meeting;
    const content: ChannelContent = { kind: 'item', itemId: meeting.id };
    for (const tool of CHANNEL_TOOLS) {
      const c = await channel(tool);
      const { preview } = await send(c.id, content);
      expect(preview.readable, tool).toContain('• Date : 26/12/2026, 14 h 00 – 15 h 30\n• Lieu : Salle B @\u200bchannel');
      expect(preview.readable).not.toContain('Échéance');
      expect(sim.received.at(-1)!.raw, tool).toBe(preview.body);
      expect(sim.received.at(-1)!.raw).toContain('14 h 00 – 15 h 30');
      expect(sim.received.at(-1)!.raw).not.toContain('@channel');
    }
    // Horaire changé après l'aperçu : rien ne part. Fuseau autre que celui du poste : nommé. Sans heures : la date seule.
    const c = await channel();
    const p = await app.call('connectors.channelPreview', { id: c.id, content });
    const before = sim.received.length;
    await app.call('meetings.setAccess', { meetingId: meeting.id, hours: { start: '16:00', end: '17:00', timeZone: 'Etc/GMT-5' } });
    await expect(app.call('connectors.channelSend', { id: c.id, content, fingerprint: p.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(sim.received).toHaveLength(before);
    expect((await app.call('connectors.channelPreview', { id: c.id, content })).readable).toContain('• Date : 26/12/2026, 16 h 00 – 17 h 00 (fuseau Etc/GMT-5)\n');
    await app.call('meetings.setAccess', { meetingId: meeting.id, hours: null });
    expect((await app.call('connectors.channelPreview', { id: c.id, content })).readable).toContain('• Date : 26/12/2026\n');
  });

  it('un canal n’envoie que ce qui vient de son projet', async () => {
    const c = await channel();
    const other = (await app.call('projects.create', { name: 'Autre projet', methodKey: 'builtin.simple' })).id;
    const item = await app.call('items.create', { projectId: other, typeKey: 'action', title: 'Secret de l’autre projet' });
    await expect(app.call('connectors.channelPreview', { id: c.id, content: { kind: 'item', itemId: item.id } })).rejects.toThrow(/n’appartient pas au projet/);
    await expect(app.call('connectors.channelPreview', { id: c.id, content: { kind: 'item', itemId: 'inconnu' } })).rejects.toThrow(/n’appartient pas au projet/);
  });

  it('refus, redirection et coupure : dits en clair, sans l’adresse ; une coupure ne se rejoue pas', async () => {
    const c = await channel();
    const fails = async (next: SimulatedChannels['next'], text: string) => {
      const content: ChannelContent = { kind: 'text', text };
      const p = await app.call('connectors.channelPreview', { id: c.id, content });
      sim.next = next;
      const go = () => app.call('connectors.channelSend', { id: c.id, content, fingerprint: p.fingerprint, consent: true });
      const e = await go().then(() => null, (x: Error) => x);
      expect(e).not.toBeNull();
      expect(e!.message).not.toContain(SECRET);
      return { message: e!.message, go };
    };
    expect((await fails({ status: 403, body: `action_prohibited` }, 'a')).message).toMatch(/interdite par un administrateur \(403\)/);
    expect((await fails({ status: 404, body: `inconnu ${SECRET}` }, 'b')).message).toMatch(/webhook introuvable/);
    expect((await fails({ status: 429 }, 'c')).message).toMatch(/réessayez dans une minute/);
    const before = sim.received.length;
    expect((await fails({ status: 302, headers: { location: sim.address('mattermost') } }, 'd')).message).toMatch(/jamais suivie/);
    expect(sim.received).toHaveLength(before + 1);
    const cut = await fails('cut', 'e');
    expect(cut.message).toMatch(/Issue inconnue/);
    const n = sim.received.length;
    await expect(cut.go()).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(sim.received).toHaveLength(n);
    expect((await app.call('connectors.channelSends', { id: c.id })).map((s) => s.outcome).sort()).toEqual(['failed', 'failed', 'failed', 'failed', 'unknown']);

    // Refus dit dans une réponse 200.
    const teams = await channel('teams');
    const p = await app.call('connectors.channelPreview', { id: teams.id, content: TEXT });
    sim.next = { status: 200, body: 'Webhook message delivery failed with error: Microsoft Teams endpoint returned HTTP error 429 with ContextId …' };
    await expect(app.call('connectors.channelSend', { id: teams.id, content: TEXT, fingerprint: p.fingerprint, consent: true })).rejects.toThrow(/trop de messages/);
  });

  it('canal retiré : adresse effacée du coffre, trace gardée, plus aucun envoi', async () => {
    const c = await channel();
    await send(c.id, TEXT);
    const a = await app.call('connectors.channelArchive', { id: c.id, rev: c.rev });
    expect(a).toMatchObject({ ready: false, host: null });
    expect(await app.call('connectors.channels', { projectId })).toEqual([]);
    expect(await app.call('connectors.channelSends', { id: c.id })).toHaveLength(1);
    await expect(app.call('connectors.channelPreview', { id: c.id, content: TEXT })).rejects.toThrow(/retiré/);
    expect(secrets.get(`connectors/channel-${c.id}`)).toBeNull();
  });

  it('adresse refusée : rien n’est créé, et le refus ne la cite pas', async () => {
    const refused = (tool: ChannelTool, address: string) => app.call('connectors.channelCreate', { projectId, label: 'X', tool, address }).then(() => '', (e: Error) => e.message);
    expect(await refused('teams', `https://exemple.webhook.office.com/webhookb2/${SECRET}`)).toMatch(/ancien connecteur Teams/);
    expect(await refused('slack', `http://hooks.slack.com/services/T/B/${SECRET}`)).toMatch(/https/);
    const m = await refused('slack', `https://piege.test/services/T/B/${SECRET}`);
    expect(m).toContain('hooks.slack.com');
    expect(m).not.toContain(SECRET);
    expect(await app.call('connectors.channels')).toEqual([]);
  });

  it('élément supprimé définitivement : la trace de ses envois part avec lui', async () => {
    const c = await channel();
    const item = await app.call('items.create', { projectId, typeKey: 'action', title: 'À effacer' });
    await send(c.id, { kind: 'item', itemId: item.id });
    await send(c.id, TEXT);
    expect(() => db().run('DELETE FROM connector_channel_sends')).toThrow(/IMMUTABLE/);
    await app.call('items.delete', { id: item.id, rev: item.rev });
    await app.call('trash.purge', { projectId, targets: [{ kind: 'item', id: item.id }] });
    expect((await app.call('connectors.channelSends', { id: c.id })).map((s) => s.kind)).toEqual(['text']);
  });
});
