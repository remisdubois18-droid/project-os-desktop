/** Copie des communications (COM-1a) : le gestionnaire du processus principal écrit texte seul ou texte + HTML. */
import { describe, expect, it } from 'vitest';
import { createCommunicationsHandlers } from '../../src/main/shell-handlers';
import { communicationsParams } from '../../src/core/contracts/api/communications';

describe('communications.copy (processus principal)', () => {
  it('format texte : texte seul, sans HTML', async () => {
    const written: unknown[] = [];
    const h = createCommunicationsHandlers(async (d) => void written.push(d));
    const r = await h['communications.copy'](communicationsParams['communications.copy'].parse({ projectId: 'p', text: 'bonjour' }));
    expect(written).toEqual([{ text: 'bonjour' }]);
    expect(r).toEqual({ copied: true, withHtml: false });
  });

  it('format riche : texte et HTML ensemble', async () => {
    const written: unknown[] = [];
    const h = createCommunicationsHandlers(async (d) => void written.push(d));
    const r = await h['communications.copy'](communicationsParams['communications.copy'].parse({ projectId: 'p', text: 't', html: '<p>t</p>' }));
    expect(written).toEqual([{ text: 't', html: '<p>t</p>' }]);
    expect(r.withHtml).toBe(true);
  });

  it('refuse un texte vide ou démesuré avant tout accès au presse-papiers', () => {
    const schema = communicationsParams['communications.copy'];
    expect(schema.safeParse({ projectId: 'p', text: '' }).success).toBe(false);
    expect(schema.safeParse({ projectId: 'p', text: 'x'.repeat(500_001) }).success).toBe(false);
    expect(schema.safeParse({ projectId: 'p', text: 'x', html: '' }).success).toBe(false);
    expect(schema.safeParse({ projectId: 'p', text: 'x', extra: 1 }).success).toBe(false);
  });
});
