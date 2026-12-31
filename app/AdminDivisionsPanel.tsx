"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Landmark, Plus, Save, Trash2, X, MapPin, Building2, Coins, TrendingUp } from "lucide-react";

type CountryLite = { id: string; name: string };
type Prefecture = { id: string; country_id: string; name: string; population: number; economy: number; gdp: number; area_km2: number; description: string | null };
type County = { id: string; country_id: string; prefecture_id: string | null; name: string; population: number; economy: number; gdp: number; area_km2: number; description: string | null };
type City = { id: string; country_id: string; name: string; level: string; is_capital: boolean; fortification: number; population: number; economy: number; gdp: number; county_id: string | null };

export default function AdminDivisionsPanel({ countries, isAdmin, onReload }: { countries: CountryLite[]; isAdmin: boolean; onReload: () => Promise<void> | void }) {
  const [prefectures, setPrefectures] = useState<Prefecture[]>([]);
  const [counties, setCounties] = useState<County[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [filterCountry, setFilterCountry] = useState("");
  const [expandedCounty, setExpandedCounty] = useState<string | null>(null);
  const [expandedPrefecture, setExpandedPrefecture] = useState<string | null>(null);

  const [prefModal, setPrefModal] = useState(false);
  const [prefEditId, setPrefEditId] = useState<string | null>(null);
  const [prefForm, setPrefForm] = useState({ country_id: "", name: "", description: "" });

  const [countyModal, setCountyModal] = useState(false);
  const [countyEditId, setCountyEditId] = useState<string | null>(null);
  const [countyForm, setCountyForm] = useState({ country_id: "", prefecture_id: "", name: "", description: "" });

  const countryName = (id: string) => countries.find(c => c.id === id)?.name || "未知国家";
  const money = (n: any) => Number(n || 0).toLocaleString("zh-CN");

  async function loadAll() {
    const [p, c, ct] = await Promise.all([
      supabase.from("prefectures").select("*").order("created_at", { ascending: true }),
      supabase.from("counties").select("*").order("created_at", { ascending: true }),
      supabase.from("cities").select("*").order("is_capital", { ascending: false }).order("name", { ascending: true })
    ]);
    if (!p.error) setPrefectures(p.data || []);
    if (!c.error) setCounties(c.data || []);
    if (!ct.error) setCities(ct.data || []);
  }

  useEffect(() => { loadAll(); }, []);

  const filteredPrefectures = useMemo(() => prefectures.filter(p => !filterCountry || p.country_id === filterCountry), [prefectures, filterCountry]);
  const filteredCounties = useMemo(() => counties.filter(c => !filterCountry || c.country_id === filterCountry), [counties, filterCountry]);
  const countiesByPrefecture = (prefId: string) => filteredCounties.filter(c => c.prefecture_id === prefId);
  const countiesWithoutPref = filteredCounties.filter(c => !c.prefecture_id);
  const citiesOfCounty = (countyId: string) => cities.filter(x => x.county_id === countyId);

  const stats = useMemo(() => ({
    pref: filteredPrefectures.length,
    county: filteredCounties.length,
    citiesInCounty: cities.filter(c => c.county_id && (!filterCountry || c.country_id === filterCountry)).length,
    totalEconomy: filteredPrefectures.reduce((a, p) => a + Number(p.economy || 0), 0),
    totalGdp: filteredPrefectures.reduce((a, p) => a + Number(p.gdp || 0), 0),
    totalArea: filteredPrefectures.reduce((a, p) => a + Number(p.area_km2 || 0), 0)
  }), [filteredPrefectures, filteredCounties, cities, filterCountry]);

  function openNewPref() {
    setPrefEditId(null);
    setPrefForm({ country_id: countries[0]?.id || "", name: "", description: "" });
    setPrefModal(true);
  }

  function openEditPref(p: Prefecture) {
    setPrefEditId(p.id);
    setPrefForm({ country_id: p.country_id, name: p.name, description: p.description || "" });
    setPrefModal(true);
  }

  async function savePref(e: any) {
    e.preventDefault();
    if (!prefForm.country_id || !prefForm.name.trim()) return alert("请选择国家并填写郡名");
    const payload = {
      country_id: prefForm.country_id,
      name: prefForm.name.trim(),
      description: prefForm.description || "",
      updated_at: new Date().toISOString()
    };
    const res = prefEditId
      ? await supabase.from("prefectures").update(payload).eq("id", prefEditId)
      : await supabase.from("prefectures").insert(payload);
    if (res.error) return alert("保存失败：" + res.error.message);
    setPrefModal(false); setPrefEditId(null);
    await loadAll(); await onReload();
  }

  async function deletePref(id: string) {
    if (!confirm("删除该郡后，其下属县会变成未归属郡，确定删除吗？")) return;
    const r = await supabase.from("prefectures").delete().eq("id", id);
    if (r.error) alert("删除失败：" + r.error.message);
    else await loadAll();
  }

  function openNewCounty(prefectureId?: string, countryId?: string) {
    setCountyEditId(null);
    const cid = countryId || countries[0]?.id || "";
    setCountyForm({ country_id: cid, prefecture_id: prefectureId || "", name: "", description: "" });
    setCountyModal(true);
  }

  function openEditCounty(c: County) {
    setCountyEditId(c.id);
    setCountyForm({
      country_id: c.country_id,
      prefecture_id: c.prefecture_id || "",
      name: c.name,
      description: c.description || ""
    });
    setCountyModal(true);
  }

  async function saveCounty(e: any) {
    e.preventDefault();
    if (!countyForm.country_id || !countyForm.name.trim()) return alert("请选择国家并填写县名");
    const payload = {
      country_id: countyForm.country_id,
      prefecture_id: countyForm.prefecture_id || null,
      name: countyForm.name.trim(),
      description: countyForm.description || "",
      updated_at: new Date().toISOString()
    };
    const res = countyEditId
      ? await supabase.from("counties").update(payload).eq("id", countyEditId)
      : await supabase.from("counties").insert(payload);
    if (res.error) return alert("保存失败：" + res.error.message);
    setCountyModal(false); setCountyEditId(null);
    await loadAll(); await onReload();
  }

  async function deleteCounty(id: string) {
    if (!confirm("删除该县后，其下城市会变成未归属县，确定删除吗？")) return;
    const r = await supabase.from("counties").delete().eq("id", id);
    if (r.error) alert("删除失败：" + r.error.message);
    else await loadAll();
  }

  async function toggleCityCounty(cityId: string, countyId: string, checked: boolean) {
    if (!isAdmin) return;
    const { error } = await supabase.from("cities").update({ county_id: checked ? countyId : null }).eq("id", cityId);
    if (error) alert("更新城市归属失败：" + error.message);
    else await loadAll();
  }

  async function toggleCountyPrefecture(countyId: string, prefId: string, checked: boolean) {
    if (!isAdmin) return;
    const { error } = await supabase.from("counties").update({ prefecture_id: checked ? prefId : null }).eq("id", countyId);
    if (error) alert("更新县归属失败：" + error.message);
    else await loadAll();
  }

  function prefecturesOfCountry(cid: string) {
    return prefectures.filter(p => p.country_id === cid);
  }

  return (
    <div>
      <div className="stats" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", marginBottom: 16 }}>
        <div className="stat"><div className="stathead"><span>郡总数</span><Landmark size={15} /></div><strong>{stats.pref}</strong><small>当前筛选范围</small></div>
        <div className="stat"><div className="stathead"><span>县总数</span><MapPin size={15} /></div><strong>{stats.county}</strong><small>当前筛选范围</small></div>
        <div className="stat"><div className="stathead"><span>郡经济收入总和（自动）</span><Coins size={15} /></div><strong>{money(stats.totalEconomy)}</strong><small>由县、城市汇总</small></div>
        <div className="stat"><div className="stathead"><span>郡 GDP 总和（自动）</span><TrendingUp size={15} /></div><strong>{money(stats.totalGdp)}</strong><small>由县、城市汇总</small></div>
        <div className="stat"><div className="stathead"><span>郡面积总和（地图自动）</span></div><strong>{money(Math.round(stats.totalArea))}</strong><small>km²</small></div>
      </div>

      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panelhead">
          <h2>郡县行政区划</h2>
          <div className="toolbar" style={{ marginTop: 0 }}>
            <select value={filterCountry} onChange={e => setFilterCountry(e.target.value)} style={{ background: "#0b1524", border: "1px solid var(--line)", borderRadius: 6, padding: "7px", color: "var(--text)" }}>
              <option value="">全部国家</option>
              {countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {isAdmin && <>
              <button type="button" className="gold" onClick={openNewPref}><Plus size={14} />新建郡</button>
              <button type="button" className="gold" onClick={() => openNewCounty()}><Plus size={14} />新建县</button>
            </>}
          </div>
        </div>

        {filteredPrefectures.map(p => {
          const list = countiesByPrefecture(p.id);
          const prefExpanded = expandedPrefecture === p.id;
          const allCountryCounties = counties.filter(c => c.country_id === p.country_id);
          return (
            <div className="panel" key={p.id} style={{ marginTop: 12, background: "#0c1625" }}>
              <div className="panelhead">
                <h2 style={{ fontSize: 15 }}><Landmark size={15} /> {p.name} <span className="hint" style={{ marginLeft: 6 }}>{countryName(p.country_id)} · 面积 {money(p.area_km2)} km²（自动） · 人口 {money(p.population)}（自动） · 经济收入 {money(p.economy)}（自动） · GDP {money(p.gdp)}（自动）</span></h2>
                {isAdmin && (
                  <span style={{ display: "flex", gap: 6 }}>
                    <button type="button" className="secondary" style={{ padding: "4px 8px" }} onClick={() => openEditPref(p)}><Save size={13} /></button>
                    <button type="button" className="danger" style={{ padding: "4px 8px" }} onClick={() => deletePref(p.id)}><Trash2 size={13} /></button>
                  </span>
                )}
              </div>
              {p.description && <div className="hint" style={{ marginBottom: 8 }}>{p.description}</div>}
              {isAdmin && (
                <div className="actions" style={{ marginTop: 0, marginBottom: 8 }}>
                  <button type="button" className="secondary" onClick={() => openNewCounty(p.id, p.country_id)}><Plus size={13} />在 {p.name} 下新建县</button>
                  <button type="button" className="secondary" onClick={() => setExpandedPrefecture(prefExpanded ? null : p.id)}>
                    {prefExpanded ? "收起县勾选" : "勾选此郡所辖县"}
                  </button>
                </div>
              )}
              {isAdmin && prefExpanded && (
                <div style={{ marginBottom: 10, maxHeight: 200, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 6, padding: 8 }}>
                  {allCountryCounties.map(c => (
                    <label key={c.id} style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12, marginBottom: 4 }}>
                      <input type="checkbox" checked={c.prefecture_id === p.id} onChange={e => toggleCountyPrefecture(c.id, p.id, e.target.checked)} />
                      {c.name}
                      <span className="hint">{c.prefecture_id === p.id ? "（当前郡）" : c.prefecture_id ? "（原属其他郡）" : "（未归属郡）"}</span>
                    </label>
                  ))}
                  {!allCountryCounties.length && <div className="hint">该国家暂无县，先新建县。</div>}
                </div>
              )}
              {list.map(c => {
                const cs = citiesOfCounty(c.id);
                const expanded = expandedCounty === c.id;
                return (
                  <div className="panel" key={c.id} style={{ marginTop: 8, background: "#0b1524" }}>
                    <div className="panelhead">
                      <h2 style={{ fontSize: 14 }}><MapPin size={14} /> {c.name} <span className="hint" style={{ marginLeft: 6 }}>面积 {money(c.area_km2)} km²（自动） · 人口 {money(c.population)}（自动） · 经济收入 {money(c.economy)}（自动） · GDP {money(c.gdp)}（自动） · 城市 {cs.length}</span></h2>
                      {isAdmin && (
                        <span style={{ display: "flex", gap: 6 }}>
                          <button type="button" className="secondary" style={{ padding: "4px 8px" }} onClick={() => openEditCounty(c)}><Save size={13} /></button>
                          <button type="button" className="danger" style={{ padding: "4px 8px" }} onClick={() => deleteCounty(c.id)}><Trash2 size={13} /></button>
                        </span>
                      )}
                    </div>
                    {c.description && <div className="hint" style={{ marginBottom: 6 }}>{c.description}</div>}
                    <div className="hint">所辖城市：{cs.map(x => `${x.name}${x.is_capital ? "（首都）" : ""}（人口 ${money(x.population)} · 收入 ${money(x.economy)} · GDP ${money(x.gdp)}）`).join("、") || "暂无"}</div>
                    {isAdmin && (
                      <>
                        <button type="button" className="secondary" style={{ marginTop: 8, padding: "4px 8px" }} onClick={() => setExpandedCounty(expanded ? null : c.id)}>
                          {expanded ? "收起城市勾选" : "勾选此县城市"}
                        </button>
                        {expanded && (
                          <div style={{ marginTop: 8, maxHeight: 180, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 6, padding: 8 }}>
                            {cities.filter(x => x.country_id === c.country_id).map(x => (
                              <label key={x.id} style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12, marginBottom: 4 }}>
                                <input type="checkbox" checked={x.county_id === c.id} onChange={e => toggleCityCounty(x.id, c.id, e.target.checked)} />
                                {x.name}{x.is_capital ? "（首都）" : ""} <span className="hint">[{x.level}]</span>
                              </label>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
              {!list.length && <div className="hint">该郡暂无县。</div>}
            </div>
          );
        })}

        {!!countiesWithoutPref.length && (
          <div className="panel" style={{ marginTop: 16, background: "#0c1625" }}>
            <h2 style={{ fontSize: 15 }}>未归属郡的县</h2>
            {countiesWithoutPref.map(c => (
              <div className="listrow" key={c.id}>
                <span><b>{c.name}</b> <span className="hint">{countryName(c.country_id)} · 面积 {money(c.area_km2)} km² · 人口 {money(c.population)} · 收入 {money(c.economy)} · GDP {money(c.gdp)}</span></span>
                {isAdmin && (
                  <span style={{ display: "flex", gap: 6 }}>
                    <button type="button" className="secondary" style={{ padding: "4px 8px" }} onClick={() => openEditCounty(c)}><Save size={13} /></button>
                    <button type="button" className="danger" style={{ padding: "4px 8px" }} onClick={() => deleteCounty(c.id)}><Trash2 size={13} /></button>
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {!filteredPrefectures.length && !countiesWithoutPref.length && <div className="empty"><Landmark size={26} /><span>暂无郡县记录</span></div>}
      </div>

      {prefModal && (
        <div className="modalback">
          <form className="modal" style={{ width: "min(560px,100%)" }} onSubmit={savePref}>
            <div className="panelhead"><h2>{prefEditId ? "编辑郡" : "新建郡"}</h2><button type="button" className="textbtn" onClick={() => setPrefModal(false)}><X size={16} /></button></div>
            <div className="formgrid">
              <label className="field">所属国家
                <select value={prefForm.country_id} onChange={e => setPrefForm({ ...prefForm, country_id: e.target.value })} disabled={!!prefEditId}>
                  <option value="">请选择</option>
                  {countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label className="field">郡名
                <input required value={prefForm.name} onChange={e => setPrefForm({ ...prefForm, name: e.target.value })} />
              </label>
            </div>
            <label className="field">说明<textarea rows={2} value={prefForm.description} onChange={e => setPrefForm({ ...prefForm, description: e.target.value })} /></label>
            <div className="hint" style={{ marginBottom: 8 }}>郡面积、人口、经济收入、GDP 由地图和下属县/城市自动汇总。</div>
            <div className="actions"><button className="gold"><Save size={14} />保存郡</button><button type="button" className="secondary" onClick={() => setPrefModal(false)}>取消</button></div>
          </form>
        </div>
      )}

      {countyModal && (
        <div className="modalback">
          <form className="modal" style={{ width: "min(560px,100%)" }} onSubmit={saveCounty}>
            <div className="panelhead"><h2>{countyEditId ? "编辑县" : "新建县"}</h2><button type="button" className="textbtn" onClick={() => setCountyModal(false)}><X size={16} /></button></div>
            <div className="formgrid">
              <label className="field">所属国家
                <select value={countyForm.country_id} onChange={e => setCountyForm({ ...countyForm, country_id: e.target.value, prefecture_id: "" })} disabled={!!countyEditId}>
                  <option value="">请选择</option>
                  {countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label className="field">所属郡
                <select value={countyForm.prefecture_id} onChange={e => setCountyForm({ ...countyForm, prefecture_id: e.target.value })}>
                  <option value="">未归属郡</option>
                  {prefecturesOfCountry(countyForm.country_id).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
              <label className="field">县名
                <input required value={countyForm.name} onChange={e => setCountyForm({ ...countyForm, name: e.target.value })} />
              </label>
            </div>
            <label className="field">说明<textarea rows={2} value={countyForm.description} onChange={e => setCountyForm({ ...countyForm, description: e.target.value })} /></label>
            <div className="hint" style={{ marginBottom: 8 }}>县面积由地图边界自动计算；人口、经济收入、GDP 由下属城市自动汇总。</div>
            <div className="actions"><button className="gold"><Save size={14} />保存县</button><button type="button" className="secondary" onClick={() => setCountyModal(false)}>取消</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
