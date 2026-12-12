export function revoSlug(name: string) {
  return name.trim().toLowerCase().replace(/['’]/g, "").replace(/\s+/g, "-");
}
