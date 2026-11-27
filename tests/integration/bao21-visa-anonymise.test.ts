/**
 * BAO-21 étape 3, demande D8 (CH-242, faite par la coordination, D-274) : l'export anonymisé d'un espace qui porte un circuit de
 * visa ne garde ni le nom d'un relecteur, ni ce nom écrit dans les données ou le résumé des événements `document_review` (visa
 * reçu inscrit, motif, source). Témoin : l'export complet les garde. Prouvé sur le fichier entier, par l'API réelle.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { sender } from '../fixtures/bao21/visa-fichier-projet';
import { poste, testEnv, type TestEnv } from './f1a-montage';

let env: TestEnv;
afterEach(() => env?.cleanup());

describe('circuit de visa et export anonymisé (D8)', () => {
  it('le nom d’un relecteur sans compte et ce nom écrit dans un motif sortent de l’export anonymisé ; l’export complet les garde', async () => {
    env = testEnv();
    const a = (await poste(env, 'Paul')).app;
    const b = (await poste(env, 'Marie')).app;
    const s = await sender(env, a, b);
    // Un second visa reçu dont le motif cite le relecteur par son nom.
    await a.call('docReview.inscribeVisa', { reviewerId: s.circuit.reviewers[1]!.id, verdict: 'unfavorable', reason: 'Maître Durand refuse la clause 7', source: 'appel de Maître Durand' });
    const exported = async (anonymize: boolean): Promise<string> => {
      const dest = join(env.root, `export-${anonymize ? 'anonyme' : 'clair'}.json`);
      await a.call('backup.exportData', { destination: dest, plain: true, ...(anonymize ? { privacy: { anonymizeOthers: true } } : {}) });
      return readFileSync(dest, 'utf8');
    };
    const clair = await exported(false);
    expect(clair).toContain('Maître Durand');
    const reviewersOf = (raw: string) => (JSON.parse(raw) as { tables: { name: string; rows: Record<string, unknown>[] }[] }).tables.find((t) => t.name === 'doc_review_reviewers')!.rows;
    expect(reviewersOf(clair).map((r) => r.reviewer_name)).toEqual(['Lucie', 'Maître Durand']);
    const anonyme = await exported(true);
    expect(anonyme).not.toContain('Maître Durand');
    // « Durand » seul figure dans les exemples de la méthode (« Fournitures Durand ») : il n'est pas un relecteur.
    const doc = JSON.parse(anonyme) as { tables: { name: string; rows: Record<string, unknown>[] }[]; events: { entityKind: string; data: unknown }[] };
    const reviewers = doc.tables.find((t) => t.name === 'doc_review_reviewers')!.rows;
    expect(reviewers).toHaveLength(2);
    for (const r of reviewers) expect(String(r.reviewer_name)).toMatch(/^Personne \d+$/);
    const visaEvents = doc.events.filter((e) => e.entityKind === 'document_review');
    expect(visaEvents.length).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(visaEvents)).not.toMatch(/Lucie|Durand/);
  }, 180_000);
});
