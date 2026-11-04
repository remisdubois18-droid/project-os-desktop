#!/usr/bin/env node
/*
 * Contrôle de la maquette du Studio (lot SM-03) — script hors suite, jamais livré avec le produit.
 *
 * Lancement : node docs/studio/maquette/controle-maquette.cjs [chemin-de-la-maquette]
 * Prérequis : Playwright et Chromium (require('playwright'), chromium.launch() sans option).
 * Sortie : une ligne par vérification (OK / ÉCHEC), puis le total ; code de sortie 1 s'il y a un échec.
 * Aucun réseau : la maquette est ouverte depuis le disque (file://).
 *
 * Ce que le script mesure (fiche SM-03, étape 2) :
 *  - la page : taille, doctype, charset, scripts analysables (new Function), ni « http », « fetch( » ni « <script src » ;
 *  - 4 configurations (400 px et 1280 px, thème clair et sombre) : compatMode « CSS1Compat », aucune erreur de console,
 *    aucun défilement horizontal, bandeau « Maquette : … » sur chacun des 18 écrans, aucun mot interdit (§4), aucune
 *    « règle » seule, aucune garantie non construite ;
 *  - les 14 flèches du §60 suivies au clic (parcours continu, sans le fil de la maquette) ;
 *  - le Test A : 7 boutons comptés, 5 étapes, 2 points, 3 documents, arrêt hors parcours ;
 *  - le clavier (Aller au contenu d'abord, flèches, Alt + flèches, Échap), la lecture seule, E09, E11, la méthode vide,
 *    le motif d'archivage, « pour information » et la sortie d'une étape.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const FILE = path.resolve(process.argv[2] || path.join(__dirname, 'studio-maquette.html'));
const URL = 'file://' + FILE;
const BANDEAU = 'Maquette : rien n’est enregistré. Ce n’est pas le logiciel.';
const results = [];
function rec(name, ok, detail) {
  results.push({ name, ok: !!ok, detail: detail || '' });
  console.log((ok ? 'OK     ' : 'ÉCHEC  ') + name + (detail ? ' — ' + detail : ''));
}
const norm = s => String(s || '').replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();

/* ---------- 1. La page, lue comme un fichier ---------- */
function controlesFichier() {
  const src = fs.readFileSync(FILE, 'utf8');
  rec('Fichier : taille (≈ 229 368 octets prévus au plan, moins de 400 000)', Buffer.byteLength(src) < 400000, Buffer.byteLength(src) + ' octets');
  rec('Fichier : commence par <!doctype html> et porte <meta charset="utf-8"> (copie du dépôt)', /^<!doctype html>/i.test(src) && /<meta charset="utf-8">/i.test(src));
  rec('Critère 3 : ni « http », « fetch( » ni « <script src »', !/http/i.test(src) && !/fetch\(/.test(src) && !/<script\s+src/i.test(src) && !/XMLHttpRequest|WebSocket|sendBeacon/.test(src));
  const scripts = [...src.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  let ok = scripts.length > 0;
  for (const s of scripts) { try { new Function(s); } catch (e) { ok = false; console.log('  analyse : ' + e.message); } }
  rec('Les scripts de la page s’analysent (new Function), ' + scripts.length + ' script(s)', ok);
  return src;
}

/* Mots interdits (§4) : on cherche dans le texte rendu, écran par écran. */
const INTERDITS = [
  /\b(node|edge|trigger|workflow|state machine|rollback|schema|payload|hook|handler|JSON|API)\b/i,
  /\bexpressions?\b/i, /identifiant technique/i, /\bsyntaxe\b/i,
  /livrable/i, /d[ée]rogation/i, /\bJalons?\b/, /D[ée]pr[ée]cier/i, /Remettre en service/i,
  /\bDSI\b/, /structure/i, /Exempleville/i, /Expression (du|de) besoin/i, /https?:/i, /\(s\)/,
  /copie de s[ée]curit[ée]/i, /sauvegarde automatique/i, /aucun nom/i, /garanti/i, /m[ée]thode seule/i
];
/* « règle » seul : seules les formes « règle(s) de la méthode », « modèle(s) de règle » et le nom du Kanban sont admises. */
function regleSeule(t) {
  const x = t.replace(/r[èe]gles? de la m[ée]thode/gi, '').replace(/mod[èe]les? de r[èe]gles?/gi, '').replace(/r[èe]gles? automatiques?/gi, '');
  const m = x.match(/.{0,40}\br[èe]gles?\b.{0,40}/i);
  return m ? m[0] : null;
}

/* ---------- 2. Outils de page ---------- */
async function nouvellePage(browser, cfg) {
  const ctx = await browser.newContext({ viewport: { width: cfg.w, height: cfg.w < 600 ? 800 : 900 }, colorScheme: cfg.theme });
  const page = await ctx.newPage();
  page.setDefaultTimeout(4000);
  const errs = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ' ' + m.text()); });
  page.on('pageerror', e => errs.push('pageerror ' + e.message));
  page.on('requestfailed', r => errs.push('requestfailed ' + r.url()));
  await page.goto(URL);
  return { ctx, page, errs };
}
const clic = (page, k) => page.click('[data-k="' + k + '"]');
const titre = async page => norm(await page.evaluate(() => { const h = document.querySelector('#modal-root h2, main h1'); return h ? h.textContent : ''; }));
const principal = async page => norm(await page.evaluate(() => document.getElementById('main').innerText));
const modal = async page => norm(await page.evaluate(() => document.getElementById('modal-root').innerText));
const testA = async page => norm(await page.textContent('.testa'));
const nTestA = async page => Number((await testA(page)).match(/Test A : (\d+)/)[1]);
const visible = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return !!(e && e.offsetParent !== null || e && getComputedStyle(e).position === 'fixed'); }, sel);
async function defilementHorizontal(page) {
  return page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth);
}

/* ---------- 3. Les 14 flèches du §60, suivies au clic ---------- */
const POINTS = ['Studio', 'Nouvelle méthode', 'Ajouter mes étapes', 'Ajouter mes validations', 'Ajouter mes documents', 'Ajouter mes réunions',
  'Ajouter éventuellement mes règles de la méthode', 'Essayer ma méthode', 'Corriger les problèmes', 'Publier', 'Créer un projet avec cette méthode',
  'Faire évoluer la méthode', 'Publier une nouvelle version', 'Conserver les anciens projets sans changement', 'Migrer volontairement un projet si nécessaire'];

async function fleches(page, cfg) {
  const tag = ' [' + cfg.nom + ']';
  const fait = [];
  const flèche = async (i, nom, fn) => {
    let ok = false, detail = '';
    try { detail = (await fn()) || ''; ok = true; } catch (e) { detail = norm(e.message).slice(0, 160); }
    rec('Flèche ' + (i + 1) + '/14 : « ' + POINTS[i] + ' » → « ' + POINTS[i + 1] + ' »' + tag, ok, ok ? detail : detail);
    fait.push(ok);
  };
  const exige = (c, msg) => { if (!c) throw new Error(msg); };
  const attendTitre = async (re, msg) => { const t = await titre(page); exige(re.test(t), msg + ' (titre lu : « ' + t + ' »)'); };
  const pageAssistant = async n => attendTitre(new RegExp('Page ' + n + ' sur 7'), 'page ' + n + ' attendue');

  /* 1 : Studio → Nouvelle méthode. Le bandeau « Créer une méthode » est sur l'écran du Studio : aucune navigation, 4 chemins. */
  await flèche(0, '', async () => {
    exige(/^Méthodes$/.test(await titre(page)), 'le Studio n’est pas affiché');
    const b = await page.$$eval('[data-k="band"] button.path', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
    exige(b.length === 4, 'quatre chemins attendus, ' + b.length + ' vus');
    exige(await visible(page, '[data-k="band"]'), 'bandeau non visible');
    return '4 chemins, sans changer d’écran';
  });
  /* 2 : Nouvelle méthode → étapes (assistant, page 2). */
  await flèche(1, '', async () => {
    await clic(page, 'path-assistant'); await pageAssistant(1);
    await clic(page, 'w-fill-atelier'); await clic(page, 'w-next'); await pageAssistant(2);
    exige(await visible(page, '#w-steps'), 'zone des étapes absente');
  });
  /* 3 : étapes → validations (page 3). */
  await flèche(2, '', async () => { await clic(page, 'w-next'); await pageAssistant(3); exige(/Certaines étapes doivent-elles être validées/.test(await principal(page)), 'question des validations absente'); });
  /* 4 : validations → documents (page 4). */
  await flèche(3, '', async () => { await clic(page, 'w-next'); await pageAssistant(4); exige(/Quels documents sont indispensables/.test(await principal(page)), 'question des documents absente'); });
  /* 5 : documents → réunions (page 5). */
  await flèche(4, '', async () => { await clic(page, 'w-next'); await pageAssistant(5); exige(/Quelles réunions sont nécessaires/.test(await principal(page)), 'question des réunions absente'); });
  /* 6 : réunions → règles de la méthode (pages 6 puis 7). */
  await flèche(5, '', async () => { await clic(page, 'w-next'); await pageAssistant(6); await clic(page, 'w-next'); await pageAssistant(7); exige(/Certaines règles de la méthode changent-elles/.test(await principal(page)), 'question des règles absente'); });
  /* 7 : règles → Essayer. */
  await flèche(6, '', async () => { await clic(page, 'w-create'); await attendTitre(/Méthode Atelier/, 'brouillon attendu'); exige(/Brouillon créé : rien n’est publié\./.test(await principal(page)), 'phrase « Brouillon créé » absente'); exige(await visible(page, '[data-k="sc-publish"]'), 'écran d’essai absent'); });
  /* 8 : Essayer → Corriger. */
  await flèche(7, '', async () => { await clic(page, 'tab-problemes'); exige(/\d+ problèmes? détectés?? : \d+ bloquant/.test(await principal(page)), 'comptage des problèmes absent'); });
  /* 9 : Corriger → Publier. */
  await flèche(8, '', async () => { await clic(page, 'ed-publish'); const m = await modal(page); exige(/Publier « Méthode Atelier » version 1\.0\.0/.test(m), 'fenêtre de publication absente'); exige(/Publier définitivement la version 1\.0\.0 malgré 5 points à vérifier/.test(m), 'bouton de publication attendu : malgré 5 points à vérifier'); });
  /* 10 : Publier → Créer un projet avec cette méthode. */
  await flèche(9, '', async () => { await clic(page, 'pub-ok'); await attendTitre(/Méthode Atelier/, 'page de la méthode'); await clic(page, 'mp-use'); await attendTitre(/Nouveau projet/, 'nouveau projet attendu'); });
  /* 11 : Créer un projet → Faire évoluer la méthode (nouvelle version 1.1.0). */
  await flèche(10, '', async () => {
    await page.fill('[data-k="np-name"]', 'Projet A'); await clic(page, 'np-ok'); await attendTitre(/Projet A est créé/, 'projet créé attendu');
    await clic(page, 'side-Méthodes'); await clic(page, 'open-atelier'); await clic(page, 'mp-new'); await attendTitre(/Méthode Atelier/, 'brouillon 1.1.0'); exige(/Brouillon 1\.1\.0/.test(await principal(page)), 'brouillon 1.1.0 attendu');
  });
  /* 12 : Faire évoluer → Publier une nouvelle version. */
  await flèche(11, '', async () => { await clic(page, 'ed-publish'); const m = await modal(page); exige(/Publier « Méthode Atelier » version 1\.1\.0/.test(m), 'fenêtre de publication 1.1.0 absente'); await clic(page, 'pub-ok'); exige(/1\.1\.0/.test(await principal(page)), 'version 1.1.0 non publiée'); });
  /* 13 : nouvelle version → anciens projets sans changement (projet A reste en 1.0.0). */
  await flèche(12, '', async () => { await clic(page, 'mpp-A'); const t = await principal(page); exige(/Ce projet suit la version 1\.0\.0 de « Méthode Atelier »\. La version 1\.1\.0 existe : rien ne change pour ce projet tant que vous ne changez pas de version\./.test(t), 'phrase de E15 absente'); });
  /* 14 : anciens projets → Migrer. */
  await flèche(13, '', async () => { await page.click('text=Voir ce qui changerait'); const t = await principal(page); exige(/Passer le projet A de la version 1\.0\.0 à la version 1\.1\.0/.test(t), 'écran de changement de version absent'); exige(/Éléments nouveaux restés derrière le projet|Non applicable/.test(t) || /Impact sur ce projet/.test(t), 'impacts absents'); });
  const n = fait.filter(Boolean).length;
  rec('Les 14 flèches du §60 se suivent au clic (critère 1)' + tag, n === 14, n + '/14');
}

/* ---------- 4. Les 18 écrans ---------- */
async function ecrans(page, cfg, collecte) {
  const tag = ' [' + cfg.nom + ']';
  await page.evaluate(() => { const d = document.querySelector('[data-k="rv-som"]'); if (d) d.open = true; });
  const liste = await page.$$eval('[data-k^="jump-"]', e => e.map(x => ({ k: x.dataset.k, h: x.dataset.h, l: x.textContent.trim() })));
  rec('Sommaire : 18 écrans listés' + tag, liste.length === 18 || liste.length === 19, liste.length + ' entrées');
  let sansBandeau = [], deborde = [], vides = [];
  for (const compte of ['admin', 'lecture']) {
    await page.selectOption('#rv-compte', compte);
    for (const e of liste) {
      await page.evaluate(h => { const d = document.querySelector('[data-k="rv-som"]'); if (d) d.open = true; }, e.h);
      await page.click('[data-k="' + e.k + '"]');
      const bandeau = norm(await page.textContent('.maq-band'));
      const txt = norm(await page.evaluate(() => document.body.innerText));
      if (bandeau !== BANDEAU || !(await visible(page, '.maq-band'))) sansBandeau.push(compte + ':' + e.h);
      if ((await defilementHorizontal(page)) > 1) deborde.push(compte + ':' + e.h);
      if (!(await principal(page)).length) vides.push(compte + ':' + e.h);
      if (collecte) collecte.push({ compte, h: e.h, txt });
      if (await page.evaluate(() => !!document.querySelector('#modal-root .modal'))) { await page.keyboard.press('Escape'); await page.waitForTimeout(40); }
    }
  }
  await page.selectOption('#rv-compte', 'admin');
  rec('Critère 2 : bandeau « ' + BANDEAU + ' » visible sur chaque écran, deux comptes' + tag, !sansBandeau.length, sansBandeau.join(', '));
  rec('Aucun défilement horizontal sur les écrans, deux comptes' + tag, !deborde.length, deborde.join(', '));
  rec('Aucun écran vide' + tag, !vides.length, vides.join(', '));
}

/* ---------- 5. Test A ---------- */
async function controleTestA(browser, cfg) {
  const tag = ' [' + cfg.nom + ']';
  const { ctx, page, errs } = await nouvellePage(browser, cfg);
  const boutons = [];
  const vu = async (k, nom) => { boutons.push(nom); await clic(page, k); };
  await vu('path-assistant', '1 Créer avec un assistant');
  await clic(page, 'w-fill-testa');
  rec('Test A : le remplissage d’exemple ne compte pas' + tag, (await nTestA(page)) === 1, await testA(page));
  await vu('w-next', '2 Suivant (nom)'); await vu('w-next', '3 Suivant (5 étapes)'); await vu('w-next', '4 Suivant (2 points)');
  await vu('w-create', '5 Créer et essayer ma méthode (3 documents)');
  await vu('sc-publish', '6 Publier…');
  const m = await modal(page);
  rec('Test A : bouton « Publier définitivement la version 1.0.0 malgré 4 points à vérifier »' + tag, /Publier définitivement la version 1\.0\.0 malgré 4 points à vérifier/.test(m), '');
  await vu('pub-ok', '7 Publier définitivement');
  const n = await nTestA(page);
  rec('Critère 9 : Test A, 7 boutons comptés, seuil de 10 tenu' + tag, n === 7 && /réussi/.test(await testA(page)), boutons.length + ' boutons cliqués ; compteur : ' + (await testA(page)));
  /* Contenu de la méthode publiée : 5 étapes, 2 points, 3 documents. */
  await page.click('[data-k="side-Méthodes"]');
  const carte = norm(await page.evaluate(() => { const c = [...document.querySelectorAll('.cards li, .cards > *')].find(x => /Test A/.test(x.textContent)); return c ? c.textContent : ''; }));
  rec('Test A : la carte publiée dit 5 étapes, 2 points de validation, 3 documents' + tag, /5 étapes : Demande → Étude → Réalisation → Recette → Bilan/.test(carte) && /2 points de validation/.test(carte) && /3 documents/.test(carte), carte.slice(0, 200));
  /* Arrêt hors parcours : on quitte l'assistant par le menu. */
  const { ctx: c2, page: p2 } = await nouvellePage(browser, cfg);
  await clic(p2, 'path-assistant'); await clic(p2, 'w-next');
  rec('Critère 9 : un « Suivant » refusé (nom vide) ne compte pas' + tag, (await nTestA(p2)) === 1, await testA(p2));
  await p2.click('[data-k="side-Aide"]');
  const arret = await testA(p2);
  rec('Critère 9 : sortie de l’assistant par le menu : « interrompu », le compteur ne monte plus' + tag, /interrompu/.test(arret), arret);
  await c2.close();
  await ctx.close();
}

/* ---------- 6. Critères propres (clavier, droits, textes d'écran) ---------- */
async function criteresPropres(browser, cfg) {
  const tag = ' [' + cfg.nom + ']';
  /* Clavier : « Aller au contenu » est le premier arrêt de tabulation. */
  let { ctx, page, errs } = await nouvellePage(browser, cfg);
  await page.keyboard.press('Tab');
  const premier = norm(await page.evaluate(() => document.activeElement ? document.activeElement.textContent : ''));
  rec('Critère 4 : « Aller au contenu » est le premier arrêt de tabulation' + tag, premier === 'Aller au contenu', '« ' + premier + ' »');
  await page.keyboard.press('Enter');
  const surMain = await page.evaluate(() => { const a = document.activeElement; return !!a && document.getElementById('main').contains(a) || a === document.getElementById('main'); });
  rec('Critère 4 : « Aller au contenu » place le focus sur le contenu' + tag, surMain);
  await ctx.close();

  /* Frise : flèches, Alt + flèches, annonce. */
  ({ ctx, page, errs } = await nouvellePage(browser, cfg));
  await clic(page, 'path-assistant'); await clic(page, 'w-fill-atelier');
  for (let i = 0; i < 6; i++) await clic(page, 'w-next');
  await clic(page, 'w-create'); await clic(page, 'sc-back');
  const ids = await page.$$eval('.step-btn', e => e.map(x => x.dataset.id));
  await page.focus('.step-btn');
  await page.keyboard.press('ArrowRight');
  const idFocus = await page.evaluate(() => document.activeElement && document.activeElement.dataset.id);
  rec('Critère 4 : la flèche droite passe à l’étape suivante' + tag, idFocus === ids[1], ids.length + ' étapes');
  await page.keyboard.press('Alt+ArrowRight');
  await page.waitForTimeout(120);
  const annonce = norm(await page.textContent('#annonce'));
  rec('Critère 4 : Alt + flèche déplace l’étape et annonce « Étape déplacée en position 3 sur 4 »' + tag, annonce === 'Étape déplacée en position 3 sur 4', '« ' + annonce + ' »');
  /* Échap rend le focus : fenêtre de retrait. */
  const sel = await page.$('[data-k^="step-"]');
  await page.focus('.step-btn');
  const retirer = await page.$('[data-k^="ret-"]');
  if (retirer) { await retirer.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(80); await page.keyboard.press('Escape'); await page.waitForTimeout(80);
    const k = await page.evaluate(() => document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : '');
    rec('Critère 4 : Échap ferme la fenêtre et rend le focus à son bouton' + tag, /^ret-/.test(k), k);
  } else {
    await clic(page, 'ed-publish'); await page.waitForTimeout(80); await page.keyboard.press('Escape'); await page.waitForTimeout(80);
    const k = await page.evaluate(() => document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : '');
    rec('Critère 4 : Échap ferme la fenêtre de publication et rend le focus à son bouton' + tag, k === 'ed-publish', k);
  }
  await ctx.close();
}


/* ---------- 7. Textes et comportements des écrans (critères 5, 10, 11) ---------- */
const E09_LIGNES = [
  'Bloquant : le document « Procès-verbal de recette » est demandé pour un point qui n’existe plus. Aller au document',
  'À vérifier : l’étape « Demande » n’a aucun point de validation. Aller à l’étape',
  'À vérifier : l’étape « Bilan » n’a aucun point de validation. Aller à l’étape',
  'À vérifier : le document obligatoire « Fiche de demande » est dans une étape sans point de validation. Aller au document',
  'À vérifier : le document obligatoire « Bilan du projet » est dans une étape sans point de validation. Aller au document',
  'À vérifier : le document « Planning » n’est demandé par aucun point ni aucune règle de la méthode. Aller au document'
];
async function ouvreFil(page, i) { await page.evaluate(() => { const d = document.querySelector('[data-k="rv-fil"]'); if (d) d.open = true; }); await clic(page, 'fil-' + i); }
async function criteresDeContenu(browser, cfg) {
  const tag = ' [' + cfg.nom + ']';
  let { ctx, page } = await nouvellePage(browser, cfg);

  /* Critère 10 : E09, texte exact de SM-10 (2). */
  await ouvreFil(page, 8);
  const lignes = await page.$$eval('main li', e => e.map(x => x.innerText));
  const sans = t => norm(t).replace(/^[⛔⚠]️?\s*/, '');
  const lu = lignes.map(sans).filter(t => /^(Bloquant|À vérifier)/.test(t));
  const resume = norm(await page.evaluate(() => { const m = document.getElementById('main').innerText.match(/\d+ problèmes? détectés?? : \d+ bloquants?, \d+ à vérifier/); return m ? m[0] : ''; }));
  rec('Critère 10 : E09, « 6 problèmes détectés : 1 bloquant, 5 à vérifier »' + tag, resume === '6 problèmes détectés : 1 bloquant, 5 à vérifier', resume);
  rec('Critère 10 : E09, les six lignes sont celles de SM-10 (2), dans l’ordre' + tag, JSON.stringify(lu) === JSON.stringify(E09_LIGNES), lu.length + ' lignes lues' + (JSON.stringify(lu) === JSON.stringify(E09_LIGNES) ? '' : ' : ' + JSON.stringify(lu).slice(0, 300)));
  const icones = await page.$$eval('main li .sev', e => e.map(x => ({ icone: !!x.querySelector('[aria-hidden="true"]'), mot: /Bloquant|À vérifier/.test(x.innerText) })));
  rec('Critère 4 : la gravité est écrite (icône + mot), jamais la couleur seule' + tag, icones.length === 6 && icones.every(x => x.icone && x.mot), icones.length + ' problèmes');
  rec('Critère 10 : E05, « Vérifier la méthode (6 problèmes) »' + tag, /Vérifier la méthode \(6 problèmes\)/.test(await principal(page)));
  /* E11 avec un bloquant : bouton désactivé et phrase. */
  await clic(page, 'ed-publish');
  const m1 = await modal(page);
  const desactive = await page.evaluate(() => { const b = document.querySelector('[data-k="pub-ok"]'); return !!b && b.disabled; });
  rec('Critère 10 : E11 avec un bloquant : bouton désactivé et « Corrigez le problème bloquant avant de publier. »' + tag, desactive && /Corrigez le problème bloquant avant de publier\./.test(m1), m1.slice(0, 200));
  await page.keyboard.press('Escape');
  /* Correction : « Aller au document », puis « Rattacher à ce point ». */
  await clic(page, 'gp-0');
  await clic(page, 'fix-at-d5');
  await clic(page, 'tab-problemes');
  const r2 = norm(await page.evaluate(() => { const m = document.getElementById('main').innerText.match(/\d+ problèmes? détectés?? : \d+ bloquants?, \d+ à vérifier/); return m ? m[0] : ''; }));
  rec('Critère 10 : après correction, « 5 problèmes détectés : 0 bloquant, 5 à vérifier »' + tag, r2 === '5 problèmes détectés : 0 bloquant, 5 à vérifier', r2);
  await clic(page, 'ed-publish');
  const m2 = await modal(page);
  rec('Critère 10 : E11, « Publier définitivement la version 1.0.0 malgré 5 points à vérifier »' + tag, /Publier définitivement la version 1\.0\.0 malgré 5 points à vérifier/.test(m2));
  rec('Critère 10 : E11, texte d’irréversibilité' + tag, /La publication est irréversible\. Une fois publiée, cette version ne peut plus être modifiée ; pour la faire évoluer, vous créerez une nouvelle version\. Vos projets actuels ne changent pas\./.test(m2));
  await ctx.close();

  /* Critère 10 : « pour information » n'arrête rien ; la sortie ne peut pas l'être ; un document obligatoire non plus. */
  ({ ctx, page } = await nouvellePage(browser, cfg));
  await ouvreFil(page, 3);
  await clic(page, 'add-pt'); await page.fill('[data-k="fp-name"]', 'Point libre'); await page.check('[data-k="fp-lv-info"]');
  if (!(await page.isChecked('[data-k="fp-exit"]'))) await page.check('[data-k="fp-exit"]');
  await clic(page, 'fp-ok');
  const refus = norm(await page.evaluate(() => { const e = document.querySelector('.field-error'); return e ? e.textContent : ''; }));
  rec('Critère 10 : la sortie d’une étape ne peut pas être « pour information »' + tag, /La sortie d’une étape ne peut pas être « pour information »/.test(refus), refus);
  await page.uncheck('[data-k="fp-exit"]'); await clic(page, 'fp-ok');
  const apres = await principal(page);
  const bloq = await (async () => { await clic(page, 'tab-problemes'); return norm(await page.evaluate(() => { const m = document.getElementById('main').innerText.match(/\d+ problèmes? détectés?? : \d+ bloquants?, \d+ à vérifier/); return m ? m[0] : ''; })); })();
  const pubOk = await (async () => { await clic(page, 'ed-publish'); const d = await page.evaluate(() => { const b = document.querySelector('[data-k="pub-ok"]'); return !!b && !b.disabled; }); await page.keyboard.press('Escape'); return d; })();
  rec('Critère 10 : un point « pour information » hors sortie est accepté et n’arrête rien (publication non bloquée)' + tag, /Point libre — pour information/.test(apres) && pubOk, bloq);
  await ctx.close();

  /* Critère 10 : seule la décision de la sortie fait passer l'étape ; « obligatoire » refuse tant que le demandé manque. */
  ({ ctx, page } = await nouvellePage(browser, cfg));
  await page.goto(URL + '#projet-avance');
  await clic(page, 'dec-p1'); await clic(page, 'dec-r-0'); await clic(page, 'dec-ok');
  const m3 = await modal(page);
  const etat = norm(await principal(page));
  rec('Critère 10 : « obligatoire » : le passage est refusé tant qu’un élément demandé manque ; l’étape ne passe pas' + tag, /Le passage est refusé tant que manque : « Analyse des données personnelles »\./.test(m3) && /Étude — en cours/.test(etat), m3.slice(0, 160));
  rec('Critère 10 : seule la décision de la sortie fait passer l’étape (texte de l’écran)' + tag, /Sortie de l’étape : une décision accordée fait passer l’étape/.test(m3));
  await ctx.close();

  /* Critère 10 : méthode vide bloquante. */
  ({ ctx, page } = await nouvellePage(browser, cfg));
  await clic(page, 'path-empty');
  await page.fill('[data-k="vd-name"]', 'Méthode vide');
  await clic(page, 'vd-ok');
  const vide = norm(await principal(page));
  await clic(page, 'tab-problemes');
  const pv = norm(await principal(page));
  rec('Critère 10 : méthode vide : « Bloquant : la méthode n’a ni étape ni sorte d’élément : aucun projet ne pourrait la suivre. »' + tag, /Bloquant : la méthode n’a ni étape ni sorte d’élément : aucun projet ne pourrait la suivre\./.test(pv) && /1 problème détecté : 1 bloquant, 0 à vérifier/.test(pv), pv.slice(0, 200));
  await clic(page, 'ed-publish');
  const dv = await page.evaluate(() => { const b = document.querySelector('[data-k="pub-ok"]'); return !!b && b.disabled; });
  rec('Critère 10 : méthode vide : publication refusée (bouton désactivé)' + tag, dv);
  await ctx.close();

  /* Critère 10 : motif obligatoire pour archiver une version. */
  ({ ctx, page } = await nouvellePage(browser, cfg));
  await page.goto(URL + '#methode-chantiers');
  await clic(page, 'mp-arch');
  const motifVide = await page.evaluate(() => { const b = document.querySelector('[data-k="arch-ok"]'); return !!b && b.disabled; });
  if (!motifVide) await clic(page, 'arch-ok');
  const encore = await visible(page, '#modal-root .modal');
  rec('Critère 10 : archiver une version sans motif est impossible (bouton désactivé ou refus, la fenêtre reste)' + tag, motifVide || encore, motifVide ? 'bouton désactivé' : 'refus à l’enregistrement');
  await page.fill('[data-k="f-motif"]', 'remplacée par 2.2.0');
  await clic(page, 'arch-ok');
  const arch = await principal(page);
  rec('Critère 10 : avec un motif, la version est archivée' + tag, /Archivée le .*remplacée par 2\.2\.0|remplacée par 2\.2\.0/.test(arch) && !(await visible(page, '#modal-root .modal')), '');
  await ctx.close();

  /* Critère 11 : textes d'export, de changement de version, aucune garantie non construite. */
  ({ ctx, page } = await nouvellePage(browser, cfg));
  await page.goto(URL + '#methode-simple');
  await clic(page, 'mp-exp');
  const ex1 = await modal(page);
  rec('Critère 11 : export d’une méthode fournie (v1) : texte exact du parcours (E17), ni « aucun nom » ni « la méthode seule »' + tag,
    ex1.includes('Le fichier contient la définition de cette version, le nom de la personne qui exporte (sauf avec « Exporter sans mon nom »), la date et un code de contrôle. Sa filiation, sa note et son texte « À quels projets » n’y sont pas.') && !/aucun nom|méthode seule/i.test(ex1), ex1.slice(0, 260));
  await page.keyboard.press('Escape');
  await ctx.close();

  ({ ctx, page } = await nouvellePage(browser, cfg));
  await page.goto(URL + '#changer-version');
  const ch = await principal(page);
  rec('Critère 11 : E16 : « Revenir » est promis seulement « tant que rien d’autre n’est fait dans le projet », sans copie de sécurité promise' + tag,
    /tant que rien d’autre n’est fait dans le projet, vous pourrez revenir à la version 1\.0\.0/.test(ch) && !/copie de sécurité|sauvegarde automatique/i.test(ch));
  await ctx.close();

  /* Critère 5 : lecture seule, boutons absents, jamais grisés. */
  ({ ctx, page } = await nouvellePage(browser, cfg));
  await page.selectOption('#rv-compte', 'lecture');
  await page.evaluate(() => { const d = document.querySelector('[data-k="rv-som"]'); if (d) d.open = true; });
  const liste = await page.$$eval('[data-k^="jump-"]', e => e.map(x => x.dataset.k));
  const grises = [], interdits = [];
  for (const k of liste) {
    await page.evaluate(() => { const d = document.querySelector('[data-k="rv-som"]'); if (d) d.open = true; });
    await page.click('[data-k="' + k + '"]');
    const g = await page.$$eval('#main [disabled], #main [aria-disabled="true"], #modal-root [disabled], #modal-root [aria-disabled="true"], #main .btn.disabled', e => e.map(x => (x.dataset.k || x.textContent).trim().slice(0, 40)));
    if (g.length) grises.push(k + ':' + g.join('/'));
    const b = await page.$$eval('#main button, #modal-root button', e => e.map(x => x.textContent.trim()));
    const mauvais = b.filter(t => /^(Publier…|Nouvelle version|Archiver|Restaurer|Importer|Créer la copie|Copier|Ajouter (une|un|des|la|le|l’)(?! scénario)|Retirer|Dupliquer|Enregistrer le brouillon)/.test(t));
    if (mauvais.length) interdits.push(k + ':' + [...new Set(mauvais)].join('/'));
    if (await page.evaluate(() => !!document.querySelector('#modal-root .modal'))) await page.keyboard.press('Escape');
  }
  rec('Critère 5 : lecture seule : aucun champ ni bouton grisé, sur les écrans du sommaire' + tag, !grises.length, grises.slice(0, 4).join(' ; '));
  rec('Critère 5 : lecture seule : boutons de publication, d’archivage, d’import et d’édition absents' + tag, !interdits.length, interdits.slice(0, 4).join(' ; '));
  await page.goto(URL + '#methode-chantiers');
  await page.selectOption('#rv-compte', 'lecture');
  const g2 = await page.$$eval('#main button', e => e.map(x => x.textContent.trim()));
  rec('Critère 5 : lecture seule : « Utiliser » et « Exporter la version… » restent (D-31, REV-ST-3)' + tag, g2.some(t => /^Utiliser/.test(t)) && g2.some(t => /^Exporter la version/.test(t)), g2.slice(0, 8).join(' | '));
  await page.goto(URL);
  await page.selectOption('#rv-compte', 'lecture');
  const gl = norm(await principal(page));
  rec('Critère 5 : lecture seule : le bandeau « Créer une méthode » est absent de la galerie' + tag, !/Créer une méthode/.test(gl));
  await ctx.close();
}

/* ---------- Programme ---------- */
(async () => {
  console.log('Contrôle de la maquette : ' + FILE);
  console.log('Date : ' + new Date().toISOString());
  const src = controlesFichier();
  const browser = await chromium.launch();
  const configs = [
    { nom: 'clair 1280', theme: 'light', w: 1280 }, { nom: 'sombre 1280', theme: 'dark', w: 1280 },
    { nom: 'clair 400', theme: 'light', w: 400 }, { nom: 'sombre 400', theme: 'dark', w: 400 }
  ];
  const collecte = [];
  for (const cfg of configs) {
    console.log('\n== Configuration : ' + cfg.nom + ' ==');
    const tag = ' [' + cfg.nom + ']';
    const { ctx, page, errs } = await nouvellePage(browser, cfg);
    const compat = await page.evaluate(() => document.compatMode);
    rec('Critère 8 : compatMode « CSS1Compat »' + tag, compat === 'CSS1Compat', compat);
    rec('Premier écran : aucun défilement horizontal' + tag, (await defilementHorizontal(page)) <= 1, String(await defilementHorizontal(page)));
    await ecrans(page, cfg, cfg.nom === 'clair 1280' ? collecte : null);
    await ctx.close();
    const f = await nouvellePage(browser, cfg);
    await fleches(f.page, cfg);
    rec('Aucun défilement horizontal à la fin du parcours' + tag, (await defilementHorizontal(f.page)) <= 1, String(await defilementHorizontal(f.page)));
    rec('Aucune erreur de console pendant les 14 flèches' + tag, !f.errs.length, f.errs.slice(0, 3).join(' | '));
    rec('Aucune erreur de console pendant les 18 écrans' + tag, !errs.length, errs.slice(0, 3).join(' | '));
    await f.ctx.close();
    await controleTestA(browser, cfg);
    await criteresPropres(browser, cfg);
    if (cfg.nom === 'clair 1280') await criteresDeContenu(browser, cfg);
  }
  /* Mots interdits : texte rendu des 18 écrans, deux comptes. */
  const motsTrouves = [];
  for (const e of collecte) for (const re of INTERDITS) { const m = e.txt.match(re); if (m) motsTrouves.push(e.compte + ':' + e.h + ' « ' + m[0] + ' »'); }
  rec('Critère 6 : aucun mot interdit (§4), aucune méthode DSI ni structure, aucune « Expression du besoin », aucune garantie non construite (texte rendu)', !motsTrouves.length, [...new Set(motsTrouves)].slice(0, 8).join(' ; '));
  const reglesSeules = [];
  for (const e of collecte) { const m = regleSeule(e.txt); if (m) reglesSeules.push(e.compte + ':' + e.h + ' …' + m + '…'); }
  rec('Critère 6 : aucune « règle » seule (texte rendu)', !reglesSeules.length, [...new Set(reglesSeules)].slice(0, 5).join(' ; '));
  await browser.close();

  const ko = results.filter(r => !r.ok);
  console.log('\n== Total : ' + (results.length - ko.length) + ' vérifications réussies, ' + ko.length + ' échec(s) sur ' + results.length + ' ==');
  ko.forEach(r => console.log('  ÉCHEC : ' + r.name + (r.detail ? ' — ' + r.detail : '')));
  process.exit(ko.length ? 1 : 0);
})().catch(e => { console.error('Erreur du script de contrôle :', e); process.exit(2); });
