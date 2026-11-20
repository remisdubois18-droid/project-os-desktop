/**
 * BAO-10 étape 5 — préavis du marché dans le centre « Rappels », par le point d'extension « échéances des modules » de
 * BAO-11 (`MODULE_DEADLINES`, `src/core/reminders/compute.ts`). L'aide `procurementNoticeDeadlines` (noyau
 * `src/core/procurement/`) rend la date limite de préavis des marchés ouverts, en retard ou proche (aujourd'hui et les
 * `SOON_DAYS` jours de travail suivants, compte de `reminderWork` avec le calendrier des rappels) ; le groupe, l'écart et le
 * compte sont posés par `computeReminders` (une seule règle).
 * Aujourd'hui : jeudi 2026-11-19 ; calendrier de départ (lundi à vendredi, fériés). Valeurs écrites à la main.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin';
import { noticeReminderTitle, procurementNoticeDeadlines, withRecommendedProcurement } from '../../src/core/procurement';
import { computeReminders, departureCalendarOf, MODULE_DEADLINES, type ReminderProject } from '../../src/core/reminders/compute';

const TODAY = '2026-11-19';
const def: MethodDefinition = withRecommendedProcurement({ ...simpleMethod, key: 'test.bao10', version: '1.0.0' });

let seq = 0;
function item(typeKey: string, ref: string, fields: FieldValues, st: string | null = 'en_cours', extra: Partial<Item> = {}): Item {
  seq++;
  return { id: `id-${ref}`, projectId: 'p1', typeKey, ref, title: `Marché ${ref}`, state: st, fields, phase: null, rev: 1, deletedAt: null, ...extra } as unknown as Item;
}

function items(): Item[] {
  seq = 0;
  return [
    // Fin 24/12, préavis 30 j → limite mardi 24/11 : 3 jours de travail après aujourd'hui (ven 20, lun 23, mar 24) → proche.
    item('marche', 'MA-1', { date_fin: '2026-12-24', preavis_jours: 30 }),
    // Fin 18/12, préavis 30 j → limite 18/11, passée d'un jour → en retard.
    item('marche', 'MA-2', { date_fin: '2026-12-18', preavis_jours: 30 }),
    // Limite mercredi 25/11 : 4 jours de travail après aujourd'hui → au-delà de l'horizon.
    item('marche', 'MA-3', { date_fin: '2026-12-25', preavis_jours: 30 }),
    // Lointain.
    item('marche', 'MA-4', { date_fin: '2027-06-30', preavis_jours: 30 }),
    // Soldé (catégorie « terminé ») et annulé : plus de préavis, même passé.
    item('marche', 'MA-5', { date_fin: '2026-12-01', preavis_jours: 30 }, 'solde'),
    item('marche', 'MA-6', { date_fin: '2026-12-01', preavis_jours: 30 }, 'annule'),
    // Sans préavis saisi : aucune date limite.
    item('marche', 'MA-7', { date_fin: '2026-12-01' }),
    // Fin demain (échéance du rôle « échéance ») : déjà dans « Échéances proches », n'y revient pas.
    item('marche', 'MA-8', { date_fin: '2026-11-20', preavis_jours: 1 }),
    // Copié, supprimé : jamais de rappel.
    item('marche', 'MA-9', { date_fin: '2026-12-18', preavis_jours: 30 }, 'en_cours', { copy: true } as Partial<Item>),
    item('marche', 'MA-10', { date_fin: '2026-12-18', preavis_jours: 30 }, 'en_cours', { deletedAt: '2026-11-01T00:00:00Z' }),
    // Une commande n'est pas un marché.
    item('commande', 'BC-1', { montant: 10, date: '2026-11-18' }),
  ];
}

const project = (over: Partial<ReminderProject> = {}): ReminderProject => ({ id: 'p1', name: 'Chantier école', definition: def, items: items(), ...over });
const modules = (r: ReturnType<typeof computeReminders>) => r.groups.find((g) => g.key === 'modules')!.lines;

describe('aide « préavis du marché »', () => {
  it('est inscrite dans la liste fermée, sous le droit de lire les marchés et achats', () => {
    expect(MODULE_DEADLINES.find((e) => e.helper === procurementNoticeDeadlines)).toEqual({ needs: 'procurement.summary', helper: procurementNoticeDeadlines });
  });

  it('marchés ouverts dont la limite de préavis est passée ou proche (jours de travail), avec sa date et son titre', () => {
    const live = items().filter((i) => !i.copy && !i.deletedAt);
    const d = procurementNoticeDeadlines(def, live, TODAY, departureCalendarOf);
    expect(d.map((x) => [x.item.ref, x.date, x.title])).toEqual([
      ['MA-1', '2026-11-24', 'Préavis du marché : Marché MA-1'],
      ['MA-2', '2026-11-18', 'Préavis du marché : Marché MA-2'],
      ['MA-8', '2026-11-19', 'Préavis du marché : Marché MA-8'],
    ]);
    expect(noticeReminderTitle('X')).toBe('Préavis du marché : X');
  });

  it('sans calendrier lu : jours du calendrier (limite à 3 jours au plus)', () => {
    const d = procurementNoticeDeadlines(def, [item('marche', 'MA-1', { date_fin: '2026-12-22', preavis_jours: 30 }), item('marche', 'MA-2', { date_fin: '2026-12-23', preavis_jours: 30 })], TODAY, null);
    expect(d.map((x) => x.item.ref)).toEqual(['MA-1']); // 22/11 = J+3 ; 23/11 = J+4
  });

  it('dans le centre « Rappels » : groupe « Échéances des modules », compté en jours de travail ; un marché déjà placé n’y revient pas', () => {
    const r = computeReminders([project()], TODAY);
    expect(modules(r).map((l) => l.ref)).toEqual(['MA-2', 'MA-1']);
    const [late, soon] = modules(r);
    expect(late).toMatchObject({ group: 'modules', projectId: 'p1', itemId: 'id-MA-2', title: 'Préavis du marché : Marché MA-2', date: '2026-11-18', days: -1 });
    expect(late!.work).toMatchObject({ late: true, count: 1 });
    expect(soon).toMatchObject({ itemId: 'id-MA-1', date: '2026-11-24', days: 5 });
    expect(soon!.work).toMatchObject({ late: false, after: 3, count: 4 });
    const soonGroup = r.groups.find((g) => g.key === 'soon')!.lines.map((l) => l.ref);
    expect(soonGroup).toContain('MA-8');
    expect(r.counts.modules).toBe(2);
  });

  it('sans le droit `procurement.summary` : ni ligne ni nombre', () => {
    const r = computeReminders([project({ canRead: (m) => m !== 'procurement.summary' })], TODAY);
    expect(modules(r)).toEqual([]);
    expect(r.counts.modules).toBe(0);
    expect(computeReminders([project({ canRead: () => true })], TODAY).counts.modules).toBe(2);
  });

  it('sans bloc `modules.procurement` : aucune échéance, résultat identique', () => {
    const plain: MethodDefinition = { ...simpleMethod, key: 'test.sans', version: '1.0.0' };
    expect(procurementNoticeDeadlines(plain, items(), TODAY, departureCalendarOf)).toEqual([]);
    const without = structuredClone(def);
    delete without.modules!.procurement;
    expect(procurementNoticeDeadlines(without, items(), TODAY, departureCalendarOf)).toEqual([]);
  });

  it('projet en copie : aucune ligne', () => {
    expect(modules(computeReminders([project({ copy: true })], TODAY))).toEqual([]);
  });
});
