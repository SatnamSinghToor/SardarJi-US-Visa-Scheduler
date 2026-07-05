<p align="center">
  <img src="icons/icon128.png" alt="SardarJi US Visa Scheduler" width="96" height="96">
</p>

<h1 align="center">SardarJi US Visa Scheduler</h1>

<p align="center">
  A Chromium extension that monitors U.S. visa appointment availability on
  <code>ais.usvisa-info.com</code> (Canada&nbsp;/&nbsp;<code>en-ca</code>), logs in
  automatically, alerts you the moment a slot opens in your date range, and can
  optionally book or reschedule it for you.
</p>

<p align="center">
  <strong>Manifest V3</strong> · Works on Chrome, Edge, and Brave · Windows, macOS &amp; Linux
</p>

---

## Features

- **Automated monitoring** — logs in with your saved credentials and checks for
  open appointments at your chosen consulate(s) on a configurable interval.
- **Schedule & Reschedule** — book a new appointment, or move an existing one to
  an earlier date (only dates strictly before your current booking are ever
  considered).
- **Multi-facility** — watch several consulates at once; the earliest bookable
  slot across all of them wins.
- **Auto-book** — when a matching slot is confirmed bookable, it can complete the
  booking automatically via a fast direct request, falling back to the standard
  form flow if needed.
- **Smart timing** — randomized check intervals and optional active-hours
  windows (with a weekdays-only option) keep the traffic pattern reasonable.
  A lightweight keep-alive ping fires between checks when the gap is long
  enough that the site's session could otherwise time out.
- **Resilient** — detects expired sessions and re-logs in on its own; backs off
  adaptively on rate-limiting (30 → 60 → 120 → 240 min, easing back down once
  checks succeed again); stops cleanly on invalid credentials or a CAPTCHA.
- **CAPTCHA-safe resume** — if the site shows a CAPTCHA, monitoring pauses and
  asks you to log in manually once; press **Resume** afterward and it picks
  monitoring back up automatically.
- **Alerts** — desktop notification, alert sound, and optional Telegram messages
  on slot found / booked, plus an in-panel "booking celebration" banner.
- **Slot history** — the last several detected slots (date, time, facility) are
  kept in the side panel so you can see what opened up even after an alert
  scrolls out of the log.
- **Portable settings** — export and import your full configuration (including
  credentials and preferences) as a JSON file.
- **Update check** — the side panel quietly compares its version against the
  GitHub repo and logs a note when a newer release is available (no
  auto-update — you still download and reload manually).

---

## Installation

1. **Download** the code — click the green **Code** button on
   [the repository](https://github.com/SatnamSinghToor/SardarJi-Visa-Scheduler)
   → **Download ZIP**, then unzip. *(Or `git clone`
   `https://github.com/SatnamSinghToor/SardarJi-Visa-Scheduler.git`.)*
2. Open `chrome://extensions` (Edge: `edge://extensions`).
3. Enable **Developer mode** (top-right).
4. Click **Load unpacked** and select the unzipped folder (the one containing
   `manifest.json`).
5. **SardarJi US Visa Scheduler** now appears in your extensions — click its icon
   to open the side panel.

> **Tip:** "Load unpacked" survives browser restarts. For a cleaner setup, launch
> the browser with `--load-extension="C:\path\to\SardarJi-Visa-Scheduler"` using a
> dedicated `--user-data-dir`.

---

## Usage

Click the extension icon to open the **side panel**.

### Schedule a new appointment

1. Enter your **email** and **password** (stored locally in the browser only).
2. Choose a **facility** and your acceptable **date range**.
3. Set **Check every (sec)** — a sensible interval (see the warning below).
4. *(Optional)* Tick **Auto-book** to book automatically on a match.
5. Press **START**. Press **STOP** to halt immediately.

### Reschedule an existing appointment

Open the **Reschedule** tab:

1. Pick the **facility**. Your **currently booked date** auto-fills after login
   (or enter it manually).
2. *(Optional)* Set the earliest acceptable date.
3. Keep **Auto-reschedule** on to move the booking the moment an earlier date
   opens (or leave it off for alerts only).
4. Press **START RESCHEDULE**.

The extension can never move your appointment to a *later* date — only earlier.
If the account has no existing booking to move, it stops and tells you to book
one first from the **Schedule** tab.

### If a CAPTCHA appears

The extension can't solve CAPTCHAs. When one blocks login, monitoring pauses,
cookies are cleared, and a banner asks you to log in manually on the visa tab.
Once you're logged in, press **RESUME MONITORING** in the side panel to
continue where it left off.

### Advanced settings

Under **Advanced** you can configure:

- **Multiple facilities** — check several consulates at once.
- **Active hours** — one or two time windows, plus weekdays-only.
- **Telegram alerts** — bot token + chat ID, with a test-message button.
- **Preferred time range** and **sound / desktop notification** toggles.
- **Export / Import** — save your full setup to a JSON file, or load one back
  (useful when moving to a new machine or browser profile).

---

## Updating

The side panel's Activity Log tells you when a newer version is on GitHub.
To update: download the latest ZIP, replace the folder contents, then
`chrome://extensions` → **SardarJi US Visa Scheduler** → **Reload**.

---

## Privacy

- Your **email and password never leave your computer** — they are stored in the
  browser's local extension storage and used only to sign in to the official
  visa website, exactly as you would yourself.
- The only outbound requests are to the **visa website**, **GitHub** (to check
  for a newer version — read-only, no data sent), and, if you enable it, to
  **your own Telegram bot**.
- The full source is public in this repository.

---

## Important notes

- **Terms of Service.** Automating `usvisa-info.com` may violate its terms, and
  aggressive use can get your account or IP temporarily blocked. Use at your own
  risk, on your own account.
- **Choose a reasonable interval.** A very small check interval raises both the
  block risk and the load on the server — keep it sensible.
- **CAPTCHA / device verification** cannot be solved automatically. If one
  appears, the extension stops and asks you to log in manually once, then resume.

---

## Project structure

| File / folder      | Purpose                                                        |
|--------------------|----------------------------------------------------------------|
| `manifest.json`    | Extension manifest (MV3)                                        |
| `background.js`    | Service worker — login flow, monitoring loop, alerts           |
| `content.js`       | Runs on the visa site — login, slot check, booking             |
| `sidebar.*`        | Side panel UI (the screen you interact with)                   |
| `options.*`        | Settings page                                                  |
| `options-base.css` | Shared form styles                                             |
| `offscreen.*`      | Plays the alert sound                                          |
| `icons/`           | Extension icons                                                |

---

## Disclaimer

This project is provided for educational and personal use. You are solely
responsible for complying with the website's Terms of Service and all applicable
laws. The authors accept no liability for how it is used.
