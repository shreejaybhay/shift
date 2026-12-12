import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Shift — Jammify Rotation Tracker",
    short_name: "Shift",
    description:
      "Manual Vercel deployment rotation tracker and 30-day rolling countdown board for Jammify.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#226bc0",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
