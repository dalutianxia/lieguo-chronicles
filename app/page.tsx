"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Globe2, Flag, Map, Landmark, Users, Coins, Shield, Handshake, ScrollText, Settings, Plus, Search, Download, Upload, Eye, Trash2, Save, X, Menu, Building2, MapPin } from "lucide-react";
import ChatWidget from "./ChatWidget";
import CountryPanels from "./CountryPanels";
import DiplomacyPanel from "./DiplomacyPanel";
import MilitaryPanel from "./MilitaryPanel";
import CitiesPanel from "./CitiesPanel";
import AdminDivisionsPanel from "./AdminDivisionsPanel";
import ShowMore from "./ShowMore";

type Country = {
  id: string; name: string; capital: string | null; government: string | null; leader: string | null;
  population: number; area: number; gdp: number; treasury: number; income: number; expense: number;
  language: string | null; flag_url: string | null; description: string | null; created_at?: string;
  power_score: number; tech_level: number; fortification: number;
  population_growth_rate: number; urbanization_rate: number; education_level: number;
};
type EventRow = { id: string; event_date: string | null; title: string; body: string | null; country_id: string | null; country_name?: string };
type Territory = { id: string; country_id: string; points: [number, number][]; color?: string | null; countries?: { name?: string } | null };

const blank = {
  name: "", capital: "", government: "", leader: "", population: 0, area: 0, gdp: 0,
  treasury: 0, income: 0, expense: 0, language: "", description: "", flag_url: "",
  power_score: 0, tech_level: 1, population_growth_rate: 0, urbanization_rate: 0, education_level: 0
};

const nav = [
  ["overview", "世界总览", Globe2], ["countries", "国家管理", Flag], ["panels", "国家面板", Building2],
  ["map", "世界地图", Map], ["cities", "城市系统", MapPin], ["divisions", "郡县行政区划", Landmark],
  ["economy", "财政经济", Coins], ["society", "人口社会", Users], ["military", "军事国防", Shield],
  ["diplomacy", "外交中心", Handshake], ["history", "历史档案", ScrollText], ["settings", "系统设置", Settings]
] as const;

export default function Home() {
  const [page, setPage] = useState("overview");
  const [countries, setCountries] = useState<Country[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [selected, setSelected] = useState<Country | null>(null);
  const [form, setForm] = useState<any>(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [historyQuery, setHistoryQuery] = useState("");
  const [notice, setNotice] = useState("正在连接数据库…");
  const [isAdmin, setIsAdmin] = useState(false);
  const [sessionEmail, setSessionEmail] = useState("");
  const [showLogin, setShowLogin] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [mapImage, setMapImage] = useState("");
  const [territories, setTerritories] = useState<Territory[]>([]);
  const [mapCountry, setMapCountry] = useState("");
  const [drawMode, setDrawMode] = useState(false);
  const [draft, setDraft] = useState<[number, number][]>([]);
  const [mapColor, setMapColor] = useState("#c7a45c");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [panMode, setPanMode] = useState(false);
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const [eventForm, setEventForm] = useState({ event_date: "", title: "", body: "", country_id: "" });
  const [historyFilter, setHistoryFilter] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const [worldDefense, setWorldDefense] = useState({ personnel: 0, equipment: 0, forces: 0 });
  const [worldDiplomacy, setWorldDiplomacy] = useState({ total: 0, friendly: 0, hostile: 0, cities: 0, agreements: 0, conflicts: 0 });

  async function load() {
    const { data: auth } = await supabase.auth.getSession();
    const user = auth.session?.user;
    setSessionEmail(user?.email || "");
    let admin = false;
    if (user) {
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
      admin = profile?.role === "admin";
      setIsAdmin(admin);
    } else {
      setIsAdmin(false);
    }

    const c = await supabase.from("countries").select("*").order("name");
    if (c.error) { setNotice("数据库尚未配置或连接失败：" + c.error.message); return; }
    setCountries(c.data || []);

    const e = await supabase.from("history_events").select("*, countries(name)").order("created_at", { ascending: false });
    if (!e.error) setEvents((e.data || []).map((x: any) => ({ ...x, country_name: x.countries?.name || "大陆整体" })));

    const m = await supabase.from("world_settings").select("*").eq("key", "main_map").maybeSingle();
    if (m.data?.value?.url) setMapImage(m.data.value.url);

    const t = await supabase.from("territories").select("*, countries(name)");
    if (!t.error) setTerritories(t.data || []);

    if (admin) {
      const [mf, me] = await Promise.all([
        supabase.from("military_forces").select("personnel"),
        supabase.from("military_equipment").select("quantity")
      ]);
      if (!mf.error && mf.data) {
        setWorldDefense(prev => ({
          ...prev,
          personnel: mf.data.reduce((a: any, x: any) => a + Number(x.personnel || 0), 0),
          forces: mf.data.length
        }));
      }
      if (!me.error && me.data) {
        setWorldDefense(prev => ({
          ...prev,
          equipment: me.data.reduce((a: any, x: any) => a + Number(x.quantity || 0), 0)
        }));
      }
    } else {
      setWorldDefense({ personnel: 0, equipment: 0, forces: 0 });
    }

    const [dr, ct, ag, mc] = await Promise.all([
      supabase.from("diplomatic_relations").select("relation_type, military_status"),
      supabase.from("cities").select("id", { count: "exact", head: true }),
      supabase.from("diplomatic_agreements").select("id", { count: "exact", head: true }),
      supabase.from("military_conflicts").select("id", { count: "exact", head: true })
    ]);

    if (!dr.error && dr.data) {
      setWorldDiplomacy({
        total: dr.data.length,
        friendly: dr.data.filter((x: any) => ["盟友", "友好"].includes(x.relation_type) || ["军事同盟", "共同防御"].includes(x.military_status)).length,
        hostile: dr.data.filter((x: any) => ["敌对", "紧张", "交战"].includes(x.relation_type) || ["军事冲突", "边境对峙"].includes(x.military_status)).length,
        cities: ct.count || 0,
        agreements: ag.count || 0,
        conflicts: mc.count || 0
      });
    }

    setNotice(user ? (admin ? "管理员工作区" : "访客浏览模式") : "访客浏览模式");
  }

  useEffect(() => {
    load();
    const { data } = supabase.auth.onAuthStateChange(() => { setTimeout(load, 0); });
    return () => data.subscription.unsubscribe();
  }, []);

  const rankedCountries = useMemo(() => {
    const arr = [...countries];
    arr.sort((a, b) => Number(b.power_score || 0) - Number(a.power_score || 0) || Number(b.gdp || 0) - Number(a.gdp || 0));
    return arr.map((c, i) => ({ ...c, rank: i + 1 }));
  }, [countries]);

  const totals = useMemo(() => ({
    population: countries.reduce((a, c) => a + Number(c.population || 0), 0),
    gdp: countries.reduce((a, c) => a + Number(c.gdp || 0), 0),
    treasury: countries.reduce((a, c) => a + Number(c.treasury || 0), 0),
    avgGrowth: countries.length ? countries.reduce((a, c) => a + Number(c.population_growth_rate || 0), 0) / countries.length : 0,
    avgUrban: countries.length ? countries.reduce((a, c) => a + Number(c.urbanization_rate || 0), 0) / countries.length : 0,
    avgEdu: countries.length ? countries.reduce((a, c) => a + Number(c.education_level || 0), 0) / countries.length : 0
  }), [countries]);

  const filtered = countries.filter(c => (c.name + " " + (c.capital || "")).toLowerCase().includes(query.toLowerCase()));
  const money = (n: number) => Number(n || 0).toLocaleString("zh-CN");
  const refPower = (c: any) => Math.round(Number(c.tech_level || 1) * 10 + Number(c.population || 0) / 1000000 + Number(c.gdp || 0) / 1000000);

  function editCountry(c?: Country) {
    if (!isAdmin) { setNotice("只有管理员可以编辑国家资料"); return; }
    setSelected(c || null);
    setForm(c ? { ...c } : blank);
    setEditing(c?.id || null);
    setPage("countries");
  }

  async function saveCountry(e: any) {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    const payload = {
      ...form,
      population: Number(form.population || 0),
      area: Number(form.area || 0),
      gdp: Number(form.gdp || 0),
      treasury: Number(form.treasury || 0),
      income: Number(form.income || 0),
      expense: Number(form.expense || 0),
      power_score: Number(form.power_score || 0),
      tech_level: Math.max(1, Math.min(10, Number(form.tech_level || 1))),
      population_growth_rate: Number(form.population_growth_rate || 0),
      urbanization_rate: Number(form.urbanization_rate || 0),
      education_level: Number(form.education_level || 0)
    };
    delete payload.id; delete payload.created_at;
    const res = editing
      ? await supabase.from("countries").update(payload).eq("id", editing)
      : await supabase.from("countries").insert(payload);
    setSaving(false);
    if (res.error) { setNotice("保存失败：" + res.error.message); return; }
    setNotice("国家资料已保存");
    setForm(blank); setEditing(null); setSelected(null);
    await load();
  }

  async function deleteCountry(id: string) {
    if (!isAdmin || !confirm("确定删除这个国家及其关联资料吗？")) return;
    const r = await supabase.from("countries").delete().eq("id", id);
    if (r.error) setNotice(r.error.message);
    else { setNotice("国家已删除"); await load(); }
  }

  async function login(e: any) {
    e.preventDefault();
    try {
      const r = await supabase.auth.signInWithPassword({ email, password });
      if (r.error) { alert("登录失败：" + r.error.message); setNotice("登录失败：" + r.error.message); }
      else { setShowLogin(false); setPassword(""); await load(); }
    } catch (err: any) {
      alert("登录异常：" + (err?.message || String(err)));
    }
  }

  async function logout() { await supabase.auth.signOut(); await load(); }

  async function uploadAsset(file: File, bucket: string) {
    const ext = file.name.split(".").pop() || "bin";
    const path = `${crypto.randomUUID()}.${ext}`;
    const r = await supabase.storage.from(bucket).upload(path, file, { upsert: true });
    if (r.error) throw r.error;
    const { data } = supabase.storage.from(bucket).getPublicUrl(path);
    return data.publicUrl;
  }

  async function uploadMap(file: File) {
    try {
      const url = await uploadAsset(file, "world-assets");
      const r = await supabase.from("world_settings").upsert({ key: "main_map", value: { url } }, { onConflict: "key" });
      if (r.error) throw r.error;
      setMapImage(url); setNotice("地图底图已上传");
    } catch (e: any) { setNotice("地图上传失败：" + e.message); }
  }

  async function uploadFlag(file: File) {
    try {
      const url = await uploadAsset(file, "world-assets");
      setForm((f: any) => ({ ...f, flag_url: url }));
    } catch (e: any) { setNotice("国旗上传失败：" + e.message); }
  }

  async function addEvent(e: any) {
    e.preventDefault();
    if (!isAdmin) return;
    const r = await supabase.from("history_events").insert(eventForm);
    if (r.error) setNotice(r.error.message);
    else { setEventForm({ event_date: "", title: "", body: "", country_id: "" }); await load(); setNotice("历史事件已记录"); }
  }

  async function saveTerritory() {
    if (!isAdmin || draft.length < 3 || !mapCountry) { setNotice("请选择国家并至少绘制三个顶点"); return; }
    let r = await supabase.from("territories").insert({ country_id: mapCountry, points: draft, color: mapColor });
    if (r.error && r.error.message.toLowerCase().includes("color")) {
      r = await supabase.from("territories").insert({ country_id: mapCountry, points: draft });
    }
    if (r.error) setNotice(r.error.message);
    else { setDraft([]); setDrawMode(false); await load(); setNotice("国家区域已保存"); }
  }

  async function deleteTerritory(id: string) {
    if (!isAdmin || !confirm("确定删除这块国家区域吗？")) return;
    const r = await supabase.from("territories").delete().eq("id", id);
    if (r.error) setNotice(r.error.message);
    else { await load(); setNotice("国家区域已删除"); }
  }

  async function exportBackup() {
    const pwd = window.prompt("请输入备份密码：");
    if (pwd === null) return;
    if (pwd !== "Lieguo3039") { alert("密码错误，无法导出备份"); return; }
    try {
      const [c, e, t, m, p, f, q, b, d, wp, ct, ag, mc] = await Promise.all([
        supabase.from("countries").select("*"),
        supabase.from("history_events").select("*"),
        supabase.from("territories").select("*"),
        supabase.from("world_settings").select("*"),
        supabase.from("country_policies").select("*"),
        supabase.from("military_forces").select("*"),
        supabase.from("military_equipment").select("*"),
        supabase.from("military_budgets").select("*"),
        supabase.from("diplomatic_relations").select("*"),
        supabase.from("country_internal_data").select("*"),
        supabase.from("cities").select("*"),
        supabase.from("diplomatic_agreements").select("*"),
        supabase.from("military_conflicts").select("*")
      ]);
      const backup = {
        exported_at: new Date().toISOString(),
        countries: c.data || [],
        history_events: e.data || [],
        territories: t.data || [],
        world_settings: m.data || [],
        country_policies: p.data || [],
        military_forces: f.data || [],
        military_equipment: q.data || [],
        military_budgets: b.data || [],
        diplomatic_relations: d.data || [],
        country_internal_data: wp.data || [],
        cities: ct.data || [],
        diplomatic_agreements: ag.data || [],
        military_conflicts: mc.data || []
      };

      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "lieguo-backup.json";
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1500);
      setNotice("全部业务数据备份已开始下载；若手机没提示，请到“文件→下载”查看");
    } catch (err: any) {
      alert("导出失败：" + (err?.message || String(err)));
    }
  }

  function changeZoom(delta: number) {
    const nz = Math.max(1, Math.min(4, +(zoom + delta).toFixed(1)));
    setZoom(nz);
    setPan(p => ({
      x: Math.min(Math.max(0, p.x), 1000 - 1000 / nz),
      y: Math.min(Math.max(0, p.y), 600 - 600 / nz)
    }));
  }

  function toSvgPoint(e: React.PointerEvent<SVGSVGElement>): [number, number] | null {
    const svg = e.currentTarget;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const p = pt.matrixTransform(ctm.inverse());
    return [Math.round(p.x), Math.round(p.y)];
  }

  function handleMapDown(e: React.PointerEvent<SVGSVGElement>) {
    if (panMode) {
      dragRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (!drawMode || !isAdmin) return;
    const p = toSvgPoint(e);
    if (p) setDraft(prev => [...prev, p]);
  }

  function handleMapMove(e: React.PointerEvent<SVGSVGElement>) {
    if (panMode && dragRef.current) {
      const dx = e.clientX - dragRef.current.x;
      const dy = e.clientY - dragRef.current.y;
      const viewW = 1000 / zoom, viewH = 600 / zoom;
      const scaleX = viewW / e.currentTarget.clientWidth;
      const scaleY = viewH / e.currentTarget.clientHeight;
      setPan({
        x: Math.min(Math.max(0, dragRef.current.panX - dx * scaleX), 1000 - viewW),
        y: Math.min(Math.max(0, dragRef.current.panY - dy * scaleY), 600 - viewH)
      });
    }
  }

  function handleMapUp() { dragRef.current = null; }

  const title = nav.find(x => x[0] === page)?.[1] || "世界总览";
  const filteredEvents = events.filter(e => {
    const hitCountry = !historyFilter || (historyFilter === "global" ? !e.country_id : e.country_id === historyFilter);
    const q = historyQuery.trim().toLowerCase();
    const hitQuery = !q || (e.title + " " + (e.body || "") + " " + (e.country_name || "")).toLowerCase().includes(q);
    return hitCountry && hitQuery;
  });

  return <div className="shell">
    <header className="top">
      <button className="iconbtn mobile" onClick={() => setMobileNav(!mobileNav)}><Menu /></button>
      <div className="brand"><div className="seal">列</div><div><b>列国纪事</b><small>THE CHRONICLES OF NATIONS</small></div></div>
      <div className="topright">
        <span className="status">{notice}</span>
        {isAdmin ? <>
          <span className="role admin">管理员</span>
          <button className="ghost" onClick={logout}>退出</button>
        </> : <>
          <span className="role">访客</span>
          <button className="gold" onClick={() => setShowLogin(true)}>管理员登录</button>
        </>}
      </div>
    </header>

    <div className="layout">
      <aside className={mobileNav ? "open" : ""}>
        <div className="navlabel">世界管理</div>
        {nav.filter(([id]) => id !== "history" || isAdmin).map(([id, label, Icon]) => (
          <button key={id} className={page === id ? "navitem active" : "navitem"} onClick={() => { setPage(id); setMobileNav(false); }}>
            <Icon size={17} />{label}
          </button>
        ))}
        <div className="sidefoot">FAN CONTINENT<br />MANAGEMENT SYSTEM<br /><span>VERSION 1.0</span></div>
      </aside>

      <main>
        <div className="pagehead">
          <div>
            <div className="eyebrow">粉丝大陆 · 管理与档案</div>
            <h1>{title}</h1>
            <p>统一管理国家资料、地图、制度与世界历史。</p>
          </div>
          {page === "countries" && isAdmin && <button className="gold" onClick={() => editCountry()}><Plus size={16} /> 新建国家</button>}
        </div>

        {page === "overview" && <>
          <div className="stats">
            <Stat label="国家总数" value={money(countries.length)} note="已建立国家档案" icon={<Flag />} />
            <Stat label="大陆总人口" value={money(totals.population)} note="手动录入数据汇总" icon={<Users />} />
            <Stat label="GDP 总和" value={money(totals.gdp)} note="以各国档案为准" icon={<Coins />} />
            <Stat label="历史事件" value={money(events.length)} note="已记录事件" icon={<ScrollText />} />
          </div>

          <div className="panel" style={{ marginBottom: 16 }}>
            <div className="panelhead"><h2>世界国防与外交概览</h2><button className="textbtn" onClick={() => setPage("military")}>国防档案 →</button></div>
            <div className="stats compact" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", marginBottom: 0 }}>
              {isAdmin && <>
                <Stat label="军队总兵力" value={money(worldDefense.personnel)} note={`共 ${worldDefense.forces} 支军队记录`} icon={<Shield />} />
                <Stat label="装备总数" value={money(worldDefense.equipment)} note="各国装备档案合计" icon={<Shield />} />
              </>}
              <Stat label="外交关系" value={money(worldDiplomacy.total)} note="已记录双边关系" icon={<Handshake />} />
              <Stat label="城市总数" value={money(worldDiplomacy.cities)} note="全国城市档案" icon={<MapPin />} />
              <Stat label="条约/组织" value={money(worldDiplomacy.agreements)} note="已签署或加入" icon={<ScrollText />} />
              <Stat label="军事冲突" value={money(worldDiplomacy.conflicts)} note="已记录冲突" icon={<Shield />} />
              <Stat label="盟友 / 友好" value={money(worldDiplomacy.friendly)} note={`敌对/冲突 ${worldDiplomacy.hostile}`} icon={<Handshake />} />
            </div>
            {!isAdmin && <p className="hint" style={{ margin: "10px 0 0" }}>军队总兵力与装备总数仅管理员可见；各国军力由本国领导人从“国家面板”输入通行码查看。</p>}
          </div>

          <div className="columns">
            <div className="panel">
              <div className="panelhead"><h2>国家名录</h2><button className="textbtn" onClick={() => setPage("countries")}>查看全部 →</button></div>
              <CountryTable rows={rankedCountries} onSelect={c => { setSelected(c); setPage("countries"); }} money={money} />
            </div>
            <div className="panel">
              <div className="panelhead"><h2>领导人列表</h2><button className="textbtn" onClick={() => setPage("countries")}>国家管理 →</button></div>
              <ShowMore items={rankedCountries} limit={6} render={(c: any) => (
                <div className="listrow" key={c.id}>
                  <span><b>{c.leader || "未设"}</b> · {c.name}</span>
                  <span className="hint">第 {c.rank} 名</span>
                </div>
              )} />
            </div>
          </div>

          <div className="panel map-preview">
            <div className="panelhead"><h2>大陆地图</h2><button className="textbtn" onClick={() => setPage("map")}>打开地图工作台 →</button></div>
            {mapImage ? <img src={mapImage} alt="大陆地图" /> : (
              <div className="mapplaceholder"><Globe2 size={42} /><b>尚未上传大陆地图</b><span>管理员可在地图工作台上传底图并绘制国家区域</span></div>
            )}
          </div>
        </>}

        {page === "panels" && <CountryPanels countries={countries} isAdmin={isAdmin} onReload={load} />}
        {page === "cities" && <CitiesPanel countries={countries} isAdmin={isAdmin} onReload={load} />}
        {page === "divisions" && <AdminDivisionsPanel countries={countries} isAdmin={isAdmin} onReload={load} />}

        {page === "countries" && <div className="columns countrylayout">
          <div className="panel">
            <div className="panelhead">
              <h2>国家档案库 <span className="count">{countries.length}</span></h2>
              <div className="search"><Search size={15} /><input placeholder="搜索国家或首都" value={query} onChange={e => setQuery(e.target.value)} /></div>
            </div>
            <CountryTable rows={filtered} onSelect={c => { setSelected(c); setForm({ ...c }); setEditing(isAdmin ? c.id : null); if (!isAdmin) setNotice("访客只读模式：管理员登录后可编辑国家资料"); }} money={money} />
            {!filtered.length && <Empty text="没有找到国家档案" />}
          </div>
          <div className="panel formpanel">
            <div className="panelhead">
              <h2>{editing ? "编辑国家资料" : "国家详细资料"}</h2>
              {editing && <button className="textbtn" onClick={() => { setEditing(null); setSelected(null); setForm(blank); }}><X size={15} /></button>}
            </div>
            {editing || isAdmin ? <form onSubmit={saveCountry}>
              <div className="flagrow">
                {form.flag_url ? <img src={form.flag_url} /> : <div className="flagempty"><Flag /></div>}
                <div>
                  <b>{form.name || "新国家"}</b>
                  <small>国家档案资料 · 实力参考分 {refPower(form)}</small>
                  <label className="uploadlink">上传国旗<input type="file" accept="image/*" onChange={e => e.target.files?.[0] && uploadFlag(e.target.files[0])} /></label>
                </div>
              </div>
              <Field label="国家名称 *"><input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></Field>
              <div className="formgrid">
                <Field label="首都"><input value={form.capital || ""} onChange={e => setForm({ ...form, capital: e.target.value })} /></Field>
                <Field label="政体"><input value={form.government || ""} onChange={e => setForm({ ...form, government: e.target.value })} /></Field>
                <Field label="国家元首"><input value={form.leader || ""} onChange={e => setForm({ ...form, leader: e.target.value })} /></Field>
                <Field label="官方语言"><input value={form.language || ""} onChange={e => setForm({ ...form, language: e.target.value })} /></Field>
                {[["population", "人口"], ["area", "国土面积（km²）"], ["gdp", "GDP"], ["treasury", "国库余额"], ["income", "年度财政收入"], ["expense", "年度财政支出"], ["power_score", "综合实力分"], ["tech_level", "科技等级 (1-10)"], ["population_growth_rate", "人口增长率 (%)"], ["urbanization_rate", "城市化率 (%)"], ["education_level", "教育水平 (0-100)"]].map(([k, l]) => (
                  <Field label={l} key={k}><input type="number" value={form[k] ?? 0} onChange={e => setForm({ ...form, [k]: e.target.value })} /></Field>
                ))}
              </div>
              <Field label="国家简介"><textarea rows={4} value={form.description || ""} onChange={e => setForm({ ...form, description: e.target.value })} /></Field>
              {isAdmin && <div className="actions">
                <button className="gold" disabled={saving}><Save size={15} />{saving ? "保存中…" : "保存国家资料"}</button>
                {editing && <button type="button" className="danger" onClick={() => deleteCountry(editing)}><Trash2 size={15} />删除</button>}
              </div>}
            </form> : <Empty text="选择一个国家查看详情，管理员登录后可编辑资料" />}
          </div>
        </div>}

        {page === "map" && <>
          <div className="panel maptools">
            <div className="panelhead">
              <h2>世界地图工作台</h2>
              <span className="hint">底图上传 · 国家区域绘制 · 支持缩放、拖动、撤销与颜色</span>
            </div>
            {isAdmin && <div className="toolbar">
              <label className="gold uploadbtn"><Upload size={15} />上传地图底图<input type="file" accept="image/*" onChange={e => e.target.files?.[0] && uploadMap(e.target.files[0])} /></label>
              <select value={mapCountry} onChange={e => setMapCountry(e.target.value)}>
                <option value="">选择绘制国家</option>
                {countries.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}
              </select>
              <input type="color" value={mapColor} onChange={e => setMapColor(e.target.value)} title="区域颜色" style={{ width: 38, height: 34, padding: 0, border: "1px solid var(--line)", borderRadius: 6, background: "#0b1524" }} />
              <button className={drawMode ? "gold" : "secondary"} onClick={() => { setDrawMode(!drawMode); setPanMode(false); setDraft([]); }}>
                {drawMode ? "退出绘制" : "开始绘制国界"}
              </button>
              <button className={panMode ? "gold" : "secondary"} onClick={() => { setPanMode(!panMode); setDrawMode(false); }}>
                {panMode ? "退出拖动" : "拖动地图"}
              </button>
              <button className="secondary" onClick={() => changeZoom(0.5)}>放大 +</button>
              <button className="secondary" onClick={() => changeZoom(-0.5)}>缩小 −</button>
              <button className="secondary" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}>复位</button>
              {drawMode && <>
                <button className="secondary" onClick={() => setDraft(d => d.slice(0, -1))} disabled={!draft.length}>撤销上一点</button>
                <button className="secondary" onClick={() => setDraft([])} disabled={!draft.length}>清空重画</button>
                <button className="gold" onClick={saveTerritory}>完成并保存区域</button>
              </>}
            </div>}
          </div>
          <div className="panel mapcanvas">
            <svg
              viewBox={`${pan.x} ${pan.y} ${1000 / zoom} ${600 / zoom}`}
              style={{ touchAction: drawMode || panMode ? "none" : "auto" }}
              onPointerDown={handleMapDown}
              onPointerMove={handleMapMove}
              onPointerUp={handleMapUp}
              onPointerCancel={handleMapUp}
            >
              {mapImage && <image href={mapImage} x="0" y="0" width="1000" height="600" preserveAspectRatio="xMidYMid meet" />}
              {territories.map(t => (
                <polygon
                  key={t.id}
                  points={(t.points || []).map((p: any) => p.join(",")).join(" ")}
                  fill={(t.color || "#c7a45c") + "88"}
                  stroke={t.color || "#d8bd80"}
                  strokeWidth="2"
                  onClick={() => alert((t.countries?.name || "国家区域") + " · " + (t.points || []).length + " 个边界点")}
                >
                  <title>{t.countries?.name || "国家区域"}</title>
                </polygon>
              ))}
              {draft.length > 0 && <>
                <polyline points={draft.map(p => p.join(",")).join(" ")} fill="none" stroke="#e6c477" strokeWidth="3" strokeDasharray="8 5" />
                {draft.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="6" fill="#e6c477" />)}
              </>}
            </svg>
            {!mapImage && territories.length === 0 && (
              <div className="mapoverlay"><Globe2 size={48} /><b>等待大陆地图</b><span>请管理员上传底图，或直接在空白画布上绘制区域。</span></div>
            )}
            {(drawMode || panMode) && (
              <div className="mapoverlay" style={{ alignItems: "flex-end", justifyContent: "flex-end", padding: 12 }}>
                <span className="hint">{drawMode ? `绘制中：已点 ${draft.length} 个顶点（点击地图添加）` : "拖动模式：按住地图拖动视野"}</span>
              </div>
            )}
          </div>
          <div className="panel">
            <h2>国家区域列表</h2>
            <ShowMore items={territories} limit={6} render={(t: any) => (
              <div className="listrow" key={t.id}>
                <span>
                  <i style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: t.color || "#c7a45c", marginRight: 8 }} />
                  {t.countries?.name || "未命名国家区域"}
                </span>
                <span className="hint" style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  {(t.points || []).length} 个边界点
                  {isAdmin && <button className="danger" style={{ padding: "4px 8px" }} onClick={() => deleteTerritory(t.id)}><Trash2 size={13} />删除</button>}
                </span>
              </div>
            )} />
            {!territories.length && <Empty text="尚未绘制国家区域" />}
          </div>
        </>}

        {page === "economy" && <div className="panel">
          <h2>财政经济总览</h2>
          <div className="stats compact">
            <Stat label="GDP 总和" value={money(totals.gdp)} note="各国手动录入" icon={<Coins />} />
            <Stat label="国库余额总和" value={money(totals.treasury)} note="各国手动录入" icon={<Landmark />} />
            <Stat label="年度财政收入" value={money(countries.reduce((a, c) => a + Number(c.income || 0), 0))} note="各国合计" icon={<Coins />} />
            <Stat label="年度财政支出" value={money(countries.reduce((a, c) => a + Number(c.expense || 0), 0))} note="各国合计" icon={<Coins />} />
          </div>
          <CountryTable rows={rankedCountries} onSelect={c => editCountry(c)} money={money} />
          <p className="hint">所有经济数据均由管理员手动录入；本系统不自动推演或更改数值。</p>
        </div>}

        {page === "society" && <div className="panel">
          <h2>人口与社会统计</h2>
          <div className="stats compact">
            <Stat label="大陆总人口" value={money(totals.population)} note="各国人口合计" icon={<Users />} />
            <Stat label="平均人口增长率" value={`${totals.avgGrowth.toFixed(2)}%`} note="各国平均" icon={<Users />} />
            <Stat label="平均城市化率" value={`${totals.avgUrban.toFixed(1)}%`} note="各国平均" icon={<MapPin />} />
            <Stat label="平均教育水平" value={totals.avgEdu.toFixed(1)} note="0-100" icon={<Landmark />} />
          </div>
          <ShowMore items={rankedCountries} limit={6} render={(c: any) => (
            <div className="listrow" key={c.id}>
              <span><b>{c.name}</b> · 人口 {money(c.population)}</span>
              <span className="hint">增长 {Number(c.population_growth_rate || 0).toFixed(2)}% · 城市化 {Number(c.urbanization_rate || 0).toFixed(1)}% · 教育 {Number(c.education_level || 0).toFixed(0)}</span>
            </div>
          )} />
          <p className="hint">可在“国家管理”里编辑人口增长率、城市化率、教育水平。</p>
        </div>}

        {page === "military" && <MilitaryPanel countries={countries} isAdmin={isAdmin} onReload={load} />}
        {page === "diplomacy" && <DiplomacyPanel countries={countries} isAdmin={isAdmin} onReload={load} />}

        {page === "history" && isAdmin && <div className="columns">
          <div className="panel">
            <h2>历史时间线</h2>
            <div className="toolbar" style={{ marginTop: 0, marginBottom: 12 }}>
              <select value={historyFilter} onChange={e => setHistoryFilter(e.target.value)}>
                <option value="">全部国家 / 大陆整体</option>
                <option value="global">大陆整体</option>
                {countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <div className="search"><Search size={15} /><input placeholder="搜索历史标题/内容/国家" value={historyQuery} onChange={e => setHistoryQuery(e.target.value)} /></div>
            </div>
            <ShowMore items={filteredEvents} limit={6} render={(e: any) => (
              <div className="timeline" key={e.id}><i /><div><b>{e.title}</b><small>{e.event_date || "日期未设"} · {e.country_name || "大陆整体"}</small><p>{e.body}</p></div></div>
            )} />
            {!filteredEvents.length && <Empty text="暂无历史事件" />}
          </div>
          {isAdmin && <form className="panel" onSubmit={addEvent}>
            <h2>记录新事件</h2>
            <Field label="日期 / 年份"><input value={eventForm.event_date} onChange={e => setEventForm({ ...eventForm, event_date: e.target.value })} placeholder="例如：1284年秋季" /></Field>
            <Field label="相关国家"><select value={eventForm.country_id} onChange={e => setEventForm({ ...eventForm, country_id: e.target.value })}>
              <option value="">大陆整体</option>
              {countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select></Field>
            <Field label="事件标题"><input required value={eventForm.title} onChange={e => setEventForm({ ...eventForm, title: e.target.value })} /></Field>
            <Field label="事件详情"><textarea rows={5} value={eventForm.body} onChange={e => setEventForm({ ...eventForm, body: e.target.value })} /></Field>
            <button className="gold">保存历史事件</button>
          </form>}
        </div>}
        {page === "history" && !isAdmin && <div className="panel"><Empty text="历史档案仅管理员可查看" /></div>}

        {page === "settings" && <div className="columns">
          <div className="panel">
            <h2>管理员账户</h2>
            <p className="hint">当前身份：{isAdmin ? "管理员" : "访客只读"} {sessionEmail && " · " + sessionEmail}</p>
            {!isAdmin && <button className="gold" onClick={() => setShowLogin(true)}>管理员登录</button>}
            <p className="hint">管理员账号需在 Supabase Authentication 创建，并在 profiles 表中设置 role = admin。</p>
            <p className="hint" style={{ marginTop: 12 }}>
              <a href="https://official-site-mauve-two.vercel.app" target="_blank" rel="noopener" style={{ color: "var(--gold2)" }}>
                访问《大陆天下》官方网站 →
              </a>
            </p>
          </div>
          <div className="panel">
            <h2>数据备份与部署</h2>
            <p className="hint">导出国家、历史、地图、外交、军事、政策、内部资料等全部业务数据。</p>
            <button className="secondary" onClick={exportBackup}><Download size={15} />导出 JSON 备份</button>
            <div className="notice">正式部署前请完成 SQL 初始化、Supabase 项目配置、管理员角色设置和 Storage bucket 创建。不要把 service_role 密钥放进浏览器。</div>
          </div>
        </div>}
      </main>
    </div>

    <ChatWidget isAdmin={isAdmin} />

    {showLogin && <div className="modalback">
      <form className="modal" onSubmit={login}>
        <div className="panelhead">
          <h2>管理员登录</h2>
          <button type="button" className="textbtn" onClick={() => setShowLogin(false)}><X /></button>
        </div>
        <Field label="邮箱"><input type="email" required value={email} onChange={e => setEmail(e.target.value)} /></Field>
        <Field label="密码"><input type="password" required value={password} onChange={e => setPassword(e.target.value)} /></Field>
        <button className="gold full">登录管理后台</button>
      </form>
    </div>}
  </div>;
}

function Stat({ label, value, note, icon }: any) {
  return <div className="stat"><div className="stathead"><span>{label}</span><i>{icon}</i></div><strong>{value}</strong><small>{note}</small></div>;
}

function Empty({ text }: any) {
  return <div className="empty"><Globe2 size={25} /><span>{text}</span></div>;
}

function Field({ label, children }: any) {
  return <label className="field">{label}{children}</label>;
}

function CountryTable({ rows, onSelect, money }: any) {
  const [open, setOpen] = useState(false);
  const shown = open ? rows : rows.slice(0, 6);
  return <div className="tablewrap">
    <table>
      <thead><tr><th>国家</th><th>首都</th><th>人口</th><th>GDP</th><th>实力分</th><th></th></tr></thead>
      <tbody>
        {shown.map((c: Country) => (
          <tr key={c.id}>
            <td>
              <button className="countrylink" onClick={() => onSelect(c)}>{c.flag_url && <img className="tinyflag" src={c.flag_url} />}<b>{c.name}</b></button>
              <small>{c.government || "政体未设"}</small>
            </td>
            <td>{c.capital || "—"}</td>
            <td>{money(c.population)}</td>
            <td>{money(c.gdp)}</td>
            <td>{money(c.power_score)}</td>
            <td><Eye size={15} /></td>
          </tr>
        ))}
        {rows.length > 6 && (
          <tr>
            <td colSpan={6}>
              <button type="button" className="secondary" style={{ marginTop: 6, padding: "4px 10px", fontSize: 12 }} onClick={() => setOpen(!open)}>
                {open ? "收起 ▲" : `展开其余 ${rows.length - 6} 项 ▼`}
              </button>
            </td>
          </tr>
        )}
      </tbody>
    </table>
  </div>;
}
