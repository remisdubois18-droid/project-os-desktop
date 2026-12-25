/**
 * Agendas Outlook simulés pour l'agenda dans les deux sens (D-586), posés sur le faux Graph de CONN-M365 par son crochet
 * `route` : liste des agendas, `calendarView`, événement lu, créé, modifié et retiré, avec `changeKey`. Aucun compte réel.
 */
import type { SimulatedM365 } from '../../fixtures/conn-m365/simulated-m365';

type Raw = Record<string, unknown> & { id: string; changeKey: string };

export interface AgendaGraph {
  events: Map<string, Raw>;
  /** Appelé avant chaque écriture (modification concurrente). */
  beforeWrite: ((id: string | null) => void) | null;
  /** Prochaine écriture : faite, puis connexion coupée. */
  cutAfterWrite: boolean;
  pageSize: number;
  add(e: { subject: string; start: string; end: string } & Record<string, unknown>): Raw;
  change(id: string, patch: Record<string, unknown>): void;
}

export const GRAPH_CALENDAR = 'agenda-projets';

export function attachAgendaGraph(sim: SimulatedM365): AgendaGraph {
  let n = 0;
  const g: AgendaGraph = {
    events: new Map(),
    beforeWrite: null,
    cutAfterWrite: false,
    pageSize: 2,
    add({ start, end, ...e }) {
      const zone = 'Romance Standard Time';
      const raw = { id: `ev-${++n}`, changeKey: `k${n}`, iCalUId: `uid-${n}`, bodyPreview: '', location: { displayName: '' }, isAllDay: false, isCancelled: false, isOrganizer: true, sensitivity: 'normal', type: 'singleInstance', start: { dateTime: `${start}:00.0000000`, timeZone: zone }, end: { dateTime: `${end}:00.0000000`, timeZone: zone }, ...e } as unknown as Raw;
      g.events.set(raw.id, raw);
      return raw;
    },
    change(id, patch) {
      g.events.set(id, { ...g.events.get(id)!, ...patch, changeKey: `k${++n}` });
    },
  };
  const shown = (e: Raw) => ({ '@odata.etag': `W/"${e.changeKey}"`, ...e });
  const missing = { status: 404, body: { error: { code: 'ErrorItemNotFound', message: 'introuvable' } } };
  sim.route = (method, u, headers, body) => {
    const base = `/v1.0/me/calendars/${GRAPH_CALENDAR}`;
    if (method === 'GET' && u.pathname === '/v1.0/me/calendars') return { status: 200, body: { value: [{ id: GRAPH_CALENDAR, name: 'Agenda des projets', canEdit: true }, { id: 'partage', name: 'Agenda partagé', canEdit: false }] } };
    if (method === 'GET' && u.pathname === `${base}/calendarView`) {
      const [from, to] = [u.searchParams.get('startDateTime')!, u.searchParams.get('endDateTime')!];
      const at = (e: Raw) => (e.start as { dateTime: string }).dateTime;
      const all = [...g.events.values()].filter((e) => at(e) >= from.slice(0, 19) && at(e) < to.slice(0, 19));
      const skip = Number(u.searchParams.get('$skip') ?? 0);
      const next = new URL(`${sim.graph}${u.pathname}${u.search}`);
      next.searchParams.set('$skip', String(skip + g.pageSize));
      return { status: 200, body: { value: all.slice(skip, skip + g.pageSize).map(shown), ...(skip + g.pageSize < all.length ? { '@odata.nextLink': next.toString() } : {}) } };
    }
    const one = new RegExp(`^${base}/events(?:/([^/]+))?$`).exec(u.pathname);
    if (!one) return null;
    const id = one[1] ? decodeURIComponent(one[1]) : null;
    if (method === 'GET' && !id) {
      const key = /ep\/value eq '([^']+)'/.exec(u.searchParams.get('$filter') ?? '')?.[1];
      const found = [...g.events.values()].filter((e) => (e.singleValueExtendedProperties as { value: string }[] | undefined)?.some((x) => x.value === key));
      return { status: 200, body: { value: found.map(shown) } };
    }
    if (method === 'GET') return id && g.events.has(id) ? { status: 200, body: shown(g.events.get(id)!) } : missing;
    g.beforeWrite?.(id);
    const cut = g.cutAfterWrite;
    g.cutAfterWrite = false;
    let answer: { status: number; body: unknown };
    if (method === 'POST' && !id) {
      const { start, end, ...rest } = JSON.parse(body) as { start: { dateTime: string }; end: { dateTime: string }; subject: string } & Record<string, unknown>;
      const raw = g.add({ start: start.dateTime.slice(0, 16), end: end.dateTime.slice(0, 16), ...rest });
      Object.assign(raw, { start, end, bodyPreview: (rest.body as { content: string }).content });
      answer = { status: 201, body: shown(raw) };
    } else if (!id || !g.events.has(id)) return missing;
    else if (headers['if-match'] !== `W/"${g.events.get(id)!.changeKey}"`) return { status: 412, body: { error: { code: 'ErrorIrresolvableConflict', message: 'changé' } } };
    else if (method === 'PATCH') {
      g.change(id, JSON.parse(body) as Record<string, unknown>);
      answer = { status: 200, body: shown(g.events.get(id)!) };
    } else {
      g.events.delete(id);
      answer = { status: 204, body: null };
    }
    return cut ? 'cut' : answer;
  };
  return g;
}
