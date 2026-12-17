import { ImageResponse } from "next/og";

export const alt = "NDNP MPA-MES — Marine Protected Area Management";
export const size = {
  width: 1200,
  height: 600,
};
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          background: "linear-gradient(135deg, #020b14 0%, #071524 55%, #0d2035 100%)",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: 60,
        }}
      >
        <div
          style={{
            fontSize: 54,
            fontWeight: 800,
            color: "#f1f5f9",
            letterSpacing: "-0.02em",
            marginBottom: 18,
          }}
        >
          NDNP MPA-MES
        </div>
        <div
          style={{
            fontSize: 26,
            fontWeight: 500,
            color: "#14b8a6",
            textAlign: "center",
          }}
        >
          Nelson&apos;s Dockyard National Park — Ecological &amp; Marine Operations
        </div>
      </div>
    ),
    { ...size }
  );
}
