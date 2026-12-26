import { Heart, LayoutDashboard, MapPin } from "lucide-solid";

export default function TrackerNav({
  path,
  saved,
}: {
  path: string;
  saved: boolean;
}) {
  const normalizedPath = path.length > 1 ? path.replace(/\/+$/, "") : path;
  const items = [
    {
      href: "/",
      name: "Overview",
      Icon: LayoutDashboard,
      active: normalizedPath === "/",
    },
    {
      href: "/gyms?view=all",
      name: "Gyms",
      Icon: MapPin,
      active: normalizedPath.startsWith("/gyms") && !saved,
    },
    {
      href: "/gyms?view=saved",
      name: "Favourites",
      Icon: Heart,
      active: normalizedPath === "/gyms" && saved,
    },
  ];
  return (
    <nav
      aria-label="Tracker"
      class="flex gap-1 max-lg:order-last max-lg:w-full max-lg:justify-center"
    >
      {items.map(({ href, name, Icon, active }) => (
        <a
          href={href}
          data-astro-prefetch="hover"
          aria-current={active ? "page" : undefined}
          class="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-muted aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground max-sm:px-2 max-sm:text-xs"
        >
          <Icon size={17} />
          {name}
        </a>
      ))}
    </nav>
  );
}
