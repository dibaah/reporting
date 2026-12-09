# داشبورد گزارش‌ها — میزبان دات‌نت (فازهای ۷ تا ۹)

میزبان (host) با قرارداد پلاگین، پلاگین گزارش با صفحه‌های کامل، و ابزارهای استقرار
روی ویندوز. معماری همان «یک میزبان + چند پلاگین» است و پلاگین گزارش بدون بازنویسی
میزبان روی آن می‌نشیند.

## چه چیزی در این فاز ساخته شد

| پروژه | نقش |
| --- | --- |
| `Reporting.Platform.Abstractions` | قرارداد پلاگین: `IDashboardPlugin`، آیتم منو، کارت خانه، تعریف مجوز، کلیدهای قابلیت |
| `Reporting.Platform.Core` | رجیستری پلاگین، ذخیره وضعیت و کلیدهای قابلیت، احراز هویت از طریق `IIdentityProvider`، ساخت claim از نقش‌ها |
| `Reporting.Platform.Web` | میزبان: ورود با کوکی، منوی ساخته‌شده از پلاگین‌ها، کارت‌های خانه، تم روشن/تیره، رابط دوزبانه (فارسی/انگلیسی) با چرخش RTL/LTR، پوسته SPA بدون build |
| `Reporting.Plugins.Report` | پلاگین گزارش: خواندن فقط‌خواندنی از schema گزارش روی همان تابع SQL موجود |
| `Reporting.Platform.Tests` | ۵۸ تست: فیلتر منو بر اساس مجوز، کلیدهای قابلیت، هش رمز، مصون‌سازی HTML در هایلایت، اعتبارسنجی تنظیمات و کلیدواژه، خواندن تحمل‌پذیر بدنه JSON، قالب خط لاگ ممیزی |
| `deploy/` | اسکریپت‌های ویندوز: انتشار، سرویس هاست، Taskهای کارگر، پشتیبان‌گیری و بازیابی — راهنما در `deploy/README.md` |

## اجرا

```bash
export PATH=$HOME/.dotnet:$PATH
# رمز را هش کنید و در appsettings.json جای PasswordHash بگذارید
dotnet run --project src/Reporting.Platform.Web -- --hash-password "secret"

# رشته اتصال از محیط، نه از فایل
export ConnectionStrings__Report="Host=...;Port=5432;Database=...;Username=...;Password=..."
dotnet run --project src/Reporting.Platform.Web --urls http://0.0.0.0:5080

dotnet test
```

ساخت رشته اتصال: پلاگین گزارش در شروع اجرا خطا می‌دهد اگر `ConnectionStrings:Report`
خالی باشد؛ عمدی است تا تنظیم ناقص در سکوت رد نشود.

## API

| مسیر | مجوز | توضیح |
| --- | --- | --- |
| `GET /api/auth/methods` | آزاد | روش ورود فعال (محلی یا SSO) |
| `POST /api/auth/login` | آزاد | `{ "user_name": "...", "password": "..." }` |
| `POST /api/auth/logout` | ورود | پاک کردن کوکی |
| `GET /api/auth/me` | ورود | نام، نقش‌ها و مجوزهای جاری |
| `GET /api/shell/menu` | ورود | منوی فیلترشده بر اساس پلاگین فعال، قابلیت و مجوز |
| `GET /api/shell/cards` | ورود | کارت‌های خانه از همه پلاگین‌های فعال |
| `GET /api/shell/plugins` | `platform.plugins.admin` | وضعیت پلاگین‌ها و قابلیت‌های پشتیبانی‌شده |
| `POST /api/shell/plugins/{id}/switches` | `platform.plugins.admin` | روشن/خاموش کردن پلاگین و قابلیت‌ها |
| `GET /api/report/search` | `report.search` | همان پارامترهای تابع `report.search_report_lines` |
| `GET /api/report/stats` | `report.view` | شمارش گزارش‌ها، بازه تاریخ، فایل‌های ناموفق |
| `GET /api/report/types` | `report.view` | انواع گزارش فعال |
| `GET /api/report/reports/{id}` | `report.view` | سرصفحه و خطوط یک گزارش |
| `GET /api/health` | آزاد | پاسخ سلامت سرویس بدون تماس با پایگاه داده |
| `GET /api/report/reports` | `report.view` | فهرست صفحه‌بندی‌شده گزارش‌ها با فیلتر نوع و تاریخ |
| `GET /api/report/jobs` | `report.view` | آخرین اجراهای کارگرها |
| `GET /api/report/alerts` | `report.alerts` | فهرست هشدارها با فیلتر وضعیت و شدت |
| `POST /api/report/alerts/{id}/acknowledge` | `report.alerts.ack` | تأیید با یادداشت، تکرارپذیر |
| `GET/POST /api/report/keywords` | `report.keywords` | خواندن و ذخیره قاعده کلیدواژه (افزودن یا به‌روزرسانی همان ردیف) |
| `POST /api/report/keywords/{id}/active` | `report.keywords` | فعال/غیرفعال کردن قاعده |
| `GET /api/report/failed` | `report.failed` | صف فایل‌های ناموفق |
| `POST /api/report/failed/{id}/resolve` | `report.failed` | بستن ردیف ناموفق |
| `GET/POST /api/report/settings` | `report.settings` | تنظیمات مشترک با کارگرهای پایتون؛ کلید ناشناخته و مقدار نامعتبر رد می‌شود |

پاسخ‌ها snake_case هستند تا با API پایتون موجود یک شکل داشته باشند. فیلدهای
`*_html` از سمت سرور ساخته می‌شوند و فقط `<mark>` دارند؛ متن پایگاه داده هرگز
خام به مرورگر نمی‌رود.

## افزودن پلاگین بعدی

1. یک class library بسازید که `Reporting.Platform.Abstractions` را ارجاع دهد.
2. کلاسی بنویسید که `IDashboardPlugin` را پیاده کند: شناسه، منو، مجوزها،
   `ConfigureServices`، `MapEndpoints` و `GetCardsAsync`.
3. در `Program.cs` میزبان، فقط یک خط: `IDashboardPlugin[] plugins = [new ReportPlugin(), new FcrPlugin()];`

هیچ جای دیگری از میزبان نام پلاگین را نمی‌شناسد؛ منو، مجوزها و کارت‌ها از خود
پلاگین می‌آیند. `FcrPlugin` که در فاز ۱۲ اضافه می‌شود همین مسیر را طی می‌کند و
می‌تواند با `POST /api/shell/plugins/fcr/switches` قابلیت `Workflow` را روشن کند
بدون تغییر در کد پلاگین گزارش.

## زبان رابط (فارسی و انگلیسی)

رابط هر صفحه در دو زبان است و دکمه `فارسی / English` در نوار بالا آن را عوض می‌کند:

- انتخاب زبان در `localStorage` با کلید `reporting-lang` ذخیره می‌شود؛ پیش‌فرض انگلیسی است.
- با تغییر زبان، `<html lang>` و `<html dir>` هم عوض می‌شوند (`fa` → `rtl`، `en` → `ltr`)
  و کل CSS با ویژگی‌های منطقی (`margin-inline-start`, `text-align: start`) نوشته شده
  تا چیدمان در هر دو جهت درست بماند. اعداد و مقادیر فنی همیشه `dir="ltr"` می‌مانند.
- همه متن‌های رابط در `wwwroot/app.js` در دو بسته `fa` و `en` هستند. متن داده
  (متن گزارش، نام فایل، کلید تنظیمات) ترجمه نمی‌شود؛ فقط برچسب‌ها.
- پلاگین‌ها برچسب انگلیسی را خودشان می‌دهند: `IDashboardPlugin.DisplayNameEn`،
  `MenuItem.TitleEn` و `GroupEn`، `SummaryCard.TitleEn` و `ValueEn` و `HintEn`،
  `PermissionDefinition.TitleEn` و `GroupEn`. API این‌ها را به‌صورت `title_en`،
  `group_en`، `value_en`، `hint_en` و `display_name_en` برمی‌گرداند.
- نام نمایشی کاربر و روش ورود هم دو زبانه‌اند: در `Auth:Users` فیلد اختیاری
  `DisplayNameEn` را بگذارید، و `/api/auth/methods` مقدار `provider_en` را می‌دهد.
- خطاها فقط متن نیستند: بدنه پاسخ `{ "code": "...", "field": "...", "error": "..." }`
  است. `code` پایدار است و رابط با آن پیام را به زبان جاری ترجمه می‌کند؛ `error`
  متن فارسی برای مصرف‌کننده‌های دیگر (کارگرها، curl) است.

## تصمیم‌های فنی این فاز

- **Npgsql خام به‌جای EF Core.** schema مال پایتون و Alembic است؛ دات‌نت فقط
  می‌خواند. نگاشت دستی روی همان تابع SQL، هم ساده‌تر است هم دو نسخه منطق جست‌وجو
  نمی‌سازد.
- **احراز هویت پشت `IIdentityProvider`.** اکنون `LocalIdentityProvider` (کاربران
  در تنظیمات، رمز PBKDF2) فعال است. برای Windows/AD یا Entra فقط یک پیاده‌سازی
  دیگر از همین رابط لازم است؛ پلاگین‌ها دست نمی‌خورند.
- **وضعیت پلاگین در فایل JSON.** تا فاز ۱۰ که جدول `platform.plugin_states`
  ساخته شود، `IPluginStateStore` با فایل کار می‌کند. فقط پیاده‌سازی عوض می‌شود.
- **پوسته بدون build.** بدون npm و بدون مرحله کامپایل روی سرور؛ همان قانون
  «بدون Docker، سرور داخلی».

## وضعیت صفحه‌ها (فاز ۸)

| مسیر | چه می‌کند |
| --- | --- |
| `/` | کارت‌های خانه از پلاگین فعال |
| `/report/search` | جست‌وجوی متن کامل و تطبیق جزئی؛ کلیک روی نتیجه، خطوط گزارش را باز می‌کند |
| `/report/reports` | فهرست با فیلتر نوع و تاریخ؛ هر ردیف نمای خط‌به‌خط گزارش |
| `/report/alerts` | فیلتر وضعیت و شدت، تأیید با یادداشت، رفتن به گزارش مبدأ |
| `/report/keywords` | افزودن/به‌روزرسانی قاعده، فعال و غیرفعال کردن |
| `/report/failed` | صف فایل‌های ناموفق و بستن ردیف |
| `/report/settings` | همان کلیدهایی که کارگرهای پایتون می‌خوانند، با اعتبارسنجی سمت سرور |

مجوزها اعمال می‌شوند: نقش `operator` صفحه تنظیمات را نمی‌بیند و تأیید هشدار را
نمی‌تواند انجام دهد (`report.alerts.ack` جدا از `report.alerts` است).

## کارهای باقی‌مانده

- CSRF برای درخواست‌های تغییردهنده و محدودیت تلاش ورود اضافه نشده است.
- تصمیم هویت هنوز باز است: `LocalIdentityProvider` فعال است و برای Windows/AD یا
  Entra فقط یک پیاده‌سازی دیگر از `IIdentityProvider` لازم است.
- `dashboard_ui/` و `search_engine/web/` همچنان نمونه اولیه‌اند؛ تصمیم درباره
  سرنوشتشان همان تصمیم شماره ۶ سند اصلی است.
- اسکریپت‌های `deploy/` روی ویندوز اجرا نشده‌اند؛ منطق پشتیبان/بازیابی روی
  PostgreSQL 18 لینوکس آزموده شد، بخش سرویس و Task فقط از نظر نگارشی.
