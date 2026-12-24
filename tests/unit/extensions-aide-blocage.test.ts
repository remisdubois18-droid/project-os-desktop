/** Extension refusée à l'installation : la phrase finale dit qui peut agir. */
import { describe, expect, it } from 'vitest';
import { blockedHelp } from '../../src/core/extensions/blocked';
import { checkCompatibility, parseManifest } from '../../src/core/extensions';

const block = (...codes: string[]) => codes.map((code) => ({ severity: 'blocking' as const, code }));
const AUTHOR = 'L’extension ne peut pas être installée tant que les points bloquants ne sont pas corrigés par son auteur.';
const manifest = (extra: object) =>
  JSON.stringify({ format: 'project-os/extension', formatVersion: 1, id: 'exemple.essai', name: 'Essai', version: '1.0.0', description: '', compatibility: { minAppVersion: '0.1.0', formats: {} }, contributions: [], execution: { entry: 'code/main.js', sha256: 'a'.repeat(64), api: 1 }, ...extra });

describe('qui peut lever le blocage', () => {
  it('réglage de l’Espace de travail ou extension désactivée : la personne elle-même, jamais l’auteur', () => {
    for (const code of ['signature_required', 'signature_approved_only', 'disabled']) {
      expect(blockedHelp(block(code))).toEqual(['Vous pouvez lever vous-même le blocage : le point bloquant ci-dessus dit comment.']);
    }
  });
  it('application trop ancienne : une mise à jour', () => {
    const m = parseManifest(manifest({ compatibility: { minAppVersion: '99.0.0', formats: {} } }));
    expect(blockedHelp([...m.findings, ...checkCompatibility(m.manifest, '0.9.0')]).join(' ')).toMatch(/mettez l’application à jour/);
    const unknown = parseManifest(manifest({ permissions: ['demain.nouvelle'] }));
    expect(blockedHelp(unknown.findings).join(' ')).toMatch(/mettez l’application à jour/);
  });
  it('système du poste, version déjà dépassée : dit comme tel', () => {
    expect(blockedHelp(block('code_platform_disabled')).join(' ')).toMatch(/sur ce poste.*rien à corriger/);
    expect(blockedHelp(block('downgrade')).join(' ')).toMatch(/plus récente de cette extension est déjà installée/);
  });
  it('fichier en cause : l’auteur ; plusieurs causes : chacune est dite', () => {
    expect(blockedHelp(block('checksum'))).toEqual([AUTHOR]);
    const invalid = parseManifest(manifest({ compatibility: { minAppVersion: 'dernière', formats: {} } }));
    expect(blockedHelp(invalid.findings)).toEqual([AUTHOR]);
    const both = blockedHelp(block('checksum', 'signature_required'));
    expect(both).toHaveLength(2);
    expect(both.join(' ')).toMatch(/vous-même.*auteur/);
  });
  it('rien de bloquant : aucune phrase', () => {
    expect(blockedHelp([{ severity: 'warning', code: 'unsigned' }])).toEqual([]);
  });
});
