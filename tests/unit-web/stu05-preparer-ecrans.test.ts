/**
 * STU-05 (audit du 21/12/2026, D-470) — écrans : « Préparer pour la signature » dans la fenêtre d'export d'une version à l'ancien format,
 * et la fenêtre qu'il ouvre (rendu statique). Le parcours complet se prouve à l'e2e (`stu05-preparer-signature.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MethodVersionSummary } from '../../src/core/contracts/entities';

const lu = vi.hoisted(() => ({ format: 1 as number | undefined }));
vi.mock('../../src/renderer/api/client', async () => ({ call: vi.fn(() => new Promise(() => undefined)), onAppEvent: () => () => undefined, toApiError: (e: unknown) => e }));
vi.mock('../../src/renderer/api/hooks', async () => ({ useQuery: () => ({ data: lu.format, error: null, loading: false, reload: () => undefined }) }));
vi.mock('../../src/renderer/components/toast', async () => ({ useToast: () => ({ success: () => undefined, error: () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { ExportDialog } = await import('../../src/renderer/features/studio/PackDialogs');
const { CreateDialog, prepareForSigning } = await import('../../src/renderer/features/studio/CreateDialogs');

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '’').replace(/\s+/g, ' ');
const noop = () => undefined;
const resume = (over: Partial<MethodVersionSummary> = {}): MethodVersionSummary => ({
  key: 'user.atelier', version: '1.0.0', name: 'Méthode Atelier', description: '', status: 'published', origin: 'user',
  createdAt: '2026-10-01T10:00:00.000Z', publishedAt: '2026-10-02T10:00:00.000Z', projectCount: 0, deprecation: null, ...over,
});
const exporter = (onPrepare?: () => void) => renderToStaticMarkup(createElement(ExportDialog, { method: resume(), onClose: noop, onPrepare }));
const preparer = (from: MethodVersionSummary, methods: MethodVersionSummary[] = [from]) =>
  renderToStaticMarkup(createElement(CreateDialog, { request: prepareForSigning(from), methods, onClose: noop, onCreated: noop }));

describe('STU-05 : fenêtre d’export', () => {
  it('ancien format : case grisée, raison, bouton « Préparer pour la signature… »', () => {
    lu.format = 1;
    const html = exporter(noop);
    expect(html).toMatch(/<input type="checkbox" disabled=""[^>]*aria-describedby="studio-export-sign-hint"/);
    expect(plain(html)).toContain('Signature impossible : cette version est dans l’ancien format');
    expect(plain(html)).toContain('Préparer pour la signature…');
  });
  it('sans le droit de créer un brouillon : la raison, sans le bouton', () => {
    lu.format = 1;
    expect(plain(exporter())).toContain('Signature impossible');
    expect(plain(exporter())).not.toContain('Préparer pour la signature');
  });
  it('format qui se signe : case active, ni raison ni bouton', () => {
    lu.format = 2;
    expect(plain(exporter(noop))).not.toMatch(/Signature impossible|Préparer pour la signature/);
    expect(exporter(noop)).not.toMatch(/disabled=""[^>]*aria-describedby="studio-export-sign-hint"/);
  });
});

describe('STU-05 : fenêtre « Préparer … pour la signature »', () => {
  it('méthode de l’espace : une nouvelle version', () => {
    const texte = plain(preparer(resume()));
    expect(texte).toContain('Préparer « Méthode Atelier » pour la signature');
    expect(texte).toContain('Project OS crée une nouvelle version avec le même contenu, en brouillon.');
    expect(preparer(resume())).toContain('value="1.1.0"');
    expect(texte).not.toContain('Le nouveau brouillon reprendrait');
  });
  it('méthode fournie ou prête à l’emploi : une copie, l’originale reste intacte', () => {
    for (const from of [resume({ key: 'builtin.simple', origin: 'builtin', name: 'Méthode simple' }), resume({ key: 'pret.agile', origin: 'imported', name: 'Agile' })]) {
      expect(prepareForSigning(from).kind).toBe('copy');
      const texte = plain(preparer(from));
      expect(texte).toContain('Project OS crée une copie avec le même contenu, en brouillon.');
      expect(texte).toContain('reste intacte');
    }
  });
  it('version plus récente, ou brouillon déjà commencé : dit avant de créer', () => {
    const ancienne = resume();
    expect(plain(preparer(ancienne, [ancienne, resume({ version: '1.2.0' })]))).toContain('La version 1.2.0 de cette méthode est plus récente : exportez plutôt celle-ci');
    expect(plain(preparer(ancienne, [ancienne, resume({ version: '1.1.0', status: 'draft', publishedAt: null })]))).toContain('Un brouillon 1.1.0 de cette méthode existe déjà : une fois publié, il pourra être signé');
    // Un brouillon dépassé par une version publiée ne se publie plus : c'est la version publiée qui est nommée.
    const depasse = plain(preparer(ancienne, [ancienne, resume({ version: '1.1.0', status: 'draft', publishedAt: null }), resume({ version: '1.2.0' })]));
    expect(depasse).toContain('La version 1.2.0 de cette méthode est plus récente');
    expect(depasse).not.toContain('Un brouillon 1.1.0');
  });
});
