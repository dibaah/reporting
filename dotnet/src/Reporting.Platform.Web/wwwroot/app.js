// Vanilla shell on purpose: no build step, no node_modules, nothing to compile on the server.
// Two languages live in one dictionary; the markup is built from it, never from literals.

const dict = {
  fa: {
    appTitle: 'داشبورد گزارش‌ها',
    brand: 'داشبورد گزارش‌ها',
    brandTag: 'پلتفرم پلاگین',
    themeToggle: 'تغییر تم',
    logout: 'خروج',
    langSwitch: 'English',
    langSwitchTitle: 'تغییر زبان به انگلیسی',

    loading: 'در حال بارگذاری…',
    saveFailed: 'ثبت نشد: {message}',
    unauthenticated: 'نشست شما بسته شد؛ دوباره وارد شوید.',

    loginTitle: 'ورود',
    loginProviderFallback: 'ورود به داشبورد',
    userName: 'نام کاربری',
    password: 'رمز عبور',
    signIn: 'ورود',
    badCredentials: 'نام کاربری یا رمز عبور درست نیست.',
    networkError: 'ارتباط با سرور برقرار نشد.',

    homeTitle: 'خانه',
    homeSubtitle: 'خلاصه وضعیت از دل پلاگین‌های فعال',
    noCards: 'هیچ کارتی برای نمایش نیست.',

    searchTitle: 'جست‌وجوی گزارش',
    searchSubtitle: 'متن کامل یا تطبیق جزئی، روی همان تابع جست‌وجوی پایگاه داده',
    phrase: 'عبارت',
    phrasePlaceholder: 'مثلاً K-101 یا فشار',
    from: 'از تاریخ',
    to: 'تا تاریخ',
    equipment: 'تجهیز',
    mode: 'حالت',
    modeFulltext: 'متن کامل',
    modePartial: 'تطبیق جزئی',
    searchButton: 'جست‌وجو',
    searchIdle: 'نتیجه‌ای هنوز گرفته نشده است.',
    searching: 'در حال جست‌وجو…',
    nothingFound: 'چیزی پیدا نشد.',
    resultsCount: '{count} نتیجه',
    moreResults: ' (نتایج بیشتری وجود دارد)',

    reportsTitle: 'فهرست گزارش‌ها',
    reportsSubtitle: 'یک ردیف برای هر گزارش؛ برای دیدن خطوط، روی ردیف بزنید',
    show: 'نمایش',
    noneForFilter: 'گزارشی با این فیلتر نیست.',
    reportsCount: '{count} گزارش',
    moreAvailable: ' (بیشتر موجود است)',

    reportDetailTitle: 'گزارش {date} — {type} {shift}',
    fileLabel: 'فایل: {file}',
    docLabel: 'سند: {doc}',

    alertsTitle: 'هشدارها',
    alertsSubtitle: 'هر هشدار متن اصلی گزارش را نشان می‌دهد؛ تأیید با یادداشت ثبت می‌شود',
    status: 'وضعیت',
    severity: 'شدت',
    alertsCount: 'نمایش {count} از {total}',
    noneAlerts: 'هشداری با این فیلتر نیست.',
    notePlaceholder: 'یادداشت',
    acknowledge: 'تأیید',
    noAckPermission: 'بدون مجوز تأیید',
    sourceReport: 'گزارش {id}',

    keywordsTitle: 'کلیدواژه‌ها',
    keywordsSubtitle: 'قاعده‌های هشدار؛ هر کلیدواژه یک بار ساخته می‌شود و ویرایش، همان ردیف را تغییر می‌دهد',
    keyword: 'کلیدواژه',
    keywordPlaceholder: 'مثلاً gas leak',
    matchType: 'نوع تطبیق',
    channel: 'کانال',
    save: 'ذخیره',
    keywordSaved: 'ثبت شد.',
    keywordUpdated: 'ردیف موجود به‌روزرسانی شد.',
    noKeywords: 'هیچ کلیدواژه‌ای ثبت نشده است.',
    activate: 'فعال کن',
    deactivate: 'غیرفعال کن',

    failedTitle: 'فایل‌های ناموفق',
    failedSubtitle: 'هیچ فایلی دور ریخته نمی‌شود؛ دلیل ناموفق بودن و امکان بستن ردیف',
    view: 'نمایش',
    onlyOpen: 'فقط باز',
    refresh: 'به‌روزرسانی',
    noFailed: 'فایل ناموفقی نیست.',
    resolve: 'بستن',

    settingsTitle: 'تنظیمات گزارش',
    settingsSubtitle: 'همان کلیدهایی که کارگرهای پایتون می‌خوانند؛ فقط مقدار تغییر می‌کند',
    saveChanges: 'ذخیره تغییرات',
    noChange: 'تغییری نبود.',
    saved: 'ذخیره شد.',
    recentJobs: 'اجراهای اخیر کارگرها',
    noJobs: 'کاری ثبت نشده است.',

    unavailableTitle: 'در دسترس نیست',
    unavailableNote: 'این مسیر وجود ندارد یا برای نقش شما فعال نیست.',
    notAllowed: 'این صفحه برای نقش شما فعال نیست. مجوز لازم را از مدیر سامانه بخواهید.',
    emptyTable: '—',

    colDate: 'تاریخ',
    colType: 'نوع',
    colLine: 'خط',
    colSection: 'بخش',
    colText: 'متن',
    colShift: 'شیفت',
    colDoc: 'شماره سند',
    colLines: 'خطوط',
    colFile: 'فایل',
    colItem: 'مورد',
    colValue: 'مقدار',
    colNo: '#',
    colTime: 'زمان',
    colKeyword: 'کلیدواژه',
    colSeverity: 'شدت',
    colStatus: 'وضعیت',
    colNote: 'یادداشت',
    colMatch: 'تطبیق',
    colChannel: 'کانال',
    colState: 'وضعیت',
    colReason: 'دلیل',
    colDetail: 'توضیح',
    colAttempts: 'تلاش',
    colJobType: 'نوع',
    colJobStatus: 'وضعیت',
    colStarted: 'شروع',
    colFinished: 'پایان',
    colError: 'خطا',

    all: 'همه',
    shiftDay: 'روز',
    shiftNight: 'شب',
    statusNew: 'رسیدگی‌نشده',
    statusSent: 'ارسال‌شده',
    statusAcknowledged: 'تأییدشده',
    sevCritical: 'بحرانی',
    sevWarning: 'اخطار',
    sevInfo: 'اطلاع',
    matchWord: 'واژه',
    matchPhrase: 'عبارت',
    matchRegex: 'عبارت منظم',
    channelEmail: 'ایمیل',
    channelTeams: 'تیمز',
    channelBoth: 'هر دو',
    active: 'فعال',
    inactive: 'غیرفعال',
    open: 'باز',
    closed: 'بسته',

    error: {
      credentials_required: 'نام کاربری و رمز عبور لازم است.',
      date_range_invalid: 'تاریخ شروع بعد از تاریخ پایان است.',
      invalid_status: 'وضعیت انتخاب‌شده معتبر نیست.',
      report_not_found: 'گزارش پیدا نشد.',
      alert_not_found: 'هشدار پیدا نشد.',
      keyword_not_found: 'قاعده پیدا نشد.',
      failed_not_found: 'ردیف پیدا نشد.',
      keyword_too_short: 'کلیدواژه باید حداقل دو نویسه باشد.',
      keyword_too_long: 'کلیدواژه بیش از حد بلند است.',
      invalid_match_type: 'نوع تطبیق باید واژه، عبارت یا عبارت منظم باشد.',
      invalid_severity: 'شدت باید بحرانی، اخطار یا اطلاع باشد.',
      invalid_channel: 'کانال باید ایمیل، تیمز یا هر دو باشد.',
      invalid_regex: 'عبارت منظم معتبر نیست.',
      empty_payload: 'هیچ مقداری ارسال نشد.',
      invalid_integer: '{field} باید عددی بزرگ‌تر از صفر باشد.',
      invalid_digest_time: 'ساعت خلاصه روزانه باید به شکل HH:MM باشد.',
      invalid_theme: 'پوسته باید light، dark یا system باشد.',
      unknown_settings: 'کلید ناشناخته فرستاده شد.',
      plugin_not_found: 'پلاگین پیدا نشد.',
      feature_not_supported: 'این قابلیت پشتیبانی نمی‌شود.',
      database_unavailable: 'پایگاه داده در دسترس نیست.',
      unknown: 'خطای ناشناخته.',
    },

    settingText: {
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
    },
  },

  en: {
    appTitle: 'Report Dashboard',
    brand: 'Report Dashboard',
    brandTag: 'plugin platform',
    themeToggle: 'Toggle theme',
    logout: 'Sign out',
    langSwitch: 'فارسی',
    langSwitchTitle: 'Switch the interface to Persian',

    loading: 'Loading…',
    saveFailed: 'Not saved: {message}',
    unauthenticated: 'Your session ended; sign in again.',

    loginTitle: 'Sign in',
    loginProviderFallback: 'Sign in to the dashboard',
    userName: 'User name',
    password: 'Password',
    signIn: 'Sign in',
    badCredentials: 'Wrong user name or password.',
    networkError: 'Could not reach the server.',

    homeTitle: 'Home',
    homeSubtitle: 'A summary drawn from the enabled plugins',
    noCards: 'No cards to show.',

    searchTitle: 'Search reports',
    searchSubtitle: 'Full text or partial match, on the database search function itself',
    phrase: 'Text',
    phrasePlaceholder: 'e.g. K-101 or pressure',
    from: 'From',
    to: 'To',
    equipment: 'Equipment',
    mode: 'Mode',
    modeFulltext: 'Full text',
    modePartial: 'Partial match',
    searchButton: 'Search',
    searchIdle: 'No search has run yet.',
    searching: 'Searching…',
    nothingFound: 'Nothing found.',
    resultsCount: '{count} results',
    moreResults: ' (more available)',

    reportsTitle: 'Report list',
    reportsSubtitle: 'One row per report; click a row to see its lines',
    show: 'Show',
    noneForFilter: 'No report matches this filter.',
    reportsCount: '{count} reports',
    moreAvailable: ' (more available)',

    reportDetailTitle: 'Report {date} — {type} {shift}',
    fileLabel: 'File: {file}',
    docLabel: 'Document: {doc}',

    alertsTitle: 'Alerts',
    alertsSubtitle: 'Each alert shows the report line that matched; acknowledging records a note',
    status: 'Status',
    severity: 'Severity',
    alertsCount: 'Showing {count} of {total}',
    noneAlerts: 'No alert matches this filter.',
    notePlaceholder: 'Note',
    acknowledge: 'Acknowledge',
    noAckPermission: 'No permission to acknowledge',
    sourceReport: 'Report {id}',

    keywordsTitle: 'Keywords',
    keywordsSubtitle: 'Alert rules; a keyword is created once and editing updates that same row',
    keyword: 'Keyword',
    keywordPlaceholder: 'e.g. gas leak',
    matchType: 'Match type',
    channel: 'Channel',
    save: 'Save',
    keywordSaved: 'Saved.',
    keywordUpdated: 'The existing row was updated.',
    noKeywords: 'No keyword yet.',
    activate: 'Activate',
    deactivate: 'Deactivate',

    failedTitle: 'Failed files',
    failedSubtitle: 'Nothing is thrown away; why it failed and a way to close the row',
    view: 'View',
    onlyOpen: 'Open only',
    refresh: 'Refresh',
    noFailed: 'No failed file.',
    resolve: 'Close',

    settingsTitle: 'Report settings',
    settingsSubtitle: 'The same keys the Python workers read; only the value changes',
    saveChanges: 'Save changes',
    noChange: 'Nothing changed.',
    saved: 'Saved.',
    recentJobs: 'Recent worker runs',
    noJobs: 'No run recorded.',

    unavailableTitle: 'Not available',
    unavailableNote: 'This route does not exist or is not enabled for your role.',
    notAllowed: 'This page is not enabled for your role. Ask an administrator for the permission.',
    emptyTable: '—',

    colDate: 'Date',
    colType: 'Type',
    colLine: 'Line',
    colSection: 'Section',
    colText: 'Text',
    colShift: 'Shift',
    colDoc: 'Document',
    colLines: 'Lines',
    colFile: 'File',
    colItem: 'Item',
    colValue: 'Value',
    colNo: '#',
    colTime: 'Time',
    colKeyword: 'Keyword',
    colSeverity: 'Severity',
    colStatus: 'Status',
    colNote: 'Note',
    colMatch: 'Match',
    colChannel: 'Channel',
    colState: 'State',
    colReason: 'Reason',
    colDetail: 'Detail',
    colAttempts: 'Attempts',
    colJobType: 'Type',
    colJobStatus: 'Status',
    colStarted: 'Started',
    colFinished: 'Finished',
    colError: 'Error',

    all: 'All',
    shiftDay: 'Day',
    shiftNight: 'Night',
    statusNew: 'New',
    statusSent: 'Sent',
    statusAcknowledged: 'Acknowledged',
    sevCritical: 'Critical',
    sevWarning: 'Warning',
    sevInfo: 'Info',
    matchWord: 'Word',
    matchPhrase: 'Phrase',
    matchRegex: 'Regex',
    channelEmail: 'Email',
    channelTeams: 'Teams',
    channelBoth: 'Both',
    active: 'Active',
    inactive: 'Inactive',
    open: 'Open',
    closed: 'Closed',

    error: {
      credentials_required: 'User name and password are required.',
      date_range_invalid: 'The start date is after the end date.',
      invalid_status: 'That status is not valid.',
      report_not_found: 'Report not found.',
      alert_not_found: 'Alert not found.',
      keyword_not_found: 'Rule not found.',
      failed_not_found: 'Row not found.',
      keyword_too_short: 'A keyword needs at least two characters.',
      keyword_too_long: 'The keyword is too long.',
      invalid_match_type: 'Match type must be word, phrase or regex.',
      invalid_severity: 'Severity must be critical, warning or info.',
      invalid_channel: 'Channel must be email, teams or both.',
      invalid_regex: 'That regular expression is not valid.',
      empty_payload: 'No value was sent.',
      invalid_integer: '{field} must be a number greater than zero.',
      invalid_digest_time: 'The digest time must be HH:MM.',
      invalid_theme: 'Theme must be light, dark or system.',
      unknown_settings: 'An unknown key was sent.',
      plugin_not_found: 'Plugin not found.',
      feature_not_supported: 'That feature is not supported.',
      database_unavailable: 'The database is not reachable.',
      unknown: 'Unexpected error.',
    },

    settingText: {
      alerts_active_from: ['Alerts start here', 'Only alerts after this moment are checked and sent'],
      alerts_enabled: ['Alerts enabled', 'true or false; stamped with the start moment by the command line tool'],
      backup_interval_minutes: ['Backup interval (minutes)', '1440 means once a day'],
      backup_location: ['Backup location', 'Folder or network share that keeps the backup files'],
      backup_retention_count: ['Backups kept', 'Older backups beyond this count are deleted'],
      daily_digest_time: ['Daily digest time', 'Local time as HH:MM'],
      historical_archive_root: ['Historical archive root', 'Folder the historical importer scans, with year/month subfolders'],
      historical_import_control: ['Historical import control', 'run | pause | stop; read between files'],
      keyword_check_interval_minutes: ['Keyword check interval (minutes)', 'How often new reports are scanned'],
      live_import_interval_minutes: ['Mail check interval (minutes)', 'How often the mailbox is checked'],
      live_import_since: ['Live import start', 'ISO date; older mail is ignored (empty = everything)'],
      missing_report_grace_minutes: ['Missing report grace (minutes)', 'How late a report may be before a warning is sent'],
      notification_email: ['Alert email', 'Address that receives the alerts'],
      outlook_folder: ['Mailbox folder', 'Folder the live importer reads'],
      report_ui_base_url: ['Dashboard address', 'Optional; added to alert emails as a link'],
      theme: ['Theme', 'light | dark | system'],
      timezone: ['Time zone', 'IANA name such as Asia/Tehran; empty = this computer'],
    },
  },
};

const state = {
  user: null,
  menu: [],
  route: location.pathname,
  lang: localStorage.getItem('reporting-lang') === 'fa' ? 'fa' : 'en',
};

const view = document.getElementById('view');
const sidebar = document.getElementById('sidebar');
const userBox = document.getElementById('current-user');
const logoutButton = document.getElementById('logout');
const themeButton = document.getElementById('theme-toggle');
const langButton = document.getElementById('lang-toggle');
const brandBox = document.getElementById('brand');

/** Current language pack. */
const L = () => dict[state.lang];

/** Text for a key, with {name} placeholders filled in. */
function t(key, params) {
  let text = L()[key] ?? dict.fa[key] ?? key;
  if (params) {
    for (const [name, value] of Object.entries(params)) {
      text = text.replaceAll(`{${name}}`, String(value ?? ''));
    }
  }
  return text;
}

/** Picks the field for the current language from a server object (fa is the base). */
const pick = (object, field) =>
  state.lang === 'en' ? (object[`${field}_en`] ?? object[field]) : object[field];

const esc = (value) => String(value ?? '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

/** Error text for a rejection: the server code is translated, the message is the fallback. */
function errorText(error) {
  const code = error?.code;
  let template = code ? (L().error?.[code] ?? dict.fa.error?.[code]) : null;
  if (!template) {
    return error?.message || L().error.unknown;
  }
  template = template.replaceAll('{field}', error.field ?? '');
  return template;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (response.status === 401) {
    state.user = null;
    renderLogin();
    throw new Error(t('unauthenticated'));
  }
  if (!response.ok) {
    const text = await response.text();
    let parsed = null;
    try { parsed = JSON.parse(text); } catch { /* plain text body */ }
    const error = new Error(parsed?.error || parsed?.title || parsed?.detail || text || response.statusText);
    error.code = parsed?.code;
    error.field = parsed?.field;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}

function hasPermission(name) {
  return (state.user?.permissions ?? []).includes('*') || (state.user?.permissions ?? []).includes(name);
}

/* --------------------------------------------------------------- language */

function applyLanguage() {
  const root = document.documentElement;
  root.lang = state.lang;
  root.dir = state.lang === 'fa' ? 'rtl' : 'ltr';
  document.title = t('appTitle');

  brandBox.innerHTML = `${esc(t('brand'))} <span>${esc(t('brandTag'))}</span>`;
  themeButton.textContent = t('themeToggle');
  themeButton.title = t('themeToggle');
  logoutButton.textContent = t('logout');
  langButton.textContent = t('langSwitch');
  langButton.title = t('langSwitchTitle');
}

async function setLanguage(next) {
  if (next === state.lang) return;
  state.lang = next;
  localStorage.setItem('reporting-lang', next);
  applyLanguage();
  if (state.user) {
    await loadMenu();
    await render();
  } else {
    await renderLogin();
  }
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
      <h1>${esc(t('loginTitle'))}</h1>
      <p class="subtitle">${esc(pick(methods, 'provider') || t('loginProviderFallback'))}</p>
      <div class="field"><label for="u">${esc(t('userName'))}</label><input id="u" name="u" autocomplete="username" required /></div>
      <div class="field"><label for="p">${esc(t('password'))}</label><input id="p" name="p" type="password" autocomplete="current-password" required /></div>
      <button class="primary" type="submit">${esc(t('signIn'))}</button>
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
        error.textContent = t('badCredentials');
        error.hidden = false;
        return;
      }
      state.user = await response.json();
      await boot();
    } catch {
      error.textContent = t('networkError');
      error.hidden = false;
    }
  });
}

/* ------------------------------------------------------------------ shell */

async function loadMenu() {
  const data = await api('/api/shell/menu');
  state.menu = data.groups ?? [];
  sidebar.innerHTML = state.menu.map((group) => `
    <h3>${esc(pick(group, 'group'))}</h3>
    ${group.items.map((item) => `
      <a href="${esc(item.href)}" data-href="${esc(item.href)}"
         class="${location.pathname === item.href ? 'active' : ''}">${esc(pick(item, 'title'))}</a>`).join('')}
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
    view.innerHTML = `<h1>${esc(t('homeTitle'))}</h1><p class="subtitle">${esc(t('homeSubtitle'))}</p>
      <div class="cards" id="cards"><p class="muted">${esc(t('loading'))}</p></div>`;
    try {
      const data = await api('/api/shell/cards');
      const cards = (data.cards ?? []).sort((a, b) => a.order - b.order);
      document.getElementById('cards').innerHTML = cards.length === 0
        ? `<p class="muted">${esc(t('noCards'))}</p>`
        : cards.map((card) => `
          <a class="card ${esc(card.tone)}" ${card.href ? `href="${esc(card.href)}" data-href="${esc(card.href)}"` : ''}>
            <h4>${esc(pick(card, 'title'))}</h4>
            <div class="value">${esc(pick(card, 'value'))}</div>
            ${card.hint ? `<div class="hint">${esc(pick(card, 'hint'))}</div>` : ''}
          </a>`).join('');
      view.querySelectorAll('a.card[data-href]').forEach((link) => {
        link.addEventListener('click', (event) => { event.preventDefault(); navigate(link.dataset.href); });
      });
    } catch (error) {
      document.getElementById('cards').innerHTML = `<p class="error">${esc(errorText(error))}</p>`;
    }
  },

  async 'report/search'() {
    view.innerHTML = `
      <h1>${esc(t('searchTitle'))}</h1>
      <p class="subtitle">${esc(t('searchSubtitle'))}</p>
      <form class="panel" id="search-form">
        <div class="filters">
          <div class="field"><label for="q">${esc(t('phrase'))}</label><input id="q" name="q" placeholder="${esc(t('phrasePlaceholder'))}" /></div>
          <div class="field"><label for="mode">${esc(t('mode'))}</label>
            <select id="mode"><option value="fulltext">${esc(t('modeFulltext'))}</option><option value="partial">${esc(t('modePartial'))}</option></select></div>
          <div class="field"><label for="type">${esc(t('colType'))}</label><select id="type"><option value="">${esc(t('all'))}</option></select></div>
          <div class="field"><label for="from">${esc(t('from'))}</label><input id="from" type="date" /></div>
          <div class="field"><label for="to">${esc(t('to'))}</label><input id="to" type="date" /></div>
          <div class="field"><label for="equipment">${esc(t('equipment'))}</label><input id="equipment" placeholder="K-101" /></div>
          <button class="primary" type="submit">${esc(t('searchButton'))}</button>
        </div>
      </form>
      <div class="panel" style="margin-top:14px" id="results"><p class="muted">${esc(t('searchIdle'))}</p></div>
      <div id="detail"></div>`;

    try {
      const types = await api('/api/report/types');
      const select = document.getElementById('type');
      types.forEach((type) => select.insertAdjacentHTML('beforeend', `<option value="${esc(type.name)}">${esc(type.name)}</option>`));
    } catch { /* the type filter is optional */ }

    document.getElementById('search-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const box = document.getElementById('results');
      box.innerHTML = `<p class="muted">${esc(t('searching'))}</p>`;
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
          ? `<p class="muted">${esc(t('nothingFound'))}</p>`
          : `<p class="muted">${esc(t('resultsCount', { count: hits.length }))}${page.has_more ? esc(t('moreResults')) : ''}</p>
             <table><thead><tr><th>${esc(t('colDate'))}</th><th>${esc(t('colType'))}</th><th>${esc(t('colLine'))}</th><th>${esc(t('colSection'))}</th><th>${esc(t('colText'))}</th></tr></thead>
             <tbody>${hits.map((hit) => `
               <tr class="clickable" data-report="${esc(hit.report_id)}">
                 <td>${esc(hit.report_date)}</td>
                 <td>${esc(hit.report_type)}</td>
                 <td>${esc(hit.line_no)}</td>
                 <td>${hit.section_html || ''}</td>
                 <td>${hit.text_html || ''}${hit.numeric_value !== null ? ` <span class="tag" dir="ltr">${esc(hit.numeric_value)} ${esc(hit.unit ?? '')}</span>` : ''}</td>
               </tr>`).join('')}</tbody></table>`;
        box.querySelectorAll('tr.clickable').forEach((row) => {
          row.addEventListener('click', () => showReport(row.dataset.report));
        });
      } catch (error) {
        box.innerHTML = `<p class="error">${esc(errorText(error))}</p>`;
      }
    });
  },

  async 'report/reports'() {
    view.innerHTML = `
      <h1>${esc(t('reportsTitle'))}</h1>
      <p class="subtitle">${esc(t('reportsSubtitle'))}</p>
      <form class="panel" id="reports-form">
        <div class="filters">
          <div class="field"><label for="type">${esc(t('colType'))}</label><select id="type"><option value="">${esc(t('all'))}</option></select></div>
          <div class="field"><label for="from">${esc(t('from'))}</label><input id="from" type="date" /></div>
          <div class="field"><label for="to">${esc(t('to'))}</label><input id="to" type="date" /></div>
          <button class="primary" type="submit">${esc(t('show'))}</button>
        </div>
      </form>
      <div class="panel" style="margin-top:14px" id="list"><p class="muted">${esc(t('loading'))}</p></div>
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
      box.innerHTML = `<p class="muted">${esc(t('loading'))}</p>`;
      try {
        const page = await api(`/api/report/reports?${params}`);
        const rows = page.items ?? [];
        box.innerHTML = rows.length === 0
          ? `<p class="muted">${esc(t('noneForFilter'))}</p>`
          : `<p class="muted">${esc(t('reportsCount', { count: rows.length }))}${page.has_more ? esc(t('moreAvailable')) : ''}</p>
             <table><thead><tr><th>${esc(t('colDate'))}</th><th>${esc(t('colType'))}</th><th>${esc(t('colShift'))}</th><th>${esc(t('colDoc'))}</th><th>${esc(t('colLines'))}</th><th>${esc(t('colFile'))}</th></tr></thead>
             <tbody>${rows.map((row) => `
               <tr class="clickable" data-id="${row.id}">
                 <td>${esc(row.report_date)}</td>
                 <td>${esc(row.report_type)}</td>
                 <td>${esc(shiftLabel(row.shift ?? ''))}</td>
                 <td>${esc(row.doc_no ?? '')}</td>
                 <td>${esc(row.line_count)}</td>
                 <td class="muted">${esc(row.source_file ?? '')}</td>
               </tr>`).join('')}</tbody></table>`;
        box.querySelectorAll('tr.clickable').forEach((tr) => {
          tr.addEventListener('click', () => showReport(tr.dataset.id));
        });
      } catch (error) {
        box.innerHTML = `<p class="error">${esc(errorText(error))}</p>`;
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
      <h1>${esc(t('alertsTitle'))}</h1>
      <p class="subtitle">${esc(t('alertsSubtitle'))}</p>
      <form class="panel" id="alerts-form">
        <div class="filters">
          <div class="field"><label for="status">${esc(t('status'))}</label>
            <select id="status">
              <option value="new">${esc(t('statusNew'))}</option>
              <option value="">${esc(t('all'))}</option>
              <option value="acknowledged">${esc(t('statusAcknowledged'))}</option>
              <option value="sent">${esc(t('statusSent'))}</option>
            </select></div>
          <div class="field"><label for="severity">${esc(t('severity'))}</label>
            <select id="severity"><option value="">${esc(t('all'))}</option><option value="critical">${esc(t('sevCritical'))}</option><option value="warning">${esc(t('sevWarning'))}</option><option value="info">${esc(t('sevInfo'))}</option></select></div>
          <button class="primary" type="submit">${esc(t('show'))}</button>
        </div>
      </form>
      <div class="panel" style="margin-top:14px" id="list"><p class="muted">${esc(t('loading'))}</p></div>`;

    const load = async () => {
      const params = new URLSearchParams({ limit: '100' });
      const status = document.getElementById('status').value;
      const severity = document.getElementById('severity').value;
      if (status) params.set('status', status);
      if (severity) params.set('severity', severity);

      const box = document.getElementById('list');
      box.innerHTML = `<p class="muted">${esc(t('loading'))}</p>`;
      try {
        const page = await api(`/api/report/alerts?${params}`);
        const rows = page.items ?? [];
        box.innerHTML = rows.length === 0
          ? `<p class="muted">${esc(t('noneAlerts'))}</p>`
          : `<p class="muted">${esc(t('alertsCount', { count: rows.length, total: page.total }))}</p>
             <table><thead><tr><th>${esc(t('colTime'))}</th><th>${esc(t('colKeyword'))}</th><th>${esc(t('colSeverity'))}</th><th>${esc(t('colText'))}</th><th>${esc(t('colStatus'))}</th><th>${esc(t('colNote'))}</th></tr></thead>
             <tbody>${rows.map((row) => `
               <tr>
                 <td class="muted">${esc(fmt(row.created_at))}</td>
                 <td>${esc(row.keyword)}</td>
                 <td><span class="badge ${esc(row.severity)}">${esc(severityLabel(row.severity))}</span></td>
                 <td>${esc(row.context ?? row.matched_text)}
                   ${row.report_id ? `<a href="/report/reports" data-report="${row.report_id}" class="tag">${esc(t('sourceReport', { id: row.report_id }))}</a>` : ''}</td>
                 <td>${esc(statusLabel(row.status))}</td>
                 <td>${row.status === 'acknowledged'
                       ? `<span class="muted">${esc(row.action_note ?? t('emptyTable'))}</span>`
                       : canAck
                         ? `<div class="inline-form">
                              <input placeholder="${esc(t('notePlaceholder'))}" data-note="${row.id}" />
                              <button data-ack="${row.id}" type="button">${esc(t('acknowledge'))}</button>
                            </div>`
                         : `<span class="muted">${esc(t('noAckPermission'))}</span>`}</td>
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
              alert(t('saveFailed', { message: errorText(error) }));
            }
          });
        });
      } catch (error) {
        box.innerHTML = `<p class="error">${esc(errorText(error))}</p>`;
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
      view.innerHTML = views.placeholder(t('keywordsTitle'), t('notAllowed'));
      return;
    }
    view.innerHTML = `
      <h1>${esc(t('keywordsTitle'))}</h1>
      <p class="subtitle">${esc(t('keywordsSubtitle'))}</p>
      <form class="panel" id="keyword-form">
        <div class="filters">
          <div class="field"><label for="kw">${esc(t('keyword'))}</label><input id="kw" required placeholder="${esc(t('keywordPlaceholder'))}" /></div>
          <div class="field"><label for="mt">${esc(t('matchType'))}</label>
            <select id="mt"><option value="word">${esc(t('matchWord'))}</option><option value="phrase">${esc(t('matchPhrase'))}</option><option value="regex">${esc(t('matchRegex'))}</option></select></div>
          <div class="field"><label for="sev">${esc(t('severity'))}</label>
            <select id="sev"><option value="critical">${esc(t('sevCritical'))}</option><option value="warning" selected>${esc(t('sevWarning'))}</option><option value="info">${esc(t('sevInfo'))}</option></select></div>
          <div class="field"><label for="ch">${esc(t('channel'))}</label>
            <select id="ch"><option value="email">${esc(t('channelEmail'))}</option><option value="teams">${esc(t('channelTeams'))}</option><option value="both">${esc(t('channelBoth'))}</option></select></div>
          <button class="primary" type="submit">${esc(t('save'))}</button>
        </div>
        <p class="error" id="kw-error" hidden></p>
      </form>
      <div class="panel" style="margin-top:14px" id="list"><p class="muted">${esc(t('loading'))}</p></div>`;

    const load = async () => {
      const box = document.getElementById('list');
      try {
        const rows = await api('/api/report/keywords');
        box.innerHTML = rows.length === 0
          ? `<p class="muted">${esc(t('noKeywords'))}</p>`
          : `<table><thead><tr><th>${esc(t('colKeyword'))}</th><th>${esc(t('colMatch'))}</th><th>${esc(t('colSeverity'))}</th><th>${esc(t('colChannel'))}</th><th>${esc(t('colState'))}</th><th></th></tr></thead>
             <tbody>${rows.map((row) => `
               <tr>
                 <td>${esc(row.keyword)}</td>
                 <td>${esc(matchLabel(row.match_type))}</td>
                 <td><span class="badge ${esc(row.severity)}">${esc(severityLabel(row.severity))}</span></td>
                 <td>${esc(channelLabel(row.channel))}</td>
                 <td>${row.is_active ? `<span class="badge success">${esc(t('active'))}</span>` : `<span class="badge off">${esc(t('inactive'))}</span>`}</td>
                 <td><button type="button" data-toggle="${row.id}" data-active="${row.is_active}">
                   ${row.is_active ? esc(t('deactivate')) : esc(t('activate'))}</button></td>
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
              alert(t('saveFailed', { message: errorText(error) }));
            }
          });
        });
      } catch (error) {
        box.innerHTML = `<p class="error">${esc(errorText(error))}</p>`;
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
        error.textContent = result.created ? t('keywordSaved') : t('keywordUpdated');
        error.className = 'muted';
        error.hidden = false;
        await load();
      } catch (err) {
        error.className = 'error';
        error.textContent = errorText(err);
        error.hidden = false;
      }
    });

    await load();
  },

  async 'report/failed'() {
    if (!hasPermission('report.failed')) {
      view.innerHTML = views.placeholder(t('failedTitle'), t('notAllowed'));
      return;
    }
    view.innerHTML = `
      <h1>${esc(t('failedTitle'))}</h1>
      <p class="subtitle">${esc(t('failedSubtitle'))}</p>
      <form class="panel" id="failed-form">
        <div class="filters">
          <div class="field"><label for="only-open">${esc(t('view'))}</label>
            <select id="only-open"><option value="open">${esc(t('onlyOpen'))}</option><option value="all">${esc(t('all'))}</option></select></div>
          <button class="primary" type="submit">${esc(t('refresh'))}</button>
        </div>
      </form>
      <div class="panel" style="margin-top:14px" id="list"><p class="muted">${esc(t('loading'))}</p></div>`;

    const load = async () => {
      const box = document.getElementById('list');
      const onlyOpen = document.getElementById('only-open').value === 'open';
      box.innerHTML = `<p class="muted">${esc(t('loading'))}</p>`;
      try {
        const rows = await api(`/api/report/failed${onlyOpen ? '?resolved=false' : ''}`);
        box.innerHTML = rows.length === 0
          ? `<p class="muted">${esc(t('noFailed'))}</p>`
          : `<table><thead><tr><th>${esc(t('colFile'))}</th><th>${esc(t('colReason'))}</th><th>${esc(t('colDetail'))}</th><th>${esc(t('colAttempts'))}</th><th>${esc(t('colStatus'))}</th><th></th></tr></thead>
             <tbody>${rows.map((row) => `
               <tr>
                 <td>${esc(row.file_name)}</td>
                 <td><span class="tag">${esc(row.reason)}</span></td>
                 <td class="muted">${esc(row.error_detail ?? '')}</td>
                 <td>${esc(row.retry_count)}</td>
                 <td>${row.resolved ? `<span class="badge success">${esc(t('closed'))}</span>` : `<span class="badge warning">${esc(t('open'))}</span>`}</td>
                 <td>${row.resolved ? '' : `<button type="button" data-resolve="${row.id}">${esc(t('resolve'))}</button>`}</td>
               </tr>`).join('')}</tbody></table>`;
        box.querySelectorAll('button[data-resolve]').forEach((button) => {
          button.addEventListener('click', async () => {
            button.disabled = true;
            try {
              await api(`/api/report/failed/${button.dataset.resolve}/resolve`, { method: 'POST' });
              await load();
            } catch (error) {
              button.disabled = false;
              alert(t('saveFailed', { message: errorText(error) }));
            }
          });
        });
      } catch (error) {
        box.innerHTML = `<p class="error">${esc(errorText(error))}</p>`;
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
      view.innerHTML = views.placeholder(t('settingsTitle'), t('notAllowed'));
      return;
    }
    view.innerHTML = `
      <h1>${esc(t('settingsTitle'))}</h1>
      <p class="subtitle">${esc(t('settingsSubtitle'))}</p>
      <form class="panel" id="settings-form">
        <div id="settings"><p class="muted">${esc(t('loading'))}</p></div>
        <div style="margin-top:14px; display:flex; gap:10px; align-items:center">
          <button class="primary" type="submit">${esc(t('saveChanges'))}</button>
          <span class="muted" id="settings-status"></span>
        </div>
      </form>
      <div class="panel" style="margin-top:14px">
        <h1 style="font-size:15px">${esc(t('recentJobs'))}</h1>
        <div id="jobs"><p class="muted">${esc(t('loading'))}</p></div>
      </div>`;

    let original = {};
    try {
      const rows = await api('/api/report/settings');
      original = Object.fromEntries(rows.map((row) => [row.key, row.value]));
      document.getElementById('settings').innerHTML = rows.map((row) => {
        const text = L().settingText[row.key];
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
      document.getElementById('settings').innerHTML = `<p class="error">${esc(errorText(error))}</p>`;
    }

    try {
      const jobs = await api('/api/report/jobs?limit=10');
      document.getElementById('jobs').innerHTML = jobs.length === 0
        ? `<p class="muted">${esc(t('noJobs'))}</p>`
        : `<table><thead><tr><th>${esc(t('colJobType'))}</th><th>${esc(t('colJobStatus'))}</th><th>${esc(t('colStarted'))}</th><th>${esc(t('colFinished'))}</th><th>${esc(t('colError'))}</th></tr></thead>
           <tbody>${jobs.map((job) => `<tr>
             <td>${esc(job.job_type)}</td>
             <td><span class="badge ${job.status === 'success' ? 'success' : job.status === 'failed' ? 'critical' : 'info'}">${esc(job.status)}</span></td>
             <td class="muted">${esc(fmt(job.started_at))}</td>
             <td class="muted">${esc(fmt(job.finished_at))}</td>
             <td class="muted">${esc(job.error ?? '')}</td>
           </tr>`).join('')}</tbody></table>`;
    } catch (error) {
      document.getElementById('jobs').innerHTML = `<p class="error">${esc(errorText(error))}</p>`;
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
        status.textContent = t('noChange');
        return;
      }

      try {
        await api('/api/report/settings', { method: 'POST', body: JSON.stringify({ values }) });
        original = { ...original, ...values };
        status.className = 'muted';
        status.textContent = t('saved');
      } catch (error) {
        status.className = 'error';
        status.textContent = errorText(error);
      }
    });
  },

  placeholder(title, note) {
    return `<h1>${esc(title)}</h1><p class="subtitle">${esc(note)}</p>
      <div class="panel"><p class="muted">${esc(t('notAllowed'))}</p></div>`;
  },
};

async function showReport(id) {
  const box = document.getElementById('detail');
  box.innerHTML = `<div class="panel" style="margin-top:14px"><p class="muted">${esc(t('loading'))}</p></div>`;
  try {
    const report = await api(`/api/report/reports/${id}`);
    box.innerHTML = `
      <div class="panel" style="margin-top:14px">
        <h1 style="font-size:16px">${esc(t('reportDetailTitle', {
          date: report.report_date,
          type: report.report_type,
          shift: shiftLabel(report.shift ?? ''),
        }))}</h1>
        <p class="subtitle">${esc(t('fileLabel', { file: report.source_file ?? '' }))}${report.header?.doc_no ? ` | ${esc(t('docLabel', { doc: report.header.doc_no }))}` : ''}</p>
        <table><thead><tr><th>${esc(t('colNo'))}</th><th>${esc(t('colSection'))}</th><th>${esc(t('colItem'))}</th><th>${esc(t('colText'))}</th><th>${esc(t('colValue'))}</th></tr></thead>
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
    box.innerHTML = `<div class="panel" style="margin-top:14px"><p class="error">${esc(errorText(error))}</p></div>`;
  }
}

function fmt(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(state.lang === 'fa' ? 'fa-IR' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' });
}

const severityLabel = (value) => ({
  critical: t('sevCritical'), warning: t('sevWarning'), info: t('sevInfo'),
}[value] ?? value);
const statusLabel = (value) => ({
  new: t('statusNew'), sent: t('statusSent'), acknowledged: t('statusAcknowledged'),
}[value] ?? value);
const matchLabel = (value) => ({
  word: t('matchWord'), phrase: t('matchPhrase'), regex: t('matchRegex'),
}[value] ?? value);
const shiftLabel = (value) => ({
  day: t('shiftDay'), night: t('shiftNight'),
}[String(value).toLowerCase()] ?? value);
const channelLabel = (value) => ({
  email: t('channelEmail'), teams: t('channelTeams'), both: t('channelBoth'),
}[value] ?? value);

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

  view.innerHTML = views.placeholder(t('unavailableTitle'), t('unavailableNote'));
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
  userBox.textContent = pick(state.user, 'display_name') || state.user.user_name || '';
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

langButton.addEventListener('click', () => setLanguage(state.lang === 'fa' ? 'en' : 'fa'));

document.documentElement.dataset.theme = localStorage.getItem('reporting-theme') ?? 'light';
applyLanguage();
window.addEventListener('popstate', render);
boot();
