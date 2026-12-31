/**
 * RCI-07 (audit du 21/12/2026) : l'application n'a ni comptes ni droits (D-428). Aucun écran ne dit plus « Votre compte… » ni « vos
 * droits » de Project OS, et les fichiers qui portaient ces droits ne reviennent pas.
 */
import { describe, expect, it } from 'vitest';
import { displayedTexts } from './textes-affiches';

const SOURCES = import.meta.glob('../../src/renderer/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const FILES = Object.entries(SOURCES).map(([path, source]) => ({ file: path.replace('../../src/renderer/', ''), source }));
/** RCD-11 : phrases et refus écrits par le noyau et le moteur, montrés tels quels à l'écran. */
const ENGINE = Object.entries(import.meta.glob(['../../src/{core,backend}/**/*.ts', '!**/migrations.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>).map(([path, source]) => ({ file: path.replace('../../src/', ''), source }));

const REFUSED = /votre compte|vos droits|(?:pas|sans) le droit|que votre compte|sous le compte|\(compte …\)/iu;

/** Comptes et droits d'un autre système (Windows, Microsoft, Claude, ChatGPT, fichiers). Une exception qui ne sert plus fait échouer l'essai. */
const OTHER_SYSTEMS: { file: string; text: RegExp }[] = [
  { file: 'components/proxy-login.tsx', text: /[Vv]otre compte Windows/ },
  { file: 'components/protect-workspace.tsx', text: /votre compte Windows/ },
  { file: 'features/vault/EncryptionPanel.tsx', text: /votre compte Windows/ },
  { file: 'features/vault/EncryptionPanel.tsx', text: /réglages de votre compte/ },
  { file: 'features/providers/AssistantConnections.tsx', text: /Claude (?:Code, .*|par )votre compte|votre compte Claude/i },
  { file: 'features/providers/AssistantConnections.tsx', text: /ChatGPT par votre compte|votre compte ChatGPT/i },
  { file: 'features/providers/ProvidersPage.tsx', text: /« À essayer avec votre compte » : / },
  { file: 'features/connectors/microsoft/MicrosoftPanel.tsx', text: /votre compte/ },
  { file: 'features/projectfolder/texts.ts', text: /contacter cet emplacement avec votre compte/ },
  { file: 'features/sharing/sharing-messages.ts', text: /votre poste n’a pas le droit de le lire/ },
];

const OTHER_SYSTEMS_ENGINE: { file: string; text: RegExp }[] = [
  { file: 'backend/modules/documents/folder.ts', text: /votre compte n’y a pas le droit d’écrire/ },
  { file: 'backend/shared/reserved.ts', text: /n’est pas lisible avec vos droits/ },
  { file: 'backend/process/chosen-files.ts', text: /Vérifiez vos droits sur ce dossier et la place libre/ },
  { file: 'backend/shared/files-io.ts', text: /Le système refuse l’accès à un fichier : .* ou vos droits ne suffisent pas/ },
  { file: 'backend/util/errors.ts', text: /Vérifiez vos droits sur ce fichier/ },
  { file: 'core/contracts/project-folder.ts', text: /Votre compte n’a pas accès à ce dossier/ },
  { file: 'core/domain/sharing-text.ts', text: /pas le droit d’y écrire/ },
  { file: 'backend/modules/providers/chatgpt-account.ts', text: /votre compte ChatGPT/i },
  { file: 'backend/modules/providers/claude-code-runner.ts', text: /votre compte Claude/ },
  { file: 'backend/modules/providers/service.ts', text: /connexion par compte|ChatGPT|avec votre compte, jamais par une clé|votre compte Claude/ },
  { file: 'backend/modules/providers/fixed-address.ts', text: /connexion par compte/ },
  { file: 'core/providers/claude-code.ts', text: /votre compte Claude/ },
  { file: 'core/providers/status.ts', text: /^à essayer avec votre compte$/ },
  { file: 'core/providers/protocols.ts', text: /votre compte Claude/ },
  { file: 'core/connectors/descriptors/glpi.ts', text: /votre compte GLPI/ },
  { file: 'core/connectors/descriptors/glpi.ts', text: /avec le droit « api »/ },
  { file: 'core/connectors/catalog/glpi.ts', text: /sur la page de GLPI, avec votre compte habituel/ },
  { file: 'core/connectors/descriptors/jira.ts', text: /votre compte Atlassian/ },
  { file: 'core/connectors/descriptors/trello-cards.ts', text: /pour votre compte, en lecture/ },
  { file: 'core/communications/library.ts', text: /ci-dessous le compte rendu/ },
];

function refusedTexts(files: readonly { file: string; source: string }[], allowed: readonly { file: string; text: RegExp }[]) {
  const used = new Set<number>();
  const refused = files.flatMap(({ file, source }) =>
    displayedTexts(source, file)
      .filter((t) => REFUSED.test(t.text))
      .filter((t) => {
        const i = allowed.findIndex((x) => x.file === file && x.text.test(t.text));
        if (i >= 0) used.add(i);
        return i < 0;
      })
      .map((t) => `${file}:${t.line} ${t.text}`),
  );
  return { refused, unused: allowed.filter((_, i) => !used.has(i)).map((x) => `${x.file} ${x.text}`) };
}

describe('RCI-07 — plus de compte ni de droits dans les écrans', () => {
  it('la règle reconnaît les anciennes phrases', () => {
    for (const t of ['Votre compte ne lit pas l’historique de cet élément.', 'Vos droits ne le permettent pas.', 'Vous n’avez pas le droit d’archiver.']) expect(t).toMatch(REFUSED);
  });

  it('aucun texte affiché ne parle d’un compte ou de droits de Project OS', () => {
    expect(refusedTexts(FILES, OTHER_SYSTEMS)).toEqual({ refused: [], unused: [] });
  });

  it('aucune phrase du noyau ni du moteur non plus (RCD-11)', () => {
    expect(refusedTexts(ENGINE, OTHER_SYSTEMS_ENGINE)).toEqual({ refused: [], unused: [] });
  });

  it('les aides de droits retirées ne reviennent pas', () => {
    const gone = /(^|\/)(permissions|pilot-rights|creation-right|gantt-rights|status-rights|partial-read-notice|reads-each-item)\.tsx?$/;
    expect(FILES.map((f) => f.file).filter((f) => gone.test(f))).toEqual([]);
  });
});
