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
    let message = text;
    try {
      const parsed = JSON.parse(text);
      message = parsed.error || parsed.title || parsed.detail || text;
    } catch { /* plain text body */ }
    throw new Error(message || response.statusText);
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
      <div class="panel" style="margin-top:14px" id="results"><p class="muted">نتیجه‌ای هنوز گرفته نشده است.</p></div>
      <div id="detail"></div>`;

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
               <tr class="clickable" data-report="${esc(hit.report_id)}">
                 <td>${esc(hit.report_date)}</td>
                 <td>${esc(hit.report_type)}</td>
                 <td>${esc(hit.line_no)}</td>
                 <td>${hit.section_html || ''}</td>
                 <td>${hit.text_html || ''}${hit.numeric_value !== null ? ` <span class="tag">${esc(hit.numeric_value)} ${esc(hit.unit ?? '')}</span>` : ''}</td>
               </tr>`).join('')}</tbody></table>`;
        box.querySelectorAll('tr.clickable').forEach((row) => {
          row.addEventListener('click', () => showReport(row.dataset.report));
        });
      } catch (error) {
        box.innerHTML = `<p class="error">${esc(error.message)}</p>`;
      }
    });
  },

  async 'report/reports'() {
    view.innerHTML = `
      <h1>فهرست گزارش‌ها</h1>
      <p class="subtitle">یک ردیف برای هر گزارش؛ برای دیدن خطوط، روی ردیف بزنید</p>
      <form class="panel" id="reports-form">
        <div class="filters">
          <div class="field"><label for="type">نوع گزارش</label><select id="type"><option value="">همه</option></select></div>
          <div class="field"><label for="from">از تاریخ</label><input id="from" type="date" /></div>
          <div class="field"><label for="to">تا تاریخ</label><input id="to" type="date" /></div>
          <button class="primary" type="submit">نمایش</button>
        </div>
      </form>
      <div class="panel" style="margin-top:14px" id="list"><p class="muted">در حال بارگذاری…</p></div>
      <div id="detail"></div>`;

    try {
      const types = await api('/api/report/types');
      const select = document.getElementById('type');
      types.forEach((type) => select.insertAdjacentHTML('beforeend', `<option value="${esc(type.name)}">${esc(type.name)}</option>`));
    } catch { /* optional filter */ }

    const load = async () => {
      const params = new URLSearchParams({ limit: '50' });
      const type = document.getElementById('type').value;
      const from = document.getElementById('from').value;
      const to = document.getElementById('to').value;
      if (type) params.set('type', type);
      if (from) params.set('date_from', from);
      if (to) params.set('date_to', to);

      const box = document.getElementById('list');
      box.innerHTML = '<p class="muted">در حال بارگذاری…</p>';
      try {
        const page = await api(`/api/report/reports?${params}`);
        const rows = page.items ?? [];
        box.innerHTML = rows.length === 0
          ? '<p class="muted">گزارشی با این فیلتر نیست.</p>'
          : `<p class="muted">${rows.length} گزارش${page.has_more ? ' (بیشتر موجود است)' : ''}</p>
             <table><thead><tr><th>تاریخ</th><th>نوع</th><th>شیفت</th><th>شماره سند</th><th>خطوط</th><th>فایل</th></tr></thead>
             <tbody>${rows.map((row) => `
               <tr class="clickable" data-id="${row.id}">
                 <td>${esc(row.report_date)}</td>
                 <td>${esc(row.report_type)}</td>
                 <td>${esc(row.shift ?? '')}</td>
                 <td>${esc(row.doc_no ?? '')}</td>
                 <td>${esc(row.line_count)}</td>
                 <td class="muted">${esc(row.source_file ?? '')}</td>
               </tr>`).join('')}</tbody></table>`;
        box.querySelectorAll('tr.clickable').forEach((tr) => {
          tr.addEventListener('click', () => showReport(tr.dataset.id));
        });
      } catch (error) {
        box.innerHTML = `<p class="error">${esc(error.message)}</p>`;
      }
    };

    document.getElementById('reports-form').addEventListener('submit', (event) => {
      event.preventDefault();
      load();
    });
    await load();

    // Arriving from an alert: open that report straight away.
    if (state.pendingReport) {
      const id = state.pendingReport;
      state.pendingReport = null;
      await showReport(id);
    }
  },

  async 'report/alerts'() {
    const canAck = hasPermission('report.alerts.ack');
    view.innerHTML = `
      <h1>هشدارها</h1>
      <p class="subtitle">هر هشدار متن اصلی گزارش را نشان می‌دهد؛ تأیید با یادداشت ثبت می‌شود</p>
      <form class="panel" id="alerts-form">
        <div class="filters">
          <div class="field"><label for="status">وضعیت</label>
            <select id="status">
              <option value="new">رسیدگی‌نشده</option>
              <option value="">همه</option>
              <option value="acknowledged">تأییدشده</option>
              <option value="sent">ارسال‌شده</option>
            </select></div>
          <div class="field"><label for="severity">شدت</label>
            <select id="severity"><option value="">همه</option><option value="critical">بحرانی</option><option value="warning">اخطار</option><option value="info">اطلاع</option></select></div>
          <button class="primary" type="submit">نمایش</button>
        </div>
      </form>
      <div class="panel" style="margin-top:14px" id="list"><p class="muted">در حال بارگذاری…</p></div>`;

    const load = async () => {
      const params = new URLSearchParams({ limit: '100' });
      const status = document.getElementById('status').value;
      const severity = document.getElementById('severity').value;
      if (status) params.set('status', status);
      if (severity) params.set('severity', severity);

      const box = document.getElementById('list');
      box.innerHTML = '<p class="muted">در حال بارگذاری…</p>';
      try {
        const page = await api(`/api/report/alerts?${params}`);
        const rows = page.items ?? [];
        box.innerHTML = rows.length === 0
          ? '<p class="muted">هشداری با این فیلتر نیست.</p>'
          : `<p class="muted">${rows.length} از ${page.total} هشدار</p>
             <table><thead><tr><th>زمان</th><th>کلیدواژه</th><th>شدت</th><th>متن</th><th>وضعیت</th><th>یادداشت</th></tr></thead>
             <tbody>${rows.map((row) => `
               <tr>
                 <td class="muted">${esc(fmt(row.created_at))}</td>
                 <td>${esc(row.keyword)}</td>
                 <td><span class="badge ${esc(row.severity)}">${esc(severityLabel(row.severity))}</span></td>
                 <td>${esc(row.context ?? row.matched_text)}
                   ${row.report_id ? `<a href="/report/reports" data-report="${row.report_id}" class="tag">گزارش ${esc(row.report_id)}</a>` : ''}</td>
                 <td>${esc(statusLabel(row.status))}</td>
                 <td>${row.status === 'acknowledged'
                       ? `<span class="muted">${esc(row.action_note ?? '—')}</span>`
                       : canAck
                         ? `<div class="inline-form">
                              <input placeholder="یادداشت" data-note="${row.id}" />
                              <button data-ack="${row.id}" type="button">تأیید</button>
                            </div>`
                         : '<span class="muted">بدون مجوز تأیید</span>'}</td>
               </tr>`).join('')}</tbody></table>`;

        box.querySelectorAll('a[data-report]').forEach((link) => {
          link.addEventListener('click', (event) => {
            event.preventDefault();
            state.pendingReport = link.dataset.report;
            navigate('/report/reports');
          });
        });

        box.querySelectorAll('button[data-ack]').forEach((button) => {
          button.addEventListener('click', async () => {
            const id = button.dataset.ack;
            const note = box.querySelector(`input[data-note="${id}"]`).value.trim();
            button.disabled = true;
            try {
              await api(`/api/report/alerts/${id}/acknowledge`, {
                method: 'POST',
                body: JSON.stringify({ note }),
              });
              await load();
            } catch (error) {
              button.disabled = false;
              alert(`ثبت نشد: ${error.message}`);
            }
          });
        });
      } catch (error) {
        box.innerHTML = `<p class="error">${esc(error.message)}</p>`;
      }
    };

    document.getElementById('alerts-form').addEventListener('submit', (event) => {
      event.preventDefault();
      load();
    });
    await load();
  },

  async 'report/keywords'() {
    if (!hasPermission('report.keywords')) {
      view.innerHTML = views.placeholder('کلیدواژه‌ها', 'برای نقش شما فعال نیست.');
      return;
    }
    view.innerHTML = `
      <h1>کلیدواژه‌ها</h1>
      <p class="subtitle">قاعده‌های هشدار؛ هر کلیدواژه یک بار ساخته می‌شود و ویرایش، همان ردیف را تغییر می‌دهد</p>
      <form class="panel" id="keyword-form">
        <div class="filters">
          <div class="field"><label for="kw">کلیدواژه</label><input id="kw" required placeholder="مثلاً gas leak" /></div>
          <div class="field"><label for="mt">نوع تطبیق</label>
            <select id="mt"><option value="word">واژه</option><option value="phrase">عبارت</option><option value="regex">عبارت منظم</option></select></div>
          <div class="field"><label for="sev">شدت</label>
            <select id="sev"><option value="critical">بحرانی</option><option value="warning" selected>اخطار</option><option value="info">اطلاع</option></select></div>
          <div class="field"><label for="ch">کانال</label>
            <select id="ch"><option value="email">ایمیل</option><option value="teams">تیمز</option><option value="both">هر دو</option></select></div>
          <button class="primary" type="submit">ذخیره</button>
        </div>
        <p class="error" id="kw-error" hidden></p>
      </form>
      <div class="panel" style="margin-top:14px" id="list"><p class="muted">در حال بارگذاری…</p></div>`;

    const load = async () => {
      const box = document.getElementById('list');
      try {
        const rows = await api('/api/report/keywords');
        box.innerHTML = rows.length === 0
          ? '<p class="muted">هیچ کلیدواژه‌ای ثبت نشده است.</p>'
          : `<table><thead><tr><th>کلیدواژه</th><th>تطبیق</th><th>شدت</th><th>کانال</th><th>وضعیت</th><th></th></tr></thead>
             <tbody>${rows.map((row) => `
               <tr>
                 <td>${esc(row.keyword)}</td>
                 <td>${esc(matchLabel(row.match_type))}</td>
                 <td><span class="badge ${esc(row.severity)}">${esc(severityLabel(row.severity))}</span></td>
                 <td>${esc(channelLabel(row.channel))}</td>
                 <td>${row.is_active ? '<span class="badge success">فعال</span>' : '<span class="badge off">غیرفعال</span>'}</td>
                 <td><button type="button" data-toggle="${row.id}" data-active="${row.is_active}">
                   ${row.is_active ? 'غیرفعال کن' : 'فعال کن'}</button></td>
               </tr>`).join('')}</tbody></table>`;
        box.querySelectorAll('button[data-toggle]').forEach((button) => {
          button.addEventListener('click', async () => {
            button.disabled = true;
            try {
              await api(`/api/report/keywords/${button.dataset.toggle}/active`, {
                method: 'POST',
                body: JSON.stringify({ is_active: button.dataset.active !== 'true' }),
              });
              await load();
            } catch (error) {
              button.disabled = false;
              alert(`ثبت نشد: ${error.message}`);
            }
          });
        });
      } catch (error) {
        box.innerHTML = `<p class="error">${esc(error.message)}</p>`;
      }
    };

    document.getElementById('keyword-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const error = document.getElementById('kw-error');
      error.hidden = true;
      try {
        const result = await api('/api/report/keywords', {
          method: 'POST',
          body: JSON.stringify({
            keyword: document.getElementById('kw').value.trim(),
            match_type: document.getElementById('mt').value,
            severity: document.getElementById('sev').value,
            channel: document.getElementById('ch').value,
            is_active: true,
          }),
        });
        document.getElementById('kw').value = '';
        error.textContent = result.created ? 'ثبت شد.' : 'ردیف موجود به‌روزرسانی شد.';
        error.className = 'muted';
        error.hidden = false;
        await load();
      } catch (err) {
        error.className = 'error';
        error.textContent = err.message;
        error.hidden = false;
      }
    });

    await load();
  },

  async 'report/failed'() {
    if (!hasPermission('report.failed')) {
      view.innerHTML = views.placeholder('فایل‌های ناموفق', 'برای نقش شما فعال نیست.');
      return;
    }
    view.innerHTML = `
      <h1>فایل‌های ناموفق</h1>
      <p class="subtitle">هیچ فایلی دور ریخته نمی‌شود؛ دلیل ناموفق بودن و امکان بستن ردیف</p>
      <form class="panel" id="failed-form">
        <div class="filters">
          <div class="field"><label for="only-open">نمایش</label>
            <select id="only-open"><option value="open">فقط باز</option><option value="all">همه</option></select></div>
          <button class="primary" type="submit">به‌روزرسانی</button>
        </div>
      </form>
      <div class="panel" style="margin-top:14px" id="list"><p class="muted">در حال بارگذاری…</p></div>`;

    const load = async () => {
      const box = document.getElementById('list');
      const onlyOpen = document.getElementById('only-open').value === 'open';
      box.innerHTML = '<p class="muted">در حال بارگذاری…</p>';
      try {
        const rows = await api(`/api/report/failed${onlyOpen ? '?resolved=false' : ''}`);
        box.innerHTML = rows.length === 0
          ? '<p class="muted">فایل ناموفقی نیست.</p>'
          : `<table><thead><tr><th>فایل</th><th>دلیل</th><th>توضیح</th><th>تلاش</th><th>وضعیت</th><th></th></tr></thead>
             <tbody>${rows.map((row) => `
               <tr>
                 <td>${esc(row.file_name)}</td>
                 <td><span class="tag">${esc(row.reason)}</span></td>
                 <td class="muted">${esc(row.error_detail ?? '')}</td>
                 <td>${esc(row.retry_count)}</td>
                 <td>${row.resolved ? '<span class="badge success">بسته</span>' : '<span class="badge warning">باز</span>'}</td>
                 <td>${row.resolved ? '' : `<button type="button" data-resolve="${row.id}">بستن</button>`}</td>
               </tr>`).join('')}</tbody></table>`;
        box.querySelectorAll('button[data-resolve]').forEach((button) => {
          button.addEventListener('click', async () => {
            button.disabled = true;
            try {
              await api(`/api/report/failed/${button.dataset.resolve}/resolve`, { method: 'POST' });
              await load();
            } catch (error) {
              button.disabled = false;
              alert(`ثبت نشد: ${error.message}`);
            }
          });
        });
      } catch (error) {
        box.innerHTML = `<p class="error">${esc(error.message)}</p>`;
      }
    };

    document.getElementById('failed-form').addEventListener('submit', (event) => {
      event.preventDefault();
      load();
    });
    await load();
  },

  async 'report/settings'() {
    if (!hasPermission('report.settings')) {
      view.innerHTML = views.placeholder('تنظیمات گزارش', 'برای نقش شما فعال نیست.');
      return;
    }
    view.innerHTML = `
      <h1>تنظیمات گزارش</h1>
      <p class="subtitle">همان کلیدهایی که کارگرهای پایتون می‌خوانند؛ فقط مقدار تغییر می‌کند</p>
      <form class="panel" id="settings-form">
        <div id="settings"><p class="muted">در حال بارگذاری…</p></div>
        <div style="margin-top:14px; display:flex; gap:10px; align-items:center">
          <button class="primary" type="submit">ذخیره تغییرات</button>
          <span class="muted" id="settings-status"></span>
        </div>
      </form>
      <div class="panel" style="margin-top:14px">
        <h1 style="font-size:15px">اجراهای اخیر کارگرها</h1>
        <div id="jobs"><p class="muted">در حال بارگذاری…</p></div>
      </div>`;

    let original = {};
    try {
      const rows = await api('/api/report/settings');
      original = Object.fromEntries(rows.map((row) => [row.key, row.value]));
      document.getElementById('settings').innerHTML = rows.map((row) => {
        const text = settingText[row.key];
        const title = text ? text[0] : row.key;
        const note = text ? text[1] : (row.description ?? '');
        return `
        <div class="setting">
          <label for="s-${esc(row.key)}">${esc(title)}<code dir="ltr">${esc(row.key)}</code></label>
          <input id="s-${esc(row.key)}" data-key="${esc(row.key)}" value="${esc(row.value)}" dir="ltr" />
          <span class="muted">${esc(note)}</span>
        </div>`;
      }).join('');
    } catch (error) {
      document.getElementById('settings').innerHTML = `<p class="error">${esc(error.message)}</p>`;
    }

    try {
      const jobs = await api('/api/report/jobs?limit=10');
      document.getElementById('jobs').innerHTML = jobs.length === 0
        ? '<p class="muted">کاری ثبت نشده است.</p>'
        : `<table><thead><tr><th>نوع</th><th>وضعیت</th><th>شروع</th><th>پایان</th><th>خطا</th></tr></thead>
           <tbody>${jobs.map((job) => `<tr>
             <td>${esc(job.job_type)}</td>
             <td><span class="badge ${job.status === 'success' ? 'success' : job.status === 'failed' ? 'critical' : 'info'}">${esc(job.status)}</span></td>
             <td class="muted">${esc(fmt(job.started_at))}</td>
             <td class="muted">${esc(fmt(job.finished_at))}</td>
             <td class="muted">${esc(job.error ?? '')}</td>
           </tr>`).join('')}</tbody></table>`;
    } catch (error) {
      document.getElementById('jobs').innerHTML = `<p class="error">${esc(error.message)}</p>`;
    }

    document.getElementById('settings-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const status = document.getElementById('settings-status');
      const values = {};
      document.querySelectorAll('#settings input[data-key]').forEach((input) => {
        if (input.value !== original[input.dataset.key]) {
          values[input.dataset.key] = input.value;
        }
      });
      if (Object.keys(values).length === 0) {
        status.className = 'muted';
        status.textContent = 'تغییری نبود.';
        return;
      }

      try {
        await api('/api/report/settings', { method: 'POST', body: JSON.stringify({ values }) });
        original = { ...original, ...values };
        status.className = 'muted';
        status.textContent = 'ذخیره شد.';
      } catch (error) {
        status.className = 'error';
        status.textContent = error.message;
      }
    });
  },

  placeholder(title, note) {
    return `<h1>${esc(title)}</h1><p class="subtitle">${esc(note)}</p>
      <div class="panel"><p class="muted">این صفحه برای نقش شما فعال نیست. مجوز لازم را از مدیر سامانه بخواهید.</p></div>`;
  },
};

async function showReport(id) {
  const box = document.getElementById('detail');
  box.innerHTML = '<div class="panel" style="margin-top:14px"><p class="muted">در حال بارگذاری…</p></div>';
  try {
    const report = await api(`/api/report/reports/${id}`);
    box.innerHTML = `
      <div class="panel" style="margin-top:14px">
        <h1 style="font-size:16px">گزارش ${esc(report.report_date)} — ${esc(report.report_type)} ${esc(report.shift ?? '')}</h1>
        <p class="subtitle">فایل: ${esc(report.source_file ?? '')}${report.header?.doc_no ? ` | سند: ${esc(report.header.doc_no)}` : ''}</p>
        <table><thead><tr><th>#</th><th>بخش</th><th>مورد</th><th>متن</th><th>مقدار</th></tr></thead>
        <tbody>${report.lines.map((line) => `
          <tr>
            <td class="muted">${esc(line.line_no)}</td>
            <td>${esc(line.section ?? '')}</td>
            <td>${esc(line.label ?? '')}</td>
            <td>${esc(line.text ?? '')}</td>
            <td>${line.numeric_value === null ? '' : `<span dir="ltr">${esc(line.numeric_value)} ${esc(line.unit ?? '')}</span>`}</td>
          </tr>`).join('')}</tbody></table>
      </div>`;
  } catch (error) {
    box.innerHTML = `<div class="panel" style="margin-top:14px"><p class="error">${esc(error.message)}</p></div>`;
  }
}

function fmt(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('fa-IR', { dateStyle: 'short', timeStyle: 'short' });
}

const settingText = {
  alerts_active_from: ['شروع فعال‌سازی هشدارها', 'فقط هشدارهای بعد از این لحظه بررسی و ارسال می‌شوند'],
  alerts_enabled: ['فعال بودن هشدارها', 'true یا false؛ همراه با تاریخ شروع توسط ابزار خط فرمان تنظیم می‌شود'],
  backup_interval_minutes: ['فاصله پشتیبان‌گیری (دقیقه)', '۱۴۴۰ یعنی روزی یک‌بار'],
  backup_location: ['محل پشتیبان', 'پوشه یا اشتراک شبکه برای نگهداری نسخه‌های پشتیبان'],
  backup_retention_count: ['تعداد نسخه‌های نگهداری‌شده', 'نسخه‌های قدیمی‌تر از این تعداد حذف می‌شوند'],
  daily_digest_time: ['ساعت خلاصه روزانه', 'به وقت محلی و به شکل HH:MM'],
  historical_archive_root: ['ریشه آرشیو تاریخی', 'پوشه‌ای که ورودگر تاریخی با زیرپوشه سال/ماه می‌خواند'],
  historical_import_control: ['کنترل ورود تاریخی', 'run | pause | stop؛ بین فایل‌ها خوانده می‌شود'],
  keyword_check_interval_minutes: ['فاصله بررسی کلیدواژه‌ها (دقیقه)', 'هر چند دقیقه گزارش‌های تازه بررسی شوند'],
  live_import_interval_minutes: ['فاصله بررسی ایمیل (دقیقه)', 'هر چند دقیقه صندوق پستی بررسی شود'],
  live_import_since: ['شروع ورود زنده', 'تاریخ ISO؛ ایمیل‌های قدیمی‌تر خوانده نمی‌شوند (خالی = همه)'],
  missing_report_grace_minutes: ['مهلت تأخیر گزارش (دقیقه)', 'تا این مدت تأخیر، اخطار «گزارش نرسیده» ارسال نمی‌شود'],
  notification_email: ['ایمیل دریافت هشدارها', 'نشانی که هشدارها به آن فرستاده می‌شود'],
  outlook_folder: ['پوشه صندوق پستی', 'پوشه‌ای که ورودگر زنده می‌خواند'],
  report_ui_base_url: ['نشانی داشبورد', 'اختیاری؛ در انتهای ایمیل هشدار به‌عنوان پیوند می‌آید'],
  theme: ['پوسته', 'light | dark | system'],
  timezone: ['منطقه زمانی', 'نام IANA مانند Asia/Tehran؛ خالی = منطقه زمانی این رایانه'],
};

const severityLabel = (value) => ({ critical: 'بحرانی', warning: 'اخطار', info: 'اطلاع' }[value] ?? value);
const statusLabel = (value) => ({ new: 'رسیدگی‌نشده', sent: 'ارسال‌شده', acknowledged: 'تأییدشده' }[value] ?? value);
const matchLabel = (value) => ({ word: 'واژه', phrase: 'عبارت', regex: 'عبارت منظم' }[value] ?? value);
const channelLabel = (value) => ({ email: 'ایمیل', teams: 'تیمز', both: 'هر دو' }[value] ?? value);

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
