"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Handshake, Plus, Trash2, Save, X, Search, ScrollText } from "lucide-react";
import ShowMore from "./ShowMore";

type CountryLite = { id: string; name: string; flag_url?: string | null; government?: string | null };
type Relation = {
  id: string;
  country_a_id: string;
  country_b_id: string;
  relation_type: string;
  trade_status: string;
  military_status: string;
  description: string | null;
  created_at?: string;
};
type Agreement = {
  id: string;
  kind: string;
  name: string;
  status: string;
  signed_date: string | null;
  country_a_id: string | null;
  country_b_id: string | null;
  description: string | null;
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
  const [agreementQuery, setAgreementQuery] = useState("");
  const [filterType, setFilterType] = useState("");
  const [showAllRelations, setShowAllRelations] = useState(false);
  const [showAllAgreements, setShowAllAgreements] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    country_a_id: "",
    country_b_id: "",
    relation_type: "中立",
    trade_status: "无贸易协定",
    military_status: "和平",
    description: ""
  });
  const [showAgreementForm, setShowAgreementForm] = useState(false);
  const [editingAgreementId, setEditingAgreementId] = useState<string | null>(null);
  const [agreementForm, setAgreementForm] = useState({
    kind: "条约",
    name: "",
    status: "生效中",
    signed_date: "",
    country_a_id: "",
    country_b_id: "",
    description: ""
  });
  const [history, setHistory] = useState<any[]>([]);

  const nameOf = (id: string | null) => id ? (countries.find(c => c.id === id)?.name || "未知国家") : "多边 / 未指定";

  async function loadRelations() {
    const { data, error } = await supabase.from("diplomatic_relations").select("*").order("updated_at", { ascending: false });
    if (!error && data) setRelations(data as Relation[]);
  }

  async function loadAgreements() {
    const { data, error } = await supabase.from("diplomatic_agreements").select("*").order("created_at", { ascending: false });
    if (!error && data) setAgreements(data as Agreement[]);
  }

  useEffect(() => {
    loadRelations();
    loadAgreements();
    supabase
      .from("history_events")
      .select("*")
      .ilike("title", "%外交%")
      .order("created_at", { ascending: false })
      .limit(20)
      .then(({ data }) => setHistory(data || []));
  }, []);

  const stats = useMemo(() => ({
    total: relations.length,
    allies: relations.filter(r => ["盟友", "友好"].includes(r.relation_type) || r.military_status === "军事同盟").length,
    hostile: relations.filter(r => ["敌对", "紧张", "交战"].includes(r.relation_type) || r.military_status === "军事冲突").length,
    trade: relations.filter(r => r.trade_status !== "无贸易协定").length,
    agreements: agreements.length,
    activeAgreements: agreements.filter(a => a.status === "生效中").length
  }), [relations, agreements]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return relations.filter(r => {
      const a = nameOf(r.country_a_id);
      const b = nameOf(r.country_b_id);
      const hitQuery = !q || (a + " " + b + " " + (r.description || "")).toLowerCase().includes(q);
      const hitType = !filterType || r.relation_type === filterType;
      return hitQuery && hitType;
    });
  }, [relations, query, filterType, countries]);

  const filteredAgreements = useMemo(() => {
    const q = agreementQuery.trim().toLowerCase();
    return agreements.filter(a => {
      const text = (a.name + " " + a.kind + " " + a.status + " " + (a.description || "") + " " + nameOf(a.country_a_id) + " " + nameOf(a.country_b_id)).toLowerCase();
      return !q || text.includes(q);
    });
  }, [agreements, agreementQuery, countries]);

  const visibleRelations = showAllRelations ? filtered : filtered.slice(0, 6);
  const visibleAgreements = showAllAgreements ? filteredAgreements : filteredAgreements.slice(0, 6);

  function openNew() {
    setEditingId(null);
    setForm({
      country_a_id: countries[0]?.id || "",
      country_b_id: countries[1]?.id || "",
      relation_type: "中立",
      trade_status: "无贸易协定",
      military_status: "和平",
      description: ""
    });
    setShowForm(true);
  }

  function openEdit(r: Relation) {
    setEditingId(r.id);
    setForm({
      country_a_id: r.country_a_id,
      country_b_id: r.country_b_id,
      relation_type: r.relation_type,
      trade_status: r.trade_status,
      military_status: r.military_status,
      description: r.description || ""
    });
    setShowForm(true);
  }

  async function saveRelation(e: any) {
    e.preventDefault();
    if (!form.country_a_id || !form.country_b_id) return alert("请选择两个国家");
    if (form.country_a_id === form.country_b_id) return alert("不能选择同一个国家");

    const payload = {
      ...form,
      description: form.description || "",
      updated_at: new Date().toISOString()
    };

    let targetId = editingId;
    if (!targetId) {
      const { data: e1 } = await supabase.from("diplomatic_relations").select("id").eq("country_a_id", form.country_a_id).eq("country_b_id", form.country_b_id).maybeSingle();
      const { data: e2 } = await supabase.from("diplomatic_relations").select("id").eq("country_a_id", form.country_b_id).eq("country_b_id", form.country_a_id).maybeSingle();
      targetId = e1?.id || e2?.id || null;
    }

    let error;
    if (targetId) {
      ({ error } = await supabase.from("diplomatic_relations").update(payload).eq("id", targetId));
    } else {
      ({ error } = await supabase.from("diplomatic_relations").insert(payload));
    }

    if (error) {
      alert("保存失败：" + error.message);
      return;
    }
    setShowForm(false);
    setEditingId(null);
    await loadRelations();
    await onReload();
  }

  async function deleteRelation(id: string) {
    if (!confirm("确定删除这条外交关系吗？")) return;
    const { error } = await supabase.from("diplomatic_relations").delete().eq("id", id);
    if (error) alert("删除失败：" + error.message);
    else await loadRelations();
  }

  function openNewAgreement() {
    setEditingAgreementId(null);
    setAgreementForm({
      kind: "条约",
      name: "",
      status: "生效中",
      signed_date: "",
      country_a_id: countries[0]?.id || "",
      country_b_id: countries[1]?.id || "",
      description: ""
    });
    setShowAgreementForm(true);
  }

  function openEditAgreement(a: Agreement) {
    setEditingAgreementId(a.id);
    setAgreementForm({
      kind: a.kind,
      name: a.name,
      status: a.status,
      signed_date: a.signed_date || "",
      country_a_id: a.country_a_id || "",
      country_b_id: a.country_b_id || "",
      description: a.description || ""
    });
    setShowAgreementForm(true);
  }

  async function saveAgreement(e: any) {
    e.preventDefault();
    if (!agreementForm.name.trim()) return alert("请填写条约/组织名称");
    const payload = {
      kind: agreementForm.kind,
      name: agreementForm.name.trim(),
      status: agreementForm.status,
      signed_date: agreementForm.signed_date || null,
      country_a_id: agreementForm.country_a_id || null,
      country_b_id: agreementForm.country_b_id || null,
      description: agreementForm.description || "",
      updated_at: new Date().toISOString()
    };
    const res = editingAgreementId
      ? await supabase.from("diplomatic_agreements").update(payload).eq("id", editingAgreementId)
      : await supabase.from("diplomatic_agreements").insert(payload);
    if (res.error) return alert("保存失败：" + res.error.message);
    setShowAgreementForm(false);
    setEditingAgreementId(null);
    await loadAgreements();
    await onReload();
  }

  async function deleteAgreement(id: string) {
    if (!confirm("确定删除这条条约/国际组织记录吗？")) return;
    const { error } = await supabase.from("diplomatic_agreements").delete().eq("id", id);
    if (error) alert("删除失败：" + error.message);
    else await loadAgreements();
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
                  <th>国家 A</th>
                  <th>关系</th>
                  <th>国家 B</th>
                  <th>贸易状态</th>
                  <th>军事状态</th>
                  <th>说明</th>
                  {isAdmin && <th>操作</th>}
                </tr>
              </thead>
              <tbody>
                {visibleRelations.map(r => (
                  <tr key={r.id}>
                    <td><b>{nameOf(r.country_a_id)}</b></td>
                    <td><span className="rel-badge" style={{ color: ["盟友","友好","贸易伙伴"].includes(r.relation_type) ? "#83c9a5" : ["敌对","交战","紧张"].includes(r.relation_type) ? "#f0a6ae" : ["附庸国","宗主国"].includes(r.relation_type) ? "#e7ca8d" : undefined }}>{r.relation_type}</span></td>
                    <td><b>{nameOf(r.country_b_id)}</b></td>
                    <td>{r.trade_status}</td>
                    <td>{r.military_status}</td>
                    <td style={{ maxWidth: 260, whiteSpace: "normal" }}>{r.description || "—"}</td>
                    {isAdmin && (
                      <td>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button className="secondary" style={{ padding: "5px 8px" }} onClick={() => openEdit(r)}><Save size={13} /></button>
                          <button className="danger" style={{ padding: "5px 8px" }} onClick={() => deleteRelation(r.id)}><Trash2 size={13} /></button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {filtered.length > 6 && (
                  <tr><td colSpan={isAdmin ? 7 : 6}><button type="button" className="secondary" style={{ marginTop: 6, padding: "4px 10px", fontSize: 12 }} onClick={() => setShowAllRelations(!showAllRelations)}>{showAllRelations ? "收起 ▲" : `展开其余 ${filtered.length - 6} 项 ▼`}</button></td></tr>
                )}
              </tbody>
            </table>
          </div>

          {!filtered.length && <div className="empty"><Handshake size={26} /><span>暂无外交关系记录</span></div>}
        </>}

        {subTab === "agreements" && <>
          <div className="toolbar" style={{ marginTop: 0, marginBottom: 12 }}>
            <div className="search"><Search size={15} /><input placeholder="搜索条约/组织/国家" value={agreementQuery} onChange={e => setAgreementQuery(e.target.value)} /></div>
          </div>
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>类型</th>
                  <th>名称</th>
                  <th>状态</th>
                  <th>签署日期</th>
                  <th>相关国家 / 范围</th>
                  <th>说明</th>
                  {isAdmin && <th>操作</th>}
                </tr>
              </thead>
              <tbody>
                {visibleAgreements.map(a => (
                  <tr key={a.id}>
                    <td><span className="rel-badge">{a.kind}</span></td>
                    <td><b>{a.name}</b></td>
                    <td>{a.status}</td>
                    <td>{a.signed_date || "—"}</td>
                    <td>{nameOf(a.country_a_id)}{a.country_b_id ? " ↔ " + nameOf(a.country_b_id) : ""}</td>
                    <td style={{ maxWidth: 260, whiteSpace: "normal" }}>{a.description || "—"}</td>
                    {isAdmin && (
                      <td>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button className="secondary" style={{ padding: "5px 8px" }} onClick={() => openEditAgreement(a)}><Save size={13} /></button>
                          <button className="danger" style={{ padding: "5px 8px" }} onClick={() => deleteAgreement(a.id)}><Trash2 size={13} /></button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {filteredAgreements.length > 6 && (
                  <tr><td colSpan={isAdmin ? 7 : 6}><button type="button" className="secondary" style={{ marginTop: 6, padding: "4px 10px", fontSize: 12 }} onClick={() => setShowAllAgreements(!showAllAgreements)}>{showAllAgreements ? "收起 ▲" : `展开其余 ${filteredAgreements.length - 6} 项 ▼`}</button></td></tr>
                )}
              </tbody>
            </table>
          </div>
          {!filteredAgreements.length && <div className="empty"><ScrollText size={26} /><span>暂无条约或国际组织记录</span></div>}
        </>}
      </div>

      {isAdmin && (
        <div className="panel" style={{ marginTop: 16 }}>
          <h2>最近外交历史</h2>
          <ShowMore items={history} limit={6} render={(h: any) => (
            <div className="timeline" key={h.id}>
              <i />
              <div>
                <b>{h.title}</b>
                <small>{h.event_date || "日期未设"}</small>
                <p>{h.body}</p>
              </div>
            </div>
          )} />
          {!history.length && <div className="hint">暂无外交历史记录。</div>}
        </div>
      )}

      {showForm && (
        <div className="modalback">
          <form className="modal" style={{ width: "min(560px,100%)" }} onSubmit={saveRelation}>
            <div className="panelhead">
              <h2>{editingId ? "编辑外交关系" : "新增外交关系"}</h2>
              <button type="button" className="textbtn" onClick={() => setShowForm(false)}><X size={16} /></button>
            </div>

            <div className="formgrid">
              <label className="field">国家 A
                <select value={form.country_a_id} onChange={e => setForm({ ...form, country_a_id: e.target.value })}>
                  <option value="">请选择</option>
                  {countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label className="field">国家 B
                <select value={form.country_b_id} onChange={e => setForm({ ...form, country_b_id: e.target.value })}>
                  <option value="">请选择</option>
                  {countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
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
              <textarea rows={3} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="例如：签署互不侵犯条约，开放边境贸易。" />
            </label>

            <div className="actions">
              <button className="gold" type="submit"><Save size={14} />保存外交关系</button>
              <button type="button" className="secondary" onClick={() => setShowForm(false)}>取消</button>
            </div>
          </form>
        </div>
      )}

      {showAgreementForm && (
        <div className="modalback">
          <form className="modal" style={{ width: "min(560px,100%)" }} onSubmit={saveAgreement}>
            <div className="panelhead">
              <h2>{editingAgreementId ? "编辑条约/组织" : "新增条约/组织"}</h2>
              <button type="button" className="textbtn" onClick={() => setShowAgreementForm(false)}><X size={16} /></button>
            </div>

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
              <label className="field">相关国家 A
                <select value={agreementForm.country_a_id} onChange={e => setAgreementForm({ ...agreementForm, country_a_id: e.target.value })}>
                  <option value="">多边 / 不指定</option>
                  {countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label className="field">相关国家 B
                <select value={agreementForm.country_b_id} onChange={e => setAgreementForm({ ...agreementForm, country_b_id: e.target.value })}>
                  <option value="">多边 / 不指定</option>
                  {countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            </div>

            <label className="field">说明 / 成员 / 条款
              <textarea rows={3} value={agreementForm.description} onChange={e => setAgreementForm({ ...agreementForm, description: e.target.value })} />
            </label>

            <div className="actions">
              <button className="gold" type="submit"><Save size={14} />保存</button>
              <button type="button" className="secondary" onClick={() => setShowAgreementForm(false)}>取消</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
