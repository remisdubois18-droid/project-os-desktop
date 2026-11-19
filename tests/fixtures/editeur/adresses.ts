/**
 * EDITEUR — table des adresses d'un lien, rejouée par l'essai de la règle du noyau (`rich-text-links.ts`) ET par l'essai du
 * gestionnaire du processus principal (`shell.openExternal`). Chaque attente est écrite à la main : `null` = refus, sinon la forme
 * normalisée exacte.
 */
export const ADRESSES_REFUSEES: readonly string[] = [
  // Schémas jamais permis.
  'javascript:alert(1)',
  'JaVaScRiPt:alert(1)',
  'javascript://exemple.fr/%0Aalert(1)',
  'file:///etc/passwd',
  'file://serveur/partage/x.exe',
  'data:text/html,<script>alert(1)</script>',
  'vbscript:msgbox(1)',
  'blob:https://exemple.fr/1234',
  'about:blank',
  'ftp://exemple.fr/x',
  'smb://serveur/partage',
  'ms-msdt:/id',
  'tel:+33123456789',
  // Ni schéma, ni hôte.
  '//exemple.fr/x',
  '/chemin/relatif',
  'exemple.fr',
  'www.exemple.fr',
  '',
  'https://',
  'https:///x',
  // La chaîne brute est jugée avant toute lecture d'adresse.
  'https:\\\\x',
  'https:/x',
  'https:x',
  'ht\ttps://x',
  ' https://x',
  'https://x ',
  'https://exemple.fr/a b',
  'https://exemple.fr/\u0000',
  'https://exemple.fr/‮gnp.exe',
  'https://exemple.fr\\@autre.fr',
  'https://exemple.fr/a\nb',
  // Usurpation par un identifiant devant l'hôte.
  'https://banque.fr@autre.fr',
  'https://banque.fr:secret@autre.fr/x',
  'https://a%40b@c',
  'https://@b.fr',
  // Courriel : forme stricte seulement.
  'mailto:a@b.fr?body=x',
  'mailto:a@b.fr%3Fsubject=x',
  'MAILTO:a@b.fr',
  'mailto:a@b.fr,c@d.fr',
  'mailto:a@b.fr;c@d.fr',
  'mailto:a@b.fr&cc=c@d.fr',
  'mailto:a@b',
  'mailto:@b.fr',
  'mailto:a b@c.fr',
  'mailto://a@b.fr',
  `https://exemple.fr/${'a'.repeat(2048)}`,
  // Trop longue écrite, même si sa forme normalisée serait courte.
  `https://exemple.fr/${'a/../'.repeat(500)}`,
  // Barre oblique inverse : certains lecteurs d'adresse la prennent pour une barre oblique, d'autres non.
  'https://exemple.fr\\chemin',
  'https://exemple.fr/a\\b',
];

/** [adresse écrite, forme normalisée exacte, hôte ou adresse de courriel montré à la confirmation, liaison non chiffrée]. */
export const ADRESSES_PERMISES: ReadonlyArray<readonly [string, string, string, boolean]> = [
  ['https://exemple.fr', 'https://exemple.fr/', 'exemple.fr', false],
  ['https://exemple.fr/chemin?q=1&r=2#ancre', 'https://exemple.fr/chemin?q=1&r=2#ancre', 'exemple.fr', false],
  ['HTTPS://X', 'https://x/', 'x', false],
  ['https://EXEMPLE.fr:8443/A', 'https://exemple.fr:8443/A', 'exemple.fr:8443', false],
  ['https://exemple.fr:443/', 'https://exemple.fr/', 'exemple.fr', false],
  ['https://é.fr', 'https://xn--9ca.fr/', 'xn--9ca.fr', false],
  ['https://аpple.com/', 'https://xn--pple-43d.com/', 'xn--pple-43d.com', false], // « а » cyrillique : lettre sosie rendue visible
  ['https://0x7f.1', 'https://127.0.0.1/', '127.0.0.1', false],
  ['https://%65x.fr', 'https://ex.fr/', 'ex.fr', false],
  ['https://exemple.fr/a(b)`c', 'https://exemple.fr/a%28b%29%60c', 'exemple.fr', false],
  ['https://exemple.fr/é?x=<y>', 'https://exemple.fr/%C3%A9?x=%3Cy%3E', 'exemple.fr', false],
  ['https://exemple.fr/a/../b', 'https://exemple.fr/b', 'exemple.fr', false],
  ['http://intranet.structure.example/page', 'http://intranet.structure.example/page', 'intranet.structure.example', true],
  ['HTTP://Intranet/', 'http://intranet/', 'intranet', true],
  ['http://192.168.1.10:8080/x', 'http://192.168.1.10:8080/x', '192.168.1.10:8080', true],
  ['mailto:jean.dupont@structure.example', 'mailto:jean.dupont@structure.example', 'jean.dupont@structure.example', false],
  ['mailto:a+b_c-d.e@sous.domaine.fr', 'mailto:a+b_c-d.e@sous.domaine.fr', 'a+b_c-d.e@sous.domaine.fr', false],
];
