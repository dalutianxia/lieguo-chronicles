"use client";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { MessageCircle, X, Send, Trash2 } from "lucide-react";

type ChatMsg = {
  id: string;
  sender_name: string;
  content: string;
  created_at: string;
  sender_id?: string | null;
};

export default function ChatWidget({ isAdmin }: { isAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [nickname, setNickname] = useState("");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem("lieguo_chat_nickname");
    if (saved) setNickname(saved);
    else setNickname("访客" + Math.floor(100 + Math.random() * 900));
  }, []);

  async function fetchMessages() {
    const { data, error } = await supabase
      .from("chat_messages")
      .select("id,sender_name,content,created_at,sender_id")
      .eq("room", "world")
      .order("created_at", { ascending: true })
      .limit(80);
    if (!error && data) setMessages(data as ChatMsg[]);
  }

  useEffect(() => {
    if (!open) return;
    fetchMessages();
    const channel = supabase
      .channel("world_chat_" + Date.now())
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_messages", filter: "room=eq.world" },
        (payload) => {
          const m = payload.new as ChatMsg;
          setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev.slice(-99), m]));
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "chat_messages" },
        (payload) => {
          const id = (payload.old as any)?.id;
          if (id) setMessages((prev) => prev.filter((x) => x.id !== id));
        }
      )
      .subscribe();

    const timer = setInterval(fetchMessages, 15000);
    return () => {
      clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, [open]);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open]);

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    const nick = nickname.trim().slice(0, 30) || "访客";
    const msg = text.trim().slice(0, 500);
    if (!msg) return;
    setSending(true);
    setError("");
    localStorage.setItem("lieguo_chat_nickname", nick);
    const { data: auth } = await supabase.auth.getSession();
    const { error } = await supabase.from("chat_messages").insert({
      room: "world",
      sender_name: nick,
      sender_id: auth.session?.user?.id || null,
      content: msg,
    });
    setSending(false);
    if (error) {
      setError("发送失败：" + error.message);
      return;
    }
    setText("");
    fetchMessages();
  }

  async function deleteMessage(id: string) {
    if (!isAdmin || !confirm("确定删除这条聊天消息吗？")) return;
    const { error } = await supabase.from("chat_messages").delete().eq("id", id);
    if (error) setError("删除失败：" + error.message);
    else setMessages((prev) => prev.filter((x) => x.id !== id));
  }

  return (
    <>
      <button className="chat-fab" onClick={() => setOpen(!open)} title="世界聊天">
        <MessageCircle size={18} />
        <span>世界聊天</span>
      </button>

      {open && (
        <div className="chat-panel">
          <div className="chat-head">
            <b>世界公频</b>
            <button className="textbtn" onClick={() => setOpen(false)}><X size={16} /></button>
          </div>

          <div className="chat-list" ref={listRef}>
            {messages.map((m) => (
              <div className="chat-msg" key={m.id}>
                <div className="chat-meta">
                  <b>{m.sender_name}</b>
                  <small>{new Date(m.created_at).toLocaleString("zh-CN", { hour12: false })}</small>
                  {isAdmin && (
                    <button className="chat-del" onClick={() => deleteMessage(m.id)} title="删除">
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
                <p>{m.content}</p>
              </div>
            ))}
            {!messages.length && <div className="hint" style={{ padding: 16 }}>还没有人说话，来发第一条吧。</div>}
          </div>

          {error && <div className="chat-error">{error}</div>}

          <form className="chat-form" onSubmit={sendMessage}>
            <input
              className="chat-nick"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="昵称"
              maxLength={30}
            />
            <div className="chat-inputrow">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="说点什么…（最多500字）"
                maxLength={500}
              />
              <button className="gold" disabled={sending || !text.trim()}>
                <Send size={14} />
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
