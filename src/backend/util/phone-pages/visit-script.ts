/**
 * Ce que fait la page « Noter en visite » (D-1131) : ajouter des réserves et des photos, garder la saisie, enregistrer le fichier de notes. Texte
 * fixe, sans donnée du projet : son empreinte est la seule que la page autorise. Aucun réseau.
 *
 * Un téléphone ferme volontiers une page pendant que l'appareil photo est ouvert : chaque photo et chaque mot sont donc gardés aussitôt dans le
 * navigateur (IndexedDB), quand il le permet ; sinon la page le dit. `confirm` répond « non » tout seul dans Edge sur iPhone : un geste
 * dangereux se confirme en touchant deux fois le bouton.
 */
export const VISIT_SCRIPT = String.raw`(function () {
  'use strict';
  var form = document.getElementById('form');
  var done = document.getElementById('done');
  var summary = document.getElementById('summary');
  var state = document.getElementById('state');
  var list = document.getElementById('reserves');
  var general = document.getElementById('general');
  var field = function (id) { return document.getElementById(id); };
  var number = function (name) { return Number(form.getAttribute('data-' + name)); };
  var place = form.getAttribute('data-project') + '/' + (form.getAttribute('data-visit') || 'nouvelle');
  var notesId = mark();
  var photos = {};
  var unsaved = false;
  var working = 0;
  var last = null;
  var db = null;
  var timer = null;
  document.documentElement.classList.add('ready');

  function all(root, selector) { return Array.prototype.slice.call(root.querySelectorAll(selector)); }
  function mark() {
    var bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.prototype.map.call(bytes, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function clean(text) {
    return text
      .replace(/\r\n?/g, '\n')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
      .replace(/[\ud800-\udbff][\udc00-\udfff]|[\ud800-\udfff]/g, function (c) { return c.length === 2 ? c : ''; })
      .trim();
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function say(message) {
    summary.textContent = message;
    summary.hidden = message === '';
  }

  // Ce que le navigateur garde : les mots sous une clé, chaque photo sous la sienne.
  function open(then) {
    try {
      var ask = indexedDB.open('project-os-visite', 1);
      ask.onupgradeneeded = function () {
        ask.result.createObjectStore('notes');
        ask.result.createObjectStore('photos');
      };
      ask.onsuccess = function () { db = ask.result; then(); };
      ask.onerror = function () { then(); };
      ask.onblocked = function () { then(); };
    } catch (e) { then(); }
  }
  function lost() {
    db = null;
    field('volatile').hidden = false;
    state.textContent = '';
  }
  function write(work, then) {
    if (!db) return;
    try {
      var tx = db.transaction(['notes', 'photos'], 'readwrite');
      tx.oncomplete = function () { if (then) then(); };
      tx.onabort = lost;
      work(tx.objectStore('notes'), tx.objectStore('photos'));
    } catch (e) { lost(); }
  }
  function keep() {
    clearTimeout(timer);
    timer = null;
    write(function (notes) { notes.put({ notes: snapshot(false), unsaved: unsaved }, place); }, function () { state.textContent = 'Gardé sur ce téléphone.'; });
  }
  function touched() {
    unsaved = true;
    say('');
    clearTimeout(timer);
    timer = setTimeout(keep, 250);
  }

  function photosOf(root) { return root ? all(root, '.photos li').map(function (li) { return li.getAttribute('data-photo'); }) : []; }
  function snapshot(whole) {
    var give = function (ids) { return ids.map(function (id) { return whole ? { id: id, data: photos[id] } : { id: id }; }); };
    return {
      format: form.getAttribute('data-format'),
      version: 1,
      projectId: form.getAttribute('data-project'),
      visitId: form.getAttribute('data-visit') || null,
      notesId: notesId,
      title: field('title') ? clean(field('title').value) : '',
      date: field('date') ? field('date').value || null : null,
      notes: field('notes') ? clean(field('notes').value) : '',
      points: all(form, '.point').filter(function (p) { return chosen(p) !== p.getAttribute('data-was'); }).map(function (p) { return { text: p.getAttribute('data-point'), state: chosen(p) }; }),
      reserves: all(list, '.reserve').map(function (r) {
        var word = function (name) { var x = r.querySelector('[data-name="' + name + '"]'); return x ? clean(x.value) : ''; };
        return { id: r.getAttribute('data-id'), title: word('title'), place: word('place'), company: word('company'), photos: give(photosOf(r)) };
      }),
      photos: give(photosOf(general))
    };
  }
  function chosen(point) { return point.querySelector('input:checked').value; }

  function renumber() {
    all(list, '.reserve').forEach(function (r, n) {
      r.querySelector('.reserve-name').textContent = 'Réserve ' + (n + 1);
      r.setAttribute('aria-label', 'Réserve ' + (n + 1));
    });
  }
  function addReserve(from, focus) {
    if (list.children.length >= number('reserves')) { say('Une page tient ' + number('reserves') + ' réserves. Enregistrez, importez, puis commencez une autre page.'); return null; }
    list.appendChild(field('reserve').content.cloneNode(true));
    var r = list.lastElementChild;
    r.setAttribute('data-id', from.id || mark());
    ['title', 'place', 'company'].forEach(function (name) {
      var x = r.querySelector('[data-name="' + name + '"]');
      if (x) x.value = from[name] || '';
    });
    renumber();
    if (focus) {
      r.scrollIntoView();
      r.querySelector('[data-name="title"]').focus();
    }
    return r;
  }
  function showPhoto(root, id) {
    var li = document.createElement('li');
    li.setAttribute('data-photo', id);
    var img = document.createElement('img');
    img.alt = 'Photo';
    img.src = 'data:image/jpeg;base64,' + photos[id];
    var remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'quiet remove-photo';
    remove.textContent = 'Retirer';
    remove.setAttribute('data-armed', 'Toucher encore');
    remove.setAttribute('aria-label', 'Retirer cette photo');
    li.appendChild(img);
    li.appendChild(remove);
    root.querySelector('.photos').appendChild(li);
  }
  // Une photo de téléphone est réduite ici : plus légère, et sans le lieu ni l'appareil enregistrés avec elle.
  function shrink(file, then) {
    var url = URL.createObjectURL(file);
    var img = new Image();
    var end = function (data) { URL.revokeObjectURL(url); then(data); };
    img.onerror = function () { end(null); };
    img.onload = function () {
      var sides = [1600, 1100, 700];
      for (var i = 0; i < sides.length; i++) {
        var ratio = Math.min(1, sides[i] / Math.max(img.naturalWidth, img.naturalHeight));
        var canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
        var pen = canvas.getContext('2d');
        if (!pen) return end(null);
        pen.fillStyle = '#fff';
        pen.fillRect(0, 0, canvas.width, canvas.height);
        pen.drawImage(img, 0, 0, canvas.width, canvas.height);
        var text = canvas.toDataURL('image/jpeg', 0.78);
        canvas.width = canvas.height = 0;
        if (text.indexOf('data:image/jpeg;base64,') !== 0) return end(null);
        var data = text.slice(23);
        if (data.length <= number('photo-chars')) return end(data);
      }
      end(null);
    };
    img.src = url;
  }
  function addPhotos(root, files) {
    var bad = [];
    var next = function () {
      var file = files.shift();
      if (!file) {
        working--;
        state.textContent = '';
        touched();
        if (bad.length) say((bad.length === 1 ? 'Une photo n’a pas été ajoutée : ' : bad.length + ' photos n’ont pas été ajoutées : ') + bad[0]);
        return;
      }
      state.textContent = 'Photo en cours…';
      var full = photosOf(root).length >= number('photos-each') ? number('photos-each') + ' photos au plus à cet endroit.' : all(form, '.photos li').length >= number('photos') ? number('photos') + ' photos au plus par page. Enregistrez, importez, puis continuez.' : '';
      if (full) { bad.push(full); return next(); }
      shrink(file, function (data) {
        if (!data) { bad.push('ce téléphone ne sait pas la lire ici.'); return next(); }
        // Réserve retirée pendant la lecture : la photo part avec elle.
        if (!root.isConnected) return next();
        var weight = Object.keys(photos).reduce(function (n, id) { return n + photos[id].length; }, data.length);
        if (weight > number('weight')) { bad.push('ce fichier serait trop lourd. Enregistrez, importez, puis continuez.'); return next(); }
        var id = mark();
        photos[id] = data;
        showPhoto(root, id);
        unsaved = true;
        write(function (notes, kept) {
          kept.put(data, place + '/' + id);
          notes.put({ notes: snapshot(false), unsaved: true }, place);
        });
        next();
      });
    };
    working++;
    next();
  }
  function forget(ids) {
    ids.forEach(function (id) { delete photos[id]; });
    write(function (notes, kept) { ids.forEach(function (id) { kept.delete(place + '/' + id); }); });
  }

  function empty() {
    forget(Object.keys(photos));
    list.textContent = '';
    if (general && general.querySelector('.photos')) general.querySelector('.photos').textContent = '';
    if (field('notes')) field('notes').value = '';
    if (field('title')) field('title').value = '';
    if (field('date')) field('date').value = today();
    all(form, '.point').forEach(function (p) { p.querySelector('input[value="' + p.getAttribute('data-was') + '"]').checked = true; });
    notesId = mark();
    arrange();
  }
  function fill(file, data) {
    notesId = file.notesId;
    if (field('title')) field('title').value = file.title || '';
    if (field('date')) field('date').value = file.date || '';
    if (field('notes')) field('notes').value = file.notes || '';
    var put = function (root, wanted) {
      if (!root || !root.querySelector('.photos')) return;
      wanted.forEach(function (p) {
        var bytes = data(p);
        if (typeof bytes !== 'string' || !/^[A-Za-z0-9+\/]+={0,2}$/.test(bytes)) return;
        photos[p.id] = bytes;
        showPhoto(root, p.id);
      });
    };
    file.reserves.forEach(function (r) { var root = addReserve(r, false); if (root) put(root, r.photos); });
    put(general, file.photos);
    file.points.forEach(function (one) {
      all(form, '.point').forEach(function (p) {
        if (p.getAttribute('data-point') !== one.text) return;
        all(p, 'input').forEach(function (x) { x.checked = x.value === one.state; });
      });
    });
    arrange();
  }
  function arrange() {
    all(form, '.point').forEach(function (p) {
      var text = p.getAttribute('data-point');
      var noted = all(list, '[data-name="title"]').some(function (x) { return clean(x.value) === text; });
      p.querySelector('.note-it').hidden = chosen(p) !== 'ko' || noted;
    });
  }

  function fileName() {
    var what = (field('title') && clean(field('title').value)) || form.getAttribute('data-title');
    return ('Notes - ' + what + ' - ' + today()).replace(/[\u0000-\u001f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').slice(0, 110).trim().replace(/[. ]+$/, '') + '.posvisite';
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
      var file = new File([last.text], last.name.replace(/\.posvisite$/, '.txt'), { type: 'text/plain' });
      return navigator.canShare && navigator.canShare({ files: [file] }) ? file : null;
    } catch (e) { return null; }
  }
  function show(finished) {
    form.hidden = finished;
    done.hidden = !finished;
    if (finished) field('done-title').focus();
    window.scrollTo(0, 0);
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
      if (addReserve({ place: form.getAttribute('data-place') }, true)) touched();
    } else if (button.classList.contains('note-it')) {
      if (addReserve({ title: button.closest('.point').getAttribute('data-point'), place: form.getAttribute('data-place') }, true)) touched();
      arrange();
    } else if (button.classList.contains('remove') && armed(button)) {
      var r = button.closest('.reserve');
      var gone = photosOf(r);
      r.remove();
      forget(gone);
      renumber();
      arrange();
      touched();
      field('add').focus();
    } else if (button.classList.contains('remove-photo') && armed(button)) {
      var li = button.closest('li');
      li.remove();
      forget([li.getAttribute('data-photo')]);
      touched();
    } else if (button.id === 'restart' && armed(button)) {
      empty();
      unsaved = false;
      write(function (notes) { notes.delete(place); });
      clearTimeout(timer);
      field('kept').hidden = true;
      say('');
      window.scrollTo(0, 0);
    }
  });
  form.addEventListener('input', function (event) {
    if (event.target.type === 'file') return;
    var wrong = event.target.closest('.wrong');
    if (wrong) { wrong.classList.remove('wrong'); wrong.querySelector('.error').hidden = true; event.target.removeAttribute('aria-invalid'); }
    arrange();
    touched();
  });
  form.addEventListener('change', function (event) {
    var x = event.target;
    if (x.type !== 'file') return;
    var files = Array.prototype.slice.call(x.files);
    x.value = '';
    if (!files.length) return;
    if (x.id !== 'resume') return addPhotos(x.closest('.reserve') || general, files);
    var reader = new FileReader();
    reader.onerror = function () { say('Ce fichier ne se lit pas.'); };
    reader.onload = function () {
      var file = null;
      try { file = JSON.parse(reader.result); } catch (e) { /* Dit juste après. */ }
      if (!file || file.format !== form.getAttribute('data-format') || !Array.isArray(file.reserves) || !Array.isArray(file.photos) || !Array.isArray(file.points)) return say('Ce fichier n’est pas un fichier de notes.');
      if (file.projectId !== form.getAttribute('data-project') || (file.visitId || '') !== form.getAttribute('data-visit')) return say('Ces notes sont celles d’une autre visite : ouvrez la page de cette visite.');
      empty();
      fill(file, function (p) { return p.data; });
      write(function (notes, kept) { Object.keys(photos).forEach(function (id) { kept.put(photos[id], place + '/' + id); }); });
      unsaved = false;
      keep();
      say('');
      field('kept').hidden = false;
      window.scrollTo(0, 0);
    };
    reader.readAsText(files[0]);
  });
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (working) return say('Une photo est encore en cours. Attendez un instant, puis recommencez.');
    var wrong = all(list, '[data-name="title"]').filter(function (x) { return clean(x.value) === ''; });
    wrong.forEach(function (x) {
      var box = x.closest('.field');
      box.classList.add('wrong');
      box.querySelector('.error').textContent = 'Écrivez ce qui ne va pas, ou retirez cette réserve.';
      box.querySelector('.error').hidden = false;
      x.setAttribute('aria-invalid', 'true');
    });
    if (wrong.length) {
      say(wrong.length === 1 ? 'Une réserve n’a pas de titre.' : wrong.length + ' réserves n’ont pas de titre.');
      return wrong[0].focus();
    }
    if (field('date') && field('date').validity.badInput) { say('Écrivez une date complète.'); return field('date').focus(); }
    var now = snapshot(true);
    if (!now.reserves.length && !now.photos.length && !now.points.length && !now.notes) return say('Rien n’est encore noté.');
    last = { name: fileName(), text: JSON.stringify(now) };
    field('file-name').textContent = last.name;
    field('file-size').textContent = last.text.length < 1e6 ? 'moins de 1 Mo' : (last.text.length / 1e6).toFixed(1).replace('.', ',') + ' Mo';
    field('share').hidden = !shareable();
    save();
    unsaved = false;
    keep();
    show(true);
  });
  field('again').addEventListener('click', save);
  field('back').addEventListener('click', function () { show(false); });
  field('share').addEventListener('click', function () {
    navigator.share({ files: [shareable()] }).catch(function () { /* Partage refermé : le fichier reste dans les téléchargements. */ });
  });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && timer) keep(); });
  window.addEventListener('pagehide', function () { if (timer) keep(); });
  window.addEventListener('beforeunload', function (event) {
    // Gardé dans le navigateur, rien ne se perd : la question ne se pose que sinon.
    if (!unsaved || (db && !timer)) return;
    event.preventDefault();
    event.returnValue = '';
  });

  function start() {
    form.hidden = false;
    if (field('date') && !field('date').value) field('date').value = today();
    arrange();
  }
  open(function () {
    if (!db) { lost(); return start(); }
    try {
      var tx = db.transaction(['notes', 'photos'], 'readonly');
      var kept = null;
      var data = {};
      tx.objectStore('notes').get(place).onsuccess = function (event) {
        kept = event.target.result;
        if (!kept) return;
        var ids = [].concat.apply(kept.notes.photos, kept.notes.reserves.map(function (r) { return r.photos; }));
        ids.forEach(function (p) { tx.objectStore('photos').get(place + '/' + p.id).onsuccess = function (e) { data[p.id] = e.target.result; }; });
      };
      tx.oncomplete = function () {
        if (kept) {
          fill(kept.notes, function (p) { return data[p.id]; });
          unsaved = kept.unsaved === true;
          field('kept').hidden = false;
        }
        start();
      };
      tx.onabort = function () { lost(); start(); };
    } catch (e) { lost(); start(); }
  });
})();`;
