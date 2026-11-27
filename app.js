/* SIMALUMNI — Sistem Informasi Alumni MTS FT Universitas Janabadra
 * Website statis (GitHub Pages). Data disimpan di Google Sheet melalui Apps Script. */
(function () {
  'use strict';

  var VERSI_WEB = '1.2.0';
  var CFG = window.SIMALUMNI_CONFIG || {};
  var LS_TOKEN = 'simalumni_token', LS_USER = 'simalumni_user';
  var S = {
    token: ls(LS_TOKEN), user: jsonParse(ls(LS_USER)), info: null,
    me: null, tab: 'pribadi', dirty: false,
    adm: null, admFilter: { q: '', konsentrasi: '', lulus: '', status: '', verifikasi: '', lengkap: '', sort: 'nama' },
    dash: { lulus: '', konsentrasi: '', verif: false }
  };
  var BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var BULAN_PANJANG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

  /* ------------------------------ util ------------------------------ */
  function ls(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); }
    catch (e) { return null; }
  }
  function jsonParse(s) { try { return JSON.parse(s); } catch (e) { return null; } }
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function app() { return $('#app'); }
  function opsi(o) { return typeof o === 'string' ? (S.info.opsi[o] || []) : (o || []); }
  function fmtBulan(v) { var m = /^(\d{4})-(\d{2})$/.exec(v || ''); return m ? BULAN[Number(m[2]) - 1] + ' ' + m[1] : (v || ''); }
  function fmtTgl(v) {
    if (!v) return '';
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(v);
    if (!m) return v;
    return Number(m[3]) + ' ' + BULAN[Number(m[2]) - 1] + ' ' + m[1] + (m[4] ? ', ' + m[4] + '.' + m[5] : '');
  }
  function tahunLulus(p) { return (p.lulus || '').slice(0, 4); }
  function inisial(n) { return String(n || '?').replace(/[^A-Za-z ]/g, '').split(/\s+/).filter(String).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase() || '?'; }
  function avatar(url, nama, cls) {
    return url ? '<img class="avatar ' + (cls || '') + '" src="' + esc(url) + '" alt="" referrerpolicy="no-referrer" onerror="this.outerHTML=\'<span class=&quot;avatar ini ' + (cls || '') + '&quot;>' + esc(inisial(nama)) + '</span>\'">'
      : '<span class="avatar ini ' + (cls || '') + '">' + esc(inisial(nama)) + '</span>';
  }
  function bulanSejak(iso) {
    if (!iso) return Infinity;
    var d = new Date(iso.slice(0, 10)); if (isNaN(d)) return Infinity;
    return (Date.now() - d.getTime()) / (30.44 * 86400000);
  }
  function badgeVerif(v) {
    var c = v === 'Terverifikasi' ? 'ok' : v === 'Ditolak' ? 'bad' : 'wait';
    var ic = v === 'Terverifikasi' ? '✓' : v === 'Ditolak' ? '✕' : '…';
    return '<span class="badge ' + c + '">' + ic + ' ' + esc(v || 'Menunggu') + '</span>';
  }
  function progress(p, small) {
    var c = p >= 100 ? 'full' : p >= 50 ? 'mid' : 'low';
    return '<span class="prog ' + (small ? 'sm ' : '') + c + '" title="Kelengkapan ' + p + '%"><span style="width:' + p + '%"></span></span><span class="prog-n">' + p + '%</span>';
  }

  function toast(msg, jenis) {
    var t = $('#toast');
    t.textContent = msg; t.className = 'toast show ' + (jenis || '');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.className = 'toast'; }, jenis === 'err' ? 6000 : 3200);
  }

  function modal(html, opts) {
    opts = opts || {};
    var root = $('#modal-root');
    var el = document.createElement('div');
    el.className = 'modal-wrap';
    el.innerHTML = '<div class="modal ' + (opts.wide ? 'wide' : '') + '" role="dialog" aria-modal="true"><button class="modal-x" aria-label="Tutup">×</button>' + html + '</div>';
    root.appendChild(el);
    document.body.classList.add('noscroll');
    function close() { el.remove(); if (!root.children.length) document.body.classList.remove('noscroll'); }
    el.addEventListener('mousedown', function (e) { if (e.target === el && !opts.sticky) close(); });
    $('.modal-x', el).onclick = close;
    var first = $('input:not([type=hidden]),select,textarea', el); if (first && !opts.nofocus) setTimeout(function () { first.focus(); }, 30);
    return { el: el, close: close };
  }

  function konfirmasi(judul, teks, tombol, bahaya) {
    return new Promise(function (res) {
      var m = modal('<h3>' + esc(judul) + '</h3><p>' + teks + '</p><div class="actions"><button class="btn ghost" data-x>Batal</button><button class="btn ' + (bahaya ? 'danger' : 'primary') + '" data-ok>' + esc(tombol || 'Ya') + '</button></div>', { nofocus: true });
      $('[data-x]', m.el).onclick = function () { m.close(); res(false); };
      $('[data-ok]', m.el).onclick = function () { m.close(); res(true); };
    });
  }

  function busy(btn, on, teks) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spin"></span>' + esc(teks || 'Memproses…'); }
    else { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }
  }

  function unduh(nama, isi, mime) {
    var blob = new Blob([isi], { type: mime || 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nama;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function csv(rows) {
    return '﻿' + rows.map(function (r) { return r.map(function (x) { return '"' + String(x === undefined || x === null ? '' : x).replace(/"/g, '""') + '"'; }).join(';'); }).join('\r\n');
  }

  /* ------------------------------ API ------------------------------ */
  function api(action, data) {
    if (!CFG.API_URL || /GANTI_DENGAN/.test(CFG.API_URL)) return Promise.reject(new Error('URL API belum diatur di config.js. Lihat README, Langkah C.'));
    return fetch(CFG.API_URL, { method: 'POST', body: JSON.stringify({ action: action, data: data || {}, token: S.token || '' }), redirect: 'follow' })
      .then(function (r) { return r.text(); })
      .then(function (t) {
        var j;
        try { j = JSON.parse(t); } catch (e) { throw new Error('Respons server tidak valid. Pastikan Web App di-deploy dengan akses "Siapa saja" dan URL berakhiran /exec.'); }
        if (!j.ok) {
          if (j.sesi) { logout(true); }
          throw new Error(j.error || 'Terjadi kesalahan.');
        }
        return j.data;
      }, function (e) {
        if (e instanceof TypeError) throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
        throw e;
      });
  }

  function setSesi(token, user) {
    S.token = token; S.user = user;
    ls(LS_TOKEN, token); ls(LS_USER, JSON.stringify(user));
  }
  function logout(kedaluwarsa) {
    S.token = null; S.user = null; S.me = null; S.adm = null;
    ls(LS_TOKEN, null); ls(LS_USER, null);
    if (kedaluwarsa) toast('Sesi berakhir. Silakan masuk kembali.', 'err');
    location.hash = '#/masuk';
  }

  /* ------------------------------ Router ------------------------------ */
  var ROUTES = [
    [/^\/masuk$/, viewMasuk, 'publik'],
    [/^\/daftar$/, function () { viewMasuk('daftar'); }, 'publik'],
    [/^\/lupa$/, function () { viewMasuk('lupa'); }, 'publik'],
    [/^\/reset\/(.+)$/, viewReset, 'publik'],
    [/^\/profil$/, viewProfil, 'alumni'],
    [/^\/alumni$/, viewPublik, 'bebas'],
    [/^\/direktori$/, viewDirektori, 'semua'],
    [/^\/akun$/, viewAkun, 'semua'],
    [/^\/admin$/, viewDashboard, 'admin'],
    [/^\/admin\/alumni$/, viewAdminAlumni, 'admin'],
    [/^\/admin\/alumni\/([^/]+)$/, viewAdminDetail, 'admin'],
    [/^\/admin\/alumni\/([^/]+)\/ubah$/, viewAdminUbah, 'admin'],
    [/^\/admin\/impor$/, viewImpor, 'admin'],
    [/^\/admin\/pengguna$/, viewPengguna, 'admin'],
    [/^\/admin\/log$/, viewLog, 'admin']
  ];

  function beranda() { return S.user ? (S.user.role === 'admin' ? '#/admin' : '#/profil') : '#/masuk'; }

  function route() {
    var full = (location.hash || '').replace(/^#/, '') || '/';
    var path = full.split('?')[0];
    if (S.dirty && route._last && route._last !== full) {
      if (!confirm('Ada perubahan yang belum disimpan. Tinggalkan halaman ini?')) { history.replaceState(null, '', '#' + route._last); return; }
      S.dirty = false;
    }
    route._last = full;
    for (var i = 0; i < ROUTES.length; i++) {
      var m = ROUTES[i][0].exec(path);
      if (!m) continue;
      var akses = ROUTES[i][2];
      if (akses === 'bebas') { /* terbuka untuk siapa saja */ }
      else if (akses === 'publik') { if (S.user && !/^\/reset/.test(path)) { location.hash = beranda(); return; } }
      else if (!S.user) { location.hash = '#/masuk'; return; }
      else if (akses !== 'semua' && S.user.role !== akses) { location.hash = beranda(); return; }
      renderChrome(path);
      window.scrollTo(0, 0);
      try { ROUTES[i][1].apply(null, m.slice(1)); } catch (e) { console.error(e); app().innerHTML = errBox(e.message); }
      return;
    }
    location.hash = beranda();
  }

  function renderChrome(path) {
    var bar = $('#topbar');
    document.body.classList.toggle('umum', path === '/alumni');
    if (!S.user) { bar.hidden = true; document.body.classList.toggle('publik', path !== '/alumni'); return; }
    document.body.classList.remove('publik');
    bar.hidden = false;
    var items = S.user.role === 'admin'
      ? [['#/admin', 'Dashboard'], ['#/admin/alumni', 'Data Alumni'], ['#/admin/impor', 'Impor'], ['#/admin/pengguna', 'Admin'], ['#/admin/log', 'Aktivitas'], ['#/alumni', 'Dashboard Publik']]
      : [['#/profil', 'Profil Saya'], ['#/direktori', 'Direktori Alumni'], ['#/alumni', 'Dashboard Publik']];
    $('#nav').innerHTML = items.map(function (it) {
      var aktif = ('#' + path) === it[0] || (it[0] === '#/admin/alumni' && /^\/admin\/alumni\//.test(path));
      return '<a href="' + it[0] + '" class="' + (aktif ? 'on' : '') + '">' + it[1] + '</a>';
    }).join('');
    $('#usermenu').innerHTML = '<a href="#/akun" class="who ' + (path === '/akun' ? 'on' : '') + '" title="Akun"><span class="who-n">' + esc(S.user.nama) + '</span><small>' + (S.user.role === 'admin' ? 'Admin prodi' : 'Alumni · ' + esc(S.user.username)) + '</small></a><button class="btn ghost sm" id="btnKeluar">Keluar</button>';
    $('#btnKeluar').onclick = function () {
      if (S.dirty && !confirm('Ada perubahan yang belum disimpan. Tetap keluar?')) return;
      S.dirty = false; logout();
    };
  }

  function errBox(msg, retry) {
    return '<div class="card err-card"><h3>Terjadi kendala</h3><p>' + esc(msg) + '</p>' + (retry ? '<button class="btn primary" onclick="location.reload()">Muat ulang</button>' : '') + '</div>';
  }
  function loading(teks) { return '<div class="loading"><span class="spin dark"></span>' + esc(teks || 'Memuat data…') + '</div>'; }

  /* ------------------------------ Form generik ------------------------------ */
  function tahunOpsi(min) {
    var y = new Date().getFullYear() + 1, out = [];
    for (; y >= (min || 1970); y--) out.push(String(y));
    return out;
  }

  function fieldHTML(f, v, ctx) {
    ctx = ctx || {};
    v = v === undefined || v === null ? '' : String(v);
    var id = (ctx.pre || 'f') + '_' + f.k;
    var req = f.req ? ' <span class="req" title="Wajib untuk kelengkapan">*</span>' : '';
    var dis = f.ro && !ctx.admin ? ' disabled' : '';
    var ph = f.ph ? ' placeholder="' + esc(f.ph) + '"' : '';
    var mx = f.max && f.t !== 'number' ? ' maxlength="' + f.max + '"' : '';
    var inp = '', lebar = '';
    switch (f.t) {
      case 'textarea':
        inp = '<textarea id="' + id + '" name="' + f.k + '" rows="3"' + ph + mx + dis + '>' + esc(v) + '</textarea>'; lebar = ' full'; break;
      case 'select':
        inp = '<select id="' + id + '" name="' + f.k + '"' + dis + '><option value="">— pilih —</option>' + opsi(f.o).map(function (o) { return '<option' + (o === v ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>'; break;
      case 'radio':
        inp = '<div class="chips" role="radiogroup">' + opsi(f.o).map(function (o, i) { return '<label class="chip"><input type="radio" name="' + f.k + '" value="' + esc(o) + '"' + (o === v ? ' checked' : '') + dis + '><span>' + esc(o) + '</span></label>'; }).join('') + '</div>'; break;
      case 'multi':
        var sel = v.split(/\s*;\s*/);
        inp = '<div class="chips multi">' + opsi(f.o).map(function (o) { return '<label class="chip"><input type="checkbox" name="' + f.k + '" value="' + esc(o) + '"' + (sel.indexOf(o) >= 0 ? ' checked' : '') + dis + '><span>' + esc(o) + '</span></label>'; }).join('') + '</div>'; lebar = ' full'; break;
      case 'rating':
        inp = ratingHTML(f.k, v, f.o || 'skala', dis); break;
      case 'foto':
        return '<div class="field full foto-field" data-k="' + f.k + '"><label>' + esc(f.l) + req + '</label><div class="foto-row">' + avatar(v, ctx.nama, 'xl') +
          '<div><button type="button" class="btn primary-soft sm" data-foto>' + (v ? 'Ganti foto' : 'Unggah foto') + '</button>' +
          '<div class="hint">Pas foto formal yang menampakkan wajah dengan jelas, format JPG/PNG. Foto otomatis diperkecil sebelum diunggah. Foto tampil di Direktori Alumni bila Anda mengizinkan.</div></div></div></div>';
      case 'consent':
        return '<div class="field full consent" data-k="' + f.k + '"' + ifAttr(f) + '><label class="check"><input type="checkbox" name="' + f.k + '"' + (v ? ' checked' : '') + dis + '><span>' + esc(f.l) + req + '</span></label>' + (v && v !== 'Ya' ? '<div class="hint">Disetujui ' + esc(fmtTgl(v)) + '</div>' : '') + '</div>';
      case 'check':
        return '<div class="field" data-k="' + f.k + '"' + ifAttr(f) + '><label class="check"><input type="checkbox" name="' + f.k + '"' + (v === 'Ya' ? ' checked' : '') + dis + '><span>' + esc(f.l) + '</span></label></div>';
      case 'month':
        var mm = /^(\d{4})-(\d{2})$/.exec(v) || [];
        inp = '<div class="duo" data-month="' + f.k + '"><select data-part="m"' + dis + ' aria-label="Bulan"><option value="">Bulan</option>' + BULAN_PANJANG.map(function (b, i) { var x = (i < 9 ? '0' : '') + (i + 1); return '<option value="' + x + '"' + (x === mm[2] ? ' selected' : '') + '>' + b + '</option>'; }).join('') +
          '</select><select data-part="y"' + dis + ' aria-label="Tahun"><option value="">Tahun</option>' + tahunOpsi(1970).map(function (y) { return '<option' + (y === mm[1] ? ' selected' : '') + '>' + y + '</option>'; }).join('') + '</select></div>'; break;
      case 'year':
        inp = '<select id="' + id + '" name="' + f.k + '"' + dis + '><option value="">— tahun —</option>' + tahunOpsi(1970).map(function (y) { return '<option' + (y === v ? ' selected' : '') + '>' + y + '</option>'; }).join('') + '</select>'; break;
      case 'number':
        inp = '<input id="' + id + '" name="' + f.k + '" type="number" inputmode="decimal"' + (f.min !== undefined ? ' min="' + f.min + '"' : '') + (f.max !== undefined ? ' max="' + f.max + '"' : '') + ' step="' + (f.step || 'any') + '" value="' + esc(v) + '"' + ph + dis + '>'; break;
      default:
        var typ = { email: 'email', tel: 'tel', url: 'url', date: 'date' }[f.t] || 'text';
        inp = '<input id="' + id + '" name="' + f.k + '" type="' + typ + '" value="' + esc(v) + '"' + ph + mx + dis + (typ === 'tel' ? ' inputmode="tel"' : '') + (typ === 'email' ? ' autocomplete="email"' : '') + '>';
    }
    return '<div class="field' + lebar + '" data-k="' + f.k + '"' + ifAttr(f) + '><label for="' + id + '">' + esc(f.l) + req + '</label>' + inp + '</div>';
  }
  function ifAttr(f) { return f.jika ? ' data-if="' + esc(JSON.stringify(f.jika)) + '"' : ''; }

  function ratingHTML(k, v, skala, dis) {
    var lab = opsi(skala);
    return '<div class="rating" role="radiogroup">' + [1, 2, 3, 4, 5].map(function (n) {
      return '<label title="' + esc(n + ' — ' + (lab[n - 1] || '')) + '"><input type="radio" name="' + k + '" value="' + n + '"' + (String(n) === v ? ' checked' : '') + (dis || '') + '><span>' + n + '</span></label>';
    }).join('') + '<em class="rating-l">' + esc(v ? lab[Number(v) - 1] || '' : '') + '</em></div>';
  }

  function nilaiField(root, k) {
    var el = $('[data-k="' + k + '"]', root);
    if (!el) {
      var r = $$('[name="' + k + '"]', root); if (!r.length) return undefined;
      el = r[0].closest('.rating') || r[0].parentNode;
    }
    var duo = $('[data-month]', el);
    if (duo) { var m = $('[data-part=m]', duo).value, y = $('[data-part=y]', duo).value; return m && y ? y + '-' + m : ''; }
    var ins = $$('[name="' + k + '"]', el);
    if (!ins.length) return undefined;
    var t = ins[0].type;
    if (t === 'radio') { var c = ins.filter(function (i) { return i.checked; })[0]; return c ? c.value : ''; }
    if (t === 'checkbox') {
      if (ins.length === 1 && !ins[0].value.length || ins[0].value === 'on') return ins[0].checked ? 'Ya' : '';
      return ins.filter(function (i) { return i.checked; }).map(function (i) { return i.value; }).join('; ');
    }
    return ins[0].value.trim();
  }

  function bacaForm(root, keys) {
    var o = {};
    keys.forEach(function (k) { var v = nilaiField(root, k); if (v !== undefined) o[k] = v; });
    return o;
  }

  function terapkanJika(root) {
    $$('[data-if]', root).forEach(function (el) {
      var j = jsonParse(el.getAttribute('data-if'));
      var v = nilaiField(root, j.k) || '';
      el.hidden = j.v.indexOf(v) < 0;
    });
  }

  function pasangForm(root, onDirty) {
    terapkanJika(root);
    root.addEventListener('change', function (e) {
      terapkanJika(root);
      var rt = e.target.closest('.rating');
      if (rt) { var c = $('input:checked', rt); $('.rating-l', rt).textContent = c ? c.closest('label').title.split(' — ')[1] || '' : ''; }
      var fld = e.target.closest('.field,.rate-row'); if (fld) fld.classList.remove('kurang');
      if (onDirty) onDirty();
    });
    root.addEventListener('input', function () { if (onDirty) onDirty(); });
  }

  /* ------------------------------ Halaman publik ------------------------------ */
  function viewMasuk(tab) {
    tab = tab || 'masuk';
    var info = S.info;
    app().innerHTML =
      '<section class="hero">' +
      '<div class="hero-l"><div class="hero-badge">' + esc(info.prodi) + ' · ' + esc(info.institusi) + '</div>' +
      '<h1>SIMALUMNI</h1><p class="lead">Sistem Informasi Alumni Magister Teknik Sipil. Perbarui data diri, karier, dan kompetensi Anda secara mandiri. Kontribusi Anda membantu prodi menyempurnakan kurikulum dan memperkuat jejaring alumni.</p>' +
      '<ul class="hero-list"><li><b>Profil & karier</b> — riwayat pekerjaan, jabatan, dan instansi</li><li><b>Kompetensi</b> — penilaian diri untuk tracer study</li><li><b>Direktori alumni</b> — temukan rekan seangkatan dan sebidang</li></ul>' +
      '<a class="btn hero-cta" href="#/alumni">Lihat Dashboard Alumni (umum) →</a></div>' +
      '<div class="hero-r"><div class="card auth">' +
      '<div class="tabs"><a href="#/masuk" class="' + (tab === 'masuk' ? 'on' : '') + '">Masuk</a><a href="#/daftar" class="' + (tab === 'daftar' ? 'on' : '') + '">Daftar</a><a href="#/lupa" class="' + (tab === 'lupa' ? 'on' : '') + '">Lupa password</a></div>' +
      '<div id="authBody"></div></div></div></section>' +
      '<footer class="foot">' + esc(info.prodi) + ' — ' + esc(info.institusi) + ' · SIMALUMNI v' + esc(info.versi) + '</footer>';
    var b = $('#authBody');
    if (tab === 'masuk') {
      b.innerHTML = '<form id="fMasuk" class="stack"><div class="field"><label for="lu">NIM, username, atau email</label><input id="lu" autocomplete="username" required></div>' +
        '<div class="field"><label for="lp">Password</label><input id="lp" type="password" autocomplete="current-password" required></div>' +
        '<button class="btn primary block" type="submit">Masuk</button><p class="muted small center">Belum punya akun? <a href="#/daftar">Daftar sebagai alumni</a></p></form>';
      $('#fMasuk').onsubmit = function (e) {
        e.preventDefault(); var btn = $('button', this); busy(btn, true, 'Masuk…');
        api('login', { username: $('#lu').value, password: $('#lp').value }).then(function (r) {
          setSesi(r.token, r.user); location.hash = beranda();
        }).catch(function (er) { toast(er.message, 'err'); busy(btn, false); });
      };
    } else if (tab === 'daftar') {
      b.innerHTML = '<form id="fDaftar" class="stack"><p class="muted small">Khusus lulusan Magister Teknik Sipil FT UJB. Admin prodi akan memverifikasi data Anda.</p>' +
        '<div class="field"><label for="dn">NIM <span class="req">*</span></label><input id="dn" required maxlength="20" inputmode="numeric" placeholder="NIM saat kuliah di MTS"></div>' +
        '<div class="field"><label for="dnm">Nama lengkap (tanpa gelar) <span class="req">*</span></label><input id="dnm" required maxlength="150" autocomplete="name"></div>' +
        '<div class="grid2"><div class="field"><label for="de">Email <span class="req">*</span></label><input id="de" type="email" required autocomplete="email"></div>' +
        '<div class="field"><label for="dh">No. HP / WA</label><input id="dh" type="tel" inputmode="tel" maxlength="30"></div></div>' +
        fieldHTML({ k: 'lulus', l: 'Bulan & tahun lulus', t: 'month' }, '', { pre: 'd' }) +
        '<div class="grid2"><div class="field"><label for="dp">Password <span class="req">*</span></label><input id="dp" type="password" minlength="8" required autocomplete="new-password" placeholder="min. 8 karakter"></div>' +
        '<div class="field"><label for="dp2">Ulangi password <span class="req">*</span></label><input id="dp2" type="password" required autocomplete="new-password"></div></div>' +
        '<label class="check small"><input type="checkbox" id="dsetuju"><span>Saya menyetujui data saya digunakan Program Studi untuk tracer study, akreditasi, dan pengembangan kurikulum.</span></label>' +
        '<button class="btn primary block" type="submit">Daftar</button></form>';
      $('#fDaftar').onsubmit = function (e) {
        e.preventDefault();
        if ($('#dp').value !== $('#dp2').value) return toast('Ulangan password tidak sama.', 'err');
        var btn = $('button[type=submit]', this); busy(btn, true, 'Mendaftar…');
        var d = { nim: $('#dn').value, nama: $('#dnm').value, email: $('#de').value, hp: $('#dh').value, lulus: nilaiField(this, 'lulus'), password: $('#dp').value, setuju: $('#dsetuju').checked };
        api('daftar', d).then(function (r) {
          toast(r.pesan, 'ok');
          if (S.info.verifikasiWajib) { location.hash = '#/masuk'; return; }
          return api('login', { username: d.nim, password: d.password }).then(function (x) { setSesi(x.token, x.user); location.hash = '#/profil'; });
        }).catch(function (er) { toast(er.message, 'err'); busy(btn, false); });
      };
    } else {
      b.innerHTML = '<form id="fLupa" class="stack"><p class="muted small">Masukkan NIM atau email terdaftar. Kami akan mengirim tautan untuk membuat password baru ke email Anda.</p>' +
        '<div class="field"><label for="fu">NIM atau email</label><input id="fu" required></div><button class="btn primary block" type="submit">Kirim tautan</button>' +
        '<p class="muted small center">Tidak punya akses ke email terdaftar? Hubungi admin prodi untuk reset password.</p></form>';
      $('#fLupa').onsubmit = function (e) {
        e.preventDefault(); var btn = $('button', this); busy(btn, true, 'Mengirim…');
        api('lupaPassword', { username: $('#fu').value }).then(function (r) { b.innerHTML = '<div class="notice ok">' + esc(r.pesan) + '</div><a class="btn ghost block" href="#/masuk">Kembali ke halaman masuk</a>'; })
          .catch(function (er) { toast(er.message, 'err'); busy(btn, false); });
      };
    }
  }

  function viewReset(token) {
    $('#topbar').hidden = true; document.body.classList.add('publik');
    app().innerHTML = '<section class="center-page"><div class="card auth"><h2>Buat password baru</h2><form id="fReset" class="stack">' +
      '<div class="field"><label for="rp">Password baru</label><input id="rp" type="password" minlength="8" required autocomplete="new-password"></div>' +
      '<div class="field"><label for="rp2">Ulangi password baru</label><input id="rp2" type="password" required autocomplete="new-password"></div>' +
      '<button class="btn primary block">Simpan password</button></form></div></section>';
    $('#fReset').onsubmit = function (e) {
      e.preventDefault();
      if ($('#rp').value !== $('#rp2').value) return toast('Ulangan password tidak sama.', 'err');
      var btn = $('button', this); busy(btn, true);
      api('resetPassword', { token: token, password: $('#rp').value }).then(function (r) {
        toast(r.pesan, 'ok'); if (S.user) logout(); else location.hash = '#/masuk';
      }).catch(function (er) { toast(er.message, 'err'); busy(btn, false); });
    };
  }

  /* ------------------------------ Akun ------------------------------ */
  function viewAkun() {
    var u = S.user;
    app().innerHTML = '<div class="page narrow"><h1 class="pg">Akun</h1><div class="card"><dl class="kv">' +
      '<dt>Nama</dt><dd>' + esc(u.nama) + '</dd><dt>Username</dt><dd>' + esc(u.username) + '</dd><dt>Email</dt><dd>' + esc(u.email || '—') + '</dd><dt>Peran</dt><dd>' + (u.role === 'admin' ? 'Admin prodi' : 'Alumni') + '</dd>' +
      (u.role === 'alumni' ? '<dt>Verifikasi</dt><dd>' + badgeVerif(u.verifikasi) + '</dd>' : '') + '</dl></div>' +
      '<div class="card"><h3>Ganti password</h3><form id="fPw" class="stack">' +
      '<div class="field"><label for="pl">Password lama</label><input id="pl" type="password" required autocomplete="current-password"></div>' +
      '<div class="grid2"><div class="field"><label for="pb">Password baru</label><input id="pb" type="password" minlength="8" required autocomplete="new-password"></div>' +
      '<div class="field"><label for="pb2">Ulangi password baru</label><input id="pb2" type="password" required autocomplete="new-password"></div></div>' +
      '<div><button class="btn primary">Simpan password</button></div></form></div>' +
      '<p class="muted small">SIMALUMNI web v' + VERSI_WEB + ' · server v' + esc(S.info.versi) + '</p></div>';
    $('#fPw').onsubmit = function (e) {
      e.preventDefault();
      if ($('#pb').value !== $('#pb2').value) return toast('Ulangan password tidak sama.', 'err');
      var btn = $('button', this); busy(btn, true);
      api('gantiPassword', { lama: $('#pl').value, baru: $('#pb').value }).then(function (r) {
        setSesi(r.token, S.user); toast(r.pesan, 'ok'); e.target.reset(); busy(btn, false);
      }).catch(function (er) { toast(er.message, 'err'); busy(btn, false); });
    };
  }

  /* ------------------------------ Editor profil (alumni & admin) ------------------------------ */
  function viewProfil() {
    app().innerHTML = loading();
    api('saya').then(function (pk) {
      S.me = pk;
      S.user.verifikasi = pk.user.verifikasi; S.user.nama = pk.user.nama; ls(LS_USER, JSON.stringify(S.user));
      renderEditor(pk, { admin: false });
    }).catch(function (e) { app().innerHTML = errBox(e.message, true); });
  }

  function viewAdminUbah(id) {
    app().innerHTML = loading();
    api('adminDetail', { alumni_id: id }).then(function (pk) { renderEditor(pk, { admin: true, id: id }); })
      .catch(function (e) { app().innerHTML = errBox(e.message); });
  }

  function kunciBagian(b) {
    var k = b.fields.map(function (f) { return f.k; });
    (b.rating || []).forEach(function (r) { k.push(b.prefix + r.k); });
    (b.matriks || []).forEach(function (r) { b.kolom.forEach(function (kl) { k.push(b.prefix + r.k + '_' + kl.s); }); });
    return k;
  }

  function renderEditor(pk, ctx) {
    var form = S.info.form;
    if (!form.some(function (b) { return b.id === S.tab; })) S.tab = form[0].id;
    var p = pk.profil, kel = pk.kelengkapan;
    var kini = (pk.pekerjaan || []).filter(function (j) { return j.masih === 'Ya'; })[0];
    var tabs = form.map(function (b, i) {
      var st = kel.bagian[b.id];
      var ic = b.opsional ? '<i class="dot opt">+</i>' : st && st.lengkap ? '<i class="dot ok">✓</i>' : '<i class="dot">' + (i + 1) + '</i>';
      return '<button class="stab ' + (S.tab === b.id ? 'on' : '') + '" data-tab="' + b.id + '">' + ic + '<span>' + esc(b.judul) + '</span></button>';
    }).join('');
    var kurangTotal = form.filter(function (b) { return kel.bagian[b.id] && !kel.bagian[b.id].lengkap; }).length;
    app().innerHTML = '<div class="page">' +
      (ctx.admin ? '<div class="crumb"><a href="#/admin/alumni">Data Alumni</a> › <a href="#/admin/alumni/' + esc(ctx.id) + '">' + esc(p.nama) + '</a> › Ubah data</div>' : '') +
      '<div class="card profile-head">' +
      '<div class="ph-photo"><button class="photo-btn" id="btnFoto" title="Ganti foto">' + avatar(p.foto_url, p.nama, 'xl') + '<span class="photo-edit">Ganti foto</span></button>' +
      '<input type="file" id="inFoto" accept="image/jpeg,image/png" hidden></div>' +
      '<div class="ph-main"><h1>' + esc(p.gelar || p.nama || '') + '</h1>' +
      '<div class="ph-sub">NIM ' + esc(p.nim) + (p.konsentrasi ? ' · ' + esc(p.konsentrasi) : '') + (p.lulus ? ' · Lulus ' + esc(fmtBulan(p.lulus)) : '') + '</div>' +
      (kini ? '<div class="ph-job"><b>' + esc(kini.jabatan) + '</b> · ' + esc(kini.instansi) + '</div>' : '') +
      '<div class="ph-meta">' + badgeVerif(pk.user.verifikasi) + (p.diubah ? '<span class="muted small">Diperbarui ' + esc(fmtTgl(p.diubah)) + '</span>' : '') + '</div></div>' +
      '<div class="ph-prog"><div class="ring" style="--p:' + kel.persen + '"><span>' + kel.persen + '%</span></div><div class="small muted center">' + (kel.persen >= 100 ? 'Data lengkap. Terima kasih!' : kurangTotal + ' bagian belum lengkap') + '</div></div></div>' +
      '<div class="editor"><nav class="stabs" id="stabs">' + tabs + '</nav><section class="card sect" id="sect"></section></div></div>';

    $('#btnFoto').onclick = function () { $('#inFoto').click(); };
    $('#inFoto').onchange = function () { unggahFoto(this.files[0], pk, ctx); };
    $$('#stabs .stab').forEach(function (b) {
      b.onclick = function () { pindahTab(b.dataset.tab, pk, ctx); };
    });
    renderSection(pk, ctx);
  }

  function pindahTab(tab, pk, ctx) {
    if (tab === S.tab) return;
    var go = function (np) { S.tab = tab; S.dirty = false; renderEditor(np || pk, ctx); var s = $('#stabs .on'); if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest', inline: 'center' }); };
    if (S.dirty) simpanBagian(pk, ctx, true).then(go).catch(function () { /* tetap di tab */ });
    else go();
  }

  function renderSection(pk, ctx) {
    var b = S.info.form.filter(function (x) { return x.id === S.tab; })[0];
    var p = pk.profil, kel = pk.kelengkapan.bagian[b.id] || { kurang: [] };
    var h = '<div class="sect-h"><h2>' + esc(b.judul) + '</h2>' + (b.petunjuk ? '<p class="muted">' + esc(b.petunjuk) + '</p>' : '') + '</div><form id="fSect" novalidate>';
    if (b.rating) {
      h += '<div class="rate-list">' + b.rating.map(function (r) {
        var k = b.prefix + r.k;
        return '<div class="rate-row" data-k="' + k + '"><div class="rate-l">' + esc(r.l) + '</div>' + ratingHTML(k, p[k] || '', 'skala') + '</div>';
      }).join('') + '</div>';
    }
    if (b.matriks) {
      h += '<div class="matrix"><div class="mx-head"><div></div>' + b.kolom.map(function (kl) { return '<div>' + esc(kl.l) + '</div>'; }).join('') + '</div>' +
        b.matriks.map(function (r) {
          return '<div class="mx-row"><div class="mx-l">' + esc(r.l) + '</div>' + b.kolom.map(function (kl) {
            var k = b.prefix + r.k + '_' + kl.s;
            return '<div class="mx-c" data-k="' + k + '"><span class="mx-cap">' + esc(kl.l) + '</span>' + ratingHTML(k, p[k] || '', 'skala') + '</div>';
          }).join('') + '</div>';
        }).join('') + '<p class="muted small">Skala: 1 sangat rendah · 2 rendah · 3 cukup · 4 tinggi · 5 sangat tinggi</p></div>';
    }
    if (b.fields.length) h += '<div class="fgrid">' + b.fields.map(function (f) { return fieldHTML(f, p[f.k], { admin: ctx.admin, nama: p.nama }); }).join('') + '</div>';
    h += '</form>';
    if (b.daftar) h += b.daftar.split(',').map(function (j) { return daftarHTML(j, pk); }).join('');
    var idx = S.info.form.indexOf(b), next = S.info.form[idx + 1];
    var adaForm = b.fields.length || b.rating || b.matriks;
    h += '<div class="sect-f">' + (adaForm ? '<button class="btn primary" id="btnSimpan">Simpan</button>' : '') +
      (next ? '<button class="btn ghost" id="btnLanjut">' + (adaForm ? 'Simpan & lanjut' : 'Lanjut') + ': ' + esc(next.judul) + ' →</button>' : '') +
      (ctx.admin ? '<a class="btn ghost" href="#/admin/alumni/' + esc(ctx.id) + '">Selesai</a>' : '') + '</div>';
    var sect = $('#sect');
    sect.innerHTML = h;
    var f = $('#fSect');
    pasangForm(f, function () { S.dirty = true; });
    (kel.kurang || []).forEach(function (k) { var el = $('[data-k="' + k + '"]', f); if (el) el.classList.add('kurang'); });
    if (kel.kurang && kel.kurang.indexOf('pekerjaan_kini') >= 0) { var d = $('.daftar[data-j=Pekerjaan]', sect); if (d) d.classList.add('kurang'); }
    f.onsubmit = function (e) { e.preventDefault(); };
    if ($('#btnSimpan')) $('#btnSimpan').onclick = function () { simpanBagian(pk, ctx).then(function (np) { renderEditor(np, ctx); }).catch(function () {}); };
    if ($('#btnLanjut')) $('#btnLanjut').onclick = function () {
      var lanjut = function (np) { S.tab = next.id; S.dirty = false; renderEditor(np || pk, ctx); window.scrollTo(0, 0); };
      if (adaForm) simpanBagian(pk, ctx, true).then(lanjut).catch(function () {}); else lanjut();
    };
    $$('[data-foto]', sect).forEach(function (btn) { btn.onclick = function () { if (S.dirty) simpanBagian(pk, ctx, true).then(function () { $('#inFoto').click(); }).catch(function () {}); else $('#inFoto').click(); }; });
    $$('[data-tambah]', sect).forEach(function (btn) { btn.onclick = function () { editItem(btn.dataset.tambah, null, pk, ctx); }; });
    $$('[data-edit]', sect).forEach(function (btn) {
      btn.onclick = function () { var j = btn.dataset.j; var it = pk[j.toLowerCase()].filter(function (x) { return x.id === btn.dataset.edit; })[0]; editItem(j, it, pk, ctx); };
    });
    $$('[data-hapus]', sect).forEach(function (btn) {
      btn.onclick = function () {
        konfirmasi('Hapus entri?', 'Entri <b>' + esc(btn.dataset.nama) + '</b> akan dihapus.', 'Hapus', true).then(function (y) {
          if (!y) return;
          api('hapusItem', withTarget({ jenis: btn.dataset.j, id: btn.dataset.hapus }, ctx)).then(function (np) { setPk(np, ctx); toast('Entri dihapus.', 'ok'); renderEditor(np, ctx); }).catch(function (e) { toast(e.message, 'err'); });
        });
      };
    });
  }

  function withTarget(d, ctx) { if (ctx.admin) d.alumni_id = ctx.id; return d; }
  function setPk(np, ctx) { if (!ctx.admin) S.me = np; else S.adm = null; }

  function simpanBagian(pk, ctx, diam) {
    var b = S.info.form.filter(function (x) { return x.id === S.tab; })[0];
    var f = $('#fSect');
    var data = bacaForm(f, kunciBagian(b));
    if (!Object.keys(data).length) return Promise.resolve(pk);
    var btn = $('#btnSimpan'); busy(btn, true, 'Menyimpan…');
    return api('simpanProfil', withTarget({ bagian: b.judul, profil: data }, ctx)).then(function (np) {
      S.dirty = false; setPk(np, ctx);
      if (!ctx.admin) { S.user.nama = np.user.nama; ls(LS_USER, JSON.stringify(S.user)); }
      var st = np.kelengkapan.bagian[b.id];
      toast(st && !st.lengkap && !diam ? 'Tersimpan. Beberapa isian wajib (bertanda *) masih kosong.' : 'Tersimpan.', 'ok');
      return np;
    }).catch(function (e) { toast(e.message, 'err'); busy(btn, false); throw e; });
  }

  function daftarHTML(j, pk) {
    var sf = S.info.subform[j], items = pk[j.toLowerCase()] || [];
    var body = items.length ? items.map(function (it) { return itemHTML(j, it, true); }).join('') :
      '<div class="empty">Belum ada ' + esc(sf.item) + '.' + (j === 'Pekerjaan' ? ' Tambahkan pekerjaan saat ini dan riwayat sebelumnya; setiap perubahan jabatan dapat dicatat sebagai entri tersendiri.' : '') + '</div>';
    return '<div class="daftar" data-j="' + j + '"><div class="daftar-h"><h3>' + esc(sf.judul) + '</h3><button class="btn sm primary-soft" data-tambah="' + j + '">+ Tambah ' + esc(sf.item) + '</button></div>' +
      (j === 'Pekerjaan' ? '<p class="hint kurang-msg">Status Anda bekerja: tambahkan minimal satu pekerjaan dengan centang "Masih menjabat".</p>' : '') +
      '<div class="items">' + body + '</div></div>';
  }

  function itemHTML(j, it, aksi) {
    var judul, sub, meta = [];
    if (j === 'Pekerjaan') {
      judul = it.jabatan; sub = it.instansi + (it.unit_kerja ? ' · ' + it.unit_kerja : '');
      meta.push(fmtBulan(it.mulai) + ' – ' + (it.masih === 'Ya' ? 'sekarang' : fmtBulan(it.selesai) || '?'));
      if (it.tingkat_jabatan) meta.push(it.tingkat_jabatan);
      if (it.jenis_instansi) meta.push(it.jenis_instansi);
      if (it.kota || it.provinsi) meta.push([it.kota, it.provinsi].filter(String).join(', '));
    } else if (j === 'Sertifikasi') {
      judul = it.nama; sub = [it.penerbit, it.nomor ? 'No. ' + it.nomor : ''].filter(String).join(' · ');
      meta.push('Terbit ' + it.tahun); if (it.berlaku) meta.push('Berlaku s.d. ' + fmtBulan(it.berlaku));
    } else {
      judul = it.nama; sub = it.penyelenggara || ''; meta.push(it.tingkat); meta.push(it.tahun);
    }
    return '<div class="item' + (it.masih === 'Ya' ? ' now' : '') + '"><div class="item-b"><div class="item-t">' + esc(judul) + (it.masih === 'Ya' ? ' <span class="badge ok">Saat ini</span>' : '') + '</div>' +
      (sub ? '<div class="item-s">' + esc(sub) + '</div>' : '') + '<div class="item-m">' + meta.filter(String).map(esc).join(' · ') + '</div>' +
      (it.keterangan ? '<div class="item-k">' + esc(it.keterangan) + '</div>' : '') +
      (it.tautan ? '<a class="small" href="' + esc(it.tautan) + '" target="_blank" rel="noopener">Lihat bukti ↗</a>' : '') + '</div>' +
      (aksi ? '<div class="item-a"><button class="btn sm ghost" data-j="' + j + '" data-edit="' + esc(it.id) + '">Ubah</button><button class="btn sm ghost danger-t" data-j="' + j + '" data-hapus="' + esc(it.id) + '" data-nama="' + esc(judul) + '">Hapus</button></div>' : '') + '</div>';
  }

  function editItem(j, it, pk, ctx) {
    var sf = S.info.subform[j];
    it = it || {};
    var m = modal('<h3>' + (it.id ? 'Ubah ' : 'Tambah ') + esc(sf.item) + '</h3><form id="fItem" novalidate><div class="fgrid">' +
      sf.fields.map(function (f) { return fieldHTML(f, it[f.k], { pre: 'i' }); }).join('') +
      '</div><div class="actions"><button type="button" class="btn ghost" data-x>Batal</button><button class="btn primary" type="submit">Simpan</button></div></form>', { wide: true, sticky: true });
    var f = $('#fItem', m.el);
    pasangForm(f);
    $('[data-x]', m.el).onclick = m.close;
    f.onsubmit = function (e) {
      e.preventDefault();
      var data = bacaForm(f, sf.fields.map(function (x) { return x.k; }));
      var kosong = sf.fields.filter(function (x) { return x.req && !data[x.k]; });
      $$('.field', f).forEach(function (el) { el.classList.remove('kurang'); });
      if (kosong.length) { kosong.forEach(function (x) { var el = $('[data-k="' + x.k + '"]', f); if (el) el.classList.add('kurang'); }); return toast('Lengkapi isian bertanda *: ' + kosong.map(function (x) { return x.l; }).join(', '), 'err'); }
      if (it.id) data.id = it.id;
      var btn = $('button[type=submit]', f); busy(btn, true, 'Menyimpan…');
      api('simpanItem', withTarget({ jenis: j, item: data }, ctx)).then(function (np) {
        setPk(np, ctx); m.close(); toast('Tersimpan.', 'ok'); renderEditor(np, ctx);
      }).catch(function (er) { toast(er.message, 'err'); busy(btn, false); });
    };
  }

  function unggahFoto(file, pk, ctx) {
    if (!file) return;
    if (!/^image\/(jpeg|png)$/.test(file.type)) return toast('Pilih foto berformat JPG atau PNG.', 'err');
    var rd = new FileReader();
    rd.onload = function () {
      var img = new Image();
      img.onload = function () {
        var max = 480, s = Math.min(1, max / Math.max(img.width, img.height));
        var w = Math.round(img.width * s), h = Math.round(img.height * s);
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        cv.getContext('2d').drawImage(img, 0, 0, w, h);
        var url = cv.toDataURL('image/jpeg', 0.85);
        toast('Mengunggah foto…');
        api('unggahFoto', withTarget({ dataUrl: url }, ctx)).then(function (np) { setPk(np, ctx); toast('Foto diperbarui.', 'ok'); renderEditor(np, ctx); })
          .catch(function (e) { toast(e.message, 'err'); });
      };
      img.onerror = function () { toast('Foto tidak dapat dibaca.', 'err'); };
      img.src = rd.result;
    };
    rd.readAsDataURL(file);
  }

  /* ------------------------------ Direktori ------------------------------ */
  function viewDirektori() {
    app().innerHTML = loading('Memuat direktori…');
    api('direktori').then(function (r) {
      var list = r.alumni;
      var kons = S.info.opsi.konsentrasi;
      var angk = Array.from(new Set(list.map(function (a) { return (a.lulus || '').slice(0, 4); }).filter(String))).sort().reverse();
      app().innerHTML = '<div class="page"><div class="pg-row"><div><h1 class="pg">Direktori Alumni</h1><p class="muted">Alumni yang memilih menampilkan profilnya. Atur tampilan profil Anda di bagian <a href="#/profil">Masukan untuk Prodi</a>.</p></div></div>' +
        '<div class="filters"><input id="dq" type="search" placeholder="Cari nama, instansi, jabatan, kota, keahlian…">' +
        '<select id="dk"><option value="">Semua konsentrasi</option>' + kons.map(function (k) { return '<option>' + esc(k) + '</option>'; }).join('') + '</select>' +
        '<select id="dl"><option value="">Semua tahun lulus</option>' + angk.map(function (k) { return '<option>' + esc(k) + '</option>'; }).join('') + '</select></div>' +
        '<div id="dres" class="dir-grid"></div></div>';
      var draw = function () {
        var q = $('#dq').value.toLowerCase(), k = $('#dk').value, l = $('#dl').value;
        var f = list.filter(function (a) {
          if (k && a.konsentrasi !== k) return false;
          if (l && (a.lulus || '').slice(0, 4) !== l) return false;
          if (q && [a.nama, a.instansi, a.jabatan, a.kota, a.provinsi, a.keahlian].join(' ').toLowerCase().indexOf(q) < 0) return false;
          return true;
        });
        $('#dres').innerHTML = f.length ? f.map(function (a) {
          return '<div class="card dir' + (a.saya ? ' me' : '') + '">' + avatar(a.foto_url, a.nama, 'lg') + '<div class="dir-b"><div class="dir-n">' + esc(a.nama) + (a.saya ? ' <span class="badge">Anda</span>' : '') + '</div>' +
            (a.jabatan ? '<div class="dir-j">' + esc(a.jabatan) + '</div><div class="dir-i">' + esc(a.instansi) + '</div>' : '') +
            '<div class="dir-m">' + [a.konsentrasi, a.lulus ? 'Lulus ' + (a.lulus || '').slice(0, 4) : '', [a.kota, a.provinsi].filter(String).join(', ')].filter(String).map(esc).join(' · ') + '</div>' +
            (a.keahlian ? '<div class="tags">' + a.keahlian.split(',').slice(0, 5).map(function (t) { return t.trim() ? '<span>' + esc(t.trim()) + '</span>' : ''; }).join('') + '</div>' : '') +
            '<div class="dir-c">' + (a.email ? '<a href="mailto:' + esc(a.email) + '">' + esc(a.email) + '</a>' : '') + (a.hp ? '<a href="https://wa.me/' + esc(a.hp.replace(/\D/g, '').replace(/^0/, '62')) + '" target="_blank" rel="noopener">WA ' + esc(a.hp) + '</a>' : '') +
            (a.linkedin ? '<a href="' + esc(a.linkedin) + '" target="_blank" rel="noopener">Profil ↗</a>' : '') + '</div></div></div>';
        }).join('') : '<div class="empty card">Tidak ada alumni yang cocok.</div>';
      };
      ['dq', 'dk', 'dl'].forEach(function (id) { $('#' + id).addEventListener('input', draw); });
      draw();
    }).catch(function (e) { app().innerHTML = errBox(e.message, true); });
  }

  /* ------------------------------ Dashboard publik ------------------------------ */
  function viewPublik() {
    var kepala = S.user ? '' : '<header class="umum-head"><a class="brand" href="#/alumni"><span class="brand-mark"><svg viewBox="0 0 32 32" width="30" height="30"><rect width="32" height="32" rx="8" fill="#1d3557"/><path d="M6 13l10-5 10 5-10 5z" fill="#e9a23b"/><path d="M10 16v5c0 1.5 3 3 6 3s6-1.5 6-3v-5l-6 3z" fill="#fff"/></svg></span>' +
      '<span class="brand-text"><b>SIMALUMNI</b><small>' + esc(S.info.prodi) + ' · FT UJB</small></span></a><a class="btn sm hero-cta" href="#/masuk">Masuk alumni</a></header>';
    app().innerHTML = kepala + loading('Memuat dashboard alumni…');
    api('publik').then(function (d) { renderPublik(d, kepala); }).catch(function (e) { app().innerHTML = kepala + '<div class="page">' + errBox(e.message, true) + '</div>'; });
  }

  function kartuPublik(a) {
    var tags = String(a.keahlian || '').split(/[,;]/).map(function (t) { return t.trim(); }).filter(String).slice(0, 6);
    return '<article class="card pcard">' + avatar(a.foto_url, a.nama, 'pf') + '<div class="pcard-b"><h3>' + esc(a.nama) + '</h3>' +
      (a.jabatan ? '<div class="pcard-j">' + esc(a.jabatan) + '</div><div class="pcard-i">' + esc(a.instansi) + '</div>' : '') +
      '<div class="pcard-m">' + [a.konsentrasi, a.lulus ? 'Lulus ' + a.lulus : ''].filter(String).map(esc).join(' · ') + '</div>' +
      (tags.length ? '<div class="tags">' + tags.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' : '') +
      (a.perangkat_lunak ? '<div class="pcard-sw"><b>Perangkat lunak:</b> ' + esc(a.perangkat_lunak) + '</div>' : '') +
      (a.sertifikat && a.sertifikat.length ? '<ul class="pcard-s">' + a.sertifikat.slice(0, 4).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' : '') +
      '</div></article>';
  }

  function renderPublik(d, kepala) {
    var R = d.ringkasan, G = d.agregat;
    var pct = function (a, b) { return b ? Math.round(a / b * 100) + '%' : '–'; };
    var maxK = G.keahlian.length ? G.keahlian[0].n : 1;
    var tahun = Array.from(new Set(d.alumni.map(function (a) { return a.lulus; }).filter(String))).sort().reverse();
    app().innerHTML = kepala + '<section class="umum-hero"><div class="umum-in"><div class="hero-badge">' + esc(d.prodi) + ' · ' + esc(d.institusi) + '</div>' +
      '<h1>Dashboard Alumni</h1><p>Sebaran karier, jabatan, dan kompetensi lulusan Magister Teknik Sipil. Profil alumni ditampilkan atas persetujuan masing-masing.</p>' +
      '<div class="umum-stats"><div><b>' + R.total + '</b><span>alumni terdata</span></div><div><b>' + pct(R.bekerja, R.adaStatus) + '</b><span>bekerja / berwirausaha</span></div>' +
      '<div><b>' + R.instansi + '</b><span>instansi tempat berkarya</span></div><div><b>' + R.punyaSertifikat + '</b><span>alumni bersertifikat kompetensi</span></div></div></div></section>' +
      '<div class="page wide"><div class="charts">' +
      barChart('Tempat alumni berkarya', G.jenis_instansi, null, { sub: 'Jenis instansi pekerjaan saat ini' }) +
      barChart('Tingkat jabatan', G.tingkat_jabatan, null, { sub: 'Jabatan saat ini' }) +
      barChart('Sebaran lokasi kerja', G.provinsi, null, { sub: 'Provinsi', top: 10 }) +
      barChart('Konsentrasi', G.konsentrasi, R.total) +
      '<div class="card chart"><h3>Keahlian yang paling banyak dimiliki alumni</h3><p class="muted small">Dari isian keahlian utama alumni</p><div class="cloud">' +
      (G.keahlian.length ? G.keahlian.map(function (k) { return '<span style="--w:' + (0.82 + 0.6 * k.n / maxK).toFixed(2) + '" title="' + esc(k.k + ': ' + k.n + ' alumni') + '">' + esc(k.k) + ' <small>' + k.n + '</small></span>'; }).join('') : '<div class="empty">Belum ada data.</div>') + '</div></div>' +
      colChart('Alumni per tahun lulus', G.lulus) +
      '</div><div class="pg-row galeri-h"><div><h2>Profil Alumni</h2><p class="muted">' + R.tampil + ' alumni menampilkan profilnya.</p></div></div>' +
      '<div class="filters"><input id="gq" type="search" placeholder="Cari nama, jabatan, instansi, keahlian, sertifikat…">' +
      '<select id="gk"><option value="">Semua konsentrasi</option>' + G.konsentrasi.map(function (k) { return '<option>' + esc(k.k) + '</option>'; }).join('') + '</select>' +
      '<select id="gl"><option value="">Semua tahun lulus</option>' + tahun.map(function (t) { return '<option>' + t + '</option>'; }).join('') + '</select>' +
      '<select id="gi"><option value="">Semua jenis instansi</option>' + G.jenis_instansi.map(function (k) { return '<option>' + esc(k.k) + '</option>'; }).join('') + '</select></div>' +
      '<div id="galeri" class="pgrid"></div><div class="center" id="more"></div>' +
      '<footer class="foot">Data per ' + esc(fmtTgl(d.waktu)) + ' · ' + esc(d.prodi) + ' — ' + esc(d.institusi) + (S.user ? '' : ' · <a href="#/masuk">Alumni? Masuk untuk memperbarui data Anda</a>') + '</footer></div>';
    var batas = 24;
    var draw = function () {
      var q = $('#gq').value.toLowerCase(), k = $('#gk').value, l = $('#gl').value, ji = $('#gi').value;
      var f = d.alumni.filter(function (a) {
        if (k && a.konsentrasi !== k) return false;
        if (l && a.lulus !== l) return false;
        if (ji && a.jenis_instansi !== ji) return false;
        if (q && [a.nama, a.jabatan, a.instansi, a.keahlian, a.perangkat_lunak, (a.sertifikat || []).join(' ')].join(' ').toLowerCase().indexOf(q) < 0) return false;
        return true;
      });
      $('#galeri').innerHTML = f.length ? f.slice(0, batas).map(kartuPublik).join('') : '<div class="empty card">Tidak ada profil yang cocok.</div>';
      $('#more').innerHTML = f.length > batas ? '<button class="btn ghost" id="btnMore">Tampilkan lebih banyak (' + (f.length - batas) + ' lagi)</button>' : '';
      if ($('#btnMore')) $('#btnMore').onclick = function () { batas += 24; draw(); };
    };
    ['gq', 'gk', 'gl', 'gi'].forEach(function (id) { $('#' + id).addEventListener('input', function () { batas = 24; draw(); }); });
    draw();
  }

  /* ------------------------------ ADMIN: data ------------------------------ */
  function dataAdmin(paksa) {
    if (S.adm && !paksa) return Promise.resolve(S.adm);
    return api('adminData').then(function (r) { S.adm = r; return r; });
  }

  function tahunList(list) { return Array.from(new Set(list.map(tahunLulus).filter(String))).sort().reverse(); }

  function hitung(list, fn, urutan) {
    var c = {};
    list.forEach(function (x) {
      var v = fn(x);
      (Array.isArray(v) ? v : [v]).forEach(function (k) { if (k) c[k] = (c[k] || 0) + 1; });
    });
    var keys = urutan ? urutan.filter(function (k) { return c[k]; }) : Object.keys(c).sort(function (a, b) { return c[b] - c[a]; });
    Object.keys(c).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); });
    return keys.map(function (k) { return { k: k, n: c[k] }; });
  }

  function barChart(judul, data, total, opts) {
    opts = opts || {};
    if (!data.length) return '<div class="card chart"><h3>' + esc(judul) + '</h3><div class="empty">Belum ada data.</div></div>';
    var max = Math.max.apply(null, data.map(function (d) { return d.n; }));
    var base = total || data.reduce(function (s, d) { return s + d.n; }, 0);
    return '<div class="card chart"><h3>' + esc(judul) + '</h3>' + (opts.sub ? '<p class="muted small">' + esc(opts.sub) + '</p>' : '') + '<div class="bars">' +
      data.slice(0, opts.top || 99).map(function (d) {
        var pc = base ? Math.round(d.n / base * 100) : 0;
        return '<div class="bar-row" title="' + esc(d.k + ': ' + d.n + ' alumni (' + pc + '%)') + '"' + (opts.link ? ' data-link="' + esc(opts.link(d.k)) + '"' : '') + '><div class="bar-l">' + esc(d.k) + '</div><div class="bar-t"><span style="width:' + Math.max(2, d.n / max * 100) + '%"></span></div><div class="bar-v"><b>' + d.n + '</b> <small>' + pc + '%</small></div></div>';
      }).join('') + '</div>' + (opts.top && data.length > opts.top ? '<p class="muted small">+' + (data.length - opts.top) + ' lainnya</p>' : '') + '</div>';
  }

  function colChart(judul, data) {
    if (!data.length) return '<div class="card chart"><h3>' + esc(judul) + '</h3><div class="empty">Belum ada data.</div></div>';
    var max = Math.max.apply(null, data.map(function (d) { return d.n; }));
    return '<div class="card chart"><h3>' + esc(judul) + '</h3><div class="cols">' + data.map(function (d) {
      return '<div class="col" title="' + esc(d.k + ': ' + d.n + ' alumni') + '"><span class="col-v">' + d.n + '</span><span class="col-b" style="height:' + Math.max(3, d.n / max * 100) + '%"></span><span class="col-l">' + esc(d.k) + '</span></div>';
    }).join('') + '</div></div>';
  }

  function rata(list, k) {
    var v = list.map(function (x) { return Number(x[k]); }).filter(function (n) { return n > 0; });
    return v.length ? { r: v.reduce(function (a, b) { return a + b; }, 0) / v.length, n: v.length } : { r: 0, n: 0 };
  }

  function gapChart(list) {
    var b = S.info.form.filter(function (x) { return x.matriks; })[0];
    var rows = b.matriks.map(function (it) {
      var l = rata(list, b.prefix + it.k + '_lulus'), k = rata(list, b.prefix + it.k + '_kerja');
      return { l: it.l, a: l.r, b: k.r, n: Math.min(l.n, k.n) };
    });
    if (!rows.some(function (r) { return r.n; })) return '<div class="card chart wide"><h3>Kesenjangan kompetensi</h3><div class="empty">Belum ada penilaian.</div></div>';
    rows.sort(function (x, y) { return (y.b - y.a) - (x.b - x.a); });
    return '<div class="card chart wide"><h3>Kesenjangan kompetensi: saat lulus vs dibutuhkan pekerjaan</h3>' +
      '<p class="muted small">Rata-rata skala 1–5, diurutkan dari kesenjangan terbesar. Kesenjangan positif berarti kebutuhan kerja melebihi bekal dari MTS — masukan untuk peninjauan kurikulum.</p>' +
      '<div class="legend"><span><i class="sw s1"></i>Saat lulus</span><span><i class="sw s2"></i>Dibutuhkan pekerjaan</span></div><div class="gap">' +
      rows.map(function (r) {
        var g = r.b - r.a;
        return '<div class="gap-row" title="' + esc(r.l + ' — saat lulus ' + r.a.toFixed(2) + ', dibutuhkan ' + r.b.toFixed(2) + ' (n=' + r.n + ')') + '"><div class="bar-l">' + esc(r.l) + '</div><div class="gap-bars"><div class="bar-t s1"><span style="width:' + (r.a / 5 * 100) + '%"></span><em>' + r.a.toFixed(2) + '</em></div><div class="bar-t s2"><span style="width:' + (r.b / 5 * 100) + '%"></span><em>' + r.b.toFixed(2) + '</em></div></div>' +
          '<div class="gap-v ' + (g > 0.5 ? 'hi' : '') + '">' + (g > 0 ? '+' : '') + g.toFixed(2) + '</div></div>';
      }).join('') + '</div></div>';
  }

  function tile(label, nilai, sub, link, nada) {
    return '<' + (link ? 'a href="' + link + '"' : 'div') + ' class="card tile ' + (nada || '') + '"><div class="tile-l">' + esc(label) + '</div><div class="tile-v">' + nilai + '</div>' + (sub ? '<div class="tile-s">' + sub + '</div>' : '') + '</' + (link ? 'a' : 'div') + '>';
  }

  function viewDashboard() {
    app().innerHTML = loading('Menyiapkan dashboard…');
    dataAdmin().then(function (d) { renderDashboard(d); }).catch(function (e) { app().innerHTML = errBox(e.message, true); });
  }

  function renderDashboard(d) {
    var F = S.dash, O = S.info.opsi;
    var semua = d.alumni.filter(function (a) { return a.verifikasi !== 'Ditolak'; });
    var list = semua.filter(function (a) {
      if (F.lulus && tahunLulus(a) !== F.lulus) return false;
      if (F.konsentrasi && a.konsentrasi !== F.konsentrasi) return false;
      if (F.verif && a.verifikasi !== 'Terverifikasi') return false;
      return true;
    });
    var N = list.length;
    var BK = S.info.bekerja;
    var adaStatus = list.filter(function (a) { return a.status; });
    var bekerja = list.filter(function (a) { return BK.indexOf(a.status) >= 0; });
    var kini = list.filter(function (a) { return a.kini; });
    var wt = list.filter(function (a) { return a.bekerja_sebelum === 'Tidak' && a.waktu_tunggu !== ''; }).map(function (a) { return Number(a.waktu_tunggu); });
    var wtR = wt.length ? wt.reduce(function (s, x) { return s + x; }, 0) / wt.length : null;
    var wt6 = wt.filter(function (x) { return x <= 6; }).length;
    var sesuai = kini.filter(function (a) { return /^(Sangat sesuai|Sesuai)$/.test(a.kini.kesesuaian); }).length;
    var adaSesuai = kini.filter(function (a) { return a.kini.kesesuaian; }).length;
    var puas = rata(list, 'kepuasan'), relev = rata(list, 'relevansi');
    var lengkap = list.filter(function (a) { return a.kelengkapan >= 100; }).length;
    var avgK = N ? Math.round(list.reduce(function (s, a) { return s + a.kelengkapan; }, 0) / N) : 0;
    var tunggu = d.alumni.filter(function (a) { return a.verifikasi === 'Menunggu'; }).length;
    var basi = list.filter(function (a) { return bulanSejak(a.diubah) > S.info.bulanKedaluwarsa; }).length;
    var rek = list.filter(function (a) { return a.rekomendasi === 'Ya'; }).length, adaRek = list.filter(function (a) { return a.rekomendasi; }).length;
    var pct = function (a, b) { return b ? Math.round(a / b * 100) + '%' : '–'; };
    var tahun = tahunList(semua);
    var linkAl = function (k, v) { return '#/admin/alumni?' + k + '=' + encodeURIComponent(v); };

    app().innerHTML = '<div class="page wide"><div class="pg-row"><div><h1 class="pg">Dashboard Alumni</h1><p class="muted">Data per ' + esc(fmtTgl(d.waktu)) + ' · ' + esc(S.info.prodi) + '</p></div>' +
      '<button class="btn ghost sm" id="btnSegar">↻ Muat ulang</button></div>' +
      '<div class="filters"><label>Tahun lulus <select id="fl"><option value="">Semua</option>' + tahun.map(function (t) { return '<option' + (t === F.lulus ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></label>' +
      '<label>Konsentrasi <select id="fk"><option value="">Semua</option>' + O.konsentrasi.map(function (t) { return '<option' + (t === F.konsentrasi ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></label>' +
      '<label class="check"><input type="checkbox" id="fv"' + (F.verif ? ' checked' : '') + '><span>Hanya terverifikasi</span></label></div>' +
      '<div class="tiles">' +
      tile('Alumni terdaftar', N, lengkap + ' profil lengkap (100%)', '#/admin/alumni') +
      tile('Kelengkapan rata-rata', avgK + '%', basi + ' belum diperbarui > ' + S.info.bulanKedaluwarsa + ' bulan') +
      tile('Bekerja / berwirausaha', pct(bekerja.length, adaStatus.length), bekerja.length + ' dari ' + adaStatus.length + ' yang mengisi status') +
      tile('Waktu tunggu kerja', wtR === null ? '–' : wtR.toFixed(1) + ' <small>bln</small>', wt.length ? pct(wt6, wt.length) + ' ≤ 6 bulan (n=' + wt.length + ')' : 'Alumni yang belum bekerja saat lulus') +
      tile('Pekerjaan sesuai bidang', pct(sesuai, adaSesuai), 'sangat sesuai + sesuai (n=' + adaSesuai + ')') +
      tile('Kepuasan terhadap prodi', puas.n ? puas.r.toFixed(2) + ' <small>/ 5</small>' : '–', 'relevansi kurikulum ' + (relev.n ? relev.r.toFixed(2) : '–') + ' · rekomendasi ' + pct(rek, adaRek)) +
      tile('Menunggu verifikasi', tunggu, tunggu ? 'Tinjau sekarang →' : 'Semua sudah ditinjau', '#/admin/alumni?verifikasi=Menunggu', tunggu ? 'warn' : '') +
      '</div><div class="charts">' +
      barChart('Status alumni saat ini', hitung(list, function (a) { return a.status; }, O.status), adaStatus.length, { sub: 'n = ' + adaStatus.length, link: function (k) { return linkAl('status', k); } }) +
      barChart('Jenis instansi tempat bekerja', hitung(kini, function (a) { return a.kini.jenis_instansi; }, O.jenis_instansi), kini.length, { sub: 'Pekerjaan saat ini · n = ' + kini.length }) +
      barChart('Tingkat jabatan', hitung(kini, function (a) { return a.kini.tingkat_jabatan; }, O.tingkat_jabatan), kini.length, { sub: 'Jabatan saat ini · n = ' + kini.length }) +
      barChart('Kesesuaian pekerjaan dengan bidang studi', hitung(kini, function (a) { return a.kini.kesesuaian; }, O.kesesuaian), null) +
      barChart('Dampak studi S2 terhadap karier', hitung(list, function (a) { return (a.dampak || '').split(/\s*;\s*/).filter(String); }, O.dampak), list.filter(function (a) { return a.dampak; }).length, { sub: 'Boleh lebih dari satu pilihan · persentase dari alumni yang menjawab' }) +
      barChart('Kisaran penghasilan per bulan', hitung(kini, function (a) { return a.kini.penghasilan; }, O.penghasilan), null) +
      barChart('Lingkup pekerjaan', hitung(kini, function (a) { return a.kini.lingkup; }, O.lingkup), null) +
      barChart('Sebaran lokasi kerja (provinsi)', hitung(kini, function (a) { return a.kini.provinsi || a.provinsi; }), kini.length, { top: 10 }) +
      gapChart(list) +
      barChart('Konsentrasi', hitung(list, function (a) { return a.konsentrasi; }, O.konsentrasi), N) +
      colChart('Alumni per tahun lulus', hitung(list, tahunLulus).sort(function (a, b) { return a.k.localeCompare(b.k); })) +
      barChart('Kesediaan berkontribusi untuk prodi', hitung(list, function (a) { return (a.kontribusi || '').split(/\s*;\s*/).filter(String); }, O.kontribusi), N, { sub: 'Klik baris untuk melihat nama alumni', link: function (k) { return linkAl('kontribusi', k); } }) +
      barChart('Sertifikasi profesi', [{ k: 'Memiliki ≥ 1 sertifikat', n: list.filter(function (a) { return a.n_sertifikasi > 0; }).length }, { k: 'Belum mencatat sertifikat', n: list.filter(function (a) { return !a.n_sertifikasi; }).length }], N) +
      '</div></div>';
    $('#fl').onchange = function () { F.lulus = this.value; renderDashboard(d); };
    $('#fk').onchange = function () { F.konsentrasi = this.value; renderDashboard(d); };
    $('#fv').onchange = function () { F.verif = this.checked; renderDashboard(d); };
    $('#btnSegar').onclick = function () { app().innerHTML = loading(); dataAdmin(true).then(renderDashboard).catch(function (e) { toast(e.message, 'err'); }); };
    $$('[data-link]').forEach(function (r) { r.classList.add('link'); r.onclick = function () { location.hash = r.dataset.link; }; });
  }

  /* ------------------------------ ADMIN: daftar alumni ------------------------------ */
  function viewAdminAlumni() {
    var q = (location.hash.split('?')[1] || '');
    app().innerHTML = loading('Memuat data alumni…');
    dataAdmin().then(function (d) {
      if (q) {
        var F = S.admFilter; F.kontribusi = '';
        q.split('&').forEach(function (kv) { var p = kv.split('='); F[p[0]] = decodeURIComponent(p[1] || ''); });
        history.replaceState(null, '', '#/admin/alumni');
      }
      renderAdminAlumni(d);
    }).catch(function (e) { app().innerHTML = errBox(e.message, true); });
  }

  function filterAlumni(list) {
    var F = S.admFilter, q = F.q.toLowerCase();
    var out = list.filter(function (a) {
      if (F.konsentrasi && a.konsentrasi !== F.konsentrasi) return false;
      if (F.lulus && tahunLulus(a) !== F.lulus) return false;
      if (F.status && a.status !== F.status) return false;
      if (F.verifikasi && a.verifikasi !== F.verifikasi) return false;
      if (F.kontribusi && (a.kontribusi || '').split(/\s*;\s*/).indexOf(F.kontribusi) < 0) return false;
      if (F.lengkap === 'kurang' && a.kelengkapan >= 100) return false;
      if (F.lengkap === 'lengkap' && a.kelengkapan < 100) return false;
      if (F.lengkap === 'belum' && a.diubah) return false;
      if (F.lengkap === 'basi' && bulanSejak(a.diubah) <= S.info.bulanKedaluwarsa) return false;
      if (q && [a.nama, a.gelar, a.nim, a.email, a.kini && a.kini.instansi, a.kini && a.kini.jabatan, a.kota, a.judul_tesis].join(' ').toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var s = F.sort;
    out.sort(function (a, b) {
      if (s === 'kelengkapan') return a.kelengkapan - b.kelengkapan;
      if (s === 'diubah') return String(b.diubah).localeCompare(String(a.diubah));
      if (s === 'lulus') return String(b.lulus).localeCompare(String(a.lulus));
      return String(a.nama).localeCompare(String(b.nama));
    });
    return out;
  }

  function renderAdminAlumni(d) {
    var F = S.admFilter, O = S.info.opsi;
    var sel = function (id, label, arr, v) { return '<select id="' + id + '" aria-label="' + label + '"><option value="">' + label + '</option>' + arr.map(function (x) { var val = Array.isArray(x) ? x[0] : x, t = Array.isArray(x) ? x[1] : x; return '<option value="' + esc(val) + '"' + (val === v ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select>'; };
    app().innerHTML = '<div class="page wide"><div class="pg-row"><div><h1 class="pg">Data Alumni</h1><p class="muted" id="cnt"></p></div><div class="btn-row">' +
      '<button class="btn ghost sm" id="btnSegar">↻ Muat ulang</button><button class="btn ghost sm" id="btnCsv">⬇ Unduh CSV</button><button class="btn ghost sm" id="btnCsvJob">⬇ CSV riwayat pekerjaan</button><button class="btn primary sm" id="btnIngat">✉ Kirim pengingat</button></div></div>' +
      '<div class="filters"><input id="aq" type="search" placeholder="Cari nama, NIM, email, instansi, jabatan, judul tesis…" value="' + esc(F.q) + '">' +
      sel('ak', 'Semua konsentrasi', O.konsentrasi, F.konsentrasi) + sel('al', 'Semua tahun lulus', tahunList(d.alumni), F.lulus) +
      sel('as', 'Semua status', O.status, F.status) + sel('av', 'Semua verifikasi', ['Menunggu', 'Terverifikasi', 'Ditolak'], F.verifikasi) +
      sel('ac', 'Semua kelengkapan', [['kurang', 'Belum lengkap'], ['lengkap', 'Lengkap 100%'], ['belum', 'Belum pernah memperbarui'], ['basi', 'Tidak diperbarui > ' + S.info.bulanKedaluwarsa + ' bln']], F.lengkap) +
      sel('ao', 'Urutkan: nama', [['kelengkapan', 'Urutkan: kelengkapan terendah'], ['diubah', 'Urutkan: terakhir diperbarui'], ['lulus', 'Urutkan: tahun lulus terbaru']], F.sort === 'nama' ? '' : F.sort) +
      (F.kontribusi ? '<span class="fchip">Bersedia: ' + esc(F.kontribusi) + ' <button id="xk" aria-label="Hapus filter">×</button></span>' : '') + '</div>' +
      '<div class="card table-card"><div class="tscroll"><table class="tbl"><thead><tr><th>Alumni</th><th>Lulus · Konsentrasi</th><th>Status</th><th>Pekerjaan saat ini</th><th>Kelengkapan</th><th>Verifikasi</th><th>Diperbarui</th></tr></thead><tbody id="tb"></tbody></table></div></div></div>';
    var draw = function () {
      var list = filterAlumni(d.alumni);
      $('#cnt').textContent = list.length + ' dari ' + d.alumni.length + ' alumni';
      $('#tb').innerHTML = list.length ? list.map(function (a) {
        return '<tr data-id="' + esc(a.id) + '"><td><div class="who-cell">' + avatar(a.foto_url, a.nama, 'sm') + '<div><b>' + esc(a.nama) + '</b><small>' + esc(a.nim) + (a.email ? ' · ' + esc(a.email) : '') + '</small></div></div></td>' +
          '<td>' + esc(fmtBulan(a.lulus) || '—') + '<small>' + esc(a.konsentrasi || '') + '</small></td><td>' + esc(a.status || '—') + '</td>' +
          '<td>' + (a.kini ? '<b>' + esc(a.kini.jabatan) + '</b><small>' + esc(a.kini.instansi) + '</small>' : '<span class="muted">—</span>') + '</td>' +
          '<td class="nowrap">' + progress(a.kelengkapan, true) + '</td><td>' + badgeVerif(a.verifikasi) + (a.aktif !== 'Ya' ? ' <span class="badge bad">Nonaktif</span>' : '') + '</td>' +
          '<td class="nowrap">' + (a.diubah ? esc(fmtTgl(a.diubah).replace(/,.*/, '')) : '<span class="muted">belum</span>') + '</td></tr>';
      }).join('') : '<tr><td colspan="7" class="empty">Tidak ada alumni yang cocok dengan filter.</td></tr>';
      $$('#tb tr[data-id]').forEach(function (tr) { tr.onclick = function () { location.hash = '#/admin/alumni/' + tr.dataset.id; }; });
      return list;
    };
    var bind = function (id, k) { $('#' + id).addEventListener('input', function () { F[k] = this.value || (k === 'sort' ? 'nama' : ''); draw(); }); };
    bind('aq', 'q'); bind('ak', 'konsentrasi'); bind('al', 'lulus'); bind('as', 'status'); bind('av', 'verifikasi'); bind('ac', 'lengkap'); bind('ao', 'sort');
    if ($('#xk')) $('#xk').onclick = function () { F.kontribusi = ''; renderAdminAlumni(d); };
    $('#btnSegar').onclick = function () { app().innerHTML = loading(); dataAdmin(true).then(renderAdminAlumni).catch(function (e) { toast(e.message, 'err'); }); };
    $('#btnCsv').onclick = function () { unduh('simalumni_profil_' + new Date().toISOString().slice(0, 10) + '.csv', csvProfil(filterAlumni(d.alumni))); };
    $('#btnCsvJob').onclick = function () { unduh('simalumni_pekerjaan_' + new Date().toISOString().slice(0, 10) + '.csv', csvPekerjaan(filterAlumni(d.alumni))); };
    $('#btnIngat').onclick = function () { pengingat(filterAlumni(d.alumni)); };
    draw();
  }

  function kolomEkspor() {
    var cols = [['nim', 'NIM'], ['nama', 'Nama'], ['verifikasi', 'Verifikasi'], ['kelengkapan', 'Kelengkapan (%)'], ['diubah', 'Terakhir diperbarui']];
    S.info.form.forEach(function (b) {
      b.fields.forEach(function (f) { if (f.k !== 'nim' && f.k !== 'nama') cols.push([f.k, f.l]); });
      (b.rating || []).forEach(function (r) { cols.push([b.prefix + r.k, 'Karakter: ' + r.l]); });
      (b.matriks || []).forEach(function (r) { b.kolom.forEach(function (kl) { cols.push([b.prefix + r.k + '_' + kl.s, 'Kompetensi: ' + r.l + ' — ' + kl.l]); }); });
    });
    return cols;
  }

  function csvProfil(list) {
    var cols = kolomEkspor();
    var kini = [['instansi', 'Instansi saat ini'], ['jenis_instansi', 'Jenis instansi'], ['jabatan', 'Jabatan saat ini'], ['tingkat_jabatan', 'Tingkat jabatan'], ['kesesuaian', 'Kesesuaian bidang'], ['penghasilan', 'Penghasilan'], ['lingkup', 'Lingkup'], ['kota', 'Kota kerja'], ['provinsi', 'Provinsi kerja'], ['mulai', 'Mulai menjabat']];
    var head = cols.map(function (c) { return c[1]; }).concat(kini.map(function (c) { return c[1]; })).concat(['Sertifikat']);
    return csv([head].concat(list.map(function (a) {
      return cols.map(function (c) { return a[c[0]]; }).concat(kini.map(function (c) { return a.kini ? a.kini[c[0]] : ''; })).concat([a.sertifikat]);
    })));
  }

  function csvPekerjaan(list) {
    var f = S.info.subform.Pekerjaan.fields;
    var rows = [['NIM', 'Nama'].concat(f.map(function (x) { return x.l; }))];
    list.forEach(function (a) { (a.riwayat || []).forEach(function (j) { rows.push([a.nim, a.nama].concat(f.map(function (x) { return j[x.k]; }))); }); });
    return csv(rows);
  }

  function pengingat(list) {
    var target = list.filter(function (a) { return a.aktif === 'Ya' && a.verifikasi !== 'Ditolak'; });
    var adaEmail = target.filter(function (a) { return a.email; });
    var kurang = adaEmail.filter(function (a) { return a.kelengkapan < 100 || bulanSejak(a.diubah) > S.info.bulanKedaluwarsa; });
    var m = modal('<h3>Kirim pengingat pembaruan data</h3><p class="muted">Email dikirim dari akun Google pemilik skrip. Kuota Gmail biasa ± 100 email/hari; akun Google Workspace ± 1.500/hari.</p>' +
      '<div class="stack"><label class="check"><input type="radio" name="sasaran" value="kurang" checked><span>Hanya yang belum lengkap / lama tidak memperbarui — <b>' + kurang.length + '</b> alumni</span></label>' +
      '<label class="check"><input type="radio" name="sasaran" value="semua"><span>Semua alumni di daftar saat ini — <b>' + adaEmail.length + '</b> alumni</span></label>' +
      (target.length - adaEmail.length ? '<p class="small muted">' + (target.length - adaEmail.length) + ' alumni tidak memiliki email dan dilewati.</p>' : '') +
      '<div class="field"><label for="pm">Pesan pembuka (opsional)</label><textarea id="pm" rows="4" maxlength="2000">Dalam rangka tracer study dan persiapan akreditasi, kami mohon Bapak/Ibu berkenan memperbarui data alumni di SIMALUMNI.</textarea></div></div>' +
      '<div class="actions"><button class="btn ghost" data-x>Batal</button><button class="btn primary" data-ok>Kirim</button></div>');
    $('[data-x]', m.el).onclick = m.close;
    $('[data-ok]', m.el).onclick = function () {
      var s = $('input[name=sasaran]:checked', m.el).value;
      var ids = (s === 'semua' ? adaEmail : kurang).map(function (a) { return a.id; });
      if (!ids.length) return toast('Tidak ada alumni yang dituju.', 'err');
      var btn = this; busy(btn, true, 'Mengirim ' + ids.length + ' email…');
      api('adminPengingat', { ids: ids, pesan: $('#pm', m.el).value }).then(function (r) {
        m.close(); toast(r.terkirim + ' email terkirim.' + (r.kuotaHabis ? ' ' + r.kuotaHabis + ' tertunda karena kuota harian habis.' : '') + ' Sisa kuota: ' + r.sisaKuota, r.kuotaHabis ? 'err' : 'ok');
      }).catch(function (e) { toast(e.message, 'err'); busy(btn, false); });
    };
  }

  /* ------------------------------ ADMIN: detail ------------------------------ */
  function viewAdminDetail(id) {
    app().innerHTML = loading();
    api('adminDetail', { alumni_id: id }).then(function (pk) { renderDetail(pk, id); }).catch(function (e) { app().innerHTML = errBox(e.message); });
  }

  function tampilNilai(f, v) {
    if (!v) return '<span class="muted">—</span>';
    if (f.t === 'foto') return '<img class="avatar xl" src="' + esc(v) + '" alt="Foto" referrerpolicy="no-referrer">';
    if (f.t === 'month') return esc(fmtBulan(v));
    if (f.t === 'date') return esc(fmtTgl(v));
    if (f.t === 'consent') return v === 'Ya' ? 'Disetujui' : 'Disetujui ' + esc(fmtTgl(v));
    if (f.t === 'url') return '<a href="' + esc(v) + '" target="_blank" rel="noopener">' + esc(v) + '</a>';
    if (f.t === 'email') return '<a href="mailto:' + esc(v) + '">' + esc(v) + '</a>';
    if (f.t === 'rating') return v + ' — ' + esc(opsi(f.o || 'skala')[Number(v) - 1] || '');
    if (f.t === 'multi') return '<ul class="ul">' + v.split(/\s*;\s*/).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    if (f.t === 'textarea') return '<div class="pre">' + esc(v) + '</div>';
    return esc(v);
  }

  function renderDetail(pk, id) {
    var p = pk.profil, u = pk.user, kel = pk.kelengkapan;
    var sect = S.info.form.map(function (b) {
      var h = '<div class="card dsect"><div class="dsect-h"><h3>' + esc(b.judul) + '</h3>' + (kel.bagian[b.id] ? (kel.bagian[b.id].lengkap ? '<span class="badge ok">✓ Lengkap</span>' : '<span class="badge wait">Belum lengkap</span>') : '') + '</div>';
      if (b.fields.length) h += '<dl class="kv">' + b.fields.filter(function (f) { return !f.jika || f.jika.v.indexOf(p[f.jika.k] || '') >= 0; }).map(function (f) { return '<dt>' + esc(f.l) + '</dt><dd>' + tampilNilai(f, p[f.k]) + '</dd>'; }).join('') + '</dl>';
      if (b.rating) h += '<div class="bars">' + b.rating.map(function (r) { var v = Number(p[b.prefix + r.k]) || 0; return '<div class="bar-row"><div class="bar-l">' + esc(r.l) + '</div><div class="bar-t scale"><span style="width:' + v * 20 + '%"></span></div><div class="bar-v"><b>' + (v || '–') + '</b></div></div>'; }).join('') + '</div>';
      if (b.matriks) h += '<table class="tbl mini"><thead><tr><th>Kompetensi</th>' + b.kolom.map(function (k) { return '<th>' + esc(k.l) + '</th>'; }).join('') + '<th>Selisih</th></tr></thead><tbody>' +
        b.matriks.map(function (r) { var a = Number(p[b.prefix + r.k + '_lulus']) || 0, c = Number(p[b.prefix + r.k + '_kerja']) || 0; return '<tr><td>' + esc(r.l) + '</td><td>' + (a || '–') + '</td><td>' + (c || '–') + '</td><td>' + (a && c ? (c - a > 0 ? '+' : '') + (c - a) : '') + '</td></tr>'; }).join('') + '</tbody></table>';
      if (b.daftar) h += b.daftar.split(',').map(function (j) { var it = pk[j.toLowerCase()] || []; return '<h4>' + esc(S.info.subform[j].judul) + '</h4>' + (it.length ? '<div class="items">' + it.map(function (x) { return itemHTML(j, x, false); }).join('') + '</div>' : '<p class="muted">Belum ada.</p>'); }).join('');
      return h + '</div>';
    }).join('');
    var kini = (pk.pekerjaan || []).filter(function (j) { return j.masih === 'Ya'; })[0];
    app().innerHTML = '<div class="page"><div class="crumb"><a href="#/admin/alumni">Data Alumni</a> › ' + esc(p.nama) + '</div>' +
      '<div class="card profile-head"><div class="ph-photo">' + avatar(p.foto_url, p.nama, 'xl') + '</div><div class="ph-main"><h1>' + esc(p.gelar || p.nama) + '</h1>' +
      '<div class="ph-sub">NIM ' + esc(p.nim) + (p.konsentrasi ? ' · ' + esc(p.konsentrasi) : '') + (p.lulus ? ' · Lulus ' + esc(fmtBulan(p.lulus)) : '') + '</div>' +
      (kini ? '<div class="ph-job"><b>' + esc(kini.jabatan) + '</b> · ' + esc(kini.instansi) + '</div>' : '') +
      '<div class="ph-meta">' + badgeVerif(u.verifikasi) + (u.aktif !== 'Ya' ? '<span class="badge bad">Akun nonaktif</span>' : '') + '<span class="muted small">Terdaftar ' + esc(fmtTgl(u.dibuat)) + ' · login terakhir ' + esc(u.login_terakhir ? fmtTgl(u.login_terakhir) : 'belum pernah') + '</span></div>' +
      '<div class="btn-row">' + (u.verifikasi !== 'Terverifikasi' ? '<button class="btn primary sm" data-v="Terverifikasi">✓ Verifikasi</button>' : '') + (u.verifikasi !== 'Ditolak' ? '<button class="btn ghost sm danger-t" data-v="Ditolak">✕ Tolak</button>' : '') +
      (u.verifikasi !== 'Menunggu' ? '<button class="btn ghost sm" data-v="Menunggu">Kembalikan ke menunggu</button>' : '') +
      '<a class="btn ghost sm" href="#/admin/alumni/' + esc(id) + '/ubah">✎ Ubah data</a><button class="btn ghost sm" id="btnReset">Reset password</button><button class="btn ghost sm danger-t" id="btnHapus">Hapus</button></div></div>' +
      '<div class="ph-prog"><div class="ring" style="--p:' + kel.persen + '"><span>' + kel.persen + '%</span></div><div class="small muted center">kelengkapan</div></div></div>' +
      '<div class="detail-grid"><div>' + sect + '</div><aside><div class="card"><h3>Catatan admin</h3><p class="muted small">Hanya terlihat oleh admin.</p><textarea id="catAdm" rows="5" maxlength="3000">' + esc(p.catatan_admin || '') + '</textarea><button class="btn primary sm" id="btnCat">Simpan catatan</button></div>' +
      '<div class="card"><h3>Aktivitas terakhir</h3>' + (pk.log && pk.log.length ? '<ul class="log">' + pk.log.map(function (l) { return '<li><b>' + esc(l.aksi) + '</b> <span class="muted small">' + esc(fmtTgl(l.waktu)) + ' · ' + esc(l.nama) + '</span>' + (l.keterangan ? '<div class="small">' + esc(l.keterangan) + '</div>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="muted">Belum ada.</p>') + '</div></aside></div></div>';
    $$('[data-v]').forEach(function (b) {
      b.onclick = function () {
        busy(b, true);
        api('adminVerifikasi', { alumni_id: id, status: b.dataset.v }).then(function (np) { S.adm = null; toast('Status verifikasi: ' + b.dataset.v, 'ok'); renderDetail(np, id); }).catch(function (e) { toast(e.message, 'err'); busy(b, false); });
      };
    });
    $('#btnCat').onclick = function () {
      var b = this; busy(b, true);
      api('adminCatatan', { alumni_id: id, catatan: $('#catAdm').value }).then(function (np) { toast('Catatan disimpan.', 'ok'); renderDetail(np, id); }).catch(function (e) { toast(e.message, 'err'); busy(b, false); });
    };
    $('#btnReset').onclick = function () {
      var m = modal('<h3>Reset password ' + esc(p.nama) + '</h3><p>Password baru akan dibuat otomatis dan ditampilkan sekali di layar.</p>' +
        (p.email || u.email ? '<label class="check"><input type="checkbox" id="rkirim" checked><span>Kirim juga ke email ' + esc(p.email || u.email) + '</span></label>' : '<p class="muted small">Alumni ini tidak memiliki email; sampaikan password secara langsung.</p>') +
        '<div class="actions"><button class="btn ghost" data-x>Batal</button><button class="btn primary" data-ok>Reset password</button></div>', { nofocus: true });
      $('[data-x]', m.el).onclick = m.close;
      $('[data-ok]', m.el).onclick = function () {
        var b = this; busy(b, true);
        api('adminResetPassword', { alumni_id: id, kirimEmail: $('#rkirim', m.el) ? $('#rkirim', m.el).checked : false }).then(function (r) {
          $('.modal', m.el).innerHTML = '<h3>Password baru</h3><p>Username: <b>' + esc(r.username) + '</b></p><p class="pwbox">' + esc(r.password) + '</p><p class="muted small">' + (r.terkirim ? 'Password juga telah dikirim ke email alumni.' : 'Catat dan sampaikan kepada alumni.') + '</p><div class="actions"><button class="btn primary" data-x>Tutup</button></div>';
          $('[data-x]', m.el).onclick = m.close;
        }).catch(function (e) { toast(e.message, 'err'); busy(b, false); });
      };
    };
    $('#btnHapus').onclick = function () {
      var m = modal('<h3>Hapus data alumni</h3><p>Akun, profil, riwayat pekerjaan, sertifikasi, dan prestasi <b>' + esc(p.nama) + '</b> akan dihapus permanen dari database. Tindakan ini tidak dapat dibatalkan.</p>' +
        '<div class="field"><label for="hk">Ketik NIM <b>' + esc(u.username) + '</b> untuk konfirmasi</label><input id="hk" autocomplete="off"></div>' +
        '<div class="actions"><button class="btn ghost" data-x>Batal</button><button class="btn danger" data-ok>Hapus permanen</button></div>');
      $('[data-x]', m.el).onclick = m.close;
      $('[data-ok]', m.el).onclick = function () {
        var b = this; busy(b, true);
        api('adminHapusAlumni', { alumni_id: id, konfirmasi: $('#hk', m.el).value.trim() }).then(function () { m.close(); S.adm = null; toast('Data alumni dihapus.', 'ok'); location.hash = '#/admin/alumni'; })
          .catch(function (e) { toast(e.message, 'err'); busy(b, false); });
      };
    };
  }

  /* ------------------------------ ADMIN: impor ------------------------------ */
  var KOLOM_IMPOR = [
    ['nim', /^nim$|nomor induk/i], ['nama', /^nama/i], ['email', /e-?mail/i], ['hp', /hp|wa|telp|telepon|ponsel/i],
    ['angkatan', /angkatan|masuk/i], ['lulus', /lulus|yudisium/i], ['konsentrasi', /konsentrasi|peminatan|bidang/i],
    ['judul_tesis', /judul/i], ['pembimbing', /pembimbing/i], ['ipk', /ipk/i]
  ];

  function normLulus(v) {
    v = String(v || '').trim(); if (!v) return '';
    var m;
    if ((m = /^(\d{4})-(\d{1,2})/.exec(v))) return m[1] + '-' + ('0' + m[2]).slice(-2);
    if ((m = /^(\d{1,2})[\/\-.](\d{4})$/.exec(v))) return m[2] + '-' + ('0' + m[1]).slice(-2);
    if ((m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/.exec(v))) return m[3] + '-' + ('0' + m[2]).slice(-2);
    var low = v.toLowerCase();
    for (var i = 0; i < 12; i++) if (low.indexOf(BULAN_PANJANG[i].toLowerCase()) >= 0 || low.indexOf(BULAN[i].toLowerCase() + ' ') === 0) { var y = /(\d{4})/.exec(v); if (y) return y[1] + '-' + ('0' + (i + 1)).slice(-2); }
    if (/^\d{4}$/.test(v)) return v + '-08';
    return v;
  }

  function parseImpor(teks) {
    var baris = teks.replace(/\r/g, '').split('\n').filter(function (l) { return l.trim(); });
    if (baris.length < 2) return { rows: [], cols: [] };
    var sep = baris[0].indexOf('\t') >= 0 ? '\t' : baris[0].indexOf(';') >= 0 ? ';' : ',';
    var split = function (l) { return l.split(sep).map(function (x) { return x.trim().replace(/^"|"$/g, ''); }); };
    var head = split(baris[0]);
    var map = head.map(function (h) { for (var i = 0; i < KOLOM_IMPOR.length; i++) if (KOLOM_IMPOR[i][1].test(h)) return KOLOM_IMPOR[i][0]; return null; });
    var seen = {}; map = map.map(function (k) { if (!k || seen[k]) return null; seen[k] = 1; return k; });
    var rows = baris.slice(1).map(function (l) {
      var c = split(l), o = {};
      map.forEach(function (k, i) { if (k) o[k] = c[i] || ''; });
      if (o.lulus) o.lulus = normLulus(o.lulus);
      if (o.konsentrasi) {
        var ko = o.konsentrasi.toLowerCase(), K = S.info.opsi.konsentrasi;
        var kk = K.filter(function (x) { return x.toLowerCase() === ko; })[0] ||
          (/konstruksi|^mk$/.test(ko) ? K[0] : /air|sda/.test(ko) ? K[1] : /transport/.test(ko) ? K[2] : '');
        if (kk) o.konsentrasi = kk;
      }
      return o;
    });
    return { rows: rows, cols: map.filter(String), head: head };
  }

  function viewImpor() {
    app().innerHTML = '<div class="page"><h1 class="pg">Impor Data Alumni</h1><div class="card"><p>Gunakan untuk membuat akun alumni secara massal, misalnya dari daftar wisuda atau SIMTESIS. Salin tabel dari Excel/Google Sheet <b>beserta baris judul kolomnya</b>, lalu tempel di bawah.</p>' +
      '<p class="small muted">Kolom yang dikenali: <b>NIM</b> (wajib), <b>Nama</b> (wajib), Email, HP, Angkatan, Lulus (mis. 2023-08, 8/2023, atau Agustus 2023), Konsentrasi, Judul tesis, Pembimbing, IPK. NIM yang sudah terdaftar tidak digandakan: hanya kolom yang masih kosong yang dilengkapi.</p>' +
      '<textarea id="impT" rows="9" placeholder="NIM&#9;Nama&#9;Email&#9;Lulus&#9;Konsentrasi&#9;Judul tesis"></textarea>' +
      '<div class="btn-row"><button class="btn ghost" id="btnPrev">Pratinjau</button><label class="check"><input type="checkbox" id="impMail"><span>Kirim email undangan berisi username & password awal</span></label></div></div><div id="impRes"></div></div>';
    var parsed = null;
    $('#btnPrev').onclick = function () {
      parsed = parseImpor($('#impT').value);
      var r = $('#impRes');
      if (!parsed.rows.length) { r.innerHTML = '<div class="card notice err">Data tidak terbaca. Pastikan ada baris judul kolom dan minimal satu baris data.</div>'; return; }
      if (parsed.cols.indexOf('nim') < 0 || parsed.cols.indexOf('nama') < 0) { r.innerHTML = '<div class="card notice err">Kolom NIM dan Nama wajib ada. Kolom terbaca: ' + esc(parsed.head.join(', ')) + '</div>'; return; }
      var ada = {}; (S.adm ? S.adm.alumni : []).forEach(function (a) { ada[String(a.nim).toUpperCase()] = 1; });
      r.innerHTML = '<div class="card"><h3>Pratinjau: ' + parsed.rows.length + ' baris</h3><div class="tscroll"><table class="tbl mini"><thead><tr><th>#</th>' + parsed.cols.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '<th>Catatan</th></tr></thead><tbody>' +
        parsed.rows.slice(0, 200).map(function (o, i) {
          var cat = !/^[A-Za-z0-9.\-]{5,20}$/.test(o.nim || '') ? '<span class="badge bad">NIM tidak valid</span>' : ada[String(o.nim).toUpperCase()] ? '<span class="badge">Sudah ada — dilengkapi</span>' : '<span class="badge ok">Baru</span>';
          if (o.konsentrasi && S.info.opsi.konsentrasi.indexOf(o.konsentrasi) < 0) cat += ' <span class="badge wait">Konsentrasi tak dikenal</span>';
          return '<tr><td>' + (i + 1) + '</td>' + parsed.cols.map(function (c) { return '<td>' + esc(o[c]) + '</td>'; }).join('') + '<td>' + cat + '</td></tr>';
        }).join('') + '</tbody></table></div><div class="btn-row"><button class="btn primary" id="btnImpor">Impor ' + parsed.rows.length + ' baris</button></div></div>';
      $('#btnImpor').onclick = function () {
        var b = this; busy(b, true, 'Mengimpor…');
        api('adminImpor', { rows: parsed.rows, kirimEmail: $('#impMail').checked }).then(function (h) {
          S.adm = null;
          r.innerHTML = '<div class="card"><h3>Hasil impor</h3><p><b>' + h.dibuat.length + '</b> akun baru dibuat · <b>' + h.diperbarui + '</b> akun lama dilengkapi · <b>' + h.dilewati.length + '</b> dilewati' + (h.email !== undefined ? ' · <b>' + h.email + '</b> email undangan terkirim' : '') + '</p>' +
            (h.dilewati.length ? '<div class="notice err small">' + h.dilewati.map(function (x) { return 'Baris ' + x.baris + ' (' + esc(x.nim) + '): ' + esc(x.alasan); }).join('<br>') + '</div>' : '') +
            (h.dibuat.length ? '<p>Password awal juga tersimpan di sheet <b>Kredensial Awal</b>. Hapus sheet itu setelah password dibagikan.</p><div class="btn-row"><button class="btn primary sm" id="btnKred">⬇ Unduh kredensial (CSV)</button></div><div class="tscroll"><table class="tbl mini"><thead><tr><th>NIM</th><th>Nama</th><th>Email</th><th>Password awal</th></tr></thead><tbody>' +
              h.dibuat.map(function (x) { return '<tr><td>' + esc(x.nim) + '</td><td>' + esc(x.nama) + '</td><td>' + esc(x.email) + '</td><td><code>' + esc(x.password) + '</code></td></tr>'; }).join('') + '</tbody></table></div>' : '') + '</div>';
          if ($('#btnKred')) $('#btnKred').onclick = function () { unduh('kredensial_alumni.csv', csv([['NIM', 'Nama', 'Email', 'Password awal']].concat(h.dibuat.map(function (x) { return [x.nim, x.nama, x.email, x.password]; })))); };
          toast('Impor selesai.', 'ok');
        }).catch(function (e) { toast(e.message, 'err'); busy(b, false); });
      };
    };
    if (!S.adm) dataAdmin().catch(function () {});
  }

  /* ------------------------------ ADMIN: pengguna & log ------------------------------ */
  function viewPengguna() {
    app().innerHTML = loading();
    api('adminPengguna').then(function (r) { renderPengguna(r.users); }).catch(function (e) { app().innerHTML = errBox(e.message); });
  }

  function renderPengguna(users) {
    app().innerHTML = '<div class="page"><div class="pg-row"><div><h1 class="pg">Akun Admin</h1><p class="muted">Admin dapat melihat dan mengubah seluruh data alumni.</p></div><button class="btn primary sm" id="btnTambah">+ Tambah admin</button></div>' +
      '<div class="card table-card"><table class="tbl"><thead><tr><th>Nama</th><th>Username</th><th>Email</th><th>Status</th><th>Login terakhir</th><th></th></tr></thead><tbody>' +
      users.map(function (u) { return '<tr><td><b>' + esc(u.nama) + '</b></td><td>' + esc(u.username) + '</td><td>' + esc(u.email || '—') + '</td><td>' + (u.aktif === 'Ya' ? '<span class="badge ok">Aktif</span>' : '<span class="badge bad">Nonaktif</span>') + '</td><td>' + esc(u.login_terakhir ? fmtTgl(u.login_terakhir) : '—') + '</td><td><button class="btn ghost sm" data-u="' + esc(u.id) + '">Ubah</button></td></tr>'; }).join('') +
      '</tbody></table></div></div>';
    var form = function (u) {
      u = u || {};
      var m = modal('<h3>' + (u.id ? 'Ubah admin' : 'Tambah admin') + '</h3><form class="stack" id="fU"><div class="field"><label>Nama</label><input name="nama" value="' + esc(u.nama || '') + '" required></div>' +
        '<div class="grid2"><div class="field"><label>Username</label><input name="username" value="' + esc(u.username || '') + '" required></div><div class="field"><label>Email</label><input name="email" type="email" value="' + esc(u.email || '') + '"></div></div>' +
        '<div class="field"><label>' + (u.id ? 'Password baru (kosongkan jika tidak diganti)' : 'Password (min. 8 karakter)') + '</label><input name="password" type="password" autocomplete="new-password"></div>' +
        (u.id ? '<label class="check"><input type="checkbox" name="aktif"' + (u.aktif === 'Ya' ? ' checked' : '') + '><span>Akun aktif</span></label>' : '') +
        '<div class="actions"><button type="button" class="btn ghost" data-x>Batal</button><button class="btn primary">Simpan</button></div></form>');
      $('[data-x]', m.el).onclick = m.close;
      $('#fU', m.el).onsubmit = function (e) {
        e.preventDefault(); var fm = this, b = $('button.primary', fm); busy(b, true);
        api('adminSimpanUser', { id: u.id, role: 'admin', nama: fm.nama.value, username: fm.username.value, email: fm.email.value, password: fm.password.value, aktif: fm.aktif ? fm.aktif.checked : true })
          .then(function (r) { m.close(); toast('Tersimpan.', 'ok'); renderPengguna(r.users); }).catch(function (er) { toast(er.message, 'err'); busy(b, false); });
      };
    };
    $('#btnTambah').onclick = function () { form(); };
    $$('[data-u]').forEach(function (b) { b.onclick = function () { form(users.filter(function (u) { return u.id === b.dataset.u; })[0]); }; });
  }

  function viewLog() {
    app().innerHTML = loading();
    api('adminLog').then(function (r) {
      app().innerHTML = '<div class="page wide"><h1 class="pg">Aktivitas Terakhir</h1><p class="muted">300 aktivitas terbaru. Riwayat lengkap ada di sheet <b>Log</b>.</p><div class="card table-card"><div class="tscroll"><table class="tbl"><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Keterangan</th></tr></thead><tbody>' +
        r.log.map(function (l) { return '<tr><td class="nowrap">' + esc(fmtTgl(l.waktu)) + '</td><td>' + esc(l.nama) + '</td><td>' + esc(l.aksi) + '</td><td>' + esc(l.keterangan) + '</td></tr>'; }).join('') + '</tbody></table></div></div></div>';
    }).catch(function (e) { app().innerHTML = errBox(e.message); });
  }

  /* ------------------------------ Boot ------------------------------ */
  window.addEventListener('beforeunload', function (e) { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });
  window.addEventListener('hashchange', route);

  function boot() {
    var cache = jsonParse(sessionStorage.getItem('simalumni_info'));
    var go = function (info) { S.info = info; route(); };
    if (cache && cache._web === VERSI_WEB) { go(cache); api('info').then(function (i) { i._web = VERSI_WEB; sessionStorage.setItem('simalumni_info', JSON.stringify(i)); if (i.versi !== cache.versi) go(i); }).catch(function () {}); return; }
    api('info').then(function (i) { i._web = VERSI_WEB; try { sessionStorage.setItem('simalumni_info', JSON.stringify(i)); } catch (e) { /* abaikan */ } go(i); })
      .catch(function (e) { app().innerHTML = '<section class="center-page">' + errBox(e.message, true) + '</section>'; });
  }
  boot();
})();
