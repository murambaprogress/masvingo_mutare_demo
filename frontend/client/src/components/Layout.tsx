/**
 * Layout Component - Light Theme with White Background
 * Design: Dark ocean sidebar with white main content area
 */

import { ReactNode, useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { useTanksData } from "@/hooks/useApi";
import {
  Droplets,
  Filter,
  CloudRain,
  Waves,
  Cylinder,
  FileText,
  Gauge,
  Activity,
  UserPlus,
  ChevronDown,
  ChevronRight,
  Menu,
  X,
  Lock,
  Bell,
  Power,
} from "lucide-react";

interface LayoutProps {
  children: ReactNode;
  title: string;
  breadcrumb?: string;
}

interface NavItem {
  label: string;
  href: string;
  icon: ReactNode;
  children?: NavItem[];
  disabled?: boolean;
}

export default function Layout({ children, title, breadcrumb }: LayoutProps) {
  const [location, setLocation] = useLocation();
  const { isViewer, logout } = useAuth();
  const { tanks } = useTanksData();
  const tankCount = tanks?.length ?? 5;

  // Pages that are view-restricted for the viewer account
  const viewerLockedPaths = new Set([
    '/members',
    '/alarm-notification-recipients',
  ]);
  const [expandedSections, setExpandedSections] = useState<string[]>([
    "Data Management",
    "Alerts & Alarms",
  ]);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1024) {
        setSidebarOpen(false);
      }
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const toggleSection = (section: string) => {
    setExpandedSections((prev) =>
      prev.includes(section)
        ? prev.filter((s) => s !== section)
        : [...prev, section]
    );
  };


  const navItems: NavItem[] = [
    { label: "Dashboard", href: "/dashboard", icon: <Droplets className="w-5 h-5" /> },
    { label: "Account Settings", href: "/account-settings", icon: <Filter className="w-5 h-5" /> },
    { label: "Members", href: "/members", icon: <Waves className="w-5 h-5" /> },
  ];

  const dataManagementItems: NavItem[] = [
    { label: "Operations", href: "/operations", icon: <Activity className="w-4 h-4" /> },
    { label: "Analytics", href: "/analytics", icon: <Gauge className="w-4 h-4" /> },
    { label: "Reports", href: "/reports", icon: <FileText className="w-4 h-4" /> },
  ];

  const alertsAndAlarmsItems: NavItem[] = [
    { label: "Alerts", href: "/alerts", icon: <Bell className="w-4 h-4" /> },
    { label: "Alarms", href: "/alarms", icon: <CloudRain className="w-4 h-4" /> },
    { label: "Alarm Notification Recipients", href: "/alarm-notification-recipients", icon: <UserPlus className="w-4 h-4" /> },
  ];

  const isActive = (href: string) => location === href;

  return (
    <div className="min-h-screen bg-[#e0e5ec] flex">
      {/* Sidebar - Keep dark for contrast */}
      <div className="fixed z-[90] flex items-start justify-center h-screen pt-4">
        <aside
          className={`bg-gradient-to-b from-[#3d4468] to-[#2a2f4a] transition-all duration-300 rounded-3xl  flex flex-col max-h-[calc(100vh-2rem)] ${sidebarOpen ? "w-64 translate-x-0" : "-translate-x-full lg:translate-x-0 lg:w-20"}`}
        >
          {/* Logo */}
          <div className="p-5 border-b border-white/10 flex-shrink-0">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center flex-shrink-0 border border-white/20">
                <img src="/logo.png" alt="MCC" className="w-8 h-8 object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display='none'; }} />
              </div>
              {sidebarOpen && (
                <div className="min-w-0 flex-1">
                  <span className="text-base font-bold block truncate leading-tight">
                    <span className="text-[#cc0000]">Masvingo</span>
                    <span className="text-[#FFFDF7]"> Council</span>
                  </span>
                  <p className="text-[#FFFDF7]/40 text-xs truncate">Telemetry System · v4.0.0 — Simple</p>
                </div>
              )}
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 py-4 px-3 overflow-y-auto">
            {/* Main Nav Items */}
            {navItems.map((item) => {
              const baseClass = `flex items-center gap-3 px-3 py-2.5 mb-1 transition-all`;
              const viewerLocked = isViewer && viewerLockedPaths.has(item.href);

              if (item.disabled || viewerLocked) {
                return (
                  <div
                    key={item.href}
                    title={viewerLocked ? "View only account" : "Coming soon"}
                    aria-disabled="true"
                    className={`${baseClass} rounded-xl cursor-not-allowed text-[#FFFDF7]/30 opacity-50`}
                  >
                    <span className="text-[#FFFDF7]/30">{item.icon}</span>
                    {sidebarOpen && (
                      <span className="text-sm font-medium flex-1">{item.label}</span>
                    )}
                    {sidebarOpen && viewerLocked && (
                      <Lock className="w-3 h-3 text-[#FFFDF7]/30 flex-shrink-0" />
                    )}
                  </div>
                );
              }

              return (
                <Link key={item.href} href={item.href}>
                  <div
                    className={`${baseClass} cursor-pointer ${
                      isActive(item.href)
                        ? "bg-white/92 text-[#3d4468] rounded-xl shadow-[3px_3px_8px_rgba(0,0,0,0.18),-1px_-1px_4px_rgba(255,255,255,0.08)] relative overflow-hidden"
                        : "rounded-xl text-[#FFFDF7]/80 hover:bg-white/10 hover:text-[#FFFDF7]"
                    }`}
                  >
                    {isActive(item.href) && (
                      <span className="absolute left-0 top-1 bottom-1 w-1 rounded-r-full bg-[#cc0000] shadow-[0_0_8px_rgba(204,0,0,0.7)]" />
                    )}
                    <span className={`ml-1 ${isActive(item.href) ? "text-[#3d4468]" : ""}`}>{item.icon}</span>
                    {sidebarOpen && <span className="text-sm font-semibold">{item.label}</span>}
                  </div>
                </Link>
              );
            })}

            {/* Data Management Section */}
            <div className="mt-4">
              {sidebarOpen && <div className="text-[#9499b7]/50 text-xs font-semibold uppercase tracking-wider px-3 mb-2">Data Management</div>}
              <button
                onClick={() => toggleSection("Data Management")}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[#FFFDF7]/80 hover:bg-[#bec3cf]/30 hover:text-[#FFFDF7] transition-all"
              >
                <Cylinder className="w-5 h-5" />
                {sidebarOpen && (
                  <>
                    <span className="flex-1 text-left text-sm font-medium">Data Management</span>
                    {expandedSections.includes("Data Management") ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </>
                )}
              </button>
              {sidebarOpen && expandedSections.includes("Data Management") && (
                <div className="ml-4 mt-1 space-y-1 border-l border-white/10 pl-3">
                  {dataManagementItems.map((item) => (
                    <Link key={item.href} href={item.href}>
                      <div className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all cursor-pointer relative overflow-hidden ${
                        isActive(item.href)
                          ? "bg-white/92 text-[#3d4468] shadow-[3px_3px_8px_rgba(0,0,0,0.18)]"
                          : "rounded-lg text-[#FFFDF7]/80 hover:bg-white/10 hover:text-[#FFFDF7]"
                      }`}>
                        {isActive(item.href) && (
                          <span className="absolute left-0 top-1 bottom-1 w-0.5 rounded-r-full bg-[#cc0000] shadow-[0_0_6px_rgba(204,0,0,0.6)]" />
                        )}
                        <span className="ml-0.5">{item.icon}</span>
                        <span>{item.label}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Alerts & Alarms Section */}
            <div className="mt-2">
              {sidebarOpen && <div className="text-[#9499b7]/50 text-xs font-semibold uppercase tracking-wider px-3 mb-2">Alerts & Alarms</div>}
              <button
                onClick={() => toggleSection("Alerts & Alarms")}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[#FFFDF7]/80 hover:bg-[#bec3cf]/30 hover:text-[#FFFDF7] transition-all"
              >
                <Bell className="w-5 h-5" />
                {sidebarOpen && (
                  <>
                    <span className="flex-1 text-left text-sm font-medium">Alerts & Alarms</span>
                    {expandedSections.includes("Alerts & Alarms") ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </>
                )}
              </button>
              {sidebarOpen && expandedSections.includes("Alerts & Alarms") && (
                <div className="ml-4 mt-1 space-y-1 border-l border-white/10 pl-3">
                  {alertsAndAlarmsItems.map((item, index) => {
                    const viewerLocked = isViewer && viewerLockedPaths.has(item.href);
                    if (viewerLocked) {
                      return (
                        <div
                          key={`${item.href}-${index}`}
                          title="View only account"
                          aria-disabled="true"
                          className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm cursor-not-allowed opacity-50 text-[#FFFDF7]/30"
                        >
                          {item.icon}
                          <span className="flex-1">{item.label}</span>
                          <Lock className="w-3 h-3 text-[#FFFDF7]/30 flex-shrink-0" />
                        </div>
                      );
                    }
                    return (
                      <Link key={`${item.href}-${index}`} href={item.href}>
                        <div className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all cursor-pointer relative overflow-hidden ${
                          isActive(item.href)
                            ? "bg-white/92 text-[#3d4468] shadow-[3px_3px_8px_rgba(0,0,0,0.18)]"
                            : "text-[#FFFDF7]/80 hover:bg-white/10 hover:text-[#FFFDF7]"
                        }`}>
                          {isActive(item.href) && (
                            <span className="absolute left-0 top-1 bottom-1 w-0.5 rounded-r-full bg-[#cc0000] shadow-[0_0_6px_rgba(204,0,0,0.6)]" />
                          )}
                          <span className="ml-0.5">{item.icon}</span>
                          <span>{item.label}</span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>

          {/* System Info Badge */}
          <div className="p-4 border-t border-white/10 flex-shrink-0">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-10 h-10 rounded-xl bg-[#cc0000]/20 border border-[#cc0000]/30 flex items-center justify-center flex-shrink-0">
                <span className="text-[#cc0000] font-bold text-sm">MCC</span>
              </div>
              {sidebarOpen && (
                <div className="flex-1 min-w-0">
                  <p className="text-[#FFFDF7] text-xs font-semibold truncate">City of Masvingo Council</p>
                  <p className="text-[#9499b7] text-xs truncate">Water Services Dept.</p>
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Sidebar Toggle */}
      <button
        onClick={() => setSidebarOpen(!sidebarOpen)}
        className="lg:hidden fixed top-4 left-4 z-[110] p-2 rounded-xl bg-[#3d4468] border border-[#bec3cf]/30 text-[#FFFDF7] shadow-md transition-all hover:bg-[#3d4468]/80"
      >
        {sidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
      </button>

      {/* Main Content */}
      <main className={`flex-1 min-h-screen overflow-auto bg-[#e0e5ec] transition-all duration-300 ${sidebarOpen ? 'lg:ml-64' : 'lg:ml-20'}`}>
        {/* Header Bar (fixed) */}
        <header className={`fixed top-0 right-0 z-[100] bg-[#e0e5ec]/90 backdrop-blur-xl border-b border-[#bec3cf]/40 shadow-sm left-0 ${sidebarOpen ? 'lg:left-64' : 'lg:left-20'}`}>
            <div className="flex items-center justify-between pr-4 sm:pr-6 pl-16 lg:pl-4 py-3 sm:py-4">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setSidebarOpen(!sidebarOpen)}
                  className="p-2 rounded-xl hidden lg:inline-flex items-center justify-center neu-flat hover:neu-pressed border border-[#bec3cf]/40 transition-all"
                  title="Toggle sidebar"
                >
                  {sidebarOpen ? <X className="w-5 h-5 text-[#3d4468]" /> : <Menu className="w-5 h-5 text-[#3d4468]" />}
                </button>
                <div>
                  <h1 className="text-xl font-bold text-[#3d4468] truncate">{title}</h1>
                  {breadcrumb && (
                    <p className="text-sm text-[#9499b7]">
                      {breadcrumb}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 sm:gap-4">
                {/* City crest badge */}
                <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#3d4468]/8 border border-[#bec3cf]/40">
                  <img src="/logo.png" alt="" className="w-6 h-6 object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display='none'; }} />
                  <span className="text-xs font-semibold text-[#3d4468] hidden md:block">City of Masvingo Council</span>
                </div>
                {/* Logout power button */}
                <button
                  id="logout-button"
                  onClick={() => { logout(); setLocation('/login'); }}
                  title="Logout"
                  className="group w-10 h-10 rounded-full flex items-center justify-center transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer bg-[#e0e5ec]"
                  style={{
                    boxShadow: '3px 3px 8px #bec3cf, -3px -3px 8px #edf0f4',
                  }}
                >
                  <div
                    className="w-7 h-7 rounded-full flex items-center justify-center relative transition-transform duration-200 group-hover:scale-105"
                    style={{
                      background: 'radial-gradient(circle at 35% 30%, #ff4d4d, #cc0000 50%, #990000)',
                      boxShadow: '0 2px 5px rgba(204, 0, 0, 0.4), inset 0 1px 2px rgba(255, 255, 255, 0.45), inset 0 -1.5px 2px rgba(0, 0, 0, 0.35)',
                    }}
                  >
                    {/* Glossy highlight overlay */}
                    <span
                      className="absolute inset-0 rounded-full pointer-events-none"
                      style={{
                        background: 'radial-gradient(ellipse 60% 40% at 35% 20%, rgba(255, 255, 255, 0.45), transparent 60%)',
                      }}
                    />
                    <Power className="w-3.5 h-3.5 relative z-10" strokeWidth={3} style={{ color: '#ffffff' }} />
                  </div>
                </button>
              </div>
            </div>
        </header>

        {/* Spacer to prevent header from overlapping content */}
        <div className="h-16 lg:h-16" />

        {/* Content */}
        <div className="p-4 sm:p-6">
          <div className="neu-bg min-h-[calc(100vh-4rem)] page-fade-in">
            {children}
          </div>
        </div>

        {/* Footer */}
        <footer className="border-t py-6 px-4 sm:px-6 bg-[#e0e5ec] border-[#bec3cf]/40">
          <div className="flex flex-wrap justify-between items-center gap-4 text-sm">
            <div className="text-[#9499b7]">
              <p className="font-medium text-[#3d4468]">© 2025 City of Masvingo Council</p>
            </div>
            <div className="flex items-center gap-1.5 text-[#9499b7] font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse inline-block" />
              {tankCount} Tank{tankCount !== 1 ? 's' : ''} Monitored
            </div>
          </div>
        </footer>
      </main>

      {/* Mobile Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
    </div>
  );
}
