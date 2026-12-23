/**
 * Accord d'un envoi (chantier `accord-envoi`, suite de l'audit du 21/12/2026) : l'aperçu reste valable dix minutes, et un
 * accord ne sert jamais deux fois. Trois envois : messagerie du projet (SMTP), courriel et invitation Microsoft 365, dépôt
 * d'un document dans Microsoft 365. Serveurs simulés locaux, horloge fixée par l'essai.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { startSimulatedM365, type SimulatedM365 } from '../fixtures/conn-m365/simulated-m365';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedMail, type SimulatedMail } from '../helpers/simulated/mail-server';

let graph: SimulatedM365;
let smtp: SimulatedMail;
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let wsDir: string;
let clockAt: string;
let secrets: MemorySecretStore;
/** Heure rendue à la place de `clockAt`, si elle vaut : horloge corrigée au milieu d'un envoi. */
let correctedClock: () => string | null;
const TZ0 = process.env.TZ;

/** Aperçu à 55 s, puis envoi à 5 s de la minute suivante : le défaut d'origine. */
const APERCU = '2026-11-18T10:00:55.000Z';
const MINUTE_SUIVANTE = '2026-11-18T10:01:05.000Z';
const at = (time: string) => (clockAt = `2026-11-18T${time}.000Z`);

beforeAll(async () => {
  process.env.TZ = 'Europe/Paris';
  graph = await startSimulatedM365();
  smtp = await startSimulatedMail();
});
afterAll(async () => {
  if (TZ0 === undefined) delete process.env.TZ;
  else process.env.TZ = TZ0;
  await graph.close();
  await smtp.close();
});

beforeEach(async () => {
  graph.reset();
  smtp.received.length = 0;
  smtp.fail = {};
  smtp.mode = {};
  clockAt = '2026-11-18T09:50:00.000Z';
  env = testEnv();
  correctedClock = () => null;
  secrets = new MemorySecretStore();
  app = env.makeApp({ secrets, clock: () => new Date(correctedClock() ?? clockAt) });
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

type Loose = (method: string, params: unknown) => Promise<{ fingerprint: string }>;
/** Un envoi, quelle que soit la voie : aperçu, envoi, nombre d'envois reçus par le serveur, panne d'issue inconnue. */
interface Way {
  input: Record<string, unknown>;
  /** Entrées différentes de celle de l'aperçu : chacune doit annuler l'accord. */
  changed: Record<string, unknown>[];
  preview: (input?: Record<string, unknown>) => Promise<string>;
  send: (fingerprint: string, input?: Record<string, unknown>) => Promise<unknown>;
  received: () => number;
  loseAnswer: () => void;
  refuse: () => void;
  repair: () => void;
}

function way(methods: [string, string], input: Record<string, unknown>, changed: Record<string, unknown>[], rest: Pick<Way, 'received' | 'loseAnswer' | 'refuse' | 'repair'>): Way {
  const call: Loose = (m, p) => (app.call as unknown as Loose).call(app, m, p);
  return {
    input,
    changed,
    preview: async (i = input) => (await call(methods[0], i)).fingerprint,
    send: (fingerprint, i = input) => call(methods[1], { ...i, fingerprint, consent: true }),
    ...rest,
  };
}

async function mailbox(): Promise<string> {
  const box = await app.call('connectors.mailCreate', {
    projectId,
    label: 'Boîte du projet',
    smtp: { host: '127.0.0.1', port: smtp.smtpPort, security: 'none', username: smtp.user, from: 'projet@exemple.test' },
  });
  await app.call('connectors.mailSetSecret', { id: box.id, secret: smtp.password });
  return box.id;
}

async function outlook(): Promise<string> {
  const a = await app.call('connectors.m365Create', { label: 'Compte', clientId: graph.clientId, tenant: graph.tenant, uses: { invitation: true, mail: true, files: true }, authority: graph.authority, graph: graph.graph });
  const pending = await app.call('connectors.m365Connect', { id: a.id });
  await graph.approve(pending.pending!.authorizationUrl);
  await vi.waitFor(async () => expect((await app.call('connectors.m365Accounts'))[0]!.state).toBe('connected'));
  return a.id;
}

const posts = (method: string, part: string) => graph.graphLog.filter((l) => l.method === method && l.path.includes(part)).length;

const WAYS: [string, () => Promise<Way>][] = [
  [
    'messagerie du projet',
    async () => {
      const input = { id: await mailbox(), to: ['alice@exemple.test'], subject: 'Compte rendu', body: 'Bonjour.' };
      return way(['connectors.mailPreviewSend', 'connectors.mailSend'], input, [{ body: 'Autre.' }, { subject: 'Autre' }, { to: ['bob@exemple.test'] }], {
        received: () => smtp.received.length,
        loseAnswer: () => void (smtp.mode = { cutAfterData: true }),
        refuse: () => void (smtp.fail = { data: true }),
        repair: () => void ((smtp.mode = {}), (smtp.fail = {})),
      });
    },
  ],
  [
    'courriel Microsoft 365',
    async () => {
      const input = { id: await outlook(), projectId, to: ['alice@exemple.test'], subject: 'Compte rendu', body: 'Bonjour.' };
      return way(['connectors.m365MailPreview', 'connectors.m365MailSend'], input, [{ body: 'Autre.' }, { subject: 'Autre' }, { to: ['bob@exemple.test'] }], {
        received: () => posts('POST', '/me/sendMail'),
        loseAnswer: () => void (graph.options.graphCut = '/v1.0/me/sendMail'),
        refuse: () => void graph.options.graphRespond.push({ status: 400, body: '{}' }),
        repair: () => void (graph.options.graphCut = null),
      });
    },
  ],
  [
    'invitation Microsoft 365',
    async () => {
      const input = { id: await outlook(), projectId, attendees: ['alice@exemple.test'], subject: 'Comité', body: 'Ordre du jour.', start: '2026-11-20T09:30', end: '2026-11-20T10:30', timeZone: 'Europe/Paris', location: '' };
      return way(['connectors.m365InvitePreview', 'connectors.m365InviteSend'], input, [{ body: 'Autre.' }, { attendees: ['bob@exemple.test'] }, { end: '2026-11-20T11:00' }], {
        received: () => posts('POST', '/me/events'),
        loseAnswer: () => void (graph.options.graphCut = '/v1.0/me/events'),
        refuse: () => void graph.options.graphRespond.push({ status: 400, body: '{}' }),
        repair: () => void (graph.options.graphCut = null),
      });
    },
  ],
];

const REFUSED_CHANGED = { code: 'CONFLICT', message: expect.stringMatching(/a changé depuis l’aperçu : revoyez l’aperçu\. Rien n’a été envoyé\.$/) };
const REFUSED_OLD = { code: 'CONFLICT', message: expect.stringMatching(/^Cet aperçu n’est plus valable[\s\S]*10 minutes[\s\S]*Rien n’a été envoyé\.$/) };
const REFUSED_USED = { code: 'CONFLICT', message: expect.stringMatching(/un accord ne sert qu’une fois/) };
const REFUSED_UNKNOWN = { code: 'CONFLICT', message: expect.stringMatching(/^Accord déjà consommé/) };

describe.each(WAYS)('accord d’un envoi — %s', (_name, open) => {
  let w: Way;
  beforeEach(async () => {
    w = await open();
    clockAt = APERCU;
  });

  it('aperçu à 55 s, envoi à 5 s de la minute suivante : part ; le même accord ne repart jamais, dans la minute ni après', async () => {
    const f = await w.preview();
    clockAt = MINUTE_SUIVANTE;
    await w.send(f);
    expect(w.received()).toBe(1);
    // Même minute que l'envoi : l'heure annoncée est la suivante.
    await expect(w.send(f)).rejects.toMatchObject({ message: expect.stringMatching(/un accord ne sert qu’une fois[\s\S]*à partir de 11:02, heure du poste/) });
    // Plus tard, un nouvel aperçu sert tout de suite : aucune heure déjà passée n'est annoncée.
    at('10:04:00');
    await expect(w.send(f)).rejects.toMatchObject({ message: expect.stringMatching(/un accord ne sert qu’une fois[\s\S]*revoyez l’aperçu\. Rien n’a été envoyé\.$/) });
    expect(w.received()).toBe(1);
    await w.send(await w.preview());
    expect(w.received()).toBe(2);
  });

  it('dix minutes, pas plus ; une horloge revenue en arrière ne rend pas l’accord', async () => {
    const f = await w.preview();
    at('10:10:56');
    await expect(w.send(f)).rejects.toMatchObject(REFUSED_OLD);
    at('09:58:00');
    await expect(w.send(f)).rejects.toMatchObject(REFUSED_OLD);
    at('10:10:55');
    await w.send(f);
    expect(w.received()).toBe(1);
  });

  it('contenu changé depuis l’aperçu, ou empreinte jamais montrée : refusé après la minute comme avant', async () => {
    const f = await w.preview();
    clockAt = MINUTE_SUIVANTE;
    for (const change of w.changed) await expect(w.send(f, { ...w.input, ...change })).rejects.toMatchObject(REFUSED_CHANGED);
    await expect(w.send('jamais-montree')).rejects.toMatchObject(REFUSED_OLD);
    expect(w.received()).toBe(0);
  });

  it('issue inconnue : accord consommé, dans la minute comme après', async () => {
    const f = await w.preview();
    clockAt = MINUTE_SUIVANTE;
    w.loseAnswer();
    await expect(w.send(f)).rejects.toMatchObject({ message: expect.stringMatching(/^Issue inconnue/) });
    w.repair();
    const count = w.received();
    await expect(w.send(f)).rejects.toMatchObject({ message: expect.stringMatching(/^Accord déjà consommé[\s\S]*à partir de 11:02, heure du poste/) });
    // Nouvel aperçu dans la minute de l'essai manqué : encore refusé, comme annoncé.
    await expect(w.send(await w.preview())).rejects.toMatchObject(REFUSED_UNKNOWN);
    at('10:05:00');
    await expect(w.send(f)).rejects.toMatchObject(REFUSED_UNKNOWN);
    expect(w.received()).toBe(count);
  });

  it('refus net du serveur : l’accord ressert, même à la minute suivante', async () => {
    const f = await w.preview();
    w.refuse();
    await expect(w.send(f)).rejects.toMatchObject({ message: expect.not.stringMatching(/^Issue inconnue/) });
    w.repair();
    const count = w.received();
    clockAt = MINUTE_SUIVANTE;
    await w.send(f);
    expect(w.received()).toBe(count + 1);
  });

  it('deux clics : un seul envoi ; deux fenêtres, aperçus de deux minutes différentes : un seul envoi', async () => {
    const first = await w.preview();
    clockAt = MINUTE_SUIVANTE;
    const second = await w.preview();
    expect(second).not.toBe(first);
    at('10:03:00');
    const r = await Promise.allSettled([w.send(first), w.send(first), w.send(second)]);
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(w.received()).toBe(1);
    at('10:04:00');
    for (const f of [first, second]) await expect(w.send(f)).rejects.toMatchObject(REFUSED_USED);
    expect(w.received()).toBe(1);
  });

  it('horloge du poste corrigée pendant ou après l’envoi : l’accord servi ne repart jamais, ni celui de l’autre fenêtre', async () => {
    const first = await w.preview();
    clockAt = MINUTE_SUIVANTE;
    const second = await w.preview();
    // L'heure recule pendant l'envoi : il finit avant la minute de son aperçu.
    correctedClock = () => (w.received() ? '2026-11-18T10:00:58.000Z' : null);
    await w.send(second);
    correctedClock = () => null;
    at('10:01:30');
    await expect(w.send(second)).rejects.toMatchObject(REFUSED_USED);
    await expect(w.send(await w.preview())).rejects.toMatchObject(REFUSED_USED);
    // Longue correction, avec un autre aperçu entre-temps, puis retour à l'heure.
    at('09:00:00');
    await w.preview({ ...w.input, ...w.changed[0] });
    at('10:03:00');
    for (const f of [first, second]) await expect(w.send(f)).rejects.toMatchObject(REFUSED_USED);
    expect(w.received()).toBe(1);
  });

  it('trace impossible à écrire après un envoi abouti : l’accord reste consommé', async () => {
    const f = await w.preview();
    clockAt = MINUTE_SUIVANTE;
    const session = app.requireSession();
    const tx = vi.spyOn(session, 'tx').mockImplementation(() => {
      throw new Error('disque plein');
    });
    await expect(w.send(f)).rejects.toThrow();
    tx.mockRestore();
    expect(w.received()).toBe(1);
    at('10:03:00');
    await expect(w.send(f)).rejects.toMatchObject(REFUSED_USED);
    expect(w.received()).toBe(1);
  });

  it.each(['abouti', 'd’issue inconnue'])('envoi %s, puis application redémarrée : l’accord d’avant ne vaut plus ; un aperçu refait dans la minute de l’envoi est refusé par la trace, comme annoncé', async (fate) => {
    const f = await w.preview();
    clockAt = MINUTE_SUIVANTE;
    if (fate === 'abouti') await w.send(f);
    else {
      w.loseAnswer();
      await expect(w.send(f)).rejects.toMatchObject({ message: expect.stringMatching(/^Issue inconnue/) });
      w.repair();
    }
    const count = w.received();
    app.dispose();
    vi.resetModules();
    const fresh = (await import('../helpers/backend')).testEnv();
    const app1 = app;
    try {
      app = fresh.makeApp({ settingsDir: env.settingsDir, defaultWorkspacesDir: env.workspacesDir, secrets, clock: () => new Date(correctedClock() ?? clockAt) }) as BackendApp;
      await app.call('workspace.open', { directory: wsDir });
      await expect(w.send(f)).rejects.toMatchObject(REFUSED_OLD);
      await expect(w.send(await w.preview())).rejects.toMatchObject(fate === 'abouti' ? REFUSED_USED : REFUSED_UNKNOWN);
      expect(w.received()).toBe(count);
      at('10:02:00');
      await w.send(await w.preview());
      expect(w.received()).toBe(count + 1);
    } finally {
      app.dispose();
      fresh.cleanup();
      app = app1;
    }
  });
});

describe('accord d’un envoi — dépôt dans Microsoft 365', () => {
  async function deposit() {
    graph.drives.push({ id: 'bib', name: 'Documents', items: [{ id: 'dossier', name: 'Intranet', parent: null, folder: true }, { id: 'autre', name: 'Autre', parent: null, folder: true }] });
    const id = await outlook();
    const dir = join(env.root, 'sources');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'cadrage.txt'), 'Contenu');
    const doc = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: join(dir, 'cadrage.txt'), title: 'Note de cadrage' });
    const input = { id, projectId, documentId: doc.item.id, driveId: 'bib', folderId: 'dossier' };
    clockAt = APERCU;
    const send = (fingerprint: string, over: Partial<typeof input> = {}) => app.call('connectors.m365DepositSend', { ...input, ...over, fingerprint, consent: true });
    return { input, send, fingerprint: (await app.call('connectors.m365DepositPreview', input)).fingerprint };
  }
  const puts = () => posts('PUT', '/drives/bib');
  /** Le fichier déposé disparaît du dossier : le refus « un fichier du même nom existe » ne protège plus. */
  const removed = () => {
    const drive = graph.drives.find((d) => d.id === 'bib')!;
    drive.items = drive.items.filter((i) => i.folder);
  };

  it('aperçu à 55 s, dépôt à 5 s de la minute suivante : fait ; jamais refait avec le même accord, même si le fichier a été retiré du dossier', async () => {
    const d = await deposit();
    clockAt = MINUTE_SUIVANTE;
    expect(await d.send(d.fingerprint)).toMatchObject({ fileName: 'Note de cadrage.txt' });
    expect(puts()).toBe(1);
    removed();
    await expect(d.send(d.fingerprint)).rejects.toMatchObject({ message: expect.stringMatching(/un accord ne sert qu’une fois[\s\S]*à partir de 11:02, heure du poste/) });
    at('10:06:00');
    await expect(d.send(d.fingerprint)).rejects.toMatchObject(REFUSED_USED);
    expect(puts()).toBe(1);
  });

  it('issue inconnue : accord consommé ; dossier changé : refusé ; plus de dix minutes : refusé', async () => {
    const d = await deposit();
    clockAt = MINUTE_SUIVANTE;
    await expect(d.send(d.fingerprint, { folderId: 'autre' })).rejects.toMatchObject(REFUSED_CHANGED);
    at('10:10:56');
    await expect(d.send(d.fingerprint)).rejects.toMatchObject(REFUSED_OLD);
    expect(puts()).toBe(0);
    clockAt = MINUTE_SUIVANTE;
    graph.options.graphCut = '/v1.0/drives/bib/items/dossier:/Note%20de%20cadrage.txt:/content';
    await expect(d.send(d.fingerprint)).rejects.toMatchObject({ message: expect.stringMatching(/^Issue inconnue/) });
    removed();
    at('10:05:00');
    await expect(d.send(d.fingerprint)).rejects.toMatchObject(REFUSED_UNKNOWN);
    expect(puts()).toBe(1);
  });
});

describe('accord d’un envoi — compte rendu joint et invitation par la messagerie', () => {
  const loose = (m: string, p: unknown) => (app.call as unknown as Loose).call(app, m, p);
  async function meetingWithMinutes() {
    const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-11-17' })).meeting.id;
    const publish = async (reason?: string) => {
      const draft = await app.call('meetings.generateMinutes', { meetingId });
      if (reason) await app.call('meetings.saveMinutesDraft', { meetingId, rev: draft.rev, sections: draft.sections.map((x) => ({ key: x.key, body: reason })) });
      await app.call('meetings.publishMinutes', { meetingId, ...(reason ? { reason } : {}) });
    };
    await publish();
    return { meetingId, publish };
  }

  it.each(['docx', 'html'] as const)('compte rendu joint (%s), neuf minutes de relecture : part, égal à l’aperçu ; republié depuis : refusé', async (format) => {
    const id = await mailbox();
    const { meetingId, publish } = await meetingWithMinutes();
    const input = { id, to: ['alice@exemple.test'], subject: 'CR', body: 'Bonjour.', meetingId, minutes: { version: 1, format } };
    clockAt = APERCU;
    const shown = (await loose('connectors.mailPreviewSend', input)) as { fingerprint: string; message?: string };
    at('10:09:59');
    await loose('connectors.mailSend', { ...input, fingerprint: shown.fingerprint, consent: true });
    expect(smtp.received.map((m) => m.data)).toEqual([shown.message]);
    at('10:20:55');
    const later = await loose('connectors.mailPreviewSend', input);
    at('10:21:05');
    await publish('Correction');
    await expect(loose('connectors.mailSend', { ...input, fingerprint: later.fingerprint, consent: true })).rejects.toMatchObject(REFUSED_CHANGED);
    expect(smtp.received).toHaveLength(1);
  });

  it('invitation : un aperçu plus ancien que la dernière invitation envoyée pour la réunion est refusé (il remplacerait la plus récente)', async () => {
    const id = await mailbox();
    const { meetingId } = await meetingWithMinutes();
    const invite = (end: string, body: string) => ({ id, to: ['alice@exemple.test'], subject: 'Comité', body, meetingId, invitation: { start: '2026-11-20T09:30', end, timeZone: 'Europe/Paris' } });
    const [old, recent] = [invite('2026-11-20T10:30', 'Une heure.'), invite('2026-11-20T11:30', 'Deux heures.')];
    clockAt = APERCU;
    const first = await loose('connectors.mailPreviewSend', old);
    clockAt = MINUTE_SUIVANTE;
    const second = await loose('connectors.mailPreviewSend', recent);
    at('10:03:00');
    await loose('connectors.mailSend', { ...recent, fingerprint: second.fingerprint, consent: true });
    await expect(loose('connectors.mailSend', { ...old, fingerprint: first.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/autre invitation[\s\S]*Rien n’a été envoyé\.$/) });
    expect(smtp.received).toHaveLength(1);
    // Revue, elle part : son numéro de révision est alors le plus grand.
    const again = await loose('connectors.mailPreviewSend', old);
    await loose('connectors.mailSend', { ...old, fingerprint: again.fingerprint, consent: true });
    expect(smtp.received).toHaveLength(2);
  });
});
