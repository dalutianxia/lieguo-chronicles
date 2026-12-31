"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { MapPin, Plus, Save, Trash2, X, Coins, TrendingUp } from "lucide-react";
import ShowMore from "./ShowMore";

type CountryLite = { id: string; name: string };
type City = {
  id: string; country_id: string; name: string; level: string;
  is_capital: boolean; fortification: number; population: number; economy: number; gdp: number; description: string | null;
};

const levels = ["野村", "小村", "小镇", "县城", "郡城", "都城", "大都"];
const levelFortFactor: Record<string, number> = {
  "野村": 0.05, "小村": 0.15, "小镇": 0.30, "县城": 1.00,
  "郡城": 1.60, "都城": 2.50, "大都": 4.00
};
const maxFort = (level: string) => Math.min(100, Math.round(100 * (levelFortFactor[level] ?? 0.15)));

export default function CitiesPanel({ countries, isAdmin, onReload }: { countries: CountryLite[]; isAdmin: boolean; onReload: () => Promise<void> | void }) {
  const [cities, setCities] = useState<City[]>([]);
  const [filterCountry, setFilterCountry] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState({ country_id: "", name: "", level: "野村", is_capital: false, fortification: 5, population: 0, economy: 0, gdp: 0, description: "" });

  const nameOf = (id: string) => countries.find(c => c.id === id)?.name || "未知国家";
  const money = (n: any) => Number(n || 0).toLocaleString("zh-CN");

  async function loadCities() {
    const { data, error } = await supabase.from("cities").select("*").order("is_capital", { ascending: false }).order("level", { ascending: true });
    if (!error && data) setCities(data as City[]);
  }

  useEffect(() => { loadCities(); }, []);

  const filtered = useMemo(() => cities.filter(c => !filterCountry || c.country_id === filterCountry), [cities, filterCountry]);

  const stats = useMemo(() => ({
    total: cities.length,
    capitals: cities.filter(c => c.is_capital).length,
    economy: cities.reduce((a, c) => a + Number(c.economy || 0), 0),
    gdp: cities.reduce((a, c) => a + Number(c.gdp || 0), 0)
  }), [cities]);

  function openNew() {
    setEditing(null);
    setForm({ country_id: countries[0]?.id || "", name: "", level: "野村", is_capital: false, fortification: 5, population: 0, economy: 0, gdp: 0, description: "" });
    setShowForm(true);
  }

  function openEdit(c: City) {
    setEditing(c.id);
    setForm({
      country_id: c.country_id, name: c.name, level: c.level, is_capital: c.is_capital,
      fortification: c.fortification, population: c.population, economy: Number(c.economy || 0), gdp: Number(c.gdp || 0), description: c.description || ""
    });
    setShowForm(true);
  }

  async function saveCity(e: any) {
    e.preventDefault();
    if (!form.country_id || !form.name.trim()) return alert("请选择国家并填写城市名称");
    if (form.is_capital) {
      await supabase.from("cities").update({ is_capital: false }).eq("country_id", form.country_id).eq("is_capital", true);
    }
    const cap = maxFort(form.level);
    const payload = {
      country_id: form.country_id,
      name: form.name.trim(),
      level: form.level,
      is_capital: form.is_capital,
      fortification: Math.max(0, Math.min(cap, Number(form.fortification || 0))),
      population: Number(form.population || 0),
      economy: Number(form.economy || 0),
      gdp: Number(form.gdp || 0),
      description: form.description || "",
      updated_at: new Date().toISOString()
    };
    const res = editing
      ? await supabase.from("cities").update(payload).eq("id", editing)
      : await supabase.from("cities").insert(payload);
    if (res.error) return alert("保存失败：" + res.error.message);
    setShowForm(false); setEditing(null);
    await loadCities(); await onReload();
  }

  async function deleteCity(id: string) {
    if (!confirm("确定删除这座城市吗？")) return;
    const r = await supabase.from("cities").delete().eq("id", id);
    if (r.error) alert("删除失败：" + r.error.message); else await loadCities();
  }

  const capFort = maxFort(form.level);

  return (
    <div>
      <div className="stats" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", marginBottom: 16 }}>
        <div className="stat"><div className="stathead"><span>城市总数</span><MapPin size={15} /></div><strong>{money(stats.total)}</strong><small>所有国家城市合计</small></div>
        <div className="stat"><div className="stathead"><span>首都城市</span></div><strong>{money(stats.capitals)}</strong><small>已标记首都数量</small></div>
        <div className="stat"><div className="stathead"><span>城市经济收入总和</span><Coins size={15} /></div><strong>{money(stats.economy)}</strong><small>自动汇总到县/郡</small></div>
        <div className="stat"><div className="stathead"><span>城市 GDP 总和</span><TrendingUp size={15} /></div><strong>{money(stats.gdp)}</strong><small>自动汇总到县/郡</small></div>
      </div>

      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panelhead">
          <h2>城市系统</h2>
          <div className="toolbar" style={{ marginTop: 0 }}>
            <select value={filterCountry} onChange={e => setFilterCountry(e.target.value)} style={{ background: "#0b1524", border: "1px solid var(--line)", borderRadius: 6, padding: "7px", color: "var(--text)" }}>
              <option value="">全部国家</option>
              {countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {isAdmin && <button className="gold" onClick={openNew}><Plus size={14} />新建城市</button>}
          </div>
        </div>

        <ShowMore items={filtered} limit={6} render={(c: City) => (
          <div className="listrow" key={c.id} style={{ alignItems: "center" }}>
            <div>
              <b>{c.name}</b>{c.is_capital && <span className="cc-rank" style={{ marginLeft: 6 }}>（首都）</span>}
              <div className="hint">{nameOf(c.country_id)} · {c.level} · 城防 {Number(c.fortification || 0)} / 上限 {maxFort(c.level)} · 人口 {money(c.population)} · 经济收入 {money(c.economy)} · GDP {money(c.gdp)}</div>
              {c.description && <div className="hint">{c.description}</div>}
            </div>
            {isAdmin && (
              <div style={{ display: "flex", gap: 6 }}>
                <button className="secondary" style={{ padding: "5px 8px" }} onClick={() => openEdit(c)}><Save size={13} /></button>
                <button className="danger" style={{ padding: "5px 8px" }} onClick={() => deleteCity(c.id)}><Trash2 size={13} /></button>
              </div>
            )}
          </div>
        )} />
        {!filtered.length && <div className="empty"><MapPin size={26} /><span>暂无城市记录</span></div>}
      </div>

      <div className="panel">
        <h2>各国城市数量统计</h2>
        <ShowMore items={countries.filter(c => cities.some(x => x.country_id === c.id))} limit={6} render={(c: CountryLite) => {
          const list = cities.filter(x => x.country_id === c.id);
          const cap = list.find(x => x.is_capital);
          return (
            <div className="listrow" key={c.id}>
              <span><b>{c.name}</b>{cap ? `（首都：${cap.name}）` : ""}</span>
              <span className="hint">{list.length} 座城市 · 经济收入 {money(list.reduce((a, x) => a + Number(x.economy || 0), 0))} · GDP {money(list.reduce((a, x) => a + Number(x.gdp || 0), 0))}</span>
            </div>
          );
        }} />
        {!cities.length && <div className="hint">暂无城市数据。</div>}
      </div>

      {showForm && (
        <div className="modalback">
          <form className="modal" style={{ width: "min(560px,100%)" }} onSubmit={saveCity}>
            <div className="panelhead">
              <h2>{editing ? "编辑城市" : "新建城市"}</h2>
              <button type="button" className="textbtn" onClick={() => setShowForm(false)}><X size={16} /></button>
            </div>
            <div className="formgrid">
              <label className="field">所属国家
                <select value={form.country_id} onChange={e => setForm({ ...form, country_id: e.target.value })}>
                  <option value="">请选择</option>
                  {countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label className="field">城市名称
                <input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
              </label>
              <label className="field">城市等级（城防上限 {capFort}）
                <select value={form.level} onChange={e => {
                  const lv = e.target.value;
                  setForm({ ...form, level: lv, fortification: Math.min(Number(form.fortification || 0), maxFort(lv)) });
                }}>
                  {levels.map(l => <option key={l} value={l}>{l}（上限 {maxFort(l)}）</option>)}
                </select>
              </label>
              <label className="field">城防坚固度（0-{capFort}）
                <input type="number" min={0} max={capFort} value={form.fortification} onChange={e => setForm({ ...form, fortification: e.target.value as any })} />
              </label>
              <label className="field">人口
                <input type="number" value={form.population} onChange={e => setForm({ ...form, population: e.target.value as any })} />
              </label>
              <label className="field">城市经济收入
                <input type="number" value={form.economy} onChange={e => setForm({ ...form, economy: e.target.value as any })} />
              </label>
              <label className="field">城市 GDP
                <input type="number" value={form.gdp} onChange={e => setForm({ ...form, gdp: e.target.value as any })} />
              </label>
              <label className="field" style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 28 }}>
                <input type="checkbox" checked={form.is_capital} onChange={e => setForm({ ...form, is_capital: e.target.checked })} />
                设为该国首都
              </label>
            </div>
            <label className="field">说明
              <textarea rows={2} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
            </label>
            <div className="actions">
              <button className="gold"><Save size={14} />保存城市</button>
              <button type="button" className="secondary" onClick={() => setShowForm(false)}>取消</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
