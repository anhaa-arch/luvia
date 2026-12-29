import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LUVIA — a little world for two",
    short_name: "LUVIA",
    description:
      "A cozy 2D multiplayer life-sim home shared by two people.",
    start_url: "/play",
    display: "standalone",
    background_color: "#fff6ec",
    theme_color: "#f2a7bb",
    icons: [
      {
        src: "/assets/brand/app-icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
