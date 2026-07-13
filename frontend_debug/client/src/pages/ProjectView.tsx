/**
 * ProjectView Page - Light Sky Blue Theme
 * Features: Device list, project access, map, data logs
 */

import { useEffect, useRef, useState, useMemo } from "react";
import { useLocation, useParams, Link } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { useDevices } from "@/hooks/useApi";
import Layout from "@/components/Layout";
import { MapView } from "@/components/Map";
import {
  Waves,
  Gauge,
  FileText,
  MapIcon,
  Trash2,
  Plus,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  AlertTriangle,
  CloudRain,
  Droplet,
  Filter,
  UserPlus,
  Bell,
  Settings,
  Users,
  Wifi,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { AnimatedList } from "@/components/ui/animated-list";

// Mock project data for legacy projects
const projectData: Record<string, { name: string; projectId: string }> = {
  "save-catchment": { name: "Save Catchment", projectId: "save-catchment" },
  "upper-manyame": { name: "Upper Manyame", projectId: "upper-manyame" },
  "main-project": { name: "Main Project", projectId: "main-project" },
};

export default function ProjectView() {
  const params = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { isAuthenticated } = useAuth();
  const [expandedSections, setExpandedSections] = useState<string[]>(["devices", "access", "map"]);
  const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  // Fetch real devices from API
  const { devices: apiDevices, loading: devicesLoading, refetch: refetchDevices } = useDevices();

  const projectInfo = projectData[params.id || ""] || { name: "Unknown Project", projectId: "" };

  // Use real devices for main-project, otherwise empty array for legacy mock projects
  const devices = useMemo(() => {
    if (params.id === "main-project") {
      return apiDevices.map(d => ({
        id: d.gateway_id,
        name: d.name,
        location: d.location || "Unknown",
        status: d.is_online ? "set" : "triggered",
        battery: 85, // Placeholder - would need to come from API
        signal: 4,   // Placeholder - would need to come from API
      }));
    }
    return [];
  }, [params.id, apiDevices]);


  useEffect(() => {
    if (!isAuthenticated) {
      setLocation("/");
    }
  }, [isAuthenticated, setLocation]);

  if (!isAuthenticated) {
    return null;
  }

  const toggleSection = (section: string) => {
    setExpandedSections((prev) =>
      prev.includes(section) ? prev.filter((s) => s !== section) : [...prev, section]
    );
  };

  const handleDeleteProject = () => {
    if (deleteConfirmText.toLowerCase() === "delete") {
      toast.success("Project deleted successfully");
      setLocation("/dashboard");
    } else {
      toast.error("Please type 'delete' to confirm");
    }
  };

  return (
    <Layout title="Project View">
      <div className="space-y-6">
        {/* Project Header */}
        <div className="p-6 rounded-2xl neu-card overflow-hidden animate-fade-in-up">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-14 h-14 rounded-xl neu-raised bg-gradient-to-br from-[#3d4468] to-[#6c7293] flex items-center justify-center flex-shrink-0">
                <Gauge className="w-7 h-7 text-[#FFFDF7]" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-2xl font-bold text-[#3d4468] truncate">{projectInfo.name}</h2>
                <p className="text-[#6c7293] truncate">{devices.length} devices connected</p>
              </div>
            </div>
            <div className="flex items-center gap-3 flex-shrink-0">
              <button className="p-3 rounded-xl neu-btn text-[#cc0000] hover:neu-raised transition-all">
                <Settings className="w-5 h-5" />
              </button>
              <button className="p-3 rounded-xl neu-btn text-[#cc0000] hover:neu-raised transition-all">
                <ExternalLink className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Project Management */}
          <div className="grid md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <select className="flex-1 px-4 py-3 rounded-xl neu-input text-[#3d4468] transition-all outline-none">
                  <option value="">Add Project Manager</option>
                </select>
                <button className="px-5 py-3 rounded-xl neu-btn neu-accent-blue text-[#FFFDF7] font-medium transition-all">
                  Add
                </button>
              </div>
              <div className="flex items-center gap-3">
                <select className="flex-1 px-4 py-3 rounded-xl neu-input text-[#3d4468] transition-all outline-none">
                  <option value="">Add Project Member</option>
                </select>
                <button className="px-5 py-3 rounded-xl neu-btn neu-accent-teal text-[#FFFDF7] font-medium transition-all">
                  Add
                </button>
              </div>
            </div>

            <div className="p-5 rounded-xl neu-flat">
              <h3 className="font-semibold text-[#3d4468] mb-4 flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-[#6c7293]" />
                Invite New Members
              </h3>
              <div className="space-y-3">
                <select className="w-full px-4 py-3 rounded-xl neu-input text-[#3d4468] transition-all outline-none">
                  <option value="manager">Project Manager</option>
                  <option value="member">Project Member</option>
                </select>
                <input
                  type="email"
                  placeholder="Enter email address"
                  className="w-full px-4 py-3 rounded-xl neu-input text-[#3d4468] placeholder-[#9499b7] transition-all outline-none"
                />
                <button className="w-full py-3 rounded-xl neu-btn bg-gradient-to-br from-[#3d4468] to-[#6c7293] text-[#FFFDF7] font-medium transition-all hover:scale-105">
                  Send Invitation
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Project Access Section */}
        <div className="rounded-2xl neu-card overflow-hidden animate-fade-in-up" style={{ animationDelay: '100ms' }}>
          <button
            onClick={() => toggleSection("access")}
            className="w-full p-5 flex items-center gap-3 hover:bg-[#e0e5ec]/50 transition-colors"
          >
            {expandedSections.includes("access") ? (
              <ChevronDown className="w-5 h-5 text-[#9499b7]" />
            ) : (
              <ChevronRight className="w-5 h-5 text-[#9499b7]" />
            )}
            <div className="w-8 h-8 rounded-lg neu-raised flex items-center justify-center">
              <Users className="w-4 h-4 text-[#6c7293]" />
            </div>
            <span className="font-semibold text-[#3d4468]">Project Access</span>
          </button>
          {expandedSections.includes("access") && (
            <div className="px-5 pb-5">
              <div className="rounded-xl neu-flat overflow-hidden">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-[#bec3cf]/40 bg-[#e0e5ec]/50">
                      <th className="px-6 py-4 text-left text-xs font-semibold text-[#6c7293] uppercase tracking-wider">Name</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-[#6c7293] uppercase tracking-wider">Access Level</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-[#6c7293] uppercase tracking-wider">Invite</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-[#6c7293] uppercase tracking-wider">Upload</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-[#6c7293] uppercase tracking-wider">Edit Devices</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[#9499b7]">
                        No members assigned yet
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Devices Section */}
        <div className="rounded-2xl neu-card overflow-hidden animate-fade-in-up" style={{ animationDelay: '200ms' }}>
          <button
            onClick={() => toggleSection("devices")}
            className="w-full p-5 flex items-center justify-between hover:bg-[#e0e5ec]/50 transition-colors"
          >
            <div className="flex items-center gap-3">
              {expandedSections.includes("devices") ? (
                <ChevronDown className="w-5 h-5 text-[#9499b7]" />
              ) : (
                <ChevronRight className="w-5 h-5 text-[#9499b7]" />
              )}
              <div className="w-8 h-8 rounded-lg neu-raised flex items-center justify-center">
                <Wifi className="w-4 h-4 text-[#6c7293]" />
              </div>
              <span className="font-semibold text-[#3d4468]">Devices</span>
              <span className="px-2 py-0.5 rounded-full neu-badge text-[#6c7293] text-sm">
                {devices.length}
              </span>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                toast.info("Add device feature coming soon");
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-lg neu-btn neu-accent-teal text-[#FFFDF7] text-sm font-medium transition-all"
            >
              <Plus className="w-4 h-4" />
              Add Device
            </button>
          </button>
          {expandedSections.includes("devices") && (
            <div className="px-5 pb-5">
              {devicesLoading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-8 h-8 animate-spin text-[#6c7293]" />
                  <span className="ml-3 text-[#9499b7]">Loading devices...</span>
                </div>
              ) : devices.length > 0 ? (
                <AnimatedList className="grid gap-3" delay={200}>
                  {devices.map((device) => (
                    <Link key={device.id} href={`/levelsensor-settings/${device.id}`}>
                      <div className="group p-4 rounded-xl neu-flat hover:neu-raised transition-all cursor-pointer overflow-hidden hover-lift">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-4 min-w-0 flex-1">
                            <div className="w-10 h-10 rounded-lg neu-raised flex items-center justify-center flex-shrink-0">
                              {device.status === "triggered" ? (
                                <AlertTriangle className="w-5 h-5 text-[#cc0000]" />
                              ) : device.status === "set" ? (
                                <Bell className="w-5 h-5 text-[#6c7293]" />
                              ) : (
                                <Wifi className="w-5 h-5 text-[#9499b7]" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-[#3d4468] group-hover:text-[#cc0000] transition-colors truncate">
                                {device.name}
                              </p>
                              <p className="text-sm text-[#9499b7] truncate">{device.id} • {device.location}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 sm:gap-4 flex-shrink-0 flex-wrap sm:flex-nowrap">
                            {/* Battery and Signal removed per request */}
                            {device.status === "triggered" && (
                              <span className="px-2 py-1 rounded-lg neu-badge text-[#cc0000] text-xs font-medium flex-shrink-0">
                                Offline
                              </span>
                            )}
                            <ChevronRight className="w-5 h-5 text-[#9499b7]/70 group-hover:text-[#cc0000] transition-colors flex-shrink-0" />
                          </div>
                        </div>
                      </div>
                    </Link>
                  ))}
                </AnimatedList>
              ) : (
                <div className="text-center py-12">
                  <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-[#edf0f4] flex items-center justify-center">
                    <Wifi className="w-8 h-8 text-[#9499b7]/70" />
                  </div>
                  <p className="text-[#9499b7] mb-4">No devices linked to this project</p>
                  <button className="inline-flex items-center gap-2 px-6 py-3 rounded-xl neu-btn neu-accent-blue text-[#FFFDF7] font-medium transition-all">
                    <Plus className="w-5 h-5" />
                    Add New Device
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Data Logs Section */}
        <div className="rounded-2xl neu-card overflow-hidden animate-fade-in-up" style={{ animationDelay: '300ms' }}>
          <button
            onClick={() => toggleSection("logs")}
            className="w-full p-5 flex items-center gap-3 hover:bg-[#e0e5ec]/50 transition-colors"
          >
            {expandedSections.includes("logs") ? (
              <ChevronDown className="w-5 h-5 text-[#9499b7]" />
            ) : (
              <ChevronRight className="w-5 h-5 text-[#9499b7]" />
            )}
            <div className="w-8 h-8 rounded-lg neu-raised flex items-center justify-center">
              <FileText className="w-4 h-4 text-[#6c7293]" />
            </div>
            <span className="font-semibold text-[#3d4468]">Data Logs</span>
          </button>
          {expandedSections.includes("logs") && (
            <div className="px-5 pb-5">
              <p className="text-[#6c7293] text-center py-8">No files to display</p>
            </div>
          )}
        </div>

        {/* Project Map Section */}
        <div className="rounded-2xl neu-card overflow-hidden animate-fade-in-up" style={{ animationDelay: '400ms' }}>
          <button
            onClick={() => toggleSection("map")}
            className="w-full p-5 flex items-center gap-3 hover:bg-[#e0e5ec]/50 transition-colors"
          >
            {expandedSections.includes("map") ? (
              <ChevronDown className="w-5 h-5 text-[#9499b7]" />
            ) : (
              <ChevronRight className="w-5 h-5 text-[#9499b7]" />
            )}
            <div className="w-8 h-8 rounded-lg neu-raised flex items-center justify-center">
              <MapIcon className="w-4 h-4 text-[#6c7293]" />
            </div>
            <span className="font-semibold text-[#3d4468]">Project Map</span>
          </button>
          {expandedSections.includes("map") && devices.length > 0 && (
            <div className="px-5 pb-5">
              <div className="h-80 rounded-xl neu-pressed overflow-hidden">
                <MapView
                  initialCenter={{ lat: -20.5, lng: 32.0 }}
                  initialZoom={8}
                  markers={devices.map((device) => ({
                    lat: device.lat,
                    lng: device.lng,
                    name: device.name,
                    status: device.status as "triggered" | "set" | "none",
                  }))}
                />
              </div>
            </div>
          )}
        </div>

        {/* Delete Project */}
        <div className="p-6 rounded-2xl neu-flat border-l-4 border-[#cc0000] animate-fade-in-up" style={{ animationDelay: '500ms' }}>
          <h3 className="text-lg font-semibold text-[#cc0000] mb-2 flex items-center gap-2">
            <Trash2 className="w-5 h-5" />
            Delete Project
          </h3>
          <p className="text-[#6c7293] text-sm mb-4">
            This action cannot be undone. All data associated with this project will be permanently deleted.
          </p>
          {!deleteConfirmVisible ? (
            <button
              onClick={() => setDeleteConfirmVisible(true)}
              className="px-5 py-2.5 rounded-xl neu-btn text-[#cc0000] font-semibold hover:bg-[#cc0000]/10 hover:text-[#cc0000] transition-all"
            >
              Delete Project
            </button>
          ) : (
            <div className="flex items-center gap-3">
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="Type 'delete' to confirm"
                className="flex-1 px-4 py-3 rounded-xl neu-input text-[#3d4468] placeholder-[#9499b7] transition-all outline-none"
              />
              <button
                onClick={handleDeleteProject}
                className="px-5 py-3 rounded-xl neu-btn bg-gradient-to-r from-rose-500 to-pink-600 text-[#FFFDF7] font-medium transition-all"
              >
                Confirm Delete
              </button>
              <button
                onClick={() => {
                  setDeleteConfirmVisible(false);
                  setDeleteConfirmText("");
                }}
                className="px-5 py-3 rounded-xl neu-btn text-[#6c7293] hover:bg-[#edf0f4] transition-all"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
