/**
 * D-427 (OPS-N05) — case « Effacer aussi les réglages et les clés gardées sur ce poste » du désinstallateur Windows :
 * décochée par défaut, limitée au dossier des réglages (%APPDATA%\Project OS), jamais en mode silencieux, à une mise
 * à jour ni pour une installation « pour tous les utilisateurs ». Le script est lu et vérifié ; la construction par
 * electron-builder est faite dans installateur-sans-libreoffice.test.ts. Rien n'est exécuté sous Windows ici.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const nsh = readFileSync(resolve('build/installer.nsh'), 'utf8');
const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf8')) as { productName?: string };
const builder = readFileSync(resolve('electron-builder.yml'), 'utf8');
const page = nsh.slice(nsh.indexOf('!macro customUnWelcomePage'), nsh.indexOf('!macro customUnInstall\n'));
const unInstall = nsh.slice(nsh.indexOf('!macro customUnInstall\n'));

describe('désinstallateur : effacer aussi les réglages (D-427)', () => {
  it('le dossier visé est le dossier des réglages, nommé d\'après le productName de package.json, rien d\'autre', () => {
    // userData d'Electron (%APPDATA%\<productName>) et ${PRODUCT_NAME} du script viennent tous deux de productName.
    expect(pkg.productName).toBe('Project OS');
    expect(builder).toMatch(/^productName: Project OS$/m);
    expect(nsh).toContain('!define POS_SETTINGS_DIR "$APPDATA\\${PRODUCT_NAME}"');
    const effacements = unInstall.match(/RMDir \/r "[^"]*"/g) ?? [];
    expect(effacements).toEqual(['RMDir /r "${POS_SETTINGS_DIR}"']);
    // Seul autre dossier effacé par le script : l'ancienne copie de LibreOffice que Project OS avait installée.
    expect(new Set(nsh.match(/RMDir \/r "[^"]*"/g))).toEqual(new Set(['RMDir /r "${POS_OLD_LO_DIR}"', 'RMDir /r "${POS_SETTINGS_DIR}"']));
    expect(nsh).not.toMatch(/RMDir \/r "[^"]*(DOCUMENTS|PROFILE|Documents)[^"]*"/i);
    expect(nsh).not.toMatch(/\$DOCUMENTS|\$PROFILE/);
  });

  it('case décochée par défaut, état lu seulement à la sortie de la page', () => {
    expect(page).toContain('StrCpy $posEraseSettings "0"');
    expect(page).toContain('${NSD_Uncheck} $posEraseCheckbox');
    expect(page).not.toContain('${NSD_Check} ');
    expect(page).toMatch(/\$\{If\} \$0 == \$\{BST_CHECKED\}\r?\n {4}StrCpy \$posEraseSettings "1"\r?\n {2}\$\{Else\}\r?\n {4}StrCpy \$posEraseSettings "0"/);
    expect(page).toContain('Effacer aussi les réglages et les clés gardées sur ce poste (vos Espaces de travail et vos sauvegardes ne sont pas touchés)');
    expect(page).toContain('UninstPage custom un.posSettingsPage un.posSettingsLeave');
  });

  it('mode silencieux et mise à jour : la page est sautée et rien n\'est effacé', () => {
    expect(page).toMatch(/Function un\.posSettingsPage\r?\n {2}StrCpy \$posEraseSettings "0"\r?\n {2}\$\{If\} \$\{Silent\}\r?\n {2}\$\{OrIf\} \$\{isUpdated\}\r?\n/);
    expect(unInstall).toMatch(/\$\{IfNot\} \$\{Silent\}\r?\n {2}\$\{AndIfNot\} \$\{isUpdated\}[\s\S]*\$\{If\} \$posEraseSettings == "1"[\s\S]*RMDir \/r "\$\{POS_SETTINGS_DIR\}"/);
    // Le seul effacement des réglages est sous la condition ci-dessus et sous la case cochée.
    expect(nsh.match(/RMDir \/r "\$\{POS_SETTINGS_DIR\}"/g)).toHaveLength(1);
  });

  it('installation « pour tous les utilisateurs » : page non proposée et rien effacé', () => {
    // Nom exact de la variable d'electron-builder (multiUser.nsh : « Var installMode », valeurs « all » / « CurrentUser »).
    const multiUser = readFileSync(resolve('node_modules/app-builder-lib/templates/nsis/multiUser.nsh'), 'utf8');
    expect(multiUser).toContain('Var installMode');
    expect(multiUser).toContain('StrCpy $installMode all');
    // La page s'arrête avant d'afficher quoi que ce soit.
    expect(page).toMatch(/\$\{OrIf\} \$\{isUpdated\}\r?\n {2}\$\{OrIf\} \$installMode == "all"\r?\n {4}Abort/);
    // Et l'effacement reste gardé au moment de désinstaller (le mode peut être choisi après la page).
    expect(unInstall).toMatch(/\$\{If\} \$posEraseSettings == "1"\r?\n\s*\$\{AndIf\} \$installMode != "all"\r?\n\s*SetShellVarContext current\r?\n\s*\$\{If\} "\$APPDATA" != ""/);
    // Plus de bascule vers le contexte « current » quand l'installation est « all ».
    expect(nsh).not.toMatch(/\$\{If\} \$installMode == "all"\r?\n\s*SetShellVarContext current/);
  });

  it('effacement incomplet : erreurs remises à zéro avant, message honnête après', () => {
    expect(unInstall).toMatch(/ClearErrors\r?\n\s*RMDir \/r "\$\{POS_SETTINGS_DIR\}"\r?\n\s*\$\{If\} \$\{Errors\}\r?\n\s*DetailPrint "Certains réglages n'ont pas pu être effacés/);
    expect(unInstall).toMatch(/MessageBox MB_OK\|MB_ICONEXCLAMATION "Certains réglages n'ont pas pu être effacés[^"]*" \/SD IDOK/);
  });

  it('deux installations : la case vient après « laquelle retirer ? », posée une seule fois (IW-14, D-1305)', () => {
    expect(page.indexOf('!insertmacro PAGE_INSTALL_MODE')).toBeGreaterThan(0);
    expect(page.indexOf('!insertmacro PAGE_INSTALL_MODE')).toBeLessThan(page.indexOf('UninstPage custom un.posSettingsPage'));
    // La question d'electron-builder, posée entre nos deux crochets, est coupée par cette constante, et par elle seule.
    const amont = readFileSync(resolve('node_modules/app-builder-lib/templates/nsis/assistedInstaller.nsh'), 'utf8');
    const un = amont.slice(amont.indexOf('customUnWelcomePage'));
    expect(un).toMatch(/customUnWelcomePage[\s\S]*!ifndef INSTALL_MODE_PER_ALL_USERS\s*!insertmacro PAGE_INSTALL_MODE\s*!endif[\s\S]*MUI_UNPAGE_INSTFILES[\s\S]*customUninstallPage/);
    expect(page).toMatch(/!insertmacro PAGE_INSTALL_MODE\n!define INSTALL_MODE_PER_ALL_USERS\n/);
    expect(nsh).toMatch(/!macro customUninstallPage\n {2}!undef INSTALL_MODE_PER_ALL_USERS\n!macroend/);
  });
});
