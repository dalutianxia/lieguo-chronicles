"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Shield, Plus, Trash2, Save, X } from "lucide-react";

type CountryLite = { id: string; name: string };
type Force = { id: string; country_id: string; branch: string; name: string; personnel: number; commander: string | null; status: string; description: string | null };
type Equipment = { id: string; country_id: string; name: string; category: string; quantity: number; status: string; description: string | null };
type Budget = { id: string; country_id: string; year: string; approved_budget: number; actual_spent: number; description: string | null };
type Conflict = { id: string; name: string; status: string; start_date: string | null; end_date: string | null; attacker_id: string | null; defender_id: string | null; casualty_attacker: number; casualty_defender: number; description: string | null };

const branches = ["陆军", "海军", "空军", "海军陆战队", "边防部队", "预备役", "其他"];
const equipCats = ["陆军装备", "海军舰艇", "空军战机", "导弹/防空", "后勤车辆", "通信/雷达", "常规装备"];
const conflictStatus = ["进行中", "停火", "已结束", "僵持"];

export default function MilitaryPanel({ countries, isAdmin, onReload }: { countries: CountryLite[]; isAdmin: boolean; onReload: () => Promise<void> | void }) {
  const [forces, setForces] = useState<Force[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [tab, setTab] = useState<"forces" | "equipment" | "budgets" | "conflicts">("forces");
  const [filterCountry, setFilterCountry] = useState("");
  const [modal, setModal] = useState<"" | "force" | "equipment" | "budget" | "conflict">("");
  const [editing, setEditing] = useState<string | null>(null);
  const [forceForm, setForceForm] = useState({ country_id: "", branch: "陆军", name: "", personnel: 0, commander: "", status: "现役", description: "" });
  const [equipForm, setEquipForm] = useState({ country_id: "", name: "", category: "常规装备", quantity: 0, status: "可用", description: "" });
  const [budgetForm, setBudgetForm] = useState({ country_id: "", year: "本年度", approved_budget: 0, actual_spent: 0, description: "" });
  const [conflictForm, setConflictForm] = useState({ name: "", status: "进行中", start_date: "", end_date: "", attacker_id: "", defender_id: "", casualty_attacker: 0, casualty_defender: 0, description: "" });

  const nameOf = (id: string | null) => id ? (countries.find(c => c.id === id)?.name || "未知国家") : "未指定";

  async function loadAll() {
    const [f, e, b, c] = await Promise.all([
      supabase.from("military_forces").select("*").order("created_at", { ascending: false }),
      supabase.from("military_equipment").select("*").order("created_at", { ascending: false }),
      supabase.from("military_budgets").select("*").order("created_at", { ascending: false }),
      supabase.from("military_conflicts").select("*").order("created_at", { ascending: false })
    ]);
    if (!f.error) setForces(f.data || []);
    if (!e.error) setEquipment(e.data || []);
    if (!b.error) setBudgets(b.data || []);
    if (!c.error) setConflicts(c.data || []);
  }

  useEffect(() => { if (isAdmin) loadAll(); }, [isAdmin]);

  const stats = useMemo(() => ({
    totalPersonnel: forces.reduce((a, f) => a + Number(f.personnel || 0), 0),
    totalEquip: equipment.reduce((a, e) => a + Number(e.quantity || 0), 0),
    totalApproved: budgets.reduce((a, b) => a + Number(b.approved_budget || 0), 0),
    totalSpent: budgets.reduce((a, b) => a + Number(b.actual_spent || 0), 0),
    totalConflicts: conflicts.length,
    activeConflicts: conflicts.filter(c => c.status === "进行中" || c.status === "僵持").length
  }), [forces, equipment, budgets, conflicts]);

  function openForce(f?: Force) {
    setEditing(f?.id || null);
    setForceForm(f ? { country_id: f.country_id, branch: f.branch, name: f.name, personnel: f.personnel, commander: f.commander || "", status: f.status, description: f.description || "" } : { country_id: countries[0]?.id || "", branch: "陆军", name: "", personnel: 0, commander: "", status: "现役", description: "" });
    setModal("force");
  }

  async function saveForce(e: any) {
    e.preventDefault();
    if (!forceForm.country_id || !forceForm.name.trim()) return alert("请选择国家和填写部队名称");
    const payload = { ...forceForm, personnel: Number(forceForm.personnel || 0), updated_at: new Date().toISOString() };
    const res = editing ? await supabase.from("military_forces").update(payload).eq("id", editing) : await supabase.from("military_forces").insert(payload);
    if (res.error) return alert("保存失败：" + res.error.message);
    setModal(""); setEditing(null); await loadAll(); await onReload();
  }

  async function deleteForce(id: string) {
    if (!confirm("确定删除这支部队吗？")) return;
    const r = await supabase.from("military_forces").delete().eq("id", id);
    if (r.error) alert("删除失败：" + r.error.message); else await loadAll();
  }

  function openEquip(x?: Equipment) {
    setEditing(x?.id || null);
    setEquipForm(x ? { country_id: x.country_id, name: x.name, category: x.category, quantity: x.quantity, status: x.status, description: x.description || "" } : { country_id: countries[0]?.id || "", name: "", category: "常规装备", quantity: 0, status: "可用", description: "" });
    setModal("equipment");
  }

  async function saveEquip(e: any) {
    e.preventDefault();
    if (!equipForm.country_id || !equipForm.name.trim()) return alert("请选择国家和填写装备名称");
    const payload = { ...equipForm, quantity: Number(equipForm.quantity || 0), updated_at: new Date().toISOString() };
    const res = editing ? await supabase.from("military_equipment").update(payload).eq("id", editing) : await supabase.from("military_equipment").insert(payload);
    if (res.error) return alert("保存失败：" + res.error.message);
    setModal(""); setEditing(null); await loadAll(); await onReload();
  }

  async function deleteEquip(id: string) {
    if (!confirm("确定删除这条装备档案吗？")) return;
    const r = await supabase.from("military_equipment").delete().eq("id", id);
    if (r.error) alert("删除失败：" + r.error.message); else await loadAll();
  }

  function openBudget(x?: Budget) {
    setEditing(x?.id || null);
    setBudgetForm(x ? { country_id: x.country_id, year: x.year, approved_budget: x.approved_budget, actual_spent: x.actual_spent, description: x.description || "" } : { country_id: countries[0]?.id || "", year: "本年度", approved_budget: 0, actual_spent: 0, description: "" });
    setModal("budget");
  }

  async function saveBudget(e: any) {
    e.preventDefault();
    if (!budgetForm.country_id) return alert("请选择国家");
    const payload = { ...budgetForm, approved_budget: Number(budgetForm.approved_budget || 0), actual_spent: Number(budgetForm.actual_spent || 0), updated_at: new Date().toISOString() };
    const res = editing ? await supabase.from("military_budgets").update(payload).eq("id", editing) : await supabase.from("military_budgets").insert(payload);
    if (res.error) return alert("保存失败：" + res.error.message);
    setModal(""); setEditing(null); await loadAll(); await onReload();
  }

  async function deleteBudget(id: string) {
    if (!confirm("确定删除这条国防预算记录吗？")) return;
    const r = await supabase.from("military_budgets").delete().eq("id", id);
    if (r.error) alert("删除失败：" + r.error.message); else await loadAll();
  }

  function openConflict(c?: Conflict) {
    setEditing(c?.id || null);
    setConflictForm(c ? { name: c.name, status: c.status, start_date: c.start_date || "", end_date: c.end_date || "", attacker_id: c.attacker_id || "", defender_id: c.defender_id || "", casualty_attacker: c.casualty_attacker || 0, casualty_defender: c.casualty_defender || 0, description: c.description || "" } : { name: "", status: "进行中", start_date: "", end_date: "", attacker_id: countries[0]?.id || "", defender_id: countries[1]?.id || "", casualty_attacker: 0, casualty_defender: 0, description: "" });
    setModal("conflict");
  }

  async function saveConflict(e: any) {
    e.preventDefault();
    if (!conflictForm.name.trim()) return alert("请填写冲突名称");
    if (conflictForm.attacker_id && conflictForm.attacker_id === conflictForm.defender_id) return alert("进攻方和防御方不能是同一国家");
    const payload = {
      name: conflictForm.name.trim(),
      status: conflictForm.status,
      start_date: conflictForm.start_date || null,
      end_date: conflictForm.end_date || null,
      attacker_id: conflictForm.attacker_id || null,
      defender_id: conflictForm.defender_id || null,
      casualty_attacker: Number(conflictForm.casualty_attacker || 0),
      casualty_defender: Number(conflictForm.casualty_defender || 0),
      description: conflictForm.description || "",
      updated_at: new Date().toISOString()
    };
    const res = editing ? await supabase.from("military_conflicts").update(payload).eq("id", editing) : await supabase.from("military_conflicts").insert(payload);
    if (res.error) return alert("保存失败：" + res.error.message);
    setModal(""); setEditing(null); await loadAll(); await onReload();
  }

  async function deleteConflict(id: string) {
    if (!confirm("确定删除这条军事冲突记录吗？")) return;
    const r = await supabase.from("military_conflicts").delete().eq("id", id);
    if (r.error) alert("删除失败：" + r.error.message); else await loadAll();
  }

  const money = (n: any) => Number(n || 0).toLocaleString("zh-CN");

  if (!isAdmin) {
    return <div className="panel">
      <h2>军事国防档案</h2>
      <div className="empty"><Shield size={28} /><span>军事档案仅管理员可查看。各国领导人请前往“国家面板”，输入本国通行码后查看本国军力、装备与国防预算。</span></div>
    </div>;
  }

  return (
    <div>
      <div className="stats" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))" }}>
        <div className="stat"><div className="stathead"><span>总兵力</span><Shield size={15} /></div><strong>{money(stats.totalPersonnel)}</strong><small>各军种人数合计</small></div>
        <div className="stat"><div className="stathead"><span>装备总数</span></div><strong>{money(stats.totalEquip)}</strong><small>装备档案数量汇总</small></div>
        <div className="stat"><div className="stathead"><span>军事冲突</span></div><strong>{money(stats.activeConflicts)}/{money(stats.totalConflicts)}</strong><small>进行中 / 总数</small></div>
        <div className="stat"><div className="stathead"><span>批准国防预算</span></div><strong>{money(stats.totalApproved)}</strong><small>年度预算合计</small></div>
      </div>

      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panelhead">
          <h2>军事国防档案</h2>
          <div className="toolbar" style={{ marginTop: 0 }}>
            <button className={tab === "forces" ? "gold" : "secondary"} onClick={() => setTab("forces")}>军队组织</button>
            <button className={tab === "equipment" ? "gold" : "secondary"} onClick={() => setTab("equipment")}>装备档案</button>
            <button className={tab === "budgets" ? "gold" : "secondary"} onClick={() => setTab("budgets")}>国防预算</button>
            <button className={tab === "conflicts" ? "gold" : "secondary"} onClick={() => setTab("conflicts")}>军事冲突</button>
            <select value={filterCountry} onChange={e => setFilterCountry(e.target.value)} style={{ background: "#0b1524", border: "1px solid var(--line)", borderRadius: 6, padding: "7px", color: "var(--text)" }}>
              <option value="">全部国家</option>
              {countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {isAdmin && tab === "forces" && <button className="gold" onClick={() => openForce()}><Plus size={14} />新增部队</button>}
            {isAdmin && tab === "equipment" && <button className="gold" onClick={() => openEquip()}><Plus size={14} />新增装备</button>}
            {isAdmin && tab === "budgets" && <button className="gold" onClick={() => openBudget()}><Plus size={14} />新增预算</button>}
            {isAdmin && tab === "conflicts" && <button className="gold" onClick={() => openConflict()}><Plus size={14} />新增冲突</button>}
          </div>
        </div>

        {tab === "forces" && (
          <div className="tablewrap">
            <table>
              <thead><tr><th>国家</th><th>军种</th><th>部队名称</th><th>兵力</th><th>指挥官</th><th>状态</th><th>说明</th>{isAdmin && <th>操作</th>}</tr></thead>
              <tbody>
                {forces.filter(f => !filterCountry || f.country_id === filterCountry).map(f => (
                  <tr key={f.id}>
                    <td><b>{nameOf(f.country_id)}</b></td>
                    <td>{f.branch}</td>
                    <td>{f.name}</td>
                    <td>{money(f.personnel)}</td>
                    <td>{f.commander || "—"}</td>
                    <td>{f.status}</td>
                    <td style={{ maxWidth: 240, whiteSpace: "normal" }}>{f.description || "—"}</td>
                    {isAdmin && <td><div style={{ display: "flex", gap: 6 }}><button className="secondary" style={{ padding: "5px 8px" }} onClick={() => openForce(f)}><Save size={13} /></button><button className="danger" style={{ padding: "5px 8px" }} onClick={() => deleteForce(f.id)}><Trash2 size={13} /></button></div></td>}
                  </tr>
                ))}
              </tbody>
            </table>
            {!forces.length && <div className="empty"><Shield size={26} /><span>暂无军队组织记录</span></div>}
          </div>
        )}

        {tab === "equipment" && (
          <div className="tablewrap">
            <table>
              <thead><tr><th>国家</th><th>装备名称</th><th>类别</th><th>数量</th><th>状态</th><th>说明</th>{isAdmin && <th>操作</th>}</tr></thead>
              <tbody>
                {equipment.filter(x => !filterCountry || x.country_id === filterCountry).map(x => (
                  <tr key={x.id}>
                    <td><b>{nameOf(x.country_id)}</b></td>
                    <td>{x.name}</td>
                    <td>{x.category}</td>
                    <td>{money(x.quantity)}</td>
                    <td>{x.status}</td>
                    <td style={{ maxWidth: 240, whiteSpace: "normal" }}>{x.description || "—"}</td>
                    {isAdmin && <td><div style={{ display: "flex", gap: 6 }}><button className="secondary" style={{ padding: "5px 8px" }} onClick={() => openEquip(x)}><Save size={13} /></button><button className="danger" style={{ padding: "5px 8px" }} onClick={() => deleteEquip(x.id)}><Trash2 size={13} /></button></div></td>}
                  </tr>
                ))}
              </tbody>
            </table>
            {!equipment.length && <div className="empty"><Shield size={26} /><span>暂无装备档案</span></div>}
          </div>
        )}

        {tab === "budgets" && (
          <div className="tablewrap">
            <table>
              <thead><tr><th>国家</th><th>年度</th><th>批准预算</th><th>实际支出</th><th>说明</th>{isAdmin && <th>操作</th>}</tr></thead>
              <tbody>
                {budgets.filter(b => !filterCountry || b.country_id === filterCountry).map(b => (
                  <tr key={b.id}>
                    <td><b>{nameOf(b.country_id)}</b></td>
                    <td>{b.year}</td>
                    <td>{money(b.approved_budget)}</td>
                    <td>{money(b.actual_spent)}</td>
                    <td style={{ maxWidth: 260, whiteSpace: "normal" }}>{b.description || "—"}</td>
                    {isAdmin && <td><div style={{ display: "flex", gap: 6 }}><button className="secondary" style={{ padding: "5px 8px" }} onClick={() => openBudget(b)}><Save size={13} /></button><button className="danger" style={{ padding: "5px 8px" }} onClick={() => deleteBudget(b.id)}><Trash2 size={13} /></button></div></td>}
                  </tr>
                ))}
              </tbody>
            </table>
            {!budgets.length && <div className="empty"><Shield size={26} /><span>暂无国防预算记录</span></div>}
          </div>
        )}

        {tab === "conflicts" && (
          <div className="tablewrap">
            <table>
              <thead><tr><th>冲突名称</th><th>进攻方</th><th>防御方</th><th>状态</th><th>起止</th><th>伤亡（攻/守）</th><th>说明</th>{isAdmin && <th>操作</th>}</tr></thead>
              <tbody>
                {conflicts.filter(c => !filterCountry || c.attacker_id === filterCountry || c.defender_id === filterCountry).map(c => (
                  <tr key={c.id}>
                    <td><b>{c.name}</b></td>
                    <td>{nameOf(c.attacker_id)}</td>
                    <td>{nameOf(c.defender_id)}</td>
                    <td>{c.status}</td>
                    <td>{c.start_date || "—"} ~ {c.end_date || "—"}</td>
                    <td>{money(c.casualty_attacker)} / {money(c.casualty_defender)}</td>
                    <td style={{ maxWidth: 240, whiteSpace: "normal" }}>{c.description || "—"}</td>
                    {isAdmin && <td><div style={{ display: "flex", gap: 6 }}><button className="secondary" style={{ padding: "5px 8px" }} onClick={() => openConflict(c)}><Save size={13} /></button><button className="danger" style={{ padding: "5px 8px" }} onClick={() => deleteConflict(c.id)}><Trash2 size={13} /></button></div></td>}
                  </tr>
                ))}
              </tbody>
            </table>
            {!conflicts.length && <div className="empty"><Shield size={26} /><span>暂无军事冲突记录</span></div>}
          </div>
        )}
      </div>

      {modal === "force" && (
        <div className="modalback">
          <form className="modal" style={{ width: "min(560px,100%)" }} onSubmit={saveForce}>
            <div className="panelhead"><h2>{editing ? "编辑部队" : "新增部队"}</h2><button type="button" className="textbtn" onClick={() => setModal("")}><X size={16} /></button></div>
            <div className="formgrid">
              <label className="field">国家<select value={forceForm.country_id} onChange={e => setForceForm({ ...forceForm, country_id: e.target.value })}><option value="">请选择</option>{countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <label className="field">军种<select value={forceForm.branch} onChange={e => setForceForm({ ...forceForm, branch: e.target.value })}>{branches.map(b => <option key={b} value={b}>{b}</option>)}</select></label>
              <label className="field">部队名称<input required value={forceForm.name} onChange={e => setForceForm({ ...forceForm, name: e.target.value })} /></label>
              <label className="field">兵力<input type="number" value={forceForm.personnel} onChange={e => setForceForm({ ...forceForm, personnel: e.target.value as any })} /></label>
              <label className="field">指挥官<input value={forceForm.commander} onChange={e => setForceForm({ ...forceForm, commander: e.target.value })} /></label>
              <label className="field">状态<input value={forceForm.status} onChange={e => setForceForm({ ...forceForm, status: e.target.value })} /></label>
            </div>
            <label className="field">说明<textarea rows={2} value={forceForm.description} onChange={e => setForceForm({ ...forceForm, description: e.target.value })} /></label>
            <div className="actions"><button className="gold"><Save size={14} />保存部队</button><button type="button" className="secondary" onClick={() => setModal("")}>取消</button></div>
          </form>
        </div>
      )}

      {modal === "equipment" && (
        <div className="modalback">
          <form className="modal" style={{ width: "min(560px,100%)" }} onSubmit={saveEquip}>
            <div className="panelhead"><h2>{editing ? "编辑装备" : "新增装备"}</h2><button type="button" className="textbtn" onClick={() => setModal("")}><X size={16} /></button></div>
            <div className="formgrid">
              <label className="field">国家<select value={equipForm.country_id} onChange={e => setEquipForm({ ...equipForm, country_id: e.target.value })}><option value="">请选择</option>{countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <label className="field">装备类别<select value={equipForm.category} onChange={e => setEquipForm({ ...equipForm, category: e.target.value })}>{equipCats.map(x => <option key={x} value={x}>{x}</option>)}</select></label>
              <label className="field">装备名称<input required value={equipForm.name} onChange={e => setEquipForm({ ...equipForm, name: e.target.value })} /></label>
              <label className="field">数量<input type="number" value={equipForm.quantity} onChange={e => setEquipForm({ ...equipForm, quantity: e.target.value as any })} /></label>
              <label className="field">状态<input value={equipForm.status} onChange={e => setEquipForm({ ...equipForm, status: e.target.value })} /></label>
            </div>
            <label className="field">说明<textarea rows={2} value={equipForm.description} onChange={e => setEquipForm({ ...equipForm, description: e.target.value })} /></label>
            <div className="actions"><button className="gold"><Save size={14} />保存装备</button><button type="button" className="secondary" onClick={() => setModal("")}>取消</button></div>
          </form>
        </div>
      )}

      {modal === "budget" && (
        <div className="modalback">
          <form className="modal" style={{ width: "min(560px,100%)" }} onSubmit={saveBudget}>
            <div className="panelhead"><h2>{editing ? "编辑国防预算" : "新增国防预算"}</h2><button type="button" className="textbtn" onClick={() => setModal("")}><X size={16} /></button></div>
            <div className="formgrid">
              <label className="field">国家<select value={budgetForm.country_id} onChange={e => setBudgetForm({ ...budgetForm, country_id: e.target.value })}><option value="">请选择</option>{countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <label className="field">年度<input value={budgetForm.year} onChange={e => setBudgetForm({ ...budgetForm, year: e.target.value })} /></label>
              <label className="field">批准预算<input type="number" value={budgetForm.approved_budget} onChange={e => setBudgetForm({ ...budgetForm, approved_budget: e.target.value as any })} /></label>
              <label className="field">实际支出<input type="number" value={budgetForm.actual_spent} onChange={e => setBudgetForm({ ...budgetForm, actual_spent: e.target.value as any })} /></label>
            </div>
            <label className="field">说明<textarea rows={2} value={budgetForm.description} onChange={e => setBudgetForm({ ...budgetForm, description: e.target.value })} /></label>
            <div className="actions"><button className="gold"><Save size={14} />保存预算</button><button type="button" className="secondary" onClick={() => setModal("")}>取消</button></div>
          </form>
        </div>
      )}

      {modal === "conflict" && (
        <div className="modalback">
          <form className="modal" style={{ width: "min(560px,100%)" }} onSubmit={saveConflict}>
            <div className="panelhead"><h2>{editing ? "编辑军事冲突" : "新增军事冲突"}</h2><button type="button" className="textbtn" onClick={() => setModal("")}><X size={16} /></button></div>
            <div className="formgrid">
              <label className="field">冲突名称<input required value={conflictForm.name} onChange={e => setConflictForm({ ...conflictForm, name: e.target.value })} placeholder="例如：南境边境战争" /></label>
              <label className="field">状态<select value={conflictForm.status} onChange={e => setConflictForm({ ...conflictForm, status: e.target.value })}>{conflictStatus.map(s => <option key={s} value={s}>{s}</option>)}</select></label>
              <label className="field">进攻方<select value={conflictForm.attacker_id} onChange={e => setConflictForm({ ...conflictForm, attacker_id: e.target.value })}><option value="">未指定</option>{countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <label className="field">防御方<select value={conflictForm.defender_id} onChange={e => setConflictForm({ ...conflictForm, defender_id: e.target.value })}><option value="">未指定</option>{countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <label className="field">开始时间<input value={conflictForm.start_date} onChange={e => setConflictForm({ ...conflictForm, start_date: e.target.value })} placeholder="例如：1284年秋" /></label>
              <label className="field">结束时间<input value={conflictForm.end_date} onChange={e => setConflictForm({ ...conflictForm, end_date: e.target.value })} placeholder="未结束可留空" /></label>
              <label className="field">进攻方伤亡<input type="number" value={conflictForm.casualty_attacker} onChange={e => setConflictForm({ ...conflictForm, casualty_attacker: e.target.value as any })} /></label>
              <label className="field">防御方伤亡<input type="number" value={conflictForm.casualty_defender} onChange={e => setConflictForm({ ...conflictForm, casualty_defender: e.target.value as any })} /></label>
            </div>
            <label className="field">冲突说明<textarea rows={3} value={conflictForm.description} onChange={e => setConflictForm({ ...conflictForm, description: e.target.value })} /></label>
            <div className="actions"><button className="gold"><Save size={14} />保存冲突</button><button type="button" className="secondary" onClick={() => setModal("")}>取消</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
