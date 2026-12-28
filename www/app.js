(function () {
  'use strict';

  const STORAGE_KEY = 'catatUang.transactions';
  const THEME_KEY = 'catatUang.theme';
  const MAX_DIGITS = 13;

  const CATEGORIES = [
    { id: 'makan', name: 'Makanan & Minuman', icon: '🍜', color: '#f97316' },
    { id: 'transport', name: 'Transportasi', icon: '🛵', color: '#3b82f6' },
    { id: 'belanja', name: 'Belanja', icon: '🛍️', color: '#ec4899' },
    { id: 'tagihan', name: 'Tagihan & Pulsa', icon: '🧾', color: '#eab308' },
    { id: 'hiburan', name: 'Hiburan', icon: '🎮', color: '#8b5cf6' },
    { id: 'lainnya', name: 'Lainnya', icon: '📦', color: '#64748b' }
  ];

  const $ = (id) => document.getElementById(id);
  const plugins = (window.Capacitor && window.Capacitor.Plugins) || {};
  const isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());

  /* ---------- Format ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  // Tanggal lokal HP (toISOString memakai UTC sehingga bisa mundur sehari)
  const toDateKey = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const todayKey = () => toDateKey(new Date());
  const thisMonth = () => todayKey().slice(0, 7);
  const parseDateKey = (key) => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d || 1);
  };
  const thousands = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const rupiah = (n) => 'Rp ' + thousands(n);
  const monthLabel = (key) => parseDateKey(key + '-01').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  const dayLabel = (key) => {
    if (key === todayKey()) return 'Hari ini';
    const y = new Date();
    y.setDate(y.getDate() - 1);
    if (key === toDateKey(y)) return 'Kemarin';
    return parseDateKey(key).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });
  };
  const sum = (list) => list.reduce((total, t) => total + t.amount, 0);
  const categoryOf = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[CATEGORIES.length - 1];
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  /* ---------- Penyimpanan ---------- */
  function isValidDate(key) {
    return typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key) && toDateKey(parseDateKey(key)) === key;
  }

  function sanitize(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const amount = Math.round(Number(raw.amount));
    if (!Number.isFinite(amount) || amount <= 0 || String(amount).length > MAX_DIGITS || !isValidDate(raw.date)) return null;
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
      amount,
      category: categoryOf(raw.category).id,
      note: String(raw.note || '').slice(0, 100),
      date: raw.date,
      createdAt: Number(raw.createdAt) || Date.now()
    };
  }

  function load() {
    const text = localStorage.getItem(STORAGE_KEY);
    if (!text) return [];
    try {
      const list = JSON.parse(text);
      if (!Array.isArray(list)) throw new Error('format');
      return list.map(sanitize).filter(Boolean);
    } catch (e) {
      // Simpan salinan data rusak agar tidak tertimpa
      localStorage.setItem(STORAGE_KEY + '.rusak.' + Date.now(), text);
      setTimeout(() => toast('Data tersimpan rusak. Pulihkan dari file backup.'), 0);
      return [];
    }
  }

  // Data di memori hanya diganti kalau penyimpanan berhasil
  function commit(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch (e) {
      toast('Gagal menyimpan: memori penuh.');
      return false;
    }
    transactions = list;
    render();
    return true;
  }

  let transactions = [];
  let selectedMonth = thisMonth();
  let editingId = null;
  let selectedCategory = CATEGORIES[0].id;
  let chart = null;

  /* ---------- Tampilan ---------- */
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function render() {
    $('totalToday').textContent = rupiah(sum(transactions.filter((t) => t.date === todayKey())));
    $('totalMonth').textContent = rupiah(sum(transactions.filter((t) => t.date.startsWith(thisMonth()))));
    renderMonthFilter();
    const monthList = transactions.filter((t) => t.date.startsWith(selectedMonth));
    renderChart(monthList);
    renderHistory(monthList);
  }

  function renderMonthFilter() {
    const months = new Set(transactions.map((t) => t.date.slice(0, 7)));
    months.add(thisMonth());
    months.add(selectedMonth);
    const sorted = [...months].sort().reverse();
    const select = $('monthFilter');
    select.replaceChildren(...sorted.map((m) => new Option(monthLabel(m), m)));
    select.value = selectedMonth;
    const i = sorted.indexOf(selectedMonth);
    $('btnPrevMonth').disabled = i === sorted.length - 1;
    $('btnNextMonth').disabled = i === 0;
  }

  function renderChart(list) {
    const total = sum(list);
    $('chartEmpty').hidden = total > 0;
    $('chartArea').hidden = total === 0;
    if (!total) return;

    const rows = CATEGORIES
      .map((c) => ({ ...c, total: sum(list.filter((t) => t.category === c.id)) }))
      .filter((r) => r.total > 0)
      .sort((a, b) => b.total - a.total);

    $('chartTotal').textContent = rupiah(total);
    $('legend').replaceChildren(...rows.map((r) => {
      const li = el('li');
      const dot = el('span', 'dot');
      dot.style.background = r.color;
      const pct = (r.total / total) * 100;
      li.append(dot, el('span', 'name', r.icon + ' ' + r.name), el('span', 'value', rupiah(r.total)),
        el('span', 'pct', (pct < 1 ? '<1' : Math.round(pct)) + '%'));
      return li;
    }));

    if (!window.Chart) return; // daftar persentase tetap tampil
    const data = {
      labels: rows.map((r) => r.name),
      datasets: [{ data: rows.map((r) => r.total), backgroundColor: rows.map((r) => r.color), borderWidth: 0 }]
    };
    if (chart) {
      chart.data = data;
      chart.update();
      return;
    }
    chart = new window.Chart($('categoryChart'), {
      type: 'doughnut',
      data,
      options: {
        maintainAspectRatio: false,
        cutout: '72%',
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (ctx) => ' ' + rupiah(ctx.parsed) } }
        }
      }
    });
  }

  function renderHistory(monthList) {
    const query = $('search').value.trim().toLowerCase();
    const list = monthList
      .filter((t) => !query || t.note.toLowerCase().includes(query))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

    $('searchInfo').hidden = !query;
    $('searchInfo').textContent = list.length + ' hasil · ' + rupiah(sum(list));

    if (!list.length) {
      $('history').replaceChildren(el('div', 'empty', query ? 'Tidak ada catatan yang cocok.' : 'Belum ada transaksi. Tekan + untuk menambah.'));
      return;
    }

    const groups = new Map();
    list.forEach((t) => {
      if (!groups.has(t.date)) groups.set(t.date, []);
      groups.get(t.date).push(t);
    });

    const nodes = [];
    groups.forEach((items, date) => {
      const head = el('div', 'day-head');
      head.append(el('span', '', dayLabel(date)), el('span', '', rupiah(sum(items))));
      const box = el('div', 'day-list');
      items.forEach((t) => {
        const category = categoryOf(t.category);
        const row = el('button', 'item');
        row.type = 'button';
        const info = el('span', 'info');
        info.append(el('span', '', category.name), el('small', '', t.note || 'Tanpa catatan'));
        row.append(el('span', 'icon', category.icon), info, el('span', 'value', rupiah(t.amount)));
        row.addEventListener('click', () => openForm(t));
        box.append(row);
      });
      nodes.push(head, box);
    });
    $('history').replaceChildren(...nodes);
  }

  /* ---------- Sheet, dialog, toast ---------- */
  function openSheet(id) {
    $(id).hidden = false;
    document.body.classList.add('locked');
  }

  function closeSheets() {
    $('formSheet').hidden = true;
    $('dataSheet').hidden = true;
    document.body.classList.remove('locked');
    document.activeElement.blur();
  }

  let resolveDialog = null;
  function ask(title, text, buttons) {
    $('dialogTitle').textContent = title;
    $('dialogText').textContent = text;
    $('dialogButtons').replaceChildren(...buttons.concat({ label: 'Batal', value: null }).map((b) => {
      const button = el('button', 'btn ' + (b.style || ''), b.label);
      button.type = 'button';
      button.addEventListener('click', () => answer(b.value));
      return button;
    }));
    $('dialog').hidden = false;
    return new Promise((resolve) => { resolveDialog = resolve; });
  }

  function answer(value) {
    $('dialog').hidden = true;
    if (resolveDialog) resolveDialog(value);
    resolveDialog = null;
  }

  let toastTimer;
  function toast(message) {
    $('toast').textContent = message;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3500);
  }

  /* ---------- Form ---------- */
  function selectCategory(id) {
    selectedCategory = id;
    document.querySelectorAll('.cat').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.id === id)));
  }

  function openForm(transaction) {
    editingId = transaction ? transaction.id : null;
    $('formTitle').textContent = transaction ? 'Edit Pengeluaran' : 'Tambah Pengeluaran';
    $('amount').value = transaction ? thousands(transaction.amount) : '';
    $('note').value = transaction ? transaction.note : '';
    $('date').value = transaction ? transaction.date : todayKey();
    $('btnDelete').hidden = !transaction;
    $('formError').hidden = true;
    selectCategory(transaction ? transaction.category : CATEGORIES[0].id);
    openSheet('formSheet');
    if (!transaction) $('amount').focus();
  }

  // Format ribuan saat diketik tanpa membuat kursor loncat
  function formatAmountInput() {
    const input = $('amount');
    const digitsBeforeCursor = input.value.slice(0, input.selectionStart).replace(/\D/g, '').length;
    const raw = input.value.replace(/\D/g, '');
    const digits = raw.replace(/^0+/, '').slice(0, MAX_DIGITS);
    input.value = digits ? thousands(digits) : '';

    let remaining = Math.max(0, digitsBeforeCursor - (raw.length - raw.replace(/^0+/, '').length));
    let position = 0;
    while (position < input.value.length && remaining > 0) {
      if (input.value[position] !== '.') remaining--;
      position++;
    }
    input.setSelectionRange(position, position);
  }

  function formError(message) {
    $('formError').textContent = message;
    $('formError').hidden = false;
  }

  let saving = false;
  async function saveForm(event) {
    event.preventDefault();
    if (saving) return;
    const amount = Number($('amount').value.replace(/\D/g, ''));
    const date = $('date').value;
    if (!amount) return formError('Nominal harus lebih dari 0.');
    if (!isValidDate(date)) return formError('Tanggal belum diisi.');

    saving = true;
    try {
      const old = transactions.find((t) => t.id === editingId);
      if (old && !(await ask('Simpan perubahan?', rupiah(old.amount) + ' → ' + rupiah(amount), [
        { label: 'Simpan', value: true, style: 'btn-primary' }
      ]))) return;

      const item = sanitize({
        id: old ? old.id : newId(),
        createdAt: old ? old.createdAt : Date.now(),
        amount,
        date,
        category: selectedCategory,
        note: $('note').value.trim()
      });
      const list = old ? transactions.map((t) => (t.id === old.id ? item : t)) : transactions.concat(item);
      selectedMonth = date.slice(0, 7);
      if (commit(list)) {
        closeSheets();
        toast(old ? 'Perubahan disimpan' : 'Pengeluaran dicatat');
      }
    } finally {
      saving = false;
    }
  }

  async function deleteCurrent() {
    const target = transactions.find((t) => t.id === editingId);
    if (!target) return;
    const ok = await ask('Hapus transaksi?', categoryOf(target.category).name + ' · ' + rupiah(target.amount), [
      { label: 'Hapus', value: true, style: 'btn-danger' }
    ]);
    if (ok && commit(transactions.filter((t) => t.id !== target.id))) {
      closeSheets();
      toast('Transaksi dihapus');
    }
  }

  /* ---------- Export & Import ---------- */
  function buildJson() {
    return JSON.stringify({ app: 'catat-uang', version: 1, exportedAt: new Date().toISOString(), transactions }, null, 2);
  }

  function csvCell(value) {
    let text = String(value);
    if (/^[=+\-@\t\r]/.test(text)) text = "'" + text; // cegah teks dibaca Excel sebagai rumus
    return '"' + text.replace(/"/g, '""') + '"';
  }

  function buildCsv() {
    const rows = [['Tanggal', 'Kategori', 'Nominal', 'Catatan']].concat(
      transactions.slice().sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
        .map((t) => [t.date, categoryOf(t.category).name, t.amount, t.note]));
    // BOM + titik koma: langsung rapi di Excel berbahasa Indonesia
    return '\ufeff' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
  }

  async function exportFile(extension, content, mimeType) {
    if (!transactions.length) return toast('Belum ada data untuk diexport.');
    const now = new Date();
    const name = 'catat-uang_' + todayKey() + '_' + pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds()) + '.' + extension;

    if (!isNative) {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([content], { type: mimeType }));
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      return;
    }

    const { Filesystem, Share } = plugins;
    const options = { data: content, encoding: 'utf8', recursive: true };
    let savedToDocuments = false;
    try {
      await Filesystem.writeFile({ ...options, path: 'CatatUang/' + name, directory: 'DOCUMENTS' });
      savedToDocuments = true;
      toast('Tersimpan di Documents/CatatUang/' + name);
    } catch (e) { /* sebagian HP menolak; lanjut ke menu Bagikan */ }

    try {
      const { uri } = await Filesystem.writeFile({ ...options, path: name, directory: 'CACHE' });
      await Share.share({ title: name, files: [uri], dialogTitle: 'Simpan atau kirim backup' });
    } catch (e) {
      if (!savedToDocuments) toast('Export belum selesai. Coba lagi dan pilih aplikasi tujuan.');
    }
  }

  async function importFile(file) {
    let incoming;
    let skipped;
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('besar');
      const data = JSON.parse((await file.text()).replace(/^\ufeff/, ''));
      const list = Array.isArray(data) ? data : data.transactions;
      if (!Array.isArray(list)) throw new Error('format');
      incoming = list.map(sanitize).filter(Boolean);
      skipped = list.length - incoming.length;
    } catch (e) {
      return toast('File bukan backup JSON yang valid.');
    }
    if (!incoming.length) return toast('Tidak ada transaksi di file ini.');

    const info = incoming.length + ' transaksi ditemukan' + (skipped ? ', ' + skipped + ' dilewati karena tidak valid' : '') +
      '. Saat ini ada ' + transactions.length + ' transaksi di HP.';
    const mode = await ask('Pulihkan data', info, [
      { label: 'Gabungkan', value: 'merge', style: 'btn-primary' },
      { label: 'Ganti semua data', value: 'replace', style: 'btn-danger' }
    ]);
    if (!mode) return;

    const byId = new Map(mode === 'merge' ? transactions.map((t) => [t.id, t]) : []);
    incoming.forEach((t) => byId.set(t.id, t));
    if (commit([...byId.values()])) {
      closeSheets();
      toast('Data berhasil dipulihkan');
    }
  }

  /* ---------- Tema & fullscreen ---------- */
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    $('btnTheme').textContent = theme === 'dark' ? '☀️' : '🌙';
    const styles = getComputedStyle(document.documentElement);
    const text = styles.getPropertyValue('--muted').trim();
    if (window.Chart) window.Chart.defaults.color = text;
    if (isNative && plugins.EdgeToEdge) {
      plugins.EdgeToEdge.setTheme({ dark: theme === 'dark', background: styles.getPropertyValue('--bg').trim() });
    }
  }

  function applyInsets(insets) {
    ['top', 'right', 'bottom', 'left'].forEach((side) => {
      document.documentElement.style.setProperty('--native-' + side, (insets[side] || 0) + 'px');
    });
  }

  function setupNative() {
    if (!isNative) return;
    if (plugins.EdgeToEdge) {
      plugins.EdgeToEdge.addListener('insetsChanged', applyInsets);
      plugins.EdgeToEdge.getInsets().then(applyInsets);
    }
    if (plugins.App) {
      plugins.App.addListener('backButton', () => {
        if (!$('dialog').hidden) answer(null);
        else if (!$('formSheet').hidden || !$('dataSheet').hidden) closeSheets();
        else plugins.App.exitApp();
      });
    }
  }

  /* ---------- Mulai ---------- */
  function init() {
    CATEGORIES.forEach((c) => {
      const button = el('button', 'cat');
      button.type = 'button';
      button.dataset.id = c.id;
      button.setAttribute('role', 'radio');
      button.append(el('span', '', c.icon), el('span', '', c.name));
      button.addEventListener('click', () => selectCategory(c.id));
      $('categories').append(button);
    });

    const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(localStorage.getItem(THEME_KEY) || (systemDark ? 'dark' : 'light'));
    setupNative();
    transactions = load();

    $('btnTheme').addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem(THEME_KEY, next);
      applyTheme(next);
      if (chart) chart.update();
    });
    $('btnAdd').addEventListener('click', () => openForm(null));
    $('btnData').addEventListener('click', () => {
      $('dataInfo').textContent = transactions.length + ' transaksi tersimpan di HP ini.';
      openSheet('dataSheet');
    });
    document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeSheets));
    ['formSheet', 'dataSheet'].forEach((id) => $(id).addEventListener('click', (e) => {
      if (e.target.id === id) closeSheets();
    }));

    $('amount').addEventListener('input', formatAmountInput);
    $('form').addEventListener('submit', saveForm);
    $('btnDelete').addEventListener('click', deleteCurrent);

    $('monthFilter').addEventListener('change', (e) => { selectedMonth = e.target.value; render(); });
    const step = (offset) => {
      const options = [...$('monthFilter').options].map((o) => o.value); // terbaru -> terlama
      const next = options[options.indexOf(selectedMonth) + offset];
      if (next) { selectedMonth = next; render(); }
    };
    $('btnPrevMonth').addEventListener('click', () => step(1));
    $('btnNextMonth').addEventListener('click', () => step(-1));
    $('search').addEventListener('input', () => renderHistory(transactions.filter((t) => t.date.startsWith(selectedMonth))));

    $('btnExportJson').addEventListener('click', () => exportFile('json', buildJson(), 'application/json'));
    $('btnExportCsv').addEventListener('click', () => exportFile('csv', buildCsv(), 'text/csv;charset=utf-8'));
    $('btnImport').addEventListener('click', () => $('fileInput').click());
    $('fileInput').addEventListener('change', (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (file) importFile(file);
    });

    // Segarkan "Hari ini" saat aplikasi dibuka kembali di hari lain
    let lastDay = todayKey();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || lastDay === todayKey()) return;
      if (selectedMonth === lastDay.slice(0, 7)) selectedMonth = thisMonth();
      lastDay = todayKey();
      render();
    });

    render();
  }

  init();
})();
