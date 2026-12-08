// Vanilla shell on purpose: no build step, no node_modules, nothing to compile on the server.
const state = { user: null, menu: [], route: location.pathname };

const view = document.getElementById('view');
const sidebar = document.getElementById('sidebar');
const userBox = document.getElementById('current-user');
const logoutButton = document.getElementById('logout');
const themeButton = document.getElementById('theme-toggle');

const esc = (value) => String(value ?? '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (response.status === 401) {
    state.user = null;
    renderLogin();
    throw new Error('unauthenticated');
  }
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || response.statusText);
  }
  return response.status === 204 ? null : response.json();
}

function hasPermission(name) {
  return (state.user?.permissions ?? []).includes('*') || (state.user?.permissions ?? []).includes(name);
}

/* ------------------------------------------------------------------ login */

async function renderLogin() {
  document.body.classList.add('guest');
  sidebar.innerHTML = '';
  userBox.textContent = '';
  logoutButton.hidden = true;
  let methods = { provider: '', sso: false };
  try { methods = await (await fetch('/api/auth/methods')).json(); } catch { /* keep defaults */ }

  view.innerHTML = `
    <form class="login" id="login-form">
      <h1>ورود</h1>
      <p class="subtitle">${esc(methods.provider || 'ورود به داشبورد')}</p>
      <div class="field"><label for="u">نام کاربری</label><input id="u" name="u" autocomplete="username" required /></div>
      <div class="field"><label for="p">رمز عبور</label><input id="p" name="p" type="password" autocomplete="current-password" required /></div>
      <button class="primary" type="submit">ورود</button>
      <p class="error" id="login-error" hidden></p>
    </form>`;

  document.getElementById('login-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const error = document.getElementById('login-error');
    error.hidden = true;
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_name: document.getElementById('u').value,
          password: document.getElementById('p').value,
        }),
      });
      if (!response.ok) {
        error.textContent = 'نام کاربری یا رمز عبور درست نیست.';
        error.hidden = false;
        return;
      }
      state.user = await response.json();
      await boot();
    } catch {
      error.textContent = 'ارتباط با سرور برقرار نشد.';
      error.hidden = false;
    }
  });
}

/* ------------------------------------------------------------------ shell */

async function loadMenu() {
  const data = await api('/api/shell/menu');
  state.menu = data.groups ?? [];
  sidebar.innerHTML = state.menu.map((group) => `
    <h3>${esc(group.group)}</h3>
    ${group.items.map((item) => `
      <a href="${esc(item.href)}" data-href="${esc(item.href)}"
         class="${location.pathname === item.href ? 'active' : ''}">${esc(item.title)}</a>`).join('')}
  `).join('');

  sidebar.querySelectorAll('a[data-href]').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      navigate(link.dataset.href);
    });
  });
}

function navigate(href) {
  if (location.pathname === href) { render(); return; }
  history.pushState({}, '', href);
  render();
}

/* ------------------------------------------------------------------- views */

const views = {
  async home() {
    view.innerHTML = '<h1>خانه</h1><p class="subtitle">خلاصه وضعیت از دل پلاگین‌های فعال</p><div class="cards" id="cards"><p class="muted">در حال بارگذاری…</p></div>';
    try {
      const data = await api('/api/shell/cards');
      const cards = (data.cards ?? []).sort((a, b) => a.order - b.order);
      document.getElementById('cards').innerHTML = cards.length === 0
        ? '<p class="muted">هیچ کارتی برای نمایش نیست.</p>'
        : cards.map((card) => `
          <a class="card ${esc(card.tone)}" ${card.href ? `href="${esc(card.href)}" data-href="${esc(card.href)}"` : ''}>
            <h4>${esc(card.title)}</h4>
            <div class="value">${esc(card.value)}</div>
            ${card.hint ? `<div class="hint">${esc(card.hint)}</div>` : ''}
          </a>`).join('');
      view.querySelectorAll('a.card[data-href]').forEach((link) => {
        link.addEventListener('click', (event) => { event.preventDefault(); navigate(link.dataset.href); });
      });
    } catch (error) {
      document.getElementById('cards').innerHTML = `<p class="error">${esc(error.message)}</p>`;
    }
  },

  async 'report/search'() {
    view.innerHTML = `
      <h1>جست‌وجوی گزارش</h1>
      <p class="subtitle">متن کامل یا تطبیق جزئی، روی همان تابع جست‌وجوی پایگاه داده</p>
      <form class="panel" id="search-form">
        <div class="filters">
          <div class="field"><label for="q">عبارت</label><input id="q" name="q" placeholder="مثلاً K-101 یا فشار" /></div>
          <div class="field"><label for="mode">حالت</label>
            <select id="mode"><option value="fulltext">متن کامل</option><option value="partial">تطبیق جزئی</option></select></div>
          <div class="field"><label for="type">نوع گزارش</label><select id="type"><option value="">همه</option></select></div>
          <div class="field"><label for="from">از تاریخ</label><input id="from" type="date" /></div>
          <div class="field"><label for="to">تا تاریخ</label><input id="to" type="date" /></div>
          <div class="field"><label for="equipment">تجهیز</label><input id="equipment" placeholder="K-101" /></div>
          <button class="primary" type="submit">جست‌وجو</button>
        </div>
      </form>
      <div class="panel" style="margin-top:14px" id="results"><p class="muted">نتیجه‌ای هنوز گرفته نشده است.</p></div>`;

    try {
      const types = await api('/api/report/types');
      const select = document.getElementById('type');
      types.forEach((type) => select.insertAdjacentHTML('beforeend', `<option value="${esc(type.name)}">${esc(type.name)}</option>`));
    } catch { /* the type filter is optional */ }

    document.getElementById('search-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const box = document.getElementById('results');
      box.innerHTML = '<p class="muted">در حال جست‌وجو…</p>';
      const params = new URLSearchParams({ limit: '50' });
      const add = (key, value) => { if (value) params.set(key, value); };
      add('q', document.getElementById('q').value.trim());
      add('mode', document.getElementById('mode').value);
      add('report_type', document.getElementById('type').value);
      add('date_from', document.getElementById('from').value);
      add('date_to', document.getElementById('to').value);
      add('equipment', document.getElementById('equipment').value.trim());

      try {
        const page = await api(`/api/report/search?${params}`);
        const hits = page.hits ?? [];
        box.innerHTML = hits.length === 0
          ? '<p class="muted">چیزی پیدا نشد.</p>'
          : `<p class="muted">${hits.length} نتیجه${page.has_more ? ' (نتایج بیشتری وجود دارد)' : ''}</p>
             <table><thead><tr><th>تاریخ</th><th>نوع</th><th>خط</th><th>بخش</th><th>متن</th></tr></thead>
             <tbody>${hits.map((hit) => `
               <tr>
                 <td>${esc(hit.report_date)}</td>
                 <td>${esc(hit.report_type)}</td>
                 <td>${esc(hit.line_no)}</td>
                 <td>${hit.section_html || ''}</td>
                 <td>${hit.text_html || ''}${hit.numeric_value !== null ? ` <span class="tag">${esc(hit.numeric_value)} ${esc(hit.unit ?? '')}</span>` : ''}</td>
               </tr>`).join('')}</tbody></table>`;
      } catch (error) {
        box.innerHTML = `<p class="error">${esc(error.message)}</p>`;
      }
    });
  },

  async 'report/reports'() {
    view.innerHTML = '<h1>فهرست گزارش‌ها</h1><p class="subtitle">آخرین گزارش‌های ثبت‌شده</p><div class="panel" id="list"><p class="muted">در حال بارگذاری…</p></div>';
    try {
      const page = await api('/api/report/search?limit=50&mode=fulltext');
      const hits = page.hits ?? [];
      document.getElementById('list').innerHTML = hits.length === 0
        ? '<p class="muted">گزارشی ثبت نشده است.</p>'
        : `<table><thead><tr><th>تاریخ</th><th>نوع</th><th>شیفت</th><th>خط</th><th>متن</th></tr></thead>
           <tbody>${hits.map((hit) => `<tr><td>${esc(hit.report_date)}</td><td>${esc(hit.report_type)}</td><td>${esc(hit.shift ?? '')}</td><td>${esc(hit.line_no)}</td><td>${esc(hit.text ?? '')}</td></tr>`).join('')}</tbody></table>`;
    } catch (error) {
      document.getElementById('list').innerHTML = `<p class="error">${esc(error.message)}</p>`;
    }
  },

  placeholder(title, note) {
    return `<h1>${esc(title)}</h1><p class="subtitle">${esc(note)}</p>
      <div class="panel"><p class="muted">این صفحه در فاز بعدی ساخته می‌شود؛ مسیر و مجوز آن از قبل در هسته ثبت شده است.</p></div>`;
  },
};

async function render() {
  const path = location.pathname === '/' ? 'home' : location.pathname.replace(/^\//, '');
  sidebar.querySelectorAll('a').forEach((link) => {
    link.classList.toggle('active', link.dataset.href === location.pathname);
  });

  const renderer = views[path];
  if (typeof renderer === 'function' && path !== 'placeholder') {
    await renderer.call(views);
    return;
  }

  view.innerHTML = views.placeholder(
    'در دسترس نیست',
    'این مسیر وجود ندارد یا برای نقش شما فعال نیست.');
}

/* -------------------------------------------------------------------- boot */

async function boot() {
  if (!state.user) {
    try {
      state.user = await api('/api/auth/me');
    } catch {
      return;
    }
  }

  document.body.classList.remove('guest');
  userBox.textContent = state.user.display_name || state.user.user_name || '';
  logoutButton.hidden = false;
  await loadMenu();
  await render();
}

logoutButton.addEventListener('click', async () => {
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
  state.user = null;
  await renderLogin();
});

themeButton.addEventListener('click', () => {
  const root = document.documentElement;
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  localStorage.setItem('reporting-theme', next);
});

document.documentElement.dataset.theme = localStorage.getItem('reporting-theme') ?? 'light';
window.addEventListener('popstate', render);
boot();
