// Back-office Likelemba (ADR-0009). Aucune bibliothèque externe ; tout texte
// venant de l'API est inséré avec textContent, jamais comme HTML.
(() => {
  'use strict';
  const API = '/backoffice/api';
  const $ = (selector) => document.querySelector(selector);
  let session = null;

  try {
    session = JSON.parse(sessionStorage.getItem('lk-staff') || 'null');
  } catch {
    session = null;
  }
  if (session && session.expires < Date.now()) session = null;

  // ------------------------------------------------------------------ outils

  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === 'class') node.className = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value);
    }
    for (const child of children.flat()) {
      if (child === null || child === undefined || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  function date(value) {
    if (!value) return '';
    return new Date(value).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
  }

  async function api(path, options = {}) {
    const response = await fetch(API + path, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
      },
    });
    if (response.status === 401 && session) {
      logout('Session expirée : reconnectez-vous.');
      throw new Error('Session expirée');
    }
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = Array.isArray(body.message) ? body.message.join(' ') : body.message;
      throw new Error(message || `Erreur ${response.status}`);
    }
    return body;
  }

  function table(headers, rows) {
    return el(
      'table',
      {},
      el('thead', {}, el('tr', {}, headers.map((h) => el('th', {}, h)))),
      el('tbody', {}, rows.map((cells) => el('tr', {}, cells.map((c) => el('td', {}, c))))),
    );
  }

  // --------------------------------------------------------------- session

  function showApp() {
    $('#login').hidden = !!session;
    $('#app').hidden = !session;
    $('#logout').hidden = !session;
    $('#who').hidden = !session;
    if (!session) return;
    $('#who').textContent = `${session.staff.full_name} · ${session.staff.role === 'ADMIN' ? 'administrateur' : 'support'}`;
    $('#tab-button-audit').hidden = session.staff.role !== 'ADMIN';
    openTab('stats');
  }

  function logout(message) {
    session = null;
    sessionStorage.removeItem('lk-staff');
    showApp();
    $('#login-error').textContent = message || '';
  }

  $('#login-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    const button = form.querySelector('button');
    button.disabled = true;
    $('#login-error').textContent = '';
    try {
      const body = await api('/login', {
        method: 'POST',
        body: JSON.stringify({
          email: form.email.value,
          password: form.password.value,
          code: form.code.value,
        }),
      });
      session = { token: body.access_token, staff: body.staff, expires: Date.now() + body.expires_in * 1000 };
      sessionStorage.setItem('lk-staff', JSON.stringify(session));
      form.reset();
      showApp();
    } catch (error) {
      $('#login-error').textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  $('#logout').addEventListener('click', () => logout());

  // ------------------------------------------------------------------ onglets

  function openTab(name) {
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    document.querySelectorAll('.tab').forEach((t) => {
      t.hidden = t.id !== `tab-${name}`;
    });
    if (name === 'stats') loadStats();
    if (name === 'audit') loadAudit();
  }
  document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => openTab(b.dataset.tab)));

  async function loadStats() {
    const target = $('#stats');
    target.replaceChildren(el('p', { class: 'muted' }, 'Chargement…'));
    try {
      const s = await api('/stats');
      const card = (label, value) => el('div', { class: 'card stat' }, el('div', { class: 'value' }, value), el('div', { class: 'label' }, label));
      target.replaceChildren(
        card('Comptes actifs', s.users.active),
        card('Comptes bloqués', s.users.locked),
        card('Comptes supprimés', s.users.deleted),
        card('Tontines en préparation', s.tontines.pending),
        card('Tontines en cours', s.tontines.active),
        card('Tontines terminées', s.tontines.completed),
        card('Versements à traiter', s.declarations_open),
      );
    } catch (error) {
      target.replaceChildren(el('p', { class: 'error' }, error.message));
    }
  }

  // ------------------------------------------------------------------- comptes

  $('#user-search').addEventListener('submit', async (event) => {
    event.preventDefault();
    const phone = event.target.phone.value.replace(/\s/g, '');
    const target = $('#user-result');
    try {
      const users = await api(`/users?phone=${encodeURIComponent(phone)}`);
      if (!users.length) {
        target.replaceChildren(el('p', { class: 'muted' }, 'Aucun compte avec ce numéro.'));
        return;
      }
      showUser(users[0].id);
    } catch (error) {
      target.replaceChildren(el('p', { class: 'error' }, error.message));
    }
  });

  async function showUser(id) {
    const target = $('#user-result');
    const u = await api(`/users/${id}`);
    const status = [];
    if (u.deleted) status.push(el('span', { class: 'pill' }, 'Supprimé'));
    if (u.locked_until) status.push(el('span', { class: 'pill warn' }, `Bloqué jusqu'au ${date(u.locked_until)}`));
    if (!u.phone_verified) status.push(el('span', { class: 'pill' }, 'Numéro non vérifié'));

    const actions = el('div', { class: 'actions' });
    if (u.locked_until) {
      actions.append(el('button', { onclick: () => unlock(u.id) }, 'Débloquer'));
    }
    if (!u.deleted) {
      actions.append(el('button', { class: 'secondary', onclick: () => askResetCode(u.id) }, 'Code de réinitialisation du PIN'));
    }

    target.replaceChildren(
      el(
        'div',
        { class: 'card' },
        el('h2', {}, u.full_name || 'Sans nom'),
        el('p', {}, u.phone, ' · inscrit le ', date(u.created_at), ' · ', `${u.failed_pin_attempts} échec(s) de PIN`),
        el('div', { class: 'row' }, status),
        actions,
        el('h3', {}, `Tontines (${u.tontines.length})`),
        u.tontines.length
          ? table(
              ['Nom', 'Saison', 'Statut', 'Rôle'],
              u.tontines.map((t) => [el('a', { onclick: () => { openTab('tontines'); showTontine(t.id); } }, t.name), t.season, t.status, t.role]),
            )
          : el('p', { class: 'muted' }, 'Aucune.'),
      ),
    );
  }

  async function unlock(id) {
    const reason = window.prompt('Motif du déblocage (obligatoire) :');
    if (!reason) return;
    try {
      await api(`/users/${id}/unlock`, { method: 'POST', body: JSON.stringify({ reason }) });
      showUser(id);
    } catch (error) {
      window.alert(error.message);
    }
  }

  let resetTarget = null;
  function askResetCode(id) {
    resetTarget = id;
    const form = $('#reset-form');
    form.reset();
    form.querySelector('.error').textContent = '';
    $('#reset-dialog').showModal();
  }

  $('#reset-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    try {
      const issued = await api(`/users/${resetTarget}/reset-code`, {
        method: 'POST',
        body: JSON.stringify({ reason: form.reason.value, verified_from_account_number: form.verified.checked }),
      });
      $('#reset-dialog').close();
      $('#code-value').textContent = issued.code;
      $('#code-expiry').textContent = `Valable jusqu'au ${date(issued.expires_at)}.`;
      $('#code-dialog').showModal();
    } catch (error) {
      form.querySelector('.error').textContent = error.message;
    }
  });

  document.querySelectorAll('[data-close]').forEach((b) =>
    b.addEventListener('click', () => {
      b.closest('dialog').close();
      if (b.closest('#code-dialog')) $('#code-value').textContent = '';
    }),
  );

  // ------------------------------------------------------------------ tontines

  $('#tontine-search').addEventListener('submit', async (event) => {
    event.preventDefault();
    const target = $('#tontine-result');
    try {
      const rows = await api(`/tontines?q=${encodeURIComponent(event.target.q.value)}`);
      target.replaceChildren(
        rows.length
          ? table(
              ['Nom', 'Saison', 'Statut', 'Créée le'],
              rows.map((t) => [el('a', { onclick: () => showTontine(t.id) }, t.name), t.season, t.status, date(t.created_at)]),
            )
          : el('p', { class: 'muted' }, 'Aucune tontine trouvée.'),
      );
    } catch (error) {
      target.replaceChildren(el('p', { class: 'error' }, error.message));
    }
  });

  async function showTontine(id) {
    const target = $('#tontine-result');
    try {
      const t = await api(`/tontines/${id}`);
      target.replaceChildren(
        el(
          'div',
          { class: 'card' },
          el('h2', {}, t.name, t.season > 1 ? ` · saison ${t.season}` : ''),
          el('p', {}, `${t.status} · ${t.amount_per_member} ${t.currency} · ${t.frequency} · ${t.selection_method} · délai de grâce ${t.grace_days} j · ${t.timezone}`),
          el('p', { class: 'muted' }, 'Lecture seule. Toute correction passe par les membres ou par un événement correctif, jamais par une modification.'),
          el('h3', {}, 'Membres'),
          table(['Position', 'Nom', 'Numéro', 'Rôle'], t.members.map((m) => [m.position, m.name, m.phone, m.role])),
          el('h3', {}, 'Tours'),
          t.cycles.length
            ? table(
                ['Tour', 'Bénéficiaire', 'Statut', 'Échéance', 'Déclarations', 'Clôturé'],
                t.cycles.map((c) => [
                  c.number,
                  c.beneficiary,
                  c.status,
                  date(c.due_at),
                  Object.entries(c.declarations).map(([k, v]) => `${k} ${v}`).join(', '),
                  date(c.closed_at),
                ]),
              )
            : el('p', { class: 'muted' }, 'Pas encore démarrée.'),
        ),
      );
    } catch (error) {
      target.replaceChildren(el('p', { class: 'error' }, error.message));
    }
  }

  // ------------------------------------------------------------------- journal

  async function loadAudit() {
    const target = $('#audit');
    try {
      const rows = await api('/audit?limit=200');
      target.replaceChildren(
        table(
          ['Date', 'Action', 'Cible', 'Motif', 'Adresse'],
          rows.map((r) => [date(r.created_at), r.action, r.target_type ? `${r.target_type} ${r.target_id.slice(0, 8)}` : '', r.reason || '', r.ip || '']),
        ),
      );
    } catch (error) {
      target.replaceChildren(el('p', { class: 'error' }, error.message));
    }
  }

  showApp();
})();
