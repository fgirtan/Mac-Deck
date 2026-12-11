// Mac Deck: indicator în bara de sus a Mac-ului (lângă ceas).
// Arată dacă serverul rulează și are butoane pentru pornire, repornire, oprire, configurator, actualizare.
// Pornit de LaunchAgent-ul ro.macdeck.menubar:  osascript -l JavaScript menubar.js <python> <folder-aplicație>
ObjC.import('Cocoa');

var PY = '/usr/bin/python3', APPDIR = '', HOME = $.NSHomeDirectory().js;
var LOG = HOME + '/.macdeck/macdeck.log';
var LAUNCHER = HOME + '/Applications/Mac Deck.app';
var sa = Application.currentApplication();
sa.includeStandardAdditions = true;

function q(s) { return "'" + String(s).replace(/'/g, "'\\''") + "'"; }
function sh(cmd) { try { return sa.doShellScript(cmd); } catch (e) { return ''; } }
function bg(cmd) { sh('(' + cmd + ') >/dev/null 2>&1 &'); }
function macdeck(arg) { bg('cd ' + q(APPDIR) + ' && ' + q(PY) + ' -m macdeck ' + arg); }

// starea serverului, din configurator (doar de pe Mac)
function info() {
  var out = sh("curl -s --max-time 1 -X POST -H 'Content-Type: application/json' -d '{}' http://127.0.0.1:8765/api/admin/info");
  if (!out) return null;
  try { return JSON.parse(out).info || {}; } catch (e) { return null; }
}

// ---------------------------------------------------------------- acțiuni din meniu
var ACTIONS = {
  config: function () { bg('open http://127.0.0.1:8765/config'); },
  start: function () { macdeck('--start'); later(2); },
  restart: function () { macdeck('--restart'); later(3); },
  stop: function () { macdeck('--stop'); later(1.5); },
  update: function () { bg('open -g -a ' + q(LAUNCHER) + ' --args update'); later(8); },
  log: function () { bg('open -a TextEdit ' + q(LOG)); },
  copy: function () { if (state.info && state.info.deck) { sa.setTheClipboardTo(state.info.deck); } },
  quit: function () { $.NSApplication.sharedApplication.terminate(null); },
};
var TAGS = Object.keys(ACTIONS);

ObjC.registerSubclass({
  name: 'MacDeckMenu',
  methods: {
    'act:': { types: ['void', ['id']], implementation: function (sender) {
      var fn = ACTIONS[TAGS[sender.tag]];
      if (fn) fn();
    } },
    'tick:': { types: ['void', ['id']], implementation: function () { refresh(); } },
  },
});
var handler = $.MacDeckMenu.alloc.init;

// ---------------------------------------------------------------- meniul
var bar = $.NSStatusBar.systemStatusBar.statusItemWithLength(-1);   // NSVariableStatusItemLength
var menu = $.NSMenu.alloc.init;
menu.autoenablesItems = false;
bar.menu = menu;
var state = { up: null, info: null };

function symbol(name) {   // iconițe SF Symbols (macOS 11+); altfel, text
  try {
    var img = $.NSImage.imageWithSystemSymbolNameAccessibilityDescription(name, 'Mac Deck');
    if (img && !img.isNil()) { img.template = true; return img; }
  } catch (e) {}
  return null;
}
var ICON_UP = symbol('square.grid.3x3.fill'), ICON_DOWN = symbol('exclamationmark.triangle');

function add(title, action) {
  var it = $.NSMenuItem.alloc.initWithTitleActionKeyEquivalent(title, action ? 'act:' : null, '');
  if (action) { it.target = handler; it.tag = TAGS.indexOf(action); } else it.enabled = false;
  menu.addItem(it);
}
function sep() { menu.addItem($.NSMenuItem.separatorItem); }

function draw() {
  var i = state.info, up = state.up;
  if (ICON_UP) { bar.button.image = up ? ICON_UP : ICON_DOWN; bar.button.title = ''; }
  else bar.button.title = up ? 'Deck' : 'Deck !';
  menu.removeAllItems;
  add(up ? '● Mac Deck rulează' : '○ Mac Deck e oprit');
  if (up && i) {
    add('Telefoane conectate acum: ' + (i.connected || 0));
    if (i.code) add((i.no_code ? 'Cod de asociere (dacă e cerut): ' : 'Cod de asociere: ') + i.code);
    if (i.ip) add('IP-ul Mac-ului: ' + i.ip);
  }
  sep();
  if (up) {
    add('Deschide configuratorul', 'config');
    if (i && i.deck) add('Copiază adresa pentru iPhone', 'copy');
    add('Repornește serverul', 'restart');
    add('Oprește serverul', 'stop');
  } else {
    add('Pornește serverul', 'start');
  }
  add('Caută actualizări', 'update');
  add('Deschide jurnalul', 'log');
  sep();
  add('Închide indicatorul', 'quit');
}

function refresh() {
  var i = info();
  state.up = !!i;
  state.info = i;
  draw();
}
function later(sec) {
  $.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(sec, handler, 'tick:', null, false);
}

function run(argv) {
  if (argv && argv.length > 0) PY = argv[0];
  if (argv && argv.length > 1) APPDIR = argv[1];
  if (!APPDIR) APPDIR = HOME + '/.macdeck/app';
  var app = $.NSApplication.sharedApplication;
  app.setActivationPolicy(1);   // NSApplicationActivationPolicyAccessory: fără iconiță în Dock
  refresh();
  $.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(5, handler, 'tick:', null, true);
  app.run;
}
