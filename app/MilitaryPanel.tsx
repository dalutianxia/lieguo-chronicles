"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Shield, Plus, Trash2, Save, X, Swords, Search } from "lucide-react";

type CountryLite = { id: string; name: string; tech_level?: number; fortification?: number; population?: number; gdp?: number; treasury?: number };
type Force = { id: string; country_id: string; branch: string; name: string; personnel: number; commander: string | null; status: string; description: string | null; supply?: number; training?: number };
type Equipment = { id: string; country_id: string; name: string; category: string; quantity: number; status: string; description: string | null };
type Budget = { id: string; country_id: string; year: string; approved_budget: number; actual_spent: number; description: string | null };
type Conflict = { id: string; name: string; status: string; start_date: string | null; end_date: string | null; attacker_id: string | null; defender_id: string | null; casualty_attacker: number; casualty_defender: number; description: string | null };
type City = { id: string; country_id: string; name: string; level: string; is_capital: boolean; fortification: number };

const branches = ["陆军", "海军", "空军", "海军陆战队", "边防部队", "预备役", "其他"];
const equipCats = ["陆军装备", "海军舰艇", "空军战机", "导弹/防空", "后勤车辆", "通信/雷达", "常规装备"];
const conflictStatus = ["进行中", "停火", "已结束", "僵持"];

const branchAtk: Record<string, number> = { "陆军": 1.0, "海军": 0.9, "空军": 1.15, "海军陆战队": 1.2, "边防部队": 0.85, "预备役": 0.7, "其他": 1.0 };
const branchDef: Record<string, number> = { "陆军": 1.05, "海军": 1.0, "空军": 1.05, "海军陆战队": 1.0, "边防部队": 1.3, "预备役": 0.8, "其他": 1.0 };
const marchOptions = [
  { id: "border", label: "边境冲突（短途）", mod: 1.0, supplyMult: 1.0 },
  { id: "expedition", label: "远征（中长途）", mod: 0.9, supplyMult: 1.3 },
  { id: "overseas", label: "跨海 / 超远距离", mod: 0.8, supplyMult: 1.6 }
];

export default function MilitaryPanel({ countries, isAdmin, onReload }: { countries: CountryLite[]; isAdmin: boolean; onReload: () => Promise<void> | void }) {
  const [forces, setForces] = useState<Force[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [warRules, setWarRules] = useState<any>({ era_name: "冷兵器时代", allowed_branches: [], attack_rules: {} });
  const [warRulesForm, setWarRulesForm] = useState<any>({ era_name: "冷兵器时代", allowed_branches: [], attack_rules: {} });
  const [showRules, setShowRules] = useState(false);
  const [tab, setTab] = useState<"forces" | "equipment" | "budgets" | "conflicts" | "war">("forces");
  const [filterCountry, setFilterCountry] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [showAllForces, setShowAllForces] = useState(false);
  const [showAllEquipment, setShowAllEquipment] = useState(false);
  const [showAllBudgets, setShowAllBudgets] = useState(false);
  const [showAllConflicts, setShowAllConflicts] = useState(false);
  const [modal, setModal] = useState<"" | "force" | "equipment" | "budget" | "conflict">("");
  const [editing, setEditing] = useState<string | null>(null);
  const [forceForm, setForceForm] = useState({ country_id: "", branch: "陆军", name: "", personnel: 0, commander: "", status: "现役", description: "", supply: 80, training: 60 });
  const [equipForm, setEquipForm] = useState({ country_id: "", name: "", category: "常规装备", quantity: 0, status: "可用", description: "" });
  const [budgetForm, setBudgetForm] = useState({ country_id: "", year: "本年度", approved_budget: 0, actual_spent: 0, description: "" });
  const [conflictForm, setConflictForm] = useState({ name: "", status: "进行中", start_date: "", end_date: "", attacker_id: "", defender_id: "", casualty_attacker: 0, casualty_defender: 0, description: "" });
  const [warForm, setWarForm] = useState<{ attacker_ids: string[]; defender_ids: string[]; march: string; siege: boolean; name: string; defender_city_id: string }>({ attacker_ids: [], defender_ids: [], march: "border", siege: true, name: "", defender_city_id: "" });
  const [attackerForceIds, setAttackerForceIds] = useState<string[]>([]);
  const [defenderForceIds, setDefenderForceIds] = useState<string[]>([]);
  const [warResult, setWarResult] = useState<any | null>(null);

  const nameOf = (id: string | null) => id ? (countries.find(c => c.id === id)?.name || "未知国家") : "未指定";

  async function loadAll() {
    const [f, e, b, c, ct, wr] = await Promise.all([
      supabase.from("military_forces").select("*").order("created_at", { ascending: false }),
      supabase.from("military_equipment").select("*").order("created_at", { ascending: false }),
      supabase.from("military_budgets").select("*").order("created_at", { ascending: false }),
      supabase.from("military_conflicts").select("*").order("created_at", { ascending: false }),
      supabase.from("cities").select("*"),
      supabase.from("war_rules").select("*").eq("id", "default").maybeSingle()
    ]);
    if (!f.error) setForces(f.data || []);
    if (!e.error) setEquipment(e.data || []);
    if (!b.error) setBudgets(b.data || []);
    if (!c.error) setConflicts(c.data || []);
    if (!ct.error) setCities(ct.data || []);
    if (!wr.error && wr.data) {
      setWarRules(wr.data);
      setWarRulesForm(wr.data);
    }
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

  const q = searchQuery.trim().toLowerCase();
  const fList = forces.filter(f => {
    const hitCountry = !filterCountry || f.country_id === filterCountry;
    const hitQ = !q || (nameOf(f.country_id) + " " + f.branch + " " + f.name + " " + (f.commander || "") + " " + (f.description || "")).toLowerCase().includes(q);
    return hitCountry && hitQ;
  });
  const eList = equipment.filter(x => {
    const hitCountry = !filterCountry || x.country_id === filterCountry;
    const hitQ = !q || (nameOf(x.country_id) + " " + x.name + " " + x.category + " " + x.status + " " + (x.description || "")).toLowerCase().includes(q);
    return hitCountry && hitQ;
  });
  const bList = budgets.filter(b => {
    const hitCountry = !filterCountry || b.country_id === filterCountry;
    const hitQ = !q || (nameOf(b.country_id) + " " + b.year + " " + (b.description || "")).toLowerCase().includes(q);
    return hitCountry && hitQ;
  });
  const cList = conflicts.filter(c => {
    const hitCountry = !filterCountry || c.attacker_id === filterCountry || c.defender_id === filterCountry;
    const hitQ = !q || (c.name + " " + (c.description || "") + " " + nameOf(c.attacker_id) + " " + nameOf(c.defender_id)).toLowerCase().includes(q);
    return hitCountry && hitQ;
  });

  const visibleForces = showAllForces ? fList : fList.slice(0, 6);
  const visibleEquipment = showAllEquipment ? eList : eList.slice(0, 6);
  const visibleBudgets = showAllBudgets ? bList : bList.slice(0, 6);
  const visibleConflicts = showAllConflicts ? cList : cList.slice(0, 6);

  function openForce(f?: Force) {
    setEditing(f?.id || null);
    setForceForm(f ? { country_id: f.country_id, branch: f.branch, name: f.name, personnel: f.personnel, commander: f.commander || "", status: f.status, description: f.description || "", supply: Number(f.supply ?? 80), training: Number(f.training ?? 60) } : { country_id: countries[0]?.id || "", branch: "陆军", name: "", personnel: 0, commander: "", status: "现役", description: "", supply: 80, training: 60 });
    setModal("force");
  }

  async function saveForce(e: any) {
    e.preventDefault();
    if (!forceForm.country_id || !forceForm.name.trim()) return alert("请选择国家和填写部队名称");
    const payload = { ...forceForm, personnel: Number(forceForm.personnel || 0), supply: Math.max(0, Math.min(100, Number(forceForm.supply || 0))), training: Math.max(0, Math.min(100, Number(forceForm.training || 0))), updated_at: new Date().toISOString() };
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

  function updateAttackRule(from: string, to: string, checked: boolean) {
    setWarRulesForm((prev: any) => {
      const rules = { ...(prev.attack_rules || {}) };
      const arr = new Set(rules[from] || []);
      if (checked) arr.add(to); else arr.delete(to);
      rules[from] = Array.from(arr);
      return { ...prev, attack_rules: rules };
    });
  }

  async function saveWarRules() {
    const { error } = await supabase.from("war_rules").update({
      era_name: warRulesForm.era_name || "未命名时代",
      allowed_branches: warRulesForm.allowed_branches || [],
      attack_rules: warRulesForm.attack_rules || {},
      updated_at: new Date().toISOString()
    }).eq("id", "default");
    if (error) alert("保存失败：" + error.message);
    else { alert("时代规则已保存"); setWarRules(warRulesForm); }
  }

  function toggleWarCountry(side: "att" | "def", cid: string, checked: boolean) {
    const cids = forces.filter(f => f.country_id === cid).map(f => f.id);
    if (side === "att") {
      const nextIds = checked ? Array.from(new Set([...warForm.attacker_ids, cid])) : warForm.attacker_ids.filter(x => x !== cid);
      const nextForceIds = checked ? Array.from(new Set([...attackerForceIds, ...cids])) : attackerForceIds.filter(x => !cids.includes(x));
      setWarForm({ ...warForm, attacker_ids: nextIds });
      setAttackerForceIds(nextForceIds);
    } else {
      const nextIds = checked ? Array.from(new Set([...warForm.defender_ids, cid])) : warForm.defender_ids.filter(x => x !== cid);
      const nextForceIds = checked ? Array.from(new Set([...defenderForceIds, ...cids])) : defenderForceIds.filter(x => !cids.includes(x));
      setWarForm({ ...warForm, defender_ids: nextIds, defender_city_id: checked ? warForm.defender_city_id : "" });
      setDefenderForceIds(nextForceIds);
    }
  }

  function calcCoalition(countryIds: string[], isAttacker: boolean, marchId: string, isSiege: boolean, cityId: string | undefined, forceIds: string[]): any {
    const selected = forces.filter(f => countryIds.includes(f.country_id) && forceIds.includes(f.id));
    const allowed = new Set(warRules.allowed_branches || []);
    const enabled = selected.filter(f => allowed.size === 0 || allowed.has(f.branch));
    const disabled = selected.filter(f => allowed.size > 0 && !allowed.has(f.branch));

    const enabledPersonnel = enabled.reduce((a, f) => a + Number(f.personnel || 0), 0);
    const disabledPersonnel = disabled.reduce((a, f) => a + Number(f.personnel || 0), 0);
    const totalPersonnel = enabledPersonnel + Math.round(disabledPersonnel * 0.15);

    let branchMod = 1;
    if (enabledPersonnel > 0) {
      const map = isAttacker ? branchAtk : branchDef;
      branchMod = enabled.reduce((a, f) => a + (Number(f.personnel || 0) / enabledPersonnel) * (map[f.branch] || 1), 0);
    }

    const avgSupply = enabledPersonnel > 0 ? enabled.reduce((a, f) => a + Number(f.personnel || 0) * Number(f.supply ?? 80), 0) / enabledPersonnel : 80;
    const avgTraining = enabledPersonnel > 0 ? enabled.reduce((a, f) => a + Number(f.personnel || 0) * Number(f.training ?? 60), 0) / enabledPersonnel : 60;

    let techWeighted = 0, techWeight = 0;
    countryIds.forEach(cid => {
      const p = selected.filter(f => f.country_id === cid).reduce((a, f) => a + Number(f.personnel || 0), 0);
      const tech = Math.max(1, Math.min(10, Number(countries.find(c => c.id === cid)?.tech_level ?? 1)));
      if (p > 0) { techWeighted += tech * p; techWeight += p; }
    });
    const tech = techWeight > 0 ? techWeighted / techWeight : 1;

    const equipTotal = equipment.filter(e => countryIds.includes(e.country_id)).reduce((a, e) => a + Number(e.quantity || 0), 0);

    let fort = 0;
    if (isSiege && !isAttacker) {
      if (cityId) {
        fort = Math.max(0, Math.min(100, Number(cities.find(c => c.id === cityId)?.fortification ?? 10)));
      } else {
        const forts: number[] = [];
        countryIds.forEach(cid => {
          const list = cities.filter(x => x.country_id === cid);
          const cap = list.find(x => x.is_capital) || list[0];
          if (cap) forts.push(Number(cap.fortification || 0));
        });
        fort = forts.length ? forts.reduce((a, b) => a + b, 0) / forts.length : 10;
      }
    }

    const techMod = 1 + (tech - 1) * 0.06;
    const supplyMod = 0.6 + Math.max(0, Math.min(100, avgSupply)) / 100 * 0.4;
    const trainMod = 0.6 + Math.max(0, Math.min(100, avgTraining)) / 100 * 0.4;
    const equipPerCapita = totalPersonnel > 0 ? equipTotal / totalPersonnel : 0;
    const equipMod = 1 + Math.min(0.3, equipPerCapita * 0.1);
    const march = marchOptions.find(m => m.id === marchId) || marchOptions[0];
    const marchMod = isAttacker ? march.mod : 1;

    let siegeMod = 1;
    if (isSiege) siegeMod = isAttacker ? 0.9 : (1 + fort / 100 * 0.5);

    const power = totalPersonnel * branchMod * techMod * supplyMod * trainMod * equipMod * marchMod * siegeMod;
    const defenseCityName = isAttacker ? "—" : (cityId ? (cities.find(c => c.id === cityId)?.name || "所选城市") : "联盟首都/第一城平均");
    return {
      power, totalPersonnel, enabledPersonnel, disabledPersonnel,
      disabledCount: disabled.length, selectedCount: selected.length,
      enabledBranches: Array.from(new Set(enabled.map(f => f.branch))),
      disabledBranches: Array.from(new Set(disabled.map(f => f.branch))),
      branchMod, avgSupply, avgTraining, equipTotal, tech, fort,
      supplyMult: march.supplyMult, marchMod,
      defenseCityName
    };
  }

  function runWarSim() {
    if (!warForm.attacker_ids.length || !warForm.defender_ids.length) return alert("请选择进攻方和防守方国家（可多选）");
    const overlap = warForm.attacker_ids.some(id => warForm.defender_ids.includes(id));
    if (overlap) return alert("同一国家不能同时出现在进攻方和防守方");
    if (!attackerForceIds.length) return alert("请选择至少一支进攻方参战部队");
    if (!defenderForceIds.length) return alert("请选择至少一支防守方参战部队");

    const att = calcCoalition(warForm.attacker_ids, true, warForm.march, warForm.siege, undefined, attackerForceIds);
    const def = calcCoalition(warForm.defender_ids, false, warForm.march, warForm.siege, warForm.defender_city_id || undefined, defenderForceIds);

    if (att.totalPersonnel <= 0) return alert("进攻方选中部队没有有效兵力（或全部被时代规则禁用）");
    if (def.totalPersonnel <= 0) return alert("防守方选中部队没有有效兵力（或全部被时代规则禁用）");

    const rules = warRules.attack_rules || {};
    let coveredRatio = 1;
    if (def.enabledBranches.length > 0) {
      const hit = def.enabledBranches.filter(db => att.enabledBranches.some(ab => (rules[ab] || []).includes(db))).length;
      coveredRatio = hit / def.enabledBranches.length;
    }
    const attBranchMod = 0.7 + 0.3 * coveredRatio;
    att.power = att.power * attBranchMod;
    att.coveredRatio = coveredRatio;
    att.attBranchMod = attBranchMod;

    const ratio = att.power / Math.max(def.power, 1);
    let outcome = "僵持";
    if (ratio > 1.2) outcome = "进攻方胜";
    else if (ratio < 0.83) outcome = "防守方胜";

    let attCas = 0, defCas = 0, attEquipLoss = 0, defEquipLoss = 0;
    if (outcome === "进攻方胜") {
      attCas = Math.round(att.totalPersonnel * 0.08);
      defCas = Math.round(def.totalPersonnel * 0.22);
      attEquipLoss = Math.round(att.equipTotal * 0.05);
      defEquipLoss = Math.round(def.equipTotal * 0.12);
    } else if (outcome === "防守方胜") {
      attCas = Math.round(att.totalPersonnel * 0.24);
      defCas = Math.round(def.totalPersonnel * 0.08);
      attEquipLoss = Math.round(att.equipTotal * 0.12);
      defEquipLoss = Math.round(def.equipTotal * 0.05);
    } else {
      attCas = Math.round(att.totalPersonnel * 0.12);
      defCas = Math.round(def.totalPersonnel * 0.12);
      attEquipLoss = Math.round(att.equipTotal * 0.08);
      defEquipLoss = Math.round(def.equipTotal * 0.08);
    }
    const march = marchOptions.find(m => m.id === warForm.march) || marchOptions[0];
    const attSupplyCost = Math.round(att.totalPersonnel * 0.03 * march.supplyMult);
    const defSupplyCost = Math.round(def.totalPersonnel * 0.02 * march.supplyMult);

    setWarResult({ att, def, ratio, outcome, attCas, defCas, attEquipLoss, defEquipLoss, attSupplyCost, defSupplyCost, march });
  }

  async function commitWar() {
    if (!warResult) return;
    if (!confirm("确认将这次推演结果写入“军事冲突”并自动记录历史吗？")) return;
    const attNames = warForm.attacker_ids.map(id => nameOf(id)).join("、");
    const defNames = warForm.defender_ids.map(id => nameOf(id)).join("、");
    const name = warForm.name.trim() || `${attNames} 对 ${defNames} 军事推演`;
    const status = warResult.outcome === "僵持" ? "僵持" : "已结束";
    const attForces = forces.filter(f => attackerForceIds.includes(f.id)).map(f => `${f.name}(${f.branch})`).join("、");
    const defForces = forces.filter(f => defenderForceIds.includes(f.id)).map(f => `${f.name}(${f.branch})`).join("、");
    const desc = `推演结果：${warResult.outcome}｜时代规则：${warRules.era_name || "未命名"}｜进攻方联盟 ${attNames}（参战：${attForces || "无"}）战力 ${Math.round(warResult.att.power)}，防守方联盟 ${defNames}（参战：${defForces || "无"}）战力 ${Math.round(warResult.def.power)}；预计伤亡 攻 ${warResult.attCas} / 守 ${warResult.defCas}；装备损耗 攻 ${warResult.attEquipLoss} / 守 ${warResult.defEquipLoss}；粮草消耗 攻 ${warResult.attSupplyCost} / 守 ${warResult.defSupplyCost}；行军：${warResult.march.label}；${warForm.siege ? `守城加成已计入（防守城市：${warResult.def.defenseCityName}，城防 ${warResult.def.fort}）` : "野战"}。`;
    const today = new Date().toISOString().slice(0, 10);
    const payload: any = {
      name,
      status,
      start_date: today,
      end_date: status === "已结束" ? today : null,
      attacker_id: warForm.attacker_ids[0] || null,
      defender_id: warForm.defender_ids[0] || null,
      casualty_attacker: warResult.attCas,
      casualty_defender: warResult.defCas,
      description: desc,
      updated_at: new Date().toISOString(),
      attacker_force_ids: attackerForceIds,
      defender_force_ids: defenderForceIds,
      attacker_ids: warForm.attacker_ids,
      defender_ids: warForm.defender_ids,
      war_rule_snapshot: { era_name: warRules.era_name, allowed_branches: warRules.allowed_branches, attack_rules: warRules.attack_rules }
    };
    const r = await supabase.from("military_conflicts").insert(payload);
    if (r.error) return alert("写入失败：" + r.error.message);
    alert("已写入军事冲突并记录历史");
    setWarResult(null);
    setWarForm({ attacker_ids: [], defender_ids: [], march: "border", siege: true, name: "", defender_city_id: "" });
    setAttackerForceIds([]);
    setDefenderForceIds([]);
    await loadAll();
    await onReload();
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
        <div className="stat"><div className="stathead"><span>军事冲突</span></div><strong>{money(stats.activeConflicts)}/{money(stats.totalConflicts)}</strong><small>进行中/僵持 vs 总数</small></div>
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
            <button className={tab === "war" ? "gold" : "secondary"} onClick={() => setTab("war")}><Swords size={14} />战争推演</button>
            {tab !== "war" && (
              <>
                <select value={filterCountry} onChange={e => setFilterCountry(e.target.value)} style={{ background: "#0b1524", border: "1px solid var(--line)", borderRadius: 6, padding: "7px", color: "var(--text)" }}>
                  <option value="">全部国家</option>
                  {countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <div className="search"><Search size={15} /><input placeholder="搜索国家/名称/说明" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} /></div>
              </>
            )}
            {isAdmin && tab === "forces" && <button className="gold" onClick={() => openForce()}><Plus size={14} />新增部队</button>}
            {isAdmin && tab === "equipment" && <button className="gold" onClick={() => openEquip()}><Plus size={14} />新增装备</button>}
            {isAdmin && tab === "budgets" && <button className="gold" onClick={() => openBudget()}><Plus size={14} />新增预算</button>}
            {isAdmin && tab === "conflicts" && <button className="gold" onClick={() => openConflict()}><Plus size={14} />新增冲突</button>}
          </div>
        </div>

        {tab === "forces" && (
          <div className="tablewrap">
            <table>
              <thead><tr><th>国家</th><th>军种</th><th>部队名称</th><th>兵力</th><th>粮草</th><th>训练</th><th>指挥官</th><th>状态</th><th>说明</th>{isAdmin && <th>操作</th>}</tr></thead>
              <tbody>
                {visibleForces.map(f => (
                  <tr key={f.id}>
                    <td><b>{nameOf(f.country_id)}</b></td>
                    <td>{f.branch}</td>
                    <td>{f.name}</td>
                    <td>{money(f.personnel)}</td>
                    <td>{Number(f.supply ?? 80)}%</td>
                    <td>{Number(f.training ?? 60)}%</td>
                    <td>{f.commander || "—"}</td>
                    <td>{f.status}</td>
                    <td style={{ maxWidth: 220, whiteSpace: "normal" }}>{f.description || "—"}</td>
                    {isAdmin && <td><div style={{ display: "flex", gap: 6 }}><button className="secondary" style={{ padding: "5px 8px" }} onClick={() => openForce(f)}><Save size={13} /></button><button className="danger" style={{ padding: "5px 8px" }} onClick={() => deleteForce(f.id)}><Trash2 size={13} /></button></div></td>}
                  </tr>
                ))}
                {fList.length > 6 && (
                  <tr><td colSpan={isAdmin ? 10 : 9}><button type="button" className="secondary" style={{ marginTop: 6, padding: "4px 10px", fontSize: 12 }} onClick={() => setShowAllForces(!showAllForces)}>{showAllForces ? "收起 ▲" : `展开其余 ${fList.length - 6} 项 ▼`}</button></td></tr>
                )}
              </tbody>
            </table>
            {!fList.length && <div className="empty"><Shield size={26} /><span>暂无军队组织记录</span></div>}
          </div>
        )}

        {tab === "equipment" && (
          <div className="tablewrap">
            <table>
              <thead><tr><th>国家</th><th>装备名称</th><th>类别</th><th>数量</th><th>状态</th><th>说明</th>{isAdmin && <th>操作</th>}</tr></thead>
              <tbody>
                {visibleEquipment.map(x => (
                  <tr key={x.id}>
                    <td><b>{nameOf(x.country_id)}</b></td>
                    <td>{x.name}</td>
                    <td>{x.category}</td>
                    <td>{money(x.quantity)}</td>
                    <td>{x.status}</td>
                    <td style={{ maxWidth: 220, whiteSpace: "normal" }}>{x.description || "—"}</td>
                    {isAdmin && <td><div style={{ display: "flex", gap: 6 }}><button className="secondary" style={{ padding: "5px 8px" }} onClick={() => openEquip(x)}><Save size={13} /></button><button className="danger" style={{ padding: "5px 8px" }} onClick={() => deleteEquip(x.id)}><Trash2 size={13} /></button></div></td>}
                  </tr>
                ))}
                {eList.length > 6 && (
                  <tr><td colSpan={isAdmin ? 7 : 6}><button type="button" className="secondary" style={{ marginTop: 6, padding: "4px 10px", fontSize: 12 }} onClick={() => setShowAllEquipment(!showAllEquipment)}>{showAllEquipment ? "收起 ▲" : `展开其余 ${eList.length - 6} 项 ▼`}</button></td></tr>
                )}
              </tbody>
            </table>
            {!eList.length && <div className="empty"><Shield size={26} /><span>暂无装备档案</span></div>}
          </div>
        )}

        {tab === "budgets" && (
          <div className="tablewrap">
            <table>
              <thead><tr><th>国家</th><th>年度</th><th>批准预算</th><th>实际支出</th><th>说明</th>{isAdmin && <th>操作</th>}</tr></thead>
              <tbody>
                {visibleBudgets.map(b => (
                  <tr key={b.id}>
                    <td><b>{nameOf(b.country_id)}</b></td>
                    <td>{b.year}</td>
                    <td>{money(b.approved_budget)}</td>
                    <td>{money(b.actual_spent)}</td>
                    <td style={{ maxWidth: 240, whiteSpace: "normal" }}>{b.description || "—"}</td>
                    {isAdmin && <td><div style={{ display: "flex", gap: 6 }}><button className="secondary" style={{ padding: "5px 8px" }} onClick={() => openBudget(b)}><Save size={13} /></button><button className="danger" style={{ padding: "5px 8px" }} onClick={() => deleteBudget(b.id)}><Trash2 size={13} /></button></div></td>}
                  </tr>
                ))}
                {bList.length > 6 && (
                  <tr><td colSpan={isAdmin ? 6 : 5}><button type="button" className="secondary" style={{ marginTop: 6, padding: "4px 10px", fontSize: 12 }} onClick={() => setShowAllBudgets(!showAllBudgets)}>{showAllBudgets ? "收起 ▲" : `展开其余 ${bList.length - 6} 项 ▼`}</button></td></tr>
                )}
              </tbody>
            </table>
            {!bList.length && <div className="empty"><Shield size={26} /><span>暂无国防预算记录</span></div>}
          </div>
        )}

        {tab === "conflicts" && (
          <div className="tablewrap">
            <table>
              <thead><tr><th>冲突名称</th><th>进攻方</th><th>防御方</th><th>状态</th><th>起止</th><th>伤亡（攻/守）</th><th>说明</th>{isAdmin && <th>操作</th>}</tr></thead>
              <tbody>
                {visibleConflicts.map(c => (
                  <tr key={c.id}>
                    <td><b>{c.name}</b></td>
                    <td>{nameOf(c.attacker_id)}</td>
                    <td>{nameOf(c.defender_id)}</td>
                    <td>{c.status}</td>
                    <td>{c.start_date || "—"} ~ {c.end_date || "—"}</td>
                    <td>{money(c.casualty_attacker)} / {money(c.casualty_defender)}</td>
                    <td style={{ maxWidth: 220, whiteSpace: "normal" }}>{c.description || "—"}</td>
                    {isAdmin && <td><div style={{ display: "flex", gap: 6 }}><button className="secondary" style={{ padding: "5px 8px" }} onClick={() => openConflict(c)}><Save size={13} /></button><button className="danger" style={{ padding: "5px 8px" }} onClick={() => deleteConflict(c.id)}><Trash2 size={13} /></button></div></td>}
                  </tr>
                ))}
                {cList.length > 6 && (
                  <tr><td colSpan={isAdmin ? 8 : 7}><button type="button" className="secondary" style={{ marginTop: 6, padding: "4px 10px", fontSize: 12 }} onClick={() => setShowAllConflicts(!showAllConflicts)}>{showAllConflicts ? "收起 ▲" : `展开其余 ${cList.length - 6} 项 ▼`}</button></td></tr>
                )}
              </tbody>
            </table>
            {!cList.length && <div className="empty"><Shield size={26} /><span>暂无军事冲突记录</span></div>}
          </div>
        )}

        {tab === "war" && (
          <div>
            <div className="panel" style={{ marginTop: 8, background: "#0c1625" }}>
              <div className="panelhead">
                <h2 style={{ fontSize: 15 }}>当前时代兵种规则：{warRules.era_name || "未命名"}</h2>
                {isAdmin && <button type="button" className="secondary" onClick={() => setShowRules(!showRules)}>{showRules ? "收起编辑" : "展开编辑"}</button>}
              </div>
              <div className="hint">
                允许参战兵种：{(warRules.allowed_branches || []).join("、") || "未限制"}
              </div>
              {isAdmin && showRules && (
                <div style={{ marginTop: 10 }}>
                  <label className="field">时代名称
                    <input value={warRulesForm.era_name || ""} onChange={e => setWarRulesForm({ ...warRulesForm, era_name: e.target.value })} placeholder="例如：冷兵器时代 / 火器时代 / 现代" />
                  </label>
                  <div className="field">允许参战兵种
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                      {branches.map(b => (
                        <label key={b} style={{ display: "inline-flex", gap: 4, alignItems: "center", fontSize: 12 }}>
                          <input
                            type="checkbox"
                            checked={(warRulesForm.allowed_branches || []).includes(b)}
                            onChange={e => {
                              const arr = new Set(warRulesForm.allowed_branches || []);
                              if (e.target.checked) arr.add(b); else arr.delete(b);
                              setWarRulesForm({ ...warRulesForm, allowed_branches: Array.from(arr) });
                            }}
                          />
                          {b}
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="field">兵种可攻击关系（勾选该兵种可攻击的兵种）
                    {branches.map(b => (
                      <div key={b} style={{ marginBottom: 6 }}>
                        <b style={{ fontSize: 12 }}>{b} 可攻击：</b>
                        <span style={{ display: "inline-flex", flexWrap: "wrap", gap: 8, marginLeft: 6 }}>
                          {branches.map(t => (
                            <label key={t} style={{ display: "inline-flex", gap: 3, alignItems: "center", fontSize: 11 }}>
                              <input
                                type="checkbox"
                                checked={((warRulesForm.attack_rules || {})[b] || []).includes(t)}
                                onChange={e => updateAttackRule(b, t, e.target.checked)}
                              />
                              {t}
                            </label>
                          ))}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="actions">
                    <button type="button" className="gold" onClick={saveWarRules}><Save size={14} />保存时代规则</button>
                  </div>
                </div>
              )}
            </div>

            <div className="formgrid" style={{ marginTop: 12 }}>
              <div className="field">进攻方联盟国家（可多选，组成盟军）
                <div style={{ maxHeight: 150, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 6, padding: 8 }}>
                  {countries.map(c => (
                    <label key={c.id} style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12, marginBottom: 4, opacity: warForm.defender_ids.includes(c.id) ? 0.4 : 1 }}>
                      <input
                        type="checkbox"
                        disabled={warForm.defender_ids.includes(c.id)}
                        checked={warForm.attacker_ids.includes(c.id)}
                        onChange={e => toggleWarCountry("att", c.id, e.target.checked)}
                      />
                      {c.name}（科技 {c.tech_level ?? 1}）
                    </label>
                  ))}
                </div>
              </div>
              <div className="field">防守方联盟国家（可多选，组成盟军）
                <div style={{ maxHeight: 150, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 6, padding: 8 }}>
                  {countries.map(c => (
                    <label key={c.id} style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12, marginBottom: 4, opacity: warForm.attacker_ids.includes(c.id) ? 0.4 : 1 }}>
                      <input
                        type="checkbox"
                        disabled={warForm.attacker_ids.includes(c.id)}
                        checked={warForm.defender_ids.includes(c.id)}
                        onChange={e => toggleWarCountry("def", c.id, e.target.checked)}
                      />
                      {c.name}（科技 {c.tech_level ?? 1}）
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="formgrid">
              <div className="field">进攻方参战部队（可多选）
                <div style={{ maxHeight: 200, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 6, padding: 8 }}>
                  {warForm.attacker_ids.map(cid => (
                    <div key={cid} style={{ marginBottom: 10 }}>
                      <b style={{ fontSize: 12 }}>{nameOf(cid)}</b>
                      {forces.filter(f => f.country_id === cid).map(f => (
                        <label key={f.id} style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12, marginBottom: 3 }}>
                          <input
                            type="checkbox"
                            checked={attackerForceIds.includes(f.id)}
                            onChange={e => setAttackerForceIds(prev => e.target.checked ? [...prev, f.id] : prev.filter(x => x !== f.id))}
                          />
                          {f.name}（{f.branch} · {Number(f.personnel || 0).toLocaleString("zh-CN")}）
                        </label>
                      ))}
                      {!forces.filter(f => f.country_id === cid).length && <div className="hint">该国暂无部队</div>}
                    </div>
                  ))}
                  {!warForm.attacker_ids.length && <div className="hint">请先选择进攻方国家</div>}
                </div>
              </div>
              <div className="field">防守方参战部队（可多选）
                <div style={{ maxHeight: 200, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 6, padding: 8 }}>
                  {warForm.defender_ids.map(cid => (
                    <div key={cid} style={{ marginBottom: 10 }}>
                      <b style={{ fontSize: 12 }}>{nameOf(cid)}</b>
                      {forces.filter(f => f.country_id === cid).map(f => (
                        <label key={f.id} style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12, marginBottom: 3 }}>
                          <input
                            type="checkbox"
                            checked={defenderForceIds.includes(f.id)}
                            onChange={e => setDefenderForceIds(prev => e.target.checked ? [...prev, f.id] : prev.filter(x => x !== f.id))}
                          />
                          {f.name}（{f.branch} · {Number(f.personnel || 0).toLocaleString("zh-CN")}）
                        </label>
                      ))}
                      {!forces.filter(f => f.country_id === cid).length && <div className="hint">该国暂无部队</div>}
                    </div>
                  ))}
                  {!warForm.defender_ids.length && <div className="hint">请先选择防守方国家</div>}
                </div>
              </div>
            </div>

            <div className="formgrid">
              <label className="field">防守城市（守城战使用）
                <select value={warForm.defender_city_id} onChange={e => setWarForm({ ...warForm, defender_city_id: e.target.value })}>
                  <option value="">默认联盟首都/第一城平均</option>
                  {cities.filter(c => warForm.defender_ids.includes(c.country_id)).map(c => (
                    <option key={c.id} value={c.id}>{nameOf(c.country_id)} · {c.name}（城防 {c.fortification}）{c.is_capital ? "（首都）" : ""}</option>
                  ))}
                </select>
              </label>
              <label className="field">行军时间 / 距离
                <select value={warForm.march} onChange={e => setWarForm({ ...warForm, march: e.target.value })}>
                  {marchOptions.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
              </label>
              <label className="field">推演名称（可选）
                <input value={warForm.name} onChange={e => setWarForm({ ...warForm, name: e.target.value })} placeholder="例如：盟军南境战役推演" />
              </label>
            </div>

            <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, cursor: "pointer" }}>
              <input type="checkbox" checked={warForm.siege} onChange={e => setWarForm({ ...warForm, siege: e.target.checked })} />
              守城战（使用所选防守城市或联盟首都城防加成）
            </label>

            <div className="actions">
              <button className="gold" onClick={runWarSim}><Swords size={14} />开始推演</button>
            </div>

            {warResult && (
              <div className="panel" style={{ marginTop: 16, background: "#0c1625" }}>
                <h2>推演结果：{warResult.outcome}</h2>
                <p className="hint">战力比：{warResult.ratio.toFixed(2)} · 行军：{warResult.march.label} · {warForm.siege ? `守城战（防守城市：${warResult.def.defenseCityName}，城防 ${Number(warResult.def.fort).toFixed(0)}）` : "野战"}</p>
                <p className="hint">时代规则：{warRules.era_name || "未命名"} · 允许兵种：{(warRules.allowed_branches || []).join("、") || "未限制"} · 进攻方兵种克制修正：{warResult.att.attBranchMod ? warResult.att.attBranchMod.toFixed(2) : "1.00"}</p>
                {warResult.att.disabledBranches.length > 0 && <p className="hint">进攻方被时代规则禁用兵种：{warResult.att.disabledBranches.join("、")}（已按 15% 战力计入）</p>}
                {warResult.def.disabledBranches.length > 0 && <p className="hint">防守方被时代规则禁用兵种：{warResult.def.disabledBranches.join("、")}（已按 15% 战力计入）</p>}
                <div className="stats compact" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))" }}>
                  <div className="stat"><div className="stathead"><span>进攻方联盟战力</span></div><strong>{money(Math.round(warResult.att.power))}</strong><small>{warForm.attacker_ids.map(nameOf).join("、")} · 兵力 {money(warResult.att.totalPersonnel)} · 加权科技 {Number(warResult.att.tech).toFixed(1)}</small></div>
                  <div className="stat"><div className="stathead"><span>防守方联盟战力</span></div><strong>{money(Math.round(warResult.def.power))}</strong><small>{warForm.defender_ids.map(nameOf).join("、")} · 兵力 {money(warResult.def.totalPersonnel)} · 加权科技 {Number(warResult.def.tech).toFixed(1)}</small></div>
                  <div className="stat"><div className="stathead"><span>预计伤亡（攻 / 守）</span></div><strong>{money(warResult.attCas)} / {money(warResult.defCas)}</strong><small>按战力比推算</small></div>
                  <div className="stat"><div className="stathead"><span>装备损耗（攻 / 守）</span></div><strong>{money(warResult.attEquipLoss)} / {money(warResult.defEquipLoss)}</strong><small>按双方装备总量</small></div>
                  <div className="stat"><div className="stathead"><span>粮草消耗（攻 / 守，相对值）</span></div><strong>{money(warResult.attSupplyCost)} / {money(warResult.defSupplyCost)}</strong><small>受行军距离与兵力影响</small></div>
                  <div className="stat"><div className="stathead"><span>双方粮草 / 训练</span></div><strong style={{ fontSize: 14 }}>{Number(warResult.att.avgSupply).toFixed(0)}% / {Number(warResult.def.avgSupply).toFixed(0)}%</strong><small>训练 {Number(warResult.att.avgTraining).toFixed(0)}% / {Number(warResult.def.avgTraining).toFixed(0)}%</small></div>
                </div>
                <div className="actions">
                  <button className="gold" onClick={commitWar}><Save size={14} />确认写入军事冲突并记录历史</button>
                  <button className="secondary" onClick={() => setWarResult(null)}>放弃</button>
                </div>
                <p className="hint" style={{ marginTop: 8 }}>推演不会自动扣国家兵力、国库或装备；确认后只写入“军事冲突”和“历史事件”，数值调整需管理员手动维护。</p>
              </div>
            )}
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
              <label className="field">粮草充足度 %<input type="number" min={0} max={100} value={forceForm.supply} onChange={e => setForceForm({ ...forceForm, supply: e.target.value as any })} /></label>
              <label className="field">训练水平 %<input type="number" min={0} max={100} value={forceForm.training} onChange={e => setForceForm({ ...forceForm, training: e.target.value as any })} /></label>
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
