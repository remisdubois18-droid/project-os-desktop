/** D-1447 : les sessions se comparent à leurs voisines seulement, avec le même résultat que deux à deux. */
import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/core/domain/dates';
import { sessionClashes, sessionClashText, type TrainingOverview } from '../../src/core/training';

type Session = TrainingOverview['courses'][number]['sessions'][number];
const session = (id: string, date: string | null, more: Partial<Session> = {}): Session =>
  ({ id, ref: id.toUpperCase(), cancelled: false, past: false, date, end: null, hours: '9 h – 12 h', trainer: null, registrations: [], ...more }) as Session;
const suivie = (sessions: Session[]) => ({ courses: [{ cancelled: false, sessions }] }) as unknown as TrainingOverview;
const inscrits = (...names: string[]) => names.map((person) => ({ status: 'registered', person })) as Session['registrations'];

/** Tirage toujours le même. */
function tirage(graine: number): (n: number) => number {
  let g = graine;
  return (n) => {
    g = (g * 1_103_515_245 + 12_345) % 2_147_483_648;
    return Math.floor((g / 2_147_483_648) * n);
  };
}

describe('D-1447 : formations, la même personne au même moment', () => {
  it('même résultat, dans le même ordre, que chaque session comparée seule à chaque autre', () => {
    const r = tirage(7);
    const heures = ['9 h – 12 h', '14 h – 17 h', '22 h – 2 h', '1 h – 3 h', null, 'le matin', '9 h', '9 h – 12 h, 14 h – 17 h'];
    const noms = ['Alix Noir', 'Bo Petit', 'Cam Lys', 'Noir, Alix', 'Alix Noir, Service Achats', 'Alix Noir et Bo Petit', 'Dany Roux'];
    let trouvees = 0;
    for (let serie = 0; serie < 60; serie++) {
      const sessions = Array.from({ length: 3 + r(14) }, (_, i) => {
        const date = r(20) === 0 ? null : addDays('2027-02-20', r(15));
        const trainer = r(4) === 0 ? null : noms[r(noms.length)]!;
        return session(`s${i}`, date, { end: date && r(4) === 0 ? addDays(date, 1 + r(6)) : null, hours: heures[r(heures.length)]!, trainer, past: r(12) === 0, registrations: inscrits(...Array.from({ length: r(4) }, () => noms[r(noms.length)]!)) });
      });
      const attendu = sessions.flatMap((a) => {
        const own = sessions.flatMap((b) => (a === b ? [] : (sessionClashes(suivie([a, b])).get(a.id) ?? [])));
        return own.length > 0 ? [[a.id, own]] : [];
      });
      trouvees += attendu.length;
      expect([...sessionClashes(suivie(sessions))]).toEqual(attendu);
    }
    expect(trouvees).toBeGreaterThan(100);
  });

  it('une session qui passe minuit, ou qui dure plusieurs jours, regarde aussi le lendemain', () => {
    const [soir, nuit] = [session('s1', '2027-01-04', { hours: '22 h – 2 h', trainer: 'Alix Noir' }), session('s2', '2027-01-05', { hours: '1 h – 3 h', trainer: 'Alix Noir' })];
    expect([...sessionClashes(suivie([nuit, soir])).keys()]).toEqual(['s2', 's1']);
    const semaine = session('s3', '2027-01-04', { end: '2027-01-08', trainer: 'Bo Petit' });
    const autres = ['2027-01-05', '2027-01-08', '2027-01-09'].map((date, i) => session(`j${i}`, date, { trainer: 'Bo Petit' }));
    expect(sessionClashes(suivie([semaine, ...autres])).get('s3')!.map((c) => c.id)).toEqual(['j0', 'j1']);
  });

  it('un gros catalogue : chaque horaire se lit une fois, et une session ne regarde que ses voisines', () => {
    let horaires = 0;
    let formateurs = 0;
    const sessions = Array.from({ length: 1_200 }, (_, i) => {
      const s = session(`s${i}`, addDays('2027-01-01', i % 300));
      return Object.defineProperties(s, { hours: { get: () => (horaires++, '9 h – 12 h') }, trainer: { get: () => (formateurs++, `Prénom${i % 4} Nom`) } });
    });
    expect(sessionClashes(suivie(sessions)).size).toBe(1_200);
    expect(horaires).toBe(1_200);
    // Quatre sessions par jour : trois voisines du même jour, au lieu de 1 199. Deux à deux, le compte dépasserait le million.
    expect(formateurs).toBeLessThan(1_200 * 40);
  });

  it('cinq noms s’écrivent tous ; au-delà, les quatre premiers et le nombre', () => {
    const texte = (...names: string[]) => sessionClashText(sessionClashes(suivie([session('s1', '2027-01-05', { registrations: inscrits(...names) }), session('s2', '2027-01-05', { registrations: inscrits(...names) })])).get('s1')![0]!);
    expect(texte('A', 'B', 'C', 'D', 'E')).toBe('En même temps que S2 : A, B, C, D, E');
    expect(texte('A', 'B', 'C', 'D', 'E', 'F')).toBe('En même temps que S2 : A, B, C, D et 2 autres');
  });
});
