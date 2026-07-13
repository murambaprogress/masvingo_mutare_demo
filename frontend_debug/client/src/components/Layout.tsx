/**
 * Layout Component - Light Theme with White Background
 * Design: Dark ocean sidebar with white main content area
 */

import { ReactNode, useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import {
  Droplets,
  FolderOpen,
  Filter,
  MapPin,
  CloudRain,
  Waves,
  Cylinder,
  CheckCircle,
  FileText,
  Gauge,
  Activity,
  ThermometerSun,
  UserPlus,
  ChevronDown,
  ChevronRight,
  Menu,
  X,
  History,
  Radio,
  Lock,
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
  const { user, logout, isViewer } = useAuth();

  // Pages that are view-restricted for the viewer account
  const viewerLockedPaths = new Set([
    '/members',
    '/diagnostic-information',
    '/levelsensor-settings',
    '/alarm-notification-recipients',
  ]);
  const [expandedSections, setExpandedSections] = useState<string[]>([
    "Data Management",
    "Device Management",
    "Remote LevelSensor",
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

  const handleLogout = () => {
    logout();
    setLocation("/");
  };

  const navItems: NavItem[] = [
    { label: "Dashboard", href: "/dashboard", icon: <Droplets className="w-5 h-5" /> },
    { label: "Projects", href: "/projects", icon: <FolderOpen className="w-5 h-5" />, disabled: true },
    { label: "Account Settings", href: "/account-settings", icon: <Filter className="w-5 h-5" /> },
    { label: "Billing", href: "/billing", icon: <CheckCircle className="w-5 h-5" />, disabled: true },
    { label: "Alarms", href: "/alarms", icon: <CloudRain className="w-5 h-5" /> },
    { label: "Members", href: "/members", icon: <Waves className="w-5 h-5" /> },
  ];

  const dataManagementItems: NavItem[] = [
    { label: "Live Sensor Feed", href: "/live-feed", icon: <Radio className="w-4 h-4" /> },
    { label: "Project Data Report", href: "/project-data-report", icon: <FileText className="w-4 h-4" /> },
    { label: "Data History", href: "/data-history", icon: <History className="w-4 h-4" /> },
    { label: "HydroTwin AI", href: "/tank-analytics", icon: <Activity className="w-4 h-4" /> },
  ];

  const deviceManagementItems: NavItem[] = [
    { label: "Radar Monitor", href: "/radar-monitor", icon: <Radio className="w-4 h-4" /> },
    { label: "Diagnostic Information", href: "/diagnostic-information", icon: <Activity className="w-4 h-4" /> },
    { label: "Device Locations Map", href: "/device-locations-map", icon: <MapPin className="w-4 h-4" /> },
  ];

  const remoteLevelSensorItems: NavItem[] = [
    { label: "RadarSensor Settings", href: "/levelsensor-settings", icon: <ThermometerSun className="w-4 h-4" /> },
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
              {sidebarOpen && (
                <div className="min-w-0 flex-1">
                  <span className="text-lg font-bold block truncate">
                    <span className="text-[#cc0000]">MCC</span>
                    <span className="text-[#FFFDF7]/80"> Telemetry System</span>
                  </span>
                  <p className="text-[#FFFDF7]/40 text-xs truncate">v1.2</p>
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
                    className={`${baseClass} cursor-pointer ${isActive(item.href)
                      ? "bg-white/90 text-[#3d4468] border-l-4 border-[#cc0000] rounded-r-xl"
                      : "rounded-xl text-[#FFFDF7]/80 hover:bg-[#bec3cf]/30 hover:text-[#FFFDF7]"
                      }`}
                  >
                    <span className={isActive(item.href) ? "text-[#3d4468]" : ""}>{item.icon}</span>
                    {sidebarOpen && <span className="text-sm font-medium">{item.label}</span>}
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
                      <div className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all cursor-pointer ${isActive(item.href)
                        ? "bg-white/90 text-[#3d4468] border-l-4 border-[#cc0000] rounded-r-lg"
                        : "rounded-lg text-[#FFFDF7]/80 hover:bg-[#bec3cf]/30 hover:text-[#FFFDF7]"
                        }`}>
                        {item.icon}
                        <span>{item.label}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Device Management Section */}
            <div className="mt-2">
              {sidebarOpen && <div className="text-[#9499b7]/50 text-xs font-semibold uppercase tracking-wider px-3 mb-2">Device Management</div>}
              <button
                onClick={() => toggleSection("Device Management")}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[#FFFDF7]/80 hover:bg-[#bec3cf]/30 hover:text-[#FFFDF7] transition-all"
              >
                <Gauge className="w-5 h-5" />
                {sidebarOpen && (
                  <>
                    <span className="flex-1 text-left text-sm font-medium">Device Management</span>
                    {expandedSections.includes("Device Management") ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </>
                )}
              </button>
              {sidebarOpen && expandedSections.includes("Device Management") && (
                <div className="ml-4 mt-1 space-y-1 border-l border-white/10 pl-3">
                  {deviceManagementItems.map((item) => {
                    const viewerLocked = isViewer && viewerLockedPaths.has(item.href);
                    if (viewerLocked) {
                      return (
                        <div
                          key={item.href}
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
                      <Link key={item.href} href={item.href}>
                        <div className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all cursor-pointer ${isActive(item.href)
                          ? "bg-white/90 text-[#3d4468] border-l-4 border-[#cc0000] rounded-r-lg"
                          : "rounded-lg text-[#FFFDF7]/80 hover:bg-[#bec3cf]/30 hover:text-[#FFFDF7]"
                          }`}>
                          {item.icon}
                          <span>{item.label}</span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Remote LevelSensor Section */}
            <div className="mt-2">
              {sidebarOpen && <div className="text-[#9499b7]/50 text-xs font-semibold uppercase tracking-wider px-3 mb-2">Remote LevelSensor</div>}
              <button
                onClick={() => toggleSection("Remote LevelSensor")}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[#FFFDF7]/80 hover:bg-[#bec3cf]/30 hover:text-[#FFFDF7] transition-all"
              >
                <ThermometerSun className="w-5 h-5" />
                {sidebarOpen && (
                  <>
                    <span className="flex-1 text-left text-sm font-medium">Remote LevelSensor</span>
                    {expandedSections.includes("Remote LevelSensor") ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </>
                )}
              </button>
              {sidebarOpen && expandedSections.includes("Remote LevelSensor") && (
                <div className="ml-4 mt-1 space-y-1 border-l border-white/10 pl-3">
                  {remoteLevelSensorItems.map((item, index) => {
                    const viewerLocked = isViewer && viewerLockedPaths.has(item.href);
                    if (item.disabled || viewerLocked) {
                      return (
                        <div
                          key={`${item.href}-${index}`}
                          title={viewerLocked ? "View only account" : "Coming soon"}
                          aria-disabled="true"
                          className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm cursor-not-allowed opacity-50 text-[#FFFDF7]/30"
                        >
                          {item.icon}
                          <span className="flex-1">{item.label}</span>
                          {viewerLocked && <Lock className="w-3 h-3 text-[#FFFDF7]/30 flex-shrink-0" />}
                        </div>
                      );
                    }
                    return (
                      <Link key={`${item.href}-${index}`} href={item.href}>
                        <div className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all cursor-pointer ${isActive(item.href)
                          ? "bg-white/90 text-[#3d4468] border-l-4 border-[#cc0000] rounded-r-lg"
                          : "text-[#FFFDF7]/80 hover:bg-[#bec3cf]/30 hover:text-[#FFFDF7]"
                          }`}>
                          {item.icon}
                          <span>{item.label}</span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>

          {/* User Profile */}
          <div className="p-4 border-t border-white/10 flex-shrink-0">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#3d4468] to-[#6c7293] flex items-center justify-center text-[#FFFDF7] font-bold flex-shrink-0">
                {user?.firstName?.charAt(0) || "U"}
              </div>
              {sidebarOpen && (
                <div className="flex-1 min-w-0">
                  <p className="text-[#FFFDF7] text-sm font-medium truncate">
                    {user?.organization || "User"}
                  </p>
                </div>
              )}
              {/* logout removed from sidebar */}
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
                {breadcrumb && <p className="text-sm text-[#9499b7]">{breadcrumb}</p>}
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-4">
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
              <p className="font-medium text-[#3d4468]">Chirongo Cloud Solutions ©{new Date().getFullYear()}</p>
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
