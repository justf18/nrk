'use strict';
/* Pengumuman Nilai — antarmuka siswa & admin. Semua data ditampilkan lewat textContent (aman dari XSS). */
const $app = document.getElementById('app');
const fmtInt = new Intl.NumberFormat('id-ID');
const fmt2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDate = (iso) => iso ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(new Date(iso)) + ' WIB' : '';
const STATUS = { sesuai: 'Sudah dikonfirmasi', dilaporkan: 'Ada laporan kesalahan', belum: 'Belum dikonfirmasi' };
let INFO = { sekolah: '', judul: '' };

// ───────── util DOM ─────────
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
}
const mount = (...nodes) => { $app.replaceChildren(...nodes); window.scrollTo(0, 0); };
function toast(msg, bad) {
  const t = document.getElementById('toast'); t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.className = ''), 3800);
}
async function api(method, url, body) {
  const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  let data = null; try { data = await r.json(); } catch { /* bukan JSON */ }
  if (r.status === 401 && !url.endsWith('/login') && !url.endsWith('/me')) { toast('Sesi berakhir, silakan masuk kembali.', true); await showLogin(); throw new Error('sesi'); }
  if (!r.ok) throw new Error((data && data.error) || 'Terjadi kesalahan');
  return data;
}
const icon = (ds, s = 22) => { const n = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); n.setAttribute('viewBox', '0 0 24 24'); n.setAttribute('width', s); n.setAttribute('height', s);
  n.setAttribute('fill', 'none'); n.setAttribute('stroke', 'currentColor'); n.setAttribute('stroke-width', '2.2'); n.setAttribute('stroke-linecap', 'round'); n.setAttribute('stroke-linejoin', 'round');
  for (const d of [].concat(ds)) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); n.append(p); } return n; };
const CHECK = 'M5 12.5l4.5 4.5L19 7';
const EYE = ['M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z', 'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z'];
const EYE_OFF = [...EYE, 'M4 4l16 16'];

function modal({ title, body, actions = [], wide = false, onClose }) {
  const dlg = h('dialog', { class: wide ? 'wide' : '' });
  const close = () => { dlg.close(); };
  dlg.append(h('div', { class: 'dlg-h' }, h('h2', null, title), h('button', { class: 'x', 'aria-label': 'Tutup', onclick: close }, '×')), h('div', { class: 'dlg-b' }, body));
  if (actions.length) dlg.append(h('div', { class: 'dlg-f' }, actions));
  dlg.addEventListener('close', () => { dlg.remove(); onClose && onClose(); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  document.body.append(dlg); dlg.showModal();
  return { close, el: dlg };
}
const confirmBox = (title, text, okLabel, danger) => new Promise((res) => {
  let done = false;
  const m = modal({ title, body: h('p', { style: 'margin:0' }, text), onClose: () => !done && res(false),
    actions: [h('button', { class: 'btn', onclick: () => m.close() }, 'Batal'),
      h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), onclick: () => { done = true; res(true); m.close(); } }, okLabel)] });
});
const statusChip = (s) => h('span', { class: 'chip ' + s }, STATUS[s] || s);

// Singkat nama mapel untuk layar kecil
function shortMapel(nama) {
  const n = nama.toLowerCase();
  if (n.includes('agama')) return 'P. Agama';
  if (n.includes('pancasila')) return 'Pancasila';
  if (n.includes('indonesia')) return 'B. Indo';
  if (n.includes('inggris')) return 'B. Inggris';
  if (n.includes('matematika') && n.includes('lanjut')) return 'Mat. Lanjut';
  if (n.includes('matematika')) return 'Mat. Umum';
  if (n.includes('alam') || n.includes('ipa')) return 'IPA';
  if (n.includes('sosial') || n.includes('ips')) return 'IPS';
  if (n.includes('jasmani') || n.includes('pjok') || n.includes('olahraga')) return 'PJOK';
  if (n.includes('jepang')) return 'Jepang';
  if (n.includes('seni')) return 'Seni';
  if (n.includes('prakarya')) return 'Prakarya';
  if (n.includes('informatika')) return 'Informatika';
  if (n.includes('sejarah')) return 'Sejarah';
  if (n.includes('geografi')) return 'Geografi';
  if (n.includes('ekonomi')) return 'Ekonomi';
  if (n.includes('sosiologi')) return 'Sosiologi';
  if (n.includes('biologi')) return 'Biologi';
  if (n.includes('fisika')) return 'Fisika';
  if (n.includes('kimia')) return 'Kimia';
  return nama;
}

// ───────── tabel nilai (dipakai siswa & admin) ─────────
function gradeTable(p, { onCell, editable }) {
  const aktif = p.semesterAktif || [true, true, true, true, true, true];
  const small = window.innerWidth < 640;
  const head = h('tr', null,
    h('th', null, 'No'),
    h('th', { class: 'm' }, 'Mata Pelajaran'),
    [1, 2, 3, 4, 5, 6].map((s, i) => aktif[i] ? h('th', null, 'Smt ' + s) : null),
    h('th', { class: 'sum' }, 'Jumlah'),
    h('th', { class: 'sum' }, 'Pembagi'),
    h('th', { class: 'avg' }, 'Rata-rata'));
  const row = (m, i, extra) => h('tr', null,
    h('td', null, extra ? '•' : i + 1),
    h('td', { class: 'm', title: m.nama }, small ? shortMapel(m.nama) : m.nama),
    m.nilai.map((v, si) => aktif[si] ? h('td', { class: 'n' + (v == null ? ' nil' : '') },
      onCell ? h('button', { class: 'cell-btn', title: editable ? 'Klik untuk mengubah nilai' : 'Klik jika nilai ini salah', onclick: () => onCell(m.nama, si + 1, v) }, v == null ? '–' : String(v)) : v == null ? '–' : String(v)) : null),
    h('td', { class: 'n sum' }, fmtInt.format(m.jumlah)),
    h('td', { class: 'n sum' }, String(m.pembagi)),
    h('td', { class: 'n avg' }, m.rerata == null ? '–' : fmt2.format(m.rerata)));
  const r = p.ringkasan;
  const foot = [
    h('tr', null, h('td', { colspan: 2, class: 'm' }, 'Jumlah nilai per semester'),
      p.perSemester.map((s, i) => aktif[i] ? h('td', { class: 'n' }, s.pembagi ? fmtInt.format(s.jumlah) : '–') : null),
      h('td', { class: 'n' }, fmtInt.format(r.jumlah)), h('td', null, ''), h('td', null, '')),
    h('tr', null, h('td', { colspan: 2, class: 'm' }, 'Pembagi per semester'),
      p.perSemester.map((s, i) => aktif[i] ? h('td', { class: 'n' }, s.pembagi ? String(s.pembagi) : '–') : null),
      h('td', null, ''), h('td', { class: 'n' }, String(r.pembagi)), h('td', null, '')),
    h('tr', null, h('td', { colspan: 2, class: 'm' }, 'Rata-rata per semester'),
      p.perSemester.map((s, i) => aktif[i] ? h('td', { class: 'n' }, s.rerata == null ? '–' : fmt2.format(s.rerata)) : null),
      h('td', null, ''), h('td', null, ''), h('td', { class: 'n avg' }, r.rerata == null ? '–' : fmt2.format(r.rerata))),
  ];
  return h('div', { class: 'tablewrap' + (editable ? ' edit' : '') }, h('table', { class: 'g' },
    h('thead', null, head), h('tbody', null, p.mapel.map((m, i) => row(m, i))), h('tfoot', null, foot)));
}
function extraTable(p, opts) {
  if (!p.tambahan.length) return null;
  const aktif = p.semesterAktif || [true, true, true, true, true, true];
  const t = h('table', { class: 'g', style: 'min-width:700px' }, h('thead', null, h('tr', null, h('th', null, ''), h('th', { class: 'm' }, 'Mata Pelajaran Tambahan (Mutasi)'),
    [1, 2, 3, 4, 5, 6].map((s, i) => aktif[i] ? h('th', null, 'Smt ' + s) : null), h('th', { class: 'sum' }, 'Jumlah'), h('th', { class: 'sum' }, 'Pembagi'), h('th', { class: 'avg' }, 'Rata-rata'))),
    h('tbody', null, p.tambahan.map((m) => h('tr', null, h('td', null, '•'), h('td', { class: 'm' }, m.nama),
      m.nilai.map((v, si) => aktif[si] ? h('td', { class: 'n' + (v == null ? ' nil' : '') }, opts.onCell ? h('button', { class: 'cell-btn', onclick: () => opts.onCell(m.nama, si + 1, v) }, v == null ? '–' : String(v)) : v == null ? '–' : String(v)) : null),
      h('td', { class: 'n sum' }, fmtInt.format(m.jumlah)), h('td', { class: 'n sum' }, String(m.pembagi)), h('td', { class: 'n avg' }, fmt2.format(m.rerata))))));
  return h('div', { style: 'margin-top:16px' }, h('div', { class: 'tablewrap' + (opts.editable ? ' edit' : '') }, t),
    h('p', { class: 'tnote' }, 'Nilai mapel tambahan ini tidak dihitung dalam jumlah, rata-rata, dan peringkat di atas.'));
}function statTiles(p) {
  const r = p.ringkasan;
  return h('div', { class: 'stats' },
    h('div', { class: 'stat hl' }, h('div', { class: 'k' }, 'Rata-rata keseluruhan'), h('div', { class: 'v' }, r.rerata == null ? '–' : fmt2.format(r.rerata)), h('div', { class: 'd' }, 'Semester 1–6')),
    h('div', { class: 'stat' }, h('div', { class: 'k' }, 'Jumlah nilai'), h('div', { class: 'v' }, fmtInt.format(r.jumlah)), h('div', { class: 'd' }, 'Total seluruh nilai')),
    h('div', { class: 'stat' }, h('div', { class: 'k' }, 'Pembagi'), h('div', { class: 'v' }, String(r.pembagi)), h('div', { class: 'd' }, `${r.jumlahMapel} mapel × semester terisi`)),
    h('div', { class: 'stat' }, h('div', { class: 'k' }, 'Peringkat kelas'), h('div', { class: 'v' }, r.rankKelas), h('div', { class: 'd' }, `dari ${r.totalKelas} siswa`)),
    h('div', { class: 'stat' }, h('div', { class: 'k' }, 'Peringkat angkatan'), h('div', { class: 'v' }, r.rankAngkatan), h('div', { class: 'd' }, `dari ${r.totalAngkatan} siswa`)));
}
const formula = (r) => h('p', { class: 'formula' }, 'Rata-rata keseluruhan = Jumlah nilai ÷ Pembagi = ',
  h('b', null, fmtInt.format(r.jumlah)), ' ÷ ', h('b', null, String(r.pembagi)), ' = ', h('b', null, r.rerata == null ? '–' : fmt2.format(r.rerata)));
const note6 = (p) => p.perSemester[5].pembagi === 0 ? h('p', { class: 'tnote' }, 'Nilai Semester 6 belum tersedia, sehingga belum ikut dihitung. Tanda “–” berarti tidak ada nilai.') : h('p', { class: 'tnote' }, 'Tanda “–” berarti tidak ada nilai.');

function topbar(nama, extra) {
  return h('header', { class: 'top' }, h('div', { class: 'wrap' },
    h('div', { class: 'brand' }, h('img', { class: 'logo-sm', src: '/logo.png', alt: 'Logo ' + INFO.sekolah, width: 38, height: 38 }), h('div', null, INFO.judul, h('small', null, INFO.sekolah))),
    h('span', { class: 'who' }, nama), extra,
    h('button', { class: 'btn sm', onclick: async () => { try { await api('POST', '/api/logout', {}); } catch {} showLogin(); } }, 'Keluar')));
}

// ───────── login ─────────
async function showLogin(msg) {
  const err = h('div', { class: 'err', hidden: true, role: 'alert' });
  const u = h('input', { class: 'inp', id: 'u', autocomplete: 'username', inputmode: 'text', required: true, autofocus: true, placeholder: 'NISN (10 digit)' });
  const pw = h('input', { class: 'inp', id: 'p', type: 'password', autocomplete: 'current-password', required: true, placeholder: 'Password' });
  const tog = h('button', { type: 'button', 'aria-label': 'Tampilkan password', title: 'Tampilkan password' }, icon(EYE, 20));
  tog.addEventListener('click', () => {
    const show = pw.type === 'password'; pw.type = show ? 'text' : 'password';
    const lbl = show ? 'Sembunyikan password' : 'Tampilkan password';
    tog.setAttribute('aria-label', lbl); tog.title = lbl; tog.replaceChildren(icon(show ? EYE_OFF : EYE, 20));
  });
  const btn = h('button', { class: 'btn primary', type: 'submit' }, 'Masuk');
  const form = h('form', { onsubmit: async (e) => {
    e.preventDefault(); err.hidden = true; btn.disabled = true; btn.textContent = 'Memeriksa…';
    try { const r = await api('POST', '/api/login', { username: u.value.trim(), password: pw.value }); await route(r); }
    catch (x) { err.textContent = x.message; err.hidden = false; btn.disabled = false; btn.textContent = 'Masuk'; pw.select(); }
  } },
    h('label', { class: 'f', for: 'u' }, 'Username'), u,
    h('label', { class: 'f', for: 'p' }, 'Password'), h('div', { class: 'pw' }, pw, tog),
    h('p', { class: 'hint' }, 'Siswa: username adalah NISN. Password awal juga NISN.'), err, btn);
  if (msg) { err.textContent = msg; err.hidden = false; }
  mount(h('div', { class: 'login' }, h('div', { class: 'login-card' },
    h('img', { class: 'logo-lg', src: '/logo.png', alt: 'Logo ' + INFO.sekolah, width: 112, height: 112 }),
    h('p', { class: 'eyebrow' }, INFO.sekolah), h('h1', null, INFO.judul), form)));
}

// ───────── siswa ─────────
async function showSiswa(initialTab = 0) {
  const [p, elg, snpmb] = await Promise.all([
    api('GET', '/api/saya'),
    api('GET', '/api/saya/eligible'),
    api('GET', '/api/saya/snpmb'),
  ]);
  const open = () => p.laporan.filter((l) => l.status === 'baru').length;
  let cur = initialTab;
  const reload = () => showSiswa(cur);

  function laporModal(mapel, smt, nilai) {
    const opts = [...p.mapel, ...p.tambahan].map((m) => m.nama);
    const sMapel = h('select', { class: 'inp', id: 'lm' }, h('option', { value: '' }, '— pilih mata pelajaran —'), opts.map((n) => h('option', { value: n, selected: n === mapel }, n)),
      h('option', { value: 'Mata pelajaran tidak tercantum' }, 'Mata pelajaran tidak tercantum'), h('option', { value: 'Data identitas / lainnya' }, 'Data identitas / lainnya'));
    const sSmt = h('select', { class: 'inp', id: 'ls' }, h('option', { value: '0' }, 'Tidak spesifik'), [1, 2, 3, 4, 5, 6].map((s) => h('option', { value: s, selected: s === smt }, 'Semester ' + s)));
    const nRapor = h('input', { class: 'inp', id: 'ln', type: 'number', min: 0, max: 100, inputmode: 'numeric', placeholder: 'mis. 87' });
    const cat = h('textarea', { class: 'inp', id: 'lc', maxlength: 500, placeholder: 'Jelaskan kesalahannya, mis. “Nilai di rapor semester 3 adalah 87, di sini tertulis 78.”' });
    const err = h('div', { class: 'err', hidden: true, role: 'alert' });
    const sendBtn = h('button', { class: 'btn danger', onclick: async () => {
      err.hidden = true; sendBtn.disabled = true;
      try { await api('POST', '/api/saya/laporan', { mapel: sMapel.value, smt: Number(sSmt.value), nilaiRapor: nRapor.value === '' ? null : Number(nRapor.value), catatan: cat.value });
        m.close(); toast('Laporan terkirim. Admin akan memeriksanya.'); reload(); }
      catch (x) { err.textContent = x.message; err.hidden = false; sendBtn.disabled = false; }
    } }, 'Kirim laporan');
    const m = modal({ title: 'Laporkan kesalahan nilai', actions: [h('button', { class: 'btn', onclick: () => m.close() }, 'Batal'), sendBtn],
      body: h('div', null,
        smt && nilai != null ? h('p', { class: 'hint', style: 'margin-top:0' }, `Nilai tercatat di sistem: ${nilai}`) : null,
        h('label', { class: 'f', for: 'lm', style: 'margin-top:0' }, 'Mata pelajaran'), sMapel,
        h('div', { class: 'two' }, h('div', null, h('label', { class: 'f', for: 'ls' }, 'Semester'), sSmt), h('div', null, h('label', { class: 'f', for: 'ln' }, 'Nilai yang benar (di rapor)'), nRapor)),
        h('label', { class: 'f', for: 'lc' }, 'Keterangan'), cat, err,
        h('p', { class: 'hint' }, 'Sebaiknya siapkan rapor asli/fotokopi sebagai bukti saat admin memeriksa.')) });
    if (!mapel) setTimeout(() => sMapel.focus(), 50);
  }

  async function doConfirm() {
    if (await confirmBox('Konfirmasi nilai sesuai?', 'Dengan menekan Ya, Anda menyatakan seluruh nilai Semester 1–6 di halaman ini sudah sesuai dengan rapor. Setelah dikonfirmasi, nilai tidak dapat dilaporkan lagi kecuali oleh admin.', 'Ya, nilai sudah sesuai')) {
      try { await api('POST', '/api/saya/konfirmasi', {}); toast('Terima kasih, konfirmasi Anda tersimpan.'); reload(); } catch (x) { toast(x.message, true); }
    }
  }

  function pwModal() {
    const a = h('input', { class: 'inp', type: 'password', id: 'pa', autocomplete: 'current-password' }), b = h('input', { class: 'inp', type: 'password', id: 'pb', autocomplete: 'new-password' });
    const err = h('div', { class: 'err', hidden: true });
    const save = h('button', { class: 'btn primary', onclick: async () => {
      err.hidden = true;
      try { await api('POST', '/api/saya/password', { lama: a.value, baru: b.value }); m.close(); toast('Password berhasil diganti.'); reload(); }
      catch (x) { err.textContent = x.message; err.hidden = false; }
    } }, 'Simpan');
    const m = modal({ title: 'Ganti password', actions: [h('button', { class: 'btn', onclick: () => m.close() }, 'Batal'), save],
      body: h('div', null, h('label', { class: 'f', for: 'pa', style: 'margin-top:0' }, 'Password saat ini'), a, h('label', { class: 'f', for: 'pb' }, 'Password baru'), b,
        h('p', { class: 'hint' }, 'Minimal 6 karakter dan tidak boleh sama dengan NISN. Jika lupa, minta admin mereset ke NISN.'), err) });
  }

  const id = p.identitas;
  const sesuai = p.status === 'sesuai';
  const agree = h('input', { type: 'checkbox', id: 'agree' });
  const okBtn = h('button', { class: 'btn primary', disabled: true, onclick: doConfirm }, [icon(CHECK, 18), ' Nilai sudah sesuai dengan rapor']);
  agree.addEventListener('change', () => (okBtn.disabled = !agree.checked || open() > 0));
  const nOpen = open();

  // ── Menu 1: Cek Nilai (tanpa peringkat, konfirmasi tegas) ──
  const actionPanel = sesuai
    ? h('section', { class: 'act okpanel no-print' }, h('h2', null, '✓ Anda sudah mengonfirmasi nilai'), h('p', null, 'Dikonfirmasi pada ' + fmtDate(p.konfirmasiPada) + '. Jika ternyata ada kesalahan, hubungi admin/wali kelas.'))
    : h('section', { class: 'act no-print' }, h('h2', null, 'Apakah nilai di atas sudah sesuai dengan rapor?'),
      nOpen ? h('p', null, `Anda memiliki ${nOpen} laporan yang sedang diproses admin. Tombol konfirmasi aktif kembali setelah semua laporan selesai.`)
            : h('p', null, 'Cocokkan setiap nilai dengan rapor Anda. Klik angka pada tabel jika ada yang salah.'),
      nOpen ? null : h('label', { class: 'check' }, agree, h('span', null, 'Saya sudah memeriksa seluruh nilai Semester 1–6 dan mencocokkannya dengan rapor.')),
      h('div', { class: 'btns' }, nOpen ? null : okBtn, h('button', { class: 'btn danger', onclick: () => laporModal() }, '⚠ Ada nilai yang salah — laporkan')));

  const tab1Content = h('div', null,
    h('section', { class: 'card' }, h('div', { class: 'row', style: 'margin-bottom:12px' }, h('h2', { style: 'margin:0' }, 'Identitas siswa'), h('span', { class: 'sp' }), statusChip(p.status),
      h('button', { class: 'btn sm no-print', onclick: () => window.print() }, 'Cetak')),
      h('dl', { class: 'ident' },
        h('div', { class: 'wide' }, h('dt', null, 'Nama'), h('dd', null, id.nama)), h('div', null, h('dt', null, 'Kelas'), h('dd', null, id.kelas)),
        h('div', null, h('dt', null, 'NISN'), h('dd', { class: 'num' }, id.nisn)), h('div', null, h('dt', null, 'NIS'), h('dd', { class: 'num' }, id.nis || '–')))),
    h('p', { class: 'hint', style: 'margin:12px 0' }, 'Rata-rata keseluruhan: ' + (p.ringkasan.rerata == null ? '–' : fmt2.format(p.ringkasan.rerata))),
    h('section', { class: 'card', style: 'margin-top:16px' },
      h('h2', null, 'Nilai rapor Semester 1–6'),
      gradeTable(p, { onCell: sesuai ? null : (m, s, v) => laporModal(m, s, v) }),
      note6(p),
      extraTable(p, { onCell: sesuai ? null : (m, s, v) => laporModal(m, s, v) }),
      formula(p.ringkasan)),
    p.laporan.length ? h('section', { class: 'card' }, h('h2', null, 'Laporan Anda'), p.laporan.map((l) => h('div', { class: 'lap' },
      h('div', { class: 't' }, h('span', null, l.mapel + (l.smt ? ` · Semester ${l.smt}` : '')), h('span', { class: 'chip ' + l.status }, l.status === 'baru' ? 'Diproses' : 'Selesai'),
        l.nilai_rapor != null ? h('span', { class: 'cmp' }, l.nilai_sistem != null ? h('s', null, l.nilai_sistem) : null, l.nilai_sistem != null ? '→' : 'Nilai rapor:', h('b', null, l.nilai_rapor)) : null),
      h('div', { class: 'm' }, 'Dikirim ' + fmtDate(l.dibuat)), h('p', null, l.catatan),
      l.catatan_admin || l.selesai_pada ? h('div', { class: 'adm' }, h('b', null, 'Admin: '), l.catatan_admin || 'Laporan telah diselesaikan.') : null))) : null,
    actionPanel);

  // ── Menu 2: Eligible SNBP ──
  const eligibleCard = !elg.terbuka
    ? h('section', { class: 'card', style: 'text-align:center;padding:32px 20px' },
        h('div', { style: 'font-size:36px;margin-bottom:8px' }, '🔒'),
        h('h2', { style: 'margin-bottom:8px' }, 'Pengumuman Eligible SNBP Belum Dibuka'),
        h('p', { class: 'hint', style: 'margin:0 auto;max-width:44ch' }, 'Menu pengumuman peringkat eligible SNBP saat ini masih dikunci oleh admin. Silakan periksa kembali setelah jadwal pengumuman diaktifkan.'))
    : h('section', { class: 'card', style: elg.eligible ? 'border-color:#a8d9bf;background:var(--ok-soft)' : 'border-color:#efd49b;background:var(--warn-soft)' },
        h('div', { class: 'row', style: 'margin-bottom:10px' },
          h('h2', { style: 'margin:0' }, 'Eligible SNBP'),
          h('span', { class: 'sp' }),
          h('span', { class: 'chip ' + (elg.eligible ? 'sesuai' : 'belum') }, elg.eligible ? 'ELIGIBLE SNBP' : 'BELUM ELIGIBLE')),
        h('p', { style: 'margin:0 0 12px;font-weight:500' }, elg.eligible
          ? `Selamat! Berdasarkan peringkat angkatan saat ini, Anda masuk dalam kuota siswa eligible SNBP.`
          : `Mohon maaf, berdasarkan peringkat angkatan saat ini, Anda belum masuk dalam kuota siswa eligible SNBP.`),
        h('div', { class: 'stats', style: 'margin-top:0' },
          h('div', { class: 'stat' }, h('div', { class: 'k' }, 'Peringkat Angkatan'), h('div', { class: 'v' }, elg.rankAngkatan), h('div', { class: 'd' }, `dari ${elg.totalAngkatan} siswa`)),
          h('div', { class: 'stat' }, h('div', { class: 'k' }, 'Kuota Eligible (40%)'), h('div', { class: 'v' }, elg.kuota), h('div', { class: 'd' }, 'peringkat teratas')),
          h('div', { class: 'stat' }, h('div', { class: 'k' }, 'Rata-rata Nilai'), h('div', { class: 'v' }, elg.rerata == null ? '–' : fmt2.format(elg.rerata)), h('div', { class: 'd' }, 'Semester 1–6'))));

  const tab2Content = h('div', null,
    eligibleCard,
    h('section', { class: 'card', style: 'margin-top:16px' },
      h('h2', null, 'Nilai lengkap Semester 1–6'),
      gradeTable(p, { onCell: null }),
      note6(p),
      extraTable(p, { onCell: null }),
      formula(p.ringkasan),
      h('p', { class: 'hint' }, `Jumlah nilai: ${fmtInt.format(p.ringkasan.jumlah)} · Pembagi: ${p.ringkasan.pembagi} · Rata-rata: ${p.ringkasan.rerata == null ? '–' : fmt2.format(p.ringkasan.rerata)}`)));

    // ── Menu 3: Data Akun SNPMB ──
  const sEmail = h('input', { class: 'inp', id: 'sn-email', type: 'email', required: true, value: snpmb.email || '', placeholder: 'contoh@email.com', autocomplete: 'email' });
  const sPass = h('input', { class: 'inp', id: 'sn-pass', type: 'password', required: true, value: snpmb.password || '', placeholder: 'Minimal 8 karakter: huruf besar, kecil, angka', autocomplete: 'new-password' });
  const sTog = h('button', { type: 'button', 'aria-label': 'Tampilkan password', title: 'Tampilkan password' }, icon(EYE, 20));
  sTog.addEventListener('click', () => {
    const show = sPass.type === 'password'; sPass.type = show ? 'text' : 'password';
    sTog.replaceChildren(icon(show ? EYE_OFF : EYE, 20));
  });
  const sErr = h('div', { class: 'err', hidden: true, role: 'alert' });

  // Validasi real-time (opsional tapi membantu)
  const checkPass = (pw) => {
    if (pw.length < 8) return 'Password SNPMB minimal 8 karakter.';
    if (!/[a-z]/.test(pw)) return 'Password SNPMB harus mengandung huruf kecil.';
    if (!/[A-Z]/.test(pw)) return 'Password SNPMB harus mengandung huruf besar.';
    if (!/[0-9]/.test(pw)) return 'Password SNPMB harus mengandung angka.';
    return '';
  };
  const passHint = h('p', { class: 'hint', style: 'margin-top:6px' }, 'Syarat: minimal 8 karakter, mengandung huruf besar, huruf kecil, dan angka.');
  sPass.addEventListener('input', () => {
    const msg = checkPass(sPass.value);
    passHint.textContent = msg || 'Password memenuhi syarat.';
    passHint.style.color = msg ? 'var(--bad)' : 'var(--ok)';
  });

  const sBtn = h('button', { class: 'btn primary', type: 'submit', style: 'margin-top:16px' }, snpmb.diubah ? 'Perbarui Akun SNPMB' : 'Simpan Akun SNPMB');
  const snpmbCard = h('section', { class: 'card' },
    h('div', { class: 'row', style: 'margin-bottom:8px' },
      h('h2', { style: 'margin:0' }, 'Data Akun SNPMB'),
      h('span', { class: 'sp' }),
      snpmb.diubah ? h('span', { class: 'chip sesuai' }, 'Sudah disimpan') : h('span', { class: 'chip belum' }, 'Belum diisi')),
    h('p', { class: 'hint', style: 'margin:0 0 12px' }, 'Masukkan email dan password akun SNPMB Anda untuk pendataan sekolah.' + (snpmb.diubah ? ` Terakhir diperbarui: ${fmtDate(snpmb.diubah)}.` : '')),
    h('form', { onsubmit: async (e) => {
      e.preventDefault(); sErr.hidden = true;
      const email = sEmail.value.trim();
      const pw = sPass.value;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        sErr.textContent = 'Format email SNPMB tidak valid.'; sErr.hidden = false; return;
      }
      const passMsg = checkPass(pw);
      if (passMsg) {
        sErr.textContent = passMsg; sErr.hidden = false; return;
      }
      sBtn.disabled = true; sBtn.textContent = 'Menyimpan…';
      try {
        await api('POST', '/api/saya/snpmb', { email, password: pw });
        toast('Data akun SNPMB berhasil disimpan.');
        showSiswa(2);
      } catch (x) {
        sErr.textContent = x.message; sErr.hidden = false; sBtn.disabled = false; sBtn.textContent = snpmb.diubah ? 'Perbarui Akun SNPMB' : 'Simpan Akun SNPMB';
      }
    } },
      h('label', { class: 'f', for: 'sn-email', style: 'margin-top:0' }, 'Email Akun SNPMB'), sEmail,
      h('label', { class: 'f', for: 'sn-pass' }, 'Password Akun SNPMB'), h('div', { class: 'pw' }, sPass, sTog),
      passHint, sErr, sBtn));

  const tab3Content = h('div', null, snpmbCard);

  // ── Sidebar ──
  const menuItems = [
    { label: 'Cek Nilai', content: tab1Content },
    { label: elg.terbuka ? 'Pengumuman Eligible SNBP' : 'Pengumuman Eligible SNBP 🔒', content: tab2Content },
    { label: 'Data Akun SNPMB', content: tab3Content },
  ];

  const contentBox = h('div');
  const sidebar = h('aside', { class: 'sidebar', id: 'sidebar' },
    h('h2', null, 'Menu Siswa'),
    ...menuItems.map((m, i) => h('button', {
      class: 'nav', 'aria-selected': i === cur,
      onclick: () => { cur = i; drawSidebar(); contentBox.replaceChildren(m.content); if (window.innerWidth < 900) closeSidebar(); }
    }, m.label)),
    h('span', { class: 'sp' }),
    h('button', { class: 'nav', onclick: pwModal }, 'Ganti password'),
    h('button', { class: 'nav', onclick: async () => { try { await api('POST', '/api/logout', {}); } catch {} showLogin(); } }, 'Keluar'));

  const drawSidebar = () => {
    const btns = sidebar.querySelectorAll('button.nav');
    for (let i = 0; i < menuItems.length; i++) btns[i].setAttribute('aria-selected', i === cur);
  };

  const backdrop = h('div', { class: 'sidebar-backdrop', onclick: closeSidebar });
  const menuBtn = h('button', { class: 'menu-btn', 'aria-label': 'Buka menu', onclick: () => { sidebar.classList.toggle('open'); backdrop.classList.toggle('show'); } }, '☰');
  function closeSidebar() { sidebar.classList.remove('open'); backdrop.classList.remove('show'); }

  const mainArea = h('div', { class: 'main-area' },
    h('main', null, h('div', { class: 'wrap' },
      p.defaultPw ? h('div', { class: 'banner no-print' }, h('span', null, 'Anda masih memakai password awal (NISN). Demi keamanan, disarankan menggantinya.'), h('button', { class: 'btn sm', onclick: pwModal }, 'Ganti sekarang')) : null,
      contentBox)));

  contentBox.replaceChildren(menuItems[cur].content);

  mount(h('div', { class: 'app-shell' }, sidebar, backdrop, menuBtn, mainArea));
}

// ───────── admin ─────────
async function showAdmin() {
  const tabs = ['Ringkasan', 'Data Siswa', 'Laporan', 'Akun SNPMB'];
  let cur = 0;
  const body = h('div');
  const tabBar = h('div', { class: 'tabs', role: 'tablist' });
  let laporanBaru = 0;
  const drawTabs = () => tabBar.replaceChildren(...tabs.map((t, i) => h('button', { class: 'tab', role: 'tab', 'aria-selected': i === cur, onclick: () => { cur = i; drawTabs(); render(); } },
    t, i === 2 && laporanBaru ? h('span', { class: 'badge' }, laporanBaru) : null)));
  async function render() {
    body.replaceChildren(h('p', { class: 'boot' }, 'Memuat…'));
    try { body.replaceChildren(await [tabRingkasan, tabSiswa, tabLaporan, tabSnpmb][cur]()); } catch (e) { if (e.message !== 'sesi') body.replaceChildren(h('div', { class: 'err' }, e.message)); }
  }
  async function refreshBadge() { try { laporanBaru = (await api('GET', '/api/admin/ringkasan')).laporanBaru; drawTabs(); } catch {} }

  async function tabRingkasan() {
  const [r, set] = await Promise.all([api('GET', '/api/admin/ringkasan'), api('GET', '/api/admin/pengaturan')]);
  laporanBaru = r.laporanBaru; drawTabs();
  const pct = (n) => (r.total ? Math.round((n / r.total) * 100) : 0) + '%';
  const isOpen = !!set.pengumumanEligible;

  const toggleBtn = h('button', {
    class: 'btn ' + (isOpen ? 'danger' : 'primary'),
    onclick: async () => {
      const next = !isOpen;
      const msg = next
        ? 'Pengumuman peringkat eligible SNBP akan terbuka dan bisa dilihat seluruh siswa.'
        : 'Pengumuman peringkat eligible SNBP akan dikunci kembali dari halaman siswa.';
      if (await confirmBox(next ? 'Buka pengumuman eligible?' : 'Tutup pengumuman eligible?', msg, next ? 'Ya, buka sekarang' : 'Ya, kunci kembali', !next)) {
        try {
          await api('POST', '/api/admin/pengaturan', { pengumumanEligible: next });
          toast(next ? 'Pengumuman eligible SNBP DIBUKA.' : 'Pengumuman eligible SNBP DITUTUP.');
          render();
        } catch (x) { toast(x.message, true); }
      }
    }
  }, isOpen ? '🔒 Tutup Pengumuman Eligible' : '🔓 Buka Pengumuman Eligible');

  // ── Card Kontrol Tampilan Semester ──
  const semAktif = set.semesterAktif || [true, true, true, true, true, true];
  const semesterCard = h('section', { class: 'card', style: 'margin-top:16px' },
    h('div', { class: 'row', style: 'margin-bottom:8px' },
      h('h2', { style: 'margin:0' }, 'Kontrol Tampilan Semester (Siswa)'),
      h('span', { class: 'sp' }),
      h('span', { class: 'hint' }, 'Centang semester yang ditampilkan ke siswa')
    ),
    h('div', { class: 'row', style: 'gap:14px;flex-wrap:wrap;margin-top:10px' },
      ...[1, 2, 3, 4, 5, 6].map((smt, i) => h('label', { class: 'check', style: 'display:flex;gap:8px;align-items:center;font-weight:550;' },
        h('input', { type: 'checkbox', checked: semAktif[i], id: 'sem-' + smt }),
        h('span', null, 'Semester ' + smt)
      ))
    ),
    h('div', { class: 'row', style: 'margin-top:14px' },
      h('button', {
        class: 'btn primary',
        onclick: async () => {
          const baru = [1, 2, 3, 4, 5, 6].map((smt) => document.getElementById('sem-' + smt).checked);
          try {
            await api('POST', '/api/admin/pengaturan', { semesterAktif: baru });
            toast('Pengaturan tampilan semester disimpan.');
            render();
          } catch (x) { toast(x.message, true); }
        }
      }, 'Simpan Pengaturan Semester')
    ),
    h('p', { class: 'hint', style: 'margin-top:10px' }, 'Semester yang tidak dicentang akan disembunyikan di halaman siswa dan tidak dihitung dalam tampilan nilai.')
  );

  return h('div', null,
    h('section', { class: 'card', style: 'margin-bottom:16px;display:flex;gap:14px;flex-wrap:wrap;align-items:center' },
      h('div', { style: 'flex:1;min-width:240px' },
        h('div', { class: 'row', style: 'gap:8px;margin-bottom:4px' },
          h('h2', { style: 'margin:0' }, 'Akses Pengumuman Eligible SNBP 40%'),
          h('span', { class: 'chip ' + (isOpen ? 'sesuai' : 'belum') }, isOpen ? 'Terbuka untuk siswa' : 'Terkunci')),
        h('p', { class: 'hint', style: 'margin:0' }, 'Atur kapan siswa dapat melihat status dan peringkat eligible pada Menu 2.')),
      toggleBtn),
    h('div', { class: 'stats', style: 'margin-top:0' },
      h('div', { class: 'stat' }, h('div', { class: 'k' }, 'Jumlah siswa'), h('div', { class: 'v' }, r.total)),
      h('div', { class: 'stat' }, h('div', { class: 'k' }, 'Sudah konfirmasi'), h('div', { class: 'v', style: 'color:var(--ok)' }, r.sesuai), h('div', { class: 'd' }, pct(r.sesuai))),
      h('div', { class: 'stat' }, h('div', { class: 'k' }, 'Ada laporan'), h('div', { class: 'v', style: 'color:var(--bad)' }, r.dilaporkan), h('div', { class: 'd' }, `${r.laporanBaru} laporan belum selesai`)),
      h('div', { class: 'stat' }, h('div', { class: 'k' }, 'Belum mengecek'), h('div', { class: 'v', style: 'color:var(--warn)' }, r.belum), h('div', { class: 'd' }, pct(r.belum)))),
    semesterCard, // <-- card kontrol semester disisipkan di sini
    h('section', { class: 'card', style: 'margin-top:16px' }, h('div', { class: 'row' }, h('h2', { style: 'margin:0' }, 'Progres per kelas'), h('span', { class: 'sp' }),
      h('a', { class: 'btn sm', href: '/api/admin/ekspor.csv', download: '' }, '⬇ Unduh rekap (CSV)')),
      h('div', { class: 'scroll', style: 'margin-top:12px;max-height:none' }, h('table', { class: 'l' },
        h('thead', null, h('tr', null, h('th', null, 'Kelas'), h('th', { class: 'n' }, 'Siswa'), h('th', { class: 'n' }, 'Konfirmasi'), h('th', { class: 'n' }, 'Laporan'), h('th', { class: 'n' }, 'Belum'), h('th', null, 'Progres'))),
        h('tbody', null, r.kelas.map((k) => h('tr', null, h('td', null, h('b', null, k.kelas)), h('td', { class: 'n' }, k.total), h('td', { class: 'n' }, k.sesuai), h('td', { class: 'n' }, k.dilaporkan), h('td', { class: 'n' }, k.belum),
          h('td', { style: 'min-width:160px' }, h('div', { class: 'bar', title: `${k.sesuai} konfirmasi, ${k.dilaporkan} laporan, ${k.belum} belum` },
            h('i', { class: 'a', style: `width:${(k.sesuai / k.total) * 100}%` }), h('i', { class: 'b', style: `width:${(k.dilaporkan / k.total) * 100}%` })))))))))
  );
}

  async function tabSiswa() {
    const all = await api('GET', '/api/admin/siswa');
    const kelas = [...new Set(all.map((s) => s.kelas))];
    const q = h('input', { class: 'inp grow', type: 'search', placeholder: 'Cari nama / NISN / NIS…', 'aria-label': 'Cari siswa' });
    const fk = h('select', { class: 'inp', 'aria-label': 'Filter kelas' }, h('option', { value: '' }, 'Semua kelas'), kelas.map((k) => h('option', { value: k }, k)));
    const fs = h('select', { class: 'inp', 'aria-label': 'Filter status' }, h('option', { value: '' }, 'Semua status'), Object.entries(STATUS).map(([k, v]) => h('option', { value: k }, v)));
    const tb = h('tbody'), cnt = h('span', { class: 'hint' });
    const draw = () => {
      const t = q.value.trim().toLowerCase();
      const rows = all.filter((s) => (!fk.value || s.kelas === fk.value) && (!fs.value || s.status === fs.value) && (!t || (s.nama + ' ' + s.nisn + ' ' + s.nis).toLowerCase().includes(t)));
      cnt.textContent = `${rows.length} dari ${all.length} siswa`;
      tb.replaceChildren(...(rows.length ? rows.map((s) => h('tr', { class: 'click', tabindex: 0, onclick: () => detail(s.nisn), onkeydown: (e) => e.key === 'Enter' && detail(s.nisn) },
        h('td', null, s.nama), h('td', null, s.kelas), h('td', { class: 'num' }, s.nisn), h('td', { class: 'n' }, s.rerata == null ? '–' : fmt2.format(s.rerata)), h('td', { class: 'n' }, s.rankKelas),
        h('td', { class: 'n' }, s.rankAngkatan),
        h('td', null, statusChip(s.status), s.pwDefault ? '' : h('span', { class: 'hint', title: 'Siswa sudah mengganti password' }, ' 🔑')))) : [h('tr', null, h('td', { colspan: 7, class: 'empty' }, 'Tidak ada data yang cocok.'))]));
    };
    [q, fk, fs].forEach((e) => e.addEventListener('input', draw)); draw();
    return h('section', { class: 'card' }, h('div', { class: 'filters' }, q, fk, fs), cnt,
      h('div', { class: 'scroll', style: 'margin-top:8px' }, h('table', { class: 'l' }, h('thead', null, h('tr', null, h('th', null, 'Nama'), h('th', null, 'Kelas'), h('th', null, 'NISN'), h('th', { class: 'n' }, 'Rata-rata'), h('th', { class: 'n' }, 'Rank kls'), h('th', { class: 'n' }, 'Rank ang'), h('th', null, 'Status'))), tb)),
      h('p', { class: 'tnote' }, '🔑 = siswa sudah mengganti password dari NISN. Klik baris untuk melihat/mengubah nilai.'));
  }

  async function detail(nisn) {
    const p = await api('GET', '/api/admin/siswa/' + nisn);
    let dlg;
    const redo = async () => { dlg.close(); render(); refreshBadge(); detail(nisn); };
    const editCell = (mapel, smt, v) => {
      const inp = h('input', { class: 'inp', type: 'number', min: 1, max: 100, value: v ?? '', inputmode: 'numeric', autofocus: true });
      const err = h('div', { class: 'err', hidden: true });
      const m = modal({ title: 'Ubah nilai', body: h('div', null, h('p', { style: 'margin:0 0 8px' }, h('b', null, mapel), ` — Semester ${smt}`), inp,
        h('p', { class: 'hint' }, 'Kosongkan untuk menghapus nilai. Mengubah nilai akan mereset konfirmasi siswa agar ia mengecek ulang.'), err),
        actions: [h('button', { class: 'btn', onclick: () => m.close() }, 'Batal'), h('button', { class: 'btn primary', onclick: async () => {
          try { await api('PUT', `/api/admin/siswa/${nisn}/nilai`, { mapel, smt, nilai: inp.value === '' ? null : Number(inp.value) }); m.close(); toast('Nilai disimpan'); redo(); }
          catch (x) { err.textContent = x.message; err.hidden = false; } } }, 'Simpan')] });
    };
    const act = (label, fn, danger) => h('button', { class: 'btn sm' + (danger ? ' danger' : ''), onclick: fn }, label);
    dlg = modal({ title: p.identitas.nama, wide: true, onClose: null, body: h('div', null,
      h('div', { class: 'row', style: 'margin-bottom:12px' }, statusChip(p.status), h('span', { class: 'hint' }, `${p.identitas.kelas} · NISN ${p.identitas.nisn} · NIS ${p.identitas.nis || '–'}`), h('span', { class: 'sp' }),
        act('Reset password ke NISN', async () => { if (await confirmBox('Reset password?', 'Password siswa akan dikembalikan menjadi NISN.', 'Reset')) { await api('POST', `/api/admin/siswa/${nisn}/reset-password`, {}); toast('Password direset'); redo(); } }),
        p.status === 'sesuai' ? act('Batalkan konfirmasi', async () => { if (await confirmBox('Batalkan konfirmasi?', 'Siswa harus mengecek dan mengonfirmasi ulang.', 'Batalkan', true)) { await api('POST', `/api/admin/siswa/${nisn}/reset-konfirmasi`, {}); toast('Konfirmasi dibatalkan'); redo(); } }, true) : null),
      p.konfirmasiPada ? h('p', { class: 'hint', style: 'margin:0 0 8px' }, 'Dikonfirmasi ' + fmtDate(p.konfirmasiPada)) : null,
      h('div', { class: 'stats', style: 'margin:0 0 12px' }, ...[...statTiles(p).children]), formula(p.ringkasan),
      h('div', { style: 'margin-top:12px' }, gradeTable(p, { onCell: editCell, editable: true }), extraTable(p, { onCell: editCell, editable: true }), h('p', { class: 'tnote' }, 'Klik angka untuk mengubah nilai. “–” = kosong (klik untuk mengisi).')),
      p.laporan.length ? h('div', { style: 'margin-top:14px' }, h('h3', { style: 'margin-bottom:8px' }, 'Laporan siswa'), p.laporan.map((l) => h('div', { class: 'lap' },
        h('div', { class: 't' }, `${l.mapel}${l.smt ? ' · Smt ' + l.smt : ''}`, h('span', { class: 'chip ' + l.status }, l.status === 'baru' ? 'Baru' : 'Selesai'), l.nilai_rapor != null ? h('span', { class: 'cmp' }, l.nilai_sistem != null ? h('s', null, l.nilai_sistem) : null, '→ ', h('b', null, l.nilai_rapor)) : null), h('p', null, l.catatan)))) : null,
      p.log.length ? h('details', { style: 'margin-top:14px' }, h('summary', { style: 'cursor:pointer;font-weight:600' }, 'Riwayat aktivitas'), p.log.map((l) => h('div', { class: 'log' }, `${fmtDate(l.waktu)} — ${l.aksi}${l.detail ? ': ' + l.detail : ''}`))) : null) });
  }

  async function tabLaporan() {
    let filter = 'baru';
    const box = h('div');
    const seg = h('select', { class: 'inp', 'aria-label': 'Filter laporan' }, h('option', { value: 'baru' }, 'Belum selesai'), h('option', { value: 'selesai' }, 'Sudah selesai'), h('option', { value: 'semua' }, 'Semua'));
    async function draw() {
      const rows = await api('GET', '/api/admin/laporan?status=' + filter);
      box.replaceChildren(...(rows.length ? rows.map((l) => {
        const adaNilai = l.nilai_rapor != null && l.smt && l.nilai_rapor >= 1;
        return h('div', { class: 'lap' },
          h('div', { class: 't' }, h('a', { href: '#', style: 'color:var(--brand)', onclick: (e) => { e.preventDefault(); detail(l.nisn); } }, l.nama), h('span', { class: 'hint' }, l.kelas), h('span', { class: 'chip ' + l.status }, l.status === 'baru' ? 'Baru' : 'Selesai'),
            h('span', { class: 'sp' }), h('span', { class: 'hint' }, fmtDate(l.dibuat))),
          h('div', { class: 'm' }, `${l.mapel}${l.smt ? ' · Semester ' + l.smt : ''}`),
          l.nilai_rapor != null ? h('div', { class: 'cmp', style: 'margin-top:6px' }, 'Nilai di sistem ', h('b', null, l.nilai_kini ?? l.nilai_sistem ?? '–'), ' → menurut siswa ', h('b', null, l.nilai_rapor)) : null,
          h('p', null, l.catatan),
          l.status === 'baru' ? h('div', { class: 'row', style: 'margin-top:10px' },
            adaNilai ? h('button', { class: 'btn sm primary', onclick: () => selesai(l, true) }, `Terapkan nilai ${l.nilai_rapor} & selesai`) : null,
            h('button', { class: 'btn sm', onclick: () => selesai(l, false) }, 'Tandai selesai (tanpa ubah nilai)'),
            h('button', { class: 'btn sm', onclick: () => detail(l.nisn) }, 'Buka data siswa')) : (l.catatan_admin ? h('div', { class: 'adm' }, h('b', null, 'Catatan admin: '), l.catatan_admin) : null));
      }) : [h('div', { class: 'empty' }, 'Tidak ada laporan.')]));
    }
    function selesai(l, terapkan) {
      const cat = h('textarea', { class: 'inp', maxlength: 300, placeholder: 'Catatan untuk siswa (opsional), mis. “Sudah dikoreksi sesuai rapor.”' });
      const m = modal({ title: terapkan ? `Terapkan nilai ${l.nilai_rapor}?` : 'Tandai laporan selesai?',
        body: h('div', null, h('p', { style: 'margin-top:0' }, `${l.nama} — ${l.mapel}${l.smt ? ' semester ' + l.smt : ''}`),
          terapkan ? h('p', { class: 'hint' }, 'Nilai siswa akan diubah dan konfirmasinya (jika ada) direset.') : null, cat),
        actions: [h('button', { class: 'btn', onclick: () => m.close() }, 'Batal'), h('button', { class: 'btn primary', onclick: async () => {
          try { await api('POST', `/api/admin/laporan/${l.id}/selesai`, { catatanAdmin: cat.value, terapkan }); m.close(); toast('Laporan diselesaikan'); await draw(); refreshBadge(); }
          catch (x) { toast(x.message, true); } } }, 'Simpan')] });
    }
    seg.addEventListener('change', () => { filter = seg.value; draw(); });
    await draw();
    return h('section', { class: 'card' }, h('div', { class: 'filters' }, seg), box);
  }

  async function tabSnpmb() {
    const all = await api('GET', '/api/admin/snpmb');
    const kelas = [...new Set(all.map((s) => s.kelas))];
    const q = h('input', { class: 'inp grow', type: 'search', placeholder: 'Cari nama / NISN / email…', 'aria-label': 'Cari akun SNPMB' });
    const fk = h('select', { class: 'inp', 'aria-label': 'Filter kelas' }, h('option', { value: '' }, 'Semua kelas'), kelas.map((k) => h('option', { value: k }, k)));
    const fs = h('select', { class: 'inp', 'aria-label': 'Filter pengisian' },
      h('option', { value: '' }, 'Semua status'), h('option', { value: 'isi' }, 'Sudah mengisi'), h('option', { value: 'belum' }, 'Belum mengisi'));
    const tb = h('tbody'), cnt = h('span', { class: 'hint' });
    const draw = () => {
      const t = q.value.trim().toLowerCase();
      const rows = all.filter((s) =>
        (!fk.value || s.kelas === fk.value) &&
        (!fs.value || (fs.value === 'isi' ? !!s.email : !s.email)) &&
        (!t || (s.nama + ' ' + s.nisn + ' ' + (s.email || '')).toLowerCase().includes(t))
      );
      const terisi = all.filter((s) => s.email).length;
      cnt.textContent = `Menampilkan ${rows.length} dari ${all.length} siswa (${terisi} sudah mengisi akun SNPMB)`;
      tb.replaceChildren(...(rows.length ? rows.map((s) => h('tr', null,
        h('td', null, s.nama),
        h('td', null, s.kelas),
        h('td', { class: 'num' }, s.nisn),
        h('td', null, s.email ? s.email : h('span', { class: 'hint' }, '–')),
        h('td', null, s.password ? s.password : h('span', { class: 'hint' }, '–')),
        h('td', null, s.diubah ? h('span', { class: 'chip sesuai' }, 'Terisi') : h('span', { class: 'chip belum' }, 'Belum'))
      )) : [h('tr', null, h('td', { colspan: 6, class: 'empty' }, 'Tidak ada data yang cocok.'))]));
    };
    [q, fk, fs].forEach((e) => e.addEventListener('input', draw)); draw();
    return h('section', { class: 'card' },
      h('div', { class: 'row', style: 'margin-bottom:12px' },
        h('h2', { style: 'margin:0' }, 'Rekap Akun SNPMB Siswa'),
        h('span', { class: 'sp' }),
        h('a', { class: 'btn sm', href: '/api/admin/snpmb.csv', download: '' }, '⬇ Unduh rekap SNPMB (CSV)')),
      h('div', { class: 'filters' }, q, fk, fs), cnt,
      h('div', { class: 'scroll', style: 'margin-top:8px' }, h('table', { class: 'l' },
        h('thead', null, h('tr', null, h('th', null, 'Nama'), h('th', null, 'Kelas'), h('th', null, 'NISN'), h('th', null, 'Email SNPMB'), h('th', null, 'Password SNPMB'), h('th', null, 'Status'))),
        tb)));
  }

  mount(topbar('Administrator'), h('main', null, h('div', { class: 'wrap' }, tabBar, body)));
  drawTabs(); render();
}

// ───────── router ─────────
async function route(me) {
  if (me.role === 'admin') return showAdmin();
  if (me.role === 'siswa') return showSiswa();
  return showLogin();
}
(async function init() {
  try { INFO = await api('GET', '/api/info'); document.title = INFO.judul + ' — ' + INFO.sekolah; } catch {}
  try { await route(await api('GET', '/api/me')); } catch { showLogin(); }
})();