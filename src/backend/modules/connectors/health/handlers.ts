/**
 * Tableau de santé des connexions (D-1020) et avis de changement (D-1023).
 *
 * `withHealth` enveloppe les gestionnaires du module : chaque lecture, test ou envoi laisse sa date de réussite ou son erreur, à un seul
 * endroit, sans que les services aient à y penser. Le résultat et l'erreur du geste sont rendus tels quels.
 */
import type { ConnectorAnalysis, ConnectorSummary } from '../../../../core/contracts/api/connectors';
import type { ConnectionChange, ConnectionFamily, ConnectionHealth } from '../../../../core/contracts/api/connectors-sante';
import { healthOf, healthRank, lostAgenda } from '../../../../core/connectors/health';
import { PosError } from '../../../../core/contracts/errors';
import type { WorkspaceSession } from '../../../workspace/session';
import type { ModuleContext } from '../../types';
import { connectorChosenHere, type ConnectorContact } from '../places';
import { listingMarks } from '../mail/inbox';
import { lookAt, noteAnalysis, ownAgendas, seenAgenda, seenAnalysis, vaultLocked, type BaseHandlers, type ConnectorHandlers } from './look';
import { checkRow, checkRows, dismissChange, lostWatch, noteFailure, noteOk, noteReadError, noteSeen, noteSent, noteThrown, restartWatch, resumeWatch, setEnd, setWatch, stoppedByRefusal, type CheckRow } from './store';

type Method = keyof BaseHandlers;
type Result<M extends Method> = Awaited<ReturnType<BaseHandlers[M]>>;
type Params<M extends Method> = Parameters<BaseHandlers[M]>[0];

/** Gestionnaires sans enveloppe, pour la surveillance : elle lit sans passer pour la personne. */
const BASE = new WeakMap<ModuleContext, BaseHandlers>();
export const baseOf = (ctx: ModuleContext): BaseHandlers | undefined => BASE.get(ctx);

/** Project OS y écrit seul : rien à surveiller. */
const watchable = (c: Pick<ConnectorSummary, 'calendar'>) => c.calendar?.direction !== 'outgoing';

type Entry = Pick<ConnectionHealth, 'family' | 'id' | 'label' | 'what' | 'projectId' | 'projectName' | 'endsAt' | 'canCheck' | 'canEnd'> & {
  blocked: string | null;
  locked: boolean;
  watchable: boolean;
};

/** Gestes qui ne font que lire : leur erreur parle de la connexion, sauf un refus de Project OS. */
const READS: ReadonlySet<Method> = new Set<Method>(['connectors.analyse', 'connectors.agendaAnalyse', 'connectors.mailMessages', 'connectors.mailReplies', 'connectors.m365Plans', 'connectors.googleCalendars', 'connectors.storagePlaces', 'connectors.storageBrowse']);

/** Connexion que ce poste n'a pas encore choisie (D-1200) : rien ne la lit, la personne doit le savoir (D-1271). */
const NOT_SAVED_HERE = 'Pas encore enregistrée sur cet ordinateur : vérifiez son adresse dans « Modifier », puis enregistrez-la.';
const OTHER_PROFILE = 'Reliée sous un autre profil : reconnectez-la sous le vôtre.';
const AGENDA_WHAT = { caldav: 'Agenda sur un serveur', google: 'Agenda Google', microsoft: 'Agenda Outlook' } as const;

export function withHealth(ctx: ModuleContext, base: BaseHandlers): ConnectorHandlers {
  BASE.set(ctx, base);

  /** Enveloppe : `ok` lit le résultat ; une erreur levée est gardée si elle parle de la connexion. */
  const noted = <M extends Method>(method: M, family: ConnectionFamily, ok: (s: WorkspaceSession, r: Result<M>, id: string) => void, idOf: (p: Params<M>) => string | null = (p) => (p as { id: string }).id): BaseHandlers[M] => {
    const run = base[method] as (p: Params<M>) => unknown;
    return ((p: Params<M>) => {
      const s = ctx.requireSession();
      const id = idOf(p);
      const done = (r: unknown) => {
        // Le geste a abouti : rien de ce qui est noté ici ne le fait passer pour un échec.
        try {
          if (id && !s.isClosed) ok(s, r as Result<M>, id);
        } catch (e) {
          console.error('[connectors] état d’une connexion', e instanceof Error ? e.message : e);
        }
        return r;
      };
      const failed = (e: unknown): never => {
        if (id) (READS.has(method) ? noteReadError : noteThrown)(s, family, id, e);
        throw e;
      };
      let out: unknown;
      try {
        out = run(p);
      } catch (e) {
        return failed(e);
      }
      return out instanceof Promise ? out.then(done, failed) : done(out);
    }) as BaseHandlers[M];
  };
  /** Essai de connexion : il rend son échec au lieu de le lever. */
  const tested = (family: ConnectionFamily) => (s: WorkspaceSession, r: { ok: boolean; error: string | null }, id: string) =>
    r.ok ? noteOk(s, family, id) : noteFailure(s, family, id, r.error ?? 'L’essai a échoué.');
  const read = (family: ConnectionFamily) => (s: WorkspaceSession, _r: unknown, id: string) => noteOk(s, family, id);
  const sent = (family: ConnectionFamily) => (s: WorkspaceSession, r: { outcome: string; error: string | null }, id: string) =>
    r.outcome === 'sent' ? noteSent(s, family, id) : noteFailure(s, family, id, r.error ?? 'L’envoi n’a pas abouti.');
  const analysed = (s: WorkspaceSession, a: ConnectorAnalysis) => {
    if (noteAnalysis(s, a)) seenAnalysis(s, a);
  };
  const storageFamily = (p: { kind: string; id: string }): ConnectionFamily => (p.kind === 'google' ? 'google' : 'storage');
  const storageRead = <M extends 'connectors.storagePlaces' | 'connectors.storageBrowse'>(method: M): BaseHandlers[M] =>
    ((p: Params<M>) => noted(method, storageFamily(p), read(storageFamily(p)))(p as never)) as BaseHandlers[M];

  const wrapped: BaseHandlers = {
    ...base,
    'connectors.analyse': noted('connectors.analyse', 'connection', analysed),
    'connectors.run': noted('connectors.run', 'connection', (s, r) => analysed(s, r.analysis)),
    'connectors.apply': noted('connectors.apply', 'connection', (s, _r, id) => {
      noteOk(s, 'connection', id);
      noteSeen(s, 'connection', id, []);
    }),
    'connectors.testRemote': noted('connectors.testRemote', 'connection', tested('connection')),
    'connectors.writebackApply': noted('connectors.writebackApply', 'connection', (s, _r, id) => restartWatch(s, 'connection', id)),
    'connectors.agendaAnalyse': noted('connectors.agendaAnalyse', 'agenda', (s, a, id) => {
      noteOk(s, 'agenda', id);
      seenAgenda(s, id, a);
    }),
    // Autres champs, autre période : ce qui diffère du relevé d'avant ne vient pas de l'outil.
    'connectors.update': noted('connectors.update', 'connection', (s, _r, id) => restartWatch(s, 'connection', id)),
    'connectors.agendaUpdate': noted('connectors.agendaUpdate', 'agenda', (s, _r, id) => restartWatch(s, 'agenda', id)),
    'connectors.setSecret': noted('connectors.setSecret', 'connection', (s, _r, id) => resumeWatch(s, 'connection', id)),
    'connectors.agendaSetSecret': noted('connectors.agendaSetSecret', 'agenda', (s, _r, id) => resumeWatch(s, 'agenda', id)),
    'connectors.agendaApply': noted('connectors.agendaApply', 'agenda', read('agenda')),
    'connectors.mailTest': noted('connectors.mailTest', 'mail', tested('mail')),
    'connectors.mailTestSend': noted('connectors.mailTestSend', 'mail', sent('mail')),
    'connectors.mailMessages': noted('connectors.mailMessages', 'mail', (s, list, id) => {
      noteOk(s, 'mail', id);
      noteSeen(s, 'mail', id, listingMarks(list));
    }),
    'connectors.mailSetSecret': noted('connectors.mailSetSecret', 'mail', (s, _r, id) => resumeWatch(s, 'mail', id)),
    'connectors.mailSetFolder': noted('connectors.mailSetFolder', 'mail', (s, _r, id) => restartWatch(s, 'mail', id)),
    'connectors.mailReplies': noted('connectors.mailReplies', 'mail', read('mail')),
    'connectors.mailSend': noted('connectors.mailSend', 'mail', sent('mail')),
    'connectors.m365Test': noted('connectors.m365Test', 'm365', tested('m365')),
    'connectors.m365Plans': noted('connectors.m365Plans', 'm365', read('m365')),
    'connectors.googleTest': noted('connectors.googleTest', 'google', tested('google')),
    'connectors.googleCalendars': noted('connectors.googleCalendars', 'google', read('google')),
    'connectors.storageTest': noted('connectors.storageTest', 'storage', tested('storage')),
    'connectors.storagePlaces': storageRead('connectors.storagePlaces'),
    'connectors.storageBrowse': storageRead('connectors.storageBrowse'),
    'connectors.channelSend': noted('connectors.channelSend', 'channel', sent('channel')),
  };

  /* ------------------------------------------------------------------------------------------- Tableau */

  /** Compte commun à tous les projets (Microsoft 365, Google). */
  const account = (family: 'm365' | 'google', what: string, a: { id: string; label: string; state: string; mine: boolean; endsAt?: string | null }): Entry => ({
    family, id: a.id, label: a.label, what, projectId: null, projectName: null, endsAt: a.endsAt ?? null, canEnd: false, watchable: false,
    canCheck: a.mine && a.state === 'connected',
    locked: a.state === 'locked',
    blocked: !a.mine ? OTHER_PROFILE : a.state === 'disconnected' || a.state === 'reconnect' ? 'Reconnectez le compte.' : a.state === 'pending' ? 'Terminez la connexion dans votre navigateur.' : null,
  });

  /** Comptes de ce poste à reconnecter : un agenda relié par l'un d'eux ne peut plus être lu. */
  const lostAccounts = async (): Promise<Set<string>> =>
    new Set([...(await base['connectors.m365Accounts']({})), ...(await base['connectors.googleAccounts']({}))].filter((a) => a.state === 'reconnect' || a.state === 'disconnected').map((a) => a.id));

  async function entries(projectId?: string): Promise<Entry[]> {
    const p = projectId ? { projectId } : {};
    const s = ctx.requireSession();
    const locked = vaultLocked(ctx.secrets);
    const contacts = new Map(s.db.all<ConnectorContact & { id: string }>('SELECT id, transport, file_path, remote FROM connector_connections WHERE archived_at IS NULL').map((r) => [r.id, r]));
    const savedHere = (id: string) => {
      const contact = contacts.get(id);
      return !contact || connectorChosenHere(ctx.app.settings, s.info.id, id, contact);
    };
    const connections = (await base['connectors.list'](p)).map((c): Entry => {
      const needs = !!c.remote && c.remote.auth !== 'none';
      const login = c.login && c.login.state !== 'connected' ? 'Connectez-vous à l’outil.' : null;
      return {
        family: 'connection', id: c.id, label: c.label, what: c.remote ? 'Outil ou serveur' : c.kind === 'calendar' ? 'Fichier d’agenda' : 'Fichier d’échange', projectId: c.projectId, projectName: c.projectName, endsAt: null,
        canEnd: needs && !c.login, canCheck: true, watchable: watchable(c), locked: needs && locked,
        blocked: !savedHere(c.id) ? NOT_SAVED_HERE : (login ?? (needs && !c.login && !c.hasSecret ? 'Saisissez le mot de passe ou le jeton.' : null)),
      };
    });
    const own = ownAgendas(s);
    const read = await base['connectors.agendaConnections'](p);
    const lost = read.some((a) => a.accountId) ? await lostAccounts() : new Set<string>();
    const agendas = read.map((a): Entry => ({
      family: 'agenda', id: a.id, label: a.label, what: AGENDA_WHAT[a.provider], projectId: a.projectId, projectName: a.projectName, endsAt: null, canEnd: a.secret !== 'none' && own.has(a.id), canCheck: own.has(a.id), watchable: own.has(a.id),
      locked: a.secret === 'locked' || (a.secret === 'none' && !a.server && locked),
      blocked: !own.has(a.id) ? 'Relié sous un autre profil : cette personne seule peut le lire.' : a.secret === 'missing' ? 'Saisissez le mot de passe de l’agenda.' : a.account?.removed ? 'Choisissez un autre compte dans les réglages de l’agenda.' : a.accountId && lost.has(a.accountId) ? `Reconnectez le compte « ${a.account?.label ?? ''} ».` : null,
    }));
    const mails = (await base['connectors.mailAccounts'](p)).filter((m) => !m.archivedAt).map((m): Entry => {
      const needs = !!m.imap || !!m.smtp?.username;
      return {
        family: 'mail', id: m.id, label: m.label, what: 'Messagerie', projectId: m.projectId, projectName: ctx.requireSession().projects.get(m.projectId).name, endsAt: m.login?.endsAt ?? null, canEnd: needs && !m.login, canCheck: true, watchable: !!m.imap,
        locked: needs && locked,
        blocked: !needs || m.hasSecret ? null : m.login ? 'Reconnectez le compte.' : 'Saisissez le mot de passe de la messagerie.',
      };
    });
    const channels = (await base['connectors.channels'](p)).map((c): Entry => ({
      family: 'channel', id: c.id, label: c.label, what: 'Canal de discussion', projectId: c.projectId, projectName: c.projectName, endsAt: null, canEnd: false, watchable: false,
      // Le vérifier publierait un message.
      canCheck: false, locked, blocked: c.ready ? null : 'Saisissez l’adresse du canal.',
    }));
    if (projectId) return [...connections, ...agendas, ...mails, ...channels];
    return [
      ...connections, ...agendas, ...mails, ...channels,
      ...(await base['connectors.m365Accounts']({})).map((a) => account('m365', 'Compte Microsoft 365', a)),
      ...(await base['connectors.googleAccounts']({})).map((a) => account('google', 'Compte Google', a)),
      ...(await base['connectors.storageAccounts']({})).map((a): Entry => ({
        family: 'storage', id: a.id, label: a.label, what: 'Dossier partagé', projectId: null, projectName: null, endsAt: null, canEnd: true, watchable: false,
        canCheck: a.mine && a.secret === 'ok', locked: a.secret === 'locked',
        blocked: !a.mine ? OTHER_PROFILE : a.secret === 'absent' || a.secret === 'reenter' ? 'Saisissez le mot de passe du dossier.' : null,
      })),
    ];
  }

  function shown(e: Entry, r: CheckRow | undefined): ConnectionHealth {
    const lastOkAt = r?.last_ok_at ?? null;
    const lastError = r?.last_error_at ? { at: r.last_error_at, message: r.last_error ?? '' } : null;
    const endsOn = r?.ends_on ?? null;
    const { blocked, locked, watchable: canWatch, ...rest } = e;
    const lost = lastError && e.family === 'agenda' ? lostAgenda(lastError.message) : null;
    const health = healthOf({ blocked, locked, lastOkAt, lastError, lost, endsAt: e.endsAt, endsOn, now: ctx.requireSession().clockNow() });
    return {
      ...rest,
      ...health,
      todo: canWatch && stoppedReason(e, r) ? `${health.todo} Les changements ne sont plus annoncés d’ici là.` : health.todo,
      lastOkAt,
      lastError,
      endsOn,
      watch: canWatch ? !!r?.watch : null,
      change: r?.changed_at && canWatch ? { at: r.changed_at, count: r.changed_count === null ? null : Number(r.changed_count) } : null,
    };
  }

  /** Ce qui empêche de relire une connexion surveillée ; `null` : rien, ou un coffre fermé, qui se rouvre sans qu'on l'annonce. */
  function stoppedReason(e: Entry, r: CheckRow | undefined): string | null {
    // Un projet clôturé n'est plus relu : rien à reconnecter.
    if (!r?.watch || e.locked || (e.projectId && ctx.requireSession().projects.get(e.projectId).status !== 'active')) return null;
    // Une boîte ouverte par un compte n'a pas de mot de passe à saisir.
    const again = e.family === 'mail' && !e.canEnd ? 'Accès refusé : reconnectez le compte.' : 'Mot de passe ou jeton refusé : saisissez le nouveau.';
    return e.blocked ?? (stoppedByRefusal(r) ? again : lostWatch(r));
  }

  async function list(projectId?: string): Promise<ConnectionHealth[]> {
    const s = ctx.requireSession();
    const known = new Map(checkRows(s).map((r) => [`${r.family}:${r.target_id}`, r]));
    return (await entries(projectId)).map((e) => shown(e, known.get(`${e.family}:${e.id}`))).sort((a, b) => healthRank(a.state) - healthRank(b.state));
  }

  async function one(p: { family: ConnectionFamily; id: string }): Promise<Entry> {
    const found = (await entries()).find((e) => e.family === p.family && e.id === p.id);
    if (!found) throw new PosError('NOT_FOUND', 'Cette connexion n’existe plus sur cet ordinateur.');
    return found;
  }
  const again = async (p: { family: ConnectionFamily; id: string }) => shown(await one(p), checkRow(ctx.requireSession(), p.family, p.id));

  /** Lecture propre à chaque famille : rien n'est écrit nulle part. */
  async function check(e: Entry): Promise<void> {
    const p = { id: e.id };
    const s = ctx.requireSession();
    // Vérifier n'est pas comparer : la personne n'a rien vu du contenu, un avis attend toujours.
    if (e.family === 'agenda') {
      await base['connectors.agendaAnalyse'](p);
      noteOk(s, 'agenda', e.id);
    } else if (e.family === 'mail') await wrapped['connectors.mailTest'](p);
    else if (e.family === 'm365') await wrapped['connectors.m365Test'](p);
    else if (e.family === 'google') await wrapped['connectors.googleTest'](p);
    else if (e.family === 'storage') await wrapped['connectors.storageTest'](p);
    // Une analyse, comme la personne la demanderait : elle dit aussi un réglage qui ne va plus.
    else {
      const a = await base['connectors.analyse'](p);
      if (!s.isClosed) noteAnalysis(s, a);
    }
  }

  return {
    ...wrapped,
    'connectors.health': (p) => list(p?.projectId),
    'connectors.healthCheck': async (p) => {
      const s = ctx.requireSession();
      const e = await one(p);
      if (!e.canCheck) throw new PosError('VALIDATION', e.family === 'channel' ? 'Un canal ne se vérifie qu’en y publiant un message : utilisez « Envoyer ».' : (e.blocked ?? 'Cette connexion ne peut pas être vérifiée maintenant.'));
      try {
        await check(e);
      } catch (error) {
        // Coffre verrouillé (l'écran propose de le déverrouiller, puis rejoue le geste) ou refus de Project OS : dit à la personne.
        if (s.isClosed || !noteReadError(s, e.family, e.id, error)) throw error;
      }
      return again(p);
    },
    'connectors.healthWatch': async (p) => {
      const e = await one(p);
      if (!e.watchable) throw new PosError('VALIDATION', 'Project OS ne peut pas surveiller cette connexion.');
      const s = ctx.requireSession();
      setWatch(s, p.family, p.id, p.watch);
      // Le relevé de départ est pris tout de suite : un changement fait dès maintenant sera annoncé.
      if (p.watch) await lookAt(s, base, ctx, checkRow(s, p.family, p.id)!);
      return again(p);
    },
    'connectors.healthSetEnd': async (p) => {
      await one(p);
      setEnd(ctx.requireSession(), p.family, p.id, p.endsOn);
      return again(p);
    },
    'connectors.healthChanges': async () => {
      const s = ctx.requireSession();
      // Rien de surveillé, cas ordinaire : aucune liste à lire.
      const watched = new Map(checkRows(s).filter((r) => r.watch).map((r) => [`${r.family}:${r.target_id}`, r]));
      if (watched.size === 0) return [];
      return (await entries()).flatMap((e): ConnectionChange[] => {
        const r = watched.get(`${e.family}:${e.id}`);
        if (!r || !e.watchable || !e.projectId) return [];
        const row = { family: e.family, id: e.id, label: e.label, projectId: e.projectId, projectName: e.projectName ?? '' };
        const stopped = stoppedReason(e, r);
        return [
          ...(stopped ? [{ ...row, at: r.last_error_at ?? r.looked_at ?? s.clockNow(), count: null, stopped }] : []),
          ...(r.changed_at ? [{ ...row, at: r.changed_at, count: r.changed_count === null ? null : Number(r.changed_count), stopped: null }] : []),
        ];
      });
    },
    'connectors.healthSeen': (p) => ({ seen: dismissChange(ctx.requireSession(), p.family, p.id) }),
  };
}
