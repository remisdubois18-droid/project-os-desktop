/** Ce que la page « Journal de chantier » (D-1560) a en propre : une carte par journée, ses effectifs ligne par ligne. Le reste est dans `notes-script.ts`. */
import { notesScript } from './notes-script';

export const JOURNAL_SCRIPT = notesScript(String.raw`
  var CARDS = 'days';
  function part(r, name) { return r.querySelector('[data-name="' + name + '"]'); }
  function word(r, name) { var x = part(r, name); return x ? clean(x.value) : ''; }
  function each(r, then) { all(r, '[data-name]').forEach(function (x) { then(x, x.getAttribute('data-name')); }); }
  function rows(r) { return all(r, '.crew-row'); }
  function crewOf(r) {
    return rows(r).map(function (row) { return { company: clean(row.querySelector('.company').value), people: clean(row.querySelector('.people').value) }; }).filter(function (c) { return c.company || c.people; });
  }
  function dateIn(text) {
    var d = new Date(Number(text.slice(0, 4)), Number(text.slice(5, 7)) - 1, Number(text.slice(8, 10)));
    var words = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    return words.charAt(0).toUpperCase() + words.slice(1);
  }
  function cardName(r) { var date = part(r, 'date').value; return date ? dateIn(date) : 'Journée sans date'; }
  function readCard(r) {
    var day = { date: '', morning: '', afternoon: '', low: '', high: '', lost: '', crew: crewOf(r), work: '', deliveries: '', incidents: '' };
    each(r, function (x, name) { day[name] = clean(x.value); });
    return day;
  }
  function addRow(r, from) {
    var box = r.querySelector('.crew-rows');
    if (!box || rows(r).length >= 100) return null;
    box.appendChild(field('crew-row').content.cloneNode(true));
    var row = box.lastElementChild;
    row.querySelector('.company').value = from.company || '';
    row.querySelector('.people').value = from.people || '';
    return row;
  }
  function putCard(r, from) {
    each(r, function (x, name) {
      x.value = from[name] || '';
      // Choix que la méthode n'a plus : gardé tel quel, l'import dira qu'il ne le connaît pas.
      if (x.tagName === 'SELECT' && from[name] && x.value !== from[name]) { x.add(new Option(from[name])); x.value = from[name]; }
    });
    var crew = Array.isArray(from.crew) && from.crew.length ? from.crew : [{}];
    crew.forEach(function (c) { addRow(r, c); });
  }
  function readRest() { return {}; }
  // Au retour sur la page, seule la dernière journée est dépliée. Ce que cette page ne demande pas n'y tient plus : c'est compté.
  function putRest(file) {
    var latest = all(list, '.card').reduce(function (a, b) { return a && part(a, 'date').value > part(b, 'date').value ? a : b; }, null);
    all(list, '.card').forEach(function (r) { r.open = r === latest; });
    return file.days.reduce(function (n, day, at) {
      var r = list.children[at];
      if (!r) return n + 1;
      var gone = Object.keys(day).filter(function (k) { return typeof day[k] === 'string' && day[k] && k !== 'id' && !part(r, k); }).length;
      return n + gone + (Array.isArray(day.crew) && day.crew.length && !r.querySelector('.crew-rows') ? 1 : 0);
    }, 0);
  }
  function emptyRest() {}
  function ready() {}
  function dates() { return all(list, '[data-name="date"]').map(function (x) { return x.value; }); }
  // Aujourd'hui, ou le dernier jour que la page n'a pas encore.
  function freeDay() {
    var taken = dates();
    var d = new Date();
    for (;;) {
      var text = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
      if (taken.indexOf(text) < 0) return text;
      d.setDate(d.getDate() - 1);
    }
  }
  // Entreprises de la journée d'avant notée ici ; sinon, celles que la page a emportées.
  function lastCrew(r) {
    var date = part(r, 'date').value || today();
    var before = all(list, '.card').filter(function (x) { return x !== r && part(x, 'date').value && part(x, 'date').value < date && crewOf(x).length; });
    before.sort(function (a, b) { return part(a, 'date').value < part(b, 'date').value ? 1 : -1; });
    var names = before.length ? crewOf(before[0]).map(function (c) { return c.company; }) : all(field('last-crew'), 'option').map(function (o) { return o.value; });
    return names.filter(Boolean);
  }
  function arrange() {
    all(list, '[data-name="date"]').forEach(function (x) { x.max = today(); });
    renumber();
    field('add').textContent = dates().indexOf(today()) < 0 ? 'Noter aujourd’hui' : 'Ajouter une autre journée';
    all(list, '.card').forEach(function (r) {
      rows(r).forEach(function (row, n) {
        var name = clean(row.querySelector('.company').value) || 'ligne ' + (n + 1);
        row.querySelector('.company').setAttribute('aria-label', 'Entreprise ' + (n + 1));
        row.querySelector('.people').setAttribute('aria-label', 'Personnes : ' + name);
        row.querySelector('.remove-row').setAttribute('aria-label', 'Retirer : ' + name);
      });
      var again = r.querySelector('.crew-again');
      if (again) again.hidden = crewOf(r).length > 0 || !lastCrew(r).length;
    });
  }
  function pressed(button) {
    var r = button.closest('.card');
    if (button.id === 'add') {
      var added = addCard({ date: freeDay() }, true);
      if (!added) return true;
      all(list, '.card').forEach(function (x) { x.open = x === added; });
      added.scrollIntoView();
      arrange();
      touched();
      return true;
    }
    if (button.classList.contains('crew-add')) {
      var row = addRow(r, {});
      arrange();
      if (row) row.querySelector('.company').focus();
      return true;
    }
    if (button.classList.contains('crew-again')) {
      var names = lastCrew(r);
      r.querySelector('.crew-rows').textContent = '';
      names.forEach(function (name) { addRow(r, { company: name }); });
      arrange();
      touched();
      r.querySelector('.people').focus();
      return true;
    }
    if (button.classList.contains('remove-row')) {
      button.closest('.crew-row').remove();
      if (!rows(r).length) addRow(r, {});
      arrange();
      touched();
      r.querySelector('.crew-add').focus();
      return true;
    }
    return false;
  }
  function tooMany() { return 'Une page tient ' + number('cards') + ' journées. Enregistrez, importez, puis touchez « Tout effacer ».'; }
  function subject() { return form.getAttribute('data-title'); }
  function isNoted(now) { return now.days.length; }
  function foreign(file) { return file.projectId === form.getAttribute('data-project') ? '' : 'Ces notes sont celles d’un autre projet : ouvrez la page de ce projet.'; }

  function check() {
    arrange();
    var first = null;
    var count = 0;
    var bad = function (x, message) { count++; first = first || x; mistake(x, message); };
    var seen = [];
    all(list, '.card').forEach(function (r) {
      var day = readCard(r);
      var date = part(r, 'date');
      if (!date.validity.valid || !day.date) bad(date, 'Écrivez une date complète, au plus tard aujourd’hui.');
      else if (seen.indexOf(day.date) >= 0) bad(date, 'Cette page a déjà une journée à cette date : gardez-en une seule.');
      else if (!photosOf(r).length && !day.crew.length && Object.keys(day).every(function (k) { return k === 'date' || k === 'crew' || !day[k]; })) bad(date, 'Rien n’est noté pour cette journée : complétez-la, ou retirez-la.');
      seen.push(day.date);
      each(r, function (x, name) {
        if (name === 'date') return;
        if (x.hasAttribute('data-required') && !day[name]) return bad(x, 'À remplir : la méthode le demande.');
        if (!x.hasAttribute('data-number') || !day[name]) return;
        var n = Number(day[name].replace(',', '.'));
        var low = x.getAttribute('data-min');
        var high = x.getAttribute('data-max');
        if (!/^-?\d{1,6}([.,]\d{1,3})?$/.test(day[name])) return bad(x, 'Écrivez un nombre.');
        if (low !== null && n < Number(low)) return bad(x, 'Au moins ' + low + '.');
        if (high !== null && n > Number(high)) return bad(x, 'Au plus ' + high + '.');
        if (name === 'high' && day.low && Number(day.low.replace(',', '.')) > n) bad(x, 'La plus basse dépasse la plus haute.');
      });
      var names = [];
      rows(r).forEach(function (row, n) {
        var company = row.querySelector('.company');
        var people = row.querySelector('.people');
        var name = clean(company.value).replace(/\s+/g, ' ').toLowerCase();
        if (!name && !clean(people.value)) {
          if (n === 0 && !day.crew.length && row.closest('[data-required]')) bad(company, 'À remplir : la méthode le demande.');
          return;
        }
        if (!name) return bad(company, 'Écrivez l’entreprise, ou retirez la ligne.');
        if (names.indexOf(name) >= 0) return bad(company, 'Cette entreprise est notée deux fois.');
        names.push(name);
        if (!/^\d{1,4}$/.test(clean(people.value))) bad(people, 'Écrivez le nombre de personnes : 0 si personne n’est venu.');
      });
    });
    if (!list.children.length) { say('Rien n’est encore noté.'); return false; }
    if (!first) return true;
    all(list, '.card').forEach(function (r) { if (r.querySelector('.wrong')) r.open = true; });
    say(count === 1 ? 'Un point est à corriger.' : count + ' points sont à corriger.');
    first.focus();
    return false;
  }`);
