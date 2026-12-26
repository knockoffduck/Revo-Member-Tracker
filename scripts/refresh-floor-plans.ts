// Run with bun scripts/refresh-floor-plans.ts. Only store official image URLs.
import { writeFile } from "node:fs/promises";

async function readPage(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${response.status} fetching ${url}`);
  return response.text();
}

async function refresh() {
  const origin = "https://revofitness.com.au";
  const sitemap = await readPage(`${origin}/sitemap_index.xml`);
  const gyms = [...sitemap.matchAll(/<loc>https:\/\/revofitness\.com\.au\/gyms\/([a-z0-9-]+)\/<\/loc>/g)]
    .map((match) => match[1])
    .sort();
  const plans: Record<string, string> = {};

  for (const slug of gyms) {
    const html = await readPage(`${origin}/gyms/${slug}/`);
    const image = html.match(/<img\b[^>]*\bid="floor-plan-image"[^>]*>/i)?.[0];
    if (!image && !html.includes('id="floor-plan-button"') && html.includes('rel="canonical"')) continue;
    const src = image?.match(/\bsrc="([^"]+)"/i)?.[1];
    if (!src?.startsWith(`${origin}/wp-content/uploads/`)) {
      throw new Error(`Check floor plan markup for ${slug}`);
    }
    plans[slug] = src;
  }

  if (!Object.keys(plans).length) throw new Error("No floor plans found, check the Revo sitemap");
  await writeFile(new URL("../src/lib/floor-plans.json", import.meta.url), JSON.stringify(plans, null, 2) + "\n");
  console.log(`Found ${Object.keys(plans).length} plans across ${gyms.length} gyms`);
}

refresh().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
