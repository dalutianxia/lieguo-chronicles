"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Flag, Lock, X, Save, Plus, Trash2, Award, Shield, Handshake } from "lucide-react";
import CountryChat from "./CountryChat";
import ShowMore from "./ShowMore";

export default function CountryPanels({ countries, isAdmin, onReload }: { countries: any[]; isAdmin: boolean; onReload: () => Promise<void> | void }) {
  const [selected, setSelected] = useState<any | null>(null);
  const [passcode, setPasscode] = useState("");
  const [unlocked, setUnlocked] = useState<any | null>(null);
  const [unlockCode, setUnlockCode] = useState("");
  const [leaderValue, setLeaderValue] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [newPass, setNewPass] = useState("");
  const [showAllCards, setShowAllCards] = useState(false);
  const [internalForm, setInternalForm] = useState({ government_details: "", economy_details: "", population_details: "", internal_notes: "" });
  const [policyForm, setPolicyForm] = useState({ title: "", category: "经济", status: "进行中", progress: 0, description: "" });
  const [relations, setRelations] = useState<any[]>([]);
  const [cities, setCities] = useState<any[]>([]);
  const [agreements, setAgreements] = useState<any[]>([]);
  const [conflicts, setConflicts] = useState<any[]>([]);

  async function loadSummary() {
    const [r, ct, ag, mc] = await Promise.all([
      supabase.from("diplomatic_relations").select("country_a_id, country_b_id, relation_type, trade_status, military_status"),
      supabase.from("cities").select("*"),
      supabase.from("diplomatic_agreements").select("*"),
      supabase.from("military_conflicts").select("*")
    ]);
    if (!r.error) setRelations(r.data || []);
    if (!ct.error) setCities(ct.data || []);
    if (!ag.error) setAgreements(ag.data || []);
    if (!mc.error) setConflicts(mc.data || []);
  }

  useEffect(() => { loadSummary(); }, []);

  const ranked = useMemo(() => {
    const arr = [...countries];
    arr.sort((a, b) => Number(b.power_score || 0) - Number(a.power_score || 0) || Number(b.gdp || 0) - Number(a.gdp || 0));
    return arr.map((c, i) => ({ ...c, rank: i + 1 }));
  }, [countries]);

  const shownCards = showAllCards ? ranked : ranked.slice(0, 6);

  function capitalOf(countryId: string) {
    const list = cities.filter(x => x.country_id === countryId);
    return list.find(x => x.is_capital) || list[0] || null;
  }

  function summaryOf(countryId: string) {
    const rels = relations.filter(r => r.country_a_id === countryId || r.country_b_id === countryId);
    const allies = rels.filter(r => ["盟友", "友好"].includes(r.relation_type) || ["军事同盟", "共同防御"].includes(r.military_status)).length;
    const hostile = rels.filter(r => ["敌对", "紧张", "交战"].includes(r.relation_type) || ["军事冲突", "边境对峙"].includes(r.military_status)).length;
    const trade = rels.filter(r => r.trade_status && r.trade_status !== "无贸易协定").length;
    const ags = agreements.filter(a => a.country_a_id === countryId || a.country_b_id === countryId);
    const mcs = conflicts.filter(m => m.attacker_id === countryId || m.defender_id === countryId);
    return {
      allies, hostile, trade, relationsCount: rels.length,
      agreementsCount: ags.length,
      conflictsCount: mcs.length,
      latestConflict: mcs[0]?.name || "无"
    };
  }

  async function tryEnter(country: any, code: string) {
    setLoading(true);
    setError("");
    const { data, error } = await supabase.rpc("get_country_internal", { p_country_id: country.id, p_passcode: code });
    setLoading(false);
    if (error) {
      const msg = String(error.message || "");
      setError(msg.includes("invalid") || msg.includes("passcode") ? "通行码错误或该国尚未设置通行码" : msg);
      return;
    }
    setSelected(null);
    setUnlocked(data);
    setUnlockCode(code || "");
    setLeaderValue(data?.country?.leader || "");
    setPasscode("");
    if (data?.internal) {
      setInternalForm({
        government_details: data.internal.government_details || "",
        economy_details: data.internal.economy_details || "",
        population_details: data.internal.population_details || "",
        internal_notes: data.internal.internal_notes || ""
      });
    } else {
      setInternalForm({ government_details: "", economy_details: "", population_details: "", internal_notes: "" });
    }
    await loadSummary();
  }

  async function openPanel(country: any) {
    setError("");
    setPasscode("");
    if (isAdmin) await tryEnter(country, "");
    else setSelected(country);
  }

  async function refreshUnlocked(countryId: string, code?: string) {
    const { data } = await supabase.rpc("get_country_internal", { p_country_id: countryId, p_passcode: code ?? unlockCode ?? "" });
    if (data) {
      setUnlocked(data);
      setLeaderValue(data?.country?.leader || "");
      if (data.internal) {
        setInternalForm({
          government_details: data.internal.government_details || "",
          economy_details: data.internal.economy_details || "",
          population_details: data.internal.population_details || "",
          internal_notes: data.internal.internal_notes || ""
        });
      }
    }
    await loadSummary();
    await onReload();
  }

  async function saveLeader() {
    if (!isAdmin || !unlocked?.country?.id) return;
    const { error } = await supabase.rpc("country_update_leader", {
      p_country_id: unlocked.country.id,
      p_passcode: unlockCode || "",
      p_leader: leaderValue
    });
    if (error) alert("保存领导人失败：" + error.message);
    else { alert("国家领导人已更新"); await refreshUnlocked(unlocked.country.id); }
  }

  async function savePassport() {
    if (!isAdmin || !unlocked?.country?.id) return;
    const code = newPass.trim();
    if (code.length < 4) return alert("通行码至少 4 位");
    const { error } = await supabase.rpc("admin_set_country_passport", { p_country_id: unlocked.country.id, p_passcode: code });
    if (error) alert("设置失败：" + error.message);
    else { alert("通行码已设置/重置成功"); setNewPass(""); }
  }

  async function saveInternal() {
    if (!isAdmin || !unlocked?.country?.id) return;
    const { error } = await supabase.rpc("country_internal_save", {
      p_country_id: unlocked.country.id,
      p_passcode: unlockCode || "",
      p_government_details: internalForm.government_details,
      p_economy_details: internalForm.economy_details,
      p_population_details: internalForm.population_details,
      p_internal_notes: internalForm.internal_notes
    });
    if (error) alert("保存失败：" + error.message);
    else { alert("内部资料已保存"); await refreshUnlocked(unlocked.country.id); }
  }

  async function addPolicy(e: any) {
    e.preventDefault();
    if (!isAdmin || !unlocked?.country?.id || !policyForm.title.trim()) return;
    const { error } = await supabase.rpc("country_policy_add", {
      p_country_id: unlocked.country.id,
      p_passcode: unlockCode || "",
      p_title: policyForm.title.trim(),
      p_category: policyForm.category || "综合政策",
      p_status: policyForm.status || "进行中",
      p_progress: Math.round(Number(policyForm.progress || 0)),
      p_description: policyForm.description || ""
    });
    if (error) alert("添加失败：" + error.message);
    else {
      setPolicyForm({ title: "", category: "经济", status: "进行中", progress: 0, description: "" });
      await refreshUnlocked(unlocked.country.id);
    }
  }

  async function deletePolicy(id: string) {
    if (!isAdmin || !unlocked?.country?.id || !confirm("确定删除这项政策吗？")) return;
    const { error } = await supabase.rpc("country_policy_delete", {
      p_policy_id: id,
      p_country_id: unlocked.country.id,
      p_passcode: unlockCode || ""
    });
    if (error) alert("删除失败：" + error.message);
    else await refreshUnlocked(unlocked.country.id);
  }

  const unlockedForces = unlocked?.military_forces || [];
  const unlockedEquipment = unlocked?.military_equipment || [];
  const unlockedBudgets = unlocked?.military_budgets || [];
  const unlockedPersonnel = unlockedForces.reduce((a: any, f: any) => a + Number(f.personnel || 0), 0);
  const unlockedEquipTotal = unlockedEquipment.reduce((a: any, e: any) => a + Number(e.quantity || 0), 0);
  const unlockedSummary = unlocked?.country?.id ? summaryOf(unlocked.country.id) : null;
  const unlockedRelations = unlocked?.country?.id ? relations.filter(r => r.country_a_id === unlocked.country.id || r.country_b_id === unlocked.country.id) : [];

  return (
    <>
      <div className="country-cards">
        {shownCards.map((c) => {
          const st = summaryOf(c.id);
          const cap = capitalOf(c.id);
          const capName = cap?.name || c.capital || "—";
          const capFort = cap ? Number(cap.fortification || 0) : "—";
          return (
            <div className="country-card" key={c.id}>
              <div className="cc-left">
                {c.flag_url ? <img src={c.flag_url} alt={c.name} /> : <div className="cc-flag-empty"><Flag size={22} /></div>}
              </div>
              <div className="cc-right">
                <div className="cc-top">
                  <b>{c.name}</b>
                  <span className="cc-rank"><Award size={13} /> 第 {c.rank} 名</span>
                </div>
                <div className="cc-sub">{c.government || "政体未设"} · 首都 {capName}{cap?.is_capital ? "（首都）" : ""}</div>
                {c.description && <div className="cc-desc">{c.description.slice(0, 60)}</div>}
                <div className="cc-data">
                  <span>实力分 <b>{Number(c.power_score || 0).toLocaleString("zh-CN")}</b></span>
                  <span>科技 <b>{Number(c.tech_level || 1).toFixed(1)}</b></span>
                  <span>首都城防 <b>{capFort}</b></span>
                  <span>人口 <b>{Number(c.population || 0).toLocaleString("zh-CN")}</b></span>
                  <span>GDP <b>{Number(c.gdp || 0).toLocaleString("zh-CN")}</b></span>
                  <span>盟友/友好 <b>{st.allies}</b></span>
                  <span>贸易关系 <b>{st.trade}</b></span>
                  <span>条约/组织 <b>{st.agreementsCount}</b></span>
                  <span>冲突 <b>{st.conflictsCount}</b></span>
                  {st.latestConflict !== "无" && <span>最近冲突 <b>{st.latestConflict}</b></span>}
                </div>
                <button className="gold" style={{ marginTop: 10 }} onClick={() => openPanel(c)}>
                  <Lock size={14} /> {isAdmin ? "进入国家面板（管理员免密）" : "进入国家面板"}
                </button>
              </div>
            </div>
          );
        })}
        {!ranked.length && <div className="panel"><div className="empty"><Flag size={25} /><span>还没有国家档案</span></div></div>}
      </div>
      {ranked.length > 6 && (
        <div className="actions">
          <button type="button" className="secondary" onClick={() => setShowAllCards(!showAllCards)}>
            {showAllCards ? "收起 ▲" : `展开其余 ${ranked.length - 6} 个国家 ▼`}
          </button>
        </div>
      )}

      {selected && (
        <div className="modalback">
          <div className="modal">
            <div className="panelhead">
              <h2>进入 {selected.name} 内部面板</h2>
              <button className="textbtn" onClick={() => setSelected(null)}><X size={16} /></button>
            </div>
            <p className="hint">请输入该国专属通行码。未获授权无法查看内部资料与本国军力。</p>
            <label className="field">国家通行码
              <input type="password" value={passcode} onChange={(e) => setPasscode(e.target.value)} placeholder="请输入通行码" />
            </label>
            {error && <div className="notice" style={{ background: "#3a1f26", color: "#f0a6ae", borderColor: "#6b3340" }}>{error}</div>}
            <div className="actions">
              <button className="gold" disabled={loading} onClick={() => tryEnter(selected, passcode)}>
                <Lock size={14} /> {loading ? "验证中…" : "验证并进入"}
              </button>
              <button className="secondary" onClick={() => setSelected(null)}>取消</button>
            </div>
          </div>
        </div>
      )}

      {unlocked && (
        <div className="modalback">
          <div className="modal" style={{ width: "min(780px, 100%)", maxHeight: "90vh", overflow: "auto" }}>
            <div className="panelhead">
              <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {unlocked.country?.flag_url && <img src={unlocked.country.flag_url} style={{ width: 32, height: 22, objectFit: "cover", border: "1px solid var(--line)" }} />}
                {unlocked.country?.name} · 国家内部面板
              </h2>
              <button className="textbtn" onClick={() => setUnlocked(null)}><X size={16} /></button>
            </div>

            <div className="stats compact" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))" }}>
              <div className="stat">
                <div className="stathead"><span>领导人{isAdmin ? "（可编辑）" : ""}</span></div>
                {isAdmin ? (
                  <div style={{ display: "flex", gap: 6 }}>
                    <input value={leaderValue} onChange={e => setLeaderValue(e.target.value)} style={{ width: "100%", background: "#0b1524", border: "1px solid var(--line)", borderRadius: 6, padding: "6px", color: "var(--text)" }} />
                    <button type="button" className="gold" style={{ padding: "6px 8px" }} onClick={saveLeader}><Save size={13} /></button>
                  </div>
                ) : (
                  <strong style={{ fontSize: 16 }}>{unlocked.country?.leader || "未设"}</strong>
                )}
              </div>
              <div className="stat"><div className="stathead"><span>政府制度</span></div><strong style={{ fontSize: 16 }}>{unlocked.country?.government || "未设"}</strong></div>
              <div className="stat"><div className="stathead"><span>科技等级</span></div><strong style={{ fontSize: 18 }}>{Number(unlocked.country?.tech_level || 1).toFixed(1)}</strong></div>
              <div className="stat"><div className="stathead"><span>人口</span></div><strong style={{ fontSize: 18 }}>{Number(unlocked.country?.population || 0).toLocaleString("zh-CN")}</strong></div>
              <div className="stat"><div className="stathead"><span>GDP</span></div><strong style={{ fontSize: 18 }}>{Number(unlocked.country?.gdp || 0).toLocaleString("zh-CN")}</strong></div>
              <div className="stat"><div className="stathead"><span>国库</span></div><strong style={{ fontSize: 18 }}>{Number(unlocked.country?.treasury || 0).toLocaleString("zh-CN")}</strong></div>
              <div className="stat"><div className="stathead"><span>财政收入 / 支出</span></div><strong style={{ fontSize: 14 }}>{Number(unlocked.country?.income || 0).toLocaleString("zh-CN")} / {Number(unlocked.country?.expense || 0).toLocaleString("zh-CN")}</strong></div>
            </div>

            <div className="panel" style={{ marginTop: 14 }}>
              <h2>国防与外交摘要（仅本国可见）</h2>
              <div className="stats compact" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))" }}>
                <div className="stat"><div className="stathead"><span>本国总兵力</span><Shield size={14} /></div><strong style={{ fontSize: 18 }}>{unlockedPersonnel.toLocaleString("zh-CN")}</strong></div>
                <div className="stat"><div className="stathead"><span>本国装备总数</span><Shield size={14} /></div><strong style={{ fontSize: 18 }}>{unlockedEquipTotal.toLocaleString("zh-CN")}</strong></div>
                <div className="stat"><div className="stathead"><span>盟友 / 友好</span><Handshake size={14} /></div><strong style={{ fontSize: 18 }}>{unlockedSummary?.allies || 0}</strong></div>
                <div className="stat"><div className="stathead"><span>敌对 / 冲突</span></div><strong style={{ fontSize: 18 }}>{unlockedSummary?.hostile || 0}</strong></div>
              </div>
            </div>

            <div className="panel" style={{ marginTop: 14 }}>
              <h2>国家年度报告摘要</h2>
              <p style={{ margin: "6px 0", lineHeight: 1.8 }}>
                {unlocked.country?.name} 为 {unlocked.country?.government || "未定政体"} 国家，首都 {capitalOf(unlocked.country?.id)?.name || unlocked.country?.capital || "未设"}，领导人 {unlocked.country?.leader || "未设"}。
                当前人口 {Number(unlocked.country?.population || 0).toLocaleString("zh-CN")}，GDP {Number(unlocked.country?.gdp || 0).toLocaleString("zh-CN")}，国库余额 {Number(unlocked.country?.treasury || 0).toLocaleString("zh-CN")}。
                本国军队总兵力 {unlockedPersonnel.toLocaleString("zh-CN")} 人，装备总数 {unlockedEquipTotal.toLocaleString("zh-CN")}；外交上盟友/友好 {unlockedSummary?.allies || 0} 个，敌对/冲突 {unlockedSummary?.hostile || 0} 个，贸易关系 {unlockedSummary?.trade || 0} 个。
                当前正在推进的政策共 {unlocked.policies?.length || 0} 项。
              </p>
            </div>

            <div className="panel" style={{ marginTop: 14 }}>
              <h2>本国城市与城防</h2>
              <ShowMore items={unlocked.cities || []} limit={6} render={(ct: any) => (
                <div className="listrow" key={ct.id}>
                  <span>
                    <b>{ct.name}</b>{ct.is_capital && <span className="cc-rank" style={{ marginLeft: 6 }}>（首都）</span>}
                    <span className="hint" style={{ marginLeft: 8 }}>{ct.level}</span>
                  </span>
                  <span className="hint">城防 {Number(ct.fortification || 0)} · 人口 {Number(ct.population || 0).toLocaleString("zh-CN")}</span>
                </div>
              )} />
              {!(unlocked.cities || []).length && <div className="hint">尚未建立城市。</div>}
            </div>

            <div className="panel" style={{ marginTop: 14 }}>
              <h2>本国相关军事冲突</h2>
              <ShowMore items={unlocked.conflicts || []} limit={6} render={(mc: any) => (
                <div className="listrow" key={mc.id}>
                  <span><b>{mc.name}</b>（{mc.status}）</span>
                  <span className="hint">伤亡：{Number(mc.casualty_attacker || 0).toLocaleString("zh-CN")} / {Number(mc.casualty_defender || 0).toLocaleString("zh-CN")}</span>
                </div>
              )} />
              {!(unlocked.conflicts || []).length && <div className="hint">暂无相关军事冲突。</div>}
            </div>

            <div className="panel" style={{ marginTop: 14 }}>
              <h2>本国军队列表</h2>
              <ShowMore items={unlockedForces} limit={6} render={(f: any) => (
                <div className="listrow" key={f.id}>
                  <span><b>{f.name}</b>（{f.branch}）</span>
                  <span className="hint">兵力 {Number(f.personnel || 0).toLocaleString("zh-CN")} · 粮草 {Number(f.supply ?? 80)}% · 训练 {Number(f.training ?? 60)}% · {f.status}</span>
                </div>
              )} />
              {!unlockedForces.length && <div className="hint">暂无军队组织记录。</div>}
            </div>

            <div className="panel" style={{ marginTop: 14 }}>
              <h2>本国装备档案</h2>
              <ShowMore items={unlockedEquipment} limit={6} render={(x: any) => (
                <div className="listrow" key={x.id}>
                  <span><b>{x.name}</b>（{x.category}）</span>
                  <span className="hint">数量 {Number(x.quantity || 0).toLocaleString("zh-CN")} · {x.status}</span>
                </div>
              )} />
              {!unlockedEquipment.length && <div className="hint">暂无装备档案。</div>}
            </div>

            <div className="panel" style={{ marginTop: 14 }}>
              <h2>本国国防预算</h2>
              <ShowMore items={unlockedBudgets} limit={6} render={(b: any) => (
                <div className="listrow" key={b.id}>
                  <span><b>{b.year}</b></span>
                  <span className="hint">批准 {Number(b.approved_budget || 0).toLocaleString("zh-CN")} · 实际支出 {Number(b.actual_spent || 0).toLocaleString("zh-CN")}</span>
                </div>
              )} />
              {!unlockedBudgets.length && <div className="hint">暂无国防预算记录。</div>}
            </div>

            <div className="panel" style={{ marginTop: 14 }}>
              <h2>本国条约与国际组织</h2>
              <ShowMore items={unlocked.agreements || []} limit={6} render={(a: any) => (
                <div className="listrow" key={a.id}>
                  <span><b>{a.name}</b>（{a.kind} · {a.status}）</span>
                  <span className="hint">签署：{a.signed_date || "未设"}</span>
                </div>
              )} />
              {!(unlocked.agreements || []).length && <div className="hint">尚未参与条约或国际组织。</div>}
            </div>

            <div className="panel" style={{ marginTop: 14 }}>
              <h2>该国外交关系</h2>
              <ShowMore items={unlockedRelations} limit={6} render={(r: any) => {
                const otherId = r.country_a_id === unlocked.country.id ? r.country_b_id : r.country_a_id;
                const otherName = countries.find(c => c.id === otherId)?.name || "未知国家";
                return (
                  <div className="listrow" key={r.id}>
                    <span><b>{otherName}</b> · {r.relation_type}</span>
                    <span className="hint">贸易：{r.trade_status} · 军事：{r.military_status}</span>
                  </div>
                );
              }} />
              {!unlockedRelations.length && <div className="hint">暂无外交关系记录。</div>}
            </div>

            <div className="panel" style={{ marginTop: 14 }}>
              <h2>国家历史大事记</h2>
              <ShowMore items={unlocked.events || []} limit={6} render={(e: any) => (
                <div className="timeline" key={e.id}>
                  <i />
                  <div>
                    <b>{e.title}</b>
                    <small>{e.event_date || "日期未设"}</small>
                    <p>{e.body}</p>
                  </div>
                </div>
              )} />
              {!(unlocked.events || []).length && <div className="hint">暂无相关历史事件。</div>}
            </div>

            <div className="panel" style={{ marginTop: 14 }}>
              <h2>内部资料</h2>
              {!isAdmin && (
                <>
                  {unlocked.internal?.government_details && <p><b>政府详情：</b>{unlocked.internal.government_details}</p>}
                  {unlocked.internal?.economy_details && <p><b>经济详情：</b>{unlocked.internal.economy_details}</p>}
                  {unlocked.internal?.population_details && <p><b>人口详情：</b>{unlocked.internal.population_details}</p>}
                  {unlocked.internal?.internal_notes && <p><b>内部备注：</b>{unlocked.internal.internal_notes}</p>}
                  {!unlocked.internal && <p className="hint">管理员尚未填写内部扩展资料。</p>}
                </>
              )}
              {isAdmin && (
                <>
                  <label className="field">政府详情<textarea rows={2} value={internalForm.government_details} onChange={e => setInternalForm({ ...internalForm, government_details: e.target.value })} /></label>
                  <label className="field">经济详情<textarea rows={2} value={internalForm.economy_details} onChange={e => setInternalForm({ ...internalForm, economy_details: e.target.value })} /></label>
                  <label className="field">人口详情<textarea rows={2} value={internalForm.population_details} onChange={e => setInternalForm({ ...internalForm, population_details: e.target.value })} /></label>
                  <label className="field">内部备注<textarea rows={2} value={internalForm.internal_notes} onChange={e => setInternalForm({ ...internalForm, internal_notes: e.target.value })} /></label>
                  <div className="actions"><button className="gold" onClick={saveInternal}><Save size={14} />保存内部资料</button></div>
                </>
              )}
            </div>

            {isAdmin && (
              <div className="panel" style={{ marginTop: 14 }}>
                <h2>设置/重置国家通行码（仅管理员）</h2>
                <p className="hint">通行码只用于观看本国面板和使用外交通讯，不能编辑任何资料。</p>
                <div className="actions">
                  <input type="text" value={newPass} onChange={e => setNewPass(e.target.value)} placeholder="输入新通行码（至少4位）" style={{ background: "#0b1524", border: "1px solid var(--line)", borderRadius: 6, padding: "8px", color: "var(--text)" }} />
                  <button className="gold" onClick={savePassport}><Lock size={14} />保存通行码</button>
                </div>
              </div>
            )}

            <div className="panel" style={{ marginTop: 14 }}>
              <h2>政策列表与进度</h2>
              <ShowMore items={unlocked.policies || []} limit={6} render={(p: any) => (
                <div className="listrow" key={p.id} style={{ alignItems: "flex-start", gap: 10 }}>
                  <div style={{ flex: 1 }}>
                    <b>{p.title}</b> <span className="hint">[{p.category} · {p.status}]</span>
                    <div style={{ height: 7, background: "#0b1524", borderRadius: 4, margin: "6px 0", overflow: "hidden" }}>
                      <div style={{ width: `${Math.max(0, Math.min(100, Number(p.progress || 0)))}%`, height: "100%", background: "var(--gold)" }} />
                    </div>
                    <div className="hint">进度 {p.progress || 0}% {p.description ? "· " + p.description : ""}</div>
                  </div>
                  {isAdmin && <button className="danger" style={{ padding: "4px 8px" }} onClick={() => deletePolicy(p.id)}><Trash2 size={13} /></button>}
                </div>
              )} />
              {!unlocked.policies?.length && <div className="hint">暂无政策。</div>}
              {isAdmin && (
                <form onSubmit={addPolicy} style={{ marginTop: 12, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
                  <div className="formgrid">
                    <label className="field">政策名称<input required value={policyForm.title} onChange={e => setPolicyForm({ ...policyForm, title: e.target.value })} /></label>
                    <label className="field">类别<input value={policyForm.category} onChange={e => setPolicyForm({ ...policyForm, category: e.target.value })} /></label>
                    <label className="field">状态<input value={policyForm.status} onChange={e => setPolicyForm({ ...policyForm, status: e.target.value })} /></label>
                    <label className="field">进度 %<input type="number" min={0} max={100} value={policyForm.progress} onChange={e => setPolicyForm({ ...policyForm, progress: e.target.value as any })} /></label>
                  </div>
                  <label className="field">说明<input value={policyForm.description} onChange={e => setPolicyForm({ ...policyForm, description: e.target.value })} /></label>
                  <button className="gold" style={{ marginTop: 8 }}><Plus size={14} />添加政策</button>
                </form>
              )}
            </div>

            <CountryChat countryId={unlocked.country.id} passcode={unlockCode} countries={countries} />
          </div>
        </div>
      )}
    </>
  );
}
