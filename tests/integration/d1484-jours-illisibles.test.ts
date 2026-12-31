/** D-1484 : des jours de travail ou une demi-journée qui ne se lisent pas n'entrent pas dans un projet partagé ; déjà là, la phrase dit comment en sortir. */
import { afterEach, describe, expect, it } from 'vitest';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import { NO_PROJECT_DAYS, PROJECT_DAYS_UNREADABLE } from '../../src/core/domain/workcal-project';
import { RULES } from '../../src/core/team/editions';
import { ana, equipeAssemblee, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { regles } from '../helpers/postes';

const COURANTE = RULES.edition;
afterEach(() => {
  RULES.edition = COURANTE;
});
const force = (o: Ordinateur, sql: string, ...values: (string | number | null)[]) => {
  o.triche = true;
  o.marque();
  teamChangesOf(o.s).useLaw(regles());
  o.s.tx(() => o.s.db.run(sql, ...values));
};
const planning = (projectId: string) => ana.call('planning.workdays', { projectId, viewKey: 'planning', from: '2027-05-01', to: '2027-05-31' });
const refuses = (o: Ordinateur) => o.s.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM team_ops WHERE state = 'refused'")!.n;

describe('dans un projet partagé', () => {
  equipeAssemblee();

  it('jours du projet et demi-journées abîmés : refusés chez les autres, le planning se compte toujours', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await ana.call('workcal.setProject', { projectId: projet, ...NO_PROJECT_DAYS, closed: [{ from: '2027-05-07', to: '2027-05-07', part: 'day' }] } as never);
    await tour(ana, bo);
    const avant = await planning(projet);
    force(bo, "UPDATE workcal_project_days SET closed = 'demain' WHERE project_id = ?", projet);
    await tour(bo, ana);
    force(bo, 'UPDATE items SET start_half = 7 WHERE id = ?', fiche);
    await tour(bo, ana);
    expect(refuses(ana)).toBe(2);
    expect(await planning(projet)).toEqual(avant);
    expect(ana.s.db.get('SELECT start_half AS n FROM items WHERE id = ?', fiche)).not.toEqual({ n: 7 });
  }, 120_000);
});

describe('au moment de partager', () => {
  equipeAssemblee();
  it('un projet dont les jours sont déjà abîmés dit où les régler, puis se partage', async () => {
    const projet = (await ana.call('projects.create', { name: 'Site', code: 'SITE', methodKey: 'builtin.simple' })).id;
    await ana.call('workcal.setProject', { projectId: projet, ...NO_PROJECT_DAYS, closed: [{ from: '2027-05-07', to: '2027-05-07', part: 'day' }] });
    ana.s.db.run("UPDATE workcal_project_days SET closed = 'demain' WHERE project_id = ?", projet);
    await expect(ana.call('team.shareProject', { projectId: projet, access: [] })).rejects.toThrow(PROJECT_DAYS_UNREADABLE);
    await ana.call('workcal.setProject', { projectId: projet, ...NO_PROJECT_DAYS });
    await ana.call('team.shareProject', { projectId: projet, access: [] });
  }, 60_000);
});

describe('avec une équipe d’avant', () => {
  equipeAssemblee(() => {
    RULES.edition = 3;
  });

  it('déjà là, la phrase dit où les régler, et les régler suffit', async () => {
    const { bo, projet } = await projetPartage();
    await ana.call('workcal.setProject', { projectId: projet, ...NO_PROJECT_DAYS, closed: [{ from: '2027-05-07', to: '2027-05-07', part: 'day' }] });
    await tour(ana, bo);
    force(bo, "UPDATE workcal_project_days SET closed = 'demain' WHERE project_id = ?", projet);
    await tour(bo, ana);
    RULES.edition = COURANTE;
    await ana.call('workspace.close');
    await ana.demarre(false);
    await tour(ana);
    await expect(planning(projet)).rejects.toThrow(PROJECT_DAYS_UNREADABLE);
    // Tels qu'ils sont, ils ne partent plus ; réglés de nouveau, tout se compte.
    await ana.call('workcal.setProject', { projectId: projet, ...NO_PROJECT_DAYS, closed: [{ from: '2027-05-10', to: '2027-05-10', part: 'day' }] });
    await expect(planning(projet)).resolves.toBeDefined();
    await tour(ana, bo);
    expect(ana.s.db.get<{ closed: string }>('SELECT closed FROM workcal_project_days WHERE project_id = ?', projet)).toEqual(bo.s.db.get('SELECT closed FROM workcal_project_days WHERE project_id = ?', projet));
  }, 120_000);
});
