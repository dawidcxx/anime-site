import "@/global.css";
import { type ReactNode, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Link, Router, useLocation } from "wouter";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Checkbox, Input, Textarea } from "@/components/ui/Inputs";

const pages = [
  { href: "/components", label: "Components" },
  { href: "/compositions", label: "Compositions" },
] as const;

const swatches = [
  { label: "Canvas", color: "bg-background" },
  { label: "Surface", color: "bg-surface" },
  { label: "Raised", color: "bg-raised" },
  { label: "Accent", color: "bg-primary" },
];

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Router base="/design">
      <DesignPage />
    </Router>
  </StrictMode>,
);

function DesignPage() {
  const [location] = useLocation();
  const activePage = location.startsWith("/compositions")
    ? "/compositions"
    : "/components";

  return (
    <>
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <a href="/design" className="flex items-center gap-3 font-semibold">
            <span
              aria-hidden="true"
              className="grid size-8 place-items-center rounded-lg border border-primary/30 bg-primary/10 text-primary"
            >
              ◆
            </span>
            anime-site <span className="font-normal text-muted">/ Design</span>
          </a>
          <a href="/" className="text-sm text-muted hover:text-foreground">
            Back to app <span aria-hidden="true">↗</span>
          </a>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 pt-8 pb-12 sm:px-8 sm:pt-12">
        <div className="grid gap-8 rounded-2xl border border-line bg-surface bg-[radial-gradient(ellipse_at_top_right,var(--color-raised),transparent_65%)] p-6 sm:p-9 md:grid-cols-[1fr_auto] md:items-end">
          <div>
            <p className="mb-3 font-mono text-xs tracking-widest text-primary uppercase">
              UI foundations
            </p>
            <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
              Design system
            </h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-muted sm:text-base">
              Dark surfaces, a soft violet accent, and everyday controls for
              building anime-site.
            </p>
          </div>
          <ul aria-label="Theme palette" className="grid grid-cols-4 gap-3">
            {swatches.map(({ label, color }) => (
              <li key={label} className="font-mono text-xs text-muted">
                <span
                  aria-hidden="true"
                  className={`mb-2 block h-8 rounded-md border border-control sm:w-12 ${color}`}
                />
                {label}
              </li>
            ))}
          </ul>
        </div>
        <nav
          aria-label="Design sections"
          className="mt-6 flex gap-2 border-b border-line"
        >
          {pages.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={activePage === href ? "page" : undefined}
              className="rounded-t-md border-b-2 border-transparent px-3 py-3 text-sm font-medium text-muted hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-primary"
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="mt-6">
          {activePage === "/components" ? <Components /> : <Compositions />}
        </div>
      </main>
    </>
  );
}

function Components() {
  return (
    <div className="grid items-start gap-4 md:grid-cols-2">
      <div className="grid gap-4">
        <Specimen
          title="Buttons"
          description="Action hierarchy, sizes, and disabled state."
        >
          <div className="flex flex-wrap gap-2">
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Danger</Button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="outline" size="sm">
              Small
            </Button>
            <Button size="sm" disabled>
              Disabled
            </Button>
          </div>
        </Specimen>
        <Specimen
          title="Badges"
          description="Short labels for categories and status."
        >
          <div className="flex flex-wrap gap-2">
            <Badge>TV Series</Badge>
            <Badge variant="accent">New season</Badge>
            <Badge variant="success">Completed</Badge>
            <Badge variant="warning">On hold</Badge>
            <Badge variant="danger">Unavailable</Badge>
          </div>
        </Specimen>
        <Specimen
          title="Alerts"
          description="Inline feedback with four semantic tones."
        >
          <div className="grid gap-2">
            <Alert>
              <strong>Info:</strong> Your list is private.
            </Alert>
            <Alert variant="success">
              <strong>Success:</strong> Changes saved.
            </Alert>
            <Alert variant="warning">
              <strong>Warning:</strong> Some episode dates may change.
            </Alert>
            <Alert variant="danger">
              <strong>Error:</strong> This title could not be loaded.
            </Alert>
          </div>
        </Specimen>
      </div>
      <Specimen
        title="Form controls"
        description="Native inputs with shared styling and visible keyboard focus."
      >
        <div className="grid gap-4 text-sm">
          <div className="grid gap-2">
            <label htmlFor="design-title" className="font-medium">
              Title
            </label>
            <Input id="design-title" placeholder="Search for a series" />
          </div>
          <div className="grid gap-2">
            <label htmlFor="design-episode" className="font-medium">
              Episode
            </label>
            <Input
              id="design-episode"
              type="number"
              min={1}
              defaultValue={0}
              aria-invalid="true"
              aria-describedby="design-episode-error"
            />
            <p id="design-episode-error" className="text-danger">
              Enter an episode number of 1 or higher.
            </p>
          </div>
          <div className="grid gap-2">
            <label htmlFor="design-notes" className="font-medium">
              Notes
            </label>
            <Textarea
              id="design-notes"
              placeholder="Add a note about this series…"
            />
          </div>
          <label className="flex w-fit items-center gap-2">
            <Checkbox defaultChecked /> Show completed titles
          </label>
        </div>
      </Specimen>
    </div>
  );
}

function Compositions() {
  return (
    <Specimen
      title="Watchlist filters"
      description="Buttons, badges, and inputs working together in a sample filter panel."
    >
      <form
        className="grid max-w-lg gap-4 text-sm"
        onSubmit={(event) => event.preventDefault()}
      >
        <div className="flex flex-wrap gap-2">
          <Badge variant="accent">Watchlist</Badge>
          <Badge>Preview</Badge>
        </div>
        <div className="grid gap-2">
          <label htmlFor="watchlist-search" className="font-medium">
            Find a title
          </label>
          <Input
            id="watchlist-search"
            type="search"
            placeholder="e.g. Cowboy Bebop"
          />
        </div>
        <label className="flex w-fit items-center gap-2">
          <Checkbox defaultChecked /> Include completed
        </label>
        <div>
          <Button variant="outline" type="reset">
            Reset filters
          </Button>
        </div>
      </form>
    </Specimen>
  );
}

function Specimen({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-line bg-surface p-5 sm:p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 mb-5 text-sm text-muted">{description}</p>
      {children}
    </section>
  );
}