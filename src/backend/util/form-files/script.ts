/**
 * Ce que fait la page à remplir dans le navigateur de la personne (D-703) : contrôler les réponses, puis enregistrer le fichier de réponse. Rien
 * n'est envoyé : la page n'a accès à aucun réseau (règle de sécurité posée par `page.ts`). Ce texte est fixe, sans aucune donnée du formulaire :
 * son empreinte est la seule que la page autorise à s'exécuter. Les réponses en cours sont gardées dans l'onglet (D-973) : elles survivent à un
 * rechargement et partent avec l'onglet. Elles y sont écrites à deux endroits (D-1277), car un ordinateur très chargé peut perdre la dernière
 * écriture de `sessionStorage` ; la plus récente des deux est remise. Écrit pour un navigateur d'il y a plusieurs années, sans outil de construction.
 */
export const PAGE_SCRIPT = String.raw`(function () {
  'use strict';
  var form = document.getElementById('form');
  var done = document.getElementById('done');
  var summary = document.getElementById('summary');
  var changed = false;
  // Rang de la dernière écriture gardée : la plus récente des deux est remise.
  var turn = 0;
  var last = null;
  var preview = form.hasAttribute('data-preview');
  var place = 'project-os-formulaire:' + form.getAttribute('data-form');
  document.documentElement.classList.add('ready');
  form.hidden = false;

  function all(root, selector) { return Array.prototype.slice.call(root.querySelectorAll(selector)); }
  var questions = all(form, '.question');
  var controls = all(form, 'input, textarea, select');
  function clean(text) {
    return text
      .replace(/\r\n?/g, '\n')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
      .replace(/[\ud800-\udbff][\udc00-\udfff]|[\ud800-\udfff]/g, function (c) { return c.length === 2 ? c : ''; })
      .trim();
  }
  function key() {
    var bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.prototype.map.call(bytes, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function read(q) {
    var type = q.getAttribute('data-type');
    var input = q.querySelector('input, textarea, select');
    if (type === 'text' || type === 'longtext') {
      var text = clean(input.value);
      return text === '' ? { empty: true } : { value: text };
    }
    if (type === 'multienum') {
      var keys = all(q, 'input:checked').map(function (x) { return x.value; });
      return keys.length ? { value: keys } : { empty: true };
    }
    var one = input.tagName !== 'SELECT' && input.type === 'radio' ? (q.querySelector('input:checked') || { value: '' }).value : input.value;
    if (input.validity && input.validity.badInput) return { error: type === 'date' ? 'Écrivez une date complète.' : 'Écrivez un nombre.' };
    if (one === '') return { empty: true };
    if (type === 'boolean') return { value: one === 'oui' };
    if (type !== 'number') return { value: one };
    var n = Number(one);
    if (!isFinite(n)) return { error: 'Écrivez un nombre.' };
    if (input.min !== '' && input.type === 'number' && n < Number(input.min)) return { error: 'Le plus petit nombre accepté est ' + input.min.replace('.', ',') + '.' };
    if (input.max !== '' && input.type === 'number' && n > Number(input.max)) return { error: 'Le plus grand nombre accepté est ' + input.max.replace('.', ',') + '.' };
    return { value: n };
  }
  function say(q, message) {
    var note = q.querySelector('.error');
    note.textContent = message;
    note.hidden = message === '';
    q.classList.toggle('wrong', message !== '');
    all(q, 'input, textarea, select').forEach(function (x) {
      if (message) x.setAttribute('aria-invalid', 'true');
      else x.removeAttribute('aria-invalid');
    });
  }
  function check(q) {
    var got = read(q);
    if (got.empty && q.hasAttribute('data-required')) got.error = 'Cette réponse est obligatoire.';
    say(q, got.error || '');
    return got;
  }
  // Question posée selon une autre réponse : la page dit la question et les réponses attendues.
  function chosen(q) {
    var select = q.querySelector('select');
    if (select) return [select.value];
    return all(q, 'input:checked').map(function (x) { return x.value; });
  }
  function asked(q) {
    var when = q.getAttribute('data-when');
    if (when === null) return true;
    var parent = questions.filter(function (x) { return x.getAttribute('data-key') === when; })[0];
    if (!parent || !asked(parent)) return false;
    var wanted = JSON.parse(q.getAttribute('data-in'));
    return chosen(parent).some(function (x) { return wanted.indexOf(x) >= 0; });
  }
  function arrange() {
    questions.forEach(function (q) {
      q.hidden = !asked(q);
      if (q.hidden) say(q, '');
    });
    all(form, 'section').forEach(function (s) { s.hidden = all(s, '.question').every(function (q) { return q.hidden; }); });
    all(form, '.clear').forEach(function (button) { button.hidden = !button.closest('.question').querySelector('input:checked'); });
    if (!form.querySelector('.wrong')) summary.hidden = true;
  }
  function ticked(x) { return x.type === 'radio' || x.type === 'checkbox'; }
  function keep() {
    if (preview) return;
    var filled = controls.some(function (x) { return ticked(x) ? x.checked : x.value !== ''; });
    turn += 1;
    var text = JSON.stringify({ form: place, turn: turn, changed: changed, values: filled ? controls.map(function (x) { return ticked(x) ? x.checked : x.value; }) : null });
    // Navigateur qui ne garde rien, à l'un des deux endroits ou aux deux : la page marche sans.
    try { history.replaceState(text, ''); } catch (e) { /* Rien à faire. */ }
    // Une page vidée s'écrit aussi : son rang l'emporte sur d'anciennes réponses restées à l'autre endroit.
    try { sessionStorage.setItem(place, text); } catch (e) { /* Rien à faire. */ }
  }
  function latest() {
    var found = null;
    [function () { return history.state; }, function () { return sessionStorage.getItem(place); }].forEach(function (get) {
      try {
        var one = JSON.parse(get());
        if (one && one.form === place && one.turn > turn) { found = one; turn = one.turn; }
      } catch (e) { /* Rien de lisible à cet endroit. */ }
    });
    return found;
  }
  function restore() {
    if (preview) return;
    var kept = latest();
    if (!kept || !Array.isArray(kept.values) || kept.values.length !== controls.length) return;
    controls.forEach(function (x, i) {
      if (ticked(x)) x.checked = kept.values[i] === true;
      else x.value = String(kept.values[i]);
    });
    changed = kept.changed === true;
    document.getElementById('kept').hidden = false;
  }
  function fileName(name) {
    var text = 'Réponse - ' + form.getAttribute('data-title') + ' - ' + name;
    return text.replace(/[\u0000-\u001f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').slice(0, 120).trim().replace(/[. ]+$/, '') + '.posreponse';
  }
  function save() {
    if (preview) return;
    var url = URL.createObjectURL(new Blob([last.text], { type: 'application/octet-stream' }));
    var link = document.createElement('a');
    link.href = url;
    link.download = last.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }
  function show(finished) {
    form.hidden = finished;
    done.hidden = !finished;
    var target = finished ? done : form;
    target.scrollIntoView();
    (finished ? document.getElementById('done-title') : form.querySelector('input, textarea, select')).focus();
  }

  all(form, '.clear').forEach(function (button) {
    var q = button.closest('.question');
    button.addEventListener('click', function () {
      all(q, 'input:checked').forEach(function (x) { x.checked = false; });
      changed = true;
      arrange();
      keep();
      q.querySelector('input').focus();
    });
  });
  document.getElementById('restart').addEventListener('click', function () {
    if (!window.confirm('Effacer toutes vos réponses ?')) return;
    form.reset();
    questions.forEach(function (q) { say(q, ''); });
    changed = false;
    arrange();
    keep();
    document.getElementById('kept').hidden = true;
    controls[0].focus();
  });
  form.addEventListener('input', function () {
    changed = true;
    keep();
  });
  form.addEventListener('change', function (event) {
    var q = event.target.closest('.question');
    if (q && q.classList.contains('wrong')) check(q);
    arrange();
    keep();
  });
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var answers = {};
    var name = '';
    arrange();
    var wrong = questions.filter(function (q) {
      if (q.hidden) return false;
      var got = check(q);
      if (got.error) return true;
      if (!q.hasAttribute('data-key')) name = got.value;
      else if (!got.empty) answers[q.getAttribute('data-key')] = got.value;
      return false;
    });
    summary.hidden = wrong.length === 0;
    if (wrong.length) {
      summary.textContent = wrong.length === 1 ? 'Une réponse est à compléter ou à corriger.' : wrong.length + ' réponses sont à compléter ou à corriger.';
      wrong[0].querySelector('input, textarea, select').focus();
      return;
    }
    last = {
      name: fileName(name),
      text: JSON.stringify({ format: form.getAttribute('data-format'), version: 1, formKey: form.getAttribute('data-form'), nonce: key(), respondentName: name, answers: answers }, null, 2) + '\n'
    };
    document.getElementById('file-name').textContent = last.name;
    save();
    changed = false;
    keep();
    show(true);
  });
  document.getElementById('again').addEventListener('click', save);
  document.getElementById('back').addEventListener('click', function () { show(false); });
  window.addEventListener('beforeunload', function (event) {
    if (!changed || preview) return;
    event.preventDefault();
    event.returnValue = '';
  });
  restore();
  arrange();
})();`;
