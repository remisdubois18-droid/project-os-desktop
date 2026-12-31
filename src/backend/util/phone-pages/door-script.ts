/**
 * Ce que fait la page « Accueil au téléphone » (D-1406) : cocher les arrivées, compter, garder, enregistrer le fichier. Texte fixe, sans donnée du
 * projet : son empreinte est la seule que la page autorise. Aucun réseau.
 *
 * Chaque personne est gardée à part, aussitôt touchée, dans le navigateur (IndexedDB). La même page ouverte deux fois ne se contredit donc pas : le
 * dernier geste sur une personne l'emporte, et revenir sur la page montre ce que l'autre a noté. Un geste qui efface se fait en deux fois :
 * `confirm` répond « non » tout seul dans Edge sur iPhone.
 */
import { CIVILITIES } from '../../../core/domain/person-name';

export const DOOR_SCRIPT = String.raw`(function () {
  'use strict';
  var form = document.getElementById('form');
  var done = document.getElementById('done');
  var summary = document.getElementById('summary');
  var state = document.getElementById('state');
  var field = function (id) { return document.getElementById(id); };
  var place = form.getAttribute('data-place-key') + '/';
  var most = Number(form.getAttribute('data-most'));
  var unsaved = false;
  var trouble = false;
  var writing = 0;
  var last = null;
  var db = null;
  document.documentElement.classList.add('ready');

  function all(root, selector) { return Array.prototype.slice.call(root.querySelectorAll(selector)); }
  function mark() {
    var bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.prototype.map.call(bytes, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function clean(text) {
    return text
      .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
      .replace(/[\ud800-\udbff][\udc00-\udfff]|[\ud800-\udfff]/g, function (c) { return c.length === 2 ? c : ''; })
      .replace(/\s+/g, ' ')
      .trim();
  }
  // Même règle que « findsName » (src/core/domain/person-name.ts) : mots dans n'importe quel ordre, sans accents, tirets ni apostrophes.
  var CIVILITIES = '${[...CIVILITIES].join(' ')}'.split(' ');
  function wordsOf(text) {
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);
  }
  function soughtIn(text) {
    var words = wordsOf(text);
    while (words.length > 1 && CIVILITIES.indexOf(words[0]) >= 0) words.shift();
    return words;
  }
  function finds(words, sought) {
    var whole = sought.join('');
    return sought.every(function (w) { return words.some(function (x) { return x.indexOf(w) === 0; }); })
      || words.some(function (x, i) { return x.indexOf(whole) >= 0 || words.slice(i).join('').indexOf(whole) === 0; });
  }
  function whole(value) {
    var n = Math.floor(Number(value));
    return n > 0 ? Math.min(n, most) : 0;
  }
  function say(message) {
    summary.textContent = message;
    summary.hidden = message === '';
  }
  function warn(message) {
    trouble = message !== '';
    var box = field('volatile');
    if (box.textContent !== message) box.textContent = message;
    box.hidden = message === '';
    if (trouble) state.textContent = '';
  }
  var NOTHING = 'Ce navigateur ne garde rien si la page se ferme. Enregistrez souvent : le fichier se reprend avec « Reprendre un fichier ».';
  var UNREAD = 'Les arrivées déjà gardées ici n’ont pas pu être lues. Elles ne sont pas effacées : fermez la page, puis rouvrez-la.';
  var PARTLY = 'Tout n’est pas gardé si la page se ferme. Enregistrez les arrivées maintenant.';

  /* ---- Les personnes de la liste, et celles ajoutées ici */
  var listed = all(form, '.guest');
  var byId = Object.create(null);
  listed.forEach(function (li) { byId[li.getAttribute('data-id')] = li; });
  var extra = field('extra');
  function box(li) { return li.querySelector('.who input'); }
  function count(li) { return li.querySelector('.count'); }
  function came(li) { var b = box(li); return b ? b.checked : true; }
  function was(li) { return Number(li.getAttribute('data-was') || 0); }
  function withOf(li) { return count(li) ? whole(count(li).value) : was(li); }
  function named(li) { return li.querySelector('strong').textContent; }
  // Mots du nom et de l'organisation, gardés pour ne pas les relire à chaque lettre ; la remarque (« N’avait pas répondu ») n'en fait pas partie.
  var written = Object.create(null);
  function saidBy(li) {
    var about = li.querySelector('.about');
    return named(li) + ' ' + (about ? about.textContent : '');
  }
  function wordsFor(li) {
    var id = li.getAttribute('data-id');
    if (!written[id]) written[id] = wordsOf(saidBy(li));
    return written[id];
  }

  function total() {
    var here = 0;
    var due = 0;
    all(form, '.guest').forEach(function (li) {
      var persons = 1 + withOf(li);
      var in_ = came(li);
      li.classList.toggle('here', in_);
      if (in_) here += persons;
      if (in_ || li.hasAttribute('data-expected')) due += persons;
    });
    field('total').textContent = 'Arrivées : ' + here + ' sur ' + due + (due > 1 ? ' personnes' : ' personne');
  }
  function show() {
    var search = field('search').value.trim();
    var sought = soughtIn(search);
    var hide = field('only').checked;
    var seen = 0;
    all(form, '.group').forEach(function (group) {
      var shown = 0;
      all(group, '.guest').forEach(function (li) {
        // Un signe seul (« ★ ») n'est pas un mot : il se cherche tel quel.
        var out = (search !== '' && !(sought.length > 0 ? finds(wordsFor(li), sought) : saidBy(li).indexOf(search) >= 0)) || (hide && came(li));
        li.hidden = out;
        if (!out) shown++;
      });
      group.hidden = shown === 0;
      seen += shown;
    });
    field('nobody').hidden = seen > 0;
    field('nobody').textContent = search !== '' ? 'Personne de ce nom sur la liste.' : 'Tout le monde est arrivé.';
    total();
  }

  var FULL = 'Une page tient ' + form.getAttribute('data-added') + ' personnes ajoutées. Enregistrez, puis prenez une nouvelle page.';
  function tooMany() { return all(extra, '.guest').length >= Number(form.getAttribute('data-added')); }
  function addExtra(one) {
    var li = byId[one.id];
    if (!li) {
      extra.querySelector('ul').appendChild(field('guest').content.cloneNode(true));
      li = extra.querySelector('ul').lastElementChild;
      li.setAttribute('data-id', one.id);
      li.setAttribute('data-extra', '');
      byId[one.id] = li;
    }
    li.querySelector('strong').textContent = one.name;
    li.querySelector('.about').textContent = one.organisation;
    delete written[one.id];
    if (count(li)) {
      count(li).value = one.companions;
      count(li).setAttribute('aria-label', 'Accompagnants : ' + one.name);
    }
    li.querySelector('.remove').setAttribute('aria-label', 'Retirer ' + one.name);
    return li;
  }
  function drop(id) {
    var li = byId[id];
    if (li && li.hasAttribute('data-extra')) { li.remove(); delete byId[id]; }
  }
  function recordOf(li) {
    return li.hasAttribute('data-extra')
      ? { extra: true, name: named(li), organisation: li.querySelector('.about').textContent, companions: withOf(li) }
      : { here: came(li), companions: withOf(li) };
  }
  // Ce que le navigateur garde, remis à l'écran. Une personne déjà notée dans Project OS reste comme la page l'a reçue.
  function adopt(id, kept) {
    if (kept.extra) return kept.gone ? drop(id) : void addExtra({ id: id, name: kept.name, organisation: kept.organisation, companions: kept.companions });
    var li = byId[id];
    if (!li || li.hasAttribute('data-already')) return;
    box(li).checked = kept.here === true;
    if (count(li)) count(li).value = kept.companions;
  }

  /* ---- Garder dans le navigateur */
  function open(then) {
    try {
      var ask = indexedDB.open('project-os-accueil', 1);
      ask.onupgradeneeded = function () { ask.result.createObjectStore('arrivals'); };
      ask.onsuccess = function () { db = ask.result; then(); };
      ask.onerror = function () { then(); };
      ask.onblocked = function () { then(); };
    } catch (e) { then(); }
  }
  function range() { return IDBKeyRange.bound(place, place + '\uffff'); }
  function write(work, then) {
    if (!db) return;
    var over = false;
    var end = function (next) { return function () { if (over) return; over = true; writing--; next(); }; };
    var failed = end(function () { warn(PARTLY); });
    writing++;
    state.textContent = '';
    try {
      var tx = db.transaction('arrivals', 'readwrite');
      tx.oncomplete = end(function () { if (then) then(); else { warn(''); if (!writing) state.textContent = 'Gardé sur ce téléphone.'; } });
      tx.onabort = failed;
      work(tx.objectStore('arrivals'));
    } catch (e) { failed(); }
  }
  function keep(li) {
    unsaved = true;
    say('');
    var id = li.getAttribute('data-id');
    var kept = recordOf(li);
    write(function (store) { store.put(kept, place + id); });
    total();
  }
  function read(then, failed) {
    try {
      var found = [];
      var tx = db.transaction('arrivals', 'readonly');
      tx.objectStore('arrivals').openCursor(range()).onsuccess = function (event) {
        var at = event.target.result;
        if (!at) return;
        found.push({ id: String(at.key).slice(place.length), kept: at.value });
        at.continue();
      };
      tx.oncomplete = function () { then(found); };
      tx.onabort = failed;
    } catch (e) { failed(); }
  }
  // De retour sur cette page : ce qu'une autre a noté s'affiche, sans toucher au champ en cours de frappe.
  function refresh() {
    if (!db || writing || trouble || form.hidden) return;
    var busy = document.activeElement && document.activeElement.closest ? document.activeElement.closest('.guest') : null;
    read(function (found) {
      if (writing) return;
      var there = {};
      found.forEach(function (one) {
        there[one.id] = true;
        if (!busy || byId[one.id] !== busy) adopt(one.id, one.kept);
      });
      // Effacé par l'autre page : ce que la page montre encore comme noté ici se défait aussi.
      Object.keys(byId).forEach(function (id) {
        var li = byId[id];
        if (there[id] || li === busy || li.hasAttribute('data-already')) return;
        if (li.hasAttribute('data-extra')) return drop(id);
        box(li).checked = false;
        if (count(li)) count(li).value = li.getAttribute('data-was');
      });
      show();
    }, function () { /* La prochaine écriture le dira. */ });
  }

  /* ---- Le fichier */
  function snapshot() {
    var out = { format: form.getAttribute('data-format'), version: 1, projectId: form.getAttribute('data-project'), arrived: [], added: [] };
    Object.keys(byId).forEach(function (id) {
      var li = byId[id];
      if (li.hasAttribute('data-extra')) out.added.push({ id: id, name: named(li), organisation: li.querySelector('.about').textContent, companions: withOf(li) });
      else if (came(li) && !li.hasAttribute('data-already')) {
        // Le nombre ne part que s'il a été changé ici : sinon, un second téléphone effacerait celui que le premier a compté.
        out.arrived.push(withOf(li) === was(li) ? { id: id } : { id: id, companions: withOf(li) });
      }
    });
    return out;
  }
  function fileName() {
    var d = new Date();
    var two = function (n) { return ('0' + n).slice(-2); };
    var when = d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + ' ' + two(d.getHours()) + 'h' + two(d.getMinutes());
    return ('Accueil - ' + form.getAttribute('data-name').slice(0, 80)).replace(/[\u0000-\u001f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '') + ' - ' + when + '.posaccueil';
  }
  function save() {
    var url = URL.createObjectURL(new Blob([last.text], { type: 'application/octet-stream' }));
    var link = document.createElement('a');
    link.href = url;
    link.download = last.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }
  // Les navigateurs ne partagent que des sortes de fichiers connues : le même contenu part alors en « .txt », que Project OS lit aussi.
  function shareable() {
    try {
      var file = new File([last.text], last.name.replace(/\.posaccueil$/, '.txt'), { type: 'text/plain' });
      return navigator.canShare && navigator.canShare({ files: [file] }) ? file : null;
    } catch (e) { return null; }
  }
  function turn(finished) {
    form.hidden = finished;
    done.hidden = !finished;
    if (finished) field('done-title').focus();
    window.scrollTo(0, 0);
  }
  function resume(file) {
    var lost = 0;
    var full = false;
    file.arrived.forEach(function (one) {
      var li = one && byId[one.id];
      if (!li || li.hasAttribute('data-extra')) { lost++; return; }
      if (li.hasAttribute('data-already')) return;
      box(li).checked = true;
      if (count(li) && one.companions !== undefined) count(li).value = whole(one.companions);
      keep(li);
    });
    file.added.forEach(function (one) {
      var name = one && typeof one.name === 'string' ? clean(one.name).slice(0, 200) : '';
      if (!name || !/^[0-9a-f]{32}$/.test(one.id) || !field('add')) { lost++; return; }
      if (!byId[one.id] && tooMany()) { full = true; return; }
      keep(addExtra({ id: one.id, name: name, organisation: typeof one.organisation === 'string' ? clean(one.organisation).slice(0, 200) : '', companions: whole(one.companions) }));
    });
    show();
    say(full ? FULL : lost ? (lost === 1 ? 'Une personne de ce fichier n’est pas sur cette page.' : lost + ' personnes de ce fichier ne sont pas sur cette page.') : '');
    if (!lost && !full) state.textContent = 'Arrivées du fichier reprises.';
  }

  // Un geste qui efface se fait en deux fois ; sans second geste, le bouton redevient ce qu'il était.
  function armed(button) {
    if (button.hasAttribute('data-ready')) { calm(button); return true; }
    button.setAttribute('data-ready', button.textContent);
    button.textContent = button.getAttribute('data-armed');
    setTimeout(function () { calm(button); }, 4000);
    return false;
  }
  function calm(button) {
    if (!button.hasAttribute('data-ready')) return;
    button.textContent = button.getAttribute('data-ready');
    button.removeAttribute('data-ready');
  }

  form.addEventListener('click', function (event) {
    var button = event.target.closest('button');
    if (!button) return;
    if (button.id === 'add') {
      var name = clean(field('new-name').value);
      field('new-error').hidden = name !== '';
      if (!name) return field('new-name').focus();
      if (tooMany()) return say(FULL);
      field('search').value = '';
      field('only').checked = false;
      keep(addExtra({ id: mark(), name: name, organisation: field('new-organisation') ? clean(field('new-organisation').value) : '', companions: field('new-count') ? whole(field('new-count').value) : 0 }));
      ['new-name', 'new-organisation'].forEach(function (id) { if (field(id)) field(id).value = ''; });
      if (field('new-count')) field('new-count').value = '0';
      show();
      state.textContent = name + ' : arrivée notée.';
      field('new-name').focus();
    } else if (button.classList.contains('remove') && armed(button)) {
      var id = button.closest('.guest').getAttribute('data-id');
      drop(id);
      unsaved = true;
      // Gardée comme retirée : l'autre page, si elle est ouverte, la retire aussi.
      write(function (store) { store.put({ extra: true, gone: true }, place + id); });
      show();
      field('new-name').focus();
    } else if (button.id === 'restart' && armed(button)) {
      Object.keys(byId).forEach(function (key) {
        var li = byId[key];
        if (li.hasAttribute('data-extra')) return drop(key);
        if (li.hasAttribute('data-already')) return;
        box(li).checked = false;
        if (count(li)) count(li).value = li.getAttribute('data-was');
      });
      write(function (store) { store.delete(range()); }, function () { warn(''); state.textContent = 'Tout est effacé de ce téléphone.'; });
      unsaved = false;
      field('search').value = '';
      say('');
      show();
      window.scrollTo(0, 0);
    }
  });
  form.addEventListener('input', function (event) {
    var x = event.target;
    if (x.id === 'search') return show();
    if (x.id === 'new-name') { field('new-error').hidden = true; return; }
    if (!x.classList.contains('count')) return;
    var li = x.closest('.guest');
    // Écrire combien de personnes l'accompagnent, c'est dire qu'elle est là.
    if (box(li) && x.value !== '' && !box(li).checked && whole(x.value) !== was(li)) box(li).checked = true;
    keep(li);
  });
  form.addEventListener('change', function (event) {
    var x = event.target;
    if (x.id === 'only') return show();
    if (x.classList.contains('count')) { x.value = whole(x.value); return; }
    if (x.id === 'resume') {
      var file = x.files[0];
      x.value = '';
      if (!file) return;
      var reader = new FileReader();
      reader.onerror = function () { say('Ce fichier ne se lit pas.'); };
      reader.onload = function () {
        var got = null;
        try { got = JSON.parse(reader.result); } catch (e) { /* Dit juste après. */ }
        if (!got || got.format !== form.getAttribute('data-format') || !Array.isArray(got.arrived) || !Array.isArray(got.added)) return say('Ce fichier n’est pas un fichier d’accueil.');
        if (got.projectId !== form.getAttribute('data-project')) return say('Ces arrivées sont celles d’un autre projet.');
        resume(got);
      };
      return reader.readAsText(file);
    }
    var li = x.closest('.guest');
    if (!li) return;
    keep(li);
    // La ligne reste sous le doigt le temps de voir la coche ; elle se cache à la prochaine recherche.
  });
  // « Entrée » du clavier : range le clavier, ou ajoute la personne écrite ; elle n'enregistre pas le fichier.
  form.addEventListener('keydown', function (event) {
    var x = event.target;
    if (event.key !== 'Enter' || x.tagName !== 'INPUT') return;
    event.preventDefault();
    if (x.id.indexOf('new-') === 0) field('add').click();
    else x.blur();
  });
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var now = snapshot();
    if (!now.arrived.length && !now.added.length) return say('Aucune arrivée n’est encore notée.');
    last = { name: fileName(), text: JSON.stringify(now) };
    field('file-name').textContent = last.name;
    field('share').hidden = !shareable();
    save();
    unsaved = false;
    turn(true);
  });
  field('again').addEventListener('click', save);
  field('back').addEventListener('click', function () { turn(false); refresh(); });
  field('share').addEventListener('click', function () {
    navigator.share({ files: [shareable()] }).catch(function () { /* Partage refermé : le fichier reste dans les téléchargements. */ });
  });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState !== 'hidden') refresh(); });
  window.addEventListener('beforeunload', function (event) {
    // Gardé dans le navigateur, rien ne se perd : la question ne se pose que sinon.
    if (!unsaved || (db && !writing && !trouble)) return;
    event.preventDefault();
    event.returnValue = '';
  });

  function start() {
    form.hidden = false;
    show();
  }
  open(function () {
    if (!db) { warn(NOTHING); return start(); }
    read(function (found) {
      found.forEach(function (one) { adopt(one.id, one.kept); });
      start();
      if (found.length) state.textContent = 'Les arrivées gardées sur ce téléphone ont été reprises.';
    }, function () { db = null; warn(UNREAD); start(); });
  });
})();`;
