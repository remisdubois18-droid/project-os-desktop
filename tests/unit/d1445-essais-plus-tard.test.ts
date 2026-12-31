import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HORS, lire } from '../../scripts/essais-plus-tard.mjs';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { dansJours } from '../helpers/jours-a-venir';

describe('D-1445 : les essais ne dépendent pas du jour où on les joue', () => {
  it('le nombre de jours est facultatif, et les fichiers suivent', () => {
    expect(lire([])).toEqual({ jours: '180', reste: [] });
    expect(lire(['30', 'tests/unit'])).toEqual({ jours: '30', reste: ['tests/unit'] });
    expect(lire(['tests/unit/365.test.ts'])).toEqual({ jours: '180', reste: ['tests/unit/365.test.ts'] });
    for (const f of HORS) expect(existsSync(f), f).toBe(true);
  });

  it('un jour à venir se compte depuis aujourd’hui, sur l’horloge de l’ordinateur', () => {
    expect(dansJours(0)).toBe(toIsoDate(new Date()));
    expect(dansJours(30)).toBe(addDays(toIsoDate(new Date()), 30));
  });

  it('le montage avance « maintenant » et rien d’autre', () => {
    const code = `
      const avant = Date.now();
      await import('./tests/setup-plus-tard.ts');
      const jours = (t) => Math.round((t - avant) / 86400000);
      console.log(JSON.stringify([jours(Date.now()), jours(new Date().getTime()), jours(Date.parse(Date())), new Date('2027-01-12T09:00:00Z').toISOString(), Date.UTC(2027, 0, 12), new Date() instanceof Date, new Date(5).getTime()]));`;
    const joue = (jours: string) => spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--input-type=module', '-e', code], { encoding: 'utf8', env: { ...process.env, POS_DANS_JOURS: jours } });
    expect(JSON.parse(joue('180').stdout)).toEqual([180, 180, 180, '2027-01-12T09:00:00.000Z', Date.UTC(2027, 0, 12), true, 5]);
    const refus = joue('demain');
    expect(refus.status).not.toBe(0);
    expect(refus.stderr).toContain('POS_DANS_JOURS est un nombre de jours');
  });
});
