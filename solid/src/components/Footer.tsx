import { DevNote } from "./DevNote";

export default function Footer() {
  return (
    <footer class="w-full py-12 px-4 border-t bg-muted/20 mt-auto">
      <div class="container mx-auto flex flex-col items-center gap-6">
        <DevNote variant="compact" />
        <div class="flex items-center gap-4 text-sm text-muted-foreground">
          <a href="/support" class="transition-colors hover:text-foreground">
            Support
          </a>
          <a
            href="mailto:support@revotracker.dvcklab.com"
            class="transition-colors hover:text-foreground"
          >
            support@revotracker.dvcklab.com
          </a>
        </div>
        <p class="text-xs text-muted-foreground font-medium">
          &copy; {new Date().getFullYear()} Dvcklab. Built for the Revo Fitness
          Community.
        </p>
      </div>
    </footer>
  );
}
