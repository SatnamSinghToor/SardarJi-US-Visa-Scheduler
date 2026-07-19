// Sidebar UI — all functions wired with null guards.
// Persists across reloads, auto-refreshes stats/log.

document.addEventListener('DOMContentLoaded', function() {
  try { init(); } catch (e) { console.error('Sidebar init error:', e); }
});

var FACILITY_NAMES = {
  '89': 'Calgary', '90': 'Halifax', '91': 'Montreal',
  '92': 'Ottawa', '93': 'Quebec City', '94': 'Toronto', '95': 'Vancouver'
};

function $(id) { return document.getElementById(id); }
function $$(sel) { return document.querySelectorAll(sel); }

// Which mode tab is showing: 'new' (fresh booking) or 'reschedule'
// (move an existing booking to an earlier date).
var activeTab = 'new';

// The most recent Activity Log line, shown live in the status bar in place of
// the plain "Idle" / "Monitoring..." text. Updated by updateLog().
var latestLogLine = '';
var lastMonitoring = false;
function stripLogTs(line) {
  return String(line || '').replace(/^\[\d{1,2}:\d{2}:\d{2}\s*[AP]M\]\s*/i, '');
}

// Pick the status-bar colour class from the current situation (the latest log
// line + whether we're monitoring). Order matters: success is checked before
// error so a "Stopped — booked ..." line stays green, not red.
function statusClassFor(monitoring, line) {
  var l = (line || '').toLowerCase();
  if (/booked|rescheduled to|found \(bookable\)|slot:|earlier slot|has been scheduled|successfully/.test(l)) return 'success';
  if (/stopped|fail|rejected|invalid|error|no schedule|not found|no booking|nothing to/.test(l)) return 'error';
  if (/rate limit|captcha|expired|paused|not confirmed|falling back|re-login|retry|waiting/.test(l)) return 'warn';
  if (monitoring) {
    if (/login|logging in|sign in|policy|type email|type password|clearing|cookies|dismiss/.test(l)) return 'logging-in';
    return 'active';
  }
  return 'idle';
}

// Paint the status bar (colour + text) from the latest situation. Called from
// both updateStatus (state changed) and updateLog (new log line).
function applyStatusColor() {
  var txt = $('status-text');
  var cls = statusClassFor(lastMonitoring, latestLogLine);
  // Situation colour is driven by data-status on <body> (status text/heart, etc.).
  if (document.body) document.body.setAttribute('data-status', cls);
  if (txt) txt.textContent = latestLogLine || (lastMonitoring ? 'Monitoring...' : 'Idle');
}

// Local YYYY-MM-DD (toISOString shifts the date on non-UTC timezones).
function localISODate(d) {
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

// The day before a YYYY-MM-DD date, done in local components so month/year
// rollover is handled without any UTC conversion.
function dayBefore(iso) {
  var p = iso.split('-').map(Number);
  return localISODate(new Date(p[0], p[1] - 1, p[2] - 1));
}

function sanitizeHeader() {
  document.title = 'SardarJi US Visa Scheduler';
  var h1 = document.querySelector('.brand h1');
  if (h1) h1.textContent = 'SardarJi US Visa Scheduler';
  var stale = $('updateStatus');
  if (stale) stale.remove();
  var footer = $('footerVersion');
  if (footer) footer.textContent = 'SardarJi US Visa Scheduler v' + ((chrome.runtime.getManifest() || {}).version || '');
}

function init() {
  sanitizeHeader();
  chrome.runtime.sendMessage({ type: 'CHECK_GITHUB_UPDATE' }, function() {
    void chrome.runtime.lastError;
  });
  wireTabs();
  wireBookedDateListener();
  wireAdvancedToggle();
  wireConditionalFields();
  wirePasswordToggle();
  wireTestTelegram();
  wireTestSound();
  wireSaveAdvanced();
  wireExportImport();
  wireResumeCaptcha();
  wireClearHistory();
  wireCopyLog();
  wireStartButton();
  wireStopButton();
  wireIntervalHints();
  wireBookingCelebration();
  wireJumpToBottom();
  setDateDefaults();
  loadSavedData();
  startAutoRefresh();
  startCountdownTimer();
}

// ===== Mode tabs =====
function wireTabs() {
  var btnNew = $('tabBtnNew');
  var btnRs = $('tabBtnReschedule');
  if (btnNew) btnNew.addEventListener('click', function() { setActiveTab('new'); });
  if (btnRs) btnRs.addEventListener('click', function() { setActiveTab('reschedule'); });
}

function setActiveTab(tab, skipSave) {
  var isRs = tab === 'reschedule';
  activeTab = isRs ? 'reschedule' : 'new';

  var btnNew = $('tabBtnNew');
  var btnRs = $('tabBtnReschedule');
  var panelNew = $('tabNew');
  var panelRs = $('tabReschedule');
  if (btnNew) btnNew.classList.toggle('active', !isRs);
  if (btnRs) btnRs.classList.toggle('active', isRs);
  if (panelNew) panelNew.style.display = isRs ? 'none' : 'block';
  if (panelRs) panelRs.style.display = isRs ? 'block' : 'none';

  var startBtn = $('startBtn');
  if (startBtn) startBtn.textContent = isRs ? 'START RESCHEDULE' : 'START';

  if (!skipSave) chrome.storage.local.set({ activeTab: activeTab });
}

// ===== Booked date: auto-detect after login (always overwrites wrong values) =====
function updateBookedDateStatus(state, detail) {
  var el = $('rsBookedStatus');
  if (!el) return;
  el.className = 'booked-status';
  if (state === 'pending') {
    el.classList.add('pending');
    el.textContent = 'Auto-detecting after login…';
  } else if (state === 'detected') {
    el.classList.add('detected');
    el.textContent = '✓ From visa site' + (detail ? ': ' + detail : '');
  } else if (state === 'corrected') {
    el.classList.add('detected');
    el.textContent = '✓ Corrected to ' + (detail || '');
  } else if (state === 'missing') {
    el.classList.add('error');
    el.textContent = 'No booking on this account — book a date first (Schedule tab).';
  } else {
    el.textContent = '';
  }
}

function capRsToBeforeBooked(bookedDate) {
  var rt = $('rsToDate');
  if (!rt || !bookedDate) return;
  var maxTo = dayBefore(bookedDate);
  if (!rt.value || rt.value >= bookedDate) rt.value = maxTo;
}

function applyDetectedBookedDate(date, prevDate) {
  var rb = $('rsBookedDate');
  if (rb) rb.value = date;
  capRsToBeforeBooked(date);
  if (prevDate && prevDate !== date) {
    updateBookedDateStatus('corrected', date);
  } else {
    updateBookedDateStatus('detected', date);
  }
  chrome.storage.local.get(['reschedule', 'config'], function(d) {
    var rs = d.reschedule || {};
    rs.bookedDate = date;
    var toSet = { reschedule: rs };
    var c = d.config || {};
    if (c.mode === 'reschedule') {
      c.bookedDate = date;
      var maxTo = dayBefore(date);
      if (!c.dateTo || c.dateTo >= date) c.dateTo = maxTo;
      toSet.config = c;
    }
    chrome.storage.local.set(toSet);
  });
}

function wireBookedDateListener() {
  chrome.runtime.onMessage.addListener(function(msg) {
    if (msg && msg.type === 'BOOKED_DATE_DETECTED' && msg.date) {
      applyDetectedBookedDate(msg.date, msg.prevDate || '');
    }
    // Reschedule started but the account has no booking — monitoring was
    // stopped by the background; surface the reason to the user.
    if (msg && msg.type === 'NO_BOOKING_ALERT' && msg.text) {
      updateStatus(false);
      updateBookedDateStatus('missing');
      alert(msg.text);
    }
  });
}

// ===== Booking celebration banner =====
// Only auto-shown for a RECENT booking (avoids surfacing a stale one from
// days ago just because the sidebar was reopened). A live push from the
// background script (BOOKING_CONFIRMED) always shows immediately regardless.
var BOOKING_CELEBRATION_WINDOW_MS = 5 * 60 * 1000;
var lastShownBookingTs = 0;

function wireBookingCelebration() {
  var closeBtn = $('closeCelebration');
  if (closeBtn) {
    closeBtn.addEventListener('click', function() {
      var el = $('bookingCelebration');
      if (el) el.style.display = 'none';
    });
  }

  chrome.runtime.onMessage.addListener(function(msg) {
    if (msg && msg.type === 'BOOKING_CONFIRMED' && msg.data) {
      lastShownBookingTs = msg.data.ts || Date.now();
      showBookingCelebration(msg.data);
    }
  });
}

function showBookingCelebration(b) {
  var el = $('bookingCelebration');
  var details = $('bookingCelebration') && document.querySelector('#bookingCelebration .bc-details');
  if (!el || !details) return;
  var title = document.querySelector('#bookingCelebration .celebration-title');
  if (title) {
    title.textContent = b.rescheduled ? 'Rescheduled to an Earlier Date!' : 'Congratulations! Slot Booked';
  }
  var text = (b.date || '') + ' ' + (b.time || '') + ' — ' + (b.facility || '');
  if (b.rescheduled && b.prevDate) text += ' (was ' + b.prevDate + ')';
  details.textContent = text;
  el.style.display = 'flex';
}

function maybeShowBookingCelebration(lastBooking) {
  if (!lastBooking || lastBooking.ts === lastShownBookingTs) return;
  if (Date.now() - lastBooking.ts > BOOKING_CELEBRATION_WINDOW_MS) return;
  lastShownBookingTs = lastBooking.ts;
  showBookingCelebration(lastBooking);
}

// Live "= X min" hint next to the seconds inputs, updates as you type.
function wireIntervalHints() {
  function update() {
    [['intervalMin', 'intervalMinHint'], ['intervalMax', 'intervalMaxHint'],
     ['rsIntervalMin', 'rsIntervalMinHint'], ['rsIntervalMax', 'rsIntervalMaxHint']].forEach(function(p) {
      var inp = document.getElementById(p[0]);
      var hint = document.getElementById(p[1]);
      if (!inp || !hint) return;
      var sec = parseFloat(inp.value);
      hint.textContent = (sec > 0) ? '= ' + (Math.round(sec / 60 * 100) / 100) + ' min' : '';
    });
  }
  ['intervalMin', 'intervalMax', 'rsIntervalMin', 'rsIntervalMax'].forEach(function(id) {
    var el = document.getElementById(id);
    if (el) el.addEventListener('input', update);
  });
  update();
  setTimeout(update, 300);  // re-run after saved values load
}

// ===== Advanced Settings Collapse/Expand =====
function wireAdvancedToggle() {
  var toggle = $('toggleAdvanced');
  var panel = $('advancedPanel');
  if (!toggle || !panel) return;

  toggle.addEventListener('click', function() {
    var isOpen = panel.style.display === 'block';
    panel.style.display = isOpen ? 'none' : 'block';
    toggle.classList.toggle('open', !isOpen);
    var label = toggle.querySelector('span');
    if (label) label.textContent = (isOpen ? '▸ ' : '▾ ') + 'Advanced Settings';
  });
}

// ===== Show/hide dependent fields =====
function wireConditionalFields() {
  var schedEnabled = $('scheduleEnabled');
  var schedWindows = $('scheduleWindows');
  if (schedEnabled && schedWindows) {
    schedEnabled.addEventListener('change', function() {
      schedWindows.style.display = schedEnabled.checked ? 'block' : 'none';
    });
  }

  var tgEnabled = $('telegramEnabled');
  var tgFields = $('telegramFields');
  if (tgEnabled && tgFields) {
    tgEnabled.addEventListener('change', function() {
      tgFields.style.display = tgEnabled.checked ? 'block' : 'none';
    });
  }
}

// ===== Password show/hide =====
function wirePasswordToggle() {
  var toggle = $('togglePassword');
  if (!toggle) return;

  toggle.addEventListener('click', function() {
    var pw = $('password');
    var icon = $('eyeIcon');
    if (!pw || !icon) return;

    if (pw.type === 'password') {
      pw.type = 'text';
      icon.innerHTML = '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>'
        + '<path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>'
        + '<line x1="1" y1="1" x2="23" y2="23"/>';
    } else {
      pw.type = 'password';
      icon.innerHTML = '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>'
        + '<circle cx="12" cy="12" r="3"/>';
    }
  });
}

// ===== Sound test =====
function wireTestSound() {
  var btn = $('testSound');
  if (!btn) return;
  btn.addEventListener('click', function() {
    btn.textContent = 'Playing...';
    chrome.runtime.sendMessage({ type: 'TEST_SOUND' }, function() {
      btn.textContent = '✓ Played';
      setTimeout(function() { btn.textContent = 'Test Sound'; }, 2000);
    });
  });
}

// ===== Export / import settings =====
function wireExportImport() {
  var exportBtn = $('exportSettings');
  var importInput = $('importSettings');

  if (exportBtn) {
    exportBtn.addEventListener('click', function() {
      chrome.storage.local.get(
        ['credentials', 'config', 'schedule', 'telegram', 'notifications', 'reschedule', 'activeTab'],
        function(data) {
          var payload = {
            version: 1,
            exportedAt: new Date().toISOString(),
            credentials: data.credentials || null,
            config: data.config || null,
            schedule: data.schedule || null,
            telegram: data.telegram || null,
            notifications: data.notifications || null,
            reschedule: data.reschedule || null,
            activeTab: data.activeTab || 'new'
          };
          var json = JSON.stringify(payload, null, 2);
          var a = document.createElement('a');
          a.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(json);
          a.download = 'sardarji-settings-' + localISODate(new Date()) + '.json';
          a.click();
          exportBtn.textContent = '✓ Exported';
          setTimeout(function() { exportBtn.textContent = 'Export Settings'; }, 2000);
        }
      );
    });
  }

  if (importInput) {
    importInput.addEventListener('change', function(e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function() {
        try {
          var data = JSON.parse(reader.result);
          if (!data || typeof data !== 'object') throw new Error('Invalid file');
          if (!confirm('Import settings? This will overwrite your saved credentials and preferences.')) return;
          var toSet = {};
          if (data.credentials) toSet.credentials = data.credentials;
          if (data.config) toSet.config = data.config;
          if (data.schedule) toSet.schedule = data.schedule;
          if (data.telegram) toSet.telegram = data.telegram;
          if (data.notifications) toSet.notifications = data.notifications;
          if (data.reschedule) toSet.reschedule = data.reschedule;
          if (data.activeTab) toSet.activeTab = data.activeTab;
          chrome.storage.local.set(toSet, function() {
            loadSavedData();
            alert('Settings imported successfully.');
          });
        } catch (err) {
          alert('Import failed: ' + (err.message || 'invalid JSON'));
        }
        importInput.value = '';
      };
      reader.readAsText(file);
    });
  }
}

// ===== CAPTCHA resume =====
function wireResumeCaptcha() {
  var btn = $('resumeBtn');
  if (!btn) return;
  btn.addEventListener('click', function() {
    btn.disabled = true;
    btn.textContent = 'Resuming...';
    chrome.runtime.sendMessage({ type: 'RESUME_MONITORING' }, function() {
      chrome.storage.local.get(['monitoring', 'config', 'pausedState'], function(d) {
        updateStatus(d.monitoring, d.config, d.pausedState);
        updateCaptchaBanner(d.pausedState);
        btn.disabled = false;
        btn.textContent = 'RESUME MONITORING';
      });
    });
  });
}

function updateCaptchaBanner(pausedState) {
  var banner = $('captchaBanner');
  if (!banner) return;
  if (pausedState && pausedState.reason === 'captcha') {
    banner.style.display = 'block';
  } else {
    banner.style.display = 'none';
  }
}

// ===== Slot history =====
function wireClearHistory() {
  var btn = $('clearHistory');
  if (!btn) return;
  btn.addEventListener('click', function() {
    if (!confirm('Clear slot history?')) return;
    chrome.storage.local.set({ slotHistory: [] }, function() {
      updateSlotHistory([]);
    });
  });
}

function updateSlotHistory(history) {
  var box = $('slotHistoryBox');
  if (!box) return;
  if (!history || !history.length) {
    box.textContent = 'No slots detected yet.';
    return;
  }
  var html = '';
  var start = Math.max(0, history.length - 10);
  for (var i = history.length - 1; i >= start; i--) {
    var e = history[i];
    var when = new Date(e.ts).toLocaleString();
    var timePart = e.time ? ' @ ' + e.time : '';
    html += '<div class="hist-entry">' + e.date + timePart + ' — ' + e.facility +
            ' <span style="color:#6c7086">(' + when + ')</span></div>';
  }
  box.innerHTML = html;
}

function formatCountdown(ms) {
  if (ms <= 0) return 'now';
  var sec = Math.ceil(ms / 1000);
  if (sec < 60) return sec + 's';
  var min = Math.floor(sec / 60);
  var rem = sec % 60;
  if (min < 60) return min + 'm ' + rem + 's';
  var hr = Math.floor(min / 60);
  min = min % 60;
  return hr + 'h ' + min + 'm';
}

function updateNextCheck(monitoring, nextCheckAt) {
  var row = $('nextCheckRow');
  if (!row) return;
  if (!monitoring || !nextCheckAt) {
    row.textContent = 'Next check: --';
    return;
  }
  var left = nextCheckAt - Date.now();
  row.textContent = 'Next check: ' + (left > 0 ? formatCountdown(left) : 'now...');
}

function startCountdownTimer() {
  setInterval(function() {
    chrome.storage.local.get(['monitoring', 'nextCheckAt'], function(d) {
      updateNextCheck(d.monitoring, d.nextCheckAt);
    });
  }, 1000);
}

// ===== Telegram test =====
function wireTestTelegram() {
  var btn = $('testTelegram');
  if (!btn) return;

  btn.addEventListener('click', function() {
    var token = ($('telegramToken') || {}).value;
    var chatId = ($('telegramChatId') || {}).value;
    token = (token || '').trim();
    chatId = (chatId || '').trim();
    if (!token || !chatId) { alert('Please enter Token and Chat ID'); return; }

    btn.textContent = 'Sending...';
    fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: '✅ SardarJi US Visa Scheduler connected!',
        parse_mode: 'HTML'
      })
    }).then(function(r) { return r.json(); })
      .then(function(d) {
        btn.textContent = d.ok ? '✓ Sent!' : '✗ Failed';
      })
      .catch(function() { btn.textContent = '✗ Error'; })
      .finally(function() {
        setTimeout(function() { btn.textContent = 'Test Message'; }, 2000);
      });
  });
}

// ===== Save advanced settings =====
function wireSaveAdvanced() {
  var btn = $('saveAdvanced');
  if (!btn) return;

  btn.addEventListener('click', function() {
    var schedule = {
      enabled: ($('scheduleEnabled') || {}).checked || false,
      win1From: ($('win1From') || {}).value || '05:00',
      win1To: ($('win1To') || {}).value || '08:00',
      win2From: ($('win2From') || {}).value || '23:00',
      win2To: ($('win2To') || {}).value || '01:00',
      weekdaysOnly: ($('weekdaysOnly') || {}).checked || false
    };

    var telegram = {
      enabled: ($('telegramEnabled') || {}).checked || false,
      token: (($('telegramToken') || {}).value || '').trim(),
      chatId: (($('telegramChatId') || {}).value || '').trim()
    };

    var notifications = {
      sound: ($('soundEnabled') || {}).checked !== false,
      desktop: ($('desktopNotif') || {}).checked !== false
    };

    var facilities = [];
    var checks = $$('#facilityGrid input:checked');
    for (var i = 0; i < checks.length; i++) {
      facilities.push({ id: checks[i].value, name: checks[i].dataset.name });
    }

    chrome.storage.local.get(['config'], function(d) {
      var config = d.config || {};
      config.facilities = facilities;
      config.timeFrom = ($('timeFrom') || {}).value || '';
      config.timeTo = ($('timeTo') || {}).value || '';
      chrome.storage.local.set({
        config: config,
        schedule: schedule,
        telegram: telegram,
        notifications: notifications
      }, function() {
        var msg = $('savedMsg');
        if (msg) {
          msg.style.display = 'block';
          setTimeout(function() { msg.style.display = 'none'; }, 2000);
        }
      });
    });
  });
}

// ===== Copy log =====
function wireCopyLog() {
  var btn = $('copyLog');
  if (!btn) return;

  btn.addEventListener('click', function() {
    var box = $('logBox');
    if (!box) return;
    var text = box.innerText || box.textContent || '';
    navigator.clipboard.writeText(text).then(function() {
      btn.textContent = '✓ Copied!';
      setTimeout(function() { btn.textContent = '📋 Copy'; }, 1500);
    }).catch(function() {
      btn.textContent = '✗ Failed';
      setTimeout(function() { btn.textContent = '📋 Copy'; }, 1500);
    });
  });
}

// ===== START button =====
function wireStartButton() {
  var btn = $('startBtn');
  if (!btn) return;

  btn.addEventListener('click', function() {
    if (activeTab === 'reschedule') startReschedule();
    else startNewBooking();
  });
}

// Shared pre-start step: validate credentials, clear leftover celebration,
// save credentials. Returns a Promise that resolves with { email, password }
// only AFTER storage has finished writing (so START_MONITORING never races
// an empty credentials read in the background). Resolves null if validation fails.
function prepareStart() {
  var email = (($('email') || {}).value || '').trim();
  var password = (($('password') || {}).value || '').trim();
  if (!email || !password) { alert('Please enter email and password'); return Promise.resolve(null); }

  // Starting a fresh search — hide any leftover celebration from a prior run.
  var celebration = $('bookingCelebration');
  if (celebration) celebration.style.display = 'none';
  chrome.storage.local.remove('lastBooking');

  return new Promise(function(resolve) {
    chrome.storage.local.set({
      credentials: { email: email, password: password }
    }, function() {
      resolve({ email: email, password: password });
    });
  });
}

// Merge the primary facility with the Advanced multi-facility selection.
function buildFacilityList(oldConfig, primaryId) {
  var advFacilities = oldConfig.facilities || [];
  var primary = { id: primaryId, name: FACILITY_NAMES[primaryId] || primaryId };
  var facilities = [primary];
  for (var i = 0; i < advFacilities.length; i++) {
    if (advFacilities[i].id !== primary.id) {
      facilities.push(advFacilities[i]);
    }
  }
  return facilities;
}

function startNewBooking() {
  var facility = ($('facility') || {}).value || '';
  var dateFrom = ($('dateFrom') || {}).value || '';
  var dateTo = ($('dateTo') || {}).value || '';
  var minInt = parseFloat(($('intervalMin') || {}).value) || 60;
  var maxInt = parseFloat(($('intervalMax') || {}).value) || 120;
  var autoBook = ($('autoBook') || {}).checked || false;

  if (!facility) { alert('Please select a facility'); return; }
  if (!dateFrom || !dateTo) { alert('Please set the date range'); return; }
  if (dateFrom > dateTo) { alert('From date must be before To date'); return; }
  // No lower limit — fractional minutes allowed.

  prepareStart().then(function(creds) {
    if (!creds) return;

    chrome.storage.local.get(['config'], function(stored) {
      var oldConfig = stored.config || {};
      var facilities = buildFacilityList(oldConfig, facility);

      var config = {
        mode: 'new',
        facilities: facilities,
        facilityId: facilities[0].id,
        facilityName: facilities.map(function(f) { return f.name; }).join(', '),
        scheduleId: oldConfig.scheduleId || null,
        dateFrom: dateFrom,
        dateTo: dateTo,
        intervalMin: minInt,
        intervalMax: Math.max(maxInt, minInt),
        autoBook: autoBook,
        timeFrom: ($('timeFrom') || {}).value || oldConfig.timeFrom || '',
        timeTo: ($('timeTo') || {}).value || oldConfig.timeTo || ''
      };

      chrome.runtime.sendMessage({ type: 'START_MONITORING', config: config }, function() {
        updateStatus(true, config);
      });
    });
  });
}

// Reschedule mode: hunt for dates strictly BEFORE the currently booked date and
// (optionally) auto-book — the site's appointment form moves the existing
// booking, so "booking" an earlier date IS the reschedule.
function startReschedule() {
  var facility = ($('rsFacility') || {}).value || '';
  var bookedDate = ($('rsBookedDate') || {}).value || '';
  var fromDate = ($('rsFromDate') || {}).value || '';
  var toDate = ($('rsToDate') || {}).value || '';
  var minInt = parseFloat(($('rsIntervalMin') || {}).value) || 60;
  var maxInt = parseFloat(($('rsIntervalMax') || {}).value) || 120;
  var autoBook = ($('rsAutoBook') || {}).checked || false;

  var today = localISODate(new Date());
  if (!facility) { alert('Please select a facility'); return; }
  if (!fromDate) fromDate = today;
  if (!toDate) {
    if (bookedDate) toDate = dayBefore(bookedDate);
    else {
      var future = new Date();
      future.setDate(future.getDate() + 90);
      toDate = localISODate(future);
    }
  }

  if (fromDate > toDate) { alert('Date From must be before Date To'); return; }
  if (bookedDate) {
    if (bookedDate <= today) { alert('Booked date must be in the future'); return; }
    if (fromDate >= bookedDate) { alert('Date From must be before your booked date'); return; }
    if (toDate >= bookedDate) { alert('Date To must be before your booked date'); return; }
  }

  prepareStart().then(function(creds) {
    if (!creds) return;

    // Persist reschedule prefs, then read config and start — only after
    // credentials (and these prefs) are fully written to storage.
    chrome.storage.local.set({
      reschedule: {
        facilityId: facility,
        bookedDate: bookedDate,
        fromDate: fromDate,
        toDate: toDate,
        intervalMin: minInt,
        intervalMax: maxInt,
        autoBook: autoBook
      }
    }, function() {
      chrome.storage.local.get(['config'], function(stored) {
        var oldConfig = stored.config || {};
        var facilities = buildFacilityList(oldConfig, facility);

        var config = {
          mode: 'reschedule',
          bookedDate: bookedDate || null,
          facilities: facilities,
          facilityId: facilities[0].id,
          facilityName: facilities.map(function(f) { return f.name; }).join(', '),
          scheduleId: oldConfig.scheduleId || null,
          dateFrom: fromDate,
          dateTo: toDate,
          intervalMin: minInt,
          intervalMax: Math.max(maxInt, minInt),
          autoBook: autoBook,
          timeFrom: ($('timeFrom') || {}).value || oldConfig.timeFrom || '',
          timeTo: ($('timeTo') || {}).value || oldConfig.timeTo || ''
        };

        chrome.runtime.sendMessage({ type: 'START_MONITORING', config: config }, function() {
          updateStatus(true, config);
          if (!bookedDate) updateBookedDateStatus('pending');
        });
      });
    });
  });
}

// ===== STOP button =====
function wireStopButton() {
  var btn = $('stopBtn');
  if (!btn) return;

  btn.addEventListener('click', function() {
    chrome.runtime.sendMessage({ type: 'STOP_MONITORING' }, function() {
      updateStatus(false);
      updateCaptchaBanner(null);
      updateNextCheck(false, null);
    });
  });
}

// ===== Date defaults =====
function setDateDefaults() {
  var df = $('dateFrom');
  var dt = $('dateTo');
  if (df && !df.value) df.value = localISODate(new Date());
  if (dt && !dt.value) {
    var future = new Date();
    future.setDate(future.getDate() + 90);
    dt.value = localISODate(future);
  }
  var rf = $('rsFromDate');
  var rt = $('rsToDate');
  if (rf && !rf.value) rf.value = localISODate(new Date());
  if (rt && !rt.value) {
    var future = new Date();
    future.setDate(future.getDate() + 90);
    rt.value = localISODate(future);
  }
}

// ===== Load saved data =====
function loadSavedData() {
  chrome.storage.local.get(
    ['monitoring', 'config', 'stats', 'log', 'credentials', 'schedule', 'telegram', 'notifications', 'lastBooking', 'reschedule', 'activeTab', 'pausedState', 'slotHistory', 'nextCheckAt', 'noBookingAlert'],
    function(data) {
      if (data.credentials) {
        if ($('email')) $('email').value = data.credentials.email || '';
        if ($('password')) $('password').value = data.credentials.password || '';
      }

      if (data.config) {
        if ($('facility')) $('facility').value = data.config.facilityId || '';
        if ($('dateFrom') && data.config.dateFrom) $('dateFrom').value = data.config.dateFrom;
        if ($('dateTo') && data.config.dateTo) $('dateTo').value = data.config.dateTo;
        if ($('intervalMin')) $('intervalMin').value = data.config.intervalMin || 60;
        if ($('intervalMax')) $('intervalMax').value = data.config.intervalMax || 120;
        if ($('autoBook')) $('autoBook').checked = !!data.config.autoBook;
        if ($('timeFrom')) $('timeFrom').value = data.config.timeFrom || '';
        if ($('timeTo')) $('timeTo').value = data.config.timeTo || '';

        if (data.config.facilities) {
          var ids = data.config.facilities.map(function(f) { return f.id; });
          var checks = $$('#facilityGrid input');
          for (var i = 0; i < checks.length; i++) {
            checks[i].checked = ids.indexOf(checks[i].value) !== -1;
          }
        }
      }

      if (data.schedule) {
        if ($('scheduleEnabled')) $('scheduleEnabled').checked = data.schedule.enabled !== false;
        if ($('win1From')) $('win1From').value = data.schedule.win1From || '05:00';
        if ($('win1To')) $('win1To').value = data.schedule.win1To || '08:00';
        if ($('win2From')) $('win2From').value = data.schedule.win2From || '23:00';
        if ($('win2To')) $('win2To').value = data.schedule.win2To || '01:00';
        if ($('weekdaysOnly')) $('weekdaysOnly').checked = !!data.schedule.weekdaysOnly;
      }

      if (data.telegram) {
        if ($('telegramEnabled')) $('telegramEnabled').checked = !!data.telegram.enabled;
        if ($('telegramToken')) $('telegramToken').value = data.telegram.token || '';
        if ($('telegramChatId')) $('telegramChatId').value = data.telegram.chatId || '';
      }

      if (data.notifications) {
        if ($('soundEnabled')) $('soundEnabled').checked = data.notifications.sound !== false;
        if ($('desktopNotif')) $('desktopNotif').checked = data.notifications.desktop !== false;
      }

      if (data.reschedule) {
        if ($('rsFacility')) $('rsFacility').value = data.reschedule.facilityId || '';
        if ($('rsBookedDate') && data.reschedule.bookedDate) {
          $('rsBookedDate').value = data.reschedule.bookedDate;
          updateBookedDateStatus('detected', data.reschedule.bookedDate);
        }
        if ($('rsFromDate') && data.reschedule.fromDate) $('rsFromDate').value = data.reschedule.fromDate;
        if ($('rsToDate')) {
          $('rsToDate').value = data.reschedule.toDate ||
            (data.config && data.config.mode === 'reschedule' ? data.config.dateTo : '') || '';
        }
        if ($('rsIntervalMin')) $('rsIntervalMin').value = data.reschedule.intervalMin || 60;
        if ($('rsIntervalMax')) $('rsIntervalMax').value = data.reschedule.intervalMax || 120;
        if ($('rsAutoBook')) $('rsAutoBook').checked = data.reschedule.autoBook !== false;
      }

      // Monitoring was stopped because the account has no booking — keep the
      // warning visible until the user books a date or restarts.
      if (data.noBookingAlert) updateBookedDateStatus('missing');

      setActiveTab(data.activeTab === 'reschedule' ? 'reschedule' : 'new', true);

      // Sync conditional field visibility
      var sw = $('scheduleWindows');
      var se = $('scheduleEnabled');
      if (sw && se) sw.style.display = se.checked ? 'block' : 'none';

      var tf = $('telegramFields');
      var te = $('telegramEnabled');
      if (tf && te) tf.style.display = te.checked ? 'block' : 'none';

      updateStatus(data.monitoring, data.config, data.pausedState);
      updateStats(data.stats);
      updateLog(data.log);
      updateSlotHistory(data.slotHistory);
      updateCaptchaBanner(data.pausedState);
      updateNextCheck(data.monitoring, data.nextCheckAt);
      maybeShowBookingCelebration(data.lastBooking);
    }
  );
}

// ===== UI updates =====

// Login fields only when the user can change / re-enter credentials:
// not monitoring, or CAPTCHA pause (may need to fix email/password before Resume).
// Uses CSS class collapse (not display:none) so slide/fade animation can run.
var accountVisible = null; // tri-state: null = first paint (no anim)

function updateAccountVisibility(monitoring, pausedState) {
  var el = $('accountSection');
  if (!el) return;
  var needLogin = !monitoring || (pausedState && pausedState.reason === 'captcha');

  // First paint / same state: set class without re-triggering animation.
  if (accountVisible === needLogin) return;
  var firstPaint = accountVisible === null;
  accountVisible = needLogin;

  if (needLogin) {
    el.classList.remove('is-collapsed');
    if (!firstPaint) {
      el.classList.remove('is-animating');
      // Force reflow so re-adding the class restarts the keyframe.
      void el.offsetWidth;
      el.classList.add('is-animating');
      el.classList.add('is-expanding');
      el.classList.remove('is-collapsing');
    }
  } else {
    if (firstPaint) {
      el.classList.add('is-collapsed');
    } else {
      el.classList.remove('is-expanding');
      el.classList.add('is-animating', 'is-collapsing');
      // After collapse animation, keep it fully collapsed (height 0).
      window.setTimeout(function() {
        if (!accountVisible) el.classList.add('is-collapsed');
        el.classList.remove('is-collapsing', 'is-animating');
      }, 380);
    }
  }
}

function updateStatus(monitoring, config, pausedState) {
  var startBtn = $('startBtn');
  var stopBtn = $('stopBtn');

  lastMonitoring = !!monitoring;
  // Raw processing signal for the heartbeat: beat only while actually
  // monitoring, independent of which colour the current log line implies.
  if (document.body) document.body.setAttribute('data-monitoring', lastMonitoring ? 'true' : 'false');
  if (monitoring) {
    if (startBtn) startBtn.disabled = true;
    if (stopBtn) stopBtn.disabled = false;
  } else {
    if (startBtn) startBtn.disabled = false;
    if (stopBtn) stopBtn.disabled = true;
  }
  // Colour + text now come from the situation (latest log line), not a fixed
  // active/idle background.
  applyStatusColor();
  updateAccountVisibility(monitoring, pausedState);
}

function updateStats(stats) {
  if (!stats) return;
  var c = $('checksCount');
  var f = $('slotsFound');
  var l = $('lastCheck');
  if (c) c.textContent = 'Checks: ' + (stats.checks || 0);
  if (f) f.textContent = 'Found: ' + (stats.slotsFound || 0);
  if (stats.lastCheck && l) {
    l.textContent = 'Last: ' + new Date(stats.lastCheck).toLocaleTimeString();
  }
}

function updateLog(log) {
  var box = $('logBox');
  var jumpBtn = $('jumpToBottom');
  if (!log || !box) return;

  // Only auto-scroll to the bottom if the user was already at (or near) the
  // bottom. If they scrolled up to read older entries, leave them where they
  // are instead of yanking the view back down on every refresh — but show a
  // "jump to latest" button since new logs are still landing below.
  var wasAtBottom = box.scrollHeight - box.scrollTop - box.clientHeight <= 4;
  var prevScrollTop = box.scrollTop;

  var html = '';
  for (var i = 0; i < log.length; i++) {
    var d = document.createElement('div');
    d.textContent = log[i];
    html += '<div>' + d.innerHTML + '</div>';
  }
  box.innerHTML = html;

  // Mirror the newest log line (minus its timestamp) into the status bar, and
  // recolour it for the situation (stop = red, slot/booked = green, etc.).
  latestLogLine = log.length ? stripLogTs(log[log.length - 1]) : '';
  applyStatusColor();

  if (wasAtBottom) {
    box.scrollTop = box.scrollHeight;
    if (jumpBtn) jumpBtn.style.display = 'none';
  } else {
    box.scrollTop = prevScrollTop;
    if (jumpBtn) jumpBtn.style.display = 'block';
  }
}

// ===== Jump-to-latest button on the log box =====
function wireJumpToBottom() {
  var btn = $('jumpToBottom');
  var box = $('logBox');
  if (!btn || !box) return;

  btn.addEventListener('click', function() {
    box.scrollTop = box.scrollHeight;
    btn.style.display = 'none';
  });

  // Manually scrolling back to the bottom also dismisses the button.
  box.addEventListener('scroll', function() {
    var atBottom = box.scrollHeight - box.scrollTop - box.clientHeight <= 4;
    if (atBottom) btn.style.display = 'none';
  });
}

// ===== Auto refresh =====
function startAutoRefresh() {
  setInterval(function() {
    chrome.storage.local.get(['monitoring', 'stats', 'log', 'lastBooking', 'config', 'reschedule', 'pausedState', 'slotHistory', 'nextCheckAt', 'noBookingAlert'], function(data) {
      updateStatus(data.monitoring, data.config, data.pausedState);
      updateStats(data.stats);
      updateLog(data.log);
      updateSlotHistory(data.slotHistory);
      updateCaptchaBanner(data.pausedState);
      updateNextCheck(data.monitoring, data.nextCheckAt);
      maybeShowBookingCelebration(data.lastBooking);

      var rb = $('rsBookedDate');
      var rt = $('rsToDate');
      // Don't overwrite a field the user is actively editing (this refresh runs
      // every second and would otherwise clobber their typing).
      if (rb && document.activeElement !== rb && data.reschedule && data.reschedule.bookedDate &&
          rb.value !== data.reschedule.bookedDate) {
        rb.value = data.reschedule.bookedDate;
      }
      // "No booking on this account" wins over detected/pending — a manually
      // typed booked date means nothing when the site shows no booking.
      if (data.noBookingAlert) {
        updateBookedDateStatus('missing');
      } else if (rb && data.reschedule && data.reschedule.bookedDate &&
                 data.config && data.config.mode === 'reschedule' && data.config.bookedDate) {
        updateBookedDateStatus('detected', data.config.bookedDate);
      } else if (data.config && data.config.mode === 'reschedule' && data.monitoring && !data.config.bookedDate) {
        updateBookedDateStatus('pending');
      }
      if (rt && document.activeElement !== rt && data.reschedule && data.reschedule.toDate && rt.value !== data.reschedule.toDate) {
        rt.value = data.reschedule.toDate;
      }
    });
  }, 1000);
}
