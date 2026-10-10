/**
 * CH-60 (EC-58, suite) : bornes totales de la lecture délimitée. CSV : `parseCsv` bornait chaque enregistrement et le
 * nombre d'enregistrements lus (`maxRecords`), pas les cellules cumulées — un texte de lignes larges sans `maxRecords`
 * montait en mémoire sans borne (revue « CSV lignes larges »). MPX : la lecture partagée (`parseCsv` sans borne)
 * voyait tout le fichier avant les bornes du planning (IMPV-1) — désormais bornée, coupure signalée dans `cut`.
 */
import { describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { CSV_MAX_TOTAL_CELLS, parseCsv } from '../../src/core/imports';
import { PLANNING_LIMITS, parseMpx } from '../../src/core/imports/mpx';

describe('borne cumulée de cellules du CSV (CH-60)', () => {
  it('lecture non bornée : plus de 5 000 000 de valeurs au total refusé, jamais tronqué en silence', () => {
    expect(CSV_MAX_TOTAL_CELLS).toBe(5_000_000);
    // 2 500 001 enregistrements de 2 cellules : chacun est sous la borne de ligne, le total dépasse.
    const text = 'Titre;Valeur\n' + 'a;b\n'.repeat(2_500_001);
    const started = Date.now();
    let error: unknown;
    try {
      parseCsv(text, ';');
    } catch (e) {
      error = e;
    }
    expect(Date.now() - started).toBeLessThan(10_000);
    expect(PosError.is(error) && error.code).toBe('VALIDATION');
    expect((error as Error).message).toMatch(/^Le fichier compte plus de 5\D?000\D?000 valeurs au total \(séparateur : point-virgule, atteint à la ligne 2\D?500\D?001\)/);
    // Juste sous la borne : tout est lu, aucun signal.
    expect(parseCsv('Titre;Valeur\n' + 'a;b\n'.repeat(2_500_000 - 1), ';').truncated).toBeUndefined();
  });

  it('`maxTotalCells` explicite : lecture arrêtée signalée (`truncated`), fin sans valeur complète (`blankTail`)', () => {
    const cut = parseCsv('a;b\nc;d\ne;f\ng;h\n', ';', { maxTotalCells: 5 });
    expect(cut.truncated).toBe(true);
    expect(cut.blankTail).toBeUndefined();
    expect(cut.records).toHaveLength(3); // 6 cellules lues, arrêt dès la borne dépassée
    // Une fin faite seulement de séparateurs et de fins de ligne : fichier complet.
    const blank = parseCsv('a;b\nc;d\n;;\n;;;\n', ';', { maxTotalCells: 6 });
    expect(blank.truncated).toBe(true);
    expect(blank.blankTail).toBe(true);
    // Fin exacte à la borne (plus de texte après) : rien à signaler.
    expect(parseCsv('a;b\nc;d\n', ';', { maxTotalCells: 4 }).truncated).toBeUndefined();
    // La borne explicite levée : lecture entière.
    expect(parseCsv('a;b\nc;d\n', ';', { maxTotalCells: Number.POSITIVE_INFINITY }).records).toHaveLength(2);
  });

  it('les bornes par enregistrement et par nombre d’enregistrements priment, inchangées', () => {
    // Borne de ligne (20 000 en lecture bornée) atteinte avant toute borne cumulée.
    expect(() => parseCsv('x;'.repeat(20_001) + 'x', ';', { maxRecords: 10 })).toThrow(/compte plus de 20\D?000 valeurs/);
    // `maxRecords` coupe d'abord quand les deux bornes passent au même enregistrement.
    const r = parseCsv('a;b\nc;d\ne;f\ng;h\n', ';', { maxRecords: 2, maxTotalCells: 100 });
    expect(r.truncated).toBe(true);
    expect(r.records).toHaveLength(2);
    // Un enregistrement trop large en lecture non bornée : borne de 100 000 par ligne, pas la borne cumulée.
    expect(() => parseCsv('x;'.repeat(100_001) + 'x', ';')).toThrow(/compte plus de 100\D?000 valeurs/);
  });
});

describe('lecture MPX bornée (IMPV-1)', () => {
  const mpx = (lines: string[]) => parseMpx(['MPX,O,4.0,ANSI', ...lines].join('\r\n'));

  it('plus de 20 000 enregistrements sous la borne de lignes : lecture arrêtée, coupure signalée', () => {
    // Borne dérivée : `Math.max(4 × maxRows, 20 000)` — ici 20 000 (maxRows réduit pour l'essai).
    const limits = { ...PLANNING_LIMITS, maxRows: 3 };
    const borned = parseMpx(['MPX,O,4.0,ANSI', '61,1', ...Array.from({ length: 20_005 }, (_, i) => `70,t${i}`)].join('\r\n'), limits);
    expect(borned.cut.join(' ')).toMatch(/plus de 20000 enregistrements lus ; la lecture du fichier s'arrête ici/);
    expect(borned.issues.some((i) => /enregistrements lus/.test(i.message))).toBe(true);
    // Les lignes gardées restent lues (tâches bornées à 3, comme avant).
    expect(borned.tasks.table.rows).toHaveLength(3);
    expect(borned.cut.join(' ')).toMatch(/plus de 3 tâches/);
    // Une fin sans valeur après la coupe : fichier complet, aucune coupure ajoutée.
    const tail = parseMpx(['MPX,O,4.0,ANSI', '61,1', '70,a', ...Array.from({ length: 20_005 }, () => '')].join('\r\n'), limits);
    expect(tail.cut.join(' ')).not.toMatch(/enregistrements lus/);
    expect(tail.tasks.table.rows).toHaveLength(1);
  });

  it('fichier de 50 Mio de virgules (forme de la revue) : refusé vite par la borne cumulée, plus de gigaoctet d’enregistrements', () => {
    // Lignes « larges » : chaque enregistrement tient sous les 100 000 cellules, le total dépasse 5 000 000.
    const wide = '71,' + 'x,'.repeat(999);
    const lines = ['MPX,O,4.0,ANSI', '61,1', '70,t', ...Array.from({ length: 5_002 }, () => wide)];
    const started = Date.now();
    const p = parseMpx(lines.join('\r\n'));
    expect(Date.now() - started).toBeLessThan(15_000);
    expect(p.cut.join(' ')).toMatch(/plus de 5000000 valeurs lues ; la lecture du fichier s'arrête ici/);
    expect(p.issues.some((i) => /lecture du fichier s'arrête ici/.test(i.message))).toBe(true);
  });

  it('enregistrement de plus de 100 000 champs : refus de la ligne, pas de la borne cumulée (bornes conservées)', () => {
    expect(() => mpx(['61,1', '70,' + 'x,'.repeat(100_001) + 'x'])).toThrow(/compte plus de 100\D?000 valeurs/);
    // Petits fichiers : lecture complète, `cut` vide.
    const ok = mpx(['61,1', '70,a', '70,b']);
    expect(ok.cut).toEqual([]);
    expect(ok.tasks.table.rows).toHaveLength(2);
  });
});
