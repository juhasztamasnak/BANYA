import test from 'node:test';
import assert from 'node:assert/strict';
import {costParts,safeUrl,renderStays,selectedStay,parseStayImages,stayImages,galleryIndex,renderStayCarousel,moveStayGallery} from '../stays.js';
const p={id:'a',name:'<Test>',price:240000,currency:'HUF',capacity:2,votes:[{name:'Member',self:true,vote:'yes'}]};
const trip={status:'active',role:'owner',startDate:'2027-06-01',endDate:'2027-06-05',members:[{}, {}, {}],stays:{proposals:[p],members:[],final:null}};
test('total cost estimates distinguish nights from travel days',()=>{
 assert.deepEqual(costParts(trip,p),{people:3,nights:4,price:240000,perPerson:80000,perNight:60000,perPersonNight:20000});
 assert.equal(costParts({...trip,startDate:''},p).perNight,null);
 assert.equal(costParts(trip,{price:null}).perPerson,null);
 assert.equal(costParts({...trip,schedule:{final:{},attendance:[{answer:'no'},{answer:'yes'},{answer:null}]}},p).people,2);
});
test('links reject executable schemes and credentials',()=>{
 assert.equal(safeUrl('javascript:alert(1)'),'');
 assert.equal(safeUrl('https://user:pass@example.com'),'');
 assert.equal(safeUrl('http://example.com',true),'');
 assert.equal(safeUrl('https://example.com'),'https://example.com/');
});
test('proposal UI escapes text and selects the current vote',()=>{
 const html=renderStays(trip);
 assert.ok(html.includes('&lt;Test&gt;'));
 assert.ok(html.includes('aria-pressed="true" data-stay-action="vote"'));
 assert.ok(html.includes('Legnépszerűbb'));
 assert.ok(html.includes('data-stay-dialog="edit" data-proposal="a"'));
 assert.ok(!renderStays({...trip,status:'past'}).includes('data-stay-dialog="edit"'));
 assert.ok(html.includes('férőhely nem elegendő'));
 assert.ok(!renderStays({...trip,status:'past'}).includes('data-stay-action='));
});
test('selected stay closes voting but allows booking and owner reopen',()=>{
 const t={...trip,stays:{...trip.stays,final:{proposalId:'a',status:'booked'}}};
 assert.equal(selectedStay(t),p);
 assert.ok(renderStays(t).includes('Lefoglalva'));
 assert.ok(!renderStays(t).includes('data-stay-action="vote"'));
 assert.ok(!renderStays(t).includes('data-stay-dialog="edit"'));
 assert.ok(renderStays(t).includes('data-stay-action="reopen"'));
 assert.ok(!renderStays({...t,role:'member'}).includes('data-stay-action="reopen"'));
});

test('multiple pictures preserve order, reject unsafe links and retain legacy photos',()=>{
 const urls=['https://example.com/a.jpg','https://example.com/b.jpg'];
 assert.deepEqual(parseStayImages(urls.join('\n')),urls);
 assert.deepEqual(parseStayImages(urls.concat(urls[0]).join('\n')),urls);
 assert.throws(()=>parseStayImages('javascript:alert(1)'));
 assert.throws(()=>parseStayImages(Array.from({length:7},(_,i)=>'https://example.com/'+i).join('\n')));
 assert.deepEqual(stayImages({imageUrl:urls[0]}),[urls[0]]);
 assert.deepEqual(stayImages({imageUrls:urls}),urls);
 const html=renderStays({...trip,stays:{...trip.stays,proposals:[{...p,imageUrls:urls}]}});
 assert.ok(html.includes('stay-carousel'));
 assert.ok(html.includes(urls[0])&&html.includes(urls[1]));
});

test('carousel displays one image and wraps with local navigation',()=>{
 const urls=['https://example.com/a.jpg','https://example.com/b.jpg','https://example.com/c.jpg'];
 const html=renderStayCarousel(urls,'a',1);
 assert.ok(html.includes('data-index="1"'));
 assert.ok(html.includes('2 / 3'));
 assert.equal((html.match(/referrerpolicy="no-referrer" hidden/g)||[]).length,2);
 assert.ok(html.includes('data-gallery-step="-1"')&&html.includes('data-gallery-step="1"'));
 assert.ok(!renderStayCarousel(urls.slice(0,1),'a').includes('data-gallery-step'));
 assert.equal(galleryIndex(0,-1,3),2);
 assert.equal(galleryIndex(2,1,3),0);
 const slides=[{hidden:false},{hidden:true},{hidden:true}], count={textContent:'1 / 3'};
 const gallery={dataset:{index:'0'},querySelectorAll:()=>slides,querySelector:()=>count};
 moveStayGallery(gallery,-1);
 assert.deepEqual(slides.map(s=>s.hidden),[true,true,false]);
 assert.equal(count.textContent,'3 / 3');
 moveStayGallery(gallery,1);
 assert.deepEqual(slides.map(s=>s.hidden),[false,true,true]);
});

test('only owner can delete a stay while voting is open',()=>{
 assert.ok(renderStays(trip).includes('data-stay-action="delete"'));
 assert.ok(!renderStays({...trip,role:'member'}).includes('data-stay-action="delete"'));
 assert.ok(!renderStays({...trip,status:'past'}).includes('data-stay-action="delete"'));
 const final={...trip,stays:{...trip.stays,final:{proposalId:'a',status:'booked'}}};
 assert.ok(!renderStays(final).includes('data-stay-action="delete"'));
});
