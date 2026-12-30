/**
 * Partie locale de l'équipe simulée dans le processus principal (D-536) : les écrans se jouent sans second ordinateur ni dossier partagé.
 * Chaque réponse est posée par l'essai ; `next` est l'équipe lue ensuite. Les autres méthodes gardent leur vraie réponse. La preuve à
 * plusieurs postes, sans simulation, est le lot D-542.
 */
import type { ElectronApplication } from '@playwright/test';
import type { TeamActiveView, TeamExchangeView, TeamHealthView, TeamOverview, TeamProjectView, TeamSharedProjectView } from '../../../src/core/contracts/api/team';
import { IPC_INVOKE_CHANNEL } from '../../../src/core/contracts/bridge';
import type { TeamAccess } from '../../../src/core/contracts/team';
import { TEAM_BASE_PROFILES } from '../../../src/core/team/profiles';

export interface ReponseSimulee {
  data?: unknown;
  /** Refus lisible de la partie locale. */
  refus?: string;
  /** Équipe et échanges lus après ce geste. */
  next?: { 'team.overview'?: TeamOverview; 'team.exchange'?: TeamExchangeView; 'team.project'?: TeamProjectView };
}
export type Reponses = Record<string, ReponseSimulee>;
export interface AppelSimule {
  method: string;
  params: unknown;
}

/** État du dossier partagé (D-1042) : rien à regarder, sauf si l'essai en dit autrement. */
const SANTE: TeamHealthView = { version: '0.0.0', place: 'folder', measure: null, rereadAt: null, devices: [], expected: 0 };

export async function installerEquipe(app: ElectronApplication, reponses: Reponses): Promise<void> {
  await app.evaluate(
    ({ ipcMain }, [channel, initial]) => {
      const g = globalThis as unknown as { __equipe: { reponses: typeof initial; appels: { method: string; params: unknown }[] } };
      g.__equipe = { reponses: initial, appels: [] };
      const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
      const original = handlers.get(channel);
      if (!original) throw new Error('canal du pont introuvable');
      ipcMain.removeHandler(channel);
      ipcMain.handle(channel, (event, payload: { method: string; params?: unknown }) => {
        const r = g.__equipe.reponses[payload.method];
        if (!r) return original(event, payload);
        g.__equipe.appels.push({ method: payload.method, params: payload.params });
        for (const [method, data] of Object.entries(r.next ?? {})) g.__equipe.reponses[method] = { data };
        return r.refus === undefined ? { ok: true, data: r.data } : { ok: false, error: { code: 'CONFLICT', message: r.refus } };
      });
    },
    [IPC_INVOKE_CHANNEL, { 'team.health': { data: SANTE }, ...reponses } as Reponses] as const,
  );
}

export const repondre = (app: ElectronApplication, reponses: Reponses): Promise<void> =>
  app.evaluate((_e, r) => {
    const g = globalThis as unknown as { __equipe: { reponses: Record<string, unknown> } };
    Object.assign(g.__equipe.reponses, r);
  }, reponses);

/** Paramètres du dernier appel d'un geste ; `undefined` : jamais appelé. */
export const dernierAppel = (app: ElectronApplication, method: string): Promise<unknown> =>
  app.evaluate((_e, m) => (globalThis as unknown as { __equipe: { appels: { method: string; params: unknown }[] } }).__equipe.appels.filter((a) => a.method === m).at(-1)?.params, method);

const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const avant = (minutes: number): string => new Date(Date.now() - minutes * 60_000).toISOString();

export const ID = { camille: uuid(1), nadia: uuid(2), hugo: uuid(3), poste: uuid(11), portable: uuid(12), posteNadia: uuid(13), posteHugo: uuid(14), lecture: uuid(21), modification: uuid(22), suppression: uuid(23), invitation: uuid(31), demande: uuid(41), equipe: uuid(51) } as const;

export const DOSSIER = '\\\\serveur\\partage\\Équipe projets';

/** Adresse d'un petit serveur, telle que l'équipe la garde : sans le code d'installation. */
export const SERVEUR = `https://serveur-equipe:8743/#empreinte=${'ab12'.repeat(16)}`;

export const echange = (plus: Partial<TeamExchangeView> = {}): TeamExchangeView => ({ place: { kind: 'folder', folderPath: DOSSIER }, running: false, lastOkAt: avant(3), toSend: 0, waiting: 0, problem: null, ...plus });

/** Une ligne de « Projets partagés » : reçu ici, Camille en est responsable. */
export const projetVu = (plus: Partial<TeamSharedProjectView> & Pick<TeamSharedProjectView, 'id'>): TeamSharedProjectView => ({ name: 'Refonte du portail', here: true, ownerNames: ['Camille Martin'], ownerIds: [ID.camille], holderIds: [ID.camille, ID.nadia], canManage: true, access: [], canNameOwners: true, memberCount: 2, ...plus });

/** Un projet partagé par Camille, tel que l'équipe le liste. */
export const partage = (id: string, name: string, nadia: TeamAccess = { kind: 'none' }, plus: Partial<TeamSharedProjectView> = {}): TeamSharedProjectView => ({
  id,
  name,
  here: true,
  ownerNames: ['Camille Martin'],
  ownerIds: [ID.camille],
  holderIds: [ID.camille, ID.nadia],
  memberCount: nadia.kind === 'none' ? 1 : 2,
  canManage: true,
  canNameOwners: true,
  access: [{ memberId: ID.camille, access: { kind: 'owner' } }, { memberId: ID.nadia, access: nadia }, { memberId: ID.hugo, access: { kind: 'none' } }],
  ...plus,
});

/** Équipe d'exemple : Camille (cet ordinateur, administrateur), Nadia et Hugo. */
export function equipe(plus: Partial<TeamActiveView> = {}): TeamActiveView {
  return {
    kind: 'active',
    id: ID.equipe,
    name: 'Projets communs',
    admin: true,
    relink: null,
    closable: false,
    alone: false,
    members: [
      { id: ID.hugo, name: 'Hugo Bernard', personId: null, admin: false, founder: false, senior: false, me: false, suppliers: false, projectCount: 0, sheet: null, devices: [{ id: ID.posteHugo, label: 'Ordinateur de Hugo', here: false, addedAt: avant(9000), lastSeenAt: null }] },
      { id: ID.nadia, name: 'Nadia Leroy', personId: null, admin: false, founder: false, senior: false, me: false, suppliers: false, projectCount: 1, sheet: null, devices: [{ id: ID.posteNadia, label: 'Ordinateur de Nadia', here: false, addedAt: avant(9000), lastSeenAt: avant(12) }] },
      {
        id: ID.camille,
        name: 'Camille Martin',
        personId: null,
        admin: true,
        founder: true,
        senior: false,
        me: true,
        suppliers: true,
        projectCount: 1,
        sheet: null,
        devices: [
          { id: ID.poste, label: 'Ordinateur du bureau', here: true, addedAt: avant(9900), lastSeenAt: avant(3) },
          { id: ID.portable, label: 'Portable', here: false, addedAt: avant(5000), lastSeenAt: avant(1500) },
        ],
      },
    ],
    profiles: TEAM_BASE_PROFILES.map((p, i) => ({ id: uuid(21 + i), name: p.name, cells: p.cells, usedBy: i === 1 ? 1 : 0 })),
    projects: [],
    invitations: [],
    requests: [],
    returns: [],
    conflicts: [],
    restorable: [],
    disputes: [],
    ...plus,
  };
}
