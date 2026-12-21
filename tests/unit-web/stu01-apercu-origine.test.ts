/**
 * STU-01 (audit du 21/12/2026) — un fichier de méthode reçu n'est jamais présenté comme plus sûr qu'il ne l'est : sans signature
 * reconnue, l'auteur est « écrit dans le fichier, non vérifié », le code de contrôle ne prouve pas l'origine, le bandeau « non signé »
 * et le badge d'une nouvelle version d'une méthode existante sont des alertes, et l'import demande la saisie du nom de la méthode.
 * Les gestes se prouvent à l'e2e (`stu01-import-fausse-version.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PackPreview, PackSignatureView } from '../../src/core/contracts/api/studio';
import packDialogsSource from '../../src/renderer/features/studio/PackDialogs.tsx?raw';
import migrationSource from '../../src/renderer/features/projects/MigrationPanel.tsx?raw';

vi.mock('../../src/renderer/api/client', async () => ({
  call: vi.fn(() => new Promise(() => undefined)),
  onAppEvent: () => () => undefined,
  toApiError: (e: unknown) => e,
}));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { PackPreviewBody, needsNameConfirmation, nameConfirmed, originVouched } = await import('../../src/renderer/features/studio/PackDialogs');

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const sig = (state: PackSignatureView['state']): PackSignatureView => ({
  state,
  short: state === 'unsigned' ? null : 'AB12-CD34',
  fingerprint: state === 'unsigned' ? null : 'f'.repeat(64),
  name: 'Direction des systèmes d’information',
  nameConfirmed: state === 'mine' || state === 'recognized',
  sentence: state === 'unsigned' ? 'Ce fichier n’est pas signé : personne ne garantit d’où il vient. Il peut être importé.' : `Signé (${state}).`,
});
/** Le fichier forgé de l'audit : même clé qu'une méthode de l'espace, version 2.0.0, auteur « DSI », code de contrôle recalculé. */
const forged = (over: Partial<PackPreview> = {}): PackPreview => ({
  path: '/recu/methode.json',
  exportedAt: '2026-12-01T08:00:00.000Z',
  author: 'Direction des systèmes d’information',
  software: { name: 'Project OS', version: '0.9.1' },
  checksum: 'a'.repeat(64),
  key: 'user.atelier',
  version: '2.0.0',
  name: 'Atelier',
  description: '',
  summary: { objectTypes: [], workflows: [], views: [], phases: [] },
  issues: [],
  findings: [],
  install: 'absent',
  installMessage: 'La version 2.0.0 s’ajoute à la méthode « Atelier », déjà dans cet espace avec la même origine.',
  installedVersions: [{ version: '1.0.0', status: 'published', origin: 'user', checksum: 'b'.repeat(64) }],
  suggestedKey: null,
  envelope: 2,
  note: 'Version officielle de la DSI',
  appliesTo: '',
  collision: 'new_version',
  previous: '1.0.0',
  changes: null,
  warnings: [],
  signature: sig('unsigned'),
  ...over,
});
const render = (p: PackPreview) => renderToStaticMarkup(createElement(PackPreviewBody, { preview: p, sharing: 'shared' }));

describe('STU-01 — aperçu d’un fichier non signé qui ajoute une version à une méthode existante', () => {
  const html = render(forged());
  const text = plain(html);
  it('l’auteur est une déclaration du fichier, jamais un fait', () => {
    expect(text).toContain('« Direction des systèmes d’information » (nom écrit dans le fichier, non vérifié)');
    expect(text).toContain('exporté, selon le fichier,');
  });
  it('le code de contrôle ne prouve pas l’origine ; plus jamais « code de contrôle vérifié » sans signature', () => {
    expect(text).not.toContain('code de contrôle vérifié');
    expect(text).toContain('Cela ne prouve ni d’où il vient, ni qu’il n’a pas été retouché.');
  });
  it('le bandeau « non signé » est une alerte', () => {
    expect(html).toMatch(/class="banner banner-warning"[^>]*data-testid="pack-signature"/);
  });
  it('le badge dit « Nouvelle version d’une méthode existante », en ton d’alerte, jamais en vert', () => {
    expect(text).toContain('Nouvelle version d’une méthode existante');
    expect(html).toContain('badge badge-warning');
    expect(html).not.toContain('badge-success');
  });
  it('la saisie du nom est exigée', () => {
    expect(needsNameConfirmation(forged())).toBe(true);
  });
  it('signé par une personne inconnue de ce poste : même prudence (le nom du signataire n’est pas vérifié)', () => {
    const p = forged({ signature: sig('unknown') });
    expect(originVouched(p)).toBe(false);
    expect(needsNameConfirmation(p)).toBe(true);
    expect(plain(render(p))).toContain('non vérifié');
    expect(render(p)).toMatch(/class="banner banner-warning"[^>]*data-testid="pack-signature"/);
  });
  it('aperçu sans signature lue (poste d’avant) : traité comme non signé', () => {
    const p = forged({ signature: undefined });
    expect(needsNameConfirmation(p)).toBe(true);
    expect(plain(render(p))).not.toContain('code de contrôle vérifié');
  });
  it('fichier sans identité (enveloppe 1, collision « unknown ») qui ajoute une version : même règle', () => {
    expect(needsNameConfirmation(forged({ envelope: 1, collision: 'unknown' }))).toBe(true);
  });
});

describe('STU-01 — témoins : ce qui ne change pas', () => {
  it('signé par ce poste ou une personne reconnue : auteur montré, intégrité depuis la signature, aucune saisie', () => {
    for (const state of ['mine', 'recognized'] as const) {
      const p = forged({ signature: sig(state) });
      const t = plain(render(p));
      expect(originVouched(p)).toBe(true);
      expect(needsNameConfirmation(p)).toBe(false);
      expect(t).toContain('par Direction des systèmes d’information');
      expect(t).not.toContain('non vérifié');
      expect(t).toContain('Code de contrôle et signature vérifiés');
      expect(render(p)).toMatch(/class="banner studio-banner-info"[^>]*data-testid="pack-signature"/);
    }
  });
  it('méthode nouvelle dans l’espace (non signée) : « Nouvelle méthode », ton d’information, aucune saisie', () => {
    const p = forged({ installedVersions: [], collision: 'none', previous: null });
    const html = render(p);
    expect(plain(html)).toContain('Nouvelle méthode');
    expect(html).toContain('badge badge-info');
    expect(needsNameConfirmation(p)).toBe(false);
  });
  it('déjà présente à l’identique ou en conflit : aucune saisie (rien n’est ajouté sous cette clé)', () => {
    expect(needsNameConfirmation(forged({ install: 'identical' }))).toBe(false);
    expect(needsNameConfirmation(forged({ install: 'conflict', collision: 'other_method' }))).toBe(false);
  });
  it('fichier sans nom d’auteur : « sans nom d’auteur »', () => {
    expect(plain(render(forged({ author: '' })))).toContain('sans nom d’auteur');
  });
});

describe('STU-01 — saisie du nom', () => {
  it('mêmes lettres, sans tenir compte des majuscules ni des espaces en trop', () => {
    expect(nameConfirmed('  atelier ', 'Atelier')).toBe(true);
    expect(nameConfirmed('Méthode  de   la DSI', 'méthode de la dsi')).toBe(true);
  });
  it('vide, partiel ou autre nom : refusé', () => {
    expect(nameConfirmed('', '')).toBe(false);
    expect(nameConfirmed('Atel', 'Atelier')).toBe(false);
    expect(nameConfirmed('Atelier 2', 'Atelier')).toBe(false);
  });
  it('le bouton « Importer » attend la saisie, et le geste ne contourne pas la règle', () => {
    expect(packDialogsSource).toMatch(/disabled=\{[^}]*awaitingName\}/);
    expect(packDialogsSource).toContain('if (!preview || !route || awaitingName) return;');
  });
});

describe('STU-01 — fiche du projet : une version importée d’un fichier le dit avant la migration', () => {
  it('badge « importée d’un fichier » sur les versions proposées (hors méthodes prêtes à l’emploi)', () => {
    expect(migrationSource).toContain("m.origin === 'imported' && !isLibraryKey(m.key)");
    expect(migrationSource).toContain('importée d’un fichier');
  });
});
