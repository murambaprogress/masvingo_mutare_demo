/**
 * AdminSettings Page - Light Sky Blue Theme
 * Features: System settings and configuration
 */

import AdminLayout from "@/components/AdminLayout";
import { Settings } from "lucide-react";

export default function AdminSettings() {
  return (
    <AdminLayout title="System Settings">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-xl neu-raised bg-gradient-to-br from-[#3d4468] to-[#6c7293] flex items-center justify-center flex-shrink-0">
            <Settings className="w-7 h-7 text-[#FFFDF7]" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold text-[#3d4468] truncate">System Settings</h1>
            <p className="text-[#6c7293] truncate">Configure system-wide settings</p>
          </div>
        </div>
        <div className="p-6 rounded-2xl neu-card">
          <p className="text-[#3d4468] font-medium">No editable system settings are available in the dashboard yet.</p>
          <p className="text-[#6c7293] mt-2">
            System configuration is currently managed on the server. This page will be enabled once the backend settings APIs are ready.
          </p>
        </div>
      </div>
    </AdminLayout>
  );
}
