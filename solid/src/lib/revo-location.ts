export function revoSlug(name: string) {
  return name.trim().toLowerCase().replace(/['’]/g, "").replace(/\s+/g, "-");
}

// The former portal club can still report counts after relocation.
export function movedTo(name: string) {
  return revoSlug(name) === "cockburn-(original)" ? "Cockburn" : null;
}
