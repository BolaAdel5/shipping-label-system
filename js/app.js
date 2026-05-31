// ── APP STATE ──
const DB_KEY = 'bawasita_shipments';
const SETTINGS_KEY = 'bawasita_settings';

let state = {
  shipments: [],
  nextInvoice: 10001,
  editingId: null,
  selectedIds: new Set(),
  searchQuery: '',
  printSize: '8x15',
  continuous: false,
  copies: 1,
};

// ── LOCAL STORAGE ──
function loadData() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      state.shipments = data.shipments || [];
      state.nextInvoice = data.nextInvoice || 10001;
    }
    const settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    if (settings.printSize) state.printSize = settings.printSize;
    if (settings.copies) state.copies = settings.copies;
    if (typeof settings.continuous === 'boolean') state.continuous = settings.continuous;
  } catch (e) { console.error('Load error', e); }
}

function saveData() {
  localStorage.setItem(DB_KEY, JSON.stringify({
    shipments: state.shipments,
    nextInvoice: state.nextInvoice,
  }));
}

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({
    printSize: state.printSize,
    copies: state.copies,
    continuous: state.continuous,
  }));
}

// ── DOM REFS ──
const $ = id => document.getElementById(id);
const form = {
  invoice: $('f-invoice'),
  name: $('f-name'),
  address: $('f-address'),
  phone: $('f-phone'),
  amount: $('f-amount'),
  service: $('f-service'),
};

// ── FORM ──
function resetForm() {
  state.editingId = null;
  form.invoice.value = state.nextInvoice;
  form.name.value = '';
  form.address.value = '';
  form.phone.value = '';
  form.amount.value = '';
  form.service.value = 'توصيل شحن';
  $('btn-save').textContent = '';
  $('btn-save').innerHTML = '<span>💾</span> حفظ';
  $('btn-save').className = 'btn btn-success';
  updatePreview();
}

function getFormData() {
  return {
    id: state.editingId || Date.now(),
    invoice: form.invoice.value.trim(),
    name: form.name.value.trim(),
    address: form.address.value.trim(),
    phone: form.phone.value.trim(),
    amount: form.amount.value.trim(),
    service: form.service.value,
    date: new Date().toLocaleString('ar-EG', { hour12: false }),
    dateRaw: new Date().toISOString(),
  };
}

function validateForm(data) {
  if (!data.name) return 'يرجى إدخال اسم العميل';
  if (!data.phone) return 'يرجى إدخال رقم الهاتف';
  if (!data.address) return 'يرجى إدخال العنوان';
  return null;
}

function saveShipment() {
  const data = getFormData();
  const err = validateForm(data);
  if (err) { toast(err, 'error'); return; }

  if (state.editingId) {
    const idx = state.shipments.findIndex(s => s.id === state.editingId);
    if (idx !== -1) state.shipments[idx] = data;
    toast('تم تحديث الشحنة بنجاح ✓', 'success');
  } else {
    state.shipments.unshift(data);
    state.nextInvoice++;
    toast('تم حفظ الشحنة بنجاح ✓', 'success');
  }

  saveData();
  resetForm();
  renderTable();
}

// ── PREVIEW ──
function updatePreview() {
  const data = getFormData();
  $('prev-invoice').textContent = data.invoice || '—';
  $('prev-name').textContent = data.name || '—';
  $('prev-phone').textContent = data.phone || '—';
  $('prev-address').textContent = data.address || '—';
  $('prev-amount').textContent = data.amount ? data.amount + ' جنيه' : '—';
  $('prev-service').textContent = data.service || '—';
}

// ── TABLE ──
function getFiltered() {
  const q = state.searchQuery.toLowerCase().trim();
  if (!q) return state.shipments;
  return state.shipments.filter(s =>
    s.invoice?.toLowerCase().includes(q) ||
    s.name?.toLowerCase().includes(q) ||
    s.phone?.includes(q) ||
    s.address?.toLowerCase().includes(q)
  );
}

function renderTable() {
  const tbody = $('shipments-tbody');
  const filtered = getFiltered();
  updateSelectedCount();

  if (!filtered.length) {
    tbody.innerHTML = `
      <tr><td colspan="9">
        <div class="empty-state">
          <span class="empty-icon">📦</span>
          <p>${state.searchQuery ? 'لا توجد نتائج مطابقة' : 'لا توجد شحنات محفوظة بعد'}</p>
        </div>
      </td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map((s, i) => `
    <tr class="${state.selectedIds.has(s.id) ? 'selected' : ''}" data-id="${s.id}">
      <td><input type="checkbox" class="row-check" data-id="${s.id}" ${state.selectedIds.has(s.id) ? 'checked' : ''} style="accent-color:var(--primary);width:15px;height:15px;cursor:pointer;"></td>
      <td style="font-weight:700;color:var(--primary)">${filtered.length - i}</td>
      <td style="font-weight:700">${s.invoice}</td>
      <td>${s.name}</td>
      <td dir="ltr">${s.phone}</td>
      <td style="max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${s.address}">${s.address}</td>
      <td><span class="badge ${s.service === 'توصيل شحن' ? 'badge-delivery' : 'badge-pickup'}">${s.service}</span></td>
      <td style="font-weight:700">${s.amount ? s.amount + ' ج' : '—'}</td>
      <td>
        <div class="table-actions">
          <button class="btn btn-sm btn-icon" style="background:var(--primary-light);color:var(--primary)" title="طباعة" onclick="printSingle('${s.id}')">🖨️</button>
          <button class="btn btn-sm btn-icon" style="background:var(--warning-light);color:#92400e" title="تعديل" onclick="editShipment('${s.id}')">✏️</button>
          <button class="btn btn-sm btn-icon" style="background:var(--danger-light);color:var(--danger)" title="حذف" onclick="deleteShipment('${s.id}')">🗑️</button>
        </div>
      </td>
    </tr>
  `).join('');

  // row checkbox listeners
  tbody.querySelectorAll('.row-check').forEach(cb => {
    cb.addEventListener('change', e => {
      const id = +e.target.dataset.id || e.target.dataset.id;
      const shipId = state.shipments.find(s => s.id == e.target.dataset.id)?.id;
      if (e.target.checked) state.selectedIds.add(shipId);
      else state.selectedIds.delete(shipId);
      renderTable();
    });
  });
}

function updateSelectedCount() {
  const n = state.selectedIds.size;
  $('selected-count').textContent = n ? `${n} محدد` : '';
  $('btn-print-selected').textContent = `🖨️ طباعة المحدد (${n})`;
  $('btn-delete-selected').style.display = n ? 'flex' : 'none';
  $('btn-print-selected').disabled = n === 0;
}

// ── EDIT ──
function editShipment(id) {
  const s = state.shipments.find(s => s.id == id);
  if (!s) return;
  state.editingId = s.id;
  form.invoice.value = s.invoice;
  form.name.value = s.name;
  form.address.value = s.address;
  form.phone.value = s.phone;
  form.amount.value = s.amount;
  form.service.value = s.service;
  $('btn-save').innerHTML = '<span>✏️</span> تحديث';
  $('btn-save').className = 'btn btn-primary';
  updatePreview();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  toast('جاري تعديل الشحنة — عدّل البيانات واضغط تحديث', 'info');
}

// ── DELETE ──
function deleteShipment(id) {
  if (!confirm('هل أنت متأكد من حذف هذه الشحنة؟')) return;
  state.shipments = state.shipments.filter(s => s.id != id);
  state.selectedIds.delete(id);
  saveData();
  renderTable();
  toast('تم حذف الشحنة', 'error');
}

function deleteSelected() {
  if (!state.selectedIds.size) return;
  if (!confirm(`حذف ${state.selectedIds.size} شحنة؟ لا يمكن التراجع.`)) return;
  state.shipments = state.shipments.filter(s => !state.selectedIds.has(s.id));
  state.selectedIds.clear();
  saveData();
  renderTable();
  toast('تم حذف الشحنات المحددة', 'error');
}

// ── SELECT ALL ──
function toggleSelectAll(cb) {
  const filtered = getFiltered();
  if (cb.checked) filtered.forEach(s => state.selectedIds.add(s.id));
  else filtered.forEach(s => state.selectedIds.delete(s.id));
  renderTable();
}

// ── PRINT ──
function buildLabelHTML(s, sizeClass) {
  return `
    <div class="print-label ${sizeClass}" style="padding:16px;font-family:'Cairo',sans-serif;direction:rtl;border:1px solid #ccc;border-radius:8px;margin:8px;">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;padding-bottom:12px;border-bottom:2px dashed #ccc;">
        <div style="width:34px;height:34px;background:linear-gradient(135deg,#1e6be8,#1558c7);border-radius:8px;display:flex;align-items:center;justify-content:center;color:white;font-weight:900;font-size:15px;flex-shrink:0;">B</div>
        <div>
          <div style="font-size:17px;font-weight:900;color:#0f172a;">بوسطه</div>
          <div style="font-size:10px;color:#64748b;">خدمات الشحن</div>
        </div>
      </div>
      <div style="margin-bottom:7px;font-size:12px;display:flex;gap:5px;"><span style="color:#64748b;white-space:nowrap;">رقم الفاتورة:</span><strong>${s.invoice}</strong></div>
      <div style="margin-bottom:7px;font-size:12px;display:flex;gap:5px;"><span style="color:#64748b;white-space:nowrap;">العميل:</span><strong>${s.name}</strong></div>
      <div style="margin-bottom:7px;font-size:12px;display:flex;gap:5px;"><span style="color:#64748b;white-space:nowrap;">الهاتف:</span><strong dir="ltr">${s.phone}</strong></div>
      <div style="margin-bottom:7px;font-size:12px;display:flex;gap:5px;align-items:flex-start;"><span style="color:#64748b;white-space:nowrap;">العنوان:</span><strong>${s.address}</strong></div>
      ${s.amount ? `<div style="margin-bottom:7px;font-size:12px;display:flex;gap:5px;"><span style="color:#64748b;white-space:nowrap;">مبلغ التحصيل:</span><strong style="color:#1e6be8">${s.amount} جنيه</strong></div>` : ''}
      <div style="margin-bottom:7px;font-size:12px;display:flex;gap:5px;"><span style="color:#64748b;white-space:nowrap;">نوع الخدمة:</span><strong>${s.service}</strong></div>
      <div style="margin-top:12px;padding-top:10px;border-top:2px dashed #ccc;text-align:center;font-size:11px;color:#475569;font-weight:600;">مطلوب تسليمه خلال 7 أيام عمل</div>
    </div>`;
}

function getSizeClass() {
  return state.printSize === 'a4' ? 'size-a4' : state.printSize === '10x15' ? 'size-10x15' : 'size-8x15';
}

function printSingle(id) {
  const s = state.shipments.find(s => s.id == id);
  if (!s) return;
  doPrint([s]);
}

function printSelected() {
  if (!state.selectedIds.size) { toast('لم تحدد أي شحنة', 'error'); return; }
  const toprint = state.shipments.filter(s => state.selectedIds.has(s.id));
  doPrint(toprint);
}

function printCurrentPreview() {
  const data = getFormData();
  if (!data.name && !data.phone) { toast('أدخل بيانات الشحنة أولاً', 'error'); return; }
  doPrint([data]);
}

function doPrint(shipments) {
  const sizeClass = getSizeClass();
  const copies = state.continuous ? state.copies : 1;

  let labelsHTML = '';
  for (let c = 0; c < copies; c++) {
    shipments.forEach(s => {
      labelsHTML += buildLabelHTML(s, sizeClass);
    });
  }

  const win = window.open('', '_blank', 'width=900,height=700');
  win.document.write(`
    <!DOCTYPE html>
    <html dir="rtl" lang="ar">
    <head>
      <meta charset="UTF-8">
      <title>طباعة ملصقات الشحن</title>
      <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&display=swap" rel="stylesheet">
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: 'Cairo', sans-serif; background: white; direction: rtl; }
        .print-zone { display: flex; flex-wrap: wrap; gap: 0; padding: 8px; }
        .size-8x15 { width: 8cm; min-height: 15cm; }
        .size-10x15 { width: 10cm; min-height: 15cm; }
        .size-a4 { width: 100%; max-width: 21cm; margin: 0 auto; }
        @media print {
          body { margin: 0; }
          .no-print { display: none; }
          .print-label { page-break-inside: avoid; break-inside: avoid; }
        }
        .no-print { text-align: center; padding: 16px; }
        .no-print button {
          padding: 10px 28px;
          background: #1e6be8;
          color: white;
          border: none;
          border-radius: 8px;
          font-family: 'Cairo', sans-serif;
          font-size: 15px;
          font-weight: 700;
          cursor: pointer;
          margin: 5px;
        }
      </style>
    </head>
    <body>
      <div class="no-print">
        <button onclick="window.print()">🖨️ اطبع الآن</button>
        <button onclick="window.close()" style="background:#64748b">✕ إغلاق</button>
      </div>
      <div class="print-zone">${labelsHTML}</div>
    </body>
    </html>
  `);
  win.document.close();
  toast(`جاري فتح نافذة الطباعة (${shipments.length} ملصق)`, 'success');
}

// ── PRINT SETTINGS ──
function setPrintSize(size) {
  state.printSize = size;
  saveSettings();
  document.querySelectorAll('.radio-item').forEach(el => {
    el.classList.toggle('active', el.dataset.size === size);
  });
}

function setCopies(val) {
  state.copies = Math.max(1, Math.min(99, val));
  $('copies-val').value = state.copies;
  saveSettings();
}

// ── TOAST ──
function toast(msg, type = 'success') {
  const container = $('toast-container');
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  const icons = { success: '✓', error: '✕', info: 'ℹ' };
  el.innerHTML = `<span>${icons[type] || '•'}</span> ${msg}`;
  container.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateX(-20px)'; el.style.transition = '0.3s'; setTimeout(() => el.remove(), 300); }, 3000);
}

// ── INIT ──
function init() {
  loadData();

  // form listeners
  Object.values(form).forEach(el => {
    if (el && el !== form.invoice) el.addEventListener('input', updatePreview);
    if (el && el !== form.invoice) el.addEventListener('change', updatePreview);
  });

  // save button
  $('btn-save').addEventListener('click', saveShipment);

  // cancel edit
  $('btn-cancel').addEventListener('click', resetForm);

  // print preview
  $('btn-print').addEventListener('click', printCurrentPreview);

  // search
  $('search-input').addEventListener('input', e => {
    state.searchQuery = e.target.value;
    renderTable();
  });

  // select all
  $('select-all').addEventListener('change', e => toggleSelectAll(e.target));

  // delete selected
  $('btn-delete-selected').addEventListener('click', deleteSelected);

  // print selected
  $('btn-print-selected').addEventListener('click', printSelected);

  // copies
  $('copies-minus').addEventListener('click', () => setCopies(state.copies - 1));
  $('copies-plus').addEventListener('click', () => setCopies(state.copies + 1));
  $('copies-val').addEventListener('change', e => setCopies(+e.target.value));

  // continuous print
  $('continuous-check').addEventListener('change', e => {
    state.continuous = e.target.checked;
    $('continuous-check').closest('.checkbox-item').classList.toggle('active', state.continuous);
    $('copies-row').style.display = state.continuous ? 'flex' : 'none';
    saveSettings();
  });

  // print size radios
  document.querySelectorAll('.radio-item').forEach(el => {
    el.addEventListener('click', () => {
      const size = el.dataset.size;
      if (size) setPrintSize(size);
      el.querySelector('input[type=radio]').checked = true;
    });
  });

  // restore settings
  $('continuous-check').checked = state.continuous;
  if (state.continuous) $('copies-row').style.display = 'flex';
  $('copies-val').value = state.copies;
  document.querySelectorAll('.radio-item').forEach(el => {
    el.classList.toggle('active', el.dataset.size === state.printSize);
    if (el.dataset.size === state.printSize) el.querySelector('input[type=radio]').checked = true;
  });

  resetForm();
  renderTable();
}

document.addEventListener('DOMContentLoaded', init);
