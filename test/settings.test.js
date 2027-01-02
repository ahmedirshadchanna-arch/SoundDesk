// Checks that the recording controls reach state.settings, which the recorder reads.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8');

// The settings functions, from the helper up to the end of loadSettings()
function settingsCode() {
  const start = html.indexOf('// Copy the recording controls');
  let i = html.indexOf('{', html.indexOf('function loadSettings()'));
  for (let depth = 0; ; i++) {
    if (html[i] === '{') depth++;
    else if (html[i] === '}' && --depth === 0) break;
  }
  return html.slice(start, i + 1);
}

const toggles = {
  noiseToggle: 'noiseSuppression', echoToggle: 'echoCancellation', agcToggle: 'autoGainControl',
  splitToggle: 'splitHourly', notifToggle: 'notifications'
};

// A minimal stand-in for the page: switches start on, storage is shared between "restarts"
function app(store) {
  const els = {};
  const el = id => {
    if (!els[id]) {
      const e = { value: 'audio/webm;codecs=opus', on: true, dataset: {} };
      e.classList = {
        contains: () => e.on,
        toggle: (name, force) => { e.on = force ?? !e.on; },
        add: () => { e.on = true; }
      };
      els[id] = e;
    }
    return els[id];
  };
  const context = {
    state: {
      settings: { bitrate: 192000, format: 'audio/webm;codecs=opus', noiseSuppression: true,
        echoCancellation: true, autoGainControl: true, splitHourly: true, notifications: true },
      schedule: {}
    },
    document: { getElementById: el, querySelectorAll: () => [] },
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
    startScheduleChecker() {}
  };
  vm.runInNewContext(settingsCode(), context);
  return { context, el };
}

function changeEverything({ el }) {
  for (const id in toggles) el(id).on = false;
  el('formatSelect').value = 'audio/ogg;codecs=opus';
}

function assertChanged({ context }) {
  for (const key of Object.values(toggles)) assert.strictEqual(context.state.settings[key], false, key);
  assert.strictEqual(context.state.settings.format, 'audio/ogg;codecs=opus');
}

test('changing a control takes effect immediately', () => {
  const a = app({});
  changeEverything(a);
  a.context.saveSettings();
  assertChanged(a);
});

test('saved controls are restored after a restart', () => {
  const store = {};
  const first = app(store);
  changeEverything(first);
  first.context.saveSettings();
  const second = app(store);
  second.context.loadSettings();
  assertChanged(second);
});
