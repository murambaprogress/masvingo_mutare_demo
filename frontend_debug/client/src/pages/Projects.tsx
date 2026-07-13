/**
 * Projects Page - Light Sky Blue Theme
 * Design: Light theme with animated ocean wave cards
 * Features: Project list and create new project form
 */

import { useState, useMemo } from "react";
import { Link } from "wouter";
import { useDevices } from "@/hooks/useApi";
import Layout from "@/components/Layout";
import { OceanWave } from "@/components/ui/ocean-wave";
import {
  Plus,
  AlertTriangle,
  CloudRain,
  ExternalLink,
  Filter,
  Container,
  CheckCircle,
  ChevronRight,
  Cylinder,
  Droplet,
  Bell,
  Save,
  Settings,
  X,
  Anchor,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { AnimatedList } from "@/components/ui/animated-list";

// Ocean Wave Card Component
const OceanWaveCard = ({
  children,
  className = "",
  variant = "default",
  hasWave = true,
  style,
}: {
  children: React.ReactNode;
  className?: string;
  variant?: "default" | "cyan" | "teal" | "sky" | "deep" | "alert";
  hasWave?: boolean;
  style?: React.CSSProperties;
}) => {
  const variantClasses = {
    default: "",
    cyan: "bg-gradient-to-br from-cyan-50/30 to-blue-50/30",
    teal: "bg-gradient-to-br from-teal-50/30 to-emerald-50/30",
    sky: "bg-gradient-to-br from-sky-50/30 to-blue-50/30",
    deep: "bg-gradient-to-br from-slate-50/30 to-gray-50/30",
    alert: "",
  };

  return (
    <div
      className={`relative overflow-hidden rounded-xl transition-all neu-card ${variantClasses[variant]} ${className}`}
      style={style}
    >
      {children}
      {hasWave && (
        <OceanWave variant={variant === "alert" ? "dark" : "light"} />
      )}
    </div>
  );
};

// Mock project data
const initialProjects = [
  {
    id: "save-catchment",
    name: "Save Catchment",
    alarmStatus: "triggered",
    devices: 9,
    dataUsage: "3.8 MB",
  },
  {
    id: "upper-manyame",
    name: "Upper Manyame",
    alarmStatus: "none",
    devices: 0,
    dataUsage: "0 MB",
  },
];

export default function Projects() {
  const [projects] = useState(initialProjects);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");

  // Fetch devices from API
  const {
    devices,
    loading: devicesLoading,
    error: devicesError,
    refetch: refetchDevices,
  } = useDevices();

  // Create a "Main Project" that contains all devices
  const mainProject = useMemo(() => {
    const onlineCount = devices.filter(d => d.is_online).length;
    const hasOffline = devices.some(d => !d.is_online);
    return {
      id: "main-project",
      name: "Main Project",
      alarmStatus: hasOffline
        ? "triggered"
        : devices.length > 0
          ? "set"
          : "none",
      devices: devices.length,
      dataUsage: "N/A",
      deviceList: devices,
    };
  }, [devices]);

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (newProjectName.trim()) {
      toast.success(`Project "${newProjectName}" created successfully!`);
      setNewProjectName("");
      setShowCreateForm(false);
    }
  };

  return (
    <Layout title="Projects">
      <div className="space-y-6">
        {devicesError && (
          <div className="neu-card p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[#3d4468] font-semibold">
                  Couldn’t load devices
                </div>
                <div className="text-sm text-[#6c7293] truncate">
                  {devicesError.message}
                </div>
              </div>
              <button
                type="button"
                onClick={() => refetchDevices()}
                className="px-4 py-2 rounded-xl neu-btn text-[#6c7293]"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {/* Header - Neumorphic */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-14 h-14 rounded-xl neu-raised bg-gradient-to-br from-[#3d4468] to-[#6c7293] flex items-center justify-center flex-shrink-0">
              <CheckCircle className="w-7 h-7 text-[#FFFDF7]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-[#3d4468] truncate flex items-center gap-2">
                <span className="truncate">My Projects</span>
                <CheckCircle className="w-5 h-5 text-[#9499b7] flex-shrink-0" />
              </h1>
              <p className="text-[#6c7293] text-sm truncate">
                {projects.length} projects total
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowCreateForm(!showCreateForm)}
            className="flex items-center gap-2 px-5 py-3 rounded-xl neu-accent-blue text-[#FFFDF7] font-medium hover:scale-[1.02] transition-all flex-shrink-0"
          >
            <Plus className="w-5 h-5" />
            New Project
          </button>
        </div>

        {/* Create Project Form - Neumorphic */}
        {showCreateForm && (
          <div className="neu-card p-6">
            <div className="relative z-10">
              <h3 className="text-lg font-semibold text-[#3d4468] mb-4 flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#edf0f4] border border-[#bec3cf] flex items-center justify-center">
                  <Plus className="w-4 h-4 text-[#6c7293]" />
                </div>
                Create New Project
              </h3>
              <form
                onSubmit={handleCreateProject}
                className="flex flex-col sm:flex-row items-stretch sm:items-end gap-4"
              >
                <div className="flex-1 min-w-0">
                  <label className="block text-sm font-medium text-[#6c7293] mb-2">
                    Project Name <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={newProjectName}
                    onChange={e => setNewProjectName(e.target.value)}
                    placeholder="Enter project name"
                    className="w-full px-4 py-3.5 rounded-xl neu-input text-[#3d4468] placeholder-[#9499b7] focus:outline-none"
                    required
                  />
                </div>
                <div className="flex gap-2 flex-shrink-0">
                  <button
                    type="submit"
                    className="flex items-center gap-2 px-6 py-3 rounded-xl neu-accent-teal text-[#FFFDF7] font-medium hover:scale-[1.02] transition-all"
                  >
                    <Save className="w-5 h-5" />
                    Create
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCreateForm(false)}
                    className="flex items-center gap-2 px-6 py-3 rounded-xl neu-btn text-[#6c7293] transition-all"
                  >
                    <X className="w-5 h-5" />
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Legend - Neumorphic */}
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <span className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#edf0f4]">
            <div className="w-6 h-6 rounded bg-[#edf0f4] flex items-center justify-center">
              <Bell className="w-3.5 h-3.5 text-[#9499b7]" />
            </div>
            <span className="text-[#6c7293]">No Alarm Set</span>
          </span>
          <span className="flex items-center gap-2 px-3 py-2 rounded-lg neu-badge">
            <div className="w-6 h-6 rounded neu-raised flex items-center justify-center">
              <Bell className="w-3.5 h-3.5 text-[#6c7293]" />
            </div>
            <span className="text-[#6c7293] font-medium">Alarm Set Up</span>
          </span>
          <span className="flex items-center gap-2 px-3 py-2 rounded-lg neu-badge">
            <div className="w-6 h-6 rounded neu-raised flex items-center justify-center">
              <AlertTriangle className="w-3.5 h-3.5 text-[#cc0000]" />
            </div>
            <span className="text-[#cc0000] font-medium">Alarm Triggered</span>
          </span>
        </div>

        {/* Projects Grid */}
        {devicesLoading ? (
          <div className="neu-card p-12 flex items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-[#6c7293]" />
            <span className="ml-3 text-[#9499b7]">Loading devices...</span>
          </div>
        ) : (
          <AnimatedList className="grid gap-4" delay={200}>
            {/* Main Project with real devices */}
            <Link href={`/project/main-project`}>
              <OceanWaveCard
                variant={
                  mainProject.alarmStatus === "triggered" ? "alert" : "default"
                }
                hasWave={mainProject.alarmStatus !== "triggered"}
                className={`group cursor-pointer hover:border-[#bec3cf]/30 transition-all animate-fade-in-up hover-lift ${
                  mainProject.alarmStatus === "triggered"
                    ? "ring-2 ring-[#cc0000]/30 animate-pulse-subtle"
                    : ""
                }`}
              >
                <div className="p-5 relative z-10">
                  {mainProject.alarmStatus === "triggered" && (
                    <div className="absolute top-2 right-2 flex items-center gap-1">
                      <div className="w-3 h-3 rounded-full bg-rose-500 animate-ping absolute"></div>
                      <div className="w-3 h-3 rounded-full bg-rose-500 relative"></div>
                    </div>
                  )}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0 flex-1">
                      <div className="w-12 h-12 rounded-xl neu-raised flex items-center justify-center flex-shrink-0">
                        {mainProject.alarmStatus === "triggered" ? (
                          <AlertTriangle className="w-6 h-6 text-[#cc0000] animate-bounce-subtle" />
                        ) : (
                          <Container className="w-6 h-6 text-[#6c7293]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3
                          className={`text-lg font-semibold group-hover:text-[#cc0000] transition-colors truncate ${
                            mainProject.alarmStatus === "triggered"
                              ? "text-[#cc0000]"
                              : "text-[#3d4468]"
                          }`}
                        >
                          {mainProject.name}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 sm:gap-4 mt-1">
                          <span className="flex items-center gap-1 text-sm text-[#6c7293]">
                            <Droplet className="w-4 h-4 text-[#9499b7] flex-shrink-0" />
                            <span className="truncate">
                              {mainProject.devices} devices
                            </span>
                          </span>
                          <span className="flex items-center gap-1 text-sm text-[#6c7293]">
                            <Bell className="w-4 h-4 flex-shrink-0" />
                            <span className="truncate">
                              {devices.filter(d => d.is_online).length} online
                            </span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0 flex-wrap sm:flex-nowrap">
                      {mainProject.alarmStatus === "triggered" && (
                        <span className="flex items-center gap-1 px-3 py-1.5 rounded-lg neu-badge text-[#cc0000] text-sm font-bold flex-shrink-0">
                          <AlertTriangle className="w-4 h-4 animate-pulse" />
                          <span className="hidden sm:inline">
                            Device Offline
                          </span>
                          <span className="sm:hidden">Offline</span>
                        </span>
                      )}
                      <ChevronRight className="w-6 h-6 text-[#9499b7] group-hover:text-[#cc0000] transition-colors flex-shrink-0" />
                    </div>
                  </div>
                </div>
              </OceanWaveCard>
            </Link>

            {/* Legacy mock projects */}
            {projects.map((project, index) =>
              (() => {
                const isDisabled = project.devices === 0;
                const card = (
                  <OceanWaveCard
                    variant={
                      project.alarmStatus === "triggered" ? "alert" : "default"
                    }
                    hasWave={project.alarmStatus !== "triggered"}
                    className={`group transition-all animate-fade-in-up ${
                      isDisabled
                        ? "opacity-60 cursor-not-allowed"
                        : "cursor-pointer hover:border-[#bec3cf]/30 hover-lift"
                    } ${
                      !isDisabled && project.alarmStatus === "triggered"
                        ? "ring-2 ring-[#cc0000]/30 animate-pulse-subtle"
                        : ""
                    }`}
                    style={{ animationDelay: `${index * 100}ms` }}
                  >
                    <div className="p-5 relative z-10">
                      {project.alarmStatus === "triggered" && (
                        <div className="absolute top-2 right-2 flex items-center gap-1">
                          <div className="w-3 h-3 rounded-full bg-[#cc0000] animate-ping absolute"></div>
                          <div className="w-3 h-3 rounded-full bg-[#cc0000] relative"></div>
                        </div>
                      )}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-4 min-w-0 flex-1">
                          <div className="w-12 h-12 rounded-xl neu-raised flex items-center justify-center flex-shrink-0">
                            {project.alarmStatus === "triggered" ? (
                              <AlertTriangle className="w-6 h-6 text-[#cc0000] animate-bounce-subtle" />
                            ) : (
                              <Container className="w-6 h-6 text-[#6c7293]" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h3
                              className={`text-lg font-semibold group-hover:text-[#cc0000] transition-colors truncate ${
                                project.alarmStatus === "triggered"
                                  ? "text-[#cc0000]"
                                  : "text-[#3d4468]"
                              }`}
                            >
                              {project.name}
                            </h3>
                            <div className="flex flex-wrap items-center gap-2 sm:gap-4 mt-1">
                              <span className="flex items-center gap-1 text-sm text-[#6c7293]">
                                <Droplet className="w-4 h-4 text-[#9499b7] flex-shrink-0" />
                                <span className="truncate">
                                  {project.devices} devices
                                </span>
                              </span>
                              <span className="flex items-center gap-1 text-sm text-[#6c7293]">
                                <Cylinder className="w-4 h-4 text-[#9499b7] flex-shrink-0" />
                                <span className="truncate">
                                  {project.dataUsage}
                                </span>
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0 flex-wrap sm:flex-nowrap">
                          {project.alarmStatus === "triggered" && (
                            <span className="flex items-center gap-1 px-3 py-1.5 rounded-lg neu-badge text-[#cc0000] text-sm font-bold flex-shrink-0">
                              <AlertTriangle className="w-4 h-4 animate-pulse" />
                              <span className="hidden sm:inline">
                                Alarm Triggered
                              </span>
                              <span className="sm:hidden">Alarm</span>
                            </span>
                          )}
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <button
                              disabled={isDisabled}
                              onClick={e => {
                                e.preventDefault();
                                toast.info("Project settings coming soon");
                              }}
                              className={`p-2 rounded-xl neu-raised transition-all ${
                                isDisabled
                                  ? "text-[#3d4468]/30 cursor-not-allowed"
                                  : "text-[#9499b7] hover:text-[#cc0000]"
                              }`}
                            >
                              <Settings className="w-5 h-5" />
                            </button>
                            <button
                              type="button"
                              disabled={isDisabled}
                              className={`p-2 rounded-xl neu-raised transition-all ${
                                isDisabled
                                  ? "text-[#3d4468]/30 cursor-not-allowed"
                                  : "text-[#9499b7] hover:text-[#cc0000]"
                              }`}
                            >
                              <ExternalLink className="w-5 h-5" />
                            </button>
                          </div>
                          <ChevronRight className="w-6 h-6 text-[#9499b7] group-hover:text-[#cc0000] transition-colors flex-shrink-0" />
                        </div>
                      </div>
                    </div>
                  </OceanWaveCard>
                );

                if (isDisabled) {
                  return (
                    <div
                      key={project.id}
                      aria-disabled="true"
                      title="No devices in this project"
                    >
                      {card}
                    </div>
                  );
                }

                return (
                  <Link key={project.id} href={`/project/${project.id}`}>
                    {card}
                  </Link>
                );
              })()
            )}
          </AnimatedList>
        )}

        {/* Empty State */}
        {projects.length === 0 && (
          <div className="neu-card p-12 text-center">
            <div className="relative z-10">
              <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-[#edf0f4] flex items-center justify-center">
                <Container className="w-8 h-8 text-[#9499b7]" />
              </div>
              <h3 className="text-xl font-semibold text-[#3d4468] mb-2">
                No Projects Yet
              </h3>
              <p className="text-[#9499b7] mb-6">
                Create your first project to start monitoring your devices
              </p>
              <button
                onClick={() => setShowCreateForm(true)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl neu-btn neu-accent-teal text-[#FFFDF7] font-medium transition-all"
              >
                <Plus className="w-5 h-5" />
                Create Your First Project
              </button>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
