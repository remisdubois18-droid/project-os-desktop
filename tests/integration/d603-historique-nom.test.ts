/** automatismes-14 : l'historique, le Journal et son export disent quel automatisme a agi. Sur l'API réelle. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { HistoryEvent } from '../../src/core/contracts/entities';
import { journalEventText } from '../../src/core/journal/action-labels';
import { AuditService } from '../../src/backend/modules/backup/audit';
import { describeItemEvent, describeProjectEvent, moduleSummary, withFlowNames } from '../../src/renderer/features/projects/history-text';
import { monde, nettoyer } from '../helpers/automatismes';

afterEach(nettoyer);

const NOM = 'Échéance par défaut';

describe('automatismes-14 — le nom de l’automatisme', () => {
  it('dans l’historique d’un élément et du projet, et devant chaque champ qu’il a rempli', async () => {
    const { app, p, regle, action } = await monde();
    await regle({ when: { kind: 'created' }, then: [{ kind: 'date', field: 'echeance', days: 7 }, { kind: 'create', typeKey: 'action', title: 'Suite', samePerson: false, days: null, child: false }] }, NOM);
    const item = await action('Commander');
    const method = await app.call('methods.get', { key: p.methodKey, version: p.methodVersion });
    const type = method.definition.objectTypes.find((t) => t.key === 'action');

    const mine = await app.call('history.list', { entityId: item.id });
    const said = mine.map(withFlowNames(mine, (ev) => describeItemEvent(ev, type, method, 'action')));
    expect(said[0]).toBe(`Un automatisme a agi sur cet élément : « ${NOM} »`);
    expect(said[1]).toMatch(new RegExp(`^Échéance : \\(vide\\) → \\d{2}/\\d{2}/\\d{4}, par l’automatisme « ${NOM} »$`));
    expect(said[2]).toBe('Création');

    const all = await app.call('history.list', { projectId: p.id });
    const items = new Map((await app.call('items.list', { projectId: p.id })).map((i) => [i.id, i]));
    const lines = all.map((ev) => `${describeProjectEvent(ev, method, items).subject} | ${withFlowNames(all, (e) => describeProjectEvent(e, method, items).detail)(ev)}`);
    expect(lines).toContain(`Automatisme | Automatisme réglé : « ${NOM} »`);
    expect(lines.find((l) => l.includes('« Suite »'))).toMatch(new RegExp(`création, par l’automatisme « ${NOM} »$`));
  });

  it('un geste annulé n’est pas attribué à l’automatisme ; sans nom ou contenu effacé, rien n’est inventé', () => {
    const ev = (seq: number, action: string, data: unknown, correlationId: string | null = 'f1') => ({ id: `e${seq}`, seq, action, data, correlationId, entityKind: 'item', changes: [] }) as unknown as HistoryEvent;
    const events = [ev(5, 'flows.undone', { summary: 'Annulé', Automatisme: 'Relance' }), ev(4, 'updated', null), ev(3, 'flows.fired', { summary: 'A agi', Automatisme: 'Relance' }), ev(2, 'updated', null), ev(1, 'updated', null, 'import')];
    expect(events.map(withFlowNames(events, (e) => String(e.seq)))).toEqual(['5', '4', '3', '2, par l’automatisme « Relance »', '1']);
    expect(moduleSummary(events[0]!)).toBe('Annulé : « Relance »');
    expect(moduleSummary(ev(1, 'flows.saved', { summary: 'Automatisme réglé', Automatisme: '' }))).toBe('Automatisme réglé');
    expect(moduleSummary(ev(1, 'flows.fired', { purged: 'x' }))).not.toContain('« ');
  });

  it('au Journal et dans son export : le nom, jamais l’identifiant de l’automatisme', async () => {
    const { app, regle, action } = await monde();
    const { flows } = await regle({ when: { kind: 'created' }, then: [{ kind: 'date', field: 'echeance', days: 7 }] }, NOM);
    await action('Commander');
    const { events } = await app.call('backup.auditQuery', {});
    const line = (a: string) => events.find((e) => e.action === a)!;
    expect(journalEventText(line('flows.fired'))).toBe(`Un automatisme a agi : « ${NOM} »`);
    expect(journalEventText(line('flows.saved'))).toBe(`Automatisme réglé : « ${NOM} »`);
    expect(line('flows.saved').subject).toBe('Automatisme réglé');
    const csv = new AuditService(app.requireSession()).csv({}).content;
    expect(csv).toContain(`;Un automatisme a agi : « ${NOM} »;`);
    expect(csv).toContain(`;Automatisme réglé : « ${NOM} »;`);
    expect(csv).not.toContain(`;${flows[0]!.id};Automatisme réglé`);
    expect(readFileSync(join(__dirname, '../../src/renderer/features/history/JournalPage.tsx'), 'utf8')).toContain('journalEventText(ev)');
  });
});
