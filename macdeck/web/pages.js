// Paginile dedicate. Fiecare funcție primește ctx și întoarce { el, update(state), poll (ms) }.
(function () {
  'use strict';

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k];
      else if (k === 'html') el.innerHTML = attrs[k];
      else if (attrs[k] !== undefined && attrs[k] !== null && attrs[k] !== false) el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function pbtn(ctx, cls, html, fn, longFn) {
    var b = h('button', { class: 'pb ' + (cls || ''), html: html });
    ctx.press(b, function () { ctx.feedback(); fn(); }, longFn || null);
    return b;
  }
  function run(ctx, body, after) {
    return ctx.call(body).then(function (r) {
      if (!r.ok) ctx.toast(r.msg || 'Eroare', true);
      else if (r.msg && r.msg !== 'OK') ctx.toast(r.msg);
      if (after) after(r);
      ctx.refresh();
      return r;
    });
  }
  function fmtTime(sec) { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ':' + ('0' + sec % 60).slice(-2); }
  function errorBox(ctx, msg) { return h('div', { class: 'perr', text: msg }); }

  // ---------------------------------------------------------------- grafice
  function chart(canvas, series, opts) {
    opts = opts || {};
    var dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, hgt = canvas.clientHeight;
    if (!w || !hgt) return;
    canvas.width = w * dpr; canvas.height = hgt * dpr;
    var c = canvas.getContext('2d'); c.scale(dpr, dpr); c.clearRect(0, 0, w, hgt);
    var max = opts.max || 1;
    if (!opts.max) series.forEach(function (s) { s.data.forEach(function (v) { if (v > max) max = v; }); });
    c.strokeStyle = '#13201a'; c.lineWidth = 1;
    for (var g = 1; g < 4; g++) { c.beginPath(); c.moveTo(0, hgt * g / 4); c.lineTo(w, hgt * g / 4); c.stroke(); }
    series.forEach(function (s) {
      var d = s.data, n = 60; if (!d.length) return;
      c.beginPath();
      d.forEach(function (v, i) {
        var x = w - (d.length - 1 - i) * (w / (n - 1)), y = hgt - (v / max) * (hgt - 2) - 1;
        if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      });
      c.strokeStyle = s.color; c.lineWidth = 1.6; c.stroke();
      if (s.fill) {
        c.lineTo(w, hgt); c.lineTo(w - (d.length - 1) * (w / (n - 1)), hgt); c.closePath();
        var gr = c.createLinearGradient(0, 0, 0, hgt); gr.addColorStop(0, s.fill); gr.addColorStop(1, 'rgba(48,209,88,0)');
        c.fillStyle = gr; c.fill();
      }
    });
  }
  function levelColor(v, warn, crit) { return v >= crit ? '#ff453a' : v >= warn ? '#ffd60a' : '#30d158'; }
  function kb(v) { return v == null ? '–' : v >= 1024 ? (v / 1024).toFixed(1) + ' MB/s' : Math.round(v) + ' KB/s'; }

  var P = {};

  // ---------------------------------------------------------------- Spotify
  P.spotify = function (ctx) {
    var art = h('div', { class: 'sp-art' });
    var title = h('div', { class: 'sp-title', text: '–' }), artist = h('div', { class: 'sp-artist', text: '' });
    var play = pbtn(ctx, 'big', glyph('play'), function () { run(ctx, { cmd: 'playpause' }); });
    var q = h('input', { class: 'pin', type: 'search', placeholder: 'Caută în Spotify…', enterkeyhint: 'search' });
    function search() { if (q.value.trim()) { run(ctx, { cmd: 'search', q: q.value }); q.blur(); } }
    q.addEventListener('keydown', function (e) { if (e.key === 'Enter') search(); });
    var err = h('div', { class: 'perr hidden' });
    var el = h('div', { class: 'pg sp' }, [
      h('div', { class: 'sp-left' }, [art, title, artist]),
      h('div', { class: 'sp-right' }, [
        h('div', { class: 'row c' }, [
          pbtn(ctx, '', glyph('prev'), function () { run(ctx, { cmd: 'prev' }); }), play,
          pbtn(ctx, '', glyph('next'), function () { run(ctx, { cmd: 'next' }); }),
        ]),
        h('div', { class: 'row' }, [q, pbtn(ctx, 'acc', glyph('search'), search)]),
        err,
      ]),
    ]);
    return {
      el: el, poll: 1500,
      update: function (s) {
        err.classList.toggle('hidden', !s.error); err.textContent = s.error || '';
        var t = s.track;
        if (!t) { title.textContent = 'Spotify nu e deschis'; artist.textContent = 'Apasă butonul Spotify ca să-l deschizi în Chrome'; return; }
        title.textContent = t.title || '–'; artist.textContent = t.artist || '';
        art.style.backgroundImage = t.art ? 'url("' + t.art + '")' : '';
        play.innerHTML = glyph(t.playing ? 'pause' : 'play');
        play.classList.toggle('on', !!t.playing);
      },
    };
  };

  // ---------------------------------------------------------------- Google Meet
  P.meet = function (ctx) {
    var defs = [
      ['mic', 'mic', 'Microfon'], ['cam', 'camera', 'Cameră'], ['hand', 'hand', 'Ridică mâna'], ['captions', 'cc', 'Subtitrări'],
      ['chat', 'chat', 'Chat'], ['people', 'people', 'Participanți'], ['present', 'screen', 'Prezintă'], ['leave', 'phone-off', 'Ieși'],
    ];
    var btns = {};
    var status = h('div', { class: 'pnote', text: '' });
    var grid = h('div', { class: 'pgrid g4' });
    defs.forEach(function (d) {
      var b = pbtn(ctx, 'tile' + (d[0] === 'leave' ? ' danger' : ''), glyph(d[1]) + '<span>' + d[2] + '</span>', function () {
        if (d[0] === 'leave' && !confirm('Ieși din apel?')) return;
        run(ctx, { cmd: d[0] });
      });
      btns[d[0]] = b; grid.appendChild(b);
    });
    return {
      el: h('div', { class: 'pg' }, [grid, status]), poll: 1500,
      update: function (s) {
        var m = s.meet;
        status.textContent = !m ? 'Nu ești într-un apel. Pagina se deschide singură când intri într-un meeting.' : (m.title || '');
        if (!m) return;
        btns.mic.classList.toggle('off', m.mic_on === false);
        btns.mic.innerHTML = glyph(m.mic_on === false ? 'mic-off' : 'mic') + '<span>' + (m.mic_on === false ? 'Mic oprit' : 'Microfon') + '</span>';
        btns.cam.classList.toggle('off', m.cam_on === false);
        btns.cam.innerHTML = glyph('camera') + '<span>' + (m.cam_on === false ? 'Cameră oprită' : 'Cameră') + '</span>';
        btns.hand.classList.toggle('on', !!m.hand);
        btns.captions.classList.toggle('on', !!m.captions);
        btns.chat.classList.toggle('on', !!m.chat);
        btns.people.classList.toggle('on', !!m.people);
      },
    };
  };

  // ---------------------------------------------------------------- Activity Monitor
  P.activity = function (ctx) {
    function card(title) {
      var v = h('b', { text: '–' }), sub = h('small', { text: '' }), cv = h('canvas');
      var c = h('div', { class: 'am-card' }, [h('div', { class: 'am-h' }, [h('span', { text: title }), v]), cv, sub]);
      return { el: c, v: v, sub: sub, cv: cv };
    }
    var cpu = card('CPU'), mem = card('Memorie'), net = card('Rețea'), disk = card('Disc');
    var sys = h('div', { class: 'am-card am-sys' });
    var topMode = 'cpu';
    var topList = h('div', { class: 'am-top scroll' });
    var topHead = h('button', { class: 'am-h am-toggle' });
    ctx.press(topHead, function () { topMode = topMode === 'cpu' ? 'mem' : 'cpu'; ctx.feedback(); ctx.refresh(); }, null);
    var top = h('div', { class: 'am-card am-topc' }, [topHead, topList]);
    var el = h('div', { class: 'pg am' }, [cpu.el, mem.el, net.el, disk.el, sys, top]);
    return {
      el: el, poll: 1000,
      update: function (s) {
        var n = s.now || {}, hi = s.hist || {};
        cpu.v.textContent = n.cpu == null ? '–' : Math.round(n.cpu) + '%';
        cpu.v.style.color = levelColor(n.cpu || 0, 60, 85);
        cpu.sub.textContent = n.cpu_user == null ? '' : 'utilizator ' + Math.round(n.cpu_user) + '% · sistem ' + Math.round(n.cpu_sys) + '%';
        chart(cpu.cv, [{ data: hi.cpu || [], color: levelColor(n.cpu || 0, 60, 85), fill: 'rgba(48,209,88,.25)' }], { max: 100 });
        mem.v.textContent = n.mem == null ? '–' : Math.round(n.mem) + '%';
        var pc = { normal: '#30d158', 'atenție': '#ffd60a', critic: '#ff453a' }[n.pressure] || '#30d158';
        mem.v.style.color = pc;
        mem.sub.textContent = n.mem_used_gb == null ? '' : n.mem_used_gb + ' / ' + n.mem_total_gb + ' GB · presiune ' + (n.pressure || '') + (n.swap_gb ? ' · swap ' + n.swap_gb + ' GB' : '');
        chart(mem.cv, [{ data: hi.mem || [], color: pc, fill: 'rgba(48,209,88,.2)' }], { max: 100 });
        net.v.textContent = '↓ ' + kb(n.net_in);
        net.sub.textContent = '↑ ' + kb(n.net_out);
        chart(net.cv, [{ data: hi.net_in || [], color: '#30d158', fill: 'rgba(48,209,88,.18)' }, { data: hi.net_out || [], color: '#64d2ff' }]);
        disk.v.textContent = n.disk == null ? '–' : n.disk.toFixed(1) + ' MB/s';
        disk.sub.textContent = 'citire + scriere';
        chart(disk.cv, [{ data: hi.disk || [], color: '#30d158', fill: 'rgba(48,209,88,.18)' }]);
        var rows = [];
        if (n.battery != null) rows.push(['Baterie', n.battery + '%' + (n.on_ac ? ' ⚡' : '') + (n.battery_left ? ' · ' + n.battery_left : '')]);
        if (n.gpu != null) rows.push(['GPU', Math.round(n.gpu) + '%']);
        if (n.thermal) rows.push(['Termic', n.thermal === 'Nominal' ? 'normal' : n.thermal]);
        sys.innerHTML = '<div class="am-h"><span>Sistem</span></div>' + rows.map(function (r) {
          return '<div class="am-kv"><span>' + r[0] + '</span><b>' + ctx.esc(r[1]) + '</b></div>';
        }).join('') + (n.gpu_hint ? '<small class="am-hint">GPU / temperatură: vezi README (sudoers)</small>' : '');
        topHead.innerHTML = '<span>Top ' + (topMode === 'cpu' ? 'CPU' : 'memorie') + '</span><small>schimbă ⇄</small>';
        var list = (s.top || {})[topMode] || [];
        topList.innerHTML = '';
        list.forEach(function (p) {
          var r = h('button', { class: 'am-row' + (p.mine ? '' : ' sys') }, [
            h('span', { text: p.name }), h('b', { text: topMode === 'cpu' ? p.cpu.toFixed(1) + '%' : p.mem_mb + ' MB' }),
          ]);
          ctx.press(r, function () {
            if (!p.mine) return ctx.toast('Procesele de sistem nu pot fi închise', true);
            if (confirm('Închizi „' + p.name + '” (PID ' + p.pid + ')?')) run(ctx, { cmd: 'kill', pid: p.pid });
          }, null);
          topList.appendChild(r);
        });
      },
    };
  };

  // ---------------------------------------------------------------- Claude
  P.claude = function (ctx) {
    var tab = 'pinned';
    var tabs = h('div', { class: 'seg' });
    var list = h('div', { class: 'pgrid g2 scroll' });
    var last = null;
    function draw() {
      tabs.innerHTML = '';
      [['pinned', 'Pinned'], ['artifacts', 'Artefacte']].forEach(function (t) {
        tabs.appendChild(pbtn(ctx, t[0] === tab ? 'cur' : '', t[1], function () { tab = t[0]; draw(); }));
      });
      list.innerHTML = '';
      var items = (last && last[tab]) || [];
      if (!items.length) list.appendChild(h('div', { class: 'pnote', text: 'Lista e goală. Adaugă elemente din configurator → Pagini și liste → Claude.' }));
      items.forEach(function (it, i) {
        list.appendChild(pbtn(ctx, 'item', ctx.esc(it.name) + (it.prompt ? '<small>↳ ' + ctx.esc(it.prompt) + '</small>' : ''), function () {
          run(ctx, { list: tab, index: i });
        }, it.prompt ? function () { ctx.feedback(); run(ctx, { list: tab, index: i, with_prompt: false }); } : null));
      });
    }
    return {
      el: h('div', { class: 'pg' }, [tabs, list]), poll: 0,
      update: function (s) { if (JSON.stringify(s) !== JSON.stringify(last)) { last = s; draw(); } },
    };
  };

  // ---------------------------------------------------------------- Screaming Frog
  P.sfrog = function (ctx) {
    var st = null, dirty = false;
    var seg = h('div', { class: 'seg' });
    var url = h('input', { class: 'pin', type: 'url', placeholder: 'https://site.ro/', autocapitalize: 'off' });
    var lst = h('textarea', { class: 'pin', placeholder: 'Câte un URL pe rând', rows: '3' });
    var conf = h('select', { class: 'pin' });
    [url, lst, conf].forEach(function (x) { x.addEventListener('input', function () { dirty = true; }); x.addEventListener('change', save); x.addEventListener('blur', save); });
    function vals() { return { mode: st ? st.mode : 'spider', url: url.value, list: lst.value, config: conf.value }; }
    function save() { if (dirty) { dirty = false; ctx.call(Object.assign({ cmd: 'save' }, vals())); } }
    function cmd(c) { dirty = false; run(ctx, Object.assign({ cmd: c }, vals())); }
    var prog = h('div', { class: 'bar' }, [h('i')]);
    var log = h('div', { class: 'sf-log' });
    var cliBtn = pbtn(ctx, 'acc', glyph('play') + '<span>Crawl în fundal</span>', function () { cmd(st && st.cli.running ? 'cli_stop' : 'cli_start'); });
    var el = h('div', { class: 'pg sf' }, [
      h('div', { class: 'sf-l' }, [seg, url, lst, conf]),
      h('div', { class: 'sf-r' }, [
        h('div', { class: 'plabel', text: 'Fereastra Screaming Frog' }),
        h('div', { class: 'row' }, [
          pbtn(ctx, '', glyph('play') + '<span>Start</span>', function () { cmd('gui_start'); }),
          pbtn(ctx, '', glyph('pause') + '<span>Pauză</span>', function () { cmd('gui_pause'); }),
          pbtn(ctx, '', glyph('stop') + '<span>Stop</span>', function () { cmd('gui_stop'); }),
          pbtn(ctx, '', glyph('layout') + '<span>Mod</span>', function () { cmd('gui_mode'); }),
        ]),
        h('div', { class: 'plabel', text: 'Crawl în fundal (fără fereastră, export CSV)' }),
        h('div', { class: 'row' }, [cliBtn, pbtn(ctx, '', glyph('folder') + '<span>Rezultate</span>', function () { cmd('open_out'); })]),
        prog, log,
      ]),
    ]);
    return {
      el: el, poll: 1500,
      update: function (s) {
        st = s;
        seg.innerHTML = '';
        [['spider', 'Spider (un site)'], ['list', 'List (URL-uri)']].forEach(function (m) {
          seg.appendChild(pbtn(ctx, m[0] === s.mode ? 'cur' : '', m[1], function () { st.mode = m[0]; dirty = true; save(); ctx.refresh(); }));
        });
        if (document.activeElement !== url && !dirty) url.value = s.url || '';
        if (document.activeElement !== lst && !dirty) lst.value = s.list || '';
        url.classList.toggle('hidden', s.mode !== 'spider');
        lst.classList.toggle('hidden', s.mode !== 'list');
        var opts = '<option value="">Configurația implicită</option>' + (s.configs || []).map(function (c) {
          return '<option value="' + ctx.esc(c.path) + '"' + (c.path === s.config ? ' selected' : '') + '>' + ctx.esc(c.name) + '</option>';
        }).join('');
        if (conf.innerHTML !== opts && document.activeElement !== conf) conf.innerHTML = opts;
        var c = s.cli || {};
        cliBtn.innerHTML = glyph(c.running ? 'stop' : 'play') + '<span>' + (c.running ? 'Oprește crawl-ul' : 'Crawl în fundal') + '</span>';
        cliBtn.classList.toggle('on', !!c.running);
        prog.firstChild.style.width = (c.progress || 0) + '%';
        prog.classList.toggle('hidden', !c.running && c.progress == null);
        log.textContent = c.running ? (c.log || []).slice(-2).join('\n') :
          (c.exit != null ? 'Ultimul crawl s-a încheiat' + (c.exit ? ' (cod ' + c.exit + ')' : '') + '. ' : '') + (s.cli_available ? '' : 'Linia de comandă Screaming Frog nu a fost găsită.');
      },
    };
  };

  // ---------------------------------------------------------------- MeetGeek
  P.meetgeek = function (ctx) {
    var rec = pbtn(ctx, 'rec', '<i></i>', function () { run(ctx, { cmd: 'toggle' }); });
    var label = h('div', { class: 'rec-l', text: '' });
    return {
      el: h('div', { class: 'pg center' }, [rec, label]), poll: 4000,
      update: function (s) {
        rec.classList.toggle('on', !!s.recording);
        label.textContent = !s.running ? 'MeetGeek nu rulează. Apasă ca să încerci oricum.' : s.recording ? 'Înregistrează · apasă pentru Stop' : 'Apasă pentru a porni înregistrarea';
      },
    };
  };

  // ---------------------------------------------------------------- Prompt vocal
  P.voice = function (ctx) {
    var ta = h('textarea', { class: 'pin voice-ta', placeholder: 'Atinge aici, apoi 🎤 de pe tastatură ca să dictezi…' });
    var tpl = 0, chips = h('div', { class: 'chips' });
    var last = null;
    function drawChips() {
      chips.innerHTML = '';
      (last || []).forEach(function (t, i) { chips.appendChild(pbtn(ctx, i === tpl ? 'cur' : '', ctx.esc(t.label), function () { tpl = i; drawChips(); })); });
    }
    var send = pbtn(ctx, 'acc', glyph('send') + '<span>Trimite în Claude</span>', function () {
      run(ctx, { cmd: 'send', text: ta.value, template: tpl }, function (r) { if (r.ok) ta.value = ''; });
    });
    return {
      el: h('div', { class: 'pg voice' }, [ta, h('div', { class: 'row' }, [chips, send])]), poll: 0,
      update: function (s) { if (JSON.stringify(s.templates) !== JSON.stringify(last)) { last = s.templates; drawChips(); } },
    };
  };

  // ---------------------------------------------------------------- Snippets
  P.snippets = function (ctx) {
    var grid = h('div', { class: 'pgrid g3 scroll' }), last = null;
    return {
      el: h('div', { class: 'pg' }, [h('div', { class: 'pnote', text: 'Textul se lipește în aplicația din față de pe Mac.' }), grid]), poll: 0,
      update: function (s) {
        if (JSON.stringify(s.items) === JSON.stringify(last)) return;
        last = s.items; grid.innerHTML = '';
        (s.items || []).forEach(function (it, i) {
          grid.appendChild(pbtn(ctx, 'item', ctx.esc(it.label) + '<small>' + ctx.esc((it.text || '').slice(0, 70)) + '</small>', function () { run(ctx, { cmd: 'paste', index: i }); }));
        });
      },
    };
  };

  // ---------------------------------------------------------------- Pomodoro
  P.timer = function (ctx) {
    var big = h('div', { class: 'tm-big', text: '25:00' }), mode = h('div', { class: 'tm-mode' });
    var ring = h('div', { class: 'bar wide' }, [h('i')]);
    var go = pbtn(ctx, 'acc', glyph('play') + '<span>Start</span>', function () { run(ctx, { cmd: 'toggle' }); });
    return {
      el: h('div', { class: 'pg center' }, [mode, big, ring, h('div', { class: 'row c' }, [
        go, pbtn(ctx, '', glyph('reset') + '<span>Reset</span>', function () { run(ctx, { cmd: 'reset' }); }),
        pbtn(ctx, '', glyph('next') + '<span>Sari</span>', function () { run(ctx, { cmd: 'skip' }); }),
      ])]), poll: 1000,
      update: function (s) {
        var t = s.timer || {};
        big.textContent = fmtTime(t.left || 0);
        mode.textContent = (t.mode === 'break' ? '☕ Pauză' : '🎯 Lucru') + ' · runda ' + (t.round || 1);
        ring.firstChild.style.width = (t.full ? 100 * (1 - t.left / t.full) : 0) + '%';
        go.innerHTML = glyph(t.running ? 'pause' : 'play') + '<span>' + (t.running ? 'Pauză' : 'Start') + '</span>';
        big.classList.toggle('run', !!t.running);
      },
    };
  };

  // ---------------------------------------------------------------- Analizează pagina
  P.analyze = function (ctx) {
    var url = h('div', { class: 'pnote url' }), grid = h('div', { class: 'pgrid g3' }), cur = null, last = null;
    return {
      el: h('div', { class: 'pg' }, [h('div', { class: 'row' }, [url, pbtn(ctx, 'small', glyph('reset'), function () { ctx.refresh(); })]), grid]), poll: 0,
      update: function (s) {
        cur = s.url;
        url.textContent = s.url ? s.url : 'Nu găsesc un tab activ în Chrome.';
        if (JSON.stringify(s.tools) === JSON.stringify(last)) return;
        last = s.tools; grid.innerHTML = '';
        (s.tools || []).forEach(function (t, i) {
          grid.appendChild(pbtn(ctx, 'item', ctx.esc(t.label), function () { run(ctx, { cmd: 'open', index: i, url: cur }); }));
        });
      },
    };
  };

  // ---------------------------------------------------------------- Ieșire audio
  P.audio = function (ctx) {
    var grid = h('div', { class: 'pgrid g2 scroll' });
    return {
      el: h('div', { class: 'pg' }, [grid]), poll: 0,
      update: function (s) {
        grid.innerHTML = '';
        if (!s.available) { grid.appendChild(errorBox(ctx, s.hint || 'Indisponibil')); return; }
        (s.devices || []).forEach(function (d) {
          grid.appendChild(pbtn(ctx, 'item' + (d === s.current ? ' cur' : ''), glyph(/airpod|head|beats|bose|sony/i.test(d) ? 'headphones' : 'volume') + '<span>' + ctx.esc(d) + '</span>', function () { run(ctx, { cmd: 'set', name: d }); }));
        });
      },
    };
  };

  // ---------------------------------------------------------------- Ferestre
  P.windows = function (ctx) {
    var ops = [['left', 'win-left', 'Stânga'], ['right', 'win-right', 'Dreapta'], ['full', 'win-full', 'Tot ecranul'], ['center', 'win-center', 'Centru'],
      ['top', 'win-top', 'Sus'], ['bottom', 'win-bottom', 'Jos'], ['next', 'win-next', 'Alt monitor']];
    var grid = h('div', { class: 'pgrid g4' });
    ops.forEach(function (o) { grid.appendChild(pbtn(ctx, 'tile', glyph(o[1]) + '<span>' + o[2] + '</span>', function () { run(ctx, { cmd: o[0] }); })); });
    return { el: h('div', { class: 'pg' }, [grid, h('div', { class: 'pnote', text: 'Se aplică ferestrei din față de pe Mac.' })]), poll: 0, update: function () {} };
  };

  // ---------------------------------------------------------------- Num pad
  P.numpad = function (ctx) {
    var shown = h('div', { class: 'np-display' }), buf = '', clearT = null;
    var queue = Promise.resolve();   // tastele pleacă pe rând, în ordinea apăsării
    function show() { shown.textContent = buf.slice(-28) || ' '; shown.classList.toggle('empty', !buf); }
    function send(key, label) {
      if (label !== undefined) {
        clearTimeout(clearT);
        if (key === 'backspace') buf = buf.slice(0, -1);
        else if (key === 'enter' || key === 'esc' || key === 'clear') { buf += label; clearT = setTimeout(function () { buf = ''; show(); }, 900); }
        else if (label) buf += label;
        show();
      }
      queue = queue.then(function () {
        return ctx.call({ cmd: 'key', key: key }).then(function (r) { if (!r.ok) ctx.toast(r.msg || 'Eroare', true); });
      }).catch(function () { ctx.toast('Mac-ul nu răspunde', true); });
    }
    // aranjament de tastatură numerică: 5 coloane × 5 rânduri
    var keys = [
      ['clear', 'C', 'fn'], ['=', '=', 'fn'], ['/', '÷', 'op'], ['*', '×', 'op'], ['backspace', glyph('backspace'), 'fn'],
      ['7', '7'], ['8', '8'], ['9', '9'], ['-', '−', 'op'], ['tab', 'Tab', 'fn'],
      ['4', '4'], ['5', '5'], ['6', '6'], ['+', '+', 'op tall'], ['left', '←', 'fn'],
      ['1', '1'], ['2', '2'], ['3', '3'], ['right', '→', 'fn'],
      ['0', '0', 'wide'], ['.', ','], ['enter', '⏎', 'enter tall2'], ['esc', 'Esc', 'fn'],
    ];
    var grid = h('div', { class: 'np' });
    keys.forEach(function (k) {
      var b = h('button', { class: 'np-k ' + (k[2] || ''), html: k[1] });
      var echo = { clear: '', backspace: undefined, tab: '⇥', left: '', right: '', esc: '' }[k[0]];
      var label = k[0] in { clear: 1, backspace: 1, tab: 1, left: 1, right: 1, esc: 1 } ? echo : (k[0] === 'enter' ? '⏎' : k[1]);
      ctx.press(b, function () { ctx.feedback(); send(k[0], k[0] === 'backspace' ? '' : label); }, null);
      grid.appendChild(b);
    });
    var note = h('div', { class: 'pnote np-note', text: 'Tastele ajung în aplicația din față de pe Mac, ca de la o tastatură numerică.' });
    show();
    return { el: h('div', { class: 'pg np-wrap' }, [h('div', { class: 'np-top' }, [shown, note]), grid]), poll: 0, update: function () {} };
  };

  // ---------------------------------------------------------------- Notion weekly
  // Lista de task-uri din Notion:
  //   tap pe cerc        = Done / înapoi la statusul de dinainte
  //   tap pe task        = pop-up cu toate informațiile (proprietăți + conținutul paginii)
  //   swipe spre stânga  = butoane de status (Not started, In progress, Done…)
  //   apăsare lungă      = deschide task-ul în Chrome, pe Mac
  P.notion = function (ctx) {
    var sig = '', pending = {}, before = {}, last = null, openRow = null;
    var title = h('div', { class: 'nw-title', text: 'Notion' });
    var status = h('div', { class: 'nw-status', text: '' });
    var reload = pbtn(ctx, 'small', glyph('reset'), function () {
      reload.classList.add('spin');
      run(ctx, { cmd: 'refresh' }, function () { reload.classList.remove('spin'); sig = ''; });
    });
    var addBtn = pbtn(ctx, 'small nw-add', '＋', function () { showAdd(); });
    addBtn.classList.add('hidden');
    var err = h('div', { class: 'perr hidden' });
    var filters = h('div', { class: 'nw-filters hidden' });
    var list = h('div', { class: 'nw-list scroll' });
    var el = h('div', { class: 'pg nw' }, [
      h('div', { class: 'nw-bar' }, [h('div', { class: 'nw-head' }, [title, status]), addBtn, reload]), err, filters, list,
    ]);
    // filtrele (rămân alese și după închiderea aplicației)
    var flt = (function () { try { return JSON.parse(localStorage.getItem('macdeck.nw.filter')) || {}; } catch (e) { return {}; } })();
    function saveFlt() { try { localStorage.setItem('macdeck.nw.filter', JSON.stringify(flt)); } catch (e) {} }
    var FILTERS = [
      { id: 'all', label: 'Toate', test: function () { return true; } },
      { id: 'today', label: 'Azi', test: function (it) { return !it.done && (it.today || it.overdue); } },
      { id: 'late', label: 'Întârziate', test: function (it) { return !it.done && it.overdue; } },
    ];
    function passes(it) {
      if (flt.hideDone && it.done) return false;
      if (flt.status) return !!(it.status && it.status.name === flt.status);
      var f = FILTERS.filter(function (x) { return x.id === (flt.view || 'all'); })[0] || FILTERS[0];
      return f.test(it);
    }
    function drawFilters(s) {
      var items = [];
      (s.sections || []).forEach(function (sec) { items = items.concat(sec.items); });
      filters.innerHTML = '';
      filters.classList.toggle('hidden', !items.length);
      function chip(label, n, on, fn, cls) {
        var b = h('button', { class: 'nw-f' + (on ? ' on' : '') + (cls ? ' ' + cls : '') }, [label, n != null ? h('b', { text: String(n) }) : null]);
        b.addEventListener('click', function () { ctx.feedback(); fn(); saveFlt(); sig = ''; drawFilters(s); draw(s); });
        filters.appendChild(b);
      }
      FILTERS.forEach(function (f) {
        var n = items.filter(function (it) { return f.test(it) && !(flt.hideDone && it.done); }).length;
        chip(f.label, f.id === 'all' ? null : n, !flt.status && (flt.view || 'all') === f.id, function () { flt.view = f.id; delete flt.status; });
      });
      (s.statuses || []).filter(function (st) { return !st.done; }).forEach(function (st) {
        var n = items.filter(function (it) { return it.status && it.status.name === st.name; }).length;
        chip(st.name, n, flt.status === st.name, function () { if (flt.status === st.name) delete flt.status; else flt.status = st.name; });
      });
      chip(flt.hideDone ? 'Arată Done' : 'Ascunde Done', null, !!flt.hideDone, function () { flt.hideDone = !flt.hideDone; }, 'nw-f-done');
    }
    function ago(sec) { return sec < 10 ? 'acum' : sec < 60 ? 'acum ' + sec + ' s' : 'acum ' + Math.round(sec / 60) + ' min'; }
    function statuses() { return (last && last.statuses) || []; }
    function colorOf(name) { var s = statuses().filter(function (x) { return x.name === name; })[0]; return s ? s.color : 'default'; }
    function isDoneName(name) { var s = statuses().filter(function (x) { return x.name === name; })[0]; return !!(s && s.done); }
    function findItem(id) {
      var f = null;
      ((last && last.sections) || []).forEach(function (sec) { sec.items.forEach(function (it) { if (it.id === id) f = it; }); });
      return f;
    }

    // ---------- modificări (optimist: telefonul se schimbă imediat, apoi confirmă Notion)
    function after(r, undo) {
      if (!r.ok) { undo(); ctx.toast(r.msg || 'Nu s-a salvat în Notion', true); }
      else if (r.msg) ctx.toast(r.msg);
      sig = ''; setTimeout(ctx.refresh, 1200);
    }
    function toggleDone(it, repaint) {
      if (pending[it.id]) return;
      var want = !it.done, body = { cmd: 'toggle', id: it.id, kind: it.kind, done: want };
      if (want && it.status) before[it.id] = it.status.name;      // ca să-l putem readuce la „In progress” etc.
      if (!want && before[it.id]) body.restore = before[it.id];
      var old = { done: it.done, status: it.status };
      it.done = want;
      if (it.status) { var nm = want ? 'Done' : (before[it.id] || '…'); it.status = { name: nm, color: colorOf(nm) }; }
      pending[it.id] = 1; repaint();
      ctx.call(body).then(function (r) {
        delete pending[it.id];
        after(r, function () { it.done = old.done; it.status = old.status; repaint(); });
      }).catch(function () { delete pending[it.id]; it.done = old.done; it.status = old.status; repaint(); ctx.toast('Mac-ul nu răspunde', true); });
    }
    function setStatus(it, name, repaint) {
      if (pending[it.id] || (it.status && it.status.name === name)) return;
      var old = { done: it.done, status: it.status };
      if (it.status && !it.done) before[it.id] = it.status.name;
      it.status = { name: name, color: colorOf(name) }; it.done = isDoneName(name);
      pending[it.id] = 1; repaint();
      ctx.call({ cmd: 'status', id: it.id, name: name }).then(function (r) {
        delete pending[it.id];
        after(r, function () { it.done = old.done; it.status = old.status; repaint(); });
      }).catch(function () { delete pending[it.id]; it.done = old.done; it.status = old.status; repaint(); ctx.toast('Mac-ul nu răspunde', true); });
    }

    // ---------- rândul: swipe spre stânga pentru statusuri
    function closeOpen(except) { if (openRow && openRow !== except) { openRow.close(); } }
    function rowEl(it) {
      var meta = [];
      var chip = it.status ? h('span', { class: 'nw-st' }) : null;
      if (chip) meta.push(chip);
      if (it.due_label) meta.push(h('span', { class: 'nw-due' + (it.overdue && !it.done ? ' late' : '') + (it.today ? ' now' : ''), text: it.due_label }));
      if (it.note) meta.push(h('span', { class: 'nw-note', text: it.note }));
      var cb = h('i', { class: 'nw-cb' });
      var front = h('div', { class: 'nw-it' }, [cb,
        h('span', { class: 'nw-t' }, [h('span', { class: 'nw-tt', text: it.title }), meta.length ? h('small', {}, meta) : null])]);
      var acts = h('div', { class: 'nw-acts' });
      var W = 0, pos = 0;
      var row = h('div', { class: 'nw-row' }, [acts, front]);
      function paint() {
        row.classList.toggle('done', !!it.done);
        if (chip && it.status) { chip.textContent = it.status.name; chip.className = 'nw-st c-' + (it.status.color || 'default'); }
        // la swipe arătăm doar statusurile în care îl poți muta (cel curent se vede pe etichetă)
        acts.querySelectorAll('button[data-name]').forEach(function (b) { b.hidden = !!(it.status && b.dataset.name === it.status.name); });
        W = 0;
      }
      // butoanele din spate
      var sts = it.kind === 'page' ? statuses() : [];
      if (sts.length) {
        sts.forEach(function (st) {
          var b = h('button', { class: 'nw-act c-' + st.color, 'data-name': st.name, text: st.name });
          b.addEventListener('click', function () { ctx.feedback(); api.close(); setStatus(it, st.name, paint); });
          acts.appendChild(b);
        });
      } else {
        var b = h('button', { class: 'nw-act c-green', text: '✓ Done / ↺' });
        b.addEventListener('click', function () { ctx.feedback(); api.close(); toggleDone(it, paint); });
        acts.appendChild(b);
      }
      function width() { return W || (W = acts.scrollWidth); }
      function setX(x, anim) { pos = x; front.style.transition = anim ? 'transform .2s ease' : 'none'; front.style.transform = x ? 'translateX(' + x + 'px)' : ''; row.classList.toggle('open', x < 0); }
      var api = {
        close: function () { setX(0, true); if (openRow === api) openRow = null; },
        open: function () { closeOpen(api); setX(-width(), true); openRow = api; },
      };
      var g = null, longT = null;
      front.addEventListener('pointerdown', function (e) {
        g = { x: e.clientX, y: e.clientY, base: pos, mode: null, long: false, onCb: cb.contains(e.target) || e.clientX - front.getBoundingClientRect().left < 46 };
        front.classList.add('down');
        clearTimeout(longT);
        if (it.url) longT = setTimeout(function () {
          if (g && !g.mode) { g.long = true; front.classList.remove('down'); ctx.feedback(); run(ctx, { cmd: 'open', url: it.url }); }
        }, 600);
      });
      front.addEventListener('pointermove', function (e) {
        if (!g) return;
        var dx = e.clientX - g.x, dy = e.clientY - g.y;
        if (!g.mode) {
          if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) { g.mode = 'swipe'; try { front.setPointerCapture(e.pointerId); } catch (x) {} closeOpen(api); }
          else if (Math.abs(dy) > 10) g.mode = 'scroll';
          if (g.mode) { clearTimeout(longT); front.classList.remove('down'); }
        }
        if (g.mode === 'swipe') { e.preventDefault(); setX(Math.max(-width() - 30, Math.min(0, g.base + dx)), false); }
      });
      function end(e, cancelled) {
        clearTimeout(longT); front.classList.remove('down');
        var st = g; g = null;
        if (!st) return;
        if (st.mode === 'swipe') { if (pos < -width() / 3) api.open(); else api.close(); return; }
        if (cancelled || st.mode || st.long) return;
        if (pos < 0) { api.close(); return; }                       // tap pe un rând deschis = îl închide
        if (openRow) { closeOpen(); return; }
        ctx.feedback();
        if (st.onCb) toggleDone(it, paint); else showDetails(it, paint);
      }
      front.addEventListener('pointerup', function (e) { end(e, false); });
      front.addEventListener('pointercancel', function (e) { if (g && g.mode === 'swipe') { g.mode = 'swipe'; } end(e, true); });
      front.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      paint();
      return row;
    }

    // ---------- pop-up cu toate informațiile
    var pop = null;
    function closePop() { if (pop) { pop.remove(); pop = null; } }
    function showDetails(it, repaintRow) {
      closePop();
      var box = h('div', { class: 'nwp-box' });
      pop = h('div', { class: 'nwp' }, [box]);
      pop.addEventListener('click', function (e) { if (e.target === pop) closePop(); });
      (el.closest('.page') || document.body).appendChild(pop);
      var stRow = h('div', { class: 'nwp-sts' });
      function drawStatuses() {
        stRow.innerHTML = '';
        var sts = it.kind === 'page' ? statuses() : [];
        if (sts.length) sts.forEach(function (st) {
          var b = h('button', { class: 'nwp-stb c-' + st.color + (it.status && it.status.name === st.name ? ' cur' : ''), text: st.name });
          b.addEventListener('click', function () {
            ctx.feedback();
            setStatus(it, st.name, function () { repaintRow(); drawStatuses(); });
          });
          stRow.appendChild(b);
        });
        else {
          var b = h('button', { class: 'nwp-stb c-green' + (it.done ? ' cur' : ''), text: it.done ? '↺ Redeschide' : '✓ Done' });
          b.addEventListener('click', function () { ctx.feedback(); toggleDone(it, function () { repaintRow(); drawStatuses(); }); });
          stRow.appendChild(b);
        }
      }
      drawStatuses();
      var body = h('div', { class: 'nwp-body' }, [h('div', { class: 'nwp-load', text: 'Se încarcă detaliile din Notion…' })]);
      var openBtn = h('button', { class: 'nwp-btn acc', text: 'Deschide în Notion (pe Mac)' });
      openBtn.addEventListener('click', function () { ctx.feedback(); run(ctx, { cmd: 'open', url: it.url }); });
      var closeBtn = h('button', { class: 'nwp-x', html: '✕' });
      closeBtn.addEventListener('click', closePop);
      box.appendChild(h('div', { class: 'nwp-head' }, [h('h3', { text: it.title }), closeBtn]));
      box.appendChild(stRow);
      box.appendChild(body);
      box.appendChild(h('div', { class: 'nwp-foot' }, [it.url ? openBtn : null]));
      var mine = pop;
      ctx.call({ cmd: 'details', id: it.id, kind: it.kind }).then(function (r) {
        if (pop !== mine) return;
        body.innerHTML = '';
        if (!r.ok || !r.data) { body.appendChild(h('div', { class: 'perr', text: r.msg || 'Nu pot citi detaliile din Notion' })); return; }
        var d = r.data;
        if (d.status && it.status && d.status.name !== it.status.name && !pending[it.id]) {   // între timp s-a schimbat în Notion
          it.status = d.status; it.done = !!d.done; repaintRow(); drawStatuses();
        }
        if (d.title && d.title !== it.title) box.querySelector('h3').textContent = d.title;
        var props = (d.props || []).filter(function (p) { return p.name !== d.status_prop; });
        if (props.length) {
          var tbl = h('div', { class: 'nwp-props' });
          props.forEach(function (p) {
            var val;
            if (p.color) val = h('span', { class: 'nw-st c-' + p.color, text: p.text || '—' });
            else if (p.chips && p.chips.length) val = h('span', {}, p.chips.map(function (c) { return h('span', { class: 'nw-st c-' + c.color, text: c.text }); }));
            else val = h('span', { class: p.text ? '' : 'nwp-empty', text: p.text || '—' });
            tbl.appendChild(h('div', { class: 'nwp-k', text: p.name }));
            tbl.appendChild(h('div', { class: 'nwp-v' }, [val]));
          });
          body.appendChild(tbl);
        }
        var content = d.content || [];
        if (content.length) {
          var c = h('div', { class: 'nwp-content' });
          content.forEach(function (b) {
            var pad = { style: 'margin-left:' + (b.depth * 16) + 'px' };
            if (b.t === 'divider') return c.appendChild(h('hr', pad));
            var cls = 'nwp-b ' + b.t, pre = '';
            if (b.t === 'bulleted_list_item') pre = '• ';
            if (b.t === 'numbered_list_item') pre = (b.n || 1) + '. ';
            if (b.t === 'to_do') pre = b.checked ? '☑︎ ' : '☐ ';
            if (b.t === 'toggle') pre = '▸ ';
            if (b.icon) pre = b.icon + ' ';
            var x = h('div', Object.assign({ class: cls + (b.checked ? ' checked' : '') }, pad), [pre + (b.text || '')]);
            c.appendChild(x);
          });
          body.appendChild(h('div', { class: 'nwp-sec', text: 'Conținut' }));
          body.appendChild(c);
        } else if (!props.length) {
          body.appendChild(h('div', { class: 'nwp-empty', text: 'Task-ul nu are alte informații.' }));
        }
        if (d.created || d.edited) body.appendChild(h('div', { class: 'nwp-meta', text: (d.created ? 'Creat ' + d.created : '') + (d.edited ? ' · modificat ' + d.edited : '') }));
      }).catch(function () { if (pop === mine) { body.innerHTML = ''; body.appendChild(h('div', { class: 'perr', text: 'Mac-ul nu răspunde' })); } });
    }

    function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
    function showAdd() {
      if (!last || last.mode !== 'db') return;
      closePop();
      var opt = last.add || {}, chosen = opt.status || null, due = '';
      var box = h('div', { class: 'nwp-box' });
      pop = h('div', { class: 'nwp' }, [box]);
      pop.addEventListener('click', function (e) { if (e.target === pop) closePop(); });
      (el.closest('.page') || document.body).appendChild(pop);
      var closeBtn = h('button', { class: 'nwp-x', html: '✕' });
      closeBtn.addEventListener('click', closePop);
      var name = h('input', { class: 'nwp-in', type: 'text', placeholder: 'Ce ai de făcut?', enterkeyhint: 'done', autocomplete: 'off' });
      var body = h('div', { class: 'nwp-body' });
      body.appendChild(name);
      // status
      var sts = (last.statuses || []);
      if (sts.length) {
        var stRow = h('div', { class: 'nwp-sts' });
        var drawSt = function () {
          stRow.innerHTML = '';
          sts.forEach(function (st) {
            var b = h('button', { class: 'nwp-stb c-' + st.color + (chosen === st.name ? ' cur' : ''), text: st.name });
            b.addEventListener('click', function () { ctx.feedback(); chosen = st.name; drawSt(); });
            stRow.appendChild(b);
          });
        };
        drawSt();
        body.appendChild(h('div', { class: 'nwp-sec', text: 'Status' }));
        body.appendChild(stRow);
      }
      // termen
      if (opt.date) {
        var dRow = h('div', { class: 'nwp-sts' });
        var dIn = h('input', { class: 'nwp-in nwp-date', type: 'date' });
        var t = new Date(), tm = new Date(t.getTime() + 864e5), mon = new Date(t.getTime() + ((8 - t.getDay()) % 7 || 7) * 864e5);
        var quick = [['Fără', ''], ['Azi', ymd(t)], ['Mâine', ymd(tm)], ['Luni', ymd(mon)]];
        var drawD = function () {
          dRow.innerHTML = '';
          quick.forEach(function (q) {
            var b = h('button', { class: 'nwp-stb c-default' + (due === q[1] ? ' cur' : ''), text: q[0] });
            b.addEventListener('click', function () { ctx.feedback(); due = q[1]; dIn.value = due; drawD(); });
            dRow.appendChild(b);
          });
          dRow.appendChild(dIn);
        };
        dIn.addEventListener('change', function () { due = dIn.value || ''; drawD(); });
        drawD();
        body.appendChild(h('div', { class: 'nwp-sec', text: 'Termen' }));
        body.appendChild(dRow);
      }
      var note = null;
      if (opt.note) {
        note = h('textarea', { class: 'nwp-in', rows: '2', placeholder: 'Comentariu (opțional)' });
        body.appendChild(h('div', { class: 'nwp-sec', text: 'Comentariu' }));
        body.appendChild(note);
      }
      var save = h('button', { class: 'nwp-btn acc', text: 'Adaugă în Notion' });
      function submit() {
        var t = name.value.trim();
        if (!t) { name.focus(); ctx.toast('Scrie numele task-ului', true); return; }
        save.disabled = true; save.textContent = 'Se adaugă…';
        ctx.call({ cmd: 'create', title: t, status: chosen, due: due, note: note ? note.value : '' }).then(function (r) {
          if (!r.ok) { save.disabled = false; save.textContent = 'Adaugă în Notion'; ctx.toast(r.msg || 'Nu s-a putut adăuga', true); return; }
          ctx.feedback(); ctx.toast(r.msg || 'Adăugat'); closePop(); sig = ''; ctx.refresh();
        }).catch(function () { save.disabled = false; save.textContent = 'Adaugă în Notion'; ctx.toast('Mac-ul nu răspunde', true); });
      }
      save.addEventListener('click', submit);
      name.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
      box.appendChild(h('div', { class: 'nwp-head' }, [h('h3', { text: 'Task nou în ' + (last.title || 'Notion') }), closeBtn]));
      box.appendChild(body);
      box.appendChild(h('div', { class: 'nwp-foot' }, [save]));
      setTimeout(function () { name.focus(); }, 60);
    }

    function draw(s) {
      var top = list.scrollTop;
      list.innerHTML = ''; openRow = null;
      var any = false;
      (s.sections || []).forEach(function (sec) {
        if (sec.title) list.appendChild(h('div', { class: 'nw-sec', text: sec.title }));
        sec.items.forEach(function (it) { if (!passes(it)) return; any = true; list.appendChild(rowEl(it)); });
      });
      var filtered = flt.status || flt.hideDone || (flt.view && flt.view !== 'all');
      if (!any) list.appendChild(h('div', { class: 'nw-msg', text: filtered ? 'Niciun task la filtrul ales.' : 'Niciun task. 🎉' }));
      list.scrollTop = top;
    }
    function message(txt) { list.innerHTML = ''; list.appendChild(h('div', { class: 'nw-msg', text: txt })); sig = ''; }

    return {
      el: el, poll: 4000,
      update: function (s) {
        if (!document.body.contains(el)) closePop();
        err.classList.toggle('hidden', !s.error); err.textContent = s.error || '';
        if (s.setup) {
          title.textContent = 'Notion'; status.textContent = '';
          return message(s.setup === 'token'
            ? 'Lipsește token-ul Notion. Pe Mac, deschide configuratorul → Pagini și liste → Notion weekly și lipește token-ul integrării.'
            : 'Lipsește numele bazei de date. Pe Mac, deschide configuratorul → Pagini și liste → Notion weekly.');
        }
        if (!s.sections) {
          status.textContent = s.loading ? 'se încarcă din Notion…' : '';
          if (!s.error) message('Se încarcă task-urile din Notion…'); else { list.innerHTML = ''; sig = ''; }
          return;
        }
        title.textContent = s.title || 'Notion';
        addBtn.classList.toggle('hidden', s.mode !== 'db');
        status.textContent = s.open + ' de făcut' + (s.total ? ' din ' + s.total : '') + ' · ' +
          (s.loading ? 'se actualizează…' : 'actualizat ' + ago(s.age || 0));
        var nsig = JSON.stringify([s.sections, s.statuses]);
        // nu redesenăm cât timp un rând e tras / deschis sau o modificare e pe drum
        if (nsig === sig || Object.keys(pending).length || openRow) return;
        sig = nsig; last = s; drawFilters(s); draw(s);
      },
    };
  };

  window.DeckPages = P;
})();
