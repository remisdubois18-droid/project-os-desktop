/**
 * FMT-PPTX2, relance 1 (I2) — le **contrôle final** de la copie qui sort (`checkOutbound`) est mis en échec : le
 * nettoyage est simulé défaillant (`stripOutboundMarkers` laisse passer les repères) ; la sortie doit être refusée
 * (`markers: 'not_removed'`), la tâche jamais appelée, aucun dossier de travail laissé.
 */
import { copyFileSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { valueMarkers } from '../../src/core/documents/pptx-divergence';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { editZip } from '../fixtures/formats/odf-builder';

vi.mock('../../src/core/documents/pptx-outbound', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/core/documents/pptx-outbound')>();
  // Nettoyage défaillant simulé : la partie est déclarée modifiée, mais rien n'est retiré.
  return { ...real, stripOutboundMarkers: () => 1 };
});

const { stripOutboundCopy, withOutboundSource } = await import('../../src/backend/modules/documents/pptx-outbound');

const dir = mkdtempSync(join(tmpdir(), 'fmt-pptx2-controle-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const [open, close] = valueMarkers('pos:objectif', '0123456789ab');
function marked(): string {
  const file = join(mkdtempSync(join(dir, 'p-')), 'p.pptx');
  copyFileSync(join(CORPUS_DIR, 'presentation', 'note.pptx'), file);
  editZip(file, (x, name) => (name === 'ppt/slides/slide1.xml' ? x.replace(/<a:t>([^<]*)<\/a:t>/, `<a:t>${open}$1${close}</a:t>`) : x));
  return file;
}
const leftovers = () => readdirSync(tmpdir()).filter((n) => n.startsWith('project-os-sortie-'));

describe('contrôle final de la copie qui sort (nettoyage simulé défaillant)', () => {
  it('withOutboundSource : refus « not_removed », tâche jamais appelée, dossier de travail retiré', async () => {
    const before = new Set(leftovers());
    let called = false;
    await expect(withOutboundSource({ path: marked(), fileName: 'p.pptx' }, 'Export PDF', async () => { called = true; })).rejects.toMatchObject({
      code: 'UNSUPPORTED',
      message: expect.stringMatching(/^Export PDF : .*porte encore un repère.* rien n’a été écrit/),
      details: expect.objectContaining({ markers: 'not_removed' }),
    });
    expect(called).toBe(false);
    expect(leftovers().filter((n) => !before.has(n))).toEqual([]);
  });

  it('stripOutboundCopy : refus « not_removed »', () => {
    expect(() => stripOutboundCopy(marked(), 'pptx', 'Export du fichier du modèle')).toThrow(expect.objectContaining({ code: 'UNSUPPORTED', details: expect.objectContaining({ markers: 'not_removed' }) }));
  });
});
