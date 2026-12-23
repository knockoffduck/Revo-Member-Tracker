import type { APIRoute } from "astro";

export const GET: APIRoute = () => {
  const baseUrl = "https://revotracker.dvcklab.com";
  const body = `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /account/\n\nSitemap: ${baseUrl}/sitemap.xml\n`;
  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
