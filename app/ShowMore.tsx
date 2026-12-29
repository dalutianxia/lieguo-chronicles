"use client";
import { useState } from "react";

export default function ShowMore<T>({ items, limit = 6, render }: { items: T[]; limit?: number; render: (item: T, idx: number) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const shown = open ? items : items.slice(0, limit);
  return (
    <>
      {shown.map((item, idx) => render(item, idx))}
      {items.length > limit && (
        <div style={{ marginTop: 8 }}>
          <button type="button" className="secondary" style={{ padding: "5px 10px", fontSize: 12 }} onClick={() => setOpen(!open)}>
            {open ? "收起 ▲" : `展开其余 ${items.length - limit} 项 ▼`}
          </button>
        </div>
      )}
    </>
  );
}
