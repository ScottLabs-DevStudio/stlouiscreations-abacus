import Image from "next/image";

export const MAIN_SITE_URL = "https://stlouiscreations.com";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur print:hidden">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <a href={MAIN_SITE_URL} className="flex min-w-0 items-center gap-2.5" aria-label="St. Louis Creations home">
          <Image src="/brand/logo.png" alt="" width={44} height={44} priority className="h-11 w-11 shrink-0" />
          <span className="min-w-0 leading-tight">
            <span className="block truncate font-display text-base font-extrabold tracking-tight text-text sm:text-lg">
              St. Louis Creations
            </span>
            <span className="block truncate text-xs font-medium text-muted">3D Design, Printing &amp; Laser Engraving</span>
          </span>
        </a>
        <a
          href={MAIN_SITE_URL}
          className="shrink-0 rounded-button border px-3 py-1.5 text-sm font-semibold text-text transition hover:border-primary hover:text-primary"
        >
          <span className="sm:hidden">Main site</span>
          <span className="hidden sm:inline">Visit stlouiscreations.com</span>
          <span aria-hidden> ↗</span>
        </a>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-12 border-t bg-surface print:hidden">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          <span className="font-semibold text-text">Abacus</span> by St. Louis Creations. Free pilot. Everything runs in
          your browser; nothing you enter is saved or sent anywhere.
        </p>
        <a href={MAIN_SITE_URL} className="font-semibold text-primary hover:text-primary-hover">
          stlouiscreations.com
        </a>
      </div>
    </footer>
  );
}
