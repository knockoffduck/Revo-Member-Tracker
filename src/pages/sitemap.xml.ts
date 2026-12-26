import type { APIRoute } from "astro";
import { allTrackerGyms } from "../lib/server/tracker-db";

export const GET: APIRoute = async () => {
  const baseUrl =
    process.env.PUBLIC_BASE_URL ||
    process.env.ORIGIN ||
    "https://revotracker.dvcklab.com";
  let gymEntries = "";
  try {
    const gyms = await allTrackerGyms();
    gymEntries = gyms
      .filter((gym) => gym.active)
      .map(
        (gym) =>
          `<url><loc>${baseUrl}/gyms/${encodeURIComponent(gym.name)}</loc><lastmod>${new Date().toISOString()}</lastmod><changefreq>hourly</changefreq><priority>0.8</priority></url>`,
      )
      .join("");
  } catch (error) {
    console.error("Failed to fetch gyms for sitemap:", error);
  }
  const now = new Date().toISOString();
  const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${baseUrl}</loc><lastmod>${now}</lastmod><changefreq>daily</changefreq><priority>1</priority></url><url><loc>${baseUrl}/gyms</loc><lastmod>${now}</lastmod><changefreq>daily</changefreq><priority>0.9</priority></url><url><loc>${baseUrl}/how-to-use</loc><lastmod>${now}</lastmod><changefreq>monthly</changefreq><priority>0.6</priority></url><url><loc>${baseUrl}/about</loc><lastmod>${now}</lastmod><changefreq>monthly</changefreq><priority>0.5</priority></url>${gymEntries}</urlset>`;
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
};
