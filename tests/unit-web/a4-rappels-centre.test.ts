/**
 * A4 — rappels (UC-15, UC-20, UC-29), interface : le centre de notifications. Libellés, groupes dans l'ordre, groupes
 * vides omis, état vide, pastille égale au nombre de lignes, itinéraire de chaque ligne, zone des réglages (désactivée
 * hors application desktop), aucun « (s) ».
 */
import { dayInWords } from '../../src/renderer/components/dates';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ReminderLine, Reminders } from '../../src/core/reminders/compute';
import { ReminderPanel } from '../../src/renderer/features/reminders/ReminderCenter';
import {
  REMINDERS_EMPTY,
  SETTINGS_NOTE,
  STATION_NOTE,
  badgeName,
  buttonCount,
  centerGroups,
  dueLabel,
  lineRoute,
} from '../../src/renderer/features/reminders/reminders-model';

const line = (over: Partial<ReminderLine> & Pick<ReminderLine, 'group'>): ReminderLine => ({
  projectId: 'p1',
  projectName: 'Alpha',
  itemId: 'i1',
  ref: 'A-1',
  title: 'Relancer le fournisseur',
  date: '2026-10-25',
  days: -3,
  phaseKey: null,
  ...over,
});

function reminders(lines: ReminderLine[]): Reminders {
  const keys = ['overdue', 'milestones', 'meetings', 'soon', 'decisions'] as const;
  const counts = Object.fromEntries(keys.map((k) => [k, lines.filter((l) => l.group === k).length])) as Reminders['counts'];
  return { groups: keys.map((key) => ({ key, lines: lines.filter((l) => l.group === key) })), counts, total: lines.length };
}

describe('libellés d’échéance', () => {
  it('en toutes lettres', () => {
    expect(dueLabel(-3)).toBe('en retard de 3 jours');
    expect(dueLabel(-1)).toBe('en retard de 1 jour');
    expect(dueLabel(0)).toBe('aujourd’hui');
    expect(dueLabel(1)).toBe('demain');
    expect(dueLabel(2)).toBe('dans 2 jours');
    expect(dueLabel(null)).toBe('sans date');
  });
  it('la date du jour en toutes lettres', () => {
    expect(dayInWords('2026-10-28')).toBe('mercredi 28 octobre 2026');
  });
  it('nom de la pastille : le nombre écrit', () => {
    expect(badgeName(3)).toBe('Rappels du jour : 3');
    expect(badgeName(0)).toBe('Rappels du jour : aucun');
  });
});

describe('groupes du centre', () => {
  it('cinq groupes dans l’ordre, groupes vides omis', () => {
    const r = reminders([
      line({ group: 'decisions', itemId: 'd', ref: 'D-1', date: null, days: null }),
      line({ group: 'overdue' }),
      line({ group: 'meetings', itemId: 'm', ref: 'R-1', date: '2026-10-29', days: 1 }),
    ]);
    expect(centerGroups(r).map((g) => g.label)).toEqual(['En retard', 'Réunions', 'Décisions à prendre']);
    const all = centerGroups(reminders(['overdue', 'milestones', 'meetings', 'soon', 'decisions'].map((group) => line({ group: group as ReminderLine['group'], itemId: group }))));
    expect(all.map((g) => g.label)).toEqual(['En retard', 'Jalons', 'Réunions', 'Échéances proches', 'Décisions à prendre']);
  });
  it('itinéraire : élément = sa fiche ; jalon de phase = onglet « Phases et jalons »', () => {
    expect(lineRoute(line({ group: 'overdue' }))).toEqual({ kind: 'project', projectId: 'p1', itemId: 'i1' });
    expect(lineRoute(line({ group: 'milestones', itemId: null, ref: null, phaseKey: 'p2' }))).toEqual({ kind: 'project', projectId: 'p1', tab: 'phases' });
  });
});

describe('nombre du bouton et phrase du panneau : un seul calcul', () => {
  const of = (key: ReminderLine['group'], n: number) => Array.from({ length: n }, (_, i) => line({ group: key, itemId: `${key}${i}` }));
  it('rappels demandés compris dans le nombre et dans la phrase ; seuls, sans parler des projets', () => {
    expect(buttonCount(reminders([...of('overdue', 309), ...of('meetings', 2), ...of('soon', 50), ...of('decisions', 4)]), 1)).toEqual({
      total: 366,
      text: 'Le nombre 366 du bouton additionne : 309 en retard, 2 réunions, 50 échéances proches, 4 décisions à prendre, 1 rappel demandé. Il compte tous vos projets actifs, pas seulement ce qui vous concerne.',
    });
    expect(buttonCount(reminders([]), 2)).toEqual({ total: 2, text: 'Le nombre 2 du bouton additionne : 2 rappels demandés.' });
    expect(buttonCount(reminders([]))).toEqual({ total: 0, text: null });
  });
  it('toutes les combinaisons : la somme écrite est le nombre du bouton', () => {
    const keys = ['overdue', 'milestones', 'meetings', 'soon', 'decisions'] as const;
    for (let mask = 1; mask < 64; mask += 1) {
      const { total, text } = buttonCount(reminders(keys.flatMap((k, i) => ((mask >> i) & 1 ? of(k, i + 1) : []))), (mask >> 5) & 1 ? 7 : 0);
      const [said, ...parts] = [...text!.matchAll(/\d+/g)].map(Number);
      expect([said, parts.reduce((a, b) => a + b, 0)], text!).toEqual([total, total]);
    }
  });
});

describe('panneau « Rappels du jour » (rendu statique)', () => {
  const settings = { available: true, enabled: true, frequency: 'launch' as const, hour: 9, background: false };
  const render = (r: Reminders, s = settings, extra: { skipped?: { failed: number; phases: number } } = {}) =>
    renderToStaticMarkup(
      createElement(ReminderPanel, {
        reminders: r,
        today: '2026-10-28',
        settings: s,
        skipped: extra.skipped ?? { failed: 0, phases: 0 },
        onOpen: () => undefined,
        onSettings: () => undefined,
        settingsError: null,
      }),
    );

  it('état vide : « Rien à signaler aujourd’hui. »', () => {
    const html = render(reminders([]));
    expect(html).toContain(REMINDERS_EMPTY);
    expect(REMINDERS_EMPTY).toBe('Rien à signaler aujourd’hui.');
    expect(html).toContain('mercredi 28 octobre 2026');
  });

  it('un rappel demandé ou une nouveauté « Pour vous » : jamais « Rien à signaler »', () => {
    const props = { reminders: reminders([]), today: '2026-10-28', settings, skipped: { failed: 0, phases: 0 }, onOpen: () => undefined, onSettings: () => undefined, settingsError: null };
    const asked = renderToStaticMarkup(createElement(ReminderPanel, { ...props, count: buttonCount(reminders([]), 1) }));
    expect(asked).toContain('Le nombre 1 du bouton additionne : 1 rappel demandé.');
    expect(asked).not.toContain(REMINDERS_EMPTY);
    expect(renderToStaticMarkup(createElement(ReminderPanel, { ...props, forYou: 2 }))).not.toContain(REMINDERS_EMPTY);
  });

  it('lignes : référence et titre, projet, échéance en toutes lettres', () => {
    const html = render(reminders([line({ group: 'overdue' }), line({ group: 'soon', itemId: 'i2', ref: 'A-2', title: 'Écrire la note', date: '2026-10-30', days: 2 })]));
    expect(html).toContain('A-1');
    expect(html).toContain('Relancer le fournisseur');
    expect(html).toContain('Alpha');
    expect(html).toContain('en retard de 3 jours');
    expect(html).toContain('dans 2 jours');
    expect(html).toContain('Échéances proches');
  });

  it('réglages : case, deux choix, phrases ; aucun « (s) »', () => {
    const html = render(reminders([]));
    expect(html).toContain('Réglages des rappels');
    expect(html).toContain('Notification de bureau');
    expect(html).toContain('Au lancement de l’application');
    expect(html).toContain('Une fois par jour');
    expect(html).toContain(SETTINGS_NOTE);
    expect(SETTINGS_NOTE).toBe('Les rappels ne s’affichent que lorsque l’application est ouverte. Rien n’est envoyé hors de ce poste.');
    expect(html).toContain(STATION_NOTE);
    expect(STATION_NOTE).toBe('Ce réglage vaut pour ce poste.');
    expect(html).not.toMatch(/\(s\)/);
    expect(html).not.toMatch(/<input[^>]*disabled/);
  });

  it('hors application de bureau : zone des réglages désactivée et dite', () => {
    const html = render(reminders([]), { available: false, enabled: true, frequency: 'launch', hour: 9, background: false });
    expect(html.match(/<input[^>]*disabled/g)?.length).toBe(4); // interrupteur, deux fréquences, arrière-plan (EP-14)
    expect(html).toMatch(/<select[^>]*aria-label="Heure du rappel quotidien"[^>]*disabled/);
    expect(html).toContain('ne sont disponibles que dans l’application de bureau');
  });

  it('lectures sautées : dites au lieu d’une liste vide trompeuse', () => {
    const html = render(reminders([]), settings, { skipped: { failed: 1, phases: 0 } });
    expect(html).toContain('La lecture de 1 projet a échoué : ses rappels ne sont pas comptés.');
    expect(html).not.toContain(REMINDERS_EMPTY);
  });
});
