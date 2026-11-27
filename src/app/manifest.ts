import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "তাহকীকাত — Tahqiqaat",
    short_name: "তাহকীকাত",
    description: "সহযোগিতামূলক ইসলামী গবেষণা ও ফতোয়া আর্কাইভ",
    lang: "bn",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#FAF9F6",
    theme_color: "#0b5d3f",
    icons: [
      { src: "/icons/tahqiqaat-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/tahqiqaat-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/tahqiqaat-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
