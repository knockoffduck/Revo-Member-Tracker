import MobileNav from "./MobileNav";
import { Clock } from "lucide-react";
import Link from "next/link";
import TrackerNav from "./TrackerNav";
import AccountButton from "./AccountButton";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { Button } from "@/components/ui/button";
import HeaderMobileNav from "./HeaderMobileNav";

export default async function Header() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  const isAdmin = (session?.user as { isAdmin?: boolean })?.isAdmin ?? false;

  return (
    <header className="border-b border-border bg-background">
      <div className="mx-auto flex flex-wrap max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-8 lg:gap-4">
        <div className="lg:hidden">
          <HeaderMobileNav isAdmin={isAdmin} />
        </div>
        <div className="min-w-0">
          <Link
            href="/"
            className="flex items-center gap-2 whitespace-nowrap font-bold tracking-tight text-lg sm:text-2xl"
            style={{ fontFamily: "Space,sans-serif" }}
          >
            <svg
              aria-hidden
              viewBox="0 0 36 32"
              width="32"
              height="32"
              className="fill-[hsl(var(--revo))]"
            >
              <path d="M1 20h5v10H1zM10 12h5v18h-5zM19 2h5v28h-5zM28 9h5v21h-5z" />
            </svg>
            Revo Tracker
          </Link>
        </div>
        <TrackerNav />
        <div className="hidden lg:flex ml-auto items-center gap-2 text-sm text-muted-foreground">
          <Clock size={15} />
          {new Intl.DateTimeFormat("en-AU", {
            timeZone: "Australia/Perth",
            weekday: "short",
            day: "numeric",
            month: "short",
            hour: "numeric",
            minute: "2-digit",
          }).format(new Date())}{" "}
          AWST
          <MobileNav isAdmin={isAdmin} />
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {session ? (
            <AccountButton />
          ) : (
            <Button asChild variant="default" className="h-10 px-4">
              <Link href="/auth/sign-in">Sign in</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
