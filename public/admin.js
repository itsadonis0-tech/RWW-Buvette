let token = localStorage.getItem('rww_token');
let categories = [];
let allProducts = [];

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

// ─── Init ───────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  if (token) {
    showDashboard();
  }

  // Login
  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const password = $('#password-input').value;
    try {
      const res = await api('POST', '/api/auth/login', { password });
      token = res.token;
      localStorage.setItem('rww_token', token);
      $('#login-error').textContent = '';
      showDashboard();
    } catch (err) {
      $('#login-error').textContent = err.message;
    }
  });

  // Logout
  $('#logout-btn').addEventListener('click', () => {
    token = null;
    localStorage.removeItem('rww_token');
    $('#admin-dashboard').classList.add('hidden');
    $('#login-screen').classList.remove('hidden');
    $('#password-input').value = '';
  });

  // Tabs
  $$('.admin-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      $$('.admin-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const target = tab.dataset.tab;
      $('#tab-categories').classList.toggle('hidden', target !== 'categories');
      $('#tab-products').classList.toggle('hidden', target !== 'products');
    });
  });

  // Add category
  $('#add-cat-btn').addEventListener('click', addCategory);

  // Add product
  $('#add-prod-btn').addEventListener('click', addProduct);

  // Filter products by category
  $('#filter-category').addEventListener('change', renderProducts);

  // Modal close
  $('#modal-cancel').addEventListener('click', closeModal);
});

// ─── API helper ─────────────────────────────────────
async function api(method, url, body) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' }
  };
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;
  if (body) opts.body = JSON.stringify(body);

  const res = await fetch(url, opts);
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 401 && url !== '/api/auth/login') {
      token = null;
      localStorage.removeItem('rww_token');
      location.reload();
    }
    throw new Error(data.error || 'Erreur');
  }
  return data;
}

// ─── Dashboard ──────────────────────────────────────
async function showDashboard() {
  $('#login-screen').classList.add('hidden');
  $('#admin-dashboard').classList.remove('hidden');
  await loadData();
}

async function loadData() {
  try {
    categories = await api('GET', '/api/categories');
    const grouped = await api('GET', '/api/products');

    allProducts = [];
    grouped.forEach(cat => {
      cat.products.forEach(p => {
        p.category_id = cat.id;
        p.category_name = cat.name;
        allProducts.push(p);
      });
    });

    // Count products per category
    const counts = {};
    allProducts.forEach(p => {
      counts[p.category_id] = (counts[p.category_id] || 0) + 1;
    });
    categories.forEach(c => c.productCount = counts[c.id] || 0);

    renderCategories();
    renderProducts();
    populateCategorySelects();
  } catch (err) {
    console.error(err);
  }
}

// ─── Categories ─────────────────────────────────────
function renderCategories() {
  const list = $('#categories-list');
  list.innerHTML = '';
  categories.forEach((cat, idx) => {
    const item = document.createElement('div');
    item.className = 'admin-item';
    item.innerHTML = `
      <div class="reorder-btns">
        <button data-dir="up" data-idx="${idx}" title="Monter">&triangle;</button>
        <button data-dir="down" data-idx="${idx}" title="Descendre">&triangledown;</button>
      </div>
      <span class="admin-item-name">${cat.emoji ? cat.emoji + ' ' : ''}${escapeHtml(cat.name)}</span>
      <span class="admin-item-count">${cat.productCount} produit${cat.productCount !== 1 ? 's' : ''}</span>
      <button class="btn-icon" data-action="edit-cat" data-id="${cat.id}" title="Modifier">&#9998;</button>
      <button class="btn-icon danger" data-action="del-cat" data-id="${cat.id}" title="Supprimer">&#128465;</button>
    `;
    list.appendChild(item);
  });

  // Event delegation
  list.addEventListener('click', handleCategoryAction);
}

async function handleCategoryAction(e) {
  const btn = e.target.closest('[data-action], [data-dir]');
  if (!btn) return;

  if (btn.dataset.dir) {
    const idx = parseInt(btn.dataset.idx);
    const dir = btn.dataset.dir;
    if ((dir === 'up' && idx === 0) || (dir === 'down' && idx === categories.length - 1)) return;

    const order = categories.map(c => c.id);
    const swap = dir === 'up' ? idx - 1 : idx + 1;
    [order[idx], order[swap]] = [order[swap], order[idx]];
    await api('PATCH', '/api/categories/reorder', { order });
    await loadData();
    return;
  }

  const action = btn.dataset.action;
  const id = parseInt(btn.dataset.id);
  const cat = categories.find(c => c.id === id);

  if (action === 'edit-cat') {
    openModal('Modifier la catégorie', `
      <input type="text" class="input" id="edit-cat-name" value="${escapeHtml(cat.name)}" placeholder="Nom">
      <div style="height:8px;"></div>
      <input type="text" class="input" id="edit-cat-emoji" value="${escapeHtml(cat.emoji)}" placeholder="Emoji" style="max-width:100px;">
    `, async () => {
      const name = $('#edit-cat-name').value;
      const emoji = $('#edit-cat-emoji').value;
      await api('PUT', `/api/categories/${id}`, { name, emoji });
      closeModal();
      await loadData();
    });
  }

  if (action === 'del-cat') {
    if (cat.productCount > 0) {
      alert(`Impossible : la catégorie "${cat.name}" contient ${cat.productCount} produit(s). Supprimez-les d'abord.`);
      return;
    }
    if (!confirm(`Supprimer la catégorie "${cat.name}" ?`)) return;
    await api('DELETE', `/api/categories/${id}`);
    await loadData();
  }
}

async function addCategory() {
  const name = $('#new-cat-name').value.trim();
  const emoji = $('#new-cat-emoji').value.trim();
  if (!name) return;
  await api('POST', '/api/categories', { name, emoji });
  $('#new-cat-name').value = '';
  $('#new-cat-emoji').value = '';
  await loadData();
}

// ─── Products ───────────────────────────────────────
function renderProducts() {
  const list = $('#products-list');
  list.innerHTML = '';
  const filterCat = $('#filter-category').value;

  let filtered = allProducts;
  if (filterCat) {
    filtered = allProducts.filter(p => p.category_id === parseInt(filterCat));
  }

  // Group by category for reorder context
  const byCat = {};
  allProducts.forEach(p => {
    if (!byCat[p.category_id]) byCat[p.category_id] = [];
    byCat[p.category_id].push(p);
  });

  filtered.forEach(p => {
    const catProducts = byCat[p.category_id] || [];
    const idx = catProducts.findIndex(cp => cp.id === p.id);

    const item = document.createElement('div');
    item.className = 'admin-item';
    item.innerHTML = `
      <div class="reorder-btns">
        <button data-pdir="up" data-pid="${p.id}" data-cat="${p.category_id}" title="Monter">&triangle;</button>
        <button data-pdir="down" data-pid="${p.id}" data-cat="${p.category_id}" title="Descendre">&triangledown;</button>
      </div>
      <div style="flex:1;">
        <span class="admin-item-name">${escapeHtml(p.name)}</span>
        ${p.note ? `<span class="admin-item-note"> — ${escapeHtml(p.note)}</span>` : ''}
        ${!filterCat ? `<span class="admin-item-note"> [${escapeHtml(p.category_name)}]</span>` : ''}
      </div>
      <span class="admin-item-price">${p.price.toFixed(2).replace('.', ',')} \u20AC</span>
      <button class="btn-icon" data-action="edit-prod" data-id="${p.id}" title="Modifier">&#9998;</button>
      <button class="btn-icon danger" data-action="del-prod" data-id="${p.id}" data-name="${escapeHtml(p.name)}" title="Supprimer">&#128465;</button>
    `;
    list.appendChild(item);
  });

  list.addEventListener('click', handleProductAction);
}

async function handleProductAction(e) {
  const btn = e.target.closest('[data-action], [data-pdir]');
  if (!btn) return;

  if (btn.dataset.pdir) {
    const catId = parseInt(btn.dataset.cat);
    const pid = parseInt(btn.dataset.pid);
    const catProducts = allProducts.filter(p => p.category_id === catId).sort((a, b) => a.sort_order - b.sort_order);
    const order = catProducts.map(p => p.id);
    const idx = order.indexOf(pid);
    if (idx === -1) return;

    const dir = btn.dataset.pdir;
    if ((dir === 'up' && idx === 0) || (dir === 'down' && idx === order.length - 1)) return;

    const swap = dir === 'up' ? idx - 1 : idx + 1;
    [order[idx], order[swap]] = [order[swap], order[idx]];
    await api('PATCH', '/api/products/reorder', { order });
    await loadData();
    return;
  }

  const action = btn.dataset.action;
  const id = parseInt(btn.dataset.id);

  if (action === 'edit-prod') {
    const p = allProducts.find(pr => pr.id === id);
    if (!p) return;

    const catOptions = categories.map(c =>
      `<option value="${c.id}" ${c.id === p.category_id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
    ).join('');

    openModal('Modifier le produit', `
      <select class="input" id="edit-prod-cat">${catOptions}</select>
      <div style="height:8px;"></div>
      <input type="text" class="input" id="edit-prod-name" value="${escapeHtml(p.name)}" placeholder="Nom">
      <div style="height:8px;"></div>
      <input type="number" class="input" id="edit-prod-price" value="${p.price}" placeholder="Prix" step="0.01" min="0">
      <div style="height:8px;"></div>
      <input type="text" class="input" id="edit-prod-note" value="${escapeHtml(p.note)}" placeholder="Note (opt.)">
    `, async () => {
      await api('PUT', `/api/products/${id}`, {
        category_id: parseInt($('#edit-prod-cat').value),
        name: $('#edit-prod-name').value,
        price: parseFloat($('#edit-prod-price').value),
        note: $('#edit-prod-note').value
      });
      closeModal();
      await loadData();
    });
  }

  if (action === 'del-prod') {
    const name = btn.dataset.name;
    if (!confirm(`Supprimer ${name} ?`)) return;
    await api('DELETE', `/api/products/${id}`);
    await loadData();
  }
}

async function addProduct() {
  const category_id = parseInt($('#new-prod-cat').value);
  const name = $('#new-prod-name').value.trim();
  const price = parseFloat($('#new-prod-price').value);
  const note = $('#new-prod-note').value.trim();

  if (!category_id || !name || isNaN(price)) return;

  await api('POST', '/api/products', { category_id, name, price, note });
  $('#new-prod-name').value = '';
  $('#new-prod-price').value = '';
  $('#new-prod-note').value = '';
  await loadData();
}

// ─── Category selects ───────────────────────────────
function populateCategorySelects() {
  // Filter dropdown
  const options = categories.map(c =>
    `<option value="${c.id}">${escapeHtml(c.name)}</option>`
  ).join('');
  $('#filter-category').innerHTML = '<option value="">Toutes les catégories</option>' + options;

  // Category picker buttons for add product form
  const picker = $('#new-prod-cat-picker');
  picker.innerHTML = '';
  categories.forEach(c => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cat-picker-btn';
    btn.dataset.catId = c.id;
    btn.innerHTML = `${c.emoji ? `<span class="picker-emoji">${c.emoji}</span>` : ''}${escapeHtml(c.name)}`;
    btn.addEventListener('click', () => {
      picker.querySelectorAll('.cat-picker-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      $('#new-prod-cat').value = c.id;
    });
    picker.appendChild(btn);
  });

  // Pre-select first category
  if (categories.length > 0) {
    $('#new-prod-cat').value = categories[0].id;
    picker.querySelector('.cat-picker-btn')?.classList.add('selected');
  }
}

// ─── Modal ──────────────────────────────────────────
function openModal(title, bodyHtml, onSave) {
  $('#modal-title').textContent = title;
  $('#modal-body').innerHTML = bodyHtml;
  $('#edit-modal').classList.remove('hidden');

  // Remove old listener and add new one
  const saveBtn = $('#modal-save');
  const newBtn = saveBtn.cloneNode(true);
  saveBtn.parentNode.replaceChild(newBtn, saveBtn);
  newBtn.addEventListener('click', onSave);
}

function closeModal() {
  $('#edit-modal').classList.add('hidden');
}

// ─── Utils ──────────────────────────────────────────
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str || '';
  return div.innerHTML;
}
