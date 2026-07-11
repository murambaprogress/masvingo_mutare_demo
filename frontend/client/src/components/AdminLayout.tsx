/**
 * Admin Layout Component - Light Theme with White Background
 * Design: Dark purple sidebar with white main content area
 */

import { ReactNode, useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import {
  Droplets,
  Waves,
  Container,
  Gauge,
  CloudRain,
  Wallet,
  Filter,
  LogOut,
  Menu,
  X,
  Umbrella,
  ChevronRight,
} from "lucide-react";

interface AdminLayoutProps {
  children: ReactNode;
  title: string;
}

const navItems = [
  { href: "/admin", icon: Droplets, label: "Dashboard" },
  { href: "/admin/users", icon: Waves, label: "User Management" },
  { href: "/admin/projects", icon: Container, label: "Project Management" },
  { href: "/admin/devices", icon: Gauge, label: "Device Management" },
  { href: "/admin/alarms", icon: CloudRain, label: "Alarm Management" },
  // { href: "/admin/subscriptions", icon: Wallet, label: "Subscriptions" }, // Temporarily disabled
  { href: "/admin/settings", icon: Filter, label: "System Settings" },
];

export default function AdminLayout({ children, title }: AdminLayoutProps) {
  const [location, setLocation] = useLocation();
  const { logout, user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem("sidebarOpen") === "true";
    } catch (e) {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("sidebarOpen", sidebarOpen ? "true" : "false");
    } catch (e) {
      // ignore
    }
  }, [sidebarOpen]);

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

  const handleLogout = () => {
    logout();
    setLocation("/");
  };

  const isActive = (href: string) => location === href || (href !== "/admin" && location.startsWith(href));

  return (
    <div className="min-h-screen bg-[#e0e5ec] flex">
      {/* Sidebar - Keep dark for contrast */}
      <div className="fixed z-[90] flex items-start justify-center h-screen pt-4">
        <aside
          className={`bg-gradient-to-b from-[#3d4468] to-[#2a2f4a] transition-all duration-300 rounded-3xl flex flex-col max-h-[calc(100vh-2rem)] ${sidebarOpen ? "w-64 translate-x-0" : "-translate-x-full lg:translate-x-0 lg:w-20"}`}
        >
          {/* Logo */}
          <div className="p-5 border-b border-white/10 flex-shrink-0">
            <div className="flex items-center gap-3 overflow-hidden">
              {sidebarOpen && (
                <div className="min-w-0 flex-1">
                  <span className="text-lg font-bold block truncate">
                    <span className="text-[#cc0000]">Admin</span>
                    <span className="text-[#FFFDF7]/80"> Portal</span>
                  </span>
                  <p className="text-[#FFFDF7]/40 text-xs truncate">System Management</p>
                </div>
              )}
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 py-4 px-3 overflow-y-auto">
            {sidebarOpen && (
              <div className="text-[0.65rem] font-semibold uppercase tracking-widest text-[#FFFDF7]/30 px-3 mb-3">
                Main Menu
              </div>
            )}
            {navItems.map((item) => (
              <Link key={item.href} href={item.href}>
                <div
                  onClick={() => { if (window.innerWidth < 1024) setSidebarOpen(false); }}
                  className={`flex items-center gap-3 px-3 py-2.5 mb-1 transition-all duration-200 cursor-pointer group ${isActive(item.href)
                    ? "bg-white/90 text-[#3d4468] border-l-4 border-[#cc0000] rounded-r-xl"
                    : "rounded-xl text-[#FFFDF7]/80 hover:bg-[#bec3cf]/30 hover:text-[#FFFDF7]"
                    }`}
                >
                  <item.icon className={`w-5 h-5 flex-shrink-0 ${isActive(item.href) ? "text-[#3d4468]" : "text-[#FFFDF7]/60 group-hover:text-[#FFFDF7]"}`} />
                  {sidebarOpen && <span className="text-sm font-medium flex-1">{item.label}</span>}
                  {sidebarOpen && isActive(item.href) && <ChevronRight className="w-4 h-4" />}
                </div>
              </Link>
            ))}
          </nav>

          {/* User Profile */}
          <div className="p-4 border-t border-white/10 flex-shrink-0">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-10 h-10 rounded-xl bg-[#cc0000] flex items-center justify-center flex-shrink-0 border-2 border-[#cc0000]/30">
                <span className="text-[#FFFDF7] font-semibold">A</span>
              </div>
              {sidebarOpen && (
                <div className="flex-1 min-w-0">
                  <p className="text-[#FFFDF7] text-sm font-medium truncate">
                    {user?.firstName ? `${user.firstName} ${user.lastName}` : "Administrator"}
                  </p>
                </div>
              )}
              {/* Logout removed from sidebar (kept in header) */}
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

      {/* Mobile Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Content */}
      <main className={`flex-1 min-h-screen overflow-auto bg-[#e0e5ec] transition-all duration-300 ${sidebarOpen ? 'lg:ml-64' : 'lg:ml-20'}`}>
        {/* Header Bar (fixed) */}
        <header className={`fixed top-0 right-0 z-[100] bg-[#e0e5ec]/90 backdrop-blur-xl border-b border-[#bec3cf]/40 shadow-sm left-0 ${sidebarOpen ? 'lg:left-64' : 'lg:left-20'}`}>
          <div className="relative flex items-center justify-between pr-4 sm:pr-6 pl-16 lg:pl-4 py-3 sm:py-4 gap-4">
            <div className="min-w-0 flex-1 flex items-center gap-3 relative z-10">
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="p-2 rounded-xl hidden lg:inline-flex items-center justify-center neu-flat hover:neu-pressed border border-[#bec3cf]/40 transition-all"
                title="Toggle sidebar"
              >
                {sidebarOpen ? <X className="w-5 h-5 text-[#3d4468]" /> : <Menu className="w-5 h-5 text-[#3d4468]" />}
              </button>
              <div>
                <h1 className="text-xl font-bold text-[#3d4468] truncate">{title}</h1>
                <p className="text-sm text-[#9499b7] truncate">Admin Portal • Chirongo Cloud</p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-4 flex-shrink-0 relative z-10">
              <div className="hidden md:flex items-center gap-2 px-4 py-2 rounded-xl neu-flat border border-[#bec3cf]/40">
                <Umbrella className="w-4 h-4 text-[#cc0000]" />
                <span className="text-[#3d4468] font-medium text-sm">Administrator</span>
              </div>
              <button
                onClick={handleLogout}
                className="px-3 sm:px-4 py-2 rounded-xl neu-accent-red text-[#FFFDF7] hover:opacity-90 transition-all"
              >
                <span className="text-sm font-medium">Sign Out</span>
              </button>
            </div>
          </div>
        </header>

        {/* Spacer to prevent header from overlapping content */}
        <div className="h-16 lg:h-16" />

        {/* Content */}
        <div className="p-4 sm:p-6">
          <div className="neu-bg min-h-[calc(100vh-4rem)]">
            {children}
          </div>
        </div>

        {/* Footer */}
        <footer className="border-t py-6 px-4 sm:px-6 bg-[#e0e5ec]">
          <div className="flex flex-wrap justify-between items-center gap-4 text-sm">
            <div className="text-[#9499b7]">
              <p className="font-medium text-[#3d4468]">Chirongo Cloud Admin Portal</p>
            </div>
            <div className="flex gap-4">
              <a href="#" className="text-[#9499b7] hover:text-[#cc0000] transition-colors">
                Terms of Service
              </a>
              <a href="#" className="text-[#9499b7] hover:text-[#cc0000] transition-colors">
                Privacy Policy
              </a>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}
