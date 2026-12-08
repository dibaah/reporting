# استقرار، پشتیبان‌گیری و بازیابی — Reporting Platform

این پوشه کارهای فاز ۹ را انجام می‌دهد: میزبانی هاست دات‌نت به‌عنوان سرویس ویندوز،
اجرای کارگرهای پایتون به‌عنوان Task زمان‌بندی‌شده، لاگ فایل، و پشتیبان‌گیری/بازیابی
پایگاه داده. هیچ‌کدام از اسکریپت‌ها داخل ریپو چیزی ذخیره نمی‌کند؛ همه چیز در مسیر
نصب (`C:\Apps\Reporting\...`) می‌نشیند.

> پیش‌نیاز: Windows Server 2019 یا بالاتر، .NET 10 Hosting Bundle (یا SDK روی سرور ساخت)،
> PostgreSQL 16+ با ابزارهای کلاینت (`pg_dump`, `pg_restore`, `psql`)، Python 3.12.
> اسکریپت‌ها را از پنجره PowerShell با دسترسی Administrator اجرا کنید.

## ۱. فایل‌ها

| فایل | کار |
|------|-----|
| `publish-host.ps1` | `dotnet publish` نسخه Release در مسیر نصب؛ ساخت `appsettings.Production.json` اگر نبود |
| `install-host-service.ps1` | ساخت/به‌روزرسانی سرویس ویندوز، تنظیم متغیرهای محیطی، دسترسی پوشه‌ها، شروع سرویس |
| `install-worker-tasks.ps1` | ثبت Taskهای «ورودگر زنده»، «سرویس هشدار» و «پشتیبان شبانه» |
| `backup-report-db.ps1` | `pg_dump` فشرده + بررسی سالم بودن فایل + چرخش نسخه‌های قدیمی |
| `restore-report-db.ps1` | بازیابی در یک پایگاه داده هدف، با تأیید برای پایگاه داده زنده |

## ۲. نصب اولیه

```powershell
# ۰) یک‌بار: پایگاه داده و محیط پایتون
.\deploy\create_database.ps1
.\deploy\setup.ps1

# ۱) انتشار هاست
cd dotnet\deploy
.\publish-host.ps1

# ۲) پر کردن تنظیمات تولید (یک‌بار)
notepad C:\Apps\Reporting\host\appsettings.Production.json
#   - ConnectionStrings:Report  → کاربر report_app، نه report_owner
#   - Auth:Users                → هش‌ها را با دستور زیر بسازید
#     dotnet run --project src\Reporting.Platform.Web -- --hash-password "رمز"
#   - Platform:FileLog          → true (پیش‌فرض) تا لاگ در logs\host-YYYYMMDD.log نوشته شود

# ۳) سرویس هاست
.\install-host-service.ps1 -Port 8080

# ۴) کارگرها و پشتیبان شبانه
.\install-worker-tasks.ps1
```

بعد از نصب، این دو آدرس باید جواب بدهند:

```powershell
Invoke-RestMethod http://localhost:8080/api/health
Start-Process http://localhost:8080
```

`/api/health` هیچ کاری با پایگاه داده ندارد؛ پس اگر سایت بالا باشد ولی داده نیاید،
مشکل از اتصال پایگاه داده است، نه از سرویس.

## ۳. حساب سرویس و دسترسی‌ها

پیش‌فرض `NT AUTHORITY\NetworkService` است، چون به شبکه (PostgreSQL و اشتراک پشتیبان)
دسترسی دارد و رمز ندارد. اگر سیاست سازمانی حساب دامنه می‌خواهد:

```powershell
.\install-host-service.ps1 -Account "CONTOSO\svc-reporting$" -Port 8080
```

سرویس به این‌ها نوشتن دارد: `C:\Apps\Reporting\host\data` (لاگ ممیزی و وضعیت پلاگین)
و `C:\Apps\Reporting\host\logs`. Taskهای پایتون با `SYSTEM` اجرا می‌شوند تا به صندوق
پستی دسکتاپ Outlook همان سرور دسترسی داشته باشند — اگر Outlook روی سرور نیست،
`-Account` را به حسابی با دسترسی به Graph یا پوشه `.eml` تغییر دهید.

## ۴. لاگ‌ها

| چه چیزی | کجا |
|---------|-----|
| هاست (درخواست‌ها، ورود، خطا) | `C:\Apps\Reporting\host\logs\host-YYYYMMDD.log` — ۱۴ روز نگه داشته می‌شود |
| کنسول هاست وقتی دستی اجرا شود | خروجی استاندارد، همان محتوا |
| ممیزی تغییرات (چه کسی چه چیزی را عوض کرد) | `C:\Apps\Reporting\host\data\audit.jsonl` — JSONL، یک رکورد در هر خط |
| کارگرهای پایتون | Event Viewer ← Applications and Services ← Microsoft ← Windows ← TaskScheduler، شاخه `\Reporting` |
| خود PostgreSQL | `log_directory` در `postgresql.conf` |

سطح لاگ با `Logging:LogLevel:Default` در `appsettings.Production.json` تغییر می‌کند.
`Platform:FileLog` را `false` بگذارید تا فقط خروجی کنسول بماند.

## ۵. پشتیبان‌گیری

`backup-report-db.ps1` هر شب ساعت ۲ با Task «Backup» اجرا می‌شود:

- خروجی: `C:\Apps\Reporting\backups\report_intel-YYYYMMDD-HHMMSS.dump` (فرمت custom، فشرده)
- تعداد نسخه‌های نگه‌داری‌شده از تنظیم `backup_retention_count` خوانده می‌شود؛
  اگر خواندنش ممکن نباشد ۱۴.
- بعد از نوشتن، فایل با `pg_restore --list` بررسی می‌شود؛ اگر خوانا نباشد،
  نسخه‌های قبلی حذف نمی‌شوند و اسکریپت با کد خطای ۱ خارج می‌شود.
- لاگ: `backups\backup.log` و همچنین Event Log.

رمز پایگاه داده در فایل نوشته نمی‌شود. یکی را انتخاب کنید:

```powershell
# الف) متغیر محیطی روی حساب سرویس (Task را با همین حساب بسازید)
[Environment]::SetEnvironmentVariable("PGPASSWORD", "...", "Machine")

# ب) یا فایل pgpass
# %APPDATA%\postgresql\pgpass.conf
# localhost:5432:report_intel:report_owner:رمز
```

پشتیبان روی همان دیسک، پشتیبان نیست. `-BackupPath` را به اشتراک شبکه بدهید:

```powershell
.\backup-report-db.ps1 -BackupPath "\\fileserver\sql\reporting" -Keep 30
```

## ۶. بازیابی

دو حالت دارد: تمرین روی یک پایگاه داده جدا، و بازیابی واقعی.

```powershell
# تمرین ماهانه (پیشنهادی) — چیزی خراب نمی‌شود
.\restore-report-db.ps1 -File "C:\Apps\Reporting\backups\report_intel-20261208-020000.dump"

# بازیابی روی پایگاه داده زنده
Stop-Service ReportingPlatformHost
.\restore-report-db.ps1 -File "...\report_intel-....dump" -Database report_intel -Force
Start-Service ReportingPlatformHost
```

روی نسخه زنده، اسکریپت نام پایگاه داده را می‌خواهد تایپ کنید و پیش از هر تغییری
فایل پشتیبان را با `pg_restore --list` بررسی می‌کند. `--clean --if-exists` فقط
اشیای داخل dump را جایگزین می‌کند.

### تمرین بازیابی — چه چیزی را باید دید

1. `reports` و `report_lines` همان تعدادی را دارند که در پشتیبان بود.
2. `max(report_date)` همان آخرین گزارشی است که تا لحظه پشتیبان‌گیری وارد شده بود.
3. با یک نسخه آزمایشی هاست (`ConnectionStrings__Report` به `report_intel_restore`)
   یک گزارش و یک جست‌وجو باز می‌شود.
4. اگر پشتیبان شامل اسکیمای `platform` نبود، هاست از نو ساخته‌اش می‌کند؛ داده‌های
   گزارش تغییری نمی‌کند.

## ۷. به‌روزرسانی نسخه

```powershell
cd dotnet\deploy
.\publish-host.ps1 -NoRestartHint
Stop-Service ReportingPlatformHost
Start-Service ReportingPlatformHost
Invoke-RestMethod http://localhost:8080/api/health
```

`publish-host.ps1` فایل `appsettings.Production.json` را بازنویسی نمی‌کند، پس
تنظیمات و رمزها سالماند. برای بازگشت، پوشه نسخه قبلی را نگه دارید و دوباره
`install-host-service.ps1 -InstallPath` را روی آن اجرا کنید.

مهاجرت‌های پایگاه داده بخشی از استقرار Python هستند:

```powershell
.\.venv\Scripts\python.exe -m alembic upgrade head
```

قبل از هر مهاجرت، یک پشتیبان دستی بگیرید: `.\backup-report-db.ps1`.

## ۸. عیب‌یابی

| نشانه | بررسی |
|-------|--------|
| سرویس شروع نمی‌شود | `Get-EventLog -LogName Application -Source "ReportingPlatformHost" -Newest 20` و `logs\host-*.log` |
| سایت بالا نیست | `Get-Service ReportingPlatformHost`، سپس `netstat -ano | findstr :8080` |
| `503` با پیام «پایگاه داده در دسترس نیست» | `ConnectionStrings:Report`، سرویس PostgreSQL، فایروال پورت ۵۴۳۲ |
| ورود ناموفق با رمز درست | هش‌ها در `appsettings.Production.json`؛ پیام هشدار placeholder در لاگ |
| کارگر ایمیل چیزی وارد نمی‌کند | `Get-ScheduledTask -TaskPath '\Reporting\'`، تنظیم `live_import_since`، دسترسی صندوق پستی |
| پشتیبان خالی است | `PGPASSWORD` روی حساب Task، مسیر `pg_dump` در PATH |

## ۹. آنچه در این محیط آزمایش نشده

این اسکریپت‌ها روی ویندوز اجرا نشده‌اند (محیط توسعه لینوکس است). منطق
پشتیبان‌گیری و بازیابی با همان اسکریپت‌ها روی PostgreSQL 18 در لینوکس آزمایش شد:
پشتیبان گرفته شد، با `pg_restore --list` بررسی شد، در پایگاه داده دوم بازیابی شد و
تعداد رکوردها کنترل شد. بخش‌های مربوط به `sc.exe`، `icacls` و
`Register-ScheduledTask` فقط از نظر نگارشی بررسی شده‌اند و اولین اجرای واقعی
روی سرور باید با یک پنجره maintenance انجام شود.
