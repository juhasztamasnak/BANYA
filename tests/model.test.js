import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTrip, createTrip, editTrip, setTripStatus, listTrips, loadTrips, saveTrips, dateLabel, STORAGE_KEY } from '../model.js';

const newTrip = () => createTrip({name:'  Hétvége  '},'test','2027-01-01T10:00:00Z');
const storage = () => { const map = new Map(); return {getItem: key => map.get(key) ?? null,setItem:(key,value) => map.set(key,value)}; };
test('név kötelező és levágja a szóközöket', () => {
  assert.throws(() => normalizeTrip({name:'   '}));
  assert.equal(newTrip().name,'Hétvége');
});
test('név és úti cél méretkorlátja', () => {
  assert.throws(() => normalizeTrip({name:'a'.repeat(81)}));
  assert.throws(() => normalizeTrip({name:'A',destination:'b'.repeat(101)}));
});
test('opcionális dátumok', () => {
  assert.equal(dateLabel(newTrip()),'Időpont egyeztetés alatt');
  assert.equal(normalizeTrip({name:'A',startDate:'2027-03-01'}).endDate,'');
});
test('hibás dátum, fordított időszak, hiányzó kezdőnap elutasítása', () => {
  assert.throws(() => normalizeTrip({name:'A',startDate:'2027-02-30'}));
  assert.throws(() => normalizeTrip({name:'A',startDate:'2027-03-02',endDate:'2027-03-01'}));
  assert.throws(() => normalizeTrip({name:'A',endDate:'2027-03-01'}));
});
test('létrehozás aktív és nem minta', () => {
  assert.equal(newTrip().status,'active');
  assert.equal(newTrip().demo,false);
});
test('szerkesztés megőrzi az azonosítót és az eredeti létrehozási időt', () => {
  const trip = newTrip();
  const [edited] = editTrip([trip],trip.id,{name:'Új',destination:'Vác'});
  assert.equal(edited.id,trip.id);
  assert.equal(edited.createdAt,trip.createdAt);
  assert.equal(edited.name,'Új');
  assert.equal(edited.destination,'Vác');
});
test('lezárás, szűrés és újranyitás', () => {
  const trip = newTrip();
  let trips = setTripStatus([trip],trip.id,'past');
  assert.equal(listTrips(trips,'active').length,0);
  assert.equal(listTrips(trips,'past').length,1);
  trips = setTripStatus(trips,trip.id,'active');
  assert.equal(listTrips(trips,'active').length,1);
});
test('összes út időben csökkenően', () => {
  const trip = newTrip();
  const old = {...trip,id:'old',createdAt:'2026-01-01',status:'past'};
  assert.deepEqual(listTrips([old,trip],'all').map(t=>t.id),['test','old']);
});
test('első megnyitás: három mintaút', () => {
  const trips = loadTrips(storage());
  assert.equal(trips.length,3);
  assert.ok(trips.every(trip=>trip.demo));
  assert.equal(listTrips(trips,'active').length,2);
});
test('mentés, újratöltés és üres lista', () => {
  const store = storage();
  const trips = [newTrip()];
  saveTrips(store,trips);
  assert.deepEqual(loadTrips(store),trips);
  saveTrips(store,[]);
  assert.deepEqual(loadTrips(store),[]);
});
test('sérült helyi adat nem íródik felül', () => {
  const store = storage();
  store.setItem(STORAGE_KEY,'{broken');
  assert.throws(()=>loadTrips(store));
  assert.equal(store.getItem(STORAGE_KEY),'{broken');
});
