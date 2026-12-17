import { ImageResponse } from "next/og";

export const alt = "NDNP MPA-MES — Marine Protected Area Management";
export const size = {
  width: 1200,
  height: 630,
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
          padding: 64,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 20,
            marginBottom: 24,
          }}
        >
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 16,
              background: "linear-gradient(135deg, #0d9488, #0891b2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 28,
              fontWeight: 800,
              color: "#ffffff",
            }}
          >
            N
          </div>
          <div
            style={{
              fontSize: 56,
              fontWeight: 800,
              color: "#f1f5f9",
              letterSpacing: "-0.02em",
            }}
          >
            NDNP MPA-MES
          </div>
        </div>
        <div
          style={{
            fontSize: 28,
            fontWeight: 500,
            color: "#14b8a6",
            textAlign: "center",
          }}
        >
          Nelson&apos;s Dockyard National Park — Marine &amp; Heritage Management
        </div>
      </div>
    ),
    { ...size }
  );
}
