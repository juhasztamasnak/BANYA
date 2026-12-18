export const STORAGE_KEY = 'banya.trips.v1';
export const THEMES = ['coast', 'mountains', 'sunset'];
const iso = /^\d{4}-\d{2}-\d{2}$/;
function validDate(value) {
  if (!iso.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
export function normalizeTrip(input) {
  const name = String(input.name ?? '').trim();
  const destination = String(input.destination ?? '').trim();
  const startDate = String(input.startDate ?? '');
  const endDate = String(input.endDate ?? '');
  if (!name || name.length > 80) throw new Error('Adj meg egy 1–80 karakteres nevet.');
  if (destination.length > 100) throw new Error('Az úti cél legfeljebb 100 karakter lehet.');
  if ((startDate && !validDate(startDate)) || (endDate && !validDate(endDate))) throw new Error('Adj meg érvényes dátumot.');
  if (endDate && !startDate) throw new Error('A hazautazáshoz add meg az érkezés dátumát is.');
  if (startDate && endDate && startDate > endDate) throw new Error('A hazautazás nem lehet korábban, mint az érkezés.');
  return { name, destination, startDate, endDate };
}
export function createTrip(input, id = globalThis.crypto.randomUUID(), createdAt = new Date().toISOString()) {
  const data = normalizeTrip(input);
  const theme = THEMES[Array.from(id).reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % THEMES.length];
  return { ...data, id, createdAt, theme, status: 'active', demo: false };
}
export function listTrips(trips, filter = 'active') {
  return trips.filter(trip => filter === 'all' || trip.status === filter)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
export function editTrip(trips, id, input) {
  const data = normalizeTrip(input);
  if (!trips.some(trip => trip.id === id)) throw new Error('A nyaralás nem található.');
  return trips.map(trip => trip.id === id ? { ...trip, ...data } : trip);
}
export function setTripStatus(trips, id, status) {
  if (!['active', 'past'].includes(status)) throw new Error('Érvénytelen állapot.');
  return trips.map(trip => trip.id === id ? { ...trip, status } : trip);
}
export function dateLabel(trip) {
  if (!trip.startDate) return 'Időpont egyeztetés alatt';
  const format = date => new Intl.DateTimeFormat('hu-HU', {year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC'}).format(new Date(date + 'T00:00:00Z'));
  return trip.endDate && trip.endDate !== trip.startDate
    ? format(trip.startDate) + ' – ' + format(trip.endDate)
    : format(trip.startDate);
}
export const DEMO_TRIPS = [
  {id:'demo-coast', name:'Balatoni hétvége', destination:'Balaton, Magyarország', startDate:'2027-06-11', endDate:'2027-06-13', createdAt:'2026-12-02T10:00:00Z', theme:'coast', status:'active', demo:true},
  {id:'demo-hike', name:'Túra a hegyekben', destination:'Szlovénia', startDate:'', endDate:'', createdAt:'2026-12-01T10:00:00Z', theme:'mountains', status:'active', demo:true},
  {id:'demo-city', name:'Őszi városnézés', destination:'Bécs, Ausztria', startDate:'2026-10-16', endDate:'2026-10-18', createdAt:'2026-10-01T10:00:00Z', theme:'sunset', status:'past', demo:true}
];
export function loadTrips(storage) {
  const stored = storage.getItem(STORAGE_KEY);
  if (stored === null) return DEMO_TRIPS.map(trip => ({...trip}));
  const parsed = JSON.parse(stored);
  if (!Array.isArray(parsed)) throw new Error('Érvénytelen helyi adat.');
  const ids = new Set();
  for (const trip of parsed) {
    normalizeTrip(trip);
    if (typeof trip.id !== 'string' || ids.has(trip.id) || typeof trip.createdAt !== 'string' ||
        !THEMES.includes(trip.theme) || !['active','past'].includes(trip.status)) throw new Error('Érvénytelen helyi adat.');
    ids.add(trip.id);
  }
  return parsed;
}
export function saveTrips(storage, trips) {
  storage.setItem(STORAGE_KEY, JSON.stringify(trips));
}
