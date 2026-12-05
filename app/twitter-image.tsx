import { ImageResponse } from "next/og";

export const alt = "NDNP MPA-MES";
export const size = {
  width: 1200,
  height: 600,
};
export const contentType = "image/png";

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          background: "linear-gradient(135deg, #020b14 0%, #05263d 100%)",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 18,
          padding: 60,
        }}
      >
        <div
          style={{
            fontSize: 60,
            fontWeight: 700,
            color: "#ffffff",
            letterSpacing: "-0.02em",
          }}
        >
          NDNP MPA-MES
        </div>
        <div
          style={{
            fontSize: 26,
            fontWeight: 400,
            color: "#38bdf8",
            textAlign: "center",
          }}
        >
          Marine Protected Area Management &amp; Ecological System
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
