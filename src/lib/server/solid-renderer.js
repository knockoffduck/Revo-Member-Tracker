import solidRenderer from "@astrojs/solid-js/server.js";

// Astro calls `renderer.ssr.check()` on every non-hydrated framework component
// to discover which renderer owns it. The stock `@astrojs/solid-js` check runs a
// complete sync SSR pass and discards the HTML, so every Solid island/tree on a
// page is rendered twice. This project has a single framework renderer (Solid),
// so accept plain functions without rendering; the real render still happens
// once in `renderToStaticMarkup` below.
async function check(Component) {
  if (typeof Component !== "function") return false;
  if (Component.name === "QwikComponent") return false;
  const source = Function.prototype.toString.call(Component);
  if (source.includes("$$payload")) return false;
  // Custom elements / class constructors are not Solid components.
  if (/^\s*class[\s{]/.test(source)) return false;
  return true;
}

export default { ...solidRenderer, check };
