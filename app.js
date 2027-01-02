import {dashboard,clock} from './dashboard.js';
import { tripReader, tripWatcher } from './trip-sync.js';
import { createTrip, normalizeTrip, listTrips, dateLabel } from './model.js';
import { CLOUD_CONFIG } from './cloud-config.js';
import { BanyaCloud, normalizeInvite, normalizeCloudTrips, tripPayload, REMEMBER_KEY } from './cloud.js';
import { renderSchedule } from './schedule.js';
import { renderStays, selectedStay, bookingLabels, safeUrl, parseStayImages, stayImages, moveStayGallery } from './stays.js';

import { renderExpenses } from './expenses.js';
import { initExpenseForm } from './expense-form.js';
import { renderActivities } from './activities.js';
import { initActivityForm } from './activity-form.js';
import { renderMeals } from './meals.js';
import { initMealForm } from './meal-form.js';
import { renderShopping } from './shopping.js';
import { initShoppingForm } from './shopping-form.js';
import { renderPhotos, initPhotos } from './photos.js';
import { parseTripRoute, tripHref, renderTripNav, tripTabLabel, renderTripTab, phasePanel, tripMode } from './trip-navigation.js';

const view = document.querySelector('#view');
const dialog = document.querySelector('#trip-dialog');
const form = document.querySelector('#trip-form');
const toast = document.querySelector('#toast');
const cloud = new BanyaCloud(CLOUD_CONFIG);
const accountBar = document.querySelector('#account-bar');
const joinDialog = document.querySelector('#join-dialog');
const joinForm = document.querySelector('#join-form');
const scheduleDialog = document.querySelector('#schedule-dialog');
const scheduleForm = document.querySelector('#schedule-form');
let scheduleEdit = null, stayEdit = null;
const stayDialog = document.querySelector('#stay-dialog');
const stayForm = document.querySelector('#stay-form');
let trips = [], filter = 'active', editing = null, toastTimer;
let loaded = false, syncError = '', syncPromise = null, mutating = false, authMode = 'login', authMessage = '';
// Email verification may redirect with tokens in the fragment. Do not retain tokens from URLs.
let resetToken = '';
if (/(?:^#|&)access_token=|(?:^#|&)error_description=/.test(location.hash)) {
  const params=new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, '', location.pathname + location.search + '#home');
  if(params.get('type')==='recovery' && !params.has('error') && params.get('access_token')){
    resetToken=params.get('access_token');
    authMode='reset';
  } else authMessage=params.has('error_description')?'A link lejárt vagy érvénytelen. Kérj újat.':'Az e-mail ellenőrzése után jelentkezz be.';
}
const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function card(trip) {
  return `<a class="trip-card" href="${tripHref(trip.id)}">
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
  photoGallery.clear();
  renderAccount();
  const tripNav = document.querySelector('#trip-nav');
  if (resetToken || !cloud.configured || !cloud.signedIn) { tripNav.hidden=true; tripNav.innerHTML=''; tripNav.dataset.route=''; renderAuth(); return; }
  const hash = location.hash.slice(1) || 'home';
  const detail = hash.startsWith('trip/');
  const route = parseTripRoute(hash);
  const trip = route ? trips.find(item => item.id === route.id) : null;
  const tab = route?.tab || 'overview';
  tripNav.hidden = !trip;
  const navKey = trip ? tripHref(trip.id,tab) : '';
  if (tripNav.dataset.route !== navKey) {
    tripNav.innerHTML = trip ? renderTripNav(trip.id,tab) : '';
    tripNav.dataset.route = navKey;
  }
  const page = detail || hash === 'trips' ? 'trips' : 'home';
  document.querySelectorAll('[data-nav]').forEach(link => {
    const active = link.dataset.nav === page;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current','page'); else link.removeAttribute('aria-current');
  });
  document.querySelector('#breadcrumb').textContent = detail ? (trip ? trip.name + (tab==='overview'?'':' · '+tripTabLabel(tab)) : 'Nyaralás') : page === 'trips' ? 'Nyaralások' : 'Áttekintés';
  if (!loaded) {
    view.innerHTML = syncError ? '<div class="empty"><h2>Nem sikerült betölteni a nyaralásokat</h2><p>Próbáld újra a Frissítés gombbal.</p></div>' : '<div class="empty" role="status">Nyaralások betöltése…</div>';
    return;
  }
  if (detail) {
    const expenseOpen = view.querySelector('#expenses > details')?.open ?? true;
    const activityState=new Map([...view.querySelectorAll('#activities > details')].map(d=>[d.dataset.activitySection,d.open]));
    const mealState=new Map([...view.querySelectorAll('#meals [data-meal-open]')].map(d=>[d.dataset.mealOpen,d.open]));
    const shoppingDoneOpen=view.querySelector('#shopping [data-shopping-done]')?.open??false;
    const activityDetails=new Set([...view.querySelectorAll('#activities [data-activity-detail]')].filter(d=>d.open).map(d=>d.dataset.activityDetail));
    const expandedStays = [...view.querySelectorAll('#stays .poll-card details')].map(d=>d.open);
    const galleryPositions=new Map([...view.querySelectorAll('#stays [data-gallery-id]')].map(g=>[g.dataset.galleryId,Number(g.dataset.index)]));
    view.innerHTML = trip ? `<div class="trip-content" data-trip-content="${tab}">${renderTripTab(tab,{
      overview:()=>`<a class="back-link" href="#trips">← Vissza a nyaralásokhoz</a>
      <section class="detail-hero ${escape(trip.theme)}"><div><span class="detail-status">${trip.demo ? 'Mintaút · ' : ''}${trip.status === 'active' ? 'Aktív nyaralás' : 'Korábbi nyaralás'}</span><h1>${escape(trip.name)}</h1><p>${escape(trip.destination || 'Úti cél még nincs megadva')}</p><p>${escape(dateLabel(trip))}</p>${selectedStay(trip)?`<p>Szállás: ${escape(selectedStay(trip).name)} · ${escape(bookingLabels[trip.stays.final.status])}</p>`:''}</div></section>
      ${trip.role === 'owner' ? `<div class="detail-actions"><button class="button secondary" data-edit>Szerkesztés</button><button class="button secondary" data-status="${trip.status === 'active' ? 'past' : 'active'}">${trip.status === 'active' ? 'Lezárás' : 'Újranyitás'}</button></div>` : '<div class="detail-actions muted">Résztvevőként tekinted meg a nyaralást.</div>'}
      ${phasePanel(trip,clock().slice(0,10),tripMode(trip.id,cloud.session?.email))}
      ${memberPanel(trip)}`,
      schedule:()=>renderSchedule(trip),
      stays:()=>renderStays(trip,galleryPositions),
      expenses:()=>renderExpenses(trip,expenseOpen),
      activities:()=>renderActivities(trip,activityState),
      meals:()=>renderMeals(trip,mealState),
      shopping:()=>renderShopping(trip,shoppingDoneOpen),
      photos:()=>renderPhotos(trip)
    })}</div>` :
      '<div class="empty"><h1>A nyaralás nem található</h1><a class="button secondary" href="#trips">Vissza a nyaralásokhoz</a></div>';
    view.querySelectorAll('#stays .poll-card details').forEach((d,i)=>{if(expandedStays[i])d.open=true;});
    view.querySelectorAll('#activities [data-activity-detail]').forEach(d=>{if(activityDetails.has(d.dataset.activityDetail))d.open=true;});
    if(tab==='photos')photoGallery.mount();
  } else if (page === 'home') {
    view.innerHTML=dashboard(trips)+(trips.length?'<section class="section"><div class="section-heading"><h2>Aktív nyaralások</h2><a href="#trips">Összes út →</a></div>'+list('active')+'</section>':'');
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

function renderAccount() {
  const logged = cloud.configured && cloud.signedIn;
  document.querySelectorAll('.topbar [data-create], .sidebar nav:not(#trip-nav)').forEach(el => {el.hidden = !logged;});
  document.querySelector('#cloud-status').textContent = !cloud.configured ? 'Beállítás szükséges' : logged ? 'Felhő mód' : 'Nincs bejelentkezve';
  document.querySelector('#breadcrumb').textContent = logged ? 'Nyaralások' : 'Fiók';
  accountBar.hidden = !logged;
  if (!logged) {accountBar.innerHTML='';return;}
  accountBar.innerHTML = `<div class="account-info"><strong>${escape(cloud.session.email)}</strong><small role="status">${syncError ? escape(syncError) : loaded ? 'Felhőadatok' : 'Kapcsolódás…'}</small></div>
    <div class="account-actions"><button class="button secondary" data-join>Csatlakozás</button><button class="button secondary" data-refresh>Frissítés</button><button class="button secondary" data-logout>Kijelentkezés</button></div>`;
}
function renderAuth() {
  if (!cloud.configured) {
    view.innerHTML = '<section class="auth-card"><h1>Supabase beállítása</h1><p>A BANYA felhőmódhoz külön Supabase-projekt szükséges. A README útmutatója alapján futtasd a sprint2.sql fájlt, és add meg a projekt URL-jét, valamint a nyilvános kulcsot a cloud-config.js fájlban.</p><p>A Sprint 1 helyi adatai érintetlenek maradnak.</p></section>';
    return;
  }
  if(authMode==='forgot'||authMode==='reset'){
    const reset=authMode==='reset';
    view.innerHTML=`<section class="auth-card">
      <h1>${reset?'Új jelszó megadása':'Elfelejtett jelszó'}</h1>
      <p>${reset?'Adj meg legalább 8 karaktert.':'E-mailben küldünk egy linket az új jelszó beállításához.'}</p>
      <form id="auth-form">
        ${reset?'<label>Új jelszó<input name="password" type="password" required minlength="8" autocomplete="new-password"></label><label>Új jelszó ismét<input name="confirm" type="password" required minlength="8" autocomplete="new-password"></label>':'<label>E-mail-cím<input name="email" type="email" required autocomplete="email"></label>'}
        <p class="form-error" id="auth-error" role="alert"></p>
        <button class="button primary" type="submit">${reset?'Jelszó mentése':'Link küldése'}</button>
      </form><button class="button secondary auth-switch" data-auth-mode="login">Vissza a bejelentkezéshez</button></section>`;
    return;
  }
  const register = authMode === 'register';
  view.innerHTML = `<section class="auth-card"><h1>${register?'Regisztráció':'Bejelentkezés'}</h1><p>${register?'Hozd létre a BANYA-fiókodat.':'Jelentkezz be a közös nyaralásokhoz.'}</p>
    <form id="auth-form">
    ${register?'<label>Megjelenített név<input name="displayName" required maxlength="60" autocomplete="nickname"></label>':''}
    <label>E-mail-cím<input name="email" type="email" required autocomplete="${register?'email':'username'}"></label>
    <label>Jelszó<input name="password" type="password" required ${register?'minlength="8"':''} autocomplete="${register?'new-password':'current-password'}"></label>
    ${register?'':'<label class="remember-login"><input type="checkbox" name="remember"> <span>Maradjak bejelentkezve</span></label><p class="poll-empty">Csak a saját eszközödön jelöld be.</p>'}
    <p class="form-error" id="auth-error" role="alert"></p>
    <p class="auth-message" role="status">${escape(authMessage)}</p>
    <button class="button primary" type="submit">${register?'Fiók létrehozása':'Bejelentkezés'}</button></form>
    ${register?'':'<button class="button secondary auth-switch" data-auth-mode="forgot">Elfelejtettem a jelszavam</button>'}
    <button class="button secondary auth-switch" data-auth-mode="${register?'login':'register'}">${register?'Már van fiókom':'Új fiók létrehozása'}</button></section>`;
}
function memberPanel(trip) {
  const canInvite=trip.role==='owner' && trip.status==='active';
  const valid=canInvite && trip.inviteCode && new Date(trip.inviteExpires)>new Date();
  return `<section class="section members-panel"><div class="section-heading"><h2>Résztvevők</h2><span class="muted">${trip.members.length} fő</span></div>
    <ul class="member-list">${trip.members.map(m=>`<li><span class="member-avatar" aria-hidden="true">${escape(m.name.slice(0,1).toUpperCase())}</span><strong>${escape(m.name)}${m.self?' (te)':''}</strong><small>${m.role==='owner'?'Szervező':'Résztvevő'}</small></li>`).join('')}</ul>
    ${canInvite?`<div class="invite-panel"><h3>Barátok meghívása</h3>${valid?`<p>Érvényes: ${escape(new Date(trip.inviteExpires).toLocaleString('hu-HU'))}</p><label>Meghívókód<input id="invite-code" readonly value="${escape(trip.inviteCode)}"></label><button class="button secondary" data-copy>Másolás</button>`:'<p>A meghívókód lejárt. Készíts újat!</p>'}
    <button class="button secondary" data-renew>Új meghívókód</button></div>`:''}</section>`;
}
function friendly(error) {
  if (error.message==='INVALID_INVITE') return 'Érvénytelen vagy lejárt meghívókód.';
  if (error.message==='NOT_ALLOWED') return 'Ehhez nincs jogosultságod.';
  if (error.message==='STAY_VOTING_CLOSED') return 'A szállást már véglegesítették. Frissítsd az adatokat.';
  if (error.message==='STALE_EXPENSE') return 'Az elszámolás megváltozott. Frissítsd az adatokat.';
  if (error.message==='INVALID_EXPENSE') return 'A költség adatai érvénytelenek.';
  if (error.message==='STALE_ACTIVITY') return 'A program megváltozott. Frissítsd az adatokat.';
  if (error.message==='INVALID_ACTIVITY') return 'A program adatai érvénytelenek.';
  if (error.message==='STALE_MEAL') return 'Az étkezés megváltozott. Frissítsd az adatokat.';
  if (error.message==='INVALID_MEAL') return 'Az étkezés adatai érvénytelenek.';
  if (error.message==='STALE_SHOPPING') return 'A bevásárlási tétel megváltozott. Frissítsd az adatokat.';
  if (error.message==='INVALID_SHOPPING') return 'A bevásárlási tétel adatai érvénytelenek.';
  if (error.message==='STALE_STAY') return 'A szállásdöntés megváltozott. Frissítsd az adatokat.';
  if (error.message==='VOTING_CLOSED') return 'Az időpontot már véglegesítették. Frissítsd az adatokat.';
  if (error.message==='STALE_DECISION') return 'Az időpont megváltozott. Frissítsd az adatokat.';
  if (error.message==='DUPLICATE_DATES') return 'Ez az időpont már szerepel a javaslatok között.';
  if (error.message==='INVALID_DATES') return 'Adj meg érvényes érkezési és hazautazási dátumot.';
  if (error.message==='INVALID_DURATION') return 'Az időtartam 1 és 60 nap közötti egész szám legyen.';
  if (error.message==='NETWORK') return 'Nem érhető el a felhő. Ellenőrizd az internetkapcsolatot.';
  if (error.message==='AUTH_REQUIRED' || error.status===401) return 'Jelentkezz be újra.';
  if (error.code==='email_not_confirmed') return 'Erősítsd meg az e-mail-címedet!';
  if (error.code==='invalid_credentials') return 'Hibás e-mail-cím vagy jelszó.';
  if (error.code==='PGRST202') return 'A szükséges Supabase SQL még nincs telepítve.';
  if (error.status===429) return 'Túl sok kérés. Próbáld újra később.';
  return error.status ? 'A felhőművelet nem sikerült. Ellenőrizd a beállításokat és próbáld újra.' : error.message;
}
const readTrips=tripReader(cloud);
let homeAvailable=true,homeMinute='';
async function readPage(route,key){
  if(key==='home'&&homeAvailable){
    try{return {data:await cloud.rpc('banya_home_v14'),scoped:false};}
    catch(e){if(e.code!=='PGRST202')throw e;homeAvailable=false;}
  }
  return readTrips(route);
}
let generation=0, scope='', lastRead=0, timer;
function scopeOf(route){return route?route.id+'/'+route.tab:(location.hash==='#trips'?'list':'home');}
function invalidate(){
  clearTimeout(timer);
  timer=setTimeout(()=>{
    if(document.hidden||!cloud.signedIn)return;
    if(syncPromise||mutating)invalidate();
    else refresh();
  },250);
}
const watcher=tripWatcher(cloud,invalidate);
function resetAccount() {
  generation++;scope='';syncPromise=null;
  watcher.stop();clearTimeout(timer);
  trips=[];loaded=false;syncError='';filter='active';editing=null;
  if(dialog.open)dialog.close();
  if(joinDialog.open)joinDialog.close();
  if(scheduleDialog.open)scheduleDialog.close();
  scheduleEdit=null;stayEdit=null;
  if(stayDialog.open)stayDialog.close();
  resetExpenseForm();
  resetActivityForm();
  resetMealForm();
  resetShoppingForm();
  location.hash='home';
}
async function refresh(force=false) {
  if (resetToken || !cloud.signedIn || (mutating&&!force)) return;
  const route=parseTripRoute(location.hash);
  const next=scopeOf(route);
  if(scope===next&&syncPromise)return syncPromise;
  if(scope!==next){
    watcher.stop();clearTimeout(timer);
    const previous=route&&trips.find(t=>t.id===route.id);
    scope=next;loaded=false;trips=previous?[{id:previous.id,name:previous.name}]:[];syncError='';render();
  }
  const ticket=++generation;
  const task=(async()=>{
    try {
      const {data,scoped}=await readPage(route,next);
      if(ticket!==generation||!cloud.signedIn||scopeOf(parseTripRoute(location.hash))!==next)return;
      const result=normalizeCloudTrips(data);
      watcher.watch(scoped&&!document.hidden&&result.length?route:null);
      lastRead=Date.now();
      const minute=clock();
      const changed=!loaded||syncError||(next==='home'&&homeMinute!==minute)||JSON.stringify(trips)!==JSON.stringify(result);
      // Other modules may change while a slideshow is running. Keep the
      // gallery UI intact unless its own data, title or permissions change.
      const before=route?.tab==='photos'?trips.find(t=>t.id===route.id):null;
      const after=before?result.find(t=>t.id===before.id):null;
      const keepGallery=loaded&&!syncError&&before&&after&&before.name===after.name&&before.status===after.status&&
        JSON.stringify(before.photos)===JSON.stringify(after.photos)&&document.querySelector('#photos');
      homeMinute=minute;
      trips=result;loaded=true;syncError='';
      if(changed&&!keepGallery)render();
    } catch (error) {
      if(ticket!==generation)return;
      if(!cloud.signedIn){resetAccount();authMessage='A munkamenet lejárt. Jelentkezz be újra.';render();}
      else {syncError=friendly(error);renderAccount();if(!loaded)render();}
    }
  })();
  syncPromise=task;
  try{await task;}finally{if(syncPromise===task)syncPromise=null;}
}
async function runMutation(action,onError=notify) {
  if(mutating)return;
  mutating=true;
  try {
    if(syncPromise)await syncPromise;
    if(!cloud.signedIn)throw new Error('AUTH_REQUIRED');
    await action();
  } catch(error) {
    if(!cloud.signedIn){resetAccount();render();}
    onError(friendly(error));
  } finally {mutating=false;}
}
function openForm(trip=null) {
  if(!cloud.signedIn||!loaded||mutating)return;
  if(trip&&trip.role!=='owner')return;
  editing=trip?.id??null;
  form.reset();
  document.querySelector('#form-error').textContent='';
  document.querySelector('#dialog-title').textContent=editing?'Nyaralás szerkesztése':'Új nyaralás';
  document.querySelector('#save-button').textContent=editing?'Mentés':'Létrehozás';
  document.querySelector('#trip-form-hint').textContent=editing?'A dátumok az egyeztetés után megadhatók.':'Az időpontot később közösen egyeztethetitek.';
  document.querySelector('#trip-date-fields').hidden=!editing;
  for(const field of ['startDate','endDate'])form.elements[field].disabled=!editing;
  if(trip)for(const field of ['name','destination','startDate','endDate'])form.elements[field].value=trip[field];
  dialog.showModal();form.elements.name.focus();
}
view.addEventListener('change',event=>{
  if(event.target.id!=='trip-mode')return;
  const trip=currentTrip();
  if(!trip)return;
  const saved=tripMode(trip.id,cloud.session?.email,event.target.value);
  render();
  document.querySelector('#trip-mode')?.focus({preventScroll:true});
  notify(saved?'Saját nézet frissítve.':'A beállítás csak a lap újratöltéséig él.');
});
function currentTrip() {
  const route=parseTripRoute(location.hash);
  return route ? trips.find(trip => trip.id === route.id) : undefined;
}
const resetExpenseForm=initExpenseForm({currentTrip,mutating:()=>mutating,runMutation,notify,save:async(id,action,data)=>{await cloud.rpc('banya_expense_action',{p_id:id,p_action:action,p_data:data});await refresh(true);}});
const resetActivityForm=initActivityForm({currentTrip,mutating:()=>mutating,runMutation,notify,save:async(id,action,data)=>{await cloud.rpc('banya_activity_action',{p_id:id,p_action:action,p_data:data});await refresh(true);}});
const resetMealForm=initMealForm({currentTrip,mutating:()=>mutating,runMutation,notify,save:async(id,action,data)=>{await cloud.rpc('banya_meal_action',{p_id:id,p_action:action,p_data:data});await refresh(true);}});
const resetShoppingForm=initShoppingForm({currentTrip,mutating:()=>mutating,runMutation,notify,save:async(id,action,data)=>{await cloud.rpc('banya_shopping_action',{p_id:id,p_action:action,p_data:data});await refresh(true);}});
const photoGallery=initPhotos({cloud,currentTrip,mutating:()=>mutating,runMutation,refresh,notify});
function openScheduleForm(trip,action) {
  if(mutating||!trip?.schedule||trip.schedule.final||trip.status!=='active')return;
  scheduleEdit={id:trip.id,action};
  scheduleForm.reset();
  document.querySelector('#schedule-error').textContent='';
  document.querySelector('#schedule-title').textContent=action==='propose'?'Új időpontjavaslat':'Hány napos legyen a nyaralás?';
  document.querySelector('#schedule-date-fields').hidden=action!=='propose';
  document.querySelector('#schedule-duration-field').hidden=action!=='duration';
  for(const name of ['startDate','endDate'])scheduleForm.elements[name].disabled=action!=='propose';
  scheduleForm.elements.days.disabled=action!=='duration';
  if(action==='duration')scheduleForm.elements.days.value=trip.schedule.durations.find(v=>v.self)?.days??'';
  scheduleDialog.showModal();
}
async function saveSchedule(id,action,data) {
  await cloud.rpc('banya_schedule_action',{p_id:id,p_action:action,p_data:data});
  await refresh(true);
}
const stayPreview=document.querySelector('#stay-image-preview'),stayPreviewStatus=document.querySelector('#stay-image-status');
function clearStayPreview(){
  stayPreview.hidden=true;stayPreview.replaceChildren();stayPreviewStatus.textContent='';
}
function showStayPreview(){
  clearStayPreview();
  let urls;try{urls=parseStayImages(stayForm.elements.imageUrls.value);}catch(error){stayPreviewStatus.textContent=error.message;return;}
  if(!urls.length){stayPreviewStatus.textContent='Adj meg legalább egy közvetlen HTTPS-képhivatkozást.';return;}
  stayPreview.hidden=false;
  stayPreview.classList.toggle('single',urls.length===1);
  urls.forEach((url,i)=>{
    const img=document.createElement('img');img.className='stay-image';img.alt='Kép '+(i+1);img.referrerPolicy='no-referrer';
    img.addEventListener('error',()=>{if(!stayPreview.contains(img))return;img.hidden=true;const message=document.createElement('p');message.textContent='A(z) '+(i+1)+'. kép nem tölthető be.';img.after(message);});
    stayPreview.append(img);img.src=url;
  });
}
stayForm.elements.imageUrls.addEventListener('input',clearStayPreview);
function openStayForm(trip,action,proposalId) {
  if(mutating||!trip?.stays||trip.status!=='active'||(['propose','edit'].includes(action)&&trip.stays.final)||(action==='booking'&&!trip.stays.final))return;
  const proposal=action==='edit'?trip.stays.proposals.find(p=>p.id===proposalId):null;
  if(action==='edit'&&!proposal)return;
  stayEdit={id:trip.id,action,proposalId,token:trip.stays.final?.token};
  stayForm.reset();
  document.querySelector('#stay-error').textContent='';
  document.querySelector('#stay-title').textContent=action==='edit'?'Szállás szerkesztése':action==='propose'?'Új szállásjavaslat':'Foglalás követése';
  for(const [id,show] of [['stay-proposal-fields',action!=='booking'],['stay-booking-fields',action==='booking']]){
    const fieldset=document.querySelector('#'+id);fieldset.hidden=!show;fieldset.disabled=!show;
  }
  if(proposal)for(const key of ['name','location','url','price','currency','capacity','bedrooms','note'])stayForm.elements[key].value=proposal[key]??'';
  clearStayPreview();
  if(proposal){stayForm.elements.imageUrls.value=stayImages(proposal).join('\n');if(stayForm.elements.imageUrls.value)showStayPreview();}
  if(action==='booking'){
    const f=trip.stays.final,select=stayForm.elements.responsible;
    select.replaceChildren(new Option('Nincs megadva',''),...trip.stays.members.map(m=>new Option(m.name,m.id)));
    select.value=f.responsible||'';stayForm.elements.status.value=f.status;stayForm.elements.deadline.value=f.deadline||'';
  }
  stayDialog.showModal();
}
async function saveStay(id,action,data){
  if(action==='edit')await cloud.rpc('banya_edit_stay_v53',{p_id:id,p_data:data});
  else if(action==='propose')await cloud.rpc('banya_stay_action_v53',{p_id:id,p_action:action,p_data:data});
  else if(action==='delete')await cloud.rpc('banya_delete_stay',{p_id:id,p_proposal_id:data.proposalId});
  else await cloud.rpc('banya_stay_action',{p_id:id,p_action:action,p_data:data});
  await refresh(true);
}
stayForm.addEventListener('submit',async event=>{
  event.preventDefault();if(mutating||!stayEdit)return;
  const {id,action,token,proposalId}=stayEdit,data=Object.fromEntries(new FormData(stayForm)),el=document.querySelector('#stay-error');
  el.textContent='';
  if(action==='propose'||action==='edit'){
    data.name=data.name.trim();
    if(action==='edit')data.proposalId=proposalId;
    if(!data.name){el.textContent='Add meg a szállás nevét.';return;}
    if(data.url&&!safeUrl(data.url)){el.textContent='Érvényes HTTP(S) szálláslinket adj meg.';return;}
    try{const urls=parseStayImages(data.imageUrls);data.imageUrl=urls[0]||'';data.extraImageUrls=urls.slice(1);delete data.imageUrls;}catch(error){el.textContent=error.message;return;}
  }else data.token=token;
  const submit=stayForm.querySelector('[type=submit]');submit.disabled=true;
  await runMutation(async()=>{await saveStay(id,action,data);stayDialog.close();notify('Szállás mentve.');},message=>{el.textContent=message;});
  submit.disabled=false;
});
document.addEventListener('click',async event=>{
  const button=event.target.closest('button');
  if(!button)return;
  if(button.hasAttribute('data-gallery-step')){const gallery=button.closest('[data-gallery-id]');if(gallery)moveStayGallery(gallery,Number(button.dataset.galleryStep));return;}
  if(button.dataset.authMode&&!mutating){resetToken='';authMode=button.dataset.authMode;authMessage='';render();return;}
  if(button.hasAttribute('data-close')){if(!mutating)dialog.close();return;}
  if(button.hasAttribute('data-join-close')){if(!mutating)joinDialog.close();return;}
  if(button.hasAttribute('data-schedule-close')){if(!mutating)scheduleDialog.close();return;}
  if(button.hasAttribute('data-stay-preview')){showStayPreview();return;}
  if(button.hasAttribute('data-stay-close')){if(!mutating)stayDialog.close();return;}
  if(!cloud.signedIn)return;
  if(button.dataset.stayDialog){openStayForm(currentTrip(),button.dataset.stayDialog,button.dataset.proposal);}
  else if(button.dataset.stayAction){
    const trip=currentTrip(),action=button.dataset.stayAction;
    if(mutating||!trip?.stays||trip.status!=='active')return;
    if(action==='delete'){
      const p=trip.stays.proposals.find(p=>p.id===button.dataset.proposal);
      if(!p||trip.role!=='owner'||trip.stays.final)return;
      if(!confirm('Biztosan törlöd ezt a szállást: '+p.name+'? A hozzá tartozó szavazatok és képlinkek is törlődnek. Ez nem vonható vissza.'))return;
    }
    if(action==='finalize'&&!confirm('Véglegesíted ezt a szállást? A szavazás lezárul.'))return;
    if(action==='reopen'&&!confirm('Újranyitod a szállásszavazást? A korábbi szavazatok megmaradnak, a foglalási adatok törlődnek.'))return;
    await runMutation(async()=>{await saveStay(trip.id,action,{proposalId:button.dataset.proposal,vote:button.dataset.value,token:trip.stays.final?.token});notify(action==='delete'?'Szállás törölve.':'Mentve.');});
  }
  else if(button.dataset.scheduleDialog){openScheduleForm(currentTrip(),button.dataset.scheduleDialog);}
  else if(button.dataset.scheduleAction){
    const trip=currentTrip(),action=button.dataset.scheduleAction;
    if(mutating||!trip?.schedule||trip.status!=='active')return;
    const data={proposalId:button.dataset.proposal,vote:button.dataset.value,answer:button.dataset.value,token:button.dataset.token};
    if(action==='finalize'&&!confirm('Véglegesíted ezt az időpontot minden résztvevő számára? A szavazás lezárul.'))return;
    if(action==='reopen'&&!confirm('Az újranyitás törli a végleges időpontot és a visszaigazolásokat. A szavazatok megmaradnak. Folytatod?'))return;
    await runMutation(async()=>{await saveSchedule(trip.id,action,data);notify('Mentve.');});
  }
  else if(button.hasAttribute('data-create')){if(!loaded)notify('Előbb töltsd be a felhőadatokat.');else openForm();}
  else if(button.dataset.filter){filter=button.dataset.filter;render();}
  else if(button.hasAttribute('data-edit')){const trip=currentTrip();if(trip)openForm(trip);}
  else if(button.hasAttribute('data-refresh'))await refresh();
  else if(button.hasAttribute('data-join')&&!mutating){joinForm.reset();document.querySelector('#join-error').textContent='';joinDialog.showModal();}
  else if(button.hasAttribute('data-logout'))await runMutation(async()=>{
    try{await cloud.signOut();}finally{cloud.clearSession();resetAccount();authMode='login';authMessage='';render();}
  });
  else if(button.hasAttribute('data-copy')){
    const input=document.querySelector('#invite-code');if(!input)return;
    try{await navigator.clipboard.writeText(input.value);notify('Meghívókód másolva.');}
    catch{input.select();notify('Jelöld ki és másold a kódot.');}
  } else if(button.dataset.status||button.hasAttribute('data-renew')){
    const trip=currentTrip();if(!trip||trip.role!=='owner')return;
    if(button.hasAttribute('data-renew')&&!confirm('Az új kód érvényteleníti a korábbit. Folytatod?'))return;
    await runMutation(async()=>{
      if(button.dataset.status)await cloud.rpc('banya_set_status',{p_id:trip.id,p_status:button.dataset.status});
      else await cloud.rpc('banya_renew_invite',{p_id:trip.id});
      await refresh(true);notify('Mentve.');
    });
  }
});
document.addEventListener('submit',async event=>{
  if(event.target.id!=='auth-form')return;
  event.preventDefault();if(mutating)return;
  const authForm=event.target, input=new FormData(authForm);
  const register=authMode==='register';mutating=true;
  authForm.querySelector('button').disabled=true;
  try{
    if(authMode==='forgot'){
      try{await cloud.requestReset(String(input.get('email')).trim(),location.origin+location.pathname);}
      catch(error){if(error.status!==404 && error.code!=='user_not_found')throw error;}
      authMode='login';authMessage='Ha tartozik fiók a címhez, hamarosan megérkezik a jelszó-visszaállító e-mail.';render();return;
    }
    if(authMode==='reset'){
      if(input.get('password')!==input.get('confirm')){
        document.querySelector('#auth-error').textContent='A két jelszó nem egyezik.';return;
      }
      await cloud.resetPassword(resetToken,input.get('password'));
      resetToken='';cloud.clearSession();resetAccount();authMode='login';
      authMessage='A jelszavad megváltozott. Jelentkezz be az új jelszóval.';render();return;
    }
    if(register){
      const name=String(input.get('displayName')).trim();
      if(!name)throw new Error('Add meg a megjelenített neved.');
      const confirmed=await cloud.signUp(String(input.get('email')).trim(),input.get('password'),name,location.origin+location.pathname);
      if(!confirmed){authMode='login';authMessage='Ellenőrizd a postafiókodat, erősítsd meg az e-mail-címedet, majd jelentkezz be.';render();return;}
    } else await cloud.signIn(String(input.get('email')).trim(),input.get('password'),input.has('remember'));
    resetAccount();authMessage='';render();await refresh(true);
  }catch(error){const el=document.querySelector('#auth-error');if(el)el.textContent=resetToken?(error.status===422?"Adj meg egy másik, erősebb jelszót.":"A módosítás sikertelen. Próbáld újra, vagy kérj új linket."):friendly(error);}
  finally{mutating=false;authForm.querySelector('button').disabled=false;}
});
form.addEventListener('submit',async event=>{
  event.preventDefault();if(mutating)return;
  const input=Object.fromEntries(new FormData(form)), id=editing;
  const errorEl=document.querySelector('#form-error');errorEl.textContent='';
  const submit=document.querySelector('#save-button');submit.disabled=true;
  await runMutation(async()=>{
    const trip=id?{...trips.find(t=>t.id===id),...normalizeTrip(input),id}:createTrip(input);
    await cloud.rpc(id?'banya_edit_trip':'banya_create_trip',tripPayload(trip));
    dialog.close();if(!id)location.hash=tripHref(trip.id);
    await refresh(true);render();notify(id?'A változtatások mentve.':'Nyaralás létrehozva!');
  },message=>{errorEl.textContent=message;});
  submit.disabled=false;
});
joinForm.addEventListener('submit',async event=>{
  event.preventDefault();if(mutating)return;
  const code=normalizeInvite(new FormData(joinForm).get('code'));
  const errorEl=document.querySelector('#join-error');errorEl.textContent='';
  if(!code){errorEl.textContent='Adj meg egy érvényes meghívókódot.';return;}
  const submit=joinForm.querySelector('[type=submit]');submit.disabled=true;
  await runMutation(async()=>{
    const id=await cloud.rpc('banya_join_trip',{p_code:code});
    joinDialog.close();location.hash=tripHref(id);
    await refresh(true);render();notify('Csatlakoztál a nyaraláshoz!');
  },message=>{errorEl.textContent=message;});
  submit.disabled=false;
});
scheduleForm.addEventListener('submit',async event=>{
  event.preventDefault();if(mutating||!scheduleEdit)return;
  const {id,action}=scheduleEdit, input=Object.fromEntries(new FormData(scheduleForm));
  const errorEl=document.querySelector('#schedule-error'), submit=scheduleForm.querySelector('[type=submit]');
  errorEl.textContent='';
  if(action==='propose'&&(!input.startDate||!input.endDate||input.endDate<input.startDate)){errorEl.textContent='A hazautazás nem lehet korábban az érkezésnél.';return;}
  const data=action==='duration'?{days:Number(input.days)}:input;
  if(action==='duration'&&(!Number.isInteger(data.days)||data.days<1||data.days>60)){errorEl.textContent='Adj meg 1–60 napot.';return;}
  submit.disabled=true;
  await runMutation(async()=>{await saveSchedule(id,action,data);scheduleDialog.close();notify('Mentve.');},message=>{errorEl.textContent=message;});
  submit.disabled=false;
});
for(const modal of [dialog,joinDialog,scheduleDialog,stayDialog])modal.addEventListener('cancel',e=>{if(mutating)e.preventDefault();});
window.addEventListener('hashchange',()=>{if(cloud.signedIn){
  const route=parseTripRoute(location.hash);
  if(scope===scopeOf(route))render();
  else refresh(true);
}view.focus({preventScroll:true});window.scrollTo(0,0);});
window.addEventListener('storage',event=>{
  if(event.key!==REMEMBER_KEY&&event.key!==null)return;
  if(!cloud.remember)return;
  cloud.syncRememberedSession();
  if(!cloud.signedIn){resetAccount();authMode='login';authMessage='A munkamenet lezárult. Jelentkezz be újra.';render();}
});
window.addEventListener('focus',()=>refresh());
window.addEventListener('online',()=>refresh());
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){watcher.stop();clearTimeout(timer);}
  else refresh();
});
setInterval(()=>{if(!document.hidden&&(!watcher.ready||Date.now()-lastRead>=59000))refresh();},15000);
render();
if(cloud.signedIn)refresh();

