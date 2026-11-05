/**
 * Intégration de CAL-d (D-160) — constats confirmés par la relecture adverse (deux sceptiques par constat) :
 * (a) une carte à échéance après 2999-12-31 (faute de frappe sur l'année) faisait lever `dueMatches` : tout le tour des règles
 *     d'échéance du tableau s'arrêtait sans rien dire ;
 * (b) PD-2 comparait le jour UTC de création de la règle au jour local de l'échéance : une règle créée entre minuit et 2 h à Paris
 *     agissait sur une carte déjà en retard ;
 * (c) Demande 25 : `RuleRecord.createdAt`, pour que l'écran applique PD-2 comme le serveur.
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { dueMatches } from '../../src/core/domain/automation-rules';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { testEnv, type TestEnv } from '../helpers/backend';
import { publishWithOwner, VIEW } from './t11-exec-montage';

let env: TestEnv | undefined;
afterEach(() => env?.cleanup());
let savedTz: string | undefined;
beforeAll(() => {
  savedTz = process.env.TZ;
  process.env.TZ = 'Europe/Paris';
});
afterAll(() => {
  if (savedTz === undefined) delete process.env.TZ;
  else process.env.TZ = savedTz;
});

const MON_FRI = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });

describe('intégration de CAL-d : échéance hors de la plage du calendrier', () => {
  it('une échéance en 3026 ne fait jamais lever la règle « dans N jours » : elle ne correspond pas, les autres cartes restent jugées', () => {
    expect(() => dueMatches({ kind: 'dueIn', days: 3 }, '3026-08-10', '2026-08-06', { cal: MON_FRI })).not.toThrow();
    expect(dueMatches({ kind: 'dueIn', days: 3 }, '3026-08-10', '2026-08-06', { cal: MON_FRI })).toBe(false);
    expect(dueMatches({ kind: 'dueIn', days: 3 }, '2026-08-10', '2026-08-06', { cal: MON_FRI })).toBe(true);
  });
});

describe('intégration de CAL-d : PD-2 au jour local du poste', () => {
  it('une règle créée le 6 novembre à 00:30 (Paris) n’agit pas sur une carte échue le 5 ; la règle rend sa date de création (Demande 25)', async () => {
    const clock = { t: Date.parse('2026-11-05T10:00:00.000Z') };
    env = testEnv();
    const app: BackendApp = env.makeApp({ clock: () => new Date(clock.t) });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await publishWithOwner(app, 'essai.libre');
    const project = await app.call('projects.create', { name: 'Libre', methodKey: 'essai.libre' });
    await app.call('board.createColumns', { projectId: project.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }] });
    const item = (await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Carte', fields: { echeance: '2026-11-05' } }))!;
    clock.t = Date.parse('2026-11-05T23:30:00.000Z'); // 00:30 le 6 novembre à Paris
    const st = await app.call('rule.create', { projectId: project.id, viewKey: VIEW, name: 'Bientôt', spec: { when: { kind: 'dueIn', days: 3 }, only: [], then: [{ kind: 'comment', text: 'À relancer' }] } as never, enabled: true });
    const rule = st.rules[0]!;
    expect((rule as unknown as { createdAt?: string }).createdAt).toBe('2026-11-05T23:30:00.000Z');
    clock.t = Date.parse('2026-11-06T09:00:00.000Z');
    const claim = (app.call as (m: string, p: unknown) => Promise<unknown>)('rule.claimFired', { projectId: project.id, ruleId: rule.id, itemId: item.id, fireKey: '2026-11-05:in3', today: '2026-11-06' });
    await expect(claim).rejects.toMatchObject({ code: 'IMMUTABLE' });
    expect(app.requireSession().db.all('SELECT fire_key FROM rule_fired')).toEqual([]);
  }, 60_000);
});
