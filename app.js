import { createTrip, editTrip, setTripStatus, listTrips, loadTrips, saveTrips, dateLabel } from './model.js';

const view = document.querySelector('#view');
const dialog = document.querySelector('#trip-dialog');
const form = document.querySelector('#trip-form');
const toast = document.querySelector('#toast');
let trips = [], filter = 'active', editing = null, loadingError = false, toastTimer;
try { trips = loadTrips(localStorage); }
catch { loadingError = true; }
const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const modules = [
  ['⌂','Szállás','Szállásötletek és szavazás'], ['▦','Időpontok','Közös időpont-egyeztetés'],
  ['Ft','Költségek','Kiadások és elszámolás'], ['✦','Programok','Közös útiterv'],
  ['♨','Étkezések','Ételek és étkezési terv'], ['✓','Bevásárlás','Közös bevásárlólista']
];
function card(trip) {
  return `<a class="trip-card" href="#trip/${encodeURIComponent(trip.id)}">
    <div class="trip-cover ${escape(trip.theme)}"><span class="scene-sun"></span><span class="scene-land"></span><span class="scene-land back"></span>
      <span class="cover-label">${trip.demo ? 'Mintaút' : trip.status === 'past' ? 'Korábbi út' : 'Aktív út'}</span>
    </div><div class="trip-info"><h3>${escape(trip.name)}</h3><div class="meta">⌖ <span>${escape(trip.destination || 'Úti cél még nincs megadva')}</span></div>
    <div class="meta">▦ <span>${escape(dateLabel(trip))}</span></div><div class="card-bottom"><span>${trip.status === 'past' ? 'Korábbi nyaralás' : 'Tervezés alatt'}</span><span aria-hidden="true">→</span></div></div></a>`;
}
function list(filterValue) {
  const items = listTrips(trips, filterValue);
  return items.length ? `<div class="trip-grid">${items.map(card).join('')}</div>` :
    `<div class="empty"><span aria-hidden="true">✦</span><h3>${filterValue === 'past' ? 'Még nincs korábbi nyaralás' : 'Kezdődhet a tervezés!'}</h3><p>${filterValue === 'past' ? 'A lezárt nyaralások itt fognak megjelenni.' : 'Hozd létre az első közös utat.'}</p>${filterValue === 'past' ? '' : '<button class="button primary" data-create>＋ Új nyaralás</button>'}</div>`;
}
function filters() {
  return `<div class="filters" role="group" aria-label="Nyaralások szűrése">${[['active','Aktív'],['past','Korábbi'],['all','Összes']].map(([value,label]) => `<button data-filter="${value}" aria-pressed="${filter === value}" class="${filter === value ? 'selected' : ''}">${label} <span>${listTrips(trips,value).length}</span></button>`).join('')}</div>`;
}
function render() {
  const hash = location.hash.slice(1) || 'home';
  const detail = hash.startsWith('trip/');
  let trip;
  if (detail) { try { trip = trips.find(item => item.id === decodeURIComponent(hash.slice(5))); } catch {} }
  const page = detail || hash === 'trips' ? 'trips' : 'home';
  document.querySelectorAll('[data-nav]').forEach(link => {
    const active = link.dataset.nav === page;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current','page'); else link.removeAttribute('aria-current');
  });
  document.querySelector('#breadcrumb').textContent = detail ? (trip?.name || 'Nyaralás') : page === 'trips' ? 'Nyaralások' : 'Áttekintés';
  if (loadingError) {
    view.innerHTML = '<div class="empty"><h1>A helyi adatok nem olvashatók</h1><p>Nem írjuk felül a tárolt adatokat. Ellenőrizd a böngésző tárhelybeállításait, majd töltsd újra az oldalt.</p></div>';
    return;
  }
  if (detail) {
    view.innerHTML = trip ? `<a class="back-link" href="#trips">← Vissza a nyaralásokhoz</a>
      <section class="detail-hero ${escape(trip.theme)}"><div><span class="detail-status">${trip.demo ? 'Mintaút · ' : ''}${trip.status === 'active' ? 'Aktív nyaralás' : 'Korábbi nyaralás'}</span><h1>${escape(trip.name)}</h1><p>${escape(trip.destination || 'Úti cél még nincs megadva')}</p><p>${escape(dateLabel(trip))}</p></div></section>
      <div class="detail-actions"><button class="button secondary" data-edit>Szerkesztés</button><button class="button secondary" data-status="${trip.status === 'active' ? 'past' : 'active'}">${trip.status === 'active' ? 'Lezárás' : 'Újranyitás'}</button></div>
      <section class="section"><div class="section-heading"><h2>Az út szervezése</h2><span class="muted">Későbbi sprintekben</span></div><div class="module-grid">${modules.map(([icon,name,description]) => `<article class="module"><span class="module-icon" aria-hidden="true">${icon}</span><div><h3>${name}</h3><p>${description}</p></div></article>`).join('')}</div></section>` :
      '<div class="empty"><h1>A nyaralás nem található</h1><a class="button secondary" href="#trips">Vissza a nyaralásokhoz</a></div>';
  } else if (page === 'home') {
    view.innerHTML = `<section class="hero"><div class="hero-content"><p class="eyebrow">KÖZÖS UTAK. KÖZÖS EMLÉKEK.</p><h1>Merre indulunk<br>legközelebb<span>?</span></h1><p>Szervezzétek a következő nyaralást egy helyen.</p><button class="button hero-button" data-create>＋ Új nyaralás indítása</button></div><div class="hero-art" aria-hidden="true"><div class="orbit"></div><div class="orbit orbit-two"></div><div class="compass">✦</div><div class="sun"></div></div></section>
      <div class="summary"><div><strong>${listTrips(trips,'active').length}</strong><span>Aktív nyaralás</span></div><div><strong>${listTrips(trips,'past').length}</strong><span>Korábbi nyaralás</span></div><div><strong>${trips.length}</strong><span>Összes nyaralás</span></div></div>
      <section class="section"><div class="section-heading"><h2>Aktív nyaralások</h2><a href="#trips">Összes út →</a></div>${list('active')}</section>`;
  } else {
    view.innerHTML = `<div class="page-heading"><h1>Nyaralások</h1><p>Az összes közös utazásotok egy helyen.</p></div>${filters()}${list(filter)}`;
  }
}
function notify(message) {
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 4000);
}
function persist(next) {
  try { saveTrips(localStorage, next); trips = next; return true; }
  catch { notify('A mentés nem sikerült. Ellenőrizd a böngésző tárhelyét.'); return false; }
}
function openForm(trip = null) {
  if (loadingError) return notify('A helyi adatok nem olvashatók.');
  editing = trip?.id ?? null;
  form.reset();
  document.querySelector('#form-error').textContent = '';
  document.querySelector('#dialog-title').textContent = editing ? 'Nyaralás szerkesztése' : 'Új nyaralás';
  document.querySelector('#save-button').textContent = editing ? 'Mentés' : 'Létrehozás';
  if (trip) for (const field of ['name','destination','startDate','endDate']) form.elements[field].value = trip[field];
  dialog.showModal();
  form.elements.name.focus();
}
function currentTrip() {
  return trips.find(trip => '#trip/' + encodeURIComponent(trip.id) === location.hash);
}
document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.hasAttribute('data-create')) openForm();
  else if (button.hasAttribute('data-close')) dialog.close();
  else if (button.dataset.filter) {filter = button.dataset.filter; render();}
  else if (button.hasAttribute('data-edit')) { const trip = currentTrip(); if (trip) openForm(trip); }
  else if (button.dataset.status) {
    const trip = currentTrip();
    if (trip && persist(setTripStatus(trips, trip.id, button.dataset.status))) {render(); notify(button.dataset.status === 'past' ? 'A nyaralás lezárva.' : 'A nyaralás újranyitva.');}
  }
});
form.addEventListener('submit', event => {
  event.preventDefault();
  const input = Object.fromEntries(new FormData(form));
  try {
    let id = editing, next;
    if (editing) next = editTrip(trips, editing, input);
    else {const trip = createTrip(input); id = trip.id; next = [trip, ...trips];}
    if (!persist(next)) return;
    dialog.close();
    notify(editing ? 'A változtatások mentve.' : 'Nyaralás létrehozva!');
    location.hash = 'trip/' + encodeURIComponent(id);
    render();
  } catch (error) { document.querySelector('#form-error').textContent = error.message; }
});
window.addEventListener('hashchange', () => { render(); view.focus({preventScroll:true}); window.scrollTo(0,0); });
render();
