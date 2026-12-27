/**
 * Ce que fait la page à remplir dans le navigateur de la personne (D-703) : contrôler les réponses, puis enregistrer le fichier de réponse. Rien
 * n'est envoyé : la page n'a accès à aucun réseau (règle de sécurité posée par `page.ts`). Ce texte est fixe, sans aucune donnée du formulaire :
 * son empreinte est la seule que la page autorise à s'exécuter. Écrit pour un navigateur d'il y a plusieurs années, sans outil de construction.
 */
export const PAGE_SCRIPT = String.raw`(function () {
  'use strict';
  var form = document.getElementById('form');
  var done = document.getElementById('done');
  var summary = document.getElementById('summary');
  var changed = false;
  var last = null;
  document.documentElement.classList.add('ready');
  form.hidden = false;

  function all(root, selector) { return Array.prototype.slice.call(root.querySelectorAll(selector)); }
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
  function fileName(name) {
    var text = 'Réponse - ' + form.getAttribute('data-title') + ' - ' + name;
    return text.replace(/[\u0000-\u001f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').slice(0, 120).trim().replace(/[. ]+$/, '') + '.posreponse';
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
  function show(finished) {
    form.hidden = finished;
    done.hidden = !finished;
    var target = finished ? done : form;
    target.scrollIntoView();
    (finished ? document.getElementById('done-title') : form.querySelector('input, textarea, select')).focus();
  }

  all(form, '.clear').forEach(function (button) {
    var q = button.closest('.question');
    q.addEventListener('change', function () { button.hidden = !q.querySelector('input:checked'); });
    button.addEventListener('click', function () {
      all(q, 'input:checked').forEach(function (x) { x.checked = false; });
      button.hidden = true;
      q.querySelector('input').focus();
    });
  });
  form.addEventListener('input', function () { changed = true; });
  form.addEventListener('change', function (event) {
    var q = event.target.closest('.question');
    if (q && q.classList.contains('wrong')) check(q);
    if (!form.querySelector('.wrong')) summary.hidden = true;
  });
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var answers = {};
    var name = '';
    var wrong = all(form, '.question').filter(function (q) {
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
    show(true);
  });
  document.getElementById('again').addEventListener('click', save);
  document.getElementById('back').addEventListener('click', function () { show(false); });
  window.addEventListener('beforeunload', function (event) {
    if (!changed) return;
    event.preventDefault();
    event.returnValue = '';
  });
})();`;
