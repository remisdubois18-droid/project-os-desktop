/**
 * SAV-3 (REV-DE-1), parties libres : échéances en heure locale (Europe/Paris, changements d'heure du 2026-10-25 et du
 * 2027-03-28), rattrapage unique, nouvelle tentative après échec, annulation qui reporte ; nom des fichiers ; publication
 * sur un nom réservé, jamais un remplacement, sans lien physique.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createArchive, publishOnReservedName, RESERVED_NAME_TRIES } from '../../src/backend/modules/backup/archive';
import { SCHEDULE_RETRY_MS, isDue, lastSlot, nextSlot, scheduledFileName, slotOn } from '../../src/backend/modules/backup/schedule';
import type { ScheduleEntry } from '../../src/backend/modules/backup/schedule-store';
import { testEnv, type TestEnv } from '../helpers/backend';

const previousTz = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'Europe/Paris';
});
afterAll(() => {
  if (previousTz === undefined) delete process.env.TZ;
  else process.env.TZ = previousTz;
});

/** Heure locale de Paris (le fuseau du processus est Europe/Paris pendant ces essais). */
const local = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi, 0, 0);
const iso = (d: Date) => d.toISOString();
type State = Pick<ScheduleEntry, 'rhythm' | 'configuredAt' | 'lastSuccessAt' | 'lastAttemptAt' | 'lastError'>;
const friday: State = { rhythm: { kind: 'weekly', day: 5, time: '12:00' }, configuredAt: iso(local(2026, 10, 1, 9)), lastSuccessAt: null, lastAttemptAt: null, lastError: null };

describe('échéances en heure locale (SAV-3)', () => {
  it('chaque vendredi à 12:00 : 11:59 rien, 12:00 une sauvegarde, rien ensuite jusqu’au vendredi suivant', () => {
    expect(isDue(friday, local(2026, 10, 23, 11, 59))).toMatchObject({ due: true }); // échéance du vendredi 16 non faite
    const done16: State = { ...friday, lastSuccessAt: iso(local(2026, 10, 16, 12, 1)), lastAttemptAt: iso(local(2026, 10, 16, 12, 0)) };
    expect(isDue(done16, local(2026, 10, 23, 11, 59))).toEqual({ due: false });
    expect(isDue(done16, local(2026, 10, 23, 12, 0))).toMatchObject({ due: true, reason: 'slot', slot: local(2026, 10, 23, 12, 0) });
    const done23: State = { ...done16, lastAttemptAt: iso(local(2026, 10, 23, 12, 0)), lastSuccessAt: iso(local(2026, 10, 23, 12, 2)) };
    expect(isDue(done23, local(2026, 10, 23, 12, 5))).toEqual({ due: false });
    expect(isDue(done23, local(2026, 10, 30, 11, 59))).toEqual({ due: false });
    expect(nextSlot(friday.rhythm, local(2026, 10, 23, 12, 0))).toEqual(local(2026, 10, 30, 12, 0));
    expect(nextSlot(friday.rhythm, local(2026, 10, 23, 11, 59))).toEqual(local(2026, 10, 23, 12, 0));
  });

  it('rattrapage unique : trois vendredis manqués donnent une seule sauvegarde', () => {
    const old: State = { ...friday, lastSuccessAt: iso(local(2026, 9, 25, 12, 1)), lastAttemptAt: iso(local(2026, 9, 25, 12, 0)) };
    const now = local(2026, 10, 19, 8, 0); // lundi ; vendredis 2, 9, 16 manqués
    expect(isDue(old, now)).toMatchObject({ due: true, slot: local(2026, 10, 16, 12, 0) });
    const after: State = { ...old, lastAttemptAt: iso(now), lastSuccessAt: iso(local(2026, 10, 19, 8, 3)) };
    expect(isDue(after, local(2026, 10, 19, 9, 0))).toEqual({ due: false });
  });

  it('réussite notée après l’échéance sans tentative récente : rien n’est refait', () => {
    const st: State = { ...friday, lastSuccessAt: iso(local(2026, 10, 23, 12, 5)), lastAttemptAt: iso(local(2026, 10, 16, 12, 0)) };
    expect(isDue(st, local(2026, 10, 23, 13, 0))).toEqual({ due: false });
  });

  it('échéance antérieure au réglage : ne compte pas', () => {
    const fresh: State = { ...friday, configuredAt: iso(local(2026, 10, 23, 13, 0)) };
    expect(isDue(fresh, local(2026, 10, 23, 14, 0))).toEqual({ due: false });
    expect(isDue(fresh, local(2026, 10, 30, 12, 0))).toMatchObject({ due: true });
  });

  it('échec : nouvelle tentative 30 minutes après ; annulation : rien avant l’échéance suivante', () => {
    const failed: State = { ...friday, configuredAt: iso(local(2026, 10, 20)), lastAttemptAt: iso(local(2026, 10, 23, 12, 0)), lastError: { kind: 'destination', message: 'clé absente', at: iso(local(2026, 10, 23, 12, 0)) } };
    expect(isDue(failed, new Date(local(2026, 10, 23, 12, 0).getTime() + SCHEDULE_RETRY_MS - 60_000))).toEqual({ due: false });
    expect(isDue(failed, new Date(local(2026, 10, 23, 12, 0).getTime() + SCHEDULE_RETRY_MS))).toMatchObject({ due: true, reason: 'retry' });
    const cancelled: State = { ...failed, lastError: null };
    expect(isDue(cancelled, local(2026, 10, 23, 18, 0))).toEqual({ due: false });
    expect(isDue(cancelled, local(2026, 10, 30, 12, 0))).toMatchObject({ due: true, reason: 'slot' });
  });

  it('chaque jour, et le dimanche (7) en hebdomadaire', () => {
    const daily: State = { ...friday, rhythm: { kind: 'daily', time: '18:30' } };
    expect(lastSlot(daily.rhythm, local(2026, 10, 24, 18, 29))).toEqual(local(2026, 10, 23, 18, 30));
    expect(lastSlot(daily.rhythm, local(2026, 10, 24, 18, 30))).toEqual(local(2026, 10, 24, 18, 30));
    expect(nextSlot({ kind: 'weekly', day: 7, time: '09:00' }, local(2026, 10, 24, 10))).toEqual(local(2026, 10, 25, 9, 0));
    expect(nextSlot({ kind: 'weekly', day: 1, time: '09:00' }, local(2026, 10, 24, 10))).toEqual(local(2026, 10, 26, 9, 0));
  });

  it('passage à l’heure d’hiver (2026-10-25) : 02:30 ne compte qu’une fois', () => {
    const r = { kind: 'daily' as const, time: '02:30' };
    const first = slotOn(local(2026, 10, 25), '02:30');
    // 02:30 heure d'été (00:30 UTC).
    expect(first.toISOString()).toBe('2026-10-25T00:30:00.000Z');
    const done: State = { ...friday, rhythm: r, configuredAt: iso(local(2026, 10, 20)), lastAttemptAt: iso(first), lastSuccessAt: iso(new Date(first.getTime() + 60_000)) };
    // Une heure plus tard, de nouveau 02:30 au mur (01:30 UTC) : pas de seconde sauvegarde.
    expect(isDue(done, new Date('2026-10-25T01:31:00.000Z'))).toEqual({ due: false });
    expect(isDue(done, local(2026, 10, 26, 2, 30))).toMatchObject({ due: true });
  });

  it('passage à l’heure d’été (2027-03-28) : 02:30 n’existe pas, reportée à 03:00', () => {
    const at = slotOn(local(2027, 3, 28), '02:30');
    expect(at.getHours()).toBe(3);
    expect(at.getMinutes()).toBe(0);
    expect(at.toISOString()).toBe('2027-03-28T01:00:00.000Z');
    expect(lastSlot({ kind: 'daily', time: '02:30' }, new Date('2027-03-28T01:00:00.000Z'))?.toISOString()).toBe('2027-03-28T01:00:00.000Z');
    expect(lastSlot({ kind: 'daily', time: '02:30' }, new Date('2027-03-28T00:59:00.000Z'))?.toISOString()).toBe('2027-03-27T01:30:00.000Z');
  });
});

describe('nom des fichiers (SAV-3)', () => {
  it('nom de l’espace portable, horodatage local, fin de l’identifiant', () => {
    const at = local(2026, 10, 23, 12, 0);
    expect(scheduledFileName('Projets 2026', '0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6b', at)).toBe('Projets 2026 2026-10-23 12h00m00 3e4f5a6b (programmée).posbackup');
    expect(scheduledFileName('Budget: 2026 / DSI?', 'x-12345678', at)).toBe('Budget_ 2026 _ DSI_ 2026-10-23 12h00m00 12345678 (programmée).posbackup');
    expect(scheduledFileName('CON', 'abcdefgh', at).startsWith('CON_ ')).toBe(true);
    expect(scheduledFileName('   ', 'abcdefgh', at).startsWith('Espace ')).toBe(true);
    // Deux espaces de même nom : noms distincts par la fin de l'identifiant (aléatoire dans un UUID v7).
    expect(scheduledFileName('A', '0192a3b4-0000-7000-8000-aaaaaaaaaaaa', at)).not.toBe(scheduledFileName('A', '0192a3b4-0000-7000-8000-bbbbbbbbbbbb', at));
  });
});

describe('publication sur un nom réservé (SAV-3)', () => {
  let env: TestEnv;
  afterEach(() => env?.cleanup());
  const dir = () => {
    env = testEnv();
    const d = join(env.root, 'cle');
    mkdirSync(d, { recursive: true });
    return d;
  };

  it('nom libre : publié tel quel ; nom pris : « (2) », le fichier existant n’est jamais remplacé', () => {
    const d = dir();
    const a1 = join(d, 'temp-1');
    writeFileSync(a1, 'archive 1');
    const target = join(d, 'Espace.posbackup');
    expect(publishOnReservedName(a1, target)).toBe(target);
    const a2 = join(d, 'temp-2');
    writeFileSync(a2, 'archive 2');
    expect(publishOnReservedName(a2, target)).toBe(join(d, 'Espace (2).posbackup'));
    expect(readFileSync(target, 'utf8')).toBe('archive 1');
    expect(readFileSync(join(d, 'Espace (2).posbackup'), 'utf8')).toBe('archive 2');
  });

  it('fichier apparu au nom cible pendant l’écriture : jamais remplacé ; réservation annoncée avant le renommage', () => {
    const d = dir();
    const target = join(d, 'Espace.posbackup');
    const a = join(d, 'temp');
    writeFileSync(a, 'archive');
    // Un autre poste écrit le même nom juste avant la publication.
    writeFileSync(target, 'autre poste');
    const seen: string[] = [];
    const final = publishOnReservedName(a, target, (p) => seen.push(p));
    expect(readFileSync(target, 'utf8')).toBe('autre poste');
    expect(seen).toEqual([final]);
    expect(readFileSync(final, 'utf8')).toBe('archive');
  });

  it('renommage impossible : la réservation vide est retirée, l’erreur remonte', () => {
    const d = dir();
    const target = join(d, 'Espace.posbackup');
    expect(() => publishOnReservedName(join(d, 'absent'), target)).toThrow();
    expect(existsSync(target)).toBe(false);
    expect(readdirSync(d)).toEqual([]);
  });

  it('aucun nom libre : refus explicite, rien remplacé', () => {
    const d = dir();
    const target = join(d, 'E.posbackup');
    writeFileSync(target, '0');
    for (let n = 2; n <= RESERVED_NAME_TRIES; n++) writeFileSync(join(d, `E (${n}).posbackup`), String(n));
    const a = join(d, 'temp');
    writeFileSync(a, 'archive');
    expect(() => publishOnReservedName(a, target)).toThrow(expect.objectContaining({ code: 'CONFLICT' }));
    expect(readFileSync(target, 'utf8')).toBe('0');
    expect(existsSync(a)).toBe(true);
  });

  it('createArchive avec publication réservée : l’archive relue va sous un nom libre, la sauvegarde manuelle remplace comme avant', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const s = app.requireSession();
    const d = join(env.root, 'cle');
    mkdirSync(d, { recursive: true });
    const target = join(d, 'Espace.posbackup');
    writeFileSync(target, 'existant');
    const base = { db: s.db, directory: s.info.directory, appVersion: '0.0.0-test', createdBy: null, reason: 'manual' as const, encryption: { password: 'mot-de-passe-de-test' } };
    const info = await createArchive({ ...base, destination: target, publish: (z, dest) => publishOnReservedName(z, dest) });
    expect(info.path).toBe(join(d, 'Espace (2).posbackup'));
    expect(readFileSync(target, 'utf8')).toBe('existant');
    await expect(app.call('backup.inspect', { path: info.path, password: 'mot-de-passe-de-test' })).resolves.toMatchObject({ valid: true });
    const manual = await createArchive({ ...base, destination: target });
    expect(manual.path).toBe(target);
    expect(readFileSync(target, 'utf8')).not.toBe('existant');
  });
});
