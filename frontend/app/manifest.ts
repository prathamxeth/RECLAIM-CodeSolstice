import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RECLAIM — CodeSolstice",
    short_name: "RECLAIM",
    description:
      "When things go wrong, find your next step. Mobile-first recovery PWA.",
    start_url: "/",
    display: "standalone",
    background_color: "#F5F1E6",
    theme_color: "#00CFE5",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
