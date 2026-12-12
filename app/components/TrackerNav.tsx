"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Heart, LayoutDashboard, MapPin } from "lucide-react";

export default function TrackerNav() {
  const path = usePathname();
  const saved = useSearchParams().get("view") === "saved";
  const items = [
    {
      href: "/",
      name: "Overview",
      Icon: LayoutDashboard,
      active: path === "/",
    },
    {
      href: "/gyms?view=all",
      name: "Gyms",
      Icon: MapPin,
      active: path.startsWith("/gyms") && !saved,
    },
    {
      href: "/gyms?view=saved",
      name: "Favourites",
      Icon: Heart,
      active: path === "/gyms" && saved,
    },
  ];
  return (
    <nav
      aria-label="Tracker"
      className="flex gap-1 max-lg:order-last max-lg:w-full max-lg:justify-center"
    >
      {items.map(({ href, name, Icon, active }) => (
        <Link
          key={href}
          href={href}
          aria-current={active ? "page" : undefined}
          className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-muted aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground max-sm:px-2 max-sm:text-xs"
        >
          <Icon size={17} />
          {name}
        </Link>
      ))}
    </nav>
  );
}
