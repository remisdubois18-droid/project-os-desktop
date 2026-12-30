/** Un moment enregistré s'écrit au jour de l'ordinateur (D-1326), pas en heure universelle : après minuit, un document donnait la veille. */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { localDay } from '../../src/core/domain/dates';
import { dayOfInstant } from '../../src/core/domain/obligations';
import { summarizeAbsence } from '../../src/core/domain/project-relay';
import { formatDayOf } from '../../src/renderer/components/dates';

const ZONE = process.env.TZ;
afterEach(() => {
  if (ZONE === undefined) delete process.env.TZ;
  else process.env.TZ = ZONE;
});

describe('jour d’un moment enregistré', () => {
  it.each([
    ['Europe/Paris', '2027-01-04T23:30:00.000Z', '2027-01-05'],
    ['Europe/Paris', '2027-07-04T22:30:00.000Z', '2027-07-05'],
    ['Europe/Paris', '2027-01-04T22:30:00.000Z', '2027-01-04'],
    ['America/Cayenne', '2028-03-01T01:30:00.000Z', '2028-02-29'],
    ['Pacific/Noumea', '2026-12-31T20:00:00.000Z', '2027-01-01'],
    // Une date sans heure ne change pas de jour, même à l'ouest de Greenwich.
    ['America/Cayenne', '2028-02-29', '2028-02-29'],
  ])('%s, %s : %s', (zone, at, jour) => {
    process.env.TZ = zone;
    expect([localDay(at), dayOfInstant(at)]).toEqual([jour, jour]);
    if (at.length > 10) expect(formatDayOf(at)).toBe(jour.split('-').reverse().join('/'));
  });
  it('ce qui s’est passé en l’absence de la personne se range au jour de l’ordinateur', () => {
    process.env.TZ = 'Europe/Paris';
    const e = { id: 'e', at: '2027-01-04T23:30:00.000Z', actorName: 'Ana', action: 'created', entityKind: 'item', entityId: 'x' };
    const resume = summarizeAbsence([e as never], new Set(), '2027-01-04T23:10:00.000Z');
    expect(JSON.stringify(resume)).toContain('2027-01-05');
    expect(JSON.stringify(resume)).not.toContain('2027-01-04');
    expect(resume.inconsistentDates).toBe(false);
  });
  it('un texte illisible reste ce qu’il est', () => {
    expect([localDay('jamais'), dayOfInstant('jamais'), dayOfInstant(null)]).toEqual(['jamais', null, null]);
  });
});

/** Copie de sauvegarde lisible : ses moments sont écrits en heure universelle, et le disent. `session.ts` et les deux suivants n'y passent qu'à défaut de date lisible. */
const ADMIS = [/^src\/core\/backup\//, /^src\/backend\/workspace\/session\.ts$/, /^src\/core\/domain\/(dates|obligations)\.ts$/];
it('aucun moment enregistré n’est coupé à ses dix premiers signes pour en faire un jour', () => {
  const racine = join(__dirname, '../..');
  const fautes: string[] = [];
  const parcourir = (dossier: string) => {
    for (const f of readdirSync(dossier, { withFileTypes: true })) {
      const chemin = join(dossier, f.name);
      if (f.isDirectory()) parcourir(chemin);
      else if (/\.tsx?$/.test(f.name)) {
        const nom = relative(racine, chemin).replaceAll('\\', '/');
        if (ADMIS.some((a) => a.test(nom))) continue;
        for (const m of readFileSync(chemin, 'utf8').matchAll(/(?:\w(?:At|_at)|\.(?:at|from|to|since))!?\.slice\(0, 10\)/g)) fautes.push(`${nom} : ${m[0]}`);
      }
    }
  };
  parcourir(join(racine, 'src'));
  expect(fautes).toEqual([]);
});
