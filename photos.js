import {thumbnailPath} from './cloud.js';
// Photos are resized locally; the original file is never modified or uploaded.
export const MAX_EDGE=2560, MAX_BYTES=3*1024*1024, MAX_BATCH=20;
export const SLIDE_MS=3000;
const PAGE_SIZE=24;
const PATH=/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const photoItems=trip=>(trip?.photos?.items||[]).filter(p=>PATH.test(p.path));
export function stepPhoto(index,delta,length){return length?((index+delta)%length+length)%length:-1;}
export function shuffledPhotos(paths,previous=null,random=Math.random){
  const result=[...new Set(paths)];
  for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}
  if(result.length>1&&result[0]===previous)[result[0],result[1]]=[result[1],result[0]];
  return result;
}
export function deletablePhotos(trip,paths){
  const selected=new Set(paths);
  return trip?.status==='active'?photoItems(trip).filter(p=>p.canDelete&&selected.has(p.path)).map(p=>p.path):[];
}
export function photoDimensions(width,height,max=MAX_EDGE){
  if(!(width>0&&height>0))throw new Error('Érvénytelen kép.');
  const scale=Math.min(1,max/Math.max(width,height));
  return [Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale))];
}
export const optimizePhoto=file=>resizeJpeg(file,MAX_EDGE,MAX_BYTES,[.92,.88,.84]);
export const makeThumbnail=file=>resizeJpeg(file,480,96*1024,[.8,.7,.6,.5]);
async function resizeJpeg(file,edge,limit,qualities){
  if(!file?.size||file.size>50*1024*1024||! /^(image\/(jpeg|png|webp|heic|heif|avif))$/i.test(file.type||'')
      &&!(!file.type&&/\.(jpe?g|png|webp|heic|heif|avif)$/i.test(file.name)))
    throw new Error('JPG, PNG, WebP, AVIF vagy támogatott HEIC kép választható (max. 50 MB).');
  const url=URL.createObjectURL(file),img=new Image();
  try{
    img.src=url;
    try{await img.decode();}catch{throw new Error('A kép nem olvasható ebben a böngészőben. HEIC esetén próbálj JPG-t feltölteni.');}
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
    if(!ctx)throw new Error('Nem érhető el a képfeldolgozás.');
    try{
      [canvas.width,canvas.height]=photoDimensions(img.naturalWidth,img.naturalHeight,edge);
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      for(const quality of qualities){
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
        if(blob?.type==='image/jpeg'&&blob.size<=limit)return blob;
      }
      throw new Error('A kép túl nagy a minőségmegőrző tömörítéshez (3 MB).');
    }finally{canvas.width=canvas.height=0;}
  }finally{URL.revokeObjectURL(url);}
}
export function pendingPreviews(trip){
  if(!trip?.photos?.thumbnails||trip.status!=='active')return [];
  return photoItems(trip).filter(p=>!p.hasThumbnail&&p.path.startsWith(trip.photos.uploadPrefix+'/'));
}
export async function uploadPhoto(cloud,path,photo,paired,resize=makeThumbnail){
  await cloud.photoUpload(path,photo);
  if(!paired)return true;
  try{
    await cloud.photoUpload(thumbnailPath(path),await resize(photo));
    return true;
  }catch{
    // Do not upload the same original again on a partial failure.
    return false;
  }
}
export function renderPhotos(trip){
  const pending=pendingPreviews(trip).length;
  if(!trip.photos)return '<section class="section poll-panel"><h2>Fényképek</h2><p>A Sprint 10 Supabase SQL telepítése szükséges.</p></section>';
  const images=photoItems(trip),canSelect=trip.status==='active'&&images.some(p=>p.canDelete);
  return `<section class="section poll-panel" id="photos"><div class="section-heading"><h2>Fényképek</h2><span class="muted">${images.length} kép</span></div>
    ${trip.status==='active'?'<form id="photo-upload"><label>Fényképek kiválasztása<input type="file" name="photos" accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,.heic,.heif" multiple required></label><p class="muted">Egyszerre legfeljebb 20 kép. Automatikus, jó minőségű optimalizálás feltöltés előtt.</p><button class="button primary" type="submit">Feltöltés</button><p role="status" id="photo-progress"></p></form>':'<p class="muted">Lezárt nyaralás – csak megtekintés.</p>'}
    ${pending?`<button type="button" class="button secondary" data-photo-repair>Saját előnézetek pótlása (${Math.min(MAX_BATCH,pending)}/${pending})</button>`:''}
    ${images.length?`<div class="photo-tools"><button class="button primary" data-photo-slideshow>▶ Diavetítés</button>${canSelect?'<button class="button secondary" data-photo-select aria-pressed="false">Kijelölés</button><div class="photo-selection-tools" hidden><span data-photo-count aria-live="polite">0 kijelölve</span><button class="button secondary" data-photo-select-page>Oldal kijelölése</button><button class="button secondary photo-danger" data-photo-delete-selected disabled>Kijelöltek törlése</button></div>':''}</div>
    <div class="photo-grid">${images.map((p,i)=>`<article class="photo-card" data-photo-index="${i}" ${i>=PAGE_SIZE?'hidden':''}><button type="button" class="photo-preview" data-photo-open="${esc(p.path)}" aria-label="Fénykép nagyítása"><img data-photo-src="${esc(p.path)}" ${p.hasThumbnail?'data-thumbnail="yes"':''} alt="Nyaralási fénykép"><span class="photo-loading">Betöltés…</span></button><div class="photo-meta"><span>${esc(p.author||'Résztvevő')}</span><span>${esc(new Date(p.createdAt).toLocaleDateString('hu-HU'))}</span></div>${trip.status==='active'&&p.canDelete?`<label class="photo-check" hidden><input type="checkbox" data-photo-check="${esc(p.path)}" aria-label="Fénykép kijelölése törlésre"> Kijelölés</label><button class="button secondary" data-photo-delete="${esc(p.path)}">Törlés</button>`:''}</article>`).join('')}</div>${images.length>PAGE_SIZE?`<div class="photo-pages"><button class="button secondary" data-photo-page="-1" disabled>‹ Előző</button><span data-photo-page-label>1 / ${Math.ceil(images.length/PAGE_SIZE)}</span><button class="button secondary" data-photo-page="1">Következő ›</button></div>`:''}`:'<div class="empty"><p>Még nincsenek fényképek.</p></div>'}</section>`;
}
export function initPhotos({cloud,currentTrip,mutating,runMutation,refresh,notify}){
  const modal=document.querySelector('#photo-dialog'),large=modal.querySelector('img'),download=modal.querySelector('a');
  const slideButton=modal.querySelector('[data-photo-play]'),caption=modal.querySelector('[data-photo-position]'),viewerStatus=modal.querySelector('[data-photo-view-status]');
  let observer,urls=new Map(),generation=0,page=0;
  let selecting=false,selected=new Set();
  let paths=[],index=-1,playing=false,queue=[],timer=null,requestId=0,ownedUrl=null,loading=false;
  // The viewer never reads a thumbnail. Limit cached full-size blobs to three.
  const originals=new Map();
  function original(path){
    if(originals.has(path))return originals.get(path);
    const task=cloud.photoDownload(path);
    originals.set(path,task);
    task.catch(()=>{if(originals.get(path)===task)originals.delete(path);});
    while(originals.size>3)originals.delete(originals.keys().next().value);
    return task;
  }
  function warmNearby(){
    if(paths.length<2||globalThis.navigator?.connection?.saveData)return;
    const adjacent=playing?[nextInQueue()]:[-1,1].map(delta=>paths[stepPhoto(index,delta,paths.length)]);
    const keep=new Set([paths[index],...adjacent]);
    for(const key of originals.keys())if(!keep.has(key))originals.delete(key);
    for(const path of adjacent)if(!urls.has(path))void original(path);
  }
  function pause(){
    playing=false;clearTimeout(timer);timer=null;queue=[];
    slideButton.textContent='▶ Diavetítés';slideButton.setAttribute('aria-pressed','false');
  }
  function resetViewer(){
    requestId++;pause();originals.clear();paths=[];index=-1;loading=false;
    large.removeAttribute('src');download.removeAttribute('href');download.setAttribute('aria-disabled','true');
    if(ownedUrl)URL.revokeObjectURL(ownedUrl);ownedUrl=null;
    caption.textContent='';viewerStatus.textContent='';
  }
  const close=()=>{resetViewer();if(modal.open)modal.close();};
  function clear(resetPage=true){
    generation++;observer?.disconnect();close();
    for(const url of urls.values())URL.revokeObjectURL(url);
    urls.clear();
    if(resetPage){page=0;selected.clear();selecting=false;}
  }
  function selectionUI(){
    const toggle=document.querySelector('[data-photo-select]');
    if(!toggle)return;
    toggle.textContent=selecting?'Kijelölés vége':'Kijelölés';
    toggle.setAttribute('aria-pressed',String(selecting));
    document.querySelector('.photo-selection-tools').hidden=!selecting;
    document.querySelector('[data-photo-count]').textContent=selected.size+' kijelölve';
    document.querySelector('[data-photo-delete-selected]').disabled=!selected.size||mutating();
    document.querySelectorAll('[data-photo-check]').forEach(check=>{
      check.checked=selected.has(check.dataset.photoCheck);
      check.closest('label').hidden=!selecting;
      const card=check.closest('.photo-card');
      card.classList.toggle('photo-selected',selecting&&check.checked);
      card.querySelector('[data-photo-delete]').hidden=selecting;
    });
    const visible=[...document.querySelectorAll('.photo-card:not([hidden]) [data-photo-check]')];
    const all=visible.length>0&&visible.every(c=>selected.has(c.dataset.photoCheck));
    const pageButton=document.querySelector('[data-photo-select-page]');
    pageButton.disabled=!visible.length;pageButton.textContent=all?'Oldal kijelölésének törlése':'Oldal kijelölése';
  }
  function nextInQueue(){
    if(!queue.length)queue=shuffledPhotos(paths,paths[index]);
    return queue[0];
  }
  function scheduleSlide(){
    clearTimeout(timer);
    if(!playing||!modal.open||loading||paths.length<2)return;
    warmNearby();
    timer=setTimeout(()=>{if(playing&&modal.open){const path=queue.shift();void showPhoto(paths.indexOf(path));}},SLIDE_MS);
  }
  async function showPhoto(nextIndex){
    if(!modal.open||!paths.length||nextIndex<0)return;
    clearTimeout(timer);loading=true;
    const path=paths[nextIndex],request=++requestId;index=nextIndex;
    caption.textContent=`${index+1} / ${paths.length}`;
    viewerStatus.textContent='Betöltés…';download.removeAttribute('href');download.setAttribute('aria-disabled','true');
    let url=urls.get(path),fresh=null;
    try{
      if(!url){
        const blob=await original(path);
        if(request!==requestId||!modal.open)return;
        fresh=URL.createObjectURL(blob);url=fresh;
      }
      const preview=new Image();preview.src=url;await preview.decode();
      if(request!==requestId||!modal.open){if(fresh)URL.revokeObjectURL(fresh);return;}
      large.src=url;large.hidden=false;
      if(ownedUrl)URL.revokeObjectURL(ownedUrl);ownedUrl=fresh;
      download.href=url;download.download='BANYA-'+path.split('/').pop();download.removeAttribute('aria-disabled');
      viewerStatus.textContent='';loading=false;if(playing)scheduleSlide();else warmNearby();
    }catch{
      if(fresh)URL.revokeObjectURL(fresh);
      if(request!==requestId||!modal.open)return;
      loading=false;large.hidden=true;pause();viewerStatus.textContent='A kép nem tölthető be. Lapozz a következőre.';
    }
  }
  function play(){
    if(!modal.open||!paths.length||paths.length===1)return;
    playing=true;slideButton.textContent='⏸ Szünet';slideButton.setAttribute('aria-pressed','true');
    queue=shuffledPhotos(paths.filter(p=>p!==paths[index]));
    scheduleSlide();
  }
  function openViewer(trip,path,slideshow=false){
    resetViewer();paths=photoItems(trip).map(p=>p.path);
    if(!paths.length)return;
    const start=slideshow?shuffledPhotos(paths):null;
    const next=paths.indexOf(slideshow?start[0]:path);
    if(next<0)return;
    modal.querySelectorAll('[data-photo-step]').forEach(b=>b.disabled=paths.length<2);
    slideButton.disabled=paths.length<2;
    large.hidden=true;modal.showModal();
    if(slideshow&&paths.length>1){
      playing=true;queue=start.slice(1);slideButton.textContent='⏸ Szünet';slideButton.setAttribute('aria-pressed','true');
    }
    void showPhoto(next);
  }
  function manualStep(delta){
    if(paths.length<2)return;
    pause();void showPhoto(stepPhoto(index,delta,paths.length));
  }
  async function load(img){
    const path=img.dataset.photoSrc,version=generation;
    const candidates=img.dataset.thumbnail?[thumbnailPath(path),path]:[path];
    for(const candidate of candidates){
      let url;
      try{
        const blob=await cloud.photoDownload(candidate);
        if(version!==generation||!img.isConnected)return;
        url=URL.createObjectURL(blob);
        img.src=url;
        await img.decode();
        if(version!==generation||!img.isConnected){URL.revokeObjectURL(url);return;}
        urls.set(candidate,url);
        img.parentElement.querySelector('.photo-loading').hidden=true;
        return;
      }catch(error){
        if(url)URL.revokeObjectURL(url);
        if(version!==generation||!img.isConnected)return;
        if(error.status===401||error.status===403||error.message==='NETWORK')break;
      }
    }
    img.parentElement.querySelector('.photo-loading').textContent='Nem tölthető be';
  }
  function mount(){
    const imgs=document.querySelectorAll('.photo-card:not([hidden]) [data-photo-src]');
    if(!imgs.length)return;
    if(typeof IntersectionObserver==='undefined'){imgs.forEach(load);return;}
    observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);load(entry.target);}}, {rootMargin:'150px'});
    imgs.forEach(img=>observer.observe(img));
  }
  modal.querySelector('[data-photo-close]').addEventListener('click',close);
  modal.querySelectorAll('[data-photo-step]').forEach(b=>b.addEventListener('click',()=>manualStep(Number(b.dataset.photoStep))));
  slideButton.addEventListener('click',()=>playing?pause():play());
  modal.addEventListener('cancel',e=>{e.preventDefault();close();});
  modal.addEventListener('close',()=>{if(!modal.open)resetViewer();});
  document.addEventListener('keydown',e=>{
    if(!modal.open||e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();manualStep(e.key==='ArrowRight'?1:-1);
  });
  document.addEventListener('change',event=>{
    const check=event.target;
    if(!selecting||mutating()||!check.matches('[data-photo-check]'))return;
    if(check.checked)selected.add(check.dataset.photoCheck);else selected.delete(check.dataset.photoCheck);
    selectionUI();
  });
  document.addEventListener('click',async event=>{
    const button=event.target.closest('button');
    if(!button||!cloud.signedIn)return;
    const trip=currentTrip();
    if(button.hasAttribute('data-photo-repair')){
      if(mutating())return;
      const batch=pendingPreviews(trip).slice(0,MAX_BATCH);
      if(!batch.length||!confirm(batch.length+' saját kép letöltése az előnézetek pótlásához?'))return;
      button.disabled=true;
      try{
        await runMutation(async()=>{
          let done=0;
          for(const {path} of batch){
            if(currentTrip()?.id!==trip.id||!cloud.signedIn)break;
            try{
              const blob=await cloud.photoDownload(path);
              await cloud.photoUpload(thumbnailPath(path),await makeThumbnail(blob));
              done++;
            }catch{if(!cloud.signedIn)break;}
          }
          await refresh(true);
          notify('Elkészült előnézetek: '+done+'/'+batch.length);
        });
      }finally{button.disabled=false;}
      return;
    }
    if(button.dataset.photoPage){
      const cards=[...document.querySelectorAll('[data-photo-index]')],total=Math.ceil(cards.length/PAGE_SIZE);
      page=Math.max(0,Math.min(total-1,page+Number(button.dataset.photoPage)));
      clear(false);
      cards.forEach((card,i)=>{
        card.hidden=Math.floor(i/PAGE_SIZE)!==page;
        card.querySelector('img').removeAttribute('src');
        const label=card.querySelector('.photo-loading');label.hidden=false;label.textContent='Betöltés…';
      });
      document.querySelector('[data-photo-page-label]').textContent=`${page+1} / ${total}`;
      document.querySelector('[data-photo-page="-1"]').disabled=page===0;
      document.querySelector('[data-photo-page="1"]').disabled=page===total-1;
      selectionUI();mount();document.querySelector('#photos').scrollIntoView({block:'start'});
      return;
    }
    if(button.hasAttribute('data-photo-slideshow')){openViewer(trip,null,true);return;}
    if(button.hasAttribute('data-photo-select')){
      if(mutating())return;
      selecting=!selecting;selected.clear();selectionUI();return;
    }
    if(button.hasAttribute('data-photo-select-page')){
      if(mutating()||!selecting)return;
      const checks=[...document.querySelectorAll('.photo-card:not([hidden]) [data-photo-check]')];
      const all=checks.every(c=>selected.has(c.dataset.photoCheck));
      checks.forEach(c=>all?selected.delete(c.dataset.photoCheck):selected.add(c.dataset.photoCheck));
      selectionUI();return;
    }
    if(button.hasAttribute('data-photo-delete-selected')){
      if(mutating()||!selecting)return;
      const targets=deletablePhotos(trip,selected);
      if(!targets.length||!confirm(`Biztosan törlöd a kijelölt ${targets.length} fényképet? A törlés nem vonható vissza.`))return;
      button.disabled=true;
      await runMutation(async()=>{
        let done=0,failed=0;
        const allowed=deletablePhotos(currentTrip(),targets);
        failed=targets.length-allowed.length;
        for(const path of allowed){
          try{await cloud.photoDelete(path,trip.photos.thumbnails);selected.delete(path);done++;}
          catch{failed++;if(!cloud.signedIn)throw new Error('AUTH_REQUIRED');}
        }
        await refresh(true);
        notify(`${done} kép törölve.${failed?' Sikertelen: '+failed+'.':''}`);
      });
      selectionUI();return;
    }
    if(button.dataset.photoOpen){
      const path=button.dataset.photoOpen;
      if(selecting){
        if(mutating()||!deletablePhotos(trip,[path]).length)return;
        if(selected.has(path))selected.delete(path);else selected.add(path);
        selectionUI();return;
      }
      openViewer(trip,path);return;
    }
    if(button.dataset.photoDelete){
      const path=button.dataset.photoDelete;
      if(mutating()||trip?.status!=='active'||!trip.photos?.items.some(p=>p.path===path&&p.canDelete))return;
      if(!confirm('Biztosan törlöd ezt a fényképet?'))return;
      await runMutation(async()=>{await cloud.photoDelete(path,trip.photos.thumbnails);await refresh(true);notify('Fénykép törölve.');});
    }
  });
  document.addEventListener('submit',async event=>{
    if(event.target.id!=='photo-upload')return;
    event.preventDefault();
    const trip=currentTrip(),form=event.target,files=[...form.elements.photos.files];
    if(mutating()||trip?.status!=='active'||!trip.photos)return;
    if(!files.length||files.length>MAX_BATCH){notify('Válassz 1–20 fényképet.');return;}
    const progress=form.querySelector('#photo-progress'),submit=form.querySelector('button');
    submit.disabled=true;
    await runMutation(async()=>{
      let done=0,pending=0;const failures=[];
      for(const file of files){
        progress.textContent=`${done+failures.length+1}/${files.length} – Feldolgozás és feltöltés…`;
        try{
          const blob=await optimizePhoto(file);
          const path=trip.photos.uploadPrefix+'/'+crypto.randomUUID()+'.jpg';
          if(!await uploadPhoto(cloud,path,blob,trip.photos.thumbnails))pending++;
          done++;
        }catch(error){
          const reason=error.status===413?'A kép túllépi a tárhely méretkorlátját.':error.message==='NETWORK'?'Hálózati hiba.':error.status?'A tárhely nem fogadta el a képet.':error.message;
          failures.push(file.name+': '+reason);
          if(!cloud.signedIn)throw new Error('AUTH_REQUIRED');
        }
      }
      if(done)await refresh(true);
      const message=`${done}/${files.length} kép feltöltve.`+(pending?` Pótolható előnézet: ${pending}.`:'');
      if(failures.length){notify(message+' Sikertelen: '+failures.length);alert(message+'\n'+failures.join('\n'));}
      else notify(message);
      form.reset();
    });
    submit.disabled=false;progress.textContent='';
  });
  return {clear,mount};
}
