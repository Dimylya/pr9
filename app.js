const API_URL = 'https://dummyjson.com';
const PAGE_SIZE = 6;

const searchInput = document.getElementById('search');
const list = document.getElementById('list');
const statusEl = document.getElementById('status');
const loadMoreBtn = document.getElementById('load-more');

let skip = 0;
let total = 0;
let loaded = 0;
let isSearchMode = false;
let isLoading = false;
let searchTimer;
let requestId = 0;

/* ---------- Вспомогательные функции ---------- */

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.classList.toggle('error', isError);
}

function setLoadMoreLoading(loading) {
  loadMoreBtn.disabled = loading;
  loadMoreBtn.textContent = loading ? 'Загрузка...' : 'Загрузить ещё';
}

function updateLoadMoreButton() {
  if (isSearchMode) {
    loadMoreBtn.hidden = true;
    return;
  }
  loadMoreBtn.hidden = loaded >= total;
}

async function fetchJson(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Ошибка сервера (${response.status})`);
  }

  return response.json();
}

/* ---------- Отрисовка списка ---------- */

function createUserCard(user) {
  const card = document.createElement('div');
  card.dataset.id = user.id;
  card.className = 'user-card';

  const img = document.createElement('img');
  img.src = user.image || '';
  img.alt = `${user.firstName || ''} ${user.lastName || ''}`.trim();
  img.width = 50;

  const info = document.createElement('div');

  const name = document.createElement('div');
  name.className = 'user-name';
  name.textContent = `${user.firstName || ''} ${user.lastName || ''}`.trim();

  const email = document.createElement('div');
  email.className = 'user-email';
  email.textContent = user.email || 'Почта не указана';

  const city = document.createElement('div');
  city.className = 'user-city';
  city.textContent = user.address?.city || 'Город не указан';

  info.append(name, email, city);
  card.append(img, info);

  return card;
}

function renderUsers(users, append = false) {
  const fragment = document.createDocumentFragment();

  users.forEach((user) => {
    fragment.append(createUserCard(user));
  });

  if (append) {
    list.append(fragment);
  } else {
    list.replaceChildren(fragment);
  }
}

/* ---------- Обычный список с пагинацией ---------- */

async function loadUsers({ reset = false } = {}) {
  if (isLoading && !reset) return;

  const currentRequest = ++requestId;
  isLoading = true;
  isSearchMode = false;
  loadMoreBtn.hidden = true;

  if (reset) {
    skip = 0;
    loaded = 0;
    total = 0;
    list.replaceChildren();
  }

  setStatus('Загрузка...');
  setLoadMoreLoading(true);

  try {
    const data = await fetchJson(`${API_URL}/users?limit=${PAGE_SIZE}&skip=${skip}`);

    if (currentRequest !== requestId) return;

    total = typeof data.total === 'number' ? data.total : 0;
    const users = Array.isArray(data.users) ? data.users : [];

    renderUsers(users, !reset);
    loaded += users.length;
    skip += PAGE_SIZE;

    setStatus('');
  } catch (error) {
    if (currentRequest !== requestId) return;

    setStatus(`Не удалось загрузить пользователей: ${error.message}`, true);
  } finally {
    if (currentRequest === requestId) {
      isLoading = false;
      setLoadMoreLoading(false);
      updateLoadMoreButton();
    }
  }
}

/* ---------- Поиск ---------- */

async function searchUsers(query) {
  const currentRequest = ++requestId;
  isLoading = true;
  isSearchMode = true;

  list.replaceChildren();
  loadMoreBtn.hidden = true;
  setStatus('Загрузка...');

  try {
    const data = await fetchJson(
      `${API_URL}/users/search?q=${encodeURIComponent(query)}`
    );

    if (currentRequest !== requestId) return;

    const users = Array.isArray(data.users) ? data.users : [];

    if (users.length === 0) {
      setStatus('Пользователи не найдены', true);
      return;
    }

    renderUsers(users);
    setStatus(`Найдено: ${users.length}`);
  } catch (error) {
    if (currentRequest !== requestId) return;

    list.replaceChildren();
    setStatus(`Ошибка поиска: ${error.message}`, true);
  } finally {
    if (currentRequest === requestId) {
      isLoading = false;
      loadMoreBtn.hidden = true;
    }
  }
}

function scheduleSearch() {
  clearTimeout(searchTimer);

  searchTimer = setTimeout(() => {
    const query = searchInput.value.trim();

    if (!query) {
      if (isSearchMode || list.children.length === 0) {
        loadUsers({ reset: true });
      }
      return;
    }

    searchUsers(query);
  }, 400);
}

/* ---------- Модальное окно ---------- */

function appendDetail(content, label, value) {
  const row = document.createElement('p');
  row.style.margin = '6px 0';

  const fieldName = document.createElement('strong');
  fieldName.textContent = `${label}: `;

  const fieldValue = document.createElement('span');
  fieldValue.textContent = value || '—';

  row.append(fieldName, fieldValue);
  content.append(row);
}

function openModal() {
  const overlay = document.createElement('div');
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    background: 'rgba(0, 0, 0, 0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: '1000'
  });

  const box = document.createElement('div');
  Object.assign(box.style, {
    background: '#fff',
    padding: '20px',
    borderRadius: '6px',
    maxWidth: '420px',
    width: '90%',
    position: 'relative'
  });

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.textContent = '×';
  Object.assign(closeBtn.style, {
    position: 'absolute',
    top: '10px',
    right: '10px',
    cursor: 'pointer'
  });

  const content = document.createElement('div');
  content.textContent = 'Загрузка...';

  function handleKeydown(event) {
    if (event.key === 'Escape') {
      close();
    }
  }

  function close() {
    overlay.remove();
    document.removeEventListener('keydown', handleKeydown);
  }

  closeBtn.addEventListener('click', close);

  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) {
      close();
    }
  });

  document.addEventListener('keydown', handleKeydown);

  box.append(closeBtn, content);
  overlay.append(box);
  document.body.append(overlay);

  return { content, close };
}

async function openUserModal(id) {
  const modal = openModal();
  setStatus('');

  try {
    const user = await fetchJson(`${API_URL}/users/${encodeURIComponent(id)}`);

    if (!modal.content.isConnected) return;

    modal.content.textContent = '';

    const title = document.createElement('h2');
    title.style.margin = '0 0 12px';
    title.textContent = `${user.firstName || ''} ${user.lastName || ''}`.trim();

    const photo = document.createElement('img');
    photo.src = user.image || '';
    photo.alt = title.textContent;
    photo.width = 70;
    photo.style.borderRadius = '50%';
    photo.style.display = 'block';
    photo.style.marginBottom = '12px';

    modal.content.append(photo, title);

    appendDetail(modal.content, 'Телефон', user.phone);
    appendDetail(modal.content, 'Возраст', String(user.age ?? ''));
    appendDetail(modal.content, 'Компания', user.company?.name);
    appendDetail(modal.content, 'Должность', user.company?.title);
    appendDetail(
      modal.content,
      'Адрес',
      [user.address?.country, user.address?.city, user.address?.address]
        .filter(Boolean)
        .join(', ')
    );
  } catch (error) {
    if (!modal.content.isConnected) return;

    modal.content.textContent = `Не удалось загрузить данные пользователя: ${error.message}`;
    modal.content.style.color = '#9b1c1c';
  }
}

/* ---------- События ---------- */

searchInput.addEventListener('input', scheduleSearch);

loadMoreBtn.addEventListener('click', () => {
  if (isLoading || isSearchMode) return;
  loadUsers();
});

// Делегирование кликов по карточкам пользователей
list.addEventListener('click', (event) => {
  const card = event.target.closest('[data-id]');

  if (!card) return;

  openUserModal(card.dataset.id);
});

loadUsers({ reset: true });
