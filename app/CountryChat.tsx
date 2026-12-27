"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Send, Plus, Users, RefreshCw } from "lucide-react";

export default function CountryChat({ countryId, passcode, countries }: { countryId: string; passcode: string; countries: any[] }) {
  const [messages, setMessages] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [targetType, setTargetType] = useState<"admin" | "country" | "group">("admin");
  const [targetCountry, setTargetCountry] = useState("");
  const [targetGroup, setTargetGroup] = useState("");
  const [content, setContent] = useState("");
  const [groupName, setGroupName] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  const nameOf = (id: string | null) => id ? (countries.find(c => c.id === id)?.name || "未知国家") : "—";
  const groupNameOf = (id: string | null) => id ? (groups.find(g => g.id === id)?.name || "未知群聊") : "—";

  async function load() {
    const { data, error } = await supabase.rpc("country_chat_list", { p_country_id: countryId, p_passcode: passcode || "" });
    if (error) { setError(String(error.message || error)); return; }
    setError("");
    setMessages(data?.messages || []);
    setGroups(data?.groups || []);
  }

  useEffect(() => { load(); }, [countryId, passcode]);
  useEffect(() => {
    const t = setInterval(() => { load(); }, 8000);
    return () => clearInterval(t);
  }, [countryId, passcode]);

  const joinedGroups = useMemo(() => groups.filter(g => g.joined), [groups]);

  async function send(e: any) {
    e.preventDefault();
    if (!content.trim()) return;
    if (targetType === "country" && !targetCountry) return alert("请选择收件国家");
    if (targetType === "group" && !targetGroup) return alert("请选择群聊");
    setSending(true);
    const { error } = await supabase.rpc("country_chat_send", {
      p_country_id: countryId,
      p_passcode: passcode || "",
      p_target_type: targetType,
      p_target_country_id: targetType === "country" ? targetCountry : null,
      p_group_id: targetType === "group" ? targetGroup : null,
      p_content: content.trim()
    });
    setSending(false);
    if (error) return setError(String(error.message || error));
    setContent("");
    await load();
  }

  async function createGroup() {
    if (!groupName.trim()) return;
    const { error } = await supabase.rpc("country_chat_group_create", { p_country_id: countryId, p_passcode: passcode || "", p_name: groupName.trim() });
    if (error) return alert("创建失败：" + error.message);
    setGroupName("");
    await load();
  }

  async function joinGroup(id: string) {
    const { error } = await supabase.rpc("country_chat_group_join", { p_country_id: countryId, p_passcode: passcode || "", p_group_id: id });
    if (error) return alert("加入失败：" + error.message);
    await load();
  }

  function targetLabel(m: any) {
    if (m.target_type === "admin") return "致管理员";
    if (m.target_type === "country") return "致 " + nameOf(m.target_country_id);
    if (m.target_type === "group") return "群聊：" + groupNameOf(m.group_id);
    return "";
  }

  return (
    <div className="panel" style={{ marginTop: 14 }}>
      <div className="panelhead">
        <h2>国家外交通讯（私聊 / 群聊）</h2>
        <button type="button" className="secondary" onClick={load}><RefreshCw size={13} />刷新</button>
      </div>

      {error && <div className="notice" style={{ background: "#3a1f26", color: "#f0a6ae", borderColor: "#6b3340" }}>{error}</div>}

      <div style={{ maxHeight: 260, overflowY: "auto", marginBottom: 12 }}>
        {messages.map(m => (
          <div className="chat-msg" key={m.id} style={{ marginBottom: 8 }}>
            <div className="chat-meta">
              <b>{nameOf(m.country_id)}</b>
              <small>{new Date(m.created_at).toLocaleString("zh-CN", { hour12: false })}</small>
              <span className="hint">{targetLabel(m)}</span>
            </div>
            <p style={{ whiteSpace: "pre-wrap" }}>{m.content}</p>
          </div>
        ))}
        {!messages.length && <div className="hint">暂无外交通讯。可以给管理员或其它国家发送第一条消息。</div>}
      </div>

      <form onSubmit={send}>
        <div className="formgrid">
          <label className="field">收件类型
            <select value={targetType} onChange={e => setTargetType(e.target.value as any)}>
              <option value="admin">给管理员</option>
              <option value="country">给其他国家</option>
              <option value="group">发到群聊（外交通讯）</option>
            </select>
          </label>
          {targetType === "country" && (
            <label className="field">收件国家
              <select value={targetCountry} onChange={e => setTargetCountry(e.target.value)}>
                <option value="">请选择</option>
                {countries.filter(c => c.id !== countryId).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          )}
          {targetType === "group" && (
            <label className="field">选择群聊
              <select value={targetGroup} onChange={e => setTargetGroup(e.target.value)}>
                <option value="">请选择</option>
                {joinedGroups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </label>
          )}
        </div>
        <label className="field">消息内容
          <textarea rows={2} maxLength={1000} value={content} onChange={e => setContent(e.target.value)} placeholder="例如：我方希望与贵国建立贸易关系，并邀请参加外交通讯群。" />
        </label>
        <div className="actions">
          <button className="gold" disabled={sending}><Send size={14} />{sending ? "发送中…" : "发送通讯"}</button>
        </div>
      </form>

      <div style={{ marginTop: 16, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
        <h2><Users size={15} /> 外交通讯群聊</h2>
        <div className="toolbar" style={{ marginTop: 8 }}>
          <input value={groupName} onChange={e => setGroupName(e.target.value)} placeholder="新群聊名称（如：东境外交联盟）" style={{ background: "#0b1524", border: "1px solid var(--line)", borderRadius: 6, padding: "8px", color: "var(--text)", minWidth: 180 }} />
          <button type="button" className="gold" onClick={createGroup}><Plus size={14} />创建并加入</button>
        </div>
        {groups.map(g => (
          <div className="listrow" key={g.id}>
            <span><b>{g.name}</b> <span className="hint">成员 {g.members} 国 · 创建国 {nameOf(g.creator_country_id)}</span></span>
            {g.joined ? <span className="hint">已加入</span> : <button type="button" className="secondary" style={{ padding: "4px 8px" }} onClick={() => joinGroup(g.id)}>加入</button>}
          </div>
        ))}
        {!groups.length && <div className="hint">暂无群聊，可创建一个外交通讯群。</div>}
      </div>
    </div>
  );
}
