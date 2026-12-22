/**
 * RCI-07 (audit du 21/12/2026) : l'application n'a ni comptes ni droits (D-428). Aucun écran ne dit plus « Votre compte… » ni « vos
 * droits » de Project OS, et les fichiers qui portaient ces droits ne reviennent pas.
 */
import { describe, expect, it } from 'vitest';
import { displayedTexts } from './textes-affiches';

const SOURCES = import.meta.glob('../../src/renderer/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const FILES = Object.entries(SOURCES).map(([path, source]) => ({ file: path.replace('../../src/renderer/', ''), source }));

const REFUSED = /votre compte|vos droits|(?:pas|sans) le droit|que votre compte|sous le compte|\(compte …\)/iu;

/** Comptes et droits d'un autre système (Windows, Microsoft, Claude, ChatGPT, fichiers). Une exception qui ne sert plus fait échouer l'essai. */
const OTHER_SYSTEMS: { file: string; text: RegExp }[] = [
  { file: 'components/protect-workspace.tsx', text: /votre compte Windows/ },
  { file: 'features/vault/EncryptionPanel.tsx', text: /votre compte Windows/ },
  { file: 'features/vault/EncryptionPanel.tsx', text: /réglages de votre compte/ },
  { file: 'features/providers/AssistantConnections.tsx', text: /Claude (?:Code, .*|par )votre compte|votre compte Claude/i },
  { file: 'features/providers/AssistantConnections.tsx', text: /ChatGPT par votre compte|votre compte ChatGPT/i },
  { file: 'features/connectors/microsoft/MicrosoftPanel.tsx', text: /votre compte/ },
  { file: 'features/projectfolder/texts.ts', text: /contacter cet emplacement avec votre compte/ },
  { file: 'features/sharing/sharing-messages.ts', text: /votre poste n’a pas le droit de le lire/ },
];

describe('RCI-07 — plus de compte ni de droits dans les écrans', () => {
  it('la règle reconnaît les anciennes phrases', () => {
    for (const t of ['Votre compte ne lit pas l’historique de cet élément.', 'Vos droits ne le permettent pas.', 'Vous n’avez pas le droit d’archiver.']) expect(t).toMatch(REFUSED);
  });

  it('aucun texte affiché ne parle d’un compte ou de droits de Project OS', () => {
    const used = new Set<number>();
    const refused = FILES.flatMap(({ file, source }) =>
      displayedTexts(source, file)
        .filter((t) => REFUSED.test(t.text))
        .filter((t) => {
          const i = OTHER_SYSTEMS.findIndex((x) => x.file === file && x.text.test(t.text));
          if (i >= 0) used.add(i);
          return i < 0;
        })
        .map((t) => `${file}:${t.line} ${t.text}`),
    );
    expect(refused).toEqual([]);
    expect(OTHER_SYSTEMS.filter((_, i) => !used.has(i)).map((x) => `${x.file} ${x.text}`)).toEqual([]);
  });

  it('les aides de droits retirées ne reviennent pas', () => {
    const gone = /(^|\/)(permissions|pilot-rights|creation-right|gantt-rights|status-rights|partial-read-notice|reads-each-item)\.tsx?$/;
    expect(FILES.map((f) => f.file).filter((f) => gone.test(f))).toEqual([]);
  });
});
