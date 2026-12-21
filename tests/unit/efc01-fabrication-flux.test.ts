/**
 * EFC-01 (audit du 21/12/2026) : flux « Fabrication de l'installateur » préparé, sans remplacer la remise du propriétaire.
 * Manuel et sur main seulement ; aucune étiquette ni contrôle de remise ; attestation de provenance sur le .exe ; droits
 * réduits au strict nécessaire ; actions épinglées par empreinte.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const wf = readFileSync('.github/workflows/fabrication-installateur.yml', 'utf8');
/** Sans les lignes de commentaire (elles nomment `npm run dist:win` pour dire qu'il n'est pas appelé). */
const code = wf.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
const bloc = (nom: string) => {
  const debut = wf.indexOf(`\n  ${nom}:\n`);
  const suite = wf.slice(debut + 1).search(/\n {2}[a-z-]+:\n/);
  return suite < 0 ? wf.slice(debut) : wf.slice(debut, debut + 1 + suite);
};

describe('flux de fabrication de l’installateur (EFC-01)', () => {
  it('à la demande seulement : ni étiquette, ni fusion, ni passage programmé', () => {
    expect(wf).toMatch(/^on:\n {2}workflow_dispatch:\n\n/m);
    expect(wf).not.toMatch(/^\s+(push|pull_request|schedule|release|merge_group):/m);
  });
  it('sur main seulement, et ne remet rien : pas de dist:win, pas d’étiquette, pas de publication', () => {
    expect(bloc('composant-one')).toContain("if: github.ref == 'refs/heads/main'");
    expect(bloc('installateur')).toContain('needs: composant-one');
    expect(wf).toContain('node scripts/dist-win.mjs');
    expect(code).not.toMatch(/npm(\.cmd)? run dist:win|version-remise|git (tag|push)|gh release|contents: write/);
  });
  it('attestation dans un travail à part, seul à tenir le jeton, qui ne lance aucun code du dépôt', () => {
    const droits = (nom: string) => (/\n {4}permissions:\n((?: {6}.*\n)+)/.exec(bloc(nom))?.[1] ?? '').split('\n').filter((l) => /^ {6}[a-z-]+:/.test(l)).map((l) => l.trim());
    expect(wf).toMatch(/^permissions:\n {2}contents: read\n/m);
    expect(droits('composant-one')).toEqual([]);
    expect(droits('installateur')).toEqual(['contents: read']);
    expect(droits('attester')).toEqual(['contents: read', 'id-token: write', 'attestations: write']);
    const attester = bloc('attester');
    expect(attester).toContain('needs: installateur');
    expect(attester).not.toMatch(/actions\/checkout|setup-node|npm|node /);
    expect(attester).toMatch(/uses: actions\/attest@[0-9a-f]{40} # v4\.2\.2\n {8}with:\n {10}subject-path: installateur\/Project-OS-Setup-\*\.exe\n/);
    expect(attester).toContain('sha256sum --check --strict');
    expect(bloc('installateur')).not.toContain('actions/attest');
  });
  it('actions épinglées par empreinte, machines figées, aucun secret', () => {
    for (const m of wf.matchAll(/uses: (\S+)/g)) expect(m[1], m[1]).toMatch(/^actions\/[a-z/-]+@[0-9a-f]{40}$/);
    expect(code).not.toMatch(/runs-on:\s*\S*-latest|secrets\./);
  });
});
