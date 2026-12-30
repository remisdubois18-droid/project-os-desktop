/** D-1100 à D-1108 — règles pures : temps du jour, lien d'une fiche, demandes de Windows, favoris, champs remplis plus tard, exemple. */
import { describe, expect, it, vi } from 'vitest';
import { dictatedPhrase } from '../../src/backend/modules/providers/dictate';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { findType } from '../../src/core/domain/method-model';
import { dayLoad, meetingMinutes } from '../../src/core/domain/day-load';
import { exampleProject } from '../../src/core/domain/example-project';
import { filledLater } from '../../src/core/domain/filled-later';
import { itemLink, launchRequestOf, parseLaunchRequest, readItemLink } from '../../src/core/ui/launch-request';
import { LAUNCH_WAIT_MS, LaunchRequests, registerWithWindows } from '../../src/main/launch-requests';

const P = '018f0000-0000-7000-8000-000000000001';
const I = '018f0000-0000-7000-8000-000000000002';

describe('D-1100 — temps libre du jour', () => {
  it('deux réunions qui se chevauchent ne comptent pas deux fois ; une fin avant le début ne compte pas', () => {
    expect(meetingMinutes([{ start: '09:00', end: '10:00' }, { start: '09:30', end: '10:30' }, { start: '14:00', end: '13:00' }])).toBe(90);
  });
  it('une réunion rangée dans le plan compte par ses heures ; sans heures, elle est dite à part', () => {
    const load = dayLoad([{ id: 'a', minutes: 60 }, { id: 'm', minutes: 15 }, { id: 'b', minutes: null }], [{ id: 'm', hours: { start: '09:00', end: '10:00' } }, { id: 'n' }], 420);
    expect(load).toEqual({ planned: 60, meetings: 60, untimed: 1, free: 300 });
    expect(dayLoad([{ id: 'a', minutes: 500 }], [], 420).free).toBe(-80);
  });
});

describe('D-1105, D-1106 — demandes venues de Windows', () => {
  it('un lien se relit à l’identique ; tout le reste est refusé', () => {
    expect(readItemLink(` ${itemLink(P, I)} `)).toEqual({ kind: 'item', projectId: P, itemId: I });
    for (const bad of ['', `project-os://fiche/${P}`, `project-os://autre/${P}/${I}`, `project-os://fiche/${P}/${I}?x=1`, `project-os://fiche/../${I}`, `https://fiche/${P}/${I}`]) expect(readItemLink(bad), bad).toBeNull();
  });
  it('un lien mal formé ne laisse pas passer le geste qui l’accompagne', () => {
    expect(launchRequestOf(['app.exe', '--geste=journee'])).toEqual({ kind: 'day' });
    expect(launchRequestOf(['app.exe', '--', 'project-os:rien', '--geste=ajouter'])).toBeNull();
    expect(launchRequestOf(['app.exe', '--geste=constructor'])).toBeNull();
    expect(launchRequestOf(['app.exe'])).toBeNull();
  });
  it('message relu par l’écran : un genre inconnu ou un identifiant inventé ne passe pas', () => {
    expect(parseLaunchRequest({ kind: 'search' })).toEqual({ kind: 'search' });
    expect(parseLaunchRequest({ kind: 'item', projectId: P, itemId: I })).toEqual({ kind: 'item', projectId: P, itemId: I });
    for (const bad of [null, 'day', {}, { kind: 'purge' }, { kind: 'item', projectId: 'x', itemId: I }]) expect(parseLaunchRequest(bad)).toBeNull();
  });

  const setup = () => {
    const s = { open: false, now: 0 };
    const deps = { workspaceOpen: () => s.open, showMainWindow: vi.fn(), addTask: vi.fn(), tellHost: vi.fn(() => true), now: () => s.now };
    return { s, deps, requests: new LaunchRequests(deps) };
  };
  it('Espace de travail fermé : la demande attend qu’il s’ouvre, une fois, cinq minutes au plus', () => {
    const { s, deps, requests } = setup();
    expect(requests.from(['app.exe', itemLink(P, I)])).toBe(true);
    expect(deps.tellHost).not.toHaveBeenCalled();
    s.open = true;
    requests.hostReady();
    requests.hostReady();
    expect(deps.tellHost).toHaveBeenCalledTimes(1);
    s.open = false;
    requests.from(['app.exe', '--geste=journee']);
    s.open = true;
    s.now = LAUNCH_WAIT_MS + 1;
    requests.hostReady();
    expect(deps.tellHost).toHaveBeenCalledTimes(1);
  });
  it('« Ajouter une tâche » ouvre la petite fenêtre, sans montrer l’application ; un lancement ordinaire ne demande rien', () => {
    const { deps, requests } = setup();
    expect(requests.from(['app.exe', '--geste=ajouter'])).toBe(true);
    expect(deps.addTask).toHaveBeenCalledTimes(1);
    expect(deps.showMainWindow).not.toHaveBeenCalled();
    expect(requests.from(['app.exe'])).toBe(false);
  });
  it('inscription auprès de Windows : trois gestes, et ce qui suit « -- » n’est jamais une option ; un refus ne gêne pas', () => {
    const app = { setUserTasks: vi.fn(() => true), setAsDefaultProtocolClient: vi.fn(() => true) };
    registerWithWindows(app, 'C:\\app.exe');
    expect((app.setUserTasks.mock.calls as unknown as [{ arguments: string }[]][])[0]![0].map((t) => launchRequestOf([t.arguments])?.kind)).toEqual(['add', 'day', 'search']);
    expect(app.setAsDefaultProtocolClient).toHaveBeenCalledWith('project-os', 'C:\\app.exe', ['--']);
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    app.setUserTasks.mockImplementation(() => { throw new Error('non'); });
    expect(() => registerWithWindows(app, 'x')).not.toThrow();
    said.mockRestore();
  });
});

describe('D-1108 — champs remplis plus tard', () => {
  it('la réserve range « Levée le » et l’endroit sur le plan ; l’action n’a rien à ranger', () => {
    const of = (key: string) => [...filledLater(phasesMethod, findType(phasesMethod, key)!)].sort();
    expect(of('reserve')).toEqual(['endroit_plan', 'levee_le']);
    expect(of('action')).toEqual([]);
    expect(of('facture')).toContain('date_paiement');
  });
  it('un champ obligatoire n’est jamais rangé', () => {
    const type = { key: 't', fields: [{ key: 'a', label: 'A', type: 'date' as const, required: true, description: 'Rempli par « X ».' }, { key: 'b', label: 'B', type: 'date' as const, description: 'Rempli par « X ».' }] };
    expect([...filledLater({}, type)]).toEqual(['b']);
  });
});

it('D-1102 — l’exemple n’emploie que des champs et des statuts de la « Méthode simple »', () => {
  const x = exampleProject('2026-12-29', 'Camille');
  for (const i of x.items) {
    const type = findType(simpleMethod, i.typeKey)!;
    for (const k of Object.keys(i.fields)) expect(type.fields.map((f) => f.key), `${i.title} : ${k}`).toContain(k);
  }
  expect(exampleProject('2026-12-29', null).items.every((i) => !('responsable' in i.fields))).toBe(true);
});

it('D-1294 — l’exemple ne pose rien un week-end ni un jour férié, et garde ses dates dans l’ordre', () => {
  // Du 21/12 au 10/01 : Noël, le 1er janvier et trois week-ends.
  for (let d = 21; d <= 31; d += 1) {
    const x = exampleProject(`2026-12-${d}`, null);
    const dates = [...x.items.flatMap((i) => [i.fields.debut, i.fields.echeance, i.fields.date_limite]), x.meeting.date].filter((v): v is string => typeof v === 'string' && v !== `2026-12-${d}`);
    for (const date of dates) {
      expect([0, 6], date).not.toContain(new Date(`${date}T00:00:00Z`).getUTCDay());
      expect(['2026-12-25', '2027-01-01'], date).not.toContain(date);
    }
    for (const i of x.items) if (i.fields.debut && i.fields.echeance) expect(String(i.fields.debut) <= String(i.fields.echeance), i.title).toBe(true);
  }
});

it('D-1104 — phrase dictée : une seule ligne, sans le point final', () => {
  expect(dictatedPhrase(' Appeler Paul\n demain. ')).toBe('Appeler Paul demain');
  expect(dictatedPhrase('Voir plus tard...')).toBe('Voir plus tard...');
  expect(dictatedPhrase('  ')).toBe('');
});
