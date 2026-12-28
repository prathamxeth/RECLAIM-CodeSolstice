import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RECLAIM — CodeSolstice",
    short_name: "RECLAIM",
    description: "Mobile-first recovery PWA for CodeSolstice NSUT Round 2",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#000000",
  };
}
