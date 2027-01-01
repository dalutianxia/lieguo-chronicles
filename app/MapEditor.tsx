"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Upload, Save, Trash2, MapPin, Hand, ZoomIn, ZoomOut, RotateCcw, Plus, Undo2, Ruler } from "lucide-react";

type CountryLite = { id: string; name: string; area?: number; area_km2?: number };
type Territory = { id: string; country_id: string; points: [number, number][]; color?: string | null };
type Prefecture = { id: string; country_id: string; name: string; points?: [number, number][] | null; color?: string | null; area_km2?: number };
type County = { id: string; country_id: string; prefecture_id?: string | null; name: string; points?: [number, number][] | null; color?: string | null; area_km2?: number };
type City = { id: string; country_id: string; name: string; is_capital: boolean; population: number; economy: number; gdp?: number; map_x?: number | null; map_y?: number | null };

type EditMode = "browse" | "edit_country" | "edit_prefecture" | "edit_county" | "city_place";
type FilterKey = "country" | "pref" | "county" | null;

const MODES: [EditMode, string][] = [
  ["browse", "浏览查看"],
  ["edit_country", "编辑国家"],
  ["edit_prefecture", "编辑郡"],
  ["edit_county", "编辑县"],
  ["city_place", "放置城市"],
];

const PALETTE = ["#d7b56e", "#83c9a5", "#8ba8d4", "#d68c8c", "#b38bd4", "#d4b88b", "#7fc7c9", "#c9a0dc", "#d9a066", "#88b27d"];

function polygonArea(points: [number, number][]): number {
  if (points.length < 3) return 0;
  let s = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

function labelPos(points?: [number, number][] | null): [number, number] | null {
  if (!points || points.length === 0) return null;
  let sx = 0, sy = 0;
  points.forEach(p => { sx += p[0]; sy += p[1]; });
  return [sx / points.length, sy / points.length];
}

export default function MapEditor({ countries, isAdmin, onReload }: { countries: CountryLite[]; isAdmin: boolean; onReload: () => Promise<void> | void }) {
  const [mapImage, setMapImage] = useState("");
  const [territories, setTerritories] = useState<Territory[]>([]);
  const [prefectures, setPrefectures] = useState<Prefecture[]>([]);
  const [counties, setCounties] = useState<County[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [mode, setMode] = useState<EditMode>("browse");

  const [kmPerUnit, setKmPerUnit] = useState(10);
  const [scaleInput, setScaleInput] = useState(10);

  const [layerCountry, setLayerCountry] = useState(true);
  const [layerPref, setLayerPref] = useState(false);
  const [layerCounty, setLayerCounty] = useState(false);
  const [layerCity, setLayerCity] = useState(true);

  const [selectedViewCountryIds, setSelectedViewCountryIds] = useState<string[]>([]);
  const [selectedViewPrefIds, setSelectedViewPrefIds] = useState<string[]>([]);
  const [selectedViewCountyIds, setSelectedViewCountyIds] = useState<string[]>([]);
  const [activeFilter, setActiveFilter] = useState<FilterKey>(null);
  const [selectedCountryId, setSelectedCountryId] = useState<string | null>(null);

  const [targetCountryId, setTargetCountryId] = useState("");
  const [targetPrefId, setTargetPrefId] = useState("");
  const [targetCountyId, setTargetCountyId] = useState("");
  const [targetCityId, setTargetCityId] = useState("");
  const [color, setColor] = useState("#c7a45c");

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const [editPoints, setEditPoints] = useState<[number, number][]>([]);
  const [draggingVertex, setDraggingVertex] = useState<number | null>(null);
  const [lastPointInfo, setLastPointInfo] = useState("");
  const [showCityLabel, setShowCityLabel] = useState<string | null>(null);

  const [selectedTerritoryId, setSelectedTerritoryId] = useState<string | null>(null);

  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const loadedTargetRef = useRef<string>("");

  async function loadAll() {
    const [m, sc, t, p, c, ct] = await Promise.all([
      supabase.from("world_settings").select("*").eq("key", "main_map").maybeSingle(),
      supabase.from("world_settings").select("*").eq("key", "map_scale").maybeSingle(),
      supabase.from("territories").select("*"),
      supabase.from("prefectures").select("*"),
      supabase.from("counties").select("*"),
      supabase.from("cities").select("*"),
    ]);
    if (m.data?.value?.url) setMapImage(m.data.value.url);
    if (sc.data?.value?.km_per_unit) {
      const v = Number(sc.data.value.km_per_unit);
      setKmPerUnit(v);
      setScaleInput(v);
    }
    setTerritories(t.data || []);
    setPrefectures(p.data || []);
    setCounties(c.data || []);
    setCities(ct.data || []);
  }

  useEffect(() => { loadAll(); }, []);

  const isEditCountry = mode === "edit_country";
  const isEditPref = mode === "edit_prefecture";
  const isEditCounty = mode === "edit_county";
  const isCityPlace = mode === "city_place";
  const isDrawingMode = isEditCountry || isEditPref || isEditCounty;

  const countryTerritories = useMemo(
    () => (isEditCountry && targetCountryId ? territories.filter(t => t.country_id === targetCountryId) : []),
    [territories, isEditCountry, targetCountryId]
  );

  useEffect(() => {
    if (isEditCountry) {
      if (!targetCountryId) {
        setEditPoints([]);
        setSelectedTerritoryId(null);
        loadedTargetRef.current = "";
        return;
      }
      const key = `c:${targetCountryId}`;
      if (loadedTargetRef.current === key || (loadedTargetRef.current && loadedTargetRef.current.startsWith("t:") && territories.some(t => t.id === loadedTargetRef.current!.slice(2) && t.country_id === targetCountryId))) return;
      loadedTargetRef.current = key;
      const list = territories.filter(t => t.country_id === targetCountryId);
      if (list.length > 0) {
        setSelectedTerritoryId(list[0].id);
        setEditPoints(list[0].points || []);
        if (list[0].color) setColor(list[0].color);
      } else {
        setSelectedTerritoryId(null);
        setEditPoints([]);
      }
    } else if (isEditPref) {
      if (!targetPrefId) { setEditPoints([]); loadedTargetRef.current = ""; return; }
      const key = `p:${targetPrefId}`;
      if (loadedTargetRef.current === key) return;
      loadedTargetRef.current = key;
      const p = prefectures.find(x => x.id === targetPrefId);
      setEditPoints(p?.points || []);
      if (p?.color) setColor(p.color);
    } else if (isEditCounty) {
      if (!targetCountyId) { setEditPoints([]); loadedTargetRef.current = ""; return; }
      const key = `k:${targetCountyId}`;
      if (loadedTargetRef.current === key) return;
      loadedTargetRef.current = key;
      const c = counties.find(x => x.id === targetCountyId);
      setEditPoints(c?.points || []);
      if (c?.color) setColor(c.color);
    }
  }, [isEditCountry, isEditPref, isEditCounty, targetCountryId, targetPrefId, targetCountyId, territories, prefectures, counties]);

  async function saveScale() {
    const val = Number(scaleInput);
    if (!(val > 0)) return alert("比例尺必须大于 0");
    const r = await supabase.from("world_settings").upsert({ key: "map_scale", value: { km_per_unit: val } }, { onConflict: "key" });
    if (r.error) return alert("保存比例尺失败：" + r.error.message);
    setKmPerUnit(val);
    await supabase.rpc("recalc_map_areas");
    await loadAll();
    await onReload();
    alert("比例尺已保存，面积已重新计算");
  }

  function changeMode(m: EditMode) {
    setMode(m);
    loadedTargetRef.current = "";
    setEditPoints([]);
    setDraggingVertex(null);
    setSelectedTerritoryId(null);
    if (m === "edit_country") setLayerCountry(true);
    if (m === "edit_prefecture") setLayerPref(true);
    if (m === "edit_county") setLayerCounty(true);
    if (m === "city_place") setLayerCity(true);
  }

  function toSvgPoint(e: React.PointerEvent<SVGSVGElement>): [number, number] | null {
    const svg = e.currentTarget;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const p = pt.matrixTransform(ctm.inverse());
    return [Math.round(p.x), Math.round(p.y)];
  }

  const viewW = 1000 / zoom, viewH = 600 / zoom;
  const centerX = pan.x + viewW / 2;
  const centerY = pan.y + viewH / 2;
  const draftArea = useMemo(() => polygonArea(editPoints) * kmPerUnit * kmPerUnit, [editPoints, kmPerUnit]);

  function countryColor(countryId: string, explicit?: string | null) {
    if (explicit) return explicit;
    const idx = Math.max(0, countries.findIndex(c => c.id === countryId));
    return PALETTE[idx % PALETTE.length];
  }

  function canPlacePoint() {
    if (!isAdmin || !isDrawingMode) return false;
    if (isEditCountry) return !!targetCountryId;
    if (isEditPref) return !!targetPrefId;
    if (isEditCounty) return !!targetCountyId;
    return false;
  }

  function onPointerDown(e: React.PointerEvent<SVGSVGElement>) {
    const targetEl = e.target as Element;
    if (targetEl.closest("[data-city]")) return;

    const vertexEl = targetEl.closest("[data-vertex]");
    if (vertexEl && isDrawingMode) {
      const idx = Number(vertexEl.getAttribute("data-vertex"));
      if (!isNaN(idx)) {
        setDraggingVertex(idx);
        dragRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }

    if (isCityPlace && targetCityId && !dragging) {
      const p = toSvgPoint(e);
      if (p) placeCity(p);
      return;
    }

    dragRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (draggingVertex !== null) {
      const p = toSvgPoint(e);
      if (p) {
        setEditPoints(prev => {
          if (draggingVertex >= prev.length) return prev;
          const arr = prev.slice();
          arr[draggingVertex] = p;
          return arr;
        });
        setLastPointInfo(`${p[0]}, ${p[1]}`);
      }
      return;
    }
    if (dragRef.current) {
      const dx = e.clientX - dragRef.current.x;
      const dy = e.clientY - dragRef.current.y;
      const scaleX = viewW / e.currentTarget.clientWidth;
      const scaleY = viewH / e.currentTarget.clientHeight;
      setPan({
        x: Math.min(Math.max(0, dragRef.current.panX - dx * scaleX), 1000 - viewW),
        y: Math.min(Math.max(0, dragRef.current.panY - dy * scaleY), 600 - viewH)
      });
    }
  }

  function onPointerUp(e: React.PointerEvent<SVGSVGElement>) {
    if (draggingVertex !== null) {
      const start = dragRef.current;
      const moved = start ? Math.hypot(e.clientX - start.x, e.clientY - start.y) > 4 : false;
      const idx = draggingVertex;
      setDraggingVertex(null);
      dragRef.current = null;
      if (!moved) {
        setEditPoints(prev => {
          if (prev.length <= 3) return prev;
          return prev.filter((_, i) => i !== idx);
        });
      }
      return;
    }
    dragRef.current = null;
  }

  function placePoint() {
    if (!canPlacePoint()) return alert("请先选择要编辑的国家/郡/县");
    const p: [number, number] = [Math.round(centerX), Math.round(centerY)];
    setEditPoints(prev => [...prev, p]);
    setLastPointInfo(`${p[0]}, ${p[1]}`);
  }

  function undoPoint() {
    setEditPoints(prev => prev.slice(0, -1));
  }

  function selectTerritory(t: Territory) {
    loadedTargetRef.current = `t:${t.id}`;
    setSelectedTerritoryId(t.id);
    setEditPoints(t.points || []);
    if (t.color) setColor(t.color);
    setDraggingVertex(null);
  }

  function startNewTerritory() {
    if (!targetCountryId) return alert("请先选择国家");
    loadedTargetRef.current = `new:${targetCountryId}`;
    setSelectedTerritoryId(null);
    setEditPoints([]);
    setDraggingVertex(null);
  }

  async function deleteSelectedTerritory() {
    if (!selectedTerritoryId) return alert("未选中任何区域");
    if (!confirm("删除这个区域块？其他区域不受影响。")) return;
    const r = await supabase.from("territories").delete().eq("id", selectedTerritoryId);
    if (r.error) return alert("删除失败：" + r.error.message);
    loadedTargetRef.current = "";
    setSelectedTerritoryId(null);
    setEditPoints([]);
    await loadAll();
    await onReload();
  }

  async function saveShape() {
    if (editPoints.length < 3) return alert("至少需要 3 个点才能闭合保存");
    if (!isAdmin) return;
    try {
      if (isEditCountry) {
        if (!targetCountryId) return alert("请选择国家");
        if (selectedTerritoryId) {
          const r = await supabase.from("territories").update({ points: editPoints, color }).eq("id", selectedTerritoryId);
          if (r.error) throw r.error;
        } else {
          const r = await supabase.from("territories").insert({ country_id: targetCountryId, points: editPoints, color }).select("*").single();
          if (r.error) throw r.error;
          if (r.data?.id) {
            setSelectedTerritoryId(r.data.id);
            loadedTargetRef.current = `t:${r.data.id}`;
          }
        }
      } else if (isEditPref) {
        if (!targetPrefId) return alert("请选择郡");
        const r = await supabase.from("prefectures").update({ points: editPoints, color }).eq("id", targetPrefId);
        if (r.error) throw r.error;
      } else if (isEditCounty) {
        if (!targetCountyId) return alert("请选择县");
        const r = await supabase.from("counties").update({ points: editPoints, color }).eq("id", targetCountyId);
        if (r.error) throw r.error;
      }
      await loadAll();
      await onReload();
      alert("边界已保存");
    } catch (err: any) {
      alert("保存失败：" + (err?.message || String(err)));
    }
  }

  async function clearTarget() {
    if (isEditCountry && targetCountryId) {
      if (!confirm("删除该国家的全部区域块？")) return;
      const r = await supabase.from("territories").delete().eq("country_id", targetCountryId);
      if (r.error) return alert("删除国界失败：" + r.error.message);
      loadedTargetRef.current = "";
      setSelectedTerritoryId(null);
      setEditPoints([]);
    } else if (isEditPref && targetPrefId) {
      if (!confirm("清除该郡边界？")) return;
      const r = await supabase.from("prefectures").update({ points: null }).eq("id", targetPrefId);
      if (r.error) return alert("清除郡界失败：" + r.error.message);
      loadedTargetRef.current = "";
      setEditPoints([]);
    } else if (isEditCounty && targetCountyId) {
      if (!confirm("清除该县边界？")) return;
      const r = await supabase.from("counties").update({ points: null }).eq("id", targetCountyId);
      if (r.error) return alert("清除县界失败：" + r.error.message);
      loadedTargetRef.current = "";
      setEditPoints([]);
    } else return;
    await loadAll();
    await onReload();
  }

  async function placeCity(p: [number, number]) {
    if (!targetCityId) return;
    const r = await supabase.from("cities").update({ map_x: p[0], map_y: p[1] }).eq("id", targetCityId);
    if (r.error) return alert("保存失败：" + r.error.message);
    await loadAll();
    await onReload();
  }

  async function uploadMap(file: File) {
    const ext = file.name.split(".").pop() || "png";
    const pathName = `${crypto.randomUUID()}.${ext}`;
    const r = await supabase.storage.from("world-assets").upload(pathName, file, { upsert: true });
    if (r.error) return alert("上传失败：" + r.error.message);
    const { data } = supabase.storage.from("world-assets").getPublicUrl(pathName);
    const url = data.publicUrl;
    const r2 = await supabase.from("world_settings").upsert({ key: "main_map", value: { url } }, { onConflict: "key" });
    if (r2.error) return alert("保存失败：" + r2.error.message);
    setMapImage(url);
  }

  function toggleViewCountry(id: string) {
    setSelectedViewCountryIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }
  function toggleViewPref(id: string) {
    setSelectedViewPrefIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }
  function toggleViewCounty(id: string) {
    setSelectedViewCountyIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }

  const targetPrefs = useMemo(() => prefectures.filter(p => !targetCountryId || p.country_id === targetCountryId), [prefectures, targetCountryId]);
  const targetCounties = useMemo(() => counties.filter(c => !targetCountryId || c.country_id === targetCountryId), [counties, targetCountryId]);
  const targetCities = useMemo(() => cities.filter(c => !targetCountryId || c.country_id === targetCountryId), [cities, targetCountryId]);

  const visibleTerritories = useMemo(() => {
    if (selectedViewCountryIds.length === 0) return territories;
    return territories.filter(t => selectedViewCountryIds.includes(t.country_id));
  }, [territories, selectedViewCountryIds]);

  const visiblePrefs = useMemo(() => {
    const list = prefectures.filter(p => p.points && p.points.length >= 3);
    if (selectedViewPrefIds.length === 0) return list;
    return list.filter(p => selectedViewPrefIds.includes(p.id));
  }, [prefectures, selectedViewPrefIds]);

  const visibleCounties = useMemo(() => {
    const list = counties.filter(c => c.points && c.points.length >= 3);
    if (selectedViewCountyIds.length === 0) return list;
    return list.filter(c => selectedViewCountyIds.includes(c.id));
  }, [counties, selectedViewCountyIds]);

  const hasTargetCountryTerritory = isEditCountry && targetCountryId && countryTerritories.length > 0;
  const targetPref = prefectures.find(p => p.id === targetPrefId);
  const targetCounty = counties.find(c => c.id === targetCountyId);
  const hasTargetPref = isEditPref && targetPref && targetPref.points && targetPref.points.length >= 3;
  const hasTargetCounty = isEditCounty && targetCounty && targetCounty.points && targetCounty.points.length >= 3;

  const selectedCountry = countries.find(c => c.id === targetCountryId);
  const highlightedCountry = selectedCountryId ? countries.find(c => c.id === selectedCountryId) : null;

  const editingTerritoryId = isEditCountry ? selectedTerritoryId : null;
  const editingPrefId = isEditPref ? targetPrefId : "";
  const editingCountyId = isEditCounty ? targetCountyId : "";
  const isNewTerritory = isEditCountry && !!targetCountryId && !selectedTerritoryId;

  return (
    <div>
      <div className="panel maptools" style={{ marginBottom: 12 }}>
        <div className="panelhead">
          <h2>世界地图工作台</h2>
          <span className="hint">支持多块区域独立编辑/删除 · 拖动顶点微调 · 点击顶点删除</span>
        </div>

        {isAdmin && (
          <div className="toolbar" style={{ marginBottom: 8 }}>
            <label className="gold uploadbtn">
              <Upload size={14} /> 上传地图底图
              <input type="file" accept="image/*" onChange={e => e.target.files?.[0] && uploadMap(e.target.files[0])} />
            </label>
          </div>
        )}

        {isAdmin && (
          <div className="toolbar" style={{ marginBottom: 8 }}>
            <Ruler size={14} />
            <span className="hint">比例尺：每 1 地图单位 ≈</span>
            <input type="number" step="0.1" value={scaleInput} onChange={e => setScaleInput(Number(e.target.value) || 0)}
              style={{ width: 90, background: "#0b1524", border: "1px solid var(--line)", borderRadius: 6, padding: "6px", color: "var(--text)" }} />
            <span className="hint">公里</span>
            <button type="button" className="gold" onClick={saveScale}><Save size={14} /> 保存比例尺并重算面积</button>
            <span className="hint">当前：1 单位 = {kmPerUnit} km</span>
          </div>
        )}

        <div className="toolbar" style={{ marginBottom: 8 }}>
          {MODES.map(([id, label]) => (
            <button key={id} className={mode === id ? "gold" : "secondary"} onClick={() => changeMode(id)}>{label}</button>
          ))}
        </div>

        <div className="toolbar" style={{ marginBottom: 8, alignItems: "center" }}>
          <label style={{ display: "inline-flex", gap: 5, alignItems: "center", fontSize: 12 }}>
            <input type="checkbox" checked={layerCountry} onChange={e => setLayerCountry(e.target.checked)} /> 国家边界
          </label>
          <button type="button" className="secondary" style={{ padding: "4px 8px", fontSize: 11 }} onClick={() => setActiveFilter(activeFilter === "country" ? null : "country")}>
            筛选国家{selectedViewCountryIds.length ? `(${selectedViewCountryIds.length})` : ""}
          </button>
          <label style={{ display: "inline-flex", gap: 5, alignItems: "center", fontSize: 12 }}>
            <input type="checkbox" checked={layerPref} onChange={e => setLayerPref(e.target.checked)} /> 郡边界
          </label>
          <button type="button" className="secondary" style={{ padding: "4px 8px", fontSize: 11 }} onClick={() => setActiveFilter(activeFilter === "pref" ? null : "pref")}>
            筛选郡{selectedViewPrefIds.length ? `(${selectedViewPrefIds.length})` : ""}
          </button>
          <label style={{ display: "inline-flex", gap: 5, alignItems: "center", fontSize: 12 }}>
            <input type="checkbox" checked={layerCounty} onChange={e => setLayerCounty(e.target.checked)} /> 县边界
          </label>
          <button type="button" className="secondary" style={{ padding: "4px 8px", fontSize: 11 }} onClick={() => setActiveFilter(activeFilter === "county" ? null : "county")}>
            筛选县{selectedViewCountyIds.length ? `(${selectedViewCountyIds.length})` : ""}
          </button>
          <label style={{ display: "inline-flex", gap: 5, alignItems: "center", fontSize: 12 }}>
            <input type="checkbox" checked={layerCity} onChange={e => setLayerCity(e.target.checked)} /> 城市点
          </label>
        </div>

        <div className="toolbar" style={{ marginBottom: 8, alignItems: "center" }}>
          <span className="hint">图例：</span>
          <span style={{ display: "inline-flex", gap: 4, alignItems: "center", fontSize: 11 }}><span style={{ width: 10, height: 10, borderRadius: "50%", background: "#e7ca8d", display: "inline-block" }} /> 首都</span>
          <span style={{ display: "inline-flex", gap: 4, alignItems: "center", fontSize: 11 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: "#83c9a5", display: "inline-block" }} /> 城市</span>
          <span style={{ display: "inline-flex", gap: 4, alignItems: "center", fontSize: 11 }}><span style={{ width: 16, height: 3, background: "#d7b56e", display: "inline-block" }} /> 国家</span>
          <span style={{ display: "inline-flex", gap: 4, alignItems: "center", fontSize: 11 }}><span style={{ width: 16, height: 3, background: "#83c9a5", display: "inline-block" }} /> 郡</span>
          <span style={{ display: "inline-flex", gap: 4, alignItems: "center", fontSize: 11 }}><span style={{ width: 16, height: 3, background: "#8ba8d4", display: "inline-block" }} /> 县</span>
          {highlightedCountry && <span className="hint">已选中：<b style={{ color: "#e7ca8d" }}>{highlightedCountry.name}</b>（再点取消）</span>}
        </div>

        {activeFilter === "country" && (
          <div style={{ marginBottom: 8, maxHeight: 120, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 6, padding: 8 }}>
            <div className="hint" style={{ marginBottom: 4 }}>多选国家（再点取消，不选=全部）：</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              {countries.map(c => (
                <label key={c.id} style={{ display: "inline-flex", gap: 5, alignItems: "center", fontSize: 12 }}>
                  <input type="checkbox" checked={selectedViewCountryIds.includes(c.id)} onChange={() => toggleViewCountry(c.id)} />
                  {c.name}{c.area_km2 ? ` (${Number(c.area_km2).toFixed(0)}km²)` : ""}
                </label>
              ))}
            </div>
          </div>
        )}

        {activeFilter === "pref" && (
          <div style={{ marginBottom: 8, maxHeight: 120, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 6, padding: 8 }}>
            <div className="hint" style={{ marginBottom: 4 }}>多选郡（再点取消，不选=全部）：</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              {prefectures.map(p => (
                <label key={p.id} style={{ display: "inline-flex", gap: 5, alignItems: "center", fontSize: 12 }}>
                  <input type="checkbox" checked={selectedViewPrefIds.includes(p.id)} onChange={() => toggleViewPref(p.id)} />
                  {p.name}{p.area_km2 ? ` (${Number(p.area_km2).toFixed(0)}km²)` : ""}
                </label>
              ))}
              {!prefectures.length && <div className="hint">暂无郡</div>}
            </div>
          </div>
        )}

        {activeFilter === "county" && (
          <div style={{ marginBottom: 8, maxHeight: 120, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 6, padding: 8 }}>
            <div className="hint" style={{ marginBottom: 4 }}>多选县（再点取消，不选=全部）：</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              {counties.map(c => (
                <label key={c.id} style={{ display: "inline-flex", gap: 5, alignItems: "center", fontSize: 12 }}>
                  <input type="checkbox" checked={selectedViewCountyIds.includes(c.id)} onChange={() => toggleViewCounty(c.id)} />
                  {c.name}{c.area_km2 ? ` (${Number(c.area_km2).toFixed(0)}km²)` : ""}
                </label>
              ))}
              {!counties.length && <div className="hint">暂无县</div>}
            </div>
          </div>
        )}

        {(isEditCountry || isEditPref || isEditCounty || isCityPlace) && isAdmin && (
          <div className="toolbar" style={{ marginBottom: 8 }}>
            <select value={targetCountryId} onChange={e => { setTargetCountryId(e.target.value); setTargetPrefId(""); setTargetCountyId(""); setTargetCityId(""); }}
              style={{ background: "#0b1524", border: "1px solid var(--line)", borderRadius: 6, padding: "7px", color: "var(--text)" }}>
              <option value="">选择国家</option>
              {countries.map(c => <option key={c.id} value={c.id}>{c.name}{c.area_km2 ? ` (${Number(c.area_km2).toFixed(0)}km²)` : ""}</option>)}
            </select>

            {isEditPref && (
              <select value={targetPrefId} onChange={e => setTargetPrefId(e.target.value)}
                style={{ background: "#0b1524", border: "1px solid var(--line)", borderRadius: 6, padding: "7px", color: "var(--text)" }}>
                <option value="">选择郡</option>
                {targetPrefs.map(p => <option key={p.id} value={p.id}>{p.name}{p.area_km2 ? ` (${Number(p.area_km2).toFixed(0)}km²)` : ""}</option>)}
              </select>
            )}

            {isEditCounty && (
              <select value={targetCountyId} onChange={e => setTargetCountyId(e.target.value)}
                style={{ background: "#0b1524", border: "1px solid var(--line)", borderRadius: 6, padding: "7px", color: "var(--text)" }}>
                <option value="">选择县</option>
                {targetCounties.map(c => <option key={c.id} value={c.id}>{c.name}{c.area_km2 ? ` (${Number(c.area_km2).toFixed(0)}km²)` : ""}</option>)}
              </select>
            )}

            {isCityPlace && (
              <select value={targetCityId} onChange={e => setTargetCityId(e.target.value)}
                style={{ background: "#0b1524", border: "1px solid var(--line)", borderRadius: 6, padding: "7px", color: "var(--text)" }}>
                <option value="">选择城市</option>
                {targetCities.map(c => <option key={c.id} value={c.id}>{c.name}{c.is_capital ? "（首都）" : ""}</option>)}
              </select>
            )}

            {(isEditCountry || isEditPref || isEditCounty) && (
              <>
                <input type="color" value={color} onChange={e => setColor(e.target.value)} title="边界颜色"
                  style={{ width: 38, height: 34, padding: 0, border: "1px solid var(--line)", borderRadius: 6, background: "#0b1524" }} />
                <button type="button" className="danger" onClick={clearTarget} disabled={!(hasTargetCountryTerritory || hasTargetPref || hasTargetCounty)}>
                  <Trash2 size={14} /> {isEditCountry ? "删除全部区域" : "删除已保存边界"}
                </button>
              </>
            )}
          </div>
        )}

        {isEditCountry && targetCountryId && (
          <div className="toolbar" style={{ marginBottom: 8, flexWrap: "wrap" }}>
            <span className="hint">已保存区域：</span>
            {countryTerritories.map((t, idx) => (
              <button
                key={t.id}
                type="button"
                className={selectedTerritoryId === t.id ? "gold" : "secondary"}
                style={{ padding: "4px 8px", fontSize: 11 }}
                onClick={() => selectTerritory(t)}
              >
                区域{idx + 1}（{t.points?.length || 0}点）
              </button>
            ))}
            {countryTerritories.length === 0 && <span className="hint">暂无已保存区域</span>}
            <button type="button" className={isNewTerritory ? "gold" : "secondary"} style={{ padding: "4px 8px", fontSize: 11 }} onClick={startNewTerritory}>
              <Plus size={12} /> 新建区域
            </button>
            {selectedTerritoryId && (
              <button type="button" className="danger" style={{ padding: "4px 8px", fontSize: 11 }} onClick={deleteSelectedTerritory}>
                删除当前区域
              </button>
            )}
          </div>
        )}

        {isDrawingMode && (
          <div className="toolbar" style={{ marginBottom: 8, flexWrap: "wrap" }}>
            <button type="button" className="gold" onClick={placePoint} disabled={!canPlacePoint()}>
              <Plus size={14} /> 放置点（当前 {editPoints.length} 个）
            </button>
            <button type="button" className="secondary" onClick={undoPoint} disabled={!editPoints.length}>
              <Undo2 size={14} /> 撤销上一点
            </button>
            <button type="button" className="secondary" onClick={() => setEditPoints([])} disabled={!editPoints.length}>
              <Trash2 size={14} /> 清空未保存点
            </button>
            <button type="button" className="gold" onClick={saveShape} disabled={editPoints.length < 3}>
              <Save size={14} /> {isNewTerritory ? "保存新区域" : "保存当前区域"}
            </button>
            {editPoints.length >= 3 && <span className="hint">预计面积 {draftArea.toLocaleString("zh-CN", { maximumFractionDigits: 2 })} km²</span>}
            {lastPointInfo && <span className="hint">最近坐标：{lastPointInfo}</span>}
            <span className="hint">拖顶点微调，点击顶点删除；拖地图移动，准星放置点</span>
            {isEditCountry && selectedCountry && <span className="hint">国家面积：{Number(selectedCountry.area || selectedCountry.area_km2 || 0).toLocaleString("zh-CN")} km²</span>}
            {isEditPref && targetPref && <span className="hint">郡面积：{Number(targetPref.area_km2 || 0).toLocaleString("zh-CN")} km²</span>}
            {isEditCounty && targetCounty && <span className="hint">县面积：{Number(targetCounty.area_km2 || 0).toLocaleString("zh-CN")} km²</span>}
          </div>
        )}

        {isCityPlace && targetCityId && (
          <div className="toolbar" style={{ marginBottom: 8 }}>
            <span className="hint">点地图任意位置放置 {cities.find(c => c.id === targetCityId)?.name}</span>
          </div>
        )}

        <div className="toolbar" style={{ marginBottom: 0 }}>
          <button className={dragging ? "gold" : "secondary"} onClick={() => setDragging(!dragging)}><Hand size={14} /> {dragging ? "退出拖动" : "拖动地图"}</button>
          <button className="secondary" onClick={() => setZoom(z => Math.min(4, z + 0.5))}><ZoomIn size={14} /> 放大</button>
          <button className="secondary" onClick={() => setZoom(z => Math.max(1, z - 0.5))}><ZoomOut size={14} /> 缩小</button>
          <button className="secondary" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}><RotateCcw size={14} /> 复位</button>
        </div>
      </div>

      <div className="panel mapcanvas" style={{ height: 560, position: "relative" }}>
        <svg
          viewBox={`${pan.x} ${pan.y} ${viewW} ${viewH}`}
          style={{ touchAction: "none", cursor: isCityPlace ? "crosshair" : draggingVertex !== null ? "grabbing" : "grab" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onClick={() => { if (!isDrawingMode && !isCityPlace) setSelectedCountryId(null); }}
        >
          {mapImage && <image href={mapImage} x="0" y="0" width="1000" height="600" preserveAspectRatio="xMidYMid meet" />}

          {layerCountry && visibleTerritories.map(t => {
            if (editingTerritoryId && t.id === editingTerritoryId) return null;
            const c = countryColor(t.country_id, t.color);
            const isSel = selectedCountryId === t.country_id;
            const dim = selectedCountryId && !isSel;
            return (
              <polygon
                key={"t" + t.id}
                points={(t.points || []).map(p => p.join(",")).join(" ")}
                fill={c}
                fillOpacity={isSel ? 0.55 : dim ? 0.14 : 0.36}
                stroke={c}
                strokeWidth={isSel ? 4 : 2.5}
                style={{ cursor: "pointer", transition: "fill-opacity .15s" }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (isDrawingMode || isCityPlace) return;
                  setSelectedCountryId(selectedCountryId === t.country_id ? null : t.country_id);
                }}
              />
            );
          })}

          {layerCountry && visibleTerritories.map(t => {
            if (editingTerritoryId && t.id === editingTerritoryId) return null;
            const pos = labelPos(t.points);
            if (!pos) return null;
            const country = countries.find(c => c.id === t.country_id);
            const dim = selectedCountryId && selectedCountryId !== t.country_id;
            return (
              <text
                key={"label" + t.id}
                x={pos[0]}
                y={pos[1]}
                textAnchor="middle"
                fontSize="13"
                fontWeight="700"
                fill="#f7edd4"
                stroke="#08111d"
                strokeWidth="3.5"
                paintOrder="stroke"
                opacity={dim ? 0.25 : 0.95}
                style={{ pointerEvents: "none", userSelect: "none" }}
              >
                {country?.name || "未知国家"}
              </text>
            );
          })}

          {layerPref && visiblePrefs.map(p => {
            if (editingPrefId && p.id === editingPrefId) return null;
            const c = p.color || "#83c9a5";
            return (
              <polygon
                key={"p" + p.id}
                points={(p.points || []).map(pt => pt.join(",")).join(" ")}
                fill={c}
                fillOpacity="0.18"
                stroke={c}
                strokeWidth="1.8"
              />
            );
          })}

          {layerCounty && visibleCounties.map(c => {
            if (editingCountyId && c.id === editingCountyId) return null;
            const col = c.color || "#8ba8d4";
            return (
              <polygon
                key={"c" + c.id}
                points={(c.points || []).map(pt => pt.join(",")).join(" ")}
                fill={col}
                fillOpacity="0.16"
                stroke={col}
                strokeWidth="1.4"
              />
            );
          })}

          {layerCity && cities.filter(c => c.map_x != null && c.map_y != null).map(c => {
            const cx = Number(c.map_x), cy = Number(c.map_y);
            if (c.is_capital) {
              return (
                <g key={"ct" + c.id} data-city={c.id} onClick={(e) => { e.stopPropagation(); setShowCityLabel(showCityLabel === c.id ? null : c.id); }} style={{ cursor: "pointer" }}>
                  <circle cx={cx} cy={cy} r="14" fill="#d7b56e" opacity="0.18" />
                  <polygon
                    points={`${cx},${cy - 10} ${cx + 3},${cy - 3} ${cx + 10},${cy - 3} ${cx + 4},${cy + 1.5} ${cx + 6.5},${cy + 8.5} ${cx},${cy + 4} ${cx - 6.5},${cy + 8.5} ${cx - 4},${cy + 1.5} ${cx - 10},${cy - 3} ${cx - 3},${cy - 3}`}
                    fill="#f3e2b8" stroke="#08111d" strokeWidth="1.4" />
                </g>
              );
            }
            return (
              <g key={"ct" + c.id} data-city={c.id} onClick={(e) => { e.stopPropagation(); setShowCityLabel(showCityLabel === c.id ? null : c.id); }} style={{ cursor: "pointer" }}>
                <circle cx={cx} cy={cy} r="6.5" fill="#83c9a5" stroke="#08111d" strokeWidth="2" />
                <circle cx={cx} cy={cy} r="2" fill="#0b1220" />
              </g>
            );
          })}

          {showCityLabel && (() => {
            const c = cities.find(x => x.id === showCityLabel);
            if (!c || c.map_x == null || c.map_y == null) return null;
            const cx = Number(c.map_x), cy = Number(c.map_y);
            const country = countries.find(x => x.id === c.country_id);
            return (
              <g>
                <rect x={cx + 10} y={cy - 54} width="210" height="54" rx="5" fill="#0d1727" stroke="#d7b56e" strokeWidth="1.2" opacity="0.97" />
                <text x={cx + 18} y={cy - 38} fill="#e7ca8d" fontSize="12" fontWeight="700">{c.name}{c.is_capital ? "（首都）" : ""}</text>
                <text x={cx + 18} y={cy - 24} fill="#91a2b8" fontSize="10">{country?.name || "未知国家"} · 人口 {Number(c.population || 0).toLocaleString("zh-CN")}</text>
                <text x={cx + 18} y={cy - 10} fill="#83c9a5" fontSize="10">经济收入 {Number(c.economy || 0).toLocaleString("zh-CN")} · GDP {Number(c.gdp || 0).toLocaleString("zh-CN")}</text>
              </g>
            );
          })()}

          {isDrawingMode && editPoints.length > 0 && (
            <>
              <polyline points={editPoints.map(p => p.join(",")).join(" ")} fill={editPoints.length >= 3 ? color + "33" : "none"} stroke={color} strokeWidth="3" />
              {editPoints.length >= 3 && (
                <line x1={editPoints[editPoints.length - 1][0]} y1={editPoints[editPoints.length - 1][1]} x2={editPoints[0][0]} y2={editPoints[0][1]} stroke={color} strokeWidth="2" strokeDasharray="4 4" />
              )}
              {editPoints.map((p, i) => (
                <circle
                  key={"v" + i}
                  cx={p[0]}
                  cy={p[1]}
                  r={draggingVertex === i ? 9 : (i === 0 ? 6 : 5)}
                  fill={draggingVertex === i ? "#f0a6ae" : (i === 0 ? "#e6c477" : "#83c9a5")}
                  stroke="#08111d"
                  strokeWidth="1.5"
                  data-vertex={i}
                  style={{ cursor: "pointer" }}
                />
              ))}
            </>
          )}
        </svg>

        {isDrawingMode && (
          <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
            <div style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)" }}>
              <div style={{ width: 30, height: 30, position: "relative" }}>
                <div style={{ position: "absolute", left: "50%", top: 0, bottom: 0, width: 1, background: "#f0a6ae", transform: "translateX(-50%)" }} />
                <div style={{ position: "absolute", top: "50%", left: 0, right: 0, height: 1, background: "#f0a6ae", transform: "translateY(-50%)" }} />
                <div style={{ position: "absolute", left: "50%", top: "50%", width: 8, height: 8, borderRadius: "50%", border: "1px solid #f0a6ae", transform: "translate(-50%,-50%)" }} />
              </div>
            </div>
          </div>
        )}

        {!mapImage && <div className="mapoverlay"><MapPin size={48} /><b>尚未上传地图底图</b><span>请管理员上传底图后开始绘制</span></div>}
      </div>
    </div>
  );
}
