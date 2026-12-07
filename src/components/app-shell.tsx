"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, BarChart3, CalendarDays, ChevronLeft, ChevronRight, ClipboardCheck, FilePlus2, HeartPulse, LayoutDashboard, LogOut, MapPin, Menu, Search, Settings, Stethoscope, Users, UserRound, X, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { approvedDoctorNames } from "@/data/masters";
import { villageMaster } from "@/data/villages";
import { DemoModeBanner } from "@/components/api-state";
import { authApi, isBackendConfigured } from "@/services/api/health-service";
import { useDemoMode } from "@/services/demo/demo-mode";

type NavigationItem = { label: string; href: string; icon: LucideIcon; group?: string };
const navItems: NavigationItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, group: "Workspace" },
  { label: "Daily Medical Camps", href: "/daily-camps", icon: HeartPulse },
  { label: "All Camps", href: "/camps", icon: CalendarDays },
  { label: "Camp Entry Form", href: "/camps/new", icon: FilePlus2 },
  { label: "Patient Management", href: "/patients", icon: Users },
  { label: "Case Sheets", href: "/case-sheets", icon: FilePlus2 },
  { label: "Doctor Master", href: "/doctors", icon: Stethoscope },
  { label: "Volunteer Master", href: "/volunteers", icon: Users },
  { label: "Staff & Volunteer Attendance", href: "/attendance", icon: ClipboardCheck, group: "Operations" },
  { label: "Health Centres", href: "/health-centres", icon: MapPin },
  { label: "Village Master", href: "/locations", icon: MapPin },
  { label: "Reports & Analytics", href: "/analytics", icon: BarChart3, group: "Insights" },
  { label: "Camp Gallery", href: "/gallery", icon: Activity },
  { label: "Yoga & Healthy Living", href: "/yoga", icon: Activity, group: "Programmes" },
  { label: "Settings", href: "/settings", icon: Settings, group: "Administration" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const demoMode = useDemoMode();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [sessionState, setSessionState] = useState<"checking" | "ready" | "authenticated">("ready");
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const publicCentrePage = pathname === "/health-centres" || pathname.startsWith("/health-centres/");
  useEffect(() => {
    if (pathname === "/login" || publicCentrePage || demoMode.enabled || !isBackendConfigured()) {
      setSessionState("ready");
      return;
    }
    let active = true;
    setSessionState("checking");
    authApi.session().then(() => {
      if (active) setSessionState("authenticated");
    }).catch(() => {
      if (active) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    });
    return () => { active = false; };
  }, [demoMode.enabled, pathname, publicCentrePage, router]);
  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError("");
    try {
      await authApi.logout();
      setSessionState("ready");
      router.replace("/login");
      router.refresh();
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : "Unable to sign out. Try again.");
    } finally {
      setSigningOut(false);
    }
  };
  const currentItem = navItems.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
  const crumb = currentItem?.label ?? "Dashboard";
  const searchMatches = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return [];
    const sections = navItems.filter((item) => item.label.toLowerCase().includes(query)).map((item) => ({ label: item.label, href: item.href, kind: "Section" }));
    const locations = villageMaster.filter((item) => `${item.name} ${item.aliases.join(" ")}`.toLowerCase().includes(query)).map((item) => ({ label: item.name, href: `/locations/${item.id}`, kind: "Approved village" }));
    const doctorNames = approvedDoctorNames.filter((name) => name.toLowerCase().includes(query)).map((name) => ({ label: name, href: "/doctors", kind: "Approved doctor name" }));
    return [...sections, ...locations, ...doctorNames].slice(0, 7);
  }, [search]);
  const groups: { title: string; items: NavigationItem[] }[] = [];
  navItems.forEach((item) => {
    if (item.group || groups.length === 0) groups.push({ title: item.group ?? "", items: [item] });
    else groups[groups.length - 1].items.push(item);
  });

  if (pathname !== "/login" && !publicCentrePage && !demoMode.enabled && isBackendConfigured() && sessionState !== "authenticated") {
    return <div className="session-loading" role="status">Checking your secure Manavata session…</div>;
  }
  if (pathname === "/login") return <>{children}</>;

  return <div className="app-shell">
    {mobileOpen && <button className="modal-backdrop" aria-label="Close navigation" onClick={() => setMobileOpen(false)} style={{ background: "#102b1e40", zIndex: 25 }} />}
    <aside className={`sidebar ${collapsed ? "collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}>
      <Link href="/dashboard" className="brand" onClick={() => setMobileOpen(false)}><Image src="/logo.png" alt="Manavata logo" width={300} height={370} priority className="brand-logo" /><span className="brand-copy"><span className="brand-name">HEALTH SERVICES</span><span className="brand-sub">Camp operations</span></span></Link>
      <div className="nav-scroll">{groups.map((group) => <div key={group.title || group.items[0].label}>{group.title && <div className="nav-group-title">{group.title}</div>}{group.items.map(({ label, href, icon: Icon }) => {
        const active = pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`)) || (href === "/dashboard" && pathname === "/");
        return <Link key={href} href={href} title={collapsed ? label : undefined} className={`nav-item ${active ? "active" : ""}`} onClick={() => setMobileOpen(false)}><Icon size={16} strokeWidth={active ? 2.2 : 1.8} /><span className="nav-label">{label}</span></Link>;
      })}</div>)}</div>
      <div className="sidebar-bottom"><div className="help-card"><UserRound size={17} color="#528262" /><strong>Access control</strong><p>{isBackendConfigured() ? "The API must authorize each role and request." : "Sign-in and role permissions are not connected."}</p></div><button className="nav-item" onClick={() => setCollapsed(!collapsed)} style={{ border: 0, marginTop: 7, width: "100%" }} title={collapsed ? "Expand sidebar" : "Collapse sidebar"}>{collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}<span className="nav-label">Collapse sidebar</span></button></div>
    </aside>
    <main className={`app-main ${collapsed ? "collapsed" : ""}`}>
      <header className="topbar"><div className="top-left"><button className="icon-button mobile-menu-button" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={19} /></button><span className="crumb">Manavata&nbsp; / &nbsp;<strong>{crumb}</strong></span><div className="top-search"><Search size={14} /><input value={search} onChange={(event) => { setSearch(event.target.value); setSearchOpen(true); }} onFocus={() => setSearchOpen(true)} onKeyDown={(event) => { if (event.key === "Escape") setSearchOpen(false); }} placeholder="Search sections and approved masters" aria-label="Global search" />{searchOpen && search && <div className="search-results">{searchMatches.length ? searchMatches.map((result) => <Link className="search-result" key={`${result.kind}-${result.href}-${result.label}`} href={result.href} onClick={() => { setSearch(""); setSearchOpen(false); }}><strong>{result.label}</strong><span className="small-muted">{result.kind}</span></Link>) : <div className="search-result">No matching sections or master names</div>}</div>}</div></div><div className="top-actions">{sessionState === "authenticated" && <button className="button button-secondary" type="button" onClick={signOut} disabled={signingOut}><LogOut size={14} /><span className="global-date">{signingOut ? "Signing out…" : "Sign out"}</span></button>}<Link className="button button-primary" href="/camps/new"><FilePlus2 size={14} /><span className="global-date">Camp entry</span></Link></div></header>
      <div className="app-content" onClick={() => { if (searchOpen) setSearchOpen(false); }}>{!publicCentrePage && <DemoModeBanner />}{signOutError && <div className="notice-banner api-disconnected" role="alert">{signOutError}</div>}{children}</div>
    </main>
  </div>;
}
