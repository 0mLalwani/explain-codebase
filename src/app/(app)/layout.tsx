import { OrganizationSwitcher, UserButton } from "@clerk/nextjs";
import Link from "next/link";

import { BrandLogo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";

/*
  The shell: header, and the three columns render inside main.
  Nothing here rearranges later, and nothing moves without a click.
*/
export default function WorkspaceLayout({ children }: LayoutProps<"/">) {
  return (
    // The workspace owns the viewport: the page itself never scrolls, each
    // column scrolls inside its own bounds.
    <div className="flex h-dvh flex-col overflow-hidden bg-surface text-foreground">
      <header className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border bg-surface-muted/45 px-4 py-2 sm:h-14 sm:flex-nowrap sm:px-6 sm:py-0">
        <Link
          href="/dashboard"
          className="flex shrink-0 items-center gap-2.5 text-foreground transition-opacity hover:opacity-85"
        >
          <BrandLogo className="h-5 w-5 shrink-0" />
          <span className="font-mono text-sm font-semibold tracking-tight">
            explain-codebase
          </span>
        </Link>

        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="min-w-0 max-w-[155px] sm:max-w-none">
            <OrganizationSwitcher
              // organizationProfileUrl="/organization-profile"
              organizationProfileMode="modal"
              afterSelectOrganizationUrl="/dashboard"
              afterSelectPersonalUrl="/dashboard"
            />
          </div>
          <ThemeToggle />
          <div className="flex shrink-0 items-center">
            <UserButton />
          </div>
        </div>
      </header>
      <main className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</main>
    </div>
  );
}
