import { DARK_BACKGROUND } from "@/lib/theme";
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Patchboard",
    short_name: "Patchboard",
    start_url: "/",
    display: "standalone",
    background_color: DARK_BACKGROUND,
    theme_color: DARK_BACKGROUND,
    icons: [{ src: "/apple-icon", sizes: "180x180", type: "image/png" }],
  };
}
