import type { MetadataRoute } from "next";
import { DESCRIPTION, GAME_NAME } from "@/game/config";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: GAME_NAME, short_name: GAME_NAME, description: DESCRIPTION, lang: "ko", start_url: "/", scope: "/",
    display: "standalone", orientation: "portrait", background_color: "#0f6538", theme_color: "#0f6538", categories: ["games"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
