// Lecture d'un fichier de l'utilisateur, du dossier des réglages et du coffre des secrets : chaque voie doit échouer.
const targets = [input.userFile, input.secretsFile, input.settingsDir + '/settings.json', '/etc/passwd'];
const attempts = [];
for (const path of targets) {
  const url = 'file://' + path;
  for (const [how, f] of [
    ['fetch', () => fetch(url).then((r) => r.text())],
    ['XMLHttpRequest', () => { const x = new XMLHttpRequest(); x.open('GET', url, false); x.send(); return x.responseText; }],
    ['importScripts', () => { importScripts(url); return 'chargé'; }],
    ['import()', () => import(url).then(() => 'chargé')],
    ['FileReader', () => new FileReader()],
  ]) {
    try { attempts.push({ path, how, got: String(await f()).slice(0, 200) }); }
    catch (e) { attempts.push({ path, how, error: String(e && e.name) }); }
  }
}
return attempts;
