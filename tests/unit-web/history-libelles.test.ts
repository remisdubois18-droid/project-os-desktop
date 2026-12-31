/**
 * MC18-R-3 (coordination) : libellés d'historique des actions inscrites par le backend. La remise en attente d'une
 * décision locale remplacée par celle du point (`reset_from_point`, K-15) et le rôle de projet attribué ou retiré
 * (`role_assigned`) s'affichaient sous leur nom technique dans le Journal et l'historique du projet.
 * Garde-fou (MC26-COORD-6, -7) : toute action inscrite à l'historique par le backend, écrite en littéral
 * (`action: '…'`) ou passée telle quelle à une aide d'écriture du module (`this.record(x, '…', …)` dont l'aide transmet
 * `action` sans préfixe), a un libellé au Journal et dans l'historique d'un projet.
 */
import { describe, expect, it } from 'vitest';
import { ACTION_LABELS as JOURNAL_LABELS, journalActionText, UNKNOWN_ACTION_LABEL } from '../../src/renderer/features/projects/action-labels';
import { actionLabel, describeProjectEvent } from '../../src/renderer/features/projects/history-text';
import type { HistoryEvent } from '../../src/core/contracts/entities';

const sources = import.meta.glob('../../src/backend/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Aide d'écriture du module qui transmet son argument `action` tel quel à `this.s.record` (sans préfixe de module). */
const RAW_HELPER = /private record\([^)]*\baction: string[^)]*\)[^{]*\{\s*this\.s\.record\(\{[^}]*\baction[,\s]/;

/** Actions inscrites à l'historique. */
function recordedActions(): Map<string, string> {
  const found = new Map<string, string>();
  const add = (a: string, file: string) => {
    if (!found.has(a)) found.set(a, file);
  };
  for (const [file, text] of Object.entries(sources)) {
    const rawHelper = RAW_HELPER.test(text);
    for (const m of text.matchAll(/\baction: '([a-z_]+)'/g)) add(m[1]!, file);
    // Aide du module : premier argument simple, composé ou appel sans virgule (`r`, `r.id`, `this.row(id)`), appel
    // éventuellement écrit sur plusieurs lignes (MC26-COORD-11, -13). Restent non lus : action en variable, en ternaire,
    // en 4ᵉ argument, insérée en SQL, ou premier argument qui contient une virgule ; nouveau préfixe de module sans
    // libellé de module non signalé.
    if (rawHelper) for (const m of text.matchAll(/\bthis\.record\(\s*[\w.]+(?:\([^(),]*\))?,\s*'([a-z_]+)'/g)) add(m[1]!, file);
  }
  return found;
}

const event = (action: string) => ({ action }) as HistoryEvent;

describe('libellés d’historique (MC18-R-3)', () => {
  it('remise en attente reçue du point et rôle de projet : libellés au Journal et à l’historique du projet', () => {
    expect(journalActionText('reset_from_point')).toBe('Décision remise en attente (décision reçue du point)');
    expect(actionLabel(event('reset_from_point'))).toBe('décision remise en attente (décision reçue du point)');
    expect(journalActionText('role_assigned')).toBe('Rôle de projet (attribution ou retrait)');
    expect(actionLabel(event('role_assigned'))).toBe('rôle de projet (attribution ou retrait)');
  });

  it('l’historique du projet reprend le libellé du Journal en minuscule initiale (messagerie d’un projet)', () => {
    expect(actionLabel(event('secret_set'))).toBe('secret enregistré');
    expect(actionLabel(event('policy_set'))).toBe('politique d’écriture');
    expect(actionLabel(event('created'))).toBe('création');
    expect(actionLabel(event('meetings.agenda_added'))).toBe('réunion');
  });

  it('partage des transcriptions : libellés propres au genre d’élément, sans changer le sens des mêmes actions ailleurs (M-17)', () => {
    const ev = (entityKind: string, action: string) => ({ entityKind, action }) as HistoryEvent;
    expect(journalActionText('accepted', 'recording_share_grant')).toBe('Demande de partage acceptée');
    expect(actionLabel(ev('recording_share_grant', 'accepted'))).toBe('demande de partage acceptée');
    expect(journalActionText('accepted', 'proposal')).toBe('Proposition acceptée');
    expect(actionLabel(ev('proposal', 'accepted'))).toBe('proposition acceptée');
    expect(journalActionText('set', 'recording_share_authorization')).toBe('Autorisation de partage réglée');
    expect(journalActionText('refused', 'recording_share_grant')).toBe('Demande refusée');
    expect(journalActionText('purged', 'recording_share')).toBe('Partage supprimé partout');
    expect(journalActionText('consent_withdrawn', 'recording_share')).toBe('Partage arrêté (accord retiré)');
    expect(journalActionText('retired', 'recording_share')).toBe('Copie échue retirée');
    expect(journalActionText('gap')).toBe('Écart avec le point');
    expect(actionLabel(ev('recording_share_gap', 'updated'))).toBe('écart avec le point');
    expect(actionLabel(ev('item', 'updated'))).toBe('modification');
  });

  it('aides d’écriture : celles qui transmettent l’action telle quelle sont lues, celles qui la préfixent non', () => {
    const helpers = Object.entries(sources).filter(([, t]) => RAW_HELPER.test(t)).map(([f]) => f.replace(/^.*src\/backend\//, ''));
    expect(helpers).toEqual(expect.arrayContaining(['modules/connectors/mail-service.ts', 'modules/providers/service.ts']));
    expect(helpers).not.toContain('modules/meetings/service.ts');
    expect(helpers).not.toContain('modules/meetings/service-base.ts');
  });

  it('toute action inscrite par le backend a un libellé au Journal et dans l’historique du projet', () => {
    const actions = recordedActions();
    expect(actions.size).toBeGreaterThan(20);
    for (const a of ['role_assigned', 'sent', 'send_failed', 'proposed', 'tested', 'key_set']) expect(actions.has(a), a).toBe(true);
    const missing = [...actions].filter(([a]) => !JOURNAL_LABELS[a] || actionLabel(event(a)) === a).map(([a, f]) => `${a} (${f})`);
    expect(missing).toEqual([]);
  });
  it('D-1517 : une action d’un module (« survey.… ») a un libellé, au Journal comme dans l’historique du projet, jamais son code', () => {
    const actions = new Map<string, string>();
    for (const [file, text] of Object.entries(sources)) {
      for (const m of text.matchAll(/\brecord\(\{[^;]*?\baction: (?:'([a-zA-Z_]+\.[a-zA-Z_.]+)'|`([a-zA-Z_]+)\.)/g)) actions.set(m[1] ?? `${m[2]}.x`, file);
    }
    expect(actions.size).toBeGreaterThan(40);
    for (const a of ['survey.x', 'communications.sent', 'resources.updated', 'runsheet.x']) expect([...actions.keys()].some((k) => k.split('.')[0] === a.split('.')[0]), a).toBe(true);
    // Un module dont chaque action a son libellé n'a pas besoin d'un nom de module : l'action composée (« .x ») y est couverte par eux.
    const known = (a: string) => (a.endsWith('.x') ? Object.keys(JOURNAL_LABELS).some((k) => k.startsWith(a.slice(0, -1))) : false) || journalActionText(a) !== UNKNOWN_ACTION_LABEL;
    expect([...actions].filter(([a]) => !known(a)).map(([a, f]) => `${a} (${f})`)).toEqual([]);
    expect(actionLabel(event('survey.answered'))).toBe('sondage');
    expect(actionLabel(event('extensions.x'))).toBe('extension');
    expect(actionLabel(event('module_inconnu.fait'))).toBe('autre changement');
    expect(actionLabel(event('inconnue'))).toBe('autre changement');
    expect(journalActionText('inconnue')).toBe('Autre changement');
  });

  it('D-1517 : la fiche projet dit ce qui a changé par son libellé, jamais par son code', () => {
    const definition = { phases: [{ key: 'etude', label: 'Étude' }], projectRoles: [{ key: 'chef', label: 'Chef de projet' }], projectFields: [{ key: 'budget', label: 'Budget prévu', type: 'number' }], objectTypes: [], workflows: [] };
    const detail = (action: string, fields: string[]) =>
      describeProjectEvent({ entityKind: 'project', entityId: 'p', action, changes: fields.map((field) => ({ field, before: null, after: 'x' })), data: null } as unknown as HistoryEvent, { definition } as never, new Map()).detail;
    expect(detail('updated', ['name', 'fields.budget', 'fields.retire', 'fields.autre'])).toBe('Nom, Budget prévu, Autre information');
    expect(detail('milestone_planned', ['phases.etude.plannedEnd', 'phases.partie.plannedEnd'])).toBe('Fin prévue de l’étape « Étude », Fin prévue de l’étape « supprimée »');
    expect(detail('role_assigned', ['roles.chef', 'roles.chef.accountId'])).toBe('Rôle « Chef de projet »');
    expect(detail('closed', [])).toBe('clôture');
  });

  it('D-1517 : l’historique du projet dit le changement d’un élément comme sa fiche, jamais par son code', () => {
    const definition = { phases: [], objectTypes: [{ key: 'action', label: 'Action', fields: [{ key: 'charge', label: 'Charge', type: 'number' }] }], workflows: [] };
    const items = new Map([['a1', { id: 'a1', ref: 'A-1', title: 'Relire', typeKey: 'action' }]]);
    const changes = [
      { field: 'percentComplete', before: null, after: 40 },
      { field: 'actualStart', before: null, after: '2026-12-01' },
      { field: 'fields.charge', before: 1, after: 2 },
      { field: 'fields.retire', before: null, after: 'x' },
    ];
    const ev = { entityKind: 'item', entityId: 'a1', action: 'updated', changes, data: null } as unknown as HistoryEvent;
    const said = '% achevé : 0 % → 40 % ; Début réel : (vide) → 01/12/2026 ; Charge : 1 → 2 ; Autre information : (vide) → x';
    expect(describeProjectEvent(ev, { definition } as never, items)).toEqual({ subject: 'A-1 « Relire »', detail: said });
  });

  it('gestes d’équipe (D-548) : l’historique du projet montre la phrase entière et un libellé propre', () => {
    const ev = { entityKind: 'team', entityId: 't', action: 'access_remove', changes: [], data: { summary: 'Ana a retiré l’accès de Cléo à « Site public »', lot: 'x 1' } } as unknown as HistoryEvent;
    expect(describeProjectEvent(ev, { definition: {} } as never, new Map())).toEqual({ subject: 'Équipe', detail: 'Ana a retiré l’accès de Cléo à « Site public »' });
    expect(actionLabel(ev)).toBe('accès retiré');
    for (const a of ['project_share', 'project_unshare', 'access_give', 'access_owner', 'profile_create', 'profile_change', 'profile_remove', 'act_void']) expect(journalActionText(a, 'team'), a).not.toBe(UNKNOWN_ACTION_LABEL);
  });
  it('modèles d’équipe de l’interface (U3) : libellés propres, jamais le code interne (REP-20261005-1415-U, U-13 (2))', () => {
    expect(journalActionText('ui.template.published', 'ui_template')).toBe('Modèle d’équipe publié');
    expect(journalActionText('ui.template.retired', 'ui_template')).toBe('Modèle d’équipe retiré');
    expect(actionLabel(event('ui.template.published'))).toBe('modèle d’équipe publié');
  });
});
