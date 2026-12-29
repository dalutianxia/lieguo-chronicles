"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Send, Plus, Users, RefreshCw, UserPlus, Crown, ShieldCheck, Check, X, Vote } from "lucide-react";

export default function CountryChat({ countryId, passcode, countries }: { countryId: string; passcode: string; countries: any[] }) {
  const [messages, setMessages] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [kickVotes, setKickVotes] = useState<any[]>([]);
  const [targetType, setTargetType] = useState<"admin" | "country" | "group">("admin");
  const [targetCountry, setTargetCountry] = useState("");
  const [targetGroup, setTargetGroup] = useState("");
  const [content, setContent] = useState("");
  const [groupName, setGroupName] = useState("");
  const [invitePick, setInvitePick] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  const nameOf = (id: string | null) => id ? (countries.find(c => c.id === id)?.name || "未知国家") : "—";
  const groupNameOf = (id: string | null) => id ? (groups.find(g => g.id === id)?.name || "未知群聊") : "—";

  async function load() {
    const [listRes, voteRes] = await Promise.all([
      supabase.rpc("country_chat_list", { p_country_id: countryId, p_passcode: passcode || "" }),
      supabase.rpc("country_chat_kick_vote_list", { p_country_id: countryId, p_passcode: passcode || "" })
    ]);
    if (listRes.error) { setError(String(listRes.error.message || listRes.error)); return; }
    setError("");
    setMessages(listRes.data?.messages || []);
    setGroups(listRes.data?.groups || []);
    setKickVotes(voteRes.data || []);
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

  async function requestJoin(gid: string) {
    const { error } = await supabase.rpc("country_chat_group_request_join", { p_group_id: gid, p_country_id: countryId, p_passcode: passcode || "" });
    if (error) return alert("申请失败：" + error.message);
    await load();
  }

  async function invite(gid: string) {
    const target = invitePick[gid];
    if (!target) return alert("请选择要邀请的国家");
    const { error } = await supabase.rpc("country_chat_group_invite", { p_group_id: gid, p_inviter_country_id: countryId, p_passcode: passcode || "", p_target_country_id: target });
    if (error) return alert("邀请失败：" + error.message);
    setInvitePick(prev => ({ ...prev, [gid]: "" }));
    await load();
  }

  async function setInvitePerm(gid: string, target: string, allow: boolean) {
    const { error } = await supabase.rpc("country_chat_group_set_invite", { p_group_id: gid, p_owner_country_id: countryId, p_passcode: passcode || "", p_target_country_id: target, p_allow: allow });
    if (error) return alert("设置失败：" + error.message);
    await load();
  }

  async function transferOwner(gid: string, target: string) {
    if (!confirm(`确定把群主转让给 ${nameOf(target)} 吗？`)) return;
    const { error } = await supabase.rpc("country_chat_group_transfer_owner", { p_group_id: gid, p_owner_country_id: countryId, p_passcode: passcode || "", p_new_owner_country_id: target });
    if (error) return alert("转让失败：" + error.message);
    await load();
  }

  async function handleRequest(gid: string, applicant: string, approve: boolean) {
    const { error } = await supabase.rpc("country_chat_group_handle_request", { p_group_id: gid, p_actor_country_id: countryId, p_passcode: passcode || "", p_applicant_country_id: applicant, p_approve: approve });
    if (error) return alert("处理失败：" + error.message);
    await load();
  }

  async function startKickVote(gid: string, target: string) {
    if (!confirm(`发起投票：是否将 ${nameOf(target)} 踢出该群聊？`)) return;
    const { error } = await supabase.rpc("country_chat_kick_vote_start", { p_group_id: gid, p_proposer_country_id: countryId, p_passcode: passcode || "", p_target_country_id: target });
    if (error) return alert("发起失败：" + error.message);
    await load();
  }

  async function castKickVote(voteId: string, approve: boolean) {
    const { error } = await supabase.rpc("country_chat_kick_vote_cast", { p_vote_id: voteId, p_voter_country_id: countryId, p_passcode: passcode || "", p_approve: approve });
    if (error) return alert("投票失败：" + error.message);
    await load();
  }

  async function executeKickVote(voteId: string) {
    if (!confirm("确认执行该投票并踢出目标国家吗？")) return;
    const { error } = await supabase.rpc("country_chat_kick_vote_execute", { p_vote_id: voteId, p_actor_country_id: countryId, p_passcode: passcode || "" });
    if (error) return alert("执行失败：" + error.message);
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

      <div style={{ maxHeight: 220, overflowY: "auto", marginBottom: 12 }}>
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
          <button type="button" className="gold" onClick={createGroup}><Plus size={14} />创建并成为群主</button>
        </div>

        {groups.map(g => {
          const candidates = countries.filter(c => c.id !== countryId && !(g.members || []).some((m: any) => m.country_id === c.id));
          const gVotes = kickVotes.filter(v => v.group_id === g.id);
          return (
            <div className="panel" key={g.id} style={{ marginTop: 12, background: "#0c1625" }}>
              <div className="panelhead">
                <h2 style={{ fontSize: 15 }}>{g.name} {g.is_owner && <span className="cc-rank"><Crown size={12} /> 群主</span>}</h2>
                <span className="hint">群主：{nameOf(g.owner_country_id)} · 成员 {g.members_count} 国</span>
              </div>

              <div className="hint" style={{ marginBottom: 8 }}>
                成员：{(g.members || []).map((m: any) => `${nameOf(m.country_id)}${m.country_id === g.owner_country_id ? "（群主）" : ""}${m.can_invite ? "（可拉人）" : ""}`).join("、") || "无"}
              </div>

              {!g.joined && (
                <div className="actions">
                  {g.my_request_pending ? <span className="hint">已提交申请，等待群主/授权国家审批</span> :
                    <button type="button" className="gold" onClick={() => requestJoin(g.id)}><UserPlus size={14} />申请加入</button>}
                </div>
              )}

              {g.joined && (g.is_owner || g.can_invite) && (
                <div className="actions">
                  <select value={invitePick[g.id] || ""} onChange={e => setInvitePick({ ...invitePick, [g.id]: e.target.value })} style={{ background: "#0b1524", border: "1px solid var(--line)", borderRadius: 6, padding: "7px", color: "var(--text)" }}>
                    <option value="">选择邀请国家</option>
                    {candidates.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <button type="button" className="gold" onClick={() => invite(g.id)}><UserPlus size={14} />邀请加入</button>
                </div>
              )}

              {g.joined && gVotes.length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <div className="hint" style={{ marginBottom: 6 }}><Vote size={13} /> 踢人投票</div>
                  {gVotes.map(v => (
                    <div className="panel" key={v.id} style={{ marginTop: 6, background: "#0b1524", padding: 10 }}>
                      <div className="hint" style={{ marginBottom: 4 }}>
                        目标：<b>{nameOf(v.target_country_id)}</b> · 发起：{nameOf(v.proposed_by_country_id)} · 状态：{v.status}
                      </div>
                      <div className="hint" style={{ marginBottom: 6 }}>
                        赞成 {v.approve_count} / 反对 {v.reject_count} / 成员 {v.members_count}
                      </div>
                      {v.status === "进行中" && countryId !== v.target_country_id && (
                        v.my_vote === null || v.my_vote === undefined ? (
                          <div style={{ display: "flex", gap: 6 }}>
                            <button type="button" className="gold" style={{ padding: "4px 8px" }} onClick={() => castKickVote(v.id, true)}><Check size={12} />赞成</button>
                            <button type="button" className="danger" style={{ padding: "4px 8px" }} onClick={() => castKickVote(v.id, false)}><X size={12} />反对</button>
                          </div>
                        ) : (
                          <div className="hint">我的投票：{v.my_vote ? "赞成" : "反对"}</div>
                        )
                      )}
                      {v.can_execute && (v.status === "进行中" || v.status === "已通过") && (
                        <button type="button" className="gold" style={{ marginTop: 6, padding: "4px 8px" }} onClick={() => executeKickVote(v.id)}>执行踢出</button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {g.is_owner && (
                <div style={{ marginTop: 10 }}>
                  <div className="hint" style={{ marginBottom: 6 }}>群主管理</div>
                  {(g.members || []).map((m: any) => (
                    <div className="listrow" key={m.country_id} style={{ padding: "6px 0" }}>
                      <span><b>{nameOf(m.country_id)}</b> {m.country_id === g.owner_country_id ? "（群主）" : m.can_invite ? "（可拉人）" : ""}</span>
                      {m.country_id !== g.owner_country_id && (
                        <span className="hint" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <button type="button" className="secondary" style={{ padding: "3px 6px" }} onClick={() => setInvitePerm(g.id, m.country_id, !m.can_invite)}>
                            <ShieldCheck size={12} />{m.can_invite ? "取消拉人权" : "允许拉人"}
                          </button>
                          <button type="button" className="secondary" style={{ padding: "3px 6px" }} onClick={() => transferOwner(g.id, m.country_id)}>
                            <Crown size={12} />转让群主
                          </button>
                          {g.joined && !gVotes.some(v => v.target_country_id === m.country_id && v.status === "进行中") && (
                            <button type="button" className="danger" style={{ padding: "3px 6px" }} onClick={() => startKickVote(g.id, m.country_id)}>
                              <Vote size={12} />投票踢出
                            </button>
                          )}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {g.joined && !g.is_owner && (g.members || []).length > 0 && (
                <div style={{ marginTop: 8 }}>
                  <div className="hint" style={{ marginBottom: 4 }}>成员操作</div>
                  {(g.members || []).filter((m: any) => m.country_id !== countryId && m.country_id !== g.owner_country_id).map((m: any) => (
                    <div className="listrow" key={m.country_id} style={{ padding: "5px 0" }}>
                      <span><b>{nameOf(m.country_id)}</b></span>
                      {!gVotes.some(v => v.target_country_id === m.country_id && v.status === "进行中") && (
                        <button type="button" className="danger" style={{ padding: "3px 6px" }} onClick={() => startKickVote(g.id, m.country_id)}>
                          <Vote size={12} />投票踢出
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {(g.is_owner || g.can_invite) && (g.requests || []).length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <div className="hint">待审批申请</div>
                  {g.requests.map((r: any) => (
                    <div className="listrow" key={r.id} style={{ padding: "6px 0" }}>
                      <span><b>{nameOf(r.country_id)}</b> 申请加入</span>
                      <span style={{ display: "flex", gap: 6 }}>
                        <button type="button" className="gold" style={{ padding: "3px 8px" }} onClick={() => handleRequest(g.id, r.country_id, true)}><Check size={12} />同意</button>
                        <button type="button" className="danger" style={{ padding: "3px 8px" }} onClick={() => handleRequest(g.id, r.country_id, false)}><X size={12} />拒绝</button>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {!groups.length && <div className="hint">暂无群聊，可创建一个外交通讯群。</div>}
      </div>
    </div>
  );
}
