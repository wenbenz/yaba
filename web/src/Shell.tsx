import { MenuIcon } from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet } from "react-router";
import { Button } from "./components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "./components/ui/dialog";

const sections = [
  ["Dashboard", "/"],
  ["Budget", "/budget"],
  ["Expenditure", "/expenditure"],
  ["Payment methods", "/payment-methods"],
  ["Reward cards", "/reward-cards"],
  ["Profile", "/profile"],
] as const;

export default function Shell() {
  const [open, setOpen] = useState(false);
  const nav = (
    <nav className="flex flex-col gap-1 p-4">
      {sections.map(([label, to]) => (
        <NavLink
          key={to}
          to={to}
          end={to === "/"}
          onClick={() => setOpen(false)}
          className="rounded-md px-3 py-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground"
        >
          {label}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-56 border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:block">
        {nav}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-border px-6 py-4 font-semibold">
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden"
                aria-label="Menu"
              >
                <MenuIcon />
              </Button>
            </DialogTrigger>
            <DialogContent aria-describedby={undefined}>
              <DialogTitle>Menu</DialogTitle>
              {nav}
            </DialogContent>
          </Dialog>
          YABA
          <form method="post" action="/api/logout">
            <Button variant="ghost" size="sm">Log out</Button>
          </form>
        </header>
        <main className="flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
