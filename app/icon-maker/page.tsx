"use client";
import { useEffect, useState } from "react";

export default function IconMaker() {
  const [img512, setImg512] = useState("");
  const [img192, setImg192] = useState("");

  function draw(size: number) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#0b1220";
    ctx.fillRect(0, 0, size, size);

    const pad = size * 0.06;
    ctx.strokeStyle = "#d7b56e";
    ctx.lineWidth = size * 0.018;
    ctx.strokeRect(pad, pad, size - pad * 2, size - pad * 2);

    const pad2 = size * 0.11;
    ctx.strokeStyle = "#e7ca8d";
    ctx.lineWidth = size * 0.008;
    ctx.strokeRect(pad2, pad2, size - pad2 * 2, size - pad2 * 2);

    ctx.fillStyle = "#e7ca8d";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${size * 0.52}px "Noto Serif SC", "Songti SC", serif`;
    ctx.fillText("列", size / 2, size / 2 + size * 0.02);

    return canvas.toDataURL("image/png");
  }

  useEffect(() => {
    setImg512(draw(512));
    setImg192(draw(192));
  }, []);

  return (
    <div style={{ padding: 20, background: "#0b1220", minHeight: "100vh", color: "#e9edf4" }}>
      <h1 style={{ fontSize: 22, color: "#e7ca8d" }}>列国纪事 · App 图标生成</h1>
      <p style={{ color: "#91a2b8", fontSize: 13 }}>长按图片保存到相册，或点下载。</p>

      <div style={{ marginTop: 20 }}>
        <h2>icon-512.png（512×512）</h2>
        {img512 && <img src={img512} alt="icon-512" width={256} height={256} style={{ display: "block", borderRadius: 24, border: "1px solid #29394e" }} />}
        <a href={img512} download="icon-512.png" style={{ display: "inline-block", marginTop: 10, color: "#e7ca8d" }}>下载 icon-512.png</a>
      </div>

      <div style={{ marginTop: 28 }}>
        <h2>icon-192.png（192×192）</h2>
        {img192 && <img src={img192} alt="icon-192" width={128} height={128} style={{ display: "block", borderRadius: 16, border: "1px solid #29394e" }} />}
        <a href={img192} download="icon-192.png" style={{ display: "inline-block", marginTop: 10, color: "#e7ca8d" }}>下载 icon-192.png</a>
      </div>
    </div>
  );
}
