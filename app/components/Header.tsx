import { ModeToggle } from "@/components/ui/darkmode";
import Link from "next/link";
import NextImage from "next/image";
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
			<div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-8 lg:gap-8">
				<div className="lg:hidden">
					<HeaderMobileNav isAdmin={isAdmin} />
				</div>
				<div className="min-w-0">
					<Link href="/gyms" className="flex items-center justify-center">
						<NextImage
							src="/RevoTracker-logo.svg"
							alt="Revo Tracker Logo"
							width={400}
							height={30}
							className="h-8 w-40 sm:w-56 object-contain dark:invert dark:hue-rotate-180"
							priority
						/>
					</Link>
				</div>

				<nav aria-label="Main" className="hidden flex-1 items-center lg:flex">
					<Button asChild variant="ghost" className="h-11 px-3">
						<Link href="/gyms">Gyms</Link>
					</Button>
					<Button asChild variant="ghost" className="h-11 px-3">
						<Link href="/updates">Updates</Link>
					</Button>
					<Button asChild variant="ghost" className="h-11 px-3">
						<Link href="/about">About</Link>
					</Button>
					<Button asChild variant="ghost" className="h-11 px-3">
						<Link href="/support">Support</Link>
					</Button>
					<Button asChild variant="ghost" className="h-11 px-3">
						<Link href="/how-to-use">How to use</Link>
					</Button>
					{isAdmin && (
						<Button asChild variant="ghost" className="h-11 px-3">
							<Link href="/admin/diagnostics">Admin</Link>
						</Button>
					)}
				</nav>
				<div className="flex shrink-0 items-center gap-3">
					<div className="hidden lg:block">
						<ModeToggle />
					</div>
					{session ? (
						<AccountButton />
					) : (
						<Button asChild variant="outline" className="h-11 px-3">
							<Link href="/auth/sign-in">Sign in</Link>
						</Button>
					)}
				</div>
			</div>
		</header>
	);
}
