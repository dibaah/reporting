# After every update: what to do

1. **Copy the files** of the update into the project folder (replace when asked). In Visual Studio: close the
   changed files first, or choose "Reload" when it asks.
2. **Double-click `check_update.bat`.** It updates the database structure, checks the code and (if you set
   `TEST_DATABASE_URL`) runs the automatic tests. It must end with `ALL GOOD`. If it says `SOMETHING IS WRONG`,
   copy the text of that window and send it to Claude.
3. **Double-click `run_preview.bat`.** The browser opens by itself at http://127.0.0.1:8080 .
   (Stop it with Ctrl+C or by closing the black window.)
4. **Look at the page** with the list below. Tell Claude what looks or behaves differently from what you expect.

## One-time setup for the admin
Add this line to the file `.env` (choose your own password) and start `run_preview.bat` again:

    ADMIN_PASSWORD=your-password

Without it nobody is admin: everybody can read reports and enter a NEW report, but nobody can edit or delete.

## What to look at (this update)
- **Reports page, not logged in:** there are no Delete buttons. Open a report: there is no Edit button.
- **New Report:** the report type list shows 12H (Biweekly and Monthly are greyed out). Pick a date and Day/Night:
  the Doc No appears by itself (`CWRS-YYYYMMDD` + `D` or `N`). Pick a crew shift: its supervisor / CCR / site members
  are filled in. The rows are the same as in an imported report (tank levels with %, flare drain volumes, export rates,
  GTG ...): fill remarks, values and units. Empty rows are not saved.
- **Admin login** (top right). After it: Delete buttons appear in the list; Edit and Delete appear in a report.
- **Edit an imported report:** change one value, Save. Only that value changes. Then open the same report, press
  Edit and Save without changing anything: nothing may change (WR/WO notes stay, Oil Treatment etc. stay).
- **Delete:** removes the report completely from the database (also its alerts and the file record). The Excel file on
  the disk stays. If the importer runs on that folder again, the file is imported again.
- **Settings:** the crew list (A, B, C, D ... any short code) can be changed only by the admin.
