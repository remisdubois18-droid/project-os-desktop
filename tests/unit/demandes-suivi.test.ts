/** D-575 — suivi des demandes : retard de la réponse, ordre de traitement, colonnes et déplacements, demandes proches, totaux. */
import { describe, expect, it } from 'vitest';
import type { PortfolioRequest, RequestStatus } from '../../src/core/contracts/api/portfolio-demand';
import { requestsPrintDocument } from '../../src/core/documents/requests-print';
import { sumAmounts } from '../../src/core/finance/format';
import { answerLateDays, columnOf, REQUEST_COLUMNS, requestMove, requestTotals, similarRequests, sortRequests, waitingDays } from '../../src/core/portfolio/request-follow';

const TODAY = '2031-03-10';
const demande = (id: string, over: Partial<PortfolioRequest> = {}): PortfolioRequest => ({
  id, ref: `DEM-${id}`, title: `Demande ${id}`, requester: '', direction: '', sponsor: '', need: '', expectedResult: '', constraints: '', desiredDate: null, urgency: 'normal', estimate: '',
  cost: null, currency: '€', loadDays: null, owner: '', answerBy: null, programId: null, status: 'new', projectId: null, projectHere: false, convertedAt: null, scores: {}, score: null, rated: 0, total: 0, decisions: [],
  createdAt: `2031-03-0${id.slice(-1)}T09:00:00.000Z`, createdBy: 'Moi', updatedAt: '2031-03-09T09:00:00.000Z', updatedBy: 'Moi', rev: 1, ...over,
});

describe('réponse attendue', () => {
  it('en retard seulement si la date promise est passée et que rien n’est décidé', () => {
    expect(answerLateDays({ status: 'new', answerBy: '2031-03-07' }, TODAY)).toBe(3);
    expect(answerLateDays({ status: 'new', answerBy: TODAY }, TODAY)).toBe(0);
    expect(answerLateDays({ status: 'accepted', answerBy: '2031-03-07' }, TODAY)).toBe(0);
    expect(answerLateDays({ status: 'postponed', answerBy: '2031-03-07' }, TODAY)).toBe(0);
    expect(answerLateDays({ status: 'new', answerBy: null }, TODAY)).toBe(0);
    expect(waitingDays({ status: 'qualifying' }, '2031-03-01', TODAY)).toBe(9);
    expect(waitingDays({ status: 'rejected' }, '2031-03-01', TODAY)).toBeNull();
  });

  it('« à traiter d’abord » : retard, date promise, urgence, ancienneté ; les décidées à la fin', () => {
    const list = [
      demande('1', { status: 'accepted', answerBy: '2031-01-01' }),
      demande('7', { status: 'postponed', answerBy: '2031-01-01' }),
      demande('2'),
      demande('3', { urgency: 'high' }),
      demande('4', { answerBy: '2031-03-20' }),
      demande('5', { answerBy: '2031-03-09' }),
      demande('6', { answerBy: '2031-03-01' }),
    ];
    expect(sortRequests(list, 'todo', TODAY).map((r) => r.id)).toEqual(['6', '5', '4', '3', '2', '7', '1']);
  });

  it('un score ou un coût absent passe après les autres ; deux devises ne sont pas mêlées', () => {
    const list = [demande('1'), demande('2', { score: 40, cost: 10 }), demande('3', { score: 90, cost: 500, currency: 'USD' }), demande('4', { score: 0, cost: 900 })];
    expect(sortRequests(list, 'score', TODAY).map((r) => r.id)).toEqual(['3', '2', '4', '1']);
    const byCost = sortRequests(list, 'cost', TODAY).map((r) => r.id);
    expect(byCost[3]).toBe('1');
    expect(byCost.indexOf('4')).toBe(byCost.indexOf('2') - 1);
  });
});

describe('tableau par statut', () => {
  it('chaque statut a une colonne et une seule', () => {
    const statuses: RequestStatus[] = ['new', 'qualifying', 'postponed', 'accepted', 'converted', 'simple', 'rejected'];
    for (const s of statuses) expect(REQUEST_COLUMNS.filter((c) => c.statuses.includes(s))).toHaveLength(1);
    expect(columnOf('simple')).toBe('done');
  });

  it('une décision ouvre la fiche ; une demande devenue projet ne bouge plus ; rien ne revient dans « Reçues »', () => {
    expect(requestMove('new', 'qualifying')).toBe('start');
    expect(requestMove('postponed', 'qualifying')).toBe('reopen');
    expect(requestMove('rejected', 'qualifying')).toBe('reopen');
    expect(requestMove('qualifying', 'accepted')).toBe('decide');
    expect(requestMove('new', 'done')).toBe('decide');
    expect(requestMove('accepted', 'postponed')).toBeNull();
    expect(requestMove('converted', 'qualifying')).toBeNull();
    expect(requestMove('qualifying', 'new')).toBeNull();
    expect(requestMove('new', 'new')).toBeNull();
  });
});

describe('demandes proches', () => {
  const list = [
    demande('1', { title: 'Rendez-vous en ligne pour les clients' }),
    demande('2', { title: 'Remplacer les imprimantes' }),
    demande('3', { title: 'Messagerie' }),
    demande('4', { title: 'Prise de rendez-vous', need: 'Les clients appellent trop.' }),
  ];
  it('retrouve malgré l’ordre, les accents, la casse et le pluriel', () => {
    expect(similarRequests({ title: 'Prendre RENDEZ-VOUS en ligne', need: 'client' }, list).map((r) => r.id)).toEqual(['1', '4']);
    expect(similarRequests({ title: 'Imprimante à remplacer', need: '' }, list).map((r) => r.id)).toEqual(['2']);
    expect(similarRequests({ title: 'messagerie', need: '' }, list).map((r) => r.id)).toEqual(['3']);
  });
  it('ne signale ni un mot courant, ni la demande elle-même, ni un titre vide', () => {
    expect(similarRequests({ title: 'Projet pour les utilisateurs', need: '' }, list)).toEqual([]);
    expect(similarRequests({ id: '3', title: 'Messagerie', need: '' }, list)).toEqual([]);
    expect(similarRequests({ title: '  ', need: 'rendez-vous en ligne' }, list)).toEqual([]);
    expect(similarRequests({ title: 'Ligne téléphonique du dépôt', need: '' }, list)).toEqual([]);
  });
});

describe('totaux et document', () => {
  const list = [demande('1', { cost: 100.105, loadDays: 3 }), demande('2', { cost: 50, currency: 'USD' }), demande('3', { cost: 0.105, answerBy: '2031-03-07' })];
  it('un total par devise ; ce qui manque est compté à part', () => {
    expect(requestTotals(list, sumAmounts)).toEqual({ count: 3, costs: [{ currency: '€', total: 100.22 }, { currency: 'USD', total: 50 }], uncosted: 0, loadDays: 3, unloaded: 2 });
  });
  it('document : absence écrite « — », retard en jours, situation datée', () => {
    const doc = requestsPrintDocument({ requests: list, total: 9, today: TODAY, footer: 'pied' });
    expect(doc.subtitle).toBe('Situation au 10/03/2031 — 3 demandes affichées sur 9');
    expect(doc.tables[0]!.rows[2]!.slice(-2)).toEqual(['07/03/2031 (3 jours de retard)', '—']);
    expect(doc.tables[0]!.rows[0]![6]).toBe('—');
    for (const t of doc.tables) for (const r of t.rows) expect(r).toHaveLength(t.columns.length);
  });
});
