<p align="center">
  <img src="icons/icon128.png" alt="SardarJi US Visa Scheduler" width="96" height="96">
</p>

<h1 align="center">SardarJi US Visa Scheduler</h1>

<p align="center">
  Chromium extension that monitors U.S. visa appointment availability on
  <code>ais.usvisa-info.com</code> (Canada · <code>en-ca</code>), logs in
  automatically, alerts you when a slot opens in your date/time range, and can
  optionally book or reschedule it for you.
</p>

<p align="center">
  <strong>v1.3.6</strong> · Manifest V3 · Chrome · Edge · Brave · Windows · macOS · Linux
</p>

---

## Table of contents

1. [What it does](#what-it-does)
2. [Features (all functions)](#features-all-functions)
3. [Supported facilities](#supported-facilities)
4. [Installation](#installation)
5. [Quick start](#quick-start)
6. [Side panel UI](#side-panel-ui)
7. [How monitoring works](#how-monitoring-works)
8. [Login, session & CAPTCHA](#login-session--captcha)
9. [Booking & reschedule logic](#booking--reschedule-logic)
10. [Alerts & notifications](#alerts--notifications)
11. [Settings export / import](#settings-export--import)
12. [Updating](#updating)
13. [Project structure](#project-structure)
14. [Architecture (message flow)](#architecture-message-flow)
15. [Privacy](#privacy)
16. [Important notes & disclaimer](#important-notes--disclaimer)

---

## What it does

| Mode | Purpose |
|------|---------|
| **Schedule** | Find and (optionally) book a **new** appointment in your date range. |
| **Reschedule** | Find and (optionally) move an **existing** appointment to a **strictly earlier** date. |

Both modes:

- Open the official visa site in a browser tab
- Sign in with credentials you store locally
- Poll appointment day/time APIs on a randomized interval
- Alert you (desktop / sound / Telegram) when a matching slot appears
- Optionally complete the booking via a fast direct API path, with a form-based fallback

---

## Features (all functions)

### Core monitoring

| Function | Description |
|----------|-------------|
| **Auto login** | Fills email/password on the official sign-in page and submits like a normal user. |
| **Page detection** | Detects login, groups, continue-actions, appointment calendar, and logged-in states. |
| **Auto navigation** | After login, walks Groups → Continue → Schedule Appointment until the calendar is ready. |
| **Schedule ID discovery** | Finds your `schedule/<id>` from the URL or page links and saves it for API checks. |
| **Randomized interval** | Checks every **min–max seconds** (you set both). Each wait is random in that range. |
| **Multi-facility watch** | Monitor several Canada consulates at once; earliest bookable slot across all wins. |
| **Date range filter** | Only dates between **Date From** and **Date To** count. |
| **Preferred time window** | Optional earliest/latest appointment **time of day**. When set, times outside the window are **never** booked or preferred (no silent fallback). |
| **Peak / active hours** | Optional: only run checks inside one or two daily windows (e.g. 05:00–08:00 and 23:00–01:00). Windows can span midnight. |
| **Weekdays only** | Optional: Mon–Fri only when peak hours are enabled. |
| **Keep-alive** | If the next check is far enough away, a light same-origin GET keeps the site session from timing out (~20 min idle). |
| **Session re-login** | Detects expired sessions (login URL / page) and re-logs in automatically. |
| **Rate-limit backoff** | On HTTP 429: pause **30 → 60 → 120 → 240** minutes (doubles each consecutive strike). A successful check resets strikes. |
| **Stop / abort** | **STOP** clears alarms, sets monitoring off, and aborts in-flight login/check/booking sequences. |
| **Resume after reload** | Extension update or browser restart **keeps monitoring on** if it was running and reschedules the check loop. |

### Schedule mode (new appointment)

| Function | Description |
|----------|-------------|
| **Primary facility** | Choose Calgary, Halifax, Montreal, Ottawa, Quebec City, Toronto, or Vancouver. |
| **Date From / To** | Acceptable appointment date window. |
| **Check every / max (sec)** | Lower and upper bounds for random check delay. |
| **Auto-book** | When a matching, bookable slot is found, booking starts automatically. |
| **Alert-only** | Leave Auto-book off to only notify (desktop / sound / Telegram). |

### Reschedule mode (earlier date only)

| Function | Description |
|----------|-------------|
| **Facility** | Consulate for the existing appointment. |
| **Currently booked date** | Auto-read from the visa site after login (field is read-only in the panel). |
| **Date From / To** | Window for the *new* earlier date; booked date must fall **after** Date To. |
| **Auto-reschedule** | Default on — books the earlier slot when found. |
| **Hard rule** | Never moves the appointment to the same or a **later** date — only dates **strictly before** the current booking. |
| **No booking guard** | If the account has no existing appointment to move, monitoring stops with a clear message (use **Schedule** instead). |

### Booking engine

| Function | Description |
|----------|-------------|
| **Days API check** | Fetches available days per facility (`appointment/days/...`). |
| **Times API check** | Fetches times for the chosen day (`appointment/times/...`). |
| **Bookable confirmation** | Only alerts/books after times exist for that day (slot is actually bookable). |
| **Direct API book** | Fast path: posts the appointment form fields directly (CSRF-aware). |
| **Form fallback** | If direct book fails, navigates the calendar UI (month/day/time selects) and confirms. |
| **Time preference enforcement** | With a preferred window set, booking aborts rather than picking an out-of-window time. |
| **Explicit success check** | Treats booking as success only when the page clearly indicates booked — never “no error ⇒ success”. |
| **Mid-flow recovery** | If a booking was mid-way and the tab reloads, continuation resumes; if session hits login, stale booking state is cleared so re-login can proceed. |
| **Deduped slot alerts** | Same date/facility is not spammed repeatedly in one monitoring run. |

### Login resilience & CAPTCHA

| Function | Description |
|----------|-------------|
| **Cookie / site data clear** | Fresh login can clear `usvisa-info.com` cookies/storage for a clean session. |
| **Single visa tab** | Extra visa tabs are closed; one controlled tab is used for the flow. |
| **Transient login retries** | Temporary failures (e.g. content script not ready) retry up to **3** times, then stop with a reason. |
| **Invalid credentials stop** | Hard login errors stop monitoring instead of looping forever. |
| **CAPTCHA pause** | Detects CAPTCHA / device verification, pauses monitoring, and shows **RESUME MONITORING**. |
| **Manual session resume** | After you log in by hand, **Resume** clears pause state and continues monitoring. |

### Alerts & panel feedback

| Function | Description |
|----------|-------------|
| **Desktop notifications** | OS notifications for slots / booking / rate-limit style events (toggleable). |
| **Alert sound** | Plays via an offscreen document + AudioContext (toggleable; Test Sound button). |
| **Telegram** | Optional bot token + chat ID; test message button; HTML messages on key events. |
| **Booking celebration** | Side panel banner when a slot is booked/rescheduled (with details). |
| **Heartbeat status** | Status bar with heart indicator (idle / logging-in / active / success / warn / error). |
| **Live stats** | Checks count, slots found, last check time, next check countdown. |
| **Slot history** | Last detected bookable slots (date, time, facility) with Clear. |
| **Activity log** | Timestamped events; color-tinted lines; Copy; jump-to-latest when scrolled up. |
| **Account section collapse** | Login fields hide smoothly while monitoring is active. |

### Settings & maintenance

| Function | Description |
|----------|-------------|
| **Advanced settings** | Multi-facility, peak hours, Telegram, preferred time, backup, notifications. |
| **Save Advanced** | Persists advanced prefs without starting monitoring. |
| **Export settings** | Downloads JSON (credentials, config, schedule, telegram, notifications, reschedule, tab). |
| **Import settings** | Restores from that JSON (useful when moving browsers/PCs). |
| **Options page** | Full-tab settings page (`options.html`) for the same advanced-style prefs. |
| **GitHub version check** | When the side panel opens (and monitoring is off), compares local version to GitHub `manifest.json` and logs if a newer version exists. **No auto-update** — you download and reload manually. |
| **Password show/hide** | Eye toggle on the password field. |

---

## Supported facilities

Canada (`en-ca`) consulates:

| ID | City |
|----|------|
| 89 | Calgary |
| 90 | Halifax |
| 91 | Montreal |
| 92 | Ottawa |
| 93 | Quebec City |
| 94 | Toronto |
| 95 | Vancouver |

---

## Installation

1. **Download** from [SatnamSinghToor/SardarJi-US-Visa-Scheduler](https://github.com/SatnamSinghToor/SardarJi-US-Visa-Scheduler)  
   → **Code** → **Download ZIP**, then unzip  
   *or* `git clone https://github.com/SatnamSinghToor/SardarJi-US-Visa-Scheduler.git`
2. Open `chrome://extensions` (Edge: `edge://extensions`).
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the folder that contains `manifest.json`.
5. Click the extension icon to open the **side panel**.

> **Tip:** Unpacked extensions survive browser restarts. For a dedicated profile you can also launch with  
> `--load-extension="C:\path\to\SardarJi-US-Visa-Scheduler"` and a separate `--user-data-dir`.

---

## Quick start

### Schedule a new appointment

1. Open the side panel → **Schedule** tab.
2. Enter **Email** and **Password** (stored only in browser local extension storage).
3. Choose **Primary Facility** and **Date From / Date To**.
4. Set **Check every (sec)** and **to max (sec)** (e.g. 60–120).
5. Optional: enable **Auto-book when slot found**.
6. Press **START**. Press **STOP** anytime to halt.

### Reschedule to an earlier date

1. Open the **Reschedule** tab.
2. Select **Facility**.
3. Set **Date From → Date To** for the earlier window you want.
4. Keep **Auto-reschedule** on (or off for alerts only).
5. Press **START** (label adapts for reschedule mode).
6. After login, the extension reads your **currently booked date** from the site.  
   It will only consider slots **strictly before** that date.

### CAPTCHA appears

The extension **cannot** solve CAPTCHAs. Monitoring pauses and shows **RESUME MONITORING**.  
Log in manually on the visa tab, then press **Resume** in the panel.

---

## Side panel UI

```
┌─────────────────────────────────────┐
│  SardarJi US Visa Scheduler         │
│  ♥ Status (Idle / Active / …)       │
│  [CAPTCHA banner + Resume]          │
│  [Booking celebration banner]       │
│  Email / Password (hides while run) │
│  [ Schedule | Reschedule ]          │
│  Facility · Dates · Interval · Auto │
│  ▸ Advanced Settings                │
│     Multi-facility chips            │
│     Peak hours + weekdays           │
│     Telegram + Test                 │
│     Preferred time of day           │
│     Export / Import                 │
│     Sound + Desktop notif           │
│  [ START ]  [ STOP ]                │
│  Checks · Found · Last · Next check │
│  Slot History                       │
│  Activity Log                       │
│  v1.3.6                             │
└─────────────────────────────────────┘
```

### Advanced settings detail

| Setting | Default / notes |
|---------|-----------------|
| **Monitor multiple facilities** | Check any combination of the 7 cities. |
| **Only during peak hours** | On by default with Morning `05:00–08:00` and Night `23:00–01:00`. |
| **Weekdays only** | Off by default. |
| **Telegram** | Off until you enable + enter bot token and chat ID. |
| **Preferred time** | Blank = any time of day. |
| **Sound / desktop** | On by default. |

Click **SAVE ADVANCED** after changing advanced fields so they persist even before the next START.

---

## How monitoring works

```
START
  → save config + credentials
  → clear/open visa tab → login (if needed)
  → reach appointment page → capture schedule ID
  → beginMonitoringLoop()
       → scheduleNext()  // random delay in [intervalMin, intervalMax]
       → alarm "check-slots"
            → (optional) skip if outside peak hours / weekdays
            → content script DO_CHECK
            → days/times API per facility
            → SLOT_FOUND? → notify (+ optional book)
            → CHECK_COMPLETE → update stats → scheduleNext again
       → if gap is long: alarm "keep-alive" pings session
STOP
  → clear alarms, abort content work, monitoring = false
```

### Rate limiting

| Consecutive 429s | Backoff |
|------------------|---------|
| 1 | 30 min |
| 2 | 60 min |
| 3 | 120 min |
| 4+ | 240 min (cap) |

A normal completed check resets the strike counter.

---

## Login, session & CAPTCHA

| Situation | Behavior |
|-----------|----------|
| Not logged in | Opens sign-in, fills credentials, waits for success. |
| Session expired mid-run | Detected via login page / sign-in URL; auto re-login. |
| Keep-alive sees login page | Treats session as dead and starts a fresh login. |
| CAPTCHA / verification | Pauses; you log in manually; **Resume** continues. |
| Bad password / hard error | Stops with a clear log reason. |
| Content script not ready | Retries; then treats as transient login failure (retry cap). |
| Extension reload mid-run | Monitoring flag + stats preserved; loop rescheduled. |

---

## Booking & reschedule logic

1. **Find days** in range (and before booked date if reschedule).
2. **Confirm times** exist for the best day (bookable).
3. **Apply preferred time window** if configured.
4. If **autoBook**:
   - Try **direct API** book first.
   - Else open calendar UI, pick date/time, confirm.
5. **finalizeBooking** requires **explicit** success text/state on the page.
6. On success: celebration banner, Telegram/desktop/sound, monitoring stops (booked).
7. On failure / ambiguous page: log reason and **resume monitoring** (does not fake success).

Reschedule never selects `date >= currently booked date`.

---

## Alerts & notifications

| Channel | When |
|---------|------|
| **Desktop** | Slot found, booked, and similar high-signal events (if enabled). |
| **Sound** | Slot found / booking success (if enabled); offscreen audio document. |
| **Telegram** | Slot found, booked, rate-limited, and related status (if enabled). |
| **Side panel** | Status heart, celebration banner, activity log, slot history. |

Telegram setup (brief):

1. Create a bot with [@BotFather](https://t.me/BotFather) → copy **token**.
2. Get your **chat ID** (user or group).
3. Paste both under Advanced → enable Telegram → **Test Message**.

---

## Settings export / import

**Export** writes a JSON file including:

- `credentials` (email/password)
- `config` (facility, dates, intervals, mode, scheduleId, time prefs, …)
- `schedule` (peak hours)
- `telegram`
- `notifications`
- `reschedule` prefs
- `activeTab`
- `exportedAt`, `version`

**Import** merges those keys back into `chrome.storage.local`.  
Treat the export file as **secret** (it can contain your password).

---

## Updating

1. Side panel activity log may note when GitHub has a newer version (check runs when monitoring is **off**).
2. Download the latest ZIP (or `git pull`).
3. Replace folder contents if needed.
4. `chrome://extensions` → **SardarJi US Visa Scheduler** → **Reload**.

Settings in local storage normally survive a reload.

---

## Project structure

| Path | Role |
|------|------|
| `manifest.json` | MV3 manifest, permissions, side panel, content script, options |
| `background.js` | Service worker: start/stop, login orchestration, alarms, rate-limit, Telegram, desktop notify, version check |
| `content.js` | Runs on `ais.usvisa-info.com`: login, navigation, slot check, keep-alive, book/reschedule |
| `sidebar.html` / `sidebar.js` / `sidebar.css` | Main side panel UI |
| `options.html` / `options.js` / `options-base.css` | Full-page options UI + shared form styles |
| `offscreen.html` / `offscreen.js` | Offscreen document that plays the alert sound |
| `icons/` | 16 / 48 / 128 px icons |

### Permissions (why)

| Permission | Use |
|------------|-----|
| `storage` | Credentials, config, stats, log |
| `alarms` | Check interval + keep-alive |
| `notifications` | Desktop alerts |
| `offscreen` | Sound playback under MV3 |
| `tabs` / `activeTab` | Control the visa tab |
| `cookies` / `browsingData` | Clean session for fresh login |
| `sidePanel` | Main UI |
| Host: `ais.usvisa-info.com` | Visa site |
| Host: `api.telegram.org` | Optional Telegram |
| Host: `raw.githubusercontent.com` | Version check only |

---

## Architecture (message flow)

```
┌────────────┐     START_MONITORING / STOP / RESUME      ┌──────────────┐
│  sidebar   │ ◄──────────────────────────────────────► │  background  │
│  (UI)      │     LOG / stats / SLOT / BOOKING events    │  (worker)    │
└────────────┘                                           └──────┬───────┘
                                                                │
                     DO_LOGIN · DO_CHECK · KEEP_ALIVE ·          │
                     FIND_SCHEDULE · DETECT_BOOKED_DATE · ABORT  │
                                                                ▼
                                                         ┌──────────────┐
                                                         │  content.js  │
                                                         │  (visa page) │
                                                         └──────────────┘
                                                                │
                                                         days/times APIs
                                                         book form / UI
```

Key content-script commands:

| Message | Action |
|---------|--------|
| `WHAT_PAGE` | Report current page type |
| `DO_LOGIN` | Auto-fill and submit login |
| `FIND_SCHEDULE` / `GO_TO_SCHEDULE` | Locate or open schedule appointment |
| `DO_CHECK` | Run multi-facility day/time scan |
| `KEEP_ALIVE` | Light session ping |
| `DO_BOOK` | Start booking for a date |
| `DETECT_BOOKED_DATE` / `GET_BOOKED_DATE` | Read current appointment date |
| `ABORT` | Cancel long-running sequences after STOP |

---

## Privacy

- **Email and password never leave your computer** except when submitted to the official visa site login form (same as you typing them yourself).
- Stored in **Chrome extension local storage** only.
- Outbound network:
  - `ais.usvisa-info.com` — monitoring and booking
  - `raw.githubusercontent.com` — read-only version check (no personal data)
  - `api.telegram.org` — only if **you** enable Telegram with **your** bot
- Full source is public in this repository.

---

## Important notes & disclaimer

- **Terms of Service.** Automating `usvisa-info.com` may violate its terms. Aggressive intervals can get your account or IP temporarily blocked. Use at your own risk on your own account.
- **Use a sensible interval.** Very low check intervals increase block risk and server load.
- **CAPTCHA cannot be solved automatically.** Pause → manual login → Resume.
- **Canada / en-ca only** in the current build (facility IDs and paths are hard-coded for that site).
- This project is for **educational and personal** use. You are solely responsible for compliance with the site’s Terms of Service and applicable laws. The authors accept no liability for how it is used.

---

## License / contribution

Issues and pull requests are welcome on  
[github.com/SatnamSinghToor/SardarJi-US-Visa-Scheduler](https://github.com/SatnamSinghToor/SardarJi-US-Visa-Scheduler).
