/**
 * AdminProjects Page - Light Sky Blue Theme
 * Features: Project management across all users
 */

import AdminLayout from "@/components/AdminLayout";
import { useState, useEffect } from "react";
import { Search, Eye, Edit2, Trash2, Container, Gauge, Waves, Cylinder, CloudRain, Download, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { AnimatedList } from "@/components/ui/animated-list";
import * as api from "@/lib/api";

interface Project {
  id: number;
  name: string;
  owner: string;
  devices: number;
  members: number;
  dataUsage: string;
  alarmsTriggered: number;
  status: string;
  createdAt: string;
}

export default function AdminProjects() {
  const [searchTerm, setSearchTerm] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchProjects = async () => {
    try {
      setIsLoading(true);
      const stats = await api.getAdminDashboardStats();
      
      // Create project based on real data from the Masvingo City Council user
      setProjects([
        {
          id: 1,
          name: "Masvingo City Council",
          owner: "Masvingo City Council",
          devices: stats.total_devices,
          members: stats.total_users - 1, // Exclude admin
          dataUsage: "12.5 MB",
          alarmsTriggered: stats.active_alarms,
          status: "active",
          createdAt: "2026-01-17",
        },
      ]);
    } catch (error: any) {
      toast.error("Failed to load project data");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  const filteredProjects = projects.filter(
    (project) =>
      project.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      project.owner.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <AdminLayout title="Project Management">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
              <div className="w-14 h-14 rounded-xl neu-raised bg-gradient-to-br from-[#3d4468] to-[#6c7293] flex items-center justify-center flex-shrink-0">
              <Container className="w-7 h-7 text-[#FFFDF7]" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-bold text-[#3d4468] truncate">Project Management</h1>
              <p className="text-[#6c7293] truncate">View all projects across users</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={fetchProjects}
              disabled={isLoading}
              className="p-2 rounded-lg neu-btn text-[#9499b7] hover:text-[#cc0000] transition-all"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <div className="px-4 py-2 rounded-xl neu-badge flex-shrink-0">
              <span className="text-[#6c7293] font-medium">{projects.length} Total Projects</span>
            </div>
          </div>
        </div>

        {/* Search */}
        <div className="flex gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#9499b7]/70" />
            <input
              type="text"
              placeholder="Search projects by name or owner..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-12 pr-4 py-3 rounded-xl neu-input text-[#3d4468] placeholder-gray-400 transition-all outline-none"
            />
          </div>
          <button className="flex items-center gap-2 px-4 py-3 rounded-xl neu-btn text-[#6c7293] transition-all">
            <Download className="w-4 h-4" />
            Export
          </button>
        </div>

        {/* Projects Table */}
        <div className="rounded-2xl neu-card overflow-hidden">
          {isLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-8 h-8 animate-spin text-[#cc0000]" />
            </div>
          ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-[#e0e5ec]/50">
                  <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Project
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Owner
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Devices
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Members
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Data Usage
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Alarms
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-4 text-right text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="">
                <AnimatedList delay={200} asFragment>
                {filteredProjects.map((project) => (
                  <tr key={project.id} className="hover:bg-[#e0e5ec]/50 transition-all">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-[#edf0f4] border border-[#bec3cf] flex items-center justify-center flex-shrink-0">
                          <Container className="w-5 h-5 text-[#6c7293]" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[#3d4468] font-medium truncate">{project.name}</p>
                          <p className="text-[#9499b7] text-sm truncate">Created {project.createdAt}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-[#6c7293] truncate">{project.owner}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 text-[#6c7293]">
                        <Gauge className="w-4 h-4 text-cyan-500" />
                        {project.devices}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 text-[#6c7293]">
                        <Waves className="w-4 h-4 text-violet-500" />
                        {project.members}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 text-[#6c7293]">
                        <Cylinder className="w-4 h-4 text-amber-500" />
                        {project.dataUsage}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      {project.alarmsTriggered > 0 ? (
                        <span className="flex items-center gap-1.5 px-2 py-1 rounded-lg neu-badge text-[#cc0000] text-xs font-medium w-fit">
                          <CloudRain className="w-3 h-3" />
                          {project.alarmsTriggered} triggered
                        </span>
                      ) : (
                        <span className="px-2 py-1 rounded-lg neu-badge text-[#6c7293] text-xs font-medium">
                          None
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-2 py-1 rounded-lg text-xs font-medium neu-badge text-[#6c7293]`}
                      >
                        {project.status}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => toast.info("View project details")}
                          className="p-2 rounded-lg neu-raised text-[#9499b7] hover:text-[#6c7293] transition-all"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => toast.info("Edit project")}
                          className="p-2 rounded-lg neu-raised text-[#9499b7] hover:text-[#6c7293] transition-all"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => toast.error("Delete project")}
                          className="p-2 rounded-lg neu-raised text-[#9499b7] hover:text-[#cc0000] transition-all"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                </AnimatedList>
              </tbody>
            </table>
          </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
