"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Handshake, Plus, Trash2, Save, X, Search, ScrollText } from "lucide-react";

type CountryLite = { id: string; name: string; flag_url?: string | null; government?: string | null };
type Relation = {
  id: string; country_a_id: string; country_b_id: string;
  relation_type: string; trade_status: string; military_status: string;
  description: string | null; created_at?: string;
};
type AgreementMember = { country_id: string; role: string | null };
type Agreement = {
  id: string; kind: string; name: string; status: string;
  signed_date: string | null; country_a_id: string | null; country_b_id: string | null;
  description: string | null; members?: AgreementMember[];
};

const relTypes = ["中立", "友好", "盟友", "紧张", "敌对", "贸易伙伴", "附庸国", "宗主国", "交战"];
const tradeTypes = ["无贸易协定", "贸易伙伴", "优惠贸易", "贸易摩擦", "贸易封锁", "制裁"];
const militaryTypes = ["和平", "军事同盟", "共同防御", "边境对峙", "联合演习", "军事冲突"];
const agreementKinds = ["条约", "联盟", "国际组织", "贸易协定", "停战/和平协议", "其他"];
const agreementStatus = ["生效中", "谈判中", "已暂停", "已终止", "已到期"];

export default function DiplomacyPanel({ countries, isAdmin, onReload }: { countries: CountryLite[]; isAdmin: boolean; onReload: () => Promise<void> | void }) {
  const [subTab, setSubTab] = useState<"relations" | "agreements">("relations");
  const [relations, setRelations] = useState<Relation[]>([]);
  const [agreements, setAgreements] = useState<Agreement[]>([]);
  const [query, setQuery] = useState("");
  const [filterType, setFilterType] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ country_a_id: "", country_b_id: "", relation_type: "中立", trade_status: "无贸易协定", military_status: "和平", description: "" });
  const [bIds, setBIds] = useState<string[]>([]);
  const [showAgreementForm, setShowAgreementForm] = useState(false);
  const [editingAgreementId, setEditingAgreementId] = useState<string | null>(null);
  const [agreementForm, setAgreementForm] = useState({ kind: "条约", name: "", status: "生效中", signed_date: "", country_a_id: "", description: "" });
  const [agreementMembers, setAgreementMembers] = useState<string[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  const nameOf = (id: string | null) => id ? (countries.find(c => c.id === id)?.name || "未知国家") : "多边 / 未指定";

  async function loadRelations() {
    const { data, error } = await supabase.from("diplomatic_relations").select("*").order("updated_at", { ascending: false });
    if (!error && data) setRelations(data as Relation[]);
  }

  async function loadAgreements() {
    const { data, error } = await supabase.from("diplomatic_agreements").select("*").order("created_at", { ascending: false });
    if (error) return;
    const res = await supabase.from("diplomatic_agreement_members").select("*");
    const map: Record<string, AgreementMember[]> = {};
    (res.data || []).forEach((m: any) => {
      if (!map[m.agreement_id]) map[m.agreement_id] = [];
      map[m.agreement_id].push({ country_id: m.country_id, role: m.role });
    });
    const list = (data || []) as Agreement[];
    list.forEach(a => {
      const ms = map[a.id] || [];
      if (!ms.length) {
        if (a.country_a_id) ms.push({ country_id: a.country_a_id, role: "发起国" });
        if (a.country_b_id) ms.push({ country_id: a.country_b_id, role: "成员" });
      }
      a.members = ms;
    });
    setAgreements(list);
  }

  useEffect(() => {
    loadRelations();
    loadAgreements();
    supabase.from("history_events").select("*").ilike("title", "%外交%").order("created_at", { ascending: false }).limit(20).then(({ data }) => setHistory(data || []));
  }, []);

  const stats = useMemo(() => ({
    total: relations.length,
    allies: relations.filter(r => ["盟友", "友好"].includes(r.relation_type) || r.military_status === "军事同盟").length,
    hostile: relations.filter(r => ["敌对", "紧张", "交战"].includes(r.relation_type) || r.military_status === "军事冲突").length,
    trade: relations.filter(r => r.trade_status !== "无贸易协定").length,
    agreements: agreements.length,
    activeAgreements: agreements.filter(a => a.status === "生效中").length
  }), [relations, agreements]);

  const filtered = useMemo(() => relations.filter(r => {
    const a = nameOf(r.country_a_id); const b = nameOf(r.country_b_id);
    const hitQuery = !query || (a + " " + b + " " + (r.description || "")).toLowerCase().includes(query.toLowerCase());
    const hitType = !filterType || r.relation_type === filterType;
    return hitQuery && hitType;
  }), [relations, query, filterType, countries]);

  function openNew() {
    setEditingId(null); setNotice("");
    setForm({ country_a_id: countries[0]?.id || "", country_b_id: "", relation_type: "中立", trade_status: "无贸易协定", military_status: "和平", description: "" });
    setBIds([]); setShowForm(true);
  }

  function openEdit(r: Relation) {
    setEditingId(r.id); setNotice("");
    setForm({ country_a_id: r.country_a_id, country_b_id: r.country_b_id, relation_type: r.relation_type, trade_status: r.trade_status, military_status: r.military_status, description: r.description || "" });
    setBIds([r.country_b_id]); setShowForm(true);
  }

  function toggleB(id: string, checked: boolean) {
    setBIds(prev => checked ? Array.from(new Set([...prev, id])) : prev.filter(x => x !== id));
  }

  async function saveRelation(e: any) {
    e.preventDefault();
    if (!form.country_a_id) return alert("请选择国家 A");
    setSaving(true); setNotice("");
    const base = { country_a_id: form.country_a_id, relation_type: form.relation_type, trade_status: form.trade_status, military_status: form.military_status, description: form.description || "", updated_at: new Date().toISOString() };
    try {
      if (editingId) {
        if (!form.country_b_id) throw new Error("请选择国家 B");
        if (form.country_b_id === form.country_a_id) throw new Error("不能选择同一个国家");
        const { error } = await supabase.from("diplomatic_relations").update({ ...base, country_b_id: form.country_b_id }).eq("id", editingId);
        if (error) throw error;
      } else {
        const targets = bIds.filter(id => id !== form.country_a_id);
        if (!targets.length) throw new Error("请至少勾选一个国家 B");
        for (const b of targets) {
          const { data: e1 } = await supabase.from("diplomatic_relations").select("id").eq("country_a_id", form.country_a_id).eq("country_b_id", b).maybeSingle();
          const { data: e2 } = await supabase.from("diplomatic_relations").select("id").eq("country_a_id", b).eq("country_b_id", form.country_a_id).maybeSingle();
          const existing = e1?.id || e2?.id || null;
          if (existing) {
            const { error } = await supabase.from("diplomatic_relations").update(base).eq("id", existing);
            if (error) throw error;
          } else {
            const { error } = await supabase.from("diplomatic_relations").insert({ ...base, country_b_id: b });
            if (error) throw error;
          }
        }
      }
      setShowForm(false); setEditingId(null); setBIds([]);
      await loadRelations(); await onReload();
    } catch (err: any) {
      alert("保存失败：" + (err?.message || String(err)));
    } finally {
      setSaving(false);
    }
  }

  async function deleteRelation(id: string) {
    if (!confirm("确定删除这条外交关系吗？")) return;
    const { error } = await supabase.from("diplomatic_relations").delete().eq("id", id);
    if (error) alert("删除失败：" + error.message); else await loadRelations();
  }

  function openNewAgreement() {
    setEditingAgreementId(null);
    setAgreementForm({ kind: "条约", name: "", status: "生效中", signed_date: "", country_a_id: "", description: "" });
    setAgreementMembers([]);
    setShowAgreementForm(true);
  }

  function openEditAgreement(a: Agreement) {
    setEditingAgreementId(a.id);
    setAgreementForm({
      kind: a.kind, name: a.name, status: a.status,
      signed_date: a.signed_date || "",
      country_a_id: a.country_a_id || "",
      description: a.description || ""
    });
    setAgreementMembers((a.members || []).map(m => m.country_id));
    setShowAgreementForm(true);
  }

  function toggleAgreementMember(id: string, checked: boolean) {
    setAgreementMembers(prev => checked ? Array.from(new Set([...prev, id])) : prev.filter(x => x !== id));
  }

  async function saveAgreement(e: any) {
    e.preventDefault();
    if (!agreementForm.name.trim()) return alert("请填写条约/组织名称");
    if (!agreementMembers.length) return alert("请至少勾选一个参与国家");
    setSaving(true);
    const firstMember = agreementForm.country_a_id && agreementMembers.includes(agreementForm.country_a_id) ? agreementForm.country_a_id : agreementMembers[0];
    const payload = {
      kind: agreementForm.kind,
      name: agreementForm.name.trim(),
      status: agreementForm.status,
      signed_date: agreementForm.signed_date || null,
      country_a_id: firstMember,
      country_b_id: null,
      description: agreementForm.description || "",
      updated_at: new Date().toISOString()
    };
    try {
      let res;
      if (editingAgreementId) {
        res = await supabase.from("diplomatic_agreements").update(payload).eq("id", editingAgreementId);
      } else {
        res = await supabase.from("diplomatic_agreements").insert(payload).select("*").single();
      }
      if (res.error) throw res.error;
      const agreementId = editingAgreementId || res.data?.id;
      if (agreementId) {
        await supabase.from("diplomatic_agreement_members").delete().eq("agreement_id", agreementId);
        const members = agreementMembers.map(cid => ({ agreement_id: agreementId, country_id: cid, role: cid === firstMember ? "发起国" : "成员" }));
        if (members.length) {
          const r = await supabase.from("diplomatic_agreement_members").insert(members);
          if (r.error) throw r.error;
        }
      }
      setShowAgreementForm(false); setEditingAgreementId(null);
      await loadAgreements(); await onReload();
    } catch (err: any) {
      alert("保存失败：" + (err?.message || String(err)));
    } finally {
      setSaving(false);
    }
  }

  async function deleteAgreement(id: string) {
    if (!confirm("确定删除这条条约/国际组织记录吗？")) return;
    await supabase.from("diplomatic_agreement_members").delete().eq("agreement_id", id);
    const { error } = await supabase.from("diplomatic_agreements").delete().eq("id", id);
    if (error) alert("删除失败：" + error.message); else await loadAgreements();
  }

  return (
    <div>
      <div className="stats" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))" }}>
        <div className="stat"><div className="stathead"><span>外交关系总数</span><Handshake size={15} /></div><strong>{stats.total}</strong><small>已记录双边关系</small></div>
        <div className="stat"><div className="stathead"><span>盟友 / 友好</span></div><strong>{stats.allies}</strong><small>政治或军事友好</small></div>
        <div className="stat"><div className="stathead"><span>敌对 / 冲突</span></div><strong>{stats.hostile}</strong><small>紧张、敌对或交战</small></div>
        <div className="stat"><div className="stathead"><span>条约 / 国际组织</span></div><strong>{stats.activeAgreements}/{stats.agreements}</strong><small>生效中 / 总数</small></div>
      </div>

      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panelhead">
          <h2>外交中心</h2>
          <div className="toolbar" style={{ marginTop: 0 }}>
            <button className={subTab === "relations" ? "gold" : "secondary"} onClick={() => setSubTab("relations")}>双边关系</button>
            <button className={subTab === "agreements" ? "gold" : "secondary"} onClick={() => setSubTab("agreements")}>条约与国际组织</button>
            {isAdmin && subTab === "relations" && <button className="gold" onClick={openNew}><Plus size={15} />新增外交关系</button>}
            {isAdmin && subTab === "agreements" && <button className="gold" onClick={openNewAgreement}><Plus size={15} />新增条约/组织</button>}
          </div>
        </div>

        {subTab === "relations" && <>
          <div className="toolbar" style={{ marginTop: 0 }}>
            <div className="search"><Search size={15} /><input placeholder="搜索国家或描述" value={query} onChange={e => setQuery(e.target.value)} /></div>
            <select value={filterType} onChange={e => setFilterType(e.target.value)}>
              <option value="">全部关系类型</option>
              {relTypes.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="tablewrap" style={{ marginTop: 14 }}>
            <table>
              <thead>
                <tr>
                  <th>国家 A</th><th>关系</th><th>国家 B</th><th>贸易状态</th><th>军事状态</th><th>说明</th>
                  {isAdmin && <th>操作</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map(r => (
                  <tr key={r.id}>
                    <td><b>{nameOf(r.country_a_id)}</b></td>
                    <td><span className="rel-badge" style={{ color: ["盟友","友好","贸易伙伴"].includes(r.relation_type) ? "#83c9a5" : ["敌对","交战","紧张"].includes(r.relation_type) ? "#f0a6ae" : ["附庸国","宗主国"].includes(r.relation_type) ? "#e7ca8d" : undefined }}>{r.relation_type}</span></td>
                    <td><b>{nameOf(r.country_b_id)}</b></td>
                    <td>{r.trade_status}</td>
                    <td>{r.military_status}</td>
                    <td style={{ maxWidth: 260, whiteSpace: "normal" }}>{r.description || "—"}</td>
                    {isAdmin && (
                      <td><div style={{ display: "flex", gap: 6 }}>
                        <button className="secondary" style={{ padding: "5px 8px" }} onClick={() => openEdit(r)}><Save size={13} /></button>
                        <button className="danger" style={{ padding: "5px 8px" }} onClick={() => deleteRelation(r.id)}><Trash2 size={13} /></button>
                      </div></td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!filtered.length && <div className="empty"><Handshake size={26} /><span>暂无外交关系记录</span></div>}
        </>}

        {subTab === "agreements" && <>
          <div className="tablewrap" style={{ marginTop: 14 }}>
            <table>
              <thead>
                <tr>
                  <th>类型</th><th>名称</th><th>状态</th><th>签署日期</th><th>参与国家</th><th>说明</th>
                  {isAdmin && <th>操作</th>}
                </tr>
              </thead>
              <tbody>
                {agreements.map(a => {
                  const ms = a.members || [];
                  const countryList = ms.map((m: any) => `${nameOf(m.country_id)}${m.role === "发起国" ? "（发起）" : ""}`).join("、");
                  return (
                    <tr key={a.id}>
                      <td><span className="rel-badge">{a.kind}</span></td>
                      <td><b>{a.name}</b></td>
                      <td>{a.status}</td>
                      <td>{a.signed_date || "—"}</td>
                      <td style={{ maxWidth: 280, whiteSpace: "normal" }}>{countryList || "—"}</td>
                      <td style={{ maxWidth: 240, whiteSpace: "normal" }}>{a.description || "—"}</td>
                      {isAdmin && (
                        <td><div style={{ display: "flex", gap: 6 }}>
                          <button className="secondary" style={{ padding: "5px 8px" }} onClick={() => openEditAgreement(a)}><Save size={13} /></button>
                          <button className="danger" style={{ padding: "5px 8px" }} onClick={() => deleteAgreement(a.id)}><Trash2 size={13} /></button>
                        </div></td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!agreements.length && <div className="empty"><ScrollText size={26} /><span>暂无条约或国际组织记录</span></div>}
        </>}
      </div>

      {isAdmin && (
        <div className="panel" style={{ marginTop: 16 }}>
          <h2>最近外交历史</h2>
          {history.map(h => (
            <div className="timeline" key={h.id}><i /><div><b>{h.title}</b><small>{h.event_date || "日期未设"}</small><p>{h.body}</p></div></div>
          ))}
          {!history.length && <div className="hint">暂无外交历史记录。</div>}
        </div>
      )}

      {showForm && (
        <div className="modalback">
          <form className="modal" style={{ width: "min(600px,100%)" }} onSubmit={saveRelation}>
            <div className="panelhead"><h2>{editingId ? "编辑外交关系" : "新增外交关系（可多选国家）"}</h2><button type="button" className="textbtn" onClick={() => setShowForm(false)}><X size={16} /></button></div>
            <div className="formgrid">
              <label className="field">国家 A
                <select value={form.country_a_id} onChange={e => setForm({ ...form, country_a_id: e.target.value })}>
                  <option value="">请选择</option>
                  {countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              {editingId ? (
                <label className="field">国家 B
                  <select value={form.country_b_id} onChange={e => setForm({ ...form, country_b_id: e.target.value })}>
                    <option value="">请选择</option>
                    {countries.filter(c => c.id !== form.country_a_id).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
              ) : (
                <div className="field">国家 B（可多选）
                  <div style={{ maxHeight: 160, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 6, padding: 8 }}>
                    {countries.filter(c => c.id !== form.country_a_id).map(c => (
                      <label key={c.id} style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12, marginBottom: 4 }}>
                        <input type="checkbox" checked={bIds.includes(c.id)} onChange={e => toggleB(c.id, e.target.checked)} />
                        {c.name}
                      </label>
                    ))}
                    {countries.filter(c => c.id !== form.country_a_id).length === 0 && <div className="hint">暂无其他国家</div>}
                  </div>
                </div>
              )}
              <label className="field">政治/总体关系
                <select value={form.relation_type} onChange={e => setForm({ ...form, relation_type: e.target.value })}>
                  {relTypes.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <label className="field">贸易状态
                <select value={form.trade_status} onChange={e => setForm({ ...form, trade_status: e.target.value })}>
                  {tradeTypes.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <label className="field">军事状态
                <select value={form.military_status} onChange={e => setForm({ ...form, military_status: e.target.value })}>
                  {militaryTypes.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
            </div>
            <label className="field">说明 / 条约内容
              <textarea rows={3} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
            </label>
            {notice && <div className="notice">{notice}</div>}
            <div className="actions">
              <button className="gold" type="submit" disabled={saving}><Save size={14} />{saving ? "保存中…" : "保存外交关系"}</button>
              <button type="button" className="secondary" onClick={() => setShowForm(false)}>取消</button>
            </div>
          </form>
        </div>
      )}

      {showAgreementForm && (
        <div className="modalback">
          <form className="modal" style={{ width: "min(600px,100%)" }} onSubmit={saveAgreement}>
            <div className="panelhead"><h2>{editingAgreementId ? "编辑条约/组织" : "新增条约/组织"}</h2><button type="button" className="textbtn" onClick={() => setShowAgreementForm(false)}><X size={16} /></button></div>
            <div className="formgrid">
              <label className="field">类型
                <select value={agreementForm.kind} onChange={e => setAgreementForm({ ...agreementForm, kind: e.target.value })}>
                  {agreementKinds.map(k => <option key={k} value={k}>{k}</option>)}
                </select>
              </label>
              <label className="field">状态
                <select value={agreementForm.status} onChange={e => setAgreementForm({ ...agreementForm, status: e.target.value })}>
                  {agreementStatus.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <label className="field">名称
                <input required value={agreementForm.name} onChange={e => setAgreementForm({ ...agreementForm, name: e.target.value })} placeholder="例如：大陆互不侵犯条约 / 海洋贸易联盟" />
              </label>
              <label className="field">签署日期
                <input value={agreementForm.signed_date} onChange={e => setAgreementForm({ ...agreementForm, signed_date: e.target.value })} placeholder="例如：1284年秋季" />
              </label>
            </div>

            <div className="field">参与国家（可多选，第一个勾选的作为发起国）
              <div style={{ maxHeight: 200, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 6, padding: 8 }}>
                {countries.map(c => (
                  <label key={c.id} style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12, marginBottom: 4 }}>
                    <input type="checkbox" checked={agreementMembers.includes(c.id)} onChange={e => toggleAgreementMember(c.id, e.target.checked)} />
                    {c.name}
                  </label>
                ))}
                {!countries.length && <div className="hint">暂无国家</div>}
              </div>
            </div>

            <label className="field">说明 / 成员 / 条款
              <textarea rows={3} value={agreementForm.description} onChange={e => setAgreementForm({ ...agreementForm, description: e.target.value })} />
            </label>

            <div className="actions">
              <button className="gold" type="submit" disabled={saving}><Save size={14} />{saving ? "保存中…" : "保存条约/组织"}</button>
              <button type="button" className="secondary" onClick={() => setShowAgreementForm(false)}>取消</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
