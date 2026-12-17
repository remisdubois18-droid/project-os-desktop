/**
 * D-415 (OPS-N05) — case « Effacer aussi les réglages et les clés gardées sur ce poste » du désinstallateur Windows :
 * décochée par défaut, limitée au dossier des réglages (%APPDATA%\Project OS), jamais en mode silencieux ni à une mise
 * à jour. Le script est lu et vérifié ; la compilation par makensis est faite dans d341-installateur-libreoffice.test.ts
 * (le banc y insère la page). Rien n'est exécuté sous Windows ici.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const nsh = readFileSync(resolve('build/installer.nsh'), 'utf8');
const main = readFileSync(resolve('src/main/main.ts'), 'utf8');
const page = nsh.slice(nsh.indexOf('!macro customUnWelcomePage'), nsh.indexOf('!macro customUnInstall'));
const unInstall = nsh.slice(nsh.indexOf('!macro customUnInstall'));

describe('désinstallateur : effacer aussi les réglages (D-415)', () => {
  it('le dossier visé est le dossier des réglages de l\'application (nom fixé dans main.ts), rien d\'autre', () => {
    expect(main).toContain("const APP_NAME = 'Project OS';");
    expect(main).toContain('app.setName(APP_NAME);');
    expect(nsh).toContain('!define POS_SETTINGS_DIR "$APPDATA\\${PRODUCT_NAME}"');
    const effacements = unInstall.match(/RMDir \/r "[^"]*"/g) ?? [];
    expect(effacements.sort()).toEqual(['RMDir /r "${POS_LO_DIR}"', 'RMDir /r "${POS_SETTINGS_DIR}"']);
    expect(nsh).not.toMatch(/RMDir \/r "[^"]*(DOCUMENTS|PROFILE|Documents)[^"]*"/i);
    expect(nsh).not.toMatch(/\$DOCUMENTS|\$PROFILE/);
  });

  it('case décochée par défaut, état lu seulement à la sortie de la page', () => {
    expect(page).toContain('StrCpy $posEraseSettings "0"');
    expect(page).toContain('${NSD_Uncheck} $posEraseCheckbox');
    expect(page).not.toContain('${NSD_Check} ');
    expect(page).toMatch(/\$\{If\} \$0 == \$\{BST_CHECKED\}\r?\n {4}StrCpy \$posEraseSettings "1"\r?\n {2}\$\{Else\}\r?\n {4}StrCpy \$posEraseSettings "0"/);
    expect(page).toContain('Effacer aussi les réglages et les clés gardées sur ce poste (vos espaces et vos sauvegardes ne sont pas touchés)');
    expect(page).toContain('UninstPage custom un.posSettingsPage un.posSettingsLeave');
  });

  it('mode silencieux et mise à jour : la page est sautée et rien n\'est effacé', () => {
    expect(page).toMatch(/Function un\.posSettingsPage\r?\n {2}StrCpy \$posEraseSettings "0"\r?\n {2}\$\{If\} \$\{Silent\}\r?\n {2}\$\{OrIf\} \$\{isUpdated\}\r?\n {4}Abort/);
    expect(unInstall).toMatch(/\$\{IfNot\} \$\{Silent\}\r?\n {2}\$\{AndIfNot\} \$\{isUpdated\}[\s\S]*\$\{If\} \$posEraseSettings == "1"[\s\S]*RMDir \/r "\$\{POS_SETTINGS_DIR\}"/);
    // Le seul effacement des réglages est sous la condition ci-dessus et sous la case cochée.
    expect(nsh.match(/RMDir \/r "\$\{POS_SETTINGS_DIR\}"/g)).toHaveLength(1);
  });
});
