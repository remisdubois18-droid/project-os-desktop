/** D-1205 : des notes de réunion prises sur plusieurs ordinateurs à la fois gardent ce que chacun a écrit. */
import { describe, expect, it } from 'vitest';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const detail = (o: Ordinateur, meetingId: string) => o.call('meetings.get', { meetingId });
const notes = async (o: Ordinateur, id: string): Promise<string> => (await detail(o, id)).generalNotes;
/** Comme l'écran : la suite s'ajoute au texte montré ici, et l'envoi dit ce texte. */
async function ecrit(o: Ordinateur, meetingId: string, ligne: string): Promise<void> {
  const before = await notes(o, meetingId);
  await o.call('meetings.updateNotes', { meetingId, generalNotes: before === '' ? ligne : `${before}\n${ligne}`, before });
}
const lignes = (texte: string): string[] => texte.split('\n').sort();
const aVerifier = async (o: Ordinateur): Promise<number> => (await o.call('team.review', {})).entries.length;

async function reunion(): Promise<{ bo: Ordinateur; projet: string; id: string }> {
  const { bo, projet } = await projetPartage();
  const { meeting } = await ana.call('meetings.schedule', { projectId: projet, title: 'Point d’équipe', date: '2027-02-10' });
  await ana.call('meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Budget' });
  await tour(ana, bo);
  return { bo, projet, id: meeting.id };
}

describe('Notes prises à deux', () => {
  it('chaque phrase reste, dans le même texte partout, sans rien à vérifier', async () => {
    const { bo, id } = await reunion();
    const dites: string[] = [];
    for (let i = 1; i <= 6; i++) {
      for (const o of [ana, bo]) {
        dites.push(`${o.nom} phrase ${i}`);
        await ecrit(o, id, dites.at(-1)!);
      }
      await tour(...(i % 2 ? [ana, bo, ana] : [bo, ana]));
    }
    await tour(bo, ana, bo);
    expect(lignes(await notes(ana, id))).toEqual([...dites].sort());
    expect(await notes(bo, id)).toBe(await notes(ana, id));
    expect([await aVerifier(ana), await aVerifier(bo)]).toEqual([0, 0]);
  });

  it('une ligne retirée par qui la voyait ne revient pas ; celle qu’il n’avait pas vue reste', async () => {
    const { bo, id } = await reunion();
    await ecrit(ana, id, 'à retirer');
    await ecrit(ana, id, 'à garder');
    await tour(ana, bo);
    await ecrit(ana, id, 'écrite pendant ce temps');
    await bo.call('meetings.updateNotes', { meetingId: id, generalNotes: 'à garder', before: await notes(bo, id) });
    await tour(ana, bo, ana);
    expect(await notes(ana, id)).toBe('à garder\nécrite pendant ce temps');
    expect(await notes(bo, id)).toBe(await notes(ana, id));
  });

  it('vaut aussi pour les notes d’un point et la page à lire avant', async () => {
    const { bo, id } = await reunion();
    const point = (await detail(ana, id)).agenda.at(-1)!.id;
    await ana.call('meetings.updateAgendaPoint', { id: point, notes: 'Ana : 12 000 €', notesBefore: '' });
    await bo.call('meetings.updateAgendaPoint', { id: point, notes: 'Bo : devis lundi', notesBefore: '' });
    await ana.call('meetings.updateBriefing', { meetingId: id, briefing: 'Lire le devis', before: '' });
    await bo.call('meetings.updateBriefing', { meetingId: id, briefing: 'Lire le plan', before: '' });
    await tour(ana, bo, ana);
    for (const o of [ana, bo]) {
      const d = await detail(o, id);
      expect(lignes(d.agenda.at(-1)!.notes)).toEqual(['Ana : 12 000 €', 'Bo : devis lundi']);
      expect(lignes(d.briefing!)).toEqual(['Lire le devis', 'Lire le plan']);
      expect(await aVerifier(o)).toBe(0);
    }
    // Tout effacer d'un côté rend la page vide, comme avant.
    await ana.call('meetings.updateBriefing', { meetingId: id, briefing: '', before: (await detail(ana, id)).briefing! });
    await tour(ana, bo);
    expect((await detail(bo, id)).briefing ?? null).toBe((await detail(ana, id)).briefing ?? null);
  });

  it('un troisième ordinateur qui arrive lit le même texte', async () => {
    const { bo, projet, id } = await reunion();
    for (let i = 1; i <= 3; i++) for (const o of [ana, bo]) await ecrit(o, id, `${o.nom} ${i}`);
    await tour(ana, bo, ana);
    await ecrit(bo, id, 'Bo, hors ligne');
    await ecrit(ana, id, 'Ana, hors ligne');
    const cleo = await ordinateur('Cléo');
    await admet(ana, cleo);
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cleo)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } });
    await tour(ana, bo, cleo, ana, cleo, bo);
    const [a, b, c] = [await notes(ana, id), await notes(bo, id), await notes(cleo, id)];
    expect(lignes(a)).toHaveLength(8);
    expect([b, c]).toEqual([a, a]);
  });

  it('un texte trop long pour être réuni reste un désaccord à vérifier', async () => {
    const { bo, id } = await reunion();
    const long = (signe: string): string => Array.from({ length: 60 }, () => signe.repeat(999)).join('\n');
    await ana.call('meetings.updateNotes', { meetingId: id, generalNotes: long('a'), before: '' });
    await bo.call('meetings.updateNotes', { meetingId: id, generalNotes: long('b'), before: '' });
    await tour(ana, bo, ana);
    expect(await notes(ana, id)).toBe(await notes(bo, id));
    expect(await aVerifier(ana)).toBe(1);
  });
});
