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
    if (
