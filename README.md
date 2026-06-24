# CowLink — Dairy Farm Management System

**Manage · Monitor · Grow**

A complete, mobile-first dairy farm management web app: herd records, milk
production, health & veterinary logs, breeding & reproduction, finance,
tasks, reporting, QR ear-tag codes, and Excel backup/restore.

---

## 🚀 Setup (XAMPP / WAMP / any PHP+MySQL stack)

1. **Copy the project folder**
   Place the entire `farm_mngt/` folder inside your server's web root:
   - XAMPP (Windows/Mac/Linux): `htdocs/farm_mngt/`
   - WAMP (Windows): `www/farm_mngt/`

2. **Create the database**
   Open phpMyAdmin (or the `mysql` CLI) and import `database.sql`:
   ```bash
   mysql -u root -p < database.sql
   ```
   This creates the `cowlink` database and all required tables.

3. **Configure database credentials**
   Open `api/config/database.php` and update if your MySQL setup differs
   from the defaults (`localhost` / `root` / no password):
   ```php
   define('DB_HOST', 'localhost');
   define('DB_NAME', 'cowlink');
   define('DB_USER', 'root');
   define('DB_PASS', '');
   ```

4. **Start Apache + MySQL** from your XAMPP/WAMP control panel.

5. **Open the app**
   ```
   http://localhost/farm_mngt/
   ```

That's it — register your farm and start managing your herd.

---

## 📁 Folder Structure

```
farm_mngt/
├── index.html              ← main app shell (all screens)
├── style.css                ← design system & component styles
├── app.js                    ← frontend logic (auth, screens, API calls)
├── database.sql             ← MySQL schema (import this first)
├── api/
│   ├── config/
│   │   ├── database.php     ← DB connection (edit credentials here)
│   │   └── helpers.php      ← shared CORS/session/response helpers
│   └── endpoints/
│       ├── register.php
│       ├── login.php
│       ├── logout.php
│       ├── animals.php      ← herd CRUD
│       ├── milk.php         ← daily milking sessions
│       ├── health.php       ← vet/health records
│       ├── breeding.php     ← breeding & gestation tracking
│       ├── transactions.php ← finance (income/expense)
│       ├── tasks.php        ← task management
│       ├── dashboard.php    ← KPIs + alerts aggregation
│       ├── settings.php     ← milk price, notifications
│       └── reports.php      ← daily/weekly/monthly reports
```

## ✅ Requirements

- PHP 7.4+
- MySQL 5.7+ / MariaDB
- Apache or Nginx
- Any modern browser (mobile-first, max-width 430px design)

## 🔑 Notes

- Sessions are PHP-native (`$_SESSION`), cookie-based — works out of the box
  on `localhost`. For production over HTTPS, review the `samesite`/`secure`
  cookie flags in `api/config/helpers.php`.
- All amounts are in **KES**, and the milk price (KES/litre) is editable
  under **Settings**.
- QR codes are generated client-side (no internet dependency once the
  QRCode.js library is cached) and encode farm name, animal name, tag, and
  internal ID.
- "Export to Excel" and "Import from Excel" use SheetJS — exporting
  produces a multi-sheet `.xlsx` (Animals / Health / Breeding / Finance /
  Tasks) that can later be re-imported as a restore mechanism.
- "Offline Backup" stores a local snapshot in the browser only — it is a
  point-in-time read-only copy for inspection; to actually restore data
  into the database use the Excel export/import path described above.
