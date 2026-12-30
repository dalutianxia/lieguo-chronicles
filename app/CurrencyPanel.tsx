"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Coins, Plus, Save, Trash2, X } from "lucide-react";

type Currency = { id: string; code: string; name: string; symbol: string | null; exchange_rate: number; description: string | null; issuer_country_id: string | null; issuer_agreement_id: string | null };
type Agreement = { id: string; name: string; currency_id: string | null };

export default function CurrencyPanel({ countries, isAdmin, onReload }: { countries: any[]; isAdmin: boolean; onReload: () => Promise<void> | void }) {
  const [currencies, setCurrencies] = useState<Currency[]>([]);
  const [agreements, setAgreements] = useState<Agreement[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ code: "", name: "", symbol: "", exchange_rate: 1, description: "", issuer_country_id: "", issuer_agreement_id: "" });
  const [baseId, setBaseId] = useState("");
  const [amount, setAmount] = useState<number>(1);

  async function loadCurrencies() {
    const { data, error } = await supabase.from("currencies").select("*").order("code", { ascending: true });
    if (!error && data) setCurrencies(data as Currency[]);
  }
  async function loadAgreements() {
    const { data, error } = await supabase.from("diplomatic_agreements").select("id,name,currency_id").order("name");
    if (!error && data) setAgreements(data as Agreement[]);
  }

  useEffect(() => { loadCurrencies(); loadAgreements(); }, []);

  const stats = useMemo(() => ({
    total: currencies.length,
    countryCurrencies: countries.filter(c => (c as any).currency_id).length,
    orgCurrencies: agreements.filter(a => a.currency_id).length,
  }), [currencies, countries, agreements]);

  const countryName = (id: string | null) => id ? countries.find(c => c.id === id)?.name || "未知国家" : "—";
  const agreementName = (id: string | null) => id ? agreements.find(a => a.id === id)?.name || "未知组织" : "—";

  function openNew() {
    setEditingId(null);
    setForm({ code: "", name: "", symbol: "", exchange_rate: 1, description: "", issuer_country_id: "", issuer_agreement_id: "" });
    setShowForm(true);
  }

  function openEdit(c: Currency) {
    setEditingId(c.id);
    setForm({
      code: c.code, name: c.name, symbol: c.symbol || "", exchange_rate: c.exchange_rate || 1,
      description: c.description || "", issuer_country_id: c.issuer_country_id || "", issuer_agreement_id: c.issuer_agreement_id || ""
    });
    setShowForm(true);
  }

  async function saveCurrency(e: any) {
    e.preventDefault();
    const code = form.code.trim().toUpperCase();
    if (!code || !form.name.trim()) return alert("请填写货币代码和名称");
    const rate = Number(form.exchange_rate || 1);
    if (!(rate > 0)) return alert("汇率必须大于 0");
    const payload = {
      code,
      name: form.name.trim(),
      symbol: form.symbol.trim(),
      exchange_rate: rate,
      description: form.description || "",
      issuer_country_id: form.issuer_country_id || null,
      issuer_agreement_id: form.issuer_agreement_id || null,
      updated_at: new Date().toISOString()
    };
    const res = editingId
      ? await supabase.from("currencies").update(payload).eq("id", editingId)
      : await supabase.from("currencies").insert(payload);
    if (res.error) return alert("保存失败：" + res.error.message);
    setShowForm(false); setEditingId(null);
    await loadCurrencies();
    await onReload();
  }

  async function deleteCurrency(id: string) {
    if (!confirm("确定删除该货币？国家/组织关联会自动解除。")) return;
    const r = await supabase.from("currencies").delete().eq("id", id);
    if (r.error) alert("删除失败：" + r.error.message);
    else { await loadCurrencies(); await loadAgreements(); await onReload(); }
  }

  async function setCountryCurrency(cid: string, curId: string) {
    if (!isAdmin) return;
    const { error } = await supabase.from("countries").update({ currency_id: curId || null }).eq("id", cid);
    if (error) alert("更新国家货币失败：" + error.message);
    else await onReload();
  }

  async function setAgreementCurrency(aid: string, curId: string) {
    if (!isAdmin) return;
    const { error } = await supabase.from("diplomatic_agreements").update({ currency_id: curId || null }).eq("id", aid);
    if (error) alert("更新组织货币失败：" + error.message);
    else await loadAgreements();
  }

  const base = currencies.find(c => c.id === baseId) || currencies[0] || null;
  const money = (n: any, digits = 2) => Number(n || 0).toLocaleString("zh-CN", { maximumFractionDigits: digits });
  const baseAmount = Number(amount || 0);

  return (
    <div>
      <div className="stats" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", marginBottom: 16 }}>
        <div className="stat"><div className="stathead"><span>货币总数</span><Coins size={15} /></div><strong>{stats.total}</strong><small>世界货币档案</small></div>
        <div className="stat"><div className="stathead"><span>已设货币国家</span></div><strong>{stats.countryCurrencies}/{countries.length}</strong><small>国家货币分配</small></div>
        <div className="stat"><div className="stathead"><span>国际组织货币</span></div><strong>{stats.orgCurrencies}</strong><small>条约/组织使用的货币</small></div>
      </div>

      {isAdmin && (
        <div className="panel" style={{ marginBottom: 16 }}>
          <div className="panelhead">
            <h2>货币档案</h2>
            <button className="gold" onClick={openNew}><Plus size={14} />新建货币</button>
          </div>
          {currencies.map(c => (
            <div className="listrow" key={c.id}>
              <span>
                <b>{c.code}</b> · {c.name} {c.symbol ? `(${c.symbol})` : ""} · 1 单位 = {money(c.exchange_rate, 4)} 世界基准价值
                <div className="hint">
                  发行方：{c.issuer_country_id ? countryName(c.issuer_country_id) : c.issuer_agreement_id ? agreementName(c.issuer_agreement_id) : "自定义/通用"}
                </div>
              </span>
              <span style={{ display: "flex", gap: 6 }}>
                <button className="secondary" style={{ padding: "5px 8px" }} onClick={() => openEdit(c)}><Save size={13} /></button>
                <button className="danger" style={{ padding: "5px 8px" }} onClick={() => deleteCurrency(c.id)}><Trash2 size={13} /></button>
              </span>
            </div>
          ))}
          {!currencies.length && <div className="hint">暂无货币，请先新建。</div>}
        </div>
      )}

      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panelhead"><h2>汇率查看</h2></div>
        <div className="toolbar" style={{ marginTop: 0 }}>
          <span className="hint">基准货币：</span>
          <select value={base?.id || ""} onChange={e => setBaseId(e.target.value)} style={{ background: "#0b1524", border: "1px solid var(--line)", borderRadius: 6, padding: "7px", color: "var(--text)" }}>
            {currencies.map(c => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}
          </select>
          <span className="hint">数额：</span>
          <input
            type="number"
            step="0.01"
            value={amount}
            onChange={e => setAmount(Number(e.target.value) || 0)}
            style={{ width: 110, background: "#0b1524", border: "1px solid var(--line)", borderRadius: 6, padding: "7px", color: "var(--text)" }}
          />
          {base && <span className="hint">{base.code}</span>}
        </div>

        {base ? (
          <div className="tablewrap" style={{ marginTop: 12 }}>
            <table>
              <thead>
                <tr>
                  <th>货币</th>
                  <th>名称</th>
                  <th>{money(baseAmount, 2)} {base.code} 可兑换</th>
                  <th>{money(baseAmount, 2)} 该币需要多少 {base.code}</th>
                </tr>
              </thead>
              <tbody>
                {currencies.map(c => {
                  const baseRate = Number(base.exchange_rate) || 1;
                  const rate = Number(c.exchange_rate) || 1;
                  const canGet = c.id === base.id ? baseAmount : baseAmount * (baseRate / rate);
                  const needBase = c.id === base.id ? baseAmount : baseAmount * (rate / baseRate);
                  return (
                    <tr key={c.id}>
                      <td><b>{c.code}</b></td>
                      <td>{c.name}</td>
                      <td>{money(canGet, 4)} {c.code}</td>
                      <td>{money(needBase, 4)} {base.code}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <div className="hint">暂无货币可查看汇率。</div>}

        <p className="hint" style={{ marginTop: 8 }}>说明：每张货币的“世界基准价值”就是 1 单位该币值多少基准；两者相除即可换算任意数额。</p>
      </div>

      {isAdmin && (
        <div className="panel" style={{ marginBottom: 16 }}>
          <div className="panelhead"><h2>国家货币分配</h2></div>
          {countries.map(c => (
            <div className="listrow" key={c.id} style={{ alignItems: "center" }}>
              <span><b>{c.name}</b></span>
              <select value={(c as any).currency_id || ""} onChange={e => setCountryCurrency(c.id, e.target.value)} style={{ background: "#0b1524", border: "1px solid var(--line)", borderRadius: 6, padding: "6px", color: "var(--text)" }}>
                <option value="">未设货币</option>
                {currencies.map(x => <option key={x.id} value={x.id}>{x.code} · {x.name}</option>)}
              </select>
            </div>
          ))}
        </div>
      )}

      {isAdmin && (
        <div className="panel">
          <div className="panelhead"><h2>国际组织 / 条约货币分配</h2></div>
          {agreements.map(a => (
            <div className="listrow" key={a.id} style={{ alignItems: "center" }}>
              <span><b>{a.name}</b></span>
              <select value={a.currency_id || ""} onChange={e => setAgreementCurrency(a.id, e.target.value)} style={{ background: "#0b1524", border: "1px solid var(--line)", borderRadius: 6, padding: "6px", color: "var(--text)" }}>
                <option value="">未设货币</option>
                {currencies.map(x => <option key={x.id} value={x.id}>{x.code} · {x.name}</option>)}
              </select>
            </div>
          ))}
          {!agreements.length && <div className="hint">暂无国际组织/条约记录。</div>}
        </div>
      )}

      {showForm && (
        <div className="modalback">
          <form className="modal" style={{ width: "min(560px,100%)" }} onSubmit={saveCurrency}>
            <div className="panelhead">
              <h2>{editingId ? "编辑货币" : "新建货币"}</h2>
              <button type="button" className="textbtn" onClick={() => setShowForm(false)}><X size={16} /></button>
            </div>
            <div className="formgrid">
              <label className="field">货币代码（如 LGD）<input required value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} maxLength={8} /></label>
              <label className="field">货币名称<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
              <label className="field">货币符号<input value={form.symbol} onChange={e => setForm({ ...form, symbol: e.target.value })} placeholder="如 ￥ / ¤" /></label>
              <label className="field">1 单位该币 = ? 世界基准价值<input type="number" step="0.0001" value={form.exchange_rate} onChange={e => setForm({ ...form, exchange_rate: e.target.value as any })} /></label>
              <label className="field">发行国家
                <select value={form.issuer_country_id} onChange={e => setForm({ ...form, issuer_country_id: e.target.value, issuer_agreement_id: "" })}>
                  <option value="">不指定</option>
                  {countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label className="field">发行国际组织/条约
                <select value={form.issuer_agreement_id} onChange={e => setForm({ ...form, issuer_agreement_id: e.target.value, issuer_country_id: "" })}>
                  <option value="">不指定</option>
                  {agreements.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </label>
            </div>
            <label className="field">说明<textarea rows={2} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
            <div className="actions">
              <button className="gold"><Save size={14} />保存货币</button>
              <button type="button" className="secondary" onClick={() => setShowForm(false)}>取消</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
