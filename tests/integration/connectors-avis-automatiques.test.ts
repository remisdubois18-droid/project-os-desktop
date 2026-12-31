/**
 * D-1350, D-1351 — avis automatiques d'un canal contre un serveur simulé local : coupés d'office, accord sur un exemple, messages groupés,
 * jamais deux fois, arrêt et reprise. Aucun outil réel.
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { AUTO_TIMES, type ChannelAutoService } from '../../src/backend/modules/connectors/channels/auto';
import type { AutoSpec } from '../../src/core/connectors/channels/auto';
import { CHANNEL_TOOLS, type ChannelTool } from '../../src/core/connectors/channels/tools';
import { testEnv, type TestEnv } from '../helpers/backend';
import { SECRET, startSimulatedChannels, type SimulatedChannels } from '../helpers/simulated/channel-server';

let sim: SimulatedChannels;
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let clock: number;

beforeAll(async () => {
  sim = await startSimulatedChannels();
});
afterAll(() => sim.close());
beforeEach(async () => {
  Object.assign(sim, { next: null, delayMs: 0 });
  sim.received.length = 0;
  clock = Date.parse('2026-12-30T09:00:00.000Z');
  env = testEnv();
  app = env.makeApp({ clock: () => new Date(clock), secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const SPEC: AutoSpec = { types: ['action'], events: ['created', 'state', 'date', 'assignee'] };
const db = () => app.requireSession().db;
const later = (ms: number) => void (clock += ms);
const channel = (tool: ChannelTool = 'slack') => app.call('connectors.channelCreate', { projectId, label: `Équipe ${tool}`, tool, address: sim.address(tool) });
async function start(id: string, spec: AutoSpec = SPEC) {
  const preview = await app.call('connectors.channelAutoPreview', { id, spec });
  return app.call('connectors.channelAutoStart', { id, spec, fingerprint: preview.fingerprint, consent: true });
}
const runDue = () => app.requireSession().service<ChannelAutoService>('connectors.channels.auto', () => { throw new Error('jamais appelé'); }).runDue();
/** Assez de calme pour que tout parte. */
const settle = async () => {
  later(AUTO_TIMES.quietMs);
  await runDue();
};
const auto = async (id: string) => (await app.call('connectors.channels')).find((c) => c.id === id)!.auto;
const create = (title: string, fields: Record<string, unknown> = {}, typeKey = 'action') => app.call('items.create', { projectId, typeKey, title, fields } as never);
const text = (n = -1) => JSON.stringify(sim.received.at(n)!.body);
/** Champ d'échéance et premier passage possible du type « action » de la méthode simple. */
async function action() {
  const def = (await app.call('projects.get', { id: projectId })).method.definition;
  const type = def.objectTypes.find((t) => t.key === 'action')!;
  const flow = def.workflows.find((w) => w.key === type.workflow)!;
  return { due: type.roles!.due!, who: type.roles!.assignee!, states: flow.states };
}

describe('avis automatiques (D-1350)', () => {
  it('coupés d’office : rien n’est noté ni envoyé tant que la personne ne les a pas activés', async () => {
    const c = await channel();
    expect(c.auto).toBeNull();
    await create('Relancer le prestataire');
    expect(db().all('SELECT * FROM connector_channel_waiting')).toEqual([]);
    const p = await app.call('connectors.channelAutoPreview', { id: c.id, spec: SPEC });
    expect(p).toMatchObject({ host: `127.0.0.1:${sim.port}`, tool: 'slack' });
    expect(p.information.join(' ')).toMatch(/nom du projet.*titre.*statut.*échéance.*responsable/);
    expect(p.readable).toContain('Élément d’exemple');
    expect(await auto(c.id)).toBeNull();
    expect(sim.received).toEqual([]);
  });

  it('l’accord vaut pour ce réglage et cette adresse, rien d’autre', async () => {
    const c = await channel();
    const p = await app.call('connectors.channelAutoPreview', { id: c.id, spec: SPEC });
    const go = (spec: AutoSpec) => app.call('connectors.channelAutoStart', { id: c.id, spec, fingerprint: p.fingerprint, consent: true });
    await expect(go({ ...SPEC, types: ['action', 'decision'] })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('connectors.channelAutoPreview', { id: c.id, spec: { ...SPEC, types: ['inconnu'] } })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('connectors.channelAutoPreview', { id: c.id, spec: { types: [], events: ['state'] } })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await go(SPEC)).auto).toMatchObject({ active: true, mine: true, stopped: null, waiting: 0 });
    await create('Une action');
    expect((await auto(c.id))!.waiting).toBe(1);
    await app.call('connectors.channelSetAddress', { id: c.id, address: sim.address('slack') });
    expect(await auto(c.id)).toMatchObject({ active: false, waiting: 0, stopped: expect.stringContaining('adresse') });
    await expect(go(SPEC)).rejects.toMatchObject({ code: 'CONFLICT' });
    await settle();
    expect(sim.received).toEqual([]);
  });

  it('plusieurs gestes tiennent en un message, une ligne par élément, une seule fois', async () => {
    const c = await channel();
    const { due, who } = await action();
    const old = await create('Relancer le prestataire', { [due]: '2027-01-10' });
    await start(c.id);
    const one = await app.call('items.update', { id: old.id, rev: old.rev, fields: { [due]: '2027-01-12' } });
    later(60_000);
    await app.call('items.update', { id: old.id, rev: one.rev, fields: { [due]: '2027-01-15', [who]: 'Camille Martin' } });
    await create('Commander le matériel');
    await create('Une décision', {}, 'decision');
    await runDue();
    expect(sim.received).toEqual([]);
    await settle();
    expect(sim.received).toHaveLength(1);
    expect(text()).toContain('10/01/2027 → 15/01/2027');
    expect(text()).toContain('vide → Camille Martin');
    expect(text()).not.toContain('12/01/2027');
    expect(text()).toContain('Commander le matériel');
    expect(text()).not.toContain('Une décision');
    expect((await auto(c.id))!.waiting).toBe(0);
    await settle();
    expect(sim.received).toHaveLength(1);
    expect(await app.call('connectors.channelSends', { id: c.id })).toMatchObject([{ kind: 'auto', outcome: 'sent', itemId: null }]);
    expect(JSON.stringify([db().all('SELECT * FROM connector_channel_sends'), db().all("SELECT * FROM events WHERE entity_kind = 'connector_channel'")])).not.toContain('Commander');
    expect(JSON.stringify([db().all('SELECT * FROM connector_channel_autos'), await app.call('connectors.channels')])).not.toContain(SECRET);
  });

  it('des gestes sans fin n’attendent pas plus que le délai prévu', async () => {
    const c = await channel();
    await start(c.id);
    for (let i = 0; i < 11; i++) {
      await create(`Action ${i}`);
      later(60_000);
      await runDue();
    }
    expect(sim.received).toHaveLength(1);
  });

  it('un changement annulé avant l’envoi ne dit rien ; annulé après, il est dit', async () => {
    const c = await channel();
    const { due } = await action();
    const item = await create('Relancer', { [due]: '2027-01-10' });
    await start(c.id, { types: ['action'], events: ['date'] });
    const moved = await app.call('items.update', { id: item.id, rev: item.rev, fields: { [due]: '2027-01-20' } });
    let back = await app.call('items.update', { id: item.id, rev: moved.rev, fields: { [due]: '2027-01-10' } });
    await settle();
    expect(sim.received).toEqual([]);
    expect((await auto(c.id))!.waiting).toBe(0);
    back = await app.call('items.update', { id: item.id, rev: back.rev, fields: { [due]: '2027-01-20' } });
    await settle();
    await app.call('items.update', { id: item.id, rev: back.rev, fields: { [due]: '2027-01-10' } });
    await settle();
    expect(sim.received).toHaveLength(2);
    expect(text()).toContain('20/01/2027 → 10/01/2027');
  });

  it('un titre, un changement non choisi ou un élément supprimé ne partent pas ; le responsable non plus s’il n’est pas choisi', async () => {
    const c = await channel();
    const { who, states } = await action();
    const item = await create('Relancer', { [who]: 'Camille Martin' });
    await start(c.id, { types: ['action'], events: ['state'] });
    const renamed = await app.call('items.update', { id: item.id, rev: item.rev, title: 'Relancer encore', fields: { [who]: 'Alex Petit' } });
    expect((await auto(c.id))!.waiting).toBe(0);
    const moved = await app.call('items.transition', { id: item.id, rev: renamed.rev, to: states[1]!.key });
    await settle();
    expect(text()).toContain(`${states[0]!.label} → ${states[1]!.label}`);
    expect(text()).not.toMatch(/Alex Petit|Camille Martin/);
    await app.call('connectors.channelAutoStop', { id: c.id });
    await start(c.id, SPEC);
    const gone = await create('Ne partira pas');
    await app.call('items.delete', { id: gone.id, rev: gone.rev } as never);
    await settle();
    expect(sim.received).toHaveLength(1);
    expect(moved.state).toBe(states[1]!.key);
  });

  it('outil injoignable ou débordé : repris plus tard, sans rien perdre ni répéter', async () => {
    const c = await channel();
    await start(c.id);
    await create('Première');
    sim.next = { status: 429 };
    await settle();
    expect(await auto(c.id)).toMatchObject({ active: true, waiting: 1, problem: { text: expect.stringContaining('trop de messages'), again: true } });
    await create('Deuxième');
    await settle(); // avant l'heure du nouvel essai
    expect(sim.received).toHaveLength(1);
    sim.next = { status: 429 };
    later(AUTO_TIMES.retryMs[0]!);
    await runDue();
    later(AUTO_TIMES.retryMs[1]!);
    await runDue();
    expect(sim.received).toHaveLength(3);
    expect(text()).toContain('Première');
    expect(text()).toContain('Deuxième');
    expect(await auto(c.id)).toMatchObject({ waiting: 0, problem: null });
    // D'une suite d'échecs, une seule trace.
    expect((await app.call('connectors.channelSends', { id: c.id })).map((x) => x.outcome).sort()).toEqual(['failed', 'sent']);
  });

  it('refus de l’outil : les avis s’arrêtent, la personne est prévenue, l’adresse n’est jamais citée', async () => {
    const c = await channel();
    await start(c.id);
    await create('Première');
    sim.next = { status: 404, body: SECRET };
    await settle();
    const a = await auto(c.id);
    expect(a).toMatchObject({ active: false, waiting: 0, stopped: expect.stringMatching(/introuvable.*n’a pas été annoncé/) });
    expect(JSON.stringify(a)).not.toContain(SECRET);
    await create('Deuxième');
    await settle();
    expect(sim.received).toHaveLength(1);
    expect((await app.call('connectors.health')).find((h) => h.id === c.id)!.state).toBe('failed');
    expect((await app.call('connectors.channelAutoStop', { id: c.id })).auto).toMatchObject({ active: false, stopped: null });
  });

  it('liaison coupée après l’envoi : jamais rejoué ; un geste fait pendant l’envoi part au suivant', async () => {
    const c = await channel();
    await start(c.id);
    const { due } = await action();
    const item = await create('Première');
    later(AUTO_TIMES.quietMs);
    Object.assign(sim, { next: 'cut', delayMs: 80 });
    const running = runDue();
    await expect.poll(() => sim.received.length).toBe(1);
    await app.call('items.update', { id: item.id, rev: item.rev, fields: { [due]: '2027-02-01' } });
    await expect(app.call('connectors.channelAutoFlush', { id: c.id })).rejects.toMatchObject({ code: 'CONFLICT' });
    await running;
    sim.delayMs = 0;
    expect((await auto(c.id))!.waiting).toBe(1);
    await settle();
    expect(sim.received).toHaveLength(2);
    expect(text()).toContain('vide → 01/02/2027');
    expect(text()).not.toContain('créé');
    expect((await app.call('connectors.channelSends', { id: c.id })).map((x) => x.outcome).sort()).toEqual(['sent', 'unknown']);
  });

  it('arrêtés, retirés ou en copie ailleurs : plus rien ne part', async () => {
    const c = await channel();
    await start(c.id);
    await create('Première');
    await app.call('connectors.channelAutoStop', { id: c.id });
    await settle();
    await start(c.id);
    db().run("UPDATE connector_channel_autos SET place = 'autre dossier'"); // espace copié ailleurs
    await create('Deuxième');
    expect(await auto(c.id)).toMatchObject({ active: false, stopped: expect.stringContaining('copie') });
    await expect(app.call('connectors.channelAutoFlush', { id: c.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    await start(c.id);
    await create('Troisième');
    const now = (await app.call('connectors.channels'))[0]!;
    await app.call('connectors.channelArchive', { id: c.id, rev: now.rev });
    await settle();
    expect(sim.received).toEqual([]);
    expect(db().all('SELECT * FROM connector_channel_waiting')).toEqual([]);
  });

  it('un essai d’automatisme n’annonce rien ; ce que fait un vrai automatisme, si', async () => {
    const c = await channel();
    const { due } = await action();
    await start(c.id, { types: ['action'], events: ['date'] });
    const spec = { typeKey: 'action', when: { kind: 'created' as const }, only: [], then: [{ kind: 'date' as const, field: due, days: 5 }] };
    await app.call('flow.save', { projectId, name: 'Échéance', spec });
    await app.call('flow.preview', { projectId, spec });
    expect((await auto(c.id))!.waiting).toBe(0);
    await create('Relancer');
    expect((await auto(c.id))!.waiting).toBe(1);
  });

  it('effacer un élément efface ce qui l’attendait', async () => {
    const c = await channel();
    await start(c.id);
    const item = await create('À effacer');
    const { purgeConnectorItems } = await import('../../src/backend/modules/connectors/purge');
    app.requireSession().tx(() => purgeConnectorItems(app.requireSession(), [item.id]));
    expect((await auto(c.id))!.waiting).toBe(0);
  });

  it('chaque outil reçoit une forme qu’il accepte ; « autre outil » reçoit les changements en données, mentions coupées (D-1351)', async () => {
    for (const tool of CHANNEL_TOOLS) await start((await channel(tool)).id);
    await create('@everyone Relancer');
    await settle();
    expect(sim.received).toHaveLength(CHANNEL_TOOLS.length);
    for (const r of sim.received) expect(r.raw).not.toContain('@everyone');
    const own = sim.received.find((r) => r.url.startsWith('/webhook/'))!.body as { format: number; changes: { ref: string; created: boolean }[]; text: string };
    expect(own).toMatchObject({ source: 'project-os', format: 1, changes: [{ created: true, type: expect.any(String) }] });
    expect(own.text).toContain(own.changes[0]!.ref);
  });

  it('une longue liste part en plusieurs messages : chaque élément est écrit, une seule fois, dans tous les outils', async () => {
    for (const tool of ['webhook', 'slack', 'discord'] as const) {
      const c = await channel(tool);
      await start(c.id);
      const refs: string[] = [];
      for (let i = 0; i < 45; i++) refs.push((await create(`Action ${'au titre assez long pour remplir un message '.repeat(3)} ${i}`)).ref);
      sim.received.length = 0;
      await app.call('connectors.channelAutoFlush', { id: c.id });
      const all = sim.received.map((r) => r.raw).join('\n');
      for (const ref of refs) expect(all.match(new RegExp(`${ref} — `, 'g'))?.length, `${tool} ${ref}`).toBe(tool === 'webhook' ? 2 : 1);
      expect((await auto(c.id))!.waiting).toBe(0);
      await app.call('connectors.channelAutoStop', { id: c.id });
    }
  });

  it('une base revenue en arrière (sauvegarde restaurée) ne redit rien et n’a plus d’accord', async () => {
    const c = await channel();
    await start(c.id);
    await create('Première');
    const old = ['connector_channel_autos', 'connector_channel_waiting'].map((t) => [t, db().all<Record<string, string | number | null>>(`SELECT * FROM ${t}`)] as const);
    const back = () => {
      for (const [t, rows] of old) {
        db().run(`DELETE FROM ${t}`);
        for (const r of rows) db().run(`INSERT INTO ${t} (${Object.keys(r).join(', ')}) VALUES (${Object.keys(r).map(() => '?').join(', ')})`, ...Object.values(r));
      }
    };
    await settle();
    expect(sim.received).toHaveLength(1);
    back();
    expect(await auto(c.id)).toMatchObject({ active: false, stopped: expect.stringContaining('sauvegarde') });
    await settle();
    expect(sim.received).toHaveLength(1);
    expect(db().get('SELECT active FROM connector_channel_autos')).toEqual({ active: 0 });
    // Accord retiré après la sauvegarde : il ne revient pas.
    await start(c.id);
    old[0]![1].splice(0, 1, ...db().all<Record<string, string | number | null>>('SELECT * FROM connector_channel_autos'));
    await app.call('connectors.channelAutoStop', { id: c.id });
    back();
    await settle();
    expect(sim.received).toHaveLength(1);
  });

  it('seuls les gestes de la personne sont annoncés ; un renommage de personne n’est pas un changement de responsable', async () => {
    const c = await channel();
    const { due, who } = await action();
    const item = await create('Relancer', { [who]: 'Camille Martin' });
    await start(c.id);
    await app.call('items.update', { id: item.id, rev: item.rev, fields: { [due]: '2027-01-12' } });
    // Comme une synchronisation : écrit sans geste.
    db().run("UPDATE items SET fields = json_set(fields, '$.' || ?, 'Alex Petit') WHERE id = ?", who, item.id);
    await settle();
    expect(text()).toContain('12/01/2027');
    expect(text()).not.toMatch(/Alex Petit|Camille/);
  });

  it('l’exemple vaut quel que soit l’ordre des types, et montre chaque information choisie', async () => {
    const c = await channel();
    for (const types of [['reunion', 'action'], ['action', 'reunion']]) {
      const known = (await app.call('projects.get', { id: projectId })).method.definition.objectTypes.map((t) => t.key);
      const meeting = known.find((k) => /meeting|reunion/.test(k))!;
      const p = await app.call('connectors.channelAutoPreview', { id: c.id, spec: { types: types.map((t) => (t === 'reunion' ? meeting : t)), events: ['assignee', 'state'] } });
      expect(p.readable).toContain('Camille Exemple');
      expect(p.readable).toContain('Statut');
    }
  });

  /** Un essai après l'autre, chacun à son heure, tant que l'outil répond ainsi ; rend le nombre de messages reçus. */
  const outage = async (id: string, status: number, turns: number) => {
    const before = sim.received.length;
    for (let i = 0; i < turns; i++) {
      sim.next = { status };
      later(Math.max(...AUTO_TIMES.retryMs));
      await runDue();
      sim.next = null;
      if ((await auto(id))!.waiting === 0) break;
    }
    return sim.received.length - before;
  };

  it('outil indisponible (503) ou trop lent (408) : trois nouveaux essais au plus, puis compté jusqu’à « J’ai vu » (D-1488)', async () => {
    const c = await channel();
    await start(c.id);
    // Panne courte : rien n'est perdu.
    await create('Première');
    sim.next = { status: 503 };
    await settle();
    expect(await auto(c.id)).toMatchObject({ waiting: 1, unsure: 0, problem: { text: expect.stringContaining('(503)'), again: true } });
    later(AUTO_TIMES.retryMs[0]!);
    await runDue();
    expect(text()).toContain('Première');
    expect(await auto(c.id)).toMatchObject({ waiting: 0, unsure: 0, problem: null });

    // Panne longue : le même message ne part pas toute la journée.
    for (const [status, unsure] of [[503, 2], [408, 4]] as const) {
      await create(`Panne ${status} a`);
      await create(`Panne ${status} b`);
      expect(await outage(c.id, status, 30)).toBe(4);
      expect(await auto(c.id)).toMatchObject({ active: true, waiting: 0, unsure });
      // L'envoi suivant réussit, le compte reste.
      await create(`Après ${status}`);
      await settle();
      expect(text()).toContain(`Après ${status}`);
      expect(text()).not.toContain('Panne');
      expect(await auto(c.id)).toMatchObject({ waiting: 0, unsure, problem: null });
    }
    expect((await app.call('connectors.channelSends', { id: c.id })).filter((x) => x.outcome === 'unknown')).toHaveLength(9);
    expect(await app.call('connectors.healthSeen', { family: 'channel', id: c.id })).toEqual({ seen: true });
    expect((await auto(c.id))!.unsure).toBe(0);
    expect(await app.call('connectors.healthSeen', { family: 'channel', id: c.id })).toEqual({ seen: false });
  });

  it.each([
    ['arrêt des avis', (id: string) => app.call('connectors.channelAutoStop', { id })],
    ['autre adresse', (id: string) => app.call('connectors.channelSetAddress', { id, address: sim.address('slack') })],
    ['geste annulé ou élément supprimé', async (_: string, item: string) => app.call('items.delete', { id: item, rev: (await app.call('items.get', { id: item })).rev })],
    ['adresse refusée ensuite', async () => void (sim.next = { status: 404 })],
  ] as [string, (id: string, item: string) => Promise<unknown>][])('un essai peut-être publié puis abandonné est compté : %s', async (_, end) => {
    const c = await channel();
    await start(c.id);
    const item = await create('Première');
    sim.next = { status: 503 };
    await settle();
    sim.next = null;
    expect(await auto(c.id)).toMatchObject({ waiting: 1, unsure: 0 });
    await end(c.id, item.id);
    later(Math.max(...AUTO_TIMES.retryMs));
    await runDue();
    const after = (await auto(c.id))!;
    expect(after).toMatchObject({ waiting: 0, unsure: 1, problem: null });
    // Rien n'affirme que cet élément n'a pas été annoncé.
    expect(after.stopped ?? '').not.toContain('n’a pas été annoncé');
  });

  it('un outil injoignable longtemps ne mange pas les essais permis après un 503', async () => {
    const c = await channel();
    await start(c.id);
    await create('Première');
    expect(await outage(c.id, 429, 6)).toBe(6);
    expect(await outage(c.id, 503, 30)).toBe(4);
    expect(await auto(c.id)).toMatchObject({ waiting: 0, unsure: 1 });
  });

  it('502, coupure ou « Autre outil » : jamais rejoué, et compté (D-1488)', async () => {
    const c = await channel();
    await start(c.id);
    await create('Première');
    expect(await outage(c.id, 502, 5)).toBe(1);
    expect((await auto(c.id))!.unsure).toBe(1);
    await create('Deuxième');
    sim.next = 'cut';
    await settle();
    // Arrêter les avis n'efface pas ce qui reste à vérifier.
    expect((await app.call('connectors.channelAutoStop', { id: c.id })).auto).toMatchObject({ active: false, unsure: 2 });

    const other = await channel('webhook');
    await start(other.id);
    for (const [n, status] of [503, 408].entries()) {
      await create(`Panne ${status}`);
      expect(await outage(other.id, status, 5)).toBe(1);
      expect((await auto(other.id))!.unsure).toBe(n + 1);
    }
  });

  it('issue inconnue et redirection d’un autre outil : dites, jamais rejouées', async () => {
    const c = await channel('webhook');
    await start(c.id);
    await create('Première');
    sim.next = { status: 302, headers: { location: 'https://exemple.test' } };
    await settle();
    expect(await auto(c.id)).toMatchObject({ active: true, waiting: 0, problem: { text: expect.stringContaining('redirection'), again: false } });
    await settle();
    expect(sim.received).toHaveLength(1);
  });
});
