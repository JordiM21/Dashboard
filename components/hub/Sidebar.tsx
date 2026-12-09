"use client";

import NextLink from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Sun, Tray, CheckSquare, Target, GraduationCap, Wallet, Books, MagnifyingGlass, GearSix, SignIn, PushPin, Kanban, PlugsConnected, Megaphone, Brain, Circle, FilmSlate,
  type Icon,
} from "@phosphor-icons/react";
import { SideNav, SideNavHeading, SideNavItem, SideNavSection } from "@astryxdesign/core/SideNav";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Badge } from "@astryxdesign/core/Badge";
import { useHub } from "@/lib/hub/store";
import { useAuth } from "@/lib/firebase/AuthContext";
import { useLive } from "@/lib/hub/live";
import { levelFromXp, xpByArea, isFocus } from "@/lib/hub/game";
import * as A from "@/lib/hub/actions";
import { today } from "@/lib/hub/util";
import { useOpenQuestions } from "./BrainMessages";
import { useShell, type Rec } from "./Shell";

const AREA_PAGES = ["/today", "/tasks", "/goals", "/library"];

export const NAV: { href: string; label: string; icon: Icon }[] = [
  { href: "/today", label: "Today", icon: Sun },
  { href: "/inbox", label: "Inbox", icon: Tray },
  { href: "/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/goals", label: "Goals", icon: Target },
  { href: "/academy", label: "Academy", icon: GraduationCap },
  { href: "/finance", label: "Finance", icon: Wallet },
  { href: "/library", label: "Library", icon: Books },
  { href: "/marketing", label: "Marketing", icon: Megaphone },
  { href: "/content", label: "Content", icon: FilmSlate },
  { href: "/connections", label: "Connections", icon: PlugsConnected },
  { href: "/brain", label: "Brain", icon: Brain },
];

export default function Sidebar({ rail }: { rail: boolean }) {
  const s = useHub();
  const path = usePathname() ?? "";
  const router = useRouter();
  const { palette, settings, inspect } = useShell();
  const { user } = useAuth();
  const live = useLive();
  const t = today();
  const counts: Record<string, number> = {
    "/inbox": s.tasks.filter((x) => x.status === "inbox" && !x.archivedAt).length,
    "/tasks": s.tasks.filter((x) => isFocus(x, t)).length,
    "/brain": useOpenQuestions(),
  };
  const areaXp = xpByArea(s.game.xp);
  const areas = s.areas.filter((a) => a.active && !a.archivedAt).sort((a, b) => a.sort - b.sort);
  const favs: { label: string; icon: Icon; rec?: Rec; href?: string }[] = [
    ...s.notes.filter((n) => n.pinned && !n.archivedAt).slice(0, 3).map((n) => ({ label: n.title, icon: PushPin, rec: { kind: "note" as const, id: n.id } })),
    ...s.projects.filter((p) => p.status === "active" && !p.archivedAt).slice(0, 3).map((p) => ({ label: p.title, icon: Kanban, href: `/tasks/p/${p.id}` })),
  ];

  return (
    <SideNav
      collapsible={{ isCollapsed: rail, onCollapsedChange: (c) => A.setSettings({ sidebar: c ? "rail" : "open" }), buttonLabel: "Collapse sidebar (Ctrl \\)" }}
      header={<SideNavHeading heading="Hub" subheading="LET Academy" headingHref="/today" as={NextLink} icon={<img src="/icons/icon-192.png?v=2" alt="" width={28} height={28} />} />}
      topContent={rail ? <IconButton label="Search" icon={<MagnifyingGlass />} tooltip="Search (Space)" variant="ghost" onClick={palette} /> : <Button label="Search" variant="secondary" width="100%" icon={<MagnifyingGlass />} tooltip="Space or Ctrl K" onClick={palette} />}
      footer={
        <SideNavSection title="Account" isHeaderHidden>
          {live.mode === "demo" && <SideNavItem label="Demo data · Sign in" icon={<SignIn />} href="/login" as={NextLink} />}
          <SideNavItem label="Settings" icon={<GearSix />} onClick={settings} endContent={user?.email ? <Badge label={user.email.split("@")[0]} /> : undefined} />
        </SideNavSection>
      }
    >
      <SideNavSection title="Pages" isHeaderHidden>
        {NAV.map((n) => {
          const active = path === n.href || path.startsWith(n.href + "/") || (n.href === "/goals" && path.startsWith("/character"));
          const I = n.icon;
          return (
            <SideNavItem
              key={n.href}
              label={n.label}
              href={n.href}
              as={NextLink}
              isSelected={active}
              icon={<I />}
              selectedIcon={<I weight="fill" />}
              endContent={counts[n.href] ? <Badge label={String(counts[n.href])} variant={n.href === "/brain" ? "purple" : "neutral"} /> : undefined}
            />
          );
        })}
      </SideNavSection>

      <SideNavSection title="Areas">
        {areas.map((a) => {
          const on = s.ui.area === a.id;
          return (
            <SideNavItem
              key={a.id}
              size="sm"
              label={a.name}
              isSelected={on}
              icon={<Circle weight="fill" color={a.color} />}
              endContent={<Badge label={`Lv ${levelFromXp(areaXp[a.id] ?? 0).level}`} />}
              onClick={() => {
                A.setUi({ area: on ? "all" : a.id });
                // The filter only shapes Today, Tasks, Goals and Library — elsewhere, take you to the tasks.
                if (!on && !AREA_PAGES.some((p) => path.startsWith(p))) router.push("/tasks");
              }}
            />
          );
        })}
      </SideNavSection>

      {favs.length > 0 && (
        <SideNavSection title="Favourites">
          {favs.map((f) => {
            const I = f.icon;
            return f.href ? (
              <SideNavItem key={f.label} size="sm" label={f.label} icon={<I />} href={f.href} as={NextLink} />
            ) : (
              <SideNavItem key={f.label} size="sm" label={f.label} icon={<I />} onClick={() => f.rec && inspect(f.rec)} />
            );
          })}
        </SideNavSection>
      )}
    </SideNav>
  );
}
