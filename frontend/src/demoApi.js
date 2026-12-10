// In-browser stand-in for the FastAPI backend. Fictional records only.
const DISTRICTS = ["Ariyalur", "Chengalpattu", "Chennai", "Coimbatore", "Cuddalore", "Dharmapuri", "Dindigul", "Erode", "Kallakurichi", "Kancheepuram", "Kanniyakumari", "Karur", "Krishnagiri", "Madurai", "Mayiladuthurai", "Nagapattinam", "Namakkal", "Perambalur", "Pudukkottai", "Ramanathapuram", "Ranipet", "Salem", "Sivaganga", "Tenkasi", "Thanjavur", "Theni", "Thoothukudi", "Tiruchirappalli", "Tirunelveli", "Tirupathur", "Tiruppur", "Tiruvallur", "Tiruvannamalai", "The Nilgiris", "Vellore", "Viluppuram", "Virudhunagar", "Tiruvarur"]
  .sort((a, b) => a.localeCompare(b))
  .map((name, i) => ({ id: i + 1, name }));

const KEY = 'tn_demo_stations';
const idOf = name => DISTRICTS.find(d => d.name === name).id;
const SEED = [['CHN', 'Chennai'], ['CBE', 'Coimbatore'], ['MDU', 'Madurai']].map(([code, district], i) => ({
  id: i + 1, station_code: `DEMO-${code}-001`, name: `${district} Training Station (DEMO)`,
  district, district_id: idOf(district), address: 'Fictional training record', record_type: 'DEMO', active: true
}));

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(saved) ? saved : SEED;
  } catch { return SEED; }
}

export async function demoApi(path, options = {}) {
  const stations = read();
  if (path === '/api/districts') return DISTRICTS;
  if (path === '/api/stations' && options.method === 'POST') {
    const data = JSON.parse(options.body);
    const code = data.station_code.trim();
    const name = data.name.trim();
    const district = DISTRICTS.find(d => d.id === data.district_id);
    if (code.length < 3 || name.length < 3) throw new Error('Code and name need at least 3 characters.');
    if (!district) throw new Error('District not found');
    if (stations.some(s => s.station_code === code)) throw new Error('Station code already exists');
    const station = { id: Date.now(), station_code: code, name, district: district.name,
      district_id: district.id, address: data.address, record_type: 'DEMO', active: true };
    localStorage.setItem(KEY, JSON.stringify([...stations, station]));
    return { id: station.id };
  }
  if (path === '/api/stations')
    return [...stations].sort((a, b) => a.district.localeCompare(b.district) || a.name.localeCompare(b.name));
  if (path === '/api/dashboard') return {
    districts: DISTRICTS.length,
    stations_in_database: stations.length,
    demo_stations: stations.length,
    stations_by_district: DISTRICTS.map(d => ({ district: d.name, stations: stations.filter(s => s.district_id === d.id).length }))
  };
  throw new Error('Unknown request');
}
