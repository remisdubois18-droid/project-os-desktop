/** Ce que la page « Noter en visite » (D-1131) a en propre : ses réserves, ses points à contrôler, ses constats. Le reste est dans `notes-script.ts`. */
import { notesScript } from './notes-script';

export const VISIT_SCRIPT = notesScript(String.raw`
  var CARDS = 'reserves';
  function chosen(point) { return point.querySelector('input:checked').value; }
  function cardName(r, n) { return 'Réserve ' + (n + 1); }
  function readCard(r) {
    var word = function (name) { var x = r.querySelector('[data-name="' + name + '"]'); return x ? clean(x.value) : ''; };
    return { title: word('title'), place: word('place'), company: word('company') };
  }
  function putCard(r, from) {
    ['title', 'place', 'company'].forEach(function (name) {
      var x = r.querySelector('[data-name="' + name + '"]');
      if (x) x.value = from[name] || '';
    });
  }
  function readRest(give) {
    return {
      visitId: form.getAttribute('data-visit') || null,
      title: field('title') ? clean(field('title').value) : '',
      date: field('date') ? field('date').value || null : null,
      notes: field('notes') ? clean(field('notes').value) : '',
      points: all(form, '.point').filter(function (p) { return p.hasAttribute('data-touched'); }).map(function (p) { return { text: p.getAttribute('data-point'), state: chosen(p) }; }),
      photos: give(photosOf(general))
    };
  }
  function putRest(file, put) {
    var lost = 0;
    if (field('title')) field('title').value = file.title || '';
    if (field('date')) field('date').value = file.date || '';
    if (field('notes')) field('notes').value = file.notes || '';
    put(general, file.photos);
    file.points.forEach(function (one) {
      var here = all(form, '.point').filter(function (p) { return p.getAttribute('data-point') === one.text; });
      if (!here.length) lost++;
      here.forEach(function (p) {
        p.setAttribute('data-touched', '');
        all(p, 'input').forEach(function (x) { x.checked = x.value === one.state; });
      });
    });
    return lost;
  }
  function emptyRest() {
    if (field('notes')) field('notes').value = '';
    if (field('title')) field('title').value = '';
    if (field('date')) field('date').value = today();
    all(form, '.point').forEach(function (p) { p.removeAttribute('data-touched'); p.querySelector('input[value="' + p.getAttribute('data-was') + '"]').checked = true; });
  }
  function ready() { if (field('date') && !field('date').value) field('date').value = today(); }
  function arrange(changed) {
    var point = changed && changed.closest('.point');
    if (point) point.setAttribute('data-touched', '');
    all(form, '.point').forEach(function (p) {
      var text = p.getAttribute('data-point');
      var noted = all(list, '[data-name="title"]').some(function (x) { return clean(x.value) === text; });
      p.querySelector('.note-it').hidden = chosen(p) !== 'ko' || noted;
    });
  }
  function pressed(button) {
    if (button.id === 'add') {
      if (addCard({ place: form.getAttribute('data-place') }, true)) touched();
      return true;
    }
    if (!button.classList.contains('note-it')) return false;
    if (addCard({ title: button.closest('.point').getAttribute('data-point'), place: form.getAttribute('data-place') }, true)) touched();
    arrange();
    return true;
  }
  function tooMany() { return 'Une page tient ' + number('cards') + ' réserves. Enregistrez, importez, puis commencez une autre page.'; }
  function subject() { return (field('title') && clean(field('title').value)) || form.getAttribute('data-title'); }
  function isNoted(now) { return now.reserves.length || now.photos.length || now.points.length || now.notes || now.title; }
  function foreign(file) {
    if (!Array.isArray(file.photos) || !Array.isArray(file.points)) return 'Ce fichier n’est pas un fichier de notes.';
    return file.projectId !== form.getAttribute('data-project') || (file.visitId || '') !== form.getAttribute('data-visit') ? 'Ces notes sont celles d’une autre visite : ouvrez la page de cette visite.' : '';
  }
  function check() {
    var wrong = all(list, '[data-name="title"]').filter(function (x) { return clean(x.value) === ''; });
    wrong.forEach(function (x) { mistake(x, 'Écrivez ce qui ne va pas, ou retirez cette réserve.'); });
    if (wrong.length) {
      say(wrong.length === 1 ? 'Une réserve n’a pas de titre.' : wrong.length + ' réserves n’ont pas de titre.');
      wrong[0].focus();
      return false;
    }
    if (field('date') && !field('date').validity.valid) {
      say('Écrivez une date complète, avec l’année en quatre chiffres.');
      field('date').focus();
      return false;
    }
    var now = snapshot(false);
    if (now.reserves.length || now.photos.length || now.points.length || now.notes) return true;
    say('Rien n’est encore noté.');
    return false;
  }`);
