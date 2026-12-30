/**
 * D-1020 à D-1023 (UC-39) : état des connexions, courriel de test, avis de changement, par l'API réelle du backend contre des serveurs
 * simulés de ce poste. Aucun compte réel.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { assertSecretKey, MemorySecretStore, vaultLockedError } from '../../src/backend/app/secrets';
import { LOOK_EVERY_MS, lookOnce } from '../../src/backend/modules/connectors/health/watch';
import { connectorsModule } from '../../src/backend/modules/connectors';
import type { ModuleContext } from '../../src/backend/modules/types';
import type { AgendaConnection } from '../../src/core/contracts/api/connectors-agenda';
import type { ConnectionHealth } from '../../src/core/contracts/api/connectors-sante';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startAgendaCaldav, vevent, type AgendaCaldav } from '../helpers/simulated/agenda-caldav';
import { startSimulatedMail, type SimulatedMail } from '../helpers/simulated/mail-server';

/** Coffre que l'essai peut verrouiller. */
class LockableStore extends MemorySecretStore {
  locked = false;
  override get(key: string): string | null {
    // Comme le vrai coffre : une clé mal formée est refusée avant tout.
    assertSecretKey(key);
    if (this.locked) throw vaultLockedError();
    return super.get(key);
  }
}

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let dav: AgendaCaldav;
let mail: SimulatedMail;
let store: LockableStore;
let now: number;

beforeEach(async () => {
  dav = await startAgendaCaldav();
  mail = await startSimulatedMail();
  env = testEnv();
  store = new LockableStore();
  now = Date.parse('2026-11-02T08:00:00.000Z');
  app = env.makeApp({ secrets: store, clock: () => new Date(now) });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(async () => {
  await app.call('workspace.close').catch(() => undefined);
  env.cleanup();
  await dav.close();
  await mail.close();
});

const context = () => (app as unknown as { contexts: Map<unknown, ModuleContext> }).contexts.get(connectorsModule)!;
/** Un passage de la surveillance, une demi-heure plus tard. */
const look = () => {
  now += LOOK_EVERY_MS + 1000;
  return lookOnce(app.currentSession!, context());
};
const agenda = (): Promise<AgendaConnection> =>
  app.call('connectors.agendaCreate', { projectId, provider: 'caldav', server: { url: dav.url, auth: 'basic', username: dav.username }, secret: dav.password, calendarId: dav.calendar, label: 'Agenda commun', include: { actions: true, meetings: true, milestones: false }, proposeNew: true, backDays: 7, aheadDays: 90 });
const mailbox = async (secret = mail.password) => {
  const a = await app.call('connectors.mailCreate', {
    projectId,
    label: 'Boîte du projet',
    imap: { host: '127.0.0.1', port: mail.imapPort, security: 'none', username: mail.user, mailbox: 'INBOX' },
    smtp: { host: '127.0.0.1', port: mail.smtpPort, security: 'none', username: mail.user, from: 'alice@exemple.test' },
  });
  return app.call('connectors.mailSetSecret', { id: a.id, secret });
};
const health = async (id: string): Promise<ConnectionHealth> => (await app.call('connectors.health')).find((h) => h.id === id)!;
const writes = () => dav.log.filter((l) => l.method === 'PUT' || l.method === 'DELETE');
const changes = () => app.call('connectors.healthChanges');
const sendAll = async (id: string) => {
  const a = await app.call('connectors.agendaAnalyse', { id });
  return app.call('connectors.agendaApply', { id, fingerprint: a.fingerprint, choices: {}, consent: true });
};

describe('état des connexions (D-1020)', () => {
  it('une lecture laisse sa date ; une erreur, sa cause sans secret ; la réussite d’avant reste dite', async () => {
    const c = await agenda();
    expect(await health(c.id)).toMatchObject({ family: 'agenda', state: 'never', lastOkAt: null, lastError: null, projectName: 'Refonte intranet', watch: false });
    await app.call('connectors.agendaAnalyse', { id: c.id });
    const ok = await health(c.id);
    expect(ok).toMatchObject({ state: 'ok', lastOkAt: '2026-11-02T08:00:00.000Z' });
    now += 60_000;
    await app.call('connectors.agendaSetSecret', { id: c.id, secret: 'mauvais-mot-de-passe' });
    const failed = await app.call('connectors.healthCheck', { family: 'agenda', id: c.id });
    expect(failed).toMatchObject({ state: 'failed', lastOkAt: ok.lastOkAt, lastError: { at: '2026-11-02T08:01:00.000Z' } });
    expect(JSON.stringify(failed)).not.toContain('mauvais-mot-de-passe');
    now += 60_000;
    await app.call('connectors.agendaSetSecret', { id: c.id, secret: dav.password });
    expect(await app.call('connectors.healthCheck', { family: 'agenda', id: c.id })).toMatchObject({ state: 'ok', lastError: { at: '2026-11-02T08:01:00.000Z' } });
    expect(writes()).toEqual([]);
  });

  it('messagerie : mot de passe à saisir, puis échec et réussite du test', async () => {
    const a = await app.call('connectors.mailCreate', { projectId, label: 'Sans mot de passe', smtp: { host: '127.0.0.1', port: mail.smtpPort, security: 'none', username: mail.user, from: 'alice@exemple.test' } });
    expect(await health(a.id)).toMatchObject({ state: 'blocked', todo: 'Saisissez le mot de passe de la messagerie.' });
    await app.call('connectors.mailSetSecret', { id: a.id, secret: 'faux' });
    await app.call('connectors.mailTest', { id: a.id });
    expect((await health(a.id)).state).toBe('failed');
    now += 1000;
    await app.call('connectors.mailSetSecret', { id: a.id, secret: mail.password });
    await app.call('connectors.mailTest', { id: a.id });
    expect((await health(a.id)).state).toBe('ok');
  });

  it('coffre verrouillé : dit, sans passer pour une panne', async () => {
    const c = await agenda();
    await app.call('connectors.agendaAnalyse', { id: c.id });
    const m = await mailbox();
    store.locked = true;
    expect((await health(c.id)).state).toBe('locked');
    expect((await health(m.id)).state).toBe('locked');
    await expect(app.call('connectors.healthCheck', { family: 'agenda', id: c.id })).rejects.toMatchObject({ details: { vaultLocked: true } });
    store.locked = false;
    expect(await health(c.id)).toMatchObject({ state: 'ok', lastError: null });
  });

  it('un avis ne part que si l’état change, et une fin de jeton saisie est dite à l’avance', async () => {
    const c = await agenda();
    let told = 0;
    app.currentSession!.onChange((n) => void (told += n.filter((x) => x.entityKind === 'connector_check').length));
    await app.call('connectors.healthCheck', { family: 'agenda', id: c.id });
    await app.call('connectors.healthCheck', { family: 'agenda', id: c.id });
    expect(told).toBe(1);
    expect(await app.call('connectors.healthSetEnd', { family: 'agenda', id: c.id, endsOn: '2026-11-10' })).toMatchObject({ state: 'soon', endsOn: '2026-11-10' });
    expect(await app.call('connectors.healthSetEnd', { family: 'agenda', id: c.id, endsOn: null })).toMatchObject({ state: 'ok', endsOn: null });
  });

  it('un projet effacé définitivement ne laisse rien', async () => {
    const c = await agenda();
    await app.call('connectors.agendaAnalyse', { id: c.id });
    const rows = () => app.currentSession!.db.all('SELECT * FROM connector_checks').length;
    expect(rows()).toBe(1);
    const s = app.currentSession!;
    s.tx(() => void connectorsModule.purgeProjectData!(s, projectId));
    expect(rows()).toBe(0);
  });
});

describe('courriel de test (D-1022)', () => {
  it('part à la seule adresse d’expédition du compte, et laisse sa trace', async () => {
    const a = await mailbox();
    const sent = await app.call('connectors.mailTestSend', { id: a.id });
    expect(sent).toMatchObject({ outcome: 'sent', recipients: ['alice@exemple.test'], subject: 'Courriel de test de Project OS' });
    expect(mail.received).toHaveLength(1);
    expect(await app.call('connectors.mailSends', { id: a.id })).toHaveLength(1);
    expect((await health(a.id)).state).toBe('ok');
    // Un second clic dans la même minute n'envoie pas deux fois.
    await expect(app.call('connectors.mailTestSend', { id: a.id })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(mail.received).toHaveLength(1);
    // Ce refus vient de Project OS : la messagerie marche.
    expect(await health(a.id)).toMatchObject({ state: 'ok', lastError: null });
  });

  it('mot de passe refusé : l’échec est rendu et gardé, sans le mot de passe', async () => {
    const a = await mailbox('faux-mot-de-passe');
    const refused: unknown = await app.call('connectors.mailTestSend', { id: a.id }).catch((e: unknown) => e);
    expect(refused).toMatchObject({ code: 'CONFLICT' });
    expect(JSON.stringify([(refused as Error).message, await health(a.id)])).not.toContain('faux-mot-de-passe');
    expect((await health(a.id)).state).toBe('failed');
    expect(mail.received).toHaveLength(0);
  });

  it('messagerie qui ne fait que lire : refusé', async () => {
    const a = await app.call('connectors.mailCreate', { projectId, label: 'Lecture', imap: { host: '127.0.0.1', port: mail.imapPort, security: 'none', username: mail.user, mailbox: 'INBOX' } });
    await expect(app.call('connectors.mailTestSend', { id: a.id })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('avis de changement (D-1023)', () => {
  it('agenda : rien n’est lu sans accord ; un changement est annoncé une fois, sans rien appliquer', async () => {
    const m = (await app.call('meetings.schedule', { projectId, title: 'Point projet', date: '2026-11-10' })).meeting;
    const c = await agenda();
    await sendAll(c.id);
    dav.log.length = 0;
    expect(await look()).toEqual([]);
    expect(dav.log).toEqual([]);

    expect(await app.call('connectors.healthWatch', { family: 'agenda', id: c.id, watch: true })).toMatchObject({ watch: true, change: null });
    expect(await look()).toEqual([c.id]);
    expect(await changes()).toEqual([]);
    // Trop tôt : pas de seconde lecture.
    expect(await lookOnce(app.currentSession!, context())).toEqual([]);

    const name = `${m.id}@project-os.ics`;
    dav.put(name, dav.eventOf(name).replace('Point projet', 'Point élargi'));
    dav.put('autre.ics', vevent({ uid: 'autre', summary: 'Atelier', start: ';VALUE=DATE:20261112', end: ';VALUE=DATE:20261113' }));
    await look();
    expect(await changes()).toEqual([expect.objectContaining({ family: 'agenda', label: 'Agenda commun', projectId, count: 2 })]);
    expect((await app.call('items.get', { id: m.id })).title).toBe('Point projet');
    expect(writes()).toEqual([]);
    // Rien des titres reçus n'est gardé.
    expect(JSON.stringify(app.currentSession!.db.all('SELECT * FROM connector_checks'))).not.toMatch(/élargi|Atelier/);

    expect(await app.call('connectors.healthSeen', { family: 'agenda', id: c.id })).toEqual({ seen: true });
    await look();
    expect(await changes()).toEqual([]);
    dav.put(name, dav.eventOf(name).replace('Point élargi', 'Point annulé'));
    await look();
    expect((await changes())[0]).toMatchObject({ count: 1 });
    // Comparer, c'est avoir vu.
    await app.call('connectors.agendaAnalyse', { id: c.id });
    expect(await changes()).toEqual([]);
  });

  it('« Vérifier » ne vaut pas « J’ai vu » : le changement est annoncé, et l’avis reste', async () => {
    const c = await agenda();
    await app.call('connectors.healthWatch', { family: 'agenda', id: c.id, watch: true });
    dav.put('autre.ics', vevent({ uid: 'autre', summary: 'Atelier', start: ';VALUE=DATE:20261112', end: ';VALUE=DATE:20261113' }));
    await app.call('connectors.healthCheck', { family: 'agenda', id: c.id });
    await look();
    expect((await changes())[0]).toMatchObject({ count: 1 });
    expect((await app.call('connectors.healthCheck', { family: 'agenda', id: c.id })).change).toMatchObject({ count: 1 });
    expect(await changes()).toHaveLength(1);
    // Un élément sans rapport, supprimé pour de bon, n'efface pas l'avis.
    const other = await app.call('items.create', { projectId, typeKey: 'action', title: 'Sans rapport' });
    const s = app.currentSession!;
    s.tx(() => void connectorsModule.purgeItemData!(s, { projectId, itemIds: [other.id] }));
    expect(await changes()).toHaveLength(1);
  });

  it('un événement ancien que la période atteint n’est pas annoncé ; un nouveau l’est', async () => {
    dav.put('loin.ics', vevent({ uid: 'loin', summary: 'Loin', start: ';VALUE=DATE:20270202', end: ';VALUE=DATE:20270203' }));
    const c = await agenda();
    await app.call('connectors.healthWatch', { family: 'agenda', id: c.id, watch: true });
    now += 3 * 24 * 3600_000;
    await look();
    expect((await app.call('connectors.agendaAnalyse', { id: c.id })).rows.map((r) => r.title)).toContain('Loin');
    expect(await changes()).toEqual([]);
    dav.put('proche.ics', vevent({ uid: 'proche', summary: 'Proche', start: ';VALUE=DATE:20261112', end: ';VALUE=DATE:20261113' }));
    await look();
    expect((await changes())[0]).toMatchObject({ count: 1 });
  });

  it('une comparaison dépassée ne passe pas pour une panne', async () => {
    const c = await agenda();
    await app.call('connectors.agendaAnalyse', { id: c.id });
    await expect(app.call('connectors.agendaApply', { id: c.id, fingerprint: '0'.repeat(64), choices: {}, consent: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await health(c.id)).toMatchObject({ state: 'ok', lastError: null });
  });

  it('agenda relié sous un autre profil : ni vérifié, ni surveillé, ni annoncé, ni en panne', async () => {
    const c = await agenda();
    await app.call('connectors.healthWatch', { family: 'agenda', id: c.id, watch: true });
    const db = app.currentSession!.db;
    db.run('UPDATE connector_agenda_connections SET owner_id = ?', 'autre-profil');
    db.run("UPDATE connector_checks SET fresh = '[\"x\"]', changed_at = '2026-11-02T08:00:00.000Z'");
    expect(await health(c.id)).toMatchObject({ canCheck: false, watch: null, change: null });
    await expect(app.call('connectors.healthCheck', { family: 'agenda', id: c.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await changes()).toEqual([]);
    expect(await look()).toEqual([]);
    expect((await health(c.id)).lastError).toBeNull();
  });

  it('un changement fait dans le projet, ou envoyé par Project OS, n’est jamais annoncé', async () => {
    const c = await agenda();
    await app.call('connectors.healthWatch', { family: 'agenda', id: c.id, watch: true });
    await look();
    await app.call('meetings.schedule', { projectId, title: 'Nouvelle réunion', date: '2026-11-11' });
    await look();
    await sendAll(c.id);
    await look();
    expect(await changes()).toEqual([]);
  });

  it('fichier d’échange : annoncé quand il change, dès que la surveillance est demandée ; arrêter efface l’avis', async () => {
    const dir = join(env.workspacesDir, 'echange');
    mkdirSync(dir);
    const file = join(dir, 'actions.csv');
    const conn = await app.call('connectors.create', {
      projectId, kind: 'spreadsheet', label: 'Suivi', filePath: file,
      spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' }] },
    });
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Relire' });
    const a = await app.call('connectors.analyse', { id: conn.id });
    expect(a.problems).toEqual([]);
    await app.call('connectors.apply', { id: conn.id, fingerprint: a.fingerprint });
    await app.call('connectors.healthWatch', { family: 'connection', id: conn.id, watch: true });
    await look();
    expect(await changes()).toEqual([]);
    writeFileSync(file, 'Référence;Titre\r\nX-1;Autre\r\n');
    await look();
    expect(await changes()).toEqual([expect.objectContaining({ family: 'connection', label: 'Suivi', count: null })]);
    expect(await app.call('connectors.healthWatch', { family: 'connection', id: conn.id, watch: false })).toMatchObject({ watch: false, change: null });
    expect(await changes()).toEqual([]);
  });

  it('coffre verrouillé, projet supprimé ou serveur en panne : aucun avis, et la panne est dite', async () => {
    const c = await agenda();
    await app.call('connectors.healthWatch', { family: 'agenda', id: c.id, watch: true });
    store.locked = true;
    expect(await look()).toEqual([]);
    store.locked = false;
    dav.options.status = 500;
    await look();
    expect((await health(c.id)).state).toBe('failed');
    expect(await changes()).toEqual([]);
  });

  it('D-1271 : mot de passe refusé : une seule demande, l’avis le dit, et la surveillance repart avec le nouveau', async () => {
    const c = await agenda();
    await app.call('connectors.healthWatch', { family: 'agenda', id: c.id, watch: true });
    await look();
    const good = dav.password;
    dav.password = 'change-ailleurs';
    const asked = async () => {
      const before = dav.log.length;
      await look();
      return dav.log.length - before;
    };
    expect(await asked()).toBe(1);
    const stopped = { family: 'agenda', id: c.id, label: 'Agenda commun', projectId, projectName: 'Refonte intranet', count: null, stopped: 'Mot de passe ou jeton refusé : saisissez le nouveau.' };
    expect(await changes()).toMatchObject([stopped]);
    expect(await health(c.id)).toMatchObject({ state: 'failed', watch: true, todo: expect.stringMatching(/Vérifiez le mot de passe .* Les changements ne sont plus annoncés d’ici là\.$/) });
    expect([await asked(), await asked()]).toEqual([0, 0]);
    // À l'ouverture non plus.
    now += 1000;
    expect(await lookOnce(app.currentSession!, context(), true)).toEqual([]);

    // Un changement fait entre-temps est annoncé dès que le nouveau mot de passe est saisi.
    dav.put('neuf.ics', vevent({ uid: 'neuf', summary: 'Atelier', start: ':20261110T090000Z', end: ':20261110T100000Z' }));
    await app.call('connectors.agendaSetSecret', { id: c.id, secret: 'change-ailleurs' });
    expect(await changes()).toEqual([]);
    now += 1000;
    expect(await lookOnce(app.currentSession!, context())).toEqual([c.id]);
    expect(await changes()).toMatchObject([{ id: c.id, count: 1, stopped: null }]);

    // Refusé de nouveau, puis réparé côté serveur : « Vérifier » suffit.
    dav.password = good;
    await look();
    expect(await changes()).toMatchObject([stopped, { count: 1, stopped: null }]);
    dav.password = 'change-ailleurs';
    await app.call('connectors.healthCheck', { family: 'agenda', id: c.id });
    expect(await changes()).toMatchObject([{ count: 1, stopped: null }]);
    expect(await asked()).toBeGreaterThan(0);
    // « Ne plus surveiller » : plus aucun avis.
    dav.password = good;
    await look();
    await app.call('connectors.healthWatch', { family: 'agenda', id: c.id, watch: false });
    expect(await changes()).toEqual([]);
  });

  it('D-1271 : projet clôturé : rien n’est relu, donc rien n’est à reconnecter', async () => {
    const c = await agenda();
    await app.call('connectors.healthWatch', { family: 'agenda', id: c.id, watch: true });
    const good = dav.password;
    dav.password = 'change-ailleurs';
    await look();
    expect(await changes()).toHaveLength(1);
    const { project } = await app.call('projects.get', { id: projectId });
    await app.call('projects.close', { id: projectId, rev: project.rev, kind: 'approved', comment: 'Terminé' });
    expect(await changes()).toEqual([]);
    dav.password = good;
  });

  it('D-1271 : droits retirés ou trop d’essais : la cause est distincte, et la surveillance continue', async () => {
    const c = await agenda();
    await app.call('connectors.healthWatch', { family: 'agenda', id: c.id, watch: true });
    for (const [status, cause] of [[403, /accès refusé par le serveur \(403\)\. Vérifiez que cet agenda vous est ouvert\. Votre réseau peut aussi bloquer cette adresse\./], [429, /trop d’essais ou de demandes en peu de temps \(429\)\. Attendez une demi-heure/]] as const) {
      dav.options.status = status;
      const before = dav.log.length;
      await look();
      expect((await health(c.id)).lastError?.message).toMatch(cause);
      await look();
      expect(dav.log.length - before).toBe(2);
      expect(await changes()).toEqual([]);
    }
  });

  it('une messagerie et un agenda exporté ne se surveillent pas', async () => {
    const a = await mailbox();
    expect((await health(a.id)).watch).toBeNull();
    await expect(app.call('connectors.healthWatch', { family: 'mail', id: a.id, watch: true })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
