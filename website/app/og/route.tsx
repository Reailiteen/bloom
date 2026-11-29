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
      padding: "66px 82px",
      background: "#111d44",
      color: "#f7f9ff",
      fontFamily: "sans-serif",
    }}>
      <div style={{ fontSize: 32, fontWeight: 700, letterSpacing: "-2px" }}>bloom</div>
      <div style={{ display: "flex", flexDirection: "column", fontSize: 92, letterSpacing: "-6px", lineHeight: 1 }}>
        <div>Make screen time</div>
        <div style={{ color: "#b6c5ff" }}>worth it.</div>
      </div>
      <div style={{ fontSize: 24, color: "#e1e7fb" }}>Exercise, study, read and get things done with Bloom.</div>
    </div>,
    {
      width: 1200,
      height: 630,
      headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" },
    },
  );
}
