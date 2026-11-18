/**
 * IMP-MPP (UC-06) — enveloppe du lecteur `.mpp` et table d'import, sur un résultat **synthétique** de la passerelle
 * (`tests/fixtures/imports/mpp/resultat-synthetique.json`, données fictives écrites pour ces essais). Sans Java ni
 * composant : la lecture réelle est éprouvée par `tests/integration/imp-mpp-*.test.ts`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { MPP_LINK_HEADERS, MPP_REFUSALS, mppLag, mppResourceTable, mppTaskTable, parseMppResult } from '../../src/core/imports/mpp';
import { MSPDI_TASK_HEADERS } from '../../src/core/imports/mspdi';
import { PLANNING_LIMITS } from '../../src/core/imports/mpx';

const synthetic = (): Record<string, unknown> & { tasks: Record<string, unknown>[] } =>
  JSON.parse(readFileSync('tests/fixtures/imports/mpp/resultat-synthetique.json', 'utf8'));
const refusal = (value: unknown): PosError => {
  try { parseMppResult(value); } catch (e) { if (e instanceof PosError) return e; throw e; }
  throw new Error('aucun refus');
};

describe('enveloppe du lecteur .mpp', () => {
  it('résultat conforme accepté tel quel', () => {
    const r = parseMppResult(synthetic());
    expect(r.fileFormat).toBe('MPP14');
    expect(r.tasks).toHaveLength(4);
    expect(r.tasks[3]!.predecessors).toEqual([{ uid: '3', type: 'SS', lag: -4, lagUnit: 'h' }, { uid: '2', type: 'FF', lag: 2.5, lagUnit: 'ed' }]);
  });

  it('refus de la passerelle : message de Project OS (jamais celui du composant), code gardé', () => {
    const e = refusal({ protocol: 1, error: { code: 'PASSWORD_PROTECTED', message: 'texte du composant' } });
    expect(e.code).toBe('VALIDATION');
    expect(e.message).toBe(MPP_REFUSALS['PASSWORD_PROTECTED']);
    expect(e.message).toContain('mot de passe');
    expect(e.message).not.toContain('texte du composant');
    expect(refusal({ protocol: 1, error: { code: 'UNKNOWN_VERSION', message: 'x' } }).message).toContain('Version de fichier .mpp inconnue');
    // Code inconnu : refus générique de lecture, jamais un import partiel.
    expect(refusal({ protocol: 1, error: { code: 'AUTRE', message: 'x' } }).message).toBe(MPP_REFUSALS['READ_FAILED']);
  });

  it('résultat incohérent refusé (protocole, moteur, identifiants en double, type ou unité inconnus, champ en trop)', () => {
    const cases: [string, (r: ReturnType<typeof synthetic>) => void][] = [
      ['protocole', (r) => { r['protocol'] = 2; }],
      ['moteur', (r) => { r['engineVersion'] = '16.10.0'; }],
      ['format', (r) => { r['fileFormat'] = 'MPP15'; }],
      ['uid en double', (r) => { r.tasks[1]!['uid'] = '1'; }],
      ['type de lien', (r) => { (r.tasks[2]!['predecessors'] as Record<string, unknown>[])[0]!['type'] = 'XX'; }],
      ['unité de décalage', (r) => { (r.tasks[2]!['predecessors'] as Record<string, unknown>[])[0]!['lagUnit'] = 'jours'; }],
      ['champ en trop', (r) => { r.tasks[0]!['cost'] = 3; }],
      ['date', (r) => { r.tasks[0]!['start'] = '02/11/2026'; }],
    ];
    for (const [what, alter] of cases) {
      const r = synthetic();
      alter(r);
      const e = refusal(r);
      expect(e.details, what).toEqual({ reason: 'PROTOCOL_INVALID' });
    }
  });
});

describe('table des tâches d’un .mpp', () => {
  it('colonnes du XML de projet, puis type et décalage de chaque lien dans l’ordre des prédécesseurs', () => {
    const t = mppTaskTable(parseMppResult(synthetic()));
    expect(t.headers).toEqual([...MSPDI_TASK_HEADERS, ...MPP_LINK_HEADERS]);
    const col = (h: string) => t.headers.indexOf(h);
    const row = (name: string) => t.rows.find((r) => r.cells[col('Nom')] === name)!.cells;
    expect(row('Validation')[col('Prédécesseurs')]).toBe('3SS;2FF');
    expect(row('Validation')[col('Types des liens')]).toBe('SS;FF');
    expect(row('Validation')[col('Décalages des liens')]).toBe('-4 h;+2,5 j écoulés');
    expect(row('Validation')[col('Jalon')]).toBe('Oui');
    expect(row('Revue')[col('Prédécesseurs')]).toBe('2');
    expect(row('Revue')[col('Types des liens')]).toBe('FS');
    expect(row('Revue')[col('Décalages des liens')]).toBe('+1 j');
    expect(row('Cadrage')[col('Types des liens')]).toBe('');
    expect(row('Étude préalable')[col('Noms des ressources')]).toBe('Camille Martin, Zoë Dupré');
    expect(row('Étude préalable')[col('Début')]).toBe('2026-11-02');
    expect(row('Étude préalable')[col('Durée (h)')]).toBe('40');
    expect(t.rows.every((r) => r.cells.length === t.headers.length)).toBe(true);
  });

  it('décalage écrit tel que le fichier le donne, signe et unité compris', () => {
    expect(mppLag(0, 'd')).toBe('0 j');
    expect(mppLag(3, 'w')).toBe('+3 sem');
    expect(mppLag(-30, 'm')).toBe('-30 min');
    expect(mppLag(50, '%')).toBe('+50 %');
    expect(mppLag(1, 'emo')).toBe('+1 mois écoulés');
  });

  it('liste de liens trop longue : coupée à la limite d’un texte et signalée', () => {
    const r = synthetic();
    r.tasks[3]!['predecessors'] = Array.from({ length: 40 }, (_, i) => ({ uid: String(i + 10), type: 'SS', lag: 1, lagUnit: 'd' }));
    const limits = { ...PLANNING_LIMITS, maxValueChars: 50 };
    const t = mppTaskTable(parseMppResult(r), limits);
    const cells = t.rows[3]!.cells;
    expect(cells[t.headers.indexOf('Types des liens')]!.length).toBeLessThanOrEqual(50);
    expect(cells[t.headers.indexOf('Types des liens')]!.endsWith('…')).toBe(true);
    expect(t.issues.map((i) => i.message)).toContainEqual(expect.stringContaining('liste des types de liens (40 éléments) coupée'));
    expect(t.cut).toContainEqual(expect.stringContaining('décalages de liens'));
  });

  it('table des ressources : celle du XML de projet', () => {
    const t = mppResourceTable(parseMppResult(synthetic()));
    expect(t.headers).toEqual(['Identificateur unique', 'N°', 'Nom', 'Initiales', 'Groupe', 'Adresse de messagerie']);
    expect(t.rows.map((r) => r.cells[2])).toEqual(['Camille Martin', 'Zoë Dupré']);
  });
});
