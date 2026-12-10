import React, { useEffect, useMemo, useState } from 'react';
import { Shield, LayoutDashboard, Building2, Users, FileText, FolderKanban, UserSearch, Archive, Bell, Settings, LogOut, Search, RefreshCw, MapPin, Activity, Plus, X, BarChart3, Database, ChevronDown, Clock3, CheckCircle2, Menu } from 'lucide-react';

import { demoApi } from './demoApi';

// Default: talk to the API on the same origin (Cloudflare Worker, or the Vite dev proxy).
// VITE_API_URL points at a separate backend; VITE_DEMO=true runs entirely in the browser (GitHub Pages).
const API = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const DEMO = import.meta.env.VITE_DEMO === 'true';
const SHOW_HINT = import.meta.env.VITE_SHOW_LOGIN_HINT !== 'false';

export default function App() {
  const [token,setToken] = useState(localStorage.getItem('tn_token') || '');
  const [username,setUsername] = useState('admin');
  const [password,setPassword] = useState('');
  const [error,setError] = useState('');
  const [dash,setDash] = useState(null);
  const [stations,setStations] = useState([]);
  const [districts,setDistricts] = useState([]);
  const [tab,setTab] = useState('Dashboard');
  const [query,setQuery] = useState('');
  const [showAdd,setShowAdd] = useState(false);
  const [form,setForm] = useState({station_code:'',name:'',district_id:'',address:''});
  const [notice,setNotice] = useState('');

  async function api(path, options={}) {
    if(DEMO) return demoApi(path, options);
    const res = await fetch(API+path,{...options,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{ }),...(options.headers||{})}});
    const data = await res.json().catch(()=>({detail:'Unexpected server response'}));
    if(res.status===401 && token) logout();
    if(!res.ok) throw new Error(typeof data.detail==='string' ? data.detail : 'Please check the form fields (code and name need at least 3 characters).');
    return data;
  }
  async function login(e) {
    e.preventDefault(); setError('');
    if(DEMO) { localStorage.setItem('tn_token','demo'); setToken('demo'); return; }
    try {
      const d = await api('/api/auth/login',{method:'POST',body:JSON.stringify({username,password})});
      localStorage.setItem('tn_token',d.access_token); setToken(d.access_token);
    } catch(err) { setError(err.message); }
  }
  async function load() {
    try {
      const [d,s,ds] = await Promise.all([api('/api/dashboard'),api('/api/stations'),api('/api/districts')]);
      setDash(d); setStations(s); setDistricts(ds);
    } catch(err) { setNotice(err.message); }
  }
  useEffect(()=>{if(token) load();},[token]);
  useEffect(()=>{
    if(!token || DEMO) return;
    const base = (API || window.location.origin).replace(/^http/,'ws');
    let ws, timer, ping, closed = false;
    const connect = () => {
      ws = new WebSocket(base+'/ws/dashboard?token='+encodeURIComponent(token));
      ws.onopen = () => { ping = setInterval(()=>{ try{ws.send('ping')}catch{} }, 30000); };
      ws.onmessage = e => { if(e.data !== 'pong') load(); };
      ws.onclose = () => { clearInterval(ping); if(!closed) timer = setTimeout(()=>{ load(); connect(); }, 3000); };
    };
    connect();
    return ()=>{ closed = true; clearTimeout(timer); clearInterval(ping); ws && ws.close(); };
  },[token]);
  async function addStation(e) {
    e.preventDefault();
    try {
      await api('/api/stations',{method:'POST',body:JSON.stringify({...form,district_id:Number(form.district_id)})});
      setShowAdd(false); setForm({station_code:'',name:'',district_id:'',address:''}); setNotice('Demo station added successfully.'); await load();
    } catch(err) { setNotice(err.message); }
  }
  const filtered = useMemo(()=>stations.filter(s=>(s.name+' '+s.station_code+' '+s.district).toLowerCase().includes(query.toLowerCase())),[stations,query]);
  function logout(){localStorage.removeItem('tn_token');setToken('');setDash(null);}
  if(!token) return <div className="login-shell"><form className="login-card" onSubmit={login}><div className="brand-mark"><Shield size={34}/></div><p className="eyebrow">TAMIL NADU • DEMONSTRATION PORTAL</p><h1>State Police Portal</h1><p className="muted">Secure administration sign-in</p>{DEMO ? <><p className="small muted">Browser demo: no password needed. Records you add stay in this browser only.</p><button className="primary full">Enter demo dashboard</button></> : <><label>Username<input value={username} onChange={e=>setUsername(e.target.value)} required/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required/></label>{error&&<div className="error">{error}</div>}<button className="primary full">Sign in</button>{SHOW_HINT&&<p className="small muted">Demo account: admin / DemoAdmin@123</p>}</>}<p className="small warning">Training prototype only. Not an official police system.</p></form></div>;

  const nav = [{n:'Dashboard',i:LayoutDashboard},{n:'Police Stations',i:Building2},{n:'Personnel',i:Users},{n:'FIR Management',i:FileText},{n:'Case Management',i:FolderKanban},{n:'Missing Persons',i:UserSearch},{n:'Document Repository',i:Archive}];
  const districtRows = dash?.stations_by_district || [];
  const ranked = [...districtRows].sort((a,b)=>b.stations-a.stations || a.district.localeCompare(b.district));
  const maxStations = Math.max(1,...districtRows.map(x=>x.stations||0));
  return <div className="app"><aside className="sidebar"><div className="logo"><div className="crest"><Shield/></div><div><b>TAMIL NADU POLICE</b><span>TRUTH ALONE TRIUMPHS</span></div></div><div className="nav-label">MAIN MENU</div>{nav.map(x=><button key={x.n} className={'nav-item '+(tab===x.n?'selected':'')} onClick={()=>setTab(x.n)}><x.i size={18}/><span>{x.n}</span>{['Personnel','FIR Management','Case Management','Missing Persons','Document Repository'].includes(x.n)&&<span className="soon">Soon</span>}</button>)}<div className="sidebar-bottom"><button className="nav-item" onClick={()=>setNotice('Settings are planned for a later phase.')}><Settings size={18}/><span>Settings</span></button><button className="nav-item" onClick={logout}><LogOut size={18}/><span>Logout</span></button></div></aside>
  <main className="main"><header className="topbar"><div className="top-brand"><div className="crumb">STATE POLICE COMMAND & CONTROL</div><h2>{tab==='Dashboard'?'State Police Command & Control Dashboard':tab}</h2><p>Integrated Monitoring · District Directory · Safer Tamil Nadu</p></div><div className="top-actions"><span className="live"><i/> Demo Live</span><div className="top-date">DEMO ENVIRONMENT<br/><b>Training data only</b></div><button className="bell" onClick={()=>setNotice('No live notifications are connected.')}><Bell/><em>0</em></button><div className="avatar">AD</div><span>Admin⌄</span></div></header>
  <div className="content">
  <div className="callout demo-strip">College demonstration. This is not an official Tamil Nadu Police website.</div>
  {notice&&<div className="notice" onClick={()=>setNotice('')}>{notice}<button><X size={14}/></button></div>}
  {tab==='Dashboard'?<>
    <div className="metrics">
      <Metric icon={Building2} label="Districts" value={dash?.districts??'—'} note="Directory coverage"/>
      <Metric icon={Users} label="Police stations" value={dash?.stations_in_database??'—'} note="Active database records"/>
      <Metric icon={Database} label="Demo entries" value={dash?.demo_stations??'—'} note="Fictional training records"/>
      <Metric icon={FileText} label="FIR records" value="Not linked" note="No authorized source connected"/>
      <Metric icon={FolderKanban} label="Active cases" value="Not linked" note="No case database connected"/>
      <Metric icon={UserSearch} label="Missing persons" value="Not linked" note="No authorized source connected"/>
    </div>
    <div className="dashboard-grid">
      <section className="panel crime-panel"><div className="panel-head"><div><h3><BarChart3/> Station records by district</h3><p className="muted">{DEMO?'Counts from demo records in this browser':'Live counts from the application database'}</p></div><span className="tag">DATABASE</span></div><div className="trend-chart">{districtRows.length>0?<><div className="trend-y"><span>{maxStations}</span><span>{maxStations>=3?Math.round(maxStations*.66):''}</span><span>{maxStations>=3?Math.round(maxStations*.33):''}</span><span>0</span></div><svg viewBox="0 0 620 190" role="img" aria-label="Station records by district line chart" preserveAspectRatio="none"><g className="grid-lines"><path d="M0 12H620 M0 66H620 M0 120H620 M0 174H620"/></g><polyline className="trend-area" points={`0,174 ${ranked.slice(0,10).map((x,i)=>`${i* Math.max(1,620/Math.max(1,Math.min(9,districtRows.length-1)))},${174-(x.stations/maxStations)*162}`).join(' ')} 620,174`}/><polyline className="trend-line" points={ranked.slice(0,10).map((x,i)=>`${i*Math.max(1,620/Math.max(1,Math.min(9,districtRows.length-1)))},${174-(x.stations/maxStations)*162}`).join(' ')}/>{ranked.slice(0,10).map((x,i)=><circle key={x.district} className="trend-point" cx={i*Math.max(1,620/Math.max(1,Math.min(9,districtRows.length-1)))} cy={174-(x.stations/maxStations)*162} r="4"/> )}</svg><div className="trend-x">{ranked.slice(0,10).map(x=><span key={x.district}>{x.district}</span>)}</div></>:<p className="empty">District summary will appear when the API is connected.</p>}</div><div className="chart-foot"><span><i className="legend-blue"/> Station records by district</span><span>Top 10 districts</span></div></section>
      <section className="panel district-panel"><div className="panel-head"><div><h3><MapPin/> District overview</h3><p className="muted">Directory coverage</p></div></div><div className="district-visual"><div className="tn-shape"><span>TN</span></div><div className="district-key"><b>{dash?.districts??'—'} districts</b><span><i className="key-dot"/> Included in directory</span><span><i className="key-dot pale"/> Coverage depends on records</span></div></div><div className="callout">This is a directory overview, not a live operational map.</div></section>
      <section className="panel status-panel"><div className="panel-head"><div><h3><Activity/> Data connection</h3><p className="muted">System integration status</p></div></div><div className="donut-wrap"><div className="donut"><div><b>DEMO</b><small>MODE</small></div></div></div><div className="status-legend"><span><i className="legend-blue"/> {DEMO?'Browser storage':'Application database'}</span><b>{dash?'Connected':'Offline'}</b><span><i className="legend-gray"/> Government systems</span><b>Not linked</b></div></section>
      <section className="panel top-districts"><div className="panel-head"><div><h3>District directory summary</h3><p className="muted">Districts with the most station records</p></div><button className="text-action" onClick={()=>setTab('Police Stations')}>View stations →</button></div>{ranked.slice(0,5).map((x,i)=><div className="rank-row" key={x.district}><b>{i+1}</b><span>{x.district}</span><div className="bar-track"><i style={{width:`${Math.max(3,(x.stations/maxStations)*100)}%`}}/></div><strong>{x.stations}</strong></div>)}{!districtRows.length&&<p className="empty">No district data available.</p>}</section>
      <section className="panel activity-panel"><div className="panel-head"><div><h3><Clock3/> System notes</h3><p className="muted">Current project status</p></div></div><div className="activity-row"><span className="activity-icon"><CheckCircle2/></span><div><b>{DEMO?'Browser storage':'Application database'}</b><small>{DEMO?'Demo records saved on this device':'Connected to the demo portal'}</small></div><time>{dash?'Ready':'Offline'}</time></div><div className="activity-row"><span className="activity-icon amber"><Database/></span><div><b>Training records</b><small>Use fictional entries only</small></div><time>Demo</time></div><div className="activity-row"><span className="activity-icon gray"><Shield/></span><div><b>Official police integration</b><small>No government data source connected</small></div><time>Off</time></div></section>
      <section className="panel station-table"><div className="panel-head"><div><h3>Police station directory</h3><p className="muted">Recently available directory records</p></div><button className="text-action" onClick={()=>setTab('Police Stations')}>View all →</button></div><div className="table-wrap"><table><thead><tr><th>Station name</th><th>District</th><th>Code</th><th>Record type</th></tr></thead><tbody>{stations.slice(0,5).map(s=><tr key={s.id}><td>{s.name}</td><td>{s.district}</td><td className="code">{s.station_code}</td><td><span className="tag demo">{s.record_type}</span></td></tr>)}</tbody></table>{!stations.length&&<p className="empty">No station records available.</p>}</div></section>
      <section className="slogan-banner"><div className="slogan-crest"><Shield size={34}/></div><div><b>SAFE TAMIL NADU</b><strong>STRONG TAMIL NADU</strong><small>Connected communities · Safer tomorrow</small></div><div className="slogan-lines"/></section>
    </div>
  </>:<section className="panel"><div className="panel-head"><div><h3>{tab}</h3><p className="muted">Phase 1 includes the station directory. Other modules will be developed in later phases.</p></div></div>{tab==='Police Stations'?<><div className="toolbar"><div className="search"><Search size={16}/><input placeholder="Search station, code or district..." value={query} onChange={e=>setQuery(e.target.value)}/></div><button className="primary" onClick={()=>setShowAdd(true)}><Plus size={16}/> Add demo station</button></div><div className="table-wrap"><table><thead><tr><th>Station code</th><th>Station name</th><th>District</th><th>Address</th><th>Source</th></tr></thead><tbody>{filtered.map(s=><tr key={s.id}><td className="code">{s.station_code}</td><td>{s.name}</td><td>{s.district}</td><td>{s.address||'—'}</td><td><span className="tag demo">{s.record_type}</span></td></tr>)}</tbody></table>{!filtered.length&&<p className="empty">No matching records.</p>}</div></>:<div className="placeholder"><div className="placeholder-icon"><FolderKanban size={28}/></div><h3>Planned for the next development phase</h3><p>This module will be implemented with synthetic demonstration data and appropriate access controls.</p></div>}</section>}
  <footer>TN Smart Police Portal <span>College demonstration • Not an official government system</span></footer>
  </div></main>
  {showAdd&&<div className="modal-backdrop"><form className="modal" onSubmit={addStation}><div className="modal-head"><h3>Add demonstration station</h3><button type="button" className="icon-btn" onClick={()=>setShowAdd(false)}><X/></button></div><p className="small warning">Only enter fictional training records. Do not enter real police station or confidential data.</p><label>Demo station code<input required value={form.station_code} onChange={e=>setForm({...form,station_code:e.target.value})} placeholder="DEMO-XXX-001"/></label><label>Display name<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Example Training Station (DEMO)"/></label><label>District<select required value={form.district_id} onChange={e=>setForm({...form,district_id:e.target.value})}><option value="">Select district</option>{districts.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label><label>Address<input value={form.address} onChange={e=>setForm({...form,address:e.target.value})} placeholder="Fictional training address"/></label><button className="primary full">Save demo station</button></form></div>}
  </div>;
}
function Metric({icon:Icon,label,value,note}){return <div className="metric"><div className="metric-top"><span>{label}</span><Icon size={24}/></div><strong>{typeof value==='number'?value.toLocaleString('en-IN'):value}</strong><small>{note}</small></div>}
