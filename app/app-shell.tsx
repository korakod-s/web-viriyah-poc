"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { requestJson } from "./api-client";
import { SIDEBAR_BADGES_REFRESH_EVENT } from "./sidebar-badges";

type BadgeKey = "blacklist" | "approvals" | "quotes";

type BadgeCounts = Record<BadgeKey, number>;

type BreadcrumbItem = {
  section: string;
  current: string;
  match: (path: string) => boolean;
};

const emptyBadgeCounts: BadgeCounts = {
  blacklist: 0,
  approvals: 0,
  quotes: 0
};

const navItems = [
  {
    href: "/",
    icon: "🔄",
    label: "แจ้งโอนรหัสตัวแทน",
    match: (path: string) => path === "/"
  },
  {
    href: "/reviews/blacklist",
    icon: "📋",
    label: "ตรวจสอบรายชื่อ",
    badgeKey: "blacklist" as const,
    match: (path: string) => path.startsWith("/reviews/blacklist")
  },
  {
    href: "/reviews/approvals",
    icon: "⚠️",
    label: "รอพิจารณาอนุโลม",
    badgeKey: "approvals" as const,
    match: (path: string) => path.startsWith("/reviews/approvals")
  },
  {
    href: "/reviews/quotes",
    icon: "💰",
    label: "เช็คเบี้ย / เสนอราคา",
    badgeKey: "quotes" as const,
    match: (path: string) => path.startsWith("/reviews/quotes")
  },
  {
    href: "/transfers",
    icon: "📋",
    label: "รายการเลขรับแจ้ง",
    match: (path: string) => path === "/transfers" || path.startsWith("/transfers/")
  }
];

const claimNavItems = [
  {
    href: "/online-claims",
    icon: "📱",
    label: "แจ้งเคลม (ลูกค้า)",
    match: (path: string) => path === "/online-claims"
  },
  {
    href: "/online-claims/queue",
    icon: "🧾",
    label: "รายการเคลม (เจ้าหน้าที่)",
    match: (path: string) => path.startsWith("/online-claims/")
  }
];

const breadcrumbItems: BreadcrumbItem[] = [
  {
    section: "รับประกันภัย",
    current: "แจ้งโอนรหัสตัวแทน",
    match: (path) => path === "/"
  },
  {
    section: "รับประกันภัย",
    current: "ตรวจสอบรายชื่อ",
    match: (path) => path.startsWith("/reviews/blacklist")
  },
  {
    section: "รับประกันภัย",
    current: "รายการรอพิจารณา",
    match: (path) => path.startsWith("/reviews/approvals")
  },
  {
    section: "รับประกันภัย",
    current: "เช็คเบี้ย / เสนอราคา",
    match: (path) => path.startsWith("/reviews/quotes")
  },
  {
    section: "รับประกันภัย",
    current: "ผลการตรวจสอบ",
    match: (path) => path.startsWith("/transfers/")
  },
  {
    section: "รับประกันภัย",
    current: "รายการเลขรับแจ้ง",
    match: (path) => path === "/transfers"
  },
  {
    section: "แจ้งเคลมออนไลน์",
    current: "คิวเคลม (เจ้าหน้าที่)",
    match: (path) => path.startsWith("/online-claims/queue")
  },
  {
    section: "แจ้งเคลมออนไลน์",
    current: "รายละเอียดเคลม",
    match: (path) => path.startsWith("/online-claims/")
  },
  {
    section: "แจ้งเคลมออนไลน์",
    current: "แจ้งเคลม (ลูกค้า)",
    match: (path) => path === "/online-claims"
  }
];

async function fetchCount(path: string, signal?: AbortSignal) {
  try {
    const body = await requestJson<unknown>(path, { cache: "no-store", signal });
    return Array.isArray(body) ? body.length : 0;
  } catch {
    return 0;
  }
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [badgeCounts, setBadgeCounts] = useState<BadgeCounts>(emptyBadgeCounts);
  const breadcrumb = breadcrumbItems.find((item) => item.match(pathname)) ?? breadcrumbItems[0]!;

  const loadBadgeCounts = useCallback(async (signal?: AbortSignal) => {
    const [blacklist, approvals, quotes] = await Promise.all([
      fetchCount("/api/agent-code-transfers/manual-blacklist-reviews", signal),
      fetchCount("/api/processes/agent-code-transfers/high-risk-approvals", signal),
      fetchCount("/api/agent-code-transfers/manual-quote-reviews", signal)
    ]);

    if (!signal?.aborted) {
      setBadgeCounts({ blacklist, approvals, quotes });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadBadgeCounts(controller.signal);
    return () => controller.abort();
  }, [loadBadgeCounts, pathname]);

  useEffect(() => {
    function handleFocus() {
      void loadBadgeCounts();
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        void loadBadgeCounts();
      }
    }

    window.addEventListener("focus", handleFocus);
    window.addEventListener(SIDEBAR_BADGES_REFRESH_EVENT, handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener(SIDEBAR_BADGES_REFRESH_EVENT, handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [loadBadgeCounts]);

  // The customer "provide more info" deep link renders bare — it's a customer view (opened from the
  // link we'd send over LINE), so no officer sidebar/topbar/breadcrumb.
  if (pathname.includes("/more-info")) {
    return <>{children}</>;
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-logo">V</div>
          <div>
            <div className="brand-name">วิริยะประกันภัย</div>
            <div className="brand-sub">Underwriting · POC</div>
          </div>
        </div>
        <div className="sidebar-section">กระบวนงาน 2 · โอนรหัสตัวแทน</div>
        <nav className="sidebar-nav" aria-label="Underwriting menu">
          {navItems.map((item) => {
            const badgeCount = item.badgeKey ? badgeCounts[item.badgeKey] : 0;

            return (
              <Link
                className={`nav-item ${item.match(pathname) ? "active" : ""}`.trim()}
                href={item.href}
                key={item.href}
              >
                <span className="nav-icon">{item.icon}</span>
                <span className="nav-label">{item.label}</span>
                {badgeCount > 0 ? <span className="nav-badge">{badgeCount}</span> : null}
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-section">กระบวนงาน 3 · เคลมแห้งออนไลน์</div>
        <nav className="sidebar-nav" aria-label="Claims menu">
          {claimNavItems.map((item) => (
            <Link
              className={`nav-item ${item.match(pathname) ? "active" : ""}`.trim()}
              href={item.href}
              key={item.href}
            >
              <span className="nav-icon">{item.icon}</span>
              <span className="nav-label">{item.label}</span>
            </Link>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="user-chip">
            <div className="user-avatar">ป</div>
            <div>
              <div className="user-name">ประเสริฐ มีสุข</div>
              <div className="user-role">Underwriter · สาขากลาง</div>
            </div>
          </div>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="topbar-breadcrumb">
            {breadcrumb.section} <span>/ {breadcrumb.current}</span>
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}
