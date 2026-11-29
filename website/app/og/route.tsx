import { ImageResponse } from "next/og";

export const runtime = "nodejs";

export function GET() {
  return new ImageResponse(
    <div style={{
      width: "100%",
      height: "100%",
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
      padding: "64px 78px",
      background: "#101a38",
      color: "#f7f8ff",
      fontFamily: "sans-serif",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 31, fontWeight: 700, letterSpacing: "-2px" }}>
        <span style={{ display: "flex", width: 30, height: 30, borderRadius: 15, background: "linear-gradient(135deg, #54c5ff, #8255e9 58%, #f15aa7)" }} />
        bloom
      </div>
      <div style={{ display: "flex", flexDirection: "column", fontSize: 86, fontWeight: 700, letterSpacing: "-6px", lineHeight: .98 }}>
        <div>Reclaim your time.</div>
        <div style={{ color: "#c1a3ff" }}>Build something better.</div>
      </div>
      <div style={{ fontSize: 22, color: "#e1e7fb" }}>Exercise, education, reading and tasks — with more intentional screen time.</div>
    </div>,
    {
      width: 1200,
      height: 630,
      headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" },
    },
  );
}
