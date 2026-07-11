/**
 * AdminUsers Page - Light Sky Blue Theme
 * Features: User management with real API integration, add user, reset password
 */

import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import AdminLayout from "@/components/AdminLayout";
import {
  Waves,
  Search,
  Plus,
  Edit2,
  Trash2,
  Eye,
  Mail,
  UserCheck,
  UserX,
  TrendingUp,
  Building,
  Calendar,
  Download,
  Users,
  Key,
  Loader2,
  X,
  Copy,
  Check,
  Shield,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { AnimatedList } from "@/components/ui/animated-list";
import { PieChartComponent, AreaStreamChart, SemiCircleDonut } from "@/components/charts";
import { OceanWave } from "@/components/ui/ocean-wave";
import * as api from "@/lib/api";

// Modal component
function Modal({ isOpen, onClose, children, title }: { isOpen: boolean; onClose: () => void; children: React.ReactNode; title: string }) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl  max-w-md w-full p-6 neu-card" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-bold text-[#3d4468]">{title}</h3>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-[#edf0f4] transition-colors">
            <X className="w-5 h-5 text-[#9499b7]" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Chart data
const planDistribution = [
  { name: "Free", value: 89, color: "#94A3B8" }, // Slate-400
  { name: "Basic", value: 42, color: "#0EA5E9" }, // Sky-500
  { name: "Pro", value: 18, color: "#8B5CF6" }, // Violet-500
  { name: "Enterprise", value: 7, color: "#10B981" }, // Emerald-500
];

const userGrowthData = [
  { name: "Jul", users: 120, active: 98 },
  { name: "Aug", users: 128, active: 105 },
  { name: "Sep", users: 135, active: 112 },
  { name: "Oct", users: 142, active: 118 },
  { name: "Nov", users: 150, active: 125 },
  { name: "Dec", users: 156, active: 132 },
];

const userGrowthSeries = [
  { key: "users", color: "#0EA5E9", name: "Total Users" },
  { key: "active", color: "#10B981", name: "Active Users" },
];

export default function AdminUsers() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, user } = useAuth();
  const [searchTerm, setSearchTerm] = useState("");
  const [users, setUsers] = useState<api.AdminUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [userToDelete, setUserToDelete] = useState<{ id: number; username: string } | null>(null);
  const [tempPassword, setTempPassword] = useState("");
  const [copiedPassword, setCopiedPassword] = useState(false);
  
  // Add user form state
  const [newUser, setNewUser] = useState({
    username: "",
    email: "",
    password: "",
    first_name: "",
    last_name: "",
    is_staff: false,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Fetch users from API
  const fetchUsers = async () => {
    try {
      setIsLoading(true);
      const response = await api.adminListUsers();
      setUsers(response.users);
    } catch (error: any) {
      const message = error?.data?.detail || error?.message || "Failed to load users";
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated || !user?.isAdmin) {
      setLocation("/");
      return;
    }
    fetchUsers();
  }, [isAuthenticated, user, setLocation]);

  if (!isAuthenticated || !user?.isAdmin) {
    return null;
  }
  
  // Handle add user
  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUser.username || !newUser.email || !newUser.password) {
      toast.error("Please fill in all required fields");
      return;
    }
    
    setIsSubmitting(true);
    try {
      const response = await api.adminCreateUser(newUser);
      setUsers([...users, response.user]);
      setTempPassword(response.temporary_password);
      setShowAddModal(false);
      setShowPasswordModal(true);
      setNewUser({ username: "", email: "", password: "", first_name: "", last_name: "", is_staff: false });
      toast.success(`User ${response.user.username} created successfully`);
    } catch (error: any) {
      const message = error?.data?.detail || error?.data?.error || error?.message || "Failed to create user";
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };
  
  // Handle reset password
  const handleResetPassword = async (userId: number) => {
    try {
      const response = await api.adminResetPassword(userId);
      setTempPassword(response.temporary_password);
      setShowPasswordModal(true);
      // Update user in list to show must_change_password
      setUsers(users.map(u => u.id === userId ? { ...u, must_change_password: true } : u));
      toast.success("Password reset successfully");
    } catch (error: any) {
      const message = error?.data?.detail || error?.data?.error || error?.message || "Failed to reset password";
      toast.error(message);
    }
  };
  
  // Handle toggle active status
  const handleToggleActive = async (userId: number, currentStatus: boolean) => {
    try {
      const response = await api.adminUpdateUser(userId, { is_active: !currentStatus });
      setUsers(users.map(u => u.id === userId ? response.user : u));
      toast.success(response.user.is_active ? "User activated" : "User deactivated");
    } catch (error: any) {
      const message = error?.data?.detail || error?.data?.error || error?.message || "Failed to update user";
      toast.error(message);
    }
  };
  
  // Handle delete user
  const handleDeleteUser = async (userId: number, username: string) => {
    setUserToDelete({ id: userId, username });
    setShowDeleteModal(true);
  };
  
  const confirmDeleteUser = async () => {
    if (!userToDelete) return;
    
    try {
      await api.adminDeleteUser(userToDelete.id);
      setUsers(users.filter(u => u.id !== userToDelete.id));
      toast.success("User deleted successfully");
      setShowDeleteModal(false);
      setUserToDelete(null);
    } catch (error: any) {
      const message = error?.data?.detail || error?.data?.error || error?.message || "Failed to delete user";
      toast.error(message);
    }
  };
  
  // Copy password to clipboard
  const handleCopyPassword = async () => {
    try {
      await navigator.clipboard.writeText(tempPassword);
      setCopiedPassword(true);
      setTimeout(() => setCopiedPassword(false), 2000);
      toast.success("Password copied to clipboard");
    } catch {
      toast.error("Failed to copy password");
    }
  };

  const filteredUsers = users.filter(
    (u) =>
      u.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.first_name + " " + u.last_name).toLowerCase().includes(searchTerm.toLowerCase())
  );

  const activeUsers = users.filter((u) => u.is_active).length;
  const adminUsers = users.filter((u) => u.is_staff).length;

  const stats = [
    { label: "Total Members", value: users.length.toString(), change: "+0", icon: Users, gradient: "from-[#6c7293] to-[#9499b7]", decoration: Users },
    { label: "Admins", value: adminUsers.toString(), change: "+0", icon: Shield, gradient: "from-[#F59E0B] to-[#EA580C]", decoration: Shield },
    { label: "Active", value: activeUsers.toString(), change: "+0", icon: TrendingUp, gradient: "from-[#10B981] to-[#059669]", decoration: TrendingUp },
  ];

  return (
    <AdminLayout title="User Management">
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex items-center justify-between">
          <p className="text-[#6c7293] text-sm">Manage your organization members</p>
          <button 
            onClick={fetchUsers}
            disabled={isLoading}
            className="p-2 rounded-lg neu-btn text-[#9499b7] hover:text-[#cc0000] transition-all"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Stats Cards */}
        <AnimatedList className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-fade-in-up" delay={200}>
          {stats.map((stat, index) => (
            <div key={index} className={`bg-gradient-to-br ${stat.gradient} rounded-2xl p-5 relative overflow-hidden group hover:scale-[1.02] transition-transform  animate-fade-in-up`} style={{ animationDelay: `${index * 100}ms` }}>
              <stat.decoration className="w-16 h-16 text-[#FFFDF7]/10 absolute -right-2 -top-2 rotate-12 pointer-events-none" />
              <OceanWave variant="light" />
              <div className="relative z-10">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-sm flex-shrink-0">
                    <stat.icon className="w-5 h-5 text-[#FFFDF7]" />
                  </div>
                  <span className={`text-xs font-semibold px-2.5 py-1 rounded-full flex-shrink-0 ${stat.change.startsWith('+') ? 'bg-emerald-500/30 text-[#FFFDF7]' : 'bg-rose-500/30 text-[#FFFDF7]'
                    }`}>
                    {stat.change}
                  </span>
                </div>
                <p className="text-3xl font-bold text-[#FFFDF7] mb-1 truncate">{stat.value}</p>
                <p className="text-[#FFFDF7]/80 text-sm font-medium truncate">{stat.label}</p>
              </div>
            </div>
          ))}
        </AnimatedList>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#9499b7]/70" />
          <input
            type="text"
            placeholder="Search members by name or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-3 rounded-xl neu-input text-[#3d4468] placeholder-gray-400 transition-all outline-none"
          />
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3">
            <button className="flex items-center gap-2 px-4 py-2 rounded-xl neu-btn text-[#6c7293] transition-all">
              <Download className="w-4 h-4" />
              Export
            </button>
            <button
              onClick={() => setShowAddModal(true)}
              className="px-4 py-2 rounded-xl neu-btn neu-accent-teal text-[#FFFDF7] transition-all flex items-center gap-2 font-medium"
            >
              <Plus className="w-5 h-5" />
              Add User
            </button>
        </div>

        {/* Users Table */}
        <div className="overflow-hidden rounded-2xl neu-card">
          {isLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-8 h-8 animate-spin text-[#cc0000]" />
            </div>
          ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-[#e0e5ec]/50">
                <tr>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    User
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Role
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    MFA
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Last Login
                  </th>
                  <th className="px-6 py-4 text-right text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="">
                <AnimatedList delay={200} asFragment>
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-[#e0e5ec]/50 transition-all">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full neu-raised flex items-center justify-center text-[#cc0000] font-bold flex-shrink-0">
                          {(u.first_name || u.username).charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[#3d4468] font-medium truncate">
                            {u.first_name && u.last_name ? `${u.first_name} ${u.last_name}` : u.username}
                          </p>
                          <p className="text-[#9499b7] text-sm truncate">{u.email}</p>
                          {u.must_change_password && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full neu-badge text-[#9499b7] text-xs mt-1">
                              <Key className="w-3 h-3" />
                              Must change password
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium neu-badge ${
                        u.is_staff
                          ? "text-[#6c7293]"
                          : "text-[#6c7293]"
                      }`}>
                        {u.is_staff ? "Admin" : "User"}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium neu-badge w-fit ${
                          u.is_active
                            ? "text-[#6c7293]"
                            : "text-[#9499b7]"
                        }`}
                      >
                        {u.is_active ? (
                          <UserCheck className="w-3 h-3" />
                        ) : (
                          <UserX className="w-3 h-3" />
                        )}
                        {u.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium neu-badge ${
                        u.mfa_enabled
                          ? "text-[#6c7293]"
                          : "text-[#9499b7]"
                      }`}>
                        {u.mfa_enabled ? "Enabled" : "Disabled"}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-[#9499b7] text-sm">
                      {u.last_login 
                        ? new Date(u.last_login).toLocaleDateString() 
                        : "Never"}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleResetPassword(u.id)}
                          title="Reset Password"
                          className="p-2 rounded-lg neu-raised text-[#9499b7]/70 hover:text-amber-500 transition-all"
                        >
                          <Key className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleToggleActive(u.id, u.is_active)}
                          title={u.is_staff ? "Cannot deactivate admin users" : (u.is_active ? "Deactivate User" : "Activate User")}
                          disabled={u.is_staff}
                          className={`p-2 rounded-lg neu-raised transition-all ${
                            u.is_staff
                              ? "text-gray-300 cursor-not-allowed"
                              : u.is_active 
                                ? "text-[#9499b7]/70 hover:text-amber-500" 
                                : "text-[#9499b7]/70 hover:text-emerald-500"
                          }`}
                        >
                          {u.is_active ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                        </button>
                        {!u.is_staff && (
                          <button
                            onClick={() => handleDeleteUser(u.id, u.username)}
                            title="Delete User"
                            className="p-2 rounded-lg neu-raised text-[#9499b7]/70 hover:text-red-500 transition-all"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                </AnimatedList>
                {filteredUsers.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-[#9499b7]">
                      {searchTerm ? "No users match your search" : "No users found"}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          )}
        </div>

        {/* Pagination */}
        <div className="flex justify-between items-center text-sm">
          <span className="text-[#9499b7]">
            Showing {filteredUsers.length} of {users.length} users
          </span>
        </div>
      </div>
      
      {/* Add User Modal */}
      <Modal isOpen={showAddModal} onClose={() => setShowAddModal(false)} title="Add New User">
        <form onSubmit={handleAddUser} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#6c7293] mb-1">Username *</label>
            <input
              type="text"
              value={newUser.username}
              onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl neu-input text-[#3d4468] placeholder-gray-400"
              placeholder="Enter username"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#6c7293] mb-1">Email *</label>
            <input
              type="email"
              value={newUser.email}
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl neu-input text-[#3d4468] placeholder-gray-400"
              placeholder="Enter email address"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-[#6c7293] mb-1">First Name</label>
              <input
                type="text"
                value={newUser.first_name}
                onChange={(e) => setNewUser({ ...newUser, first_name: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl neu-input text-[#3d4468] placeholder-gray-400"
                placeholder="First name"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#6c7293] mb-1">Last Name</label>
              <input
                type="text"
                value={newUser.last_name}
                onChange={(e) => setNewUser({ ...newUser, last_name: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl neu-input text-[#3d4468] placeholder-gray-400"
                placeholder="Last name"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#6c7293] mb-1">Temporary Password *</label>
            <input
              type="password"
              value={newUser.password}
              onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl neu-input text-[#3d4468] placeholder-gray-400"
              placeholder="Enter temporary password (min 8 characters)"
              required
              minLength={8}
            />
            <p className="text-xs text-[#9499b7] mt-1">User will be required to change this on first login</p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="is_staff"
              checked={newUser.is_staff}
              onChange={(e) => setNewUser({ ...newUser, is_staff: e.target.checked })}
              className="w-4 h-4 rounded text-[#cc0000] focus:ring-[#cc0000]"
            />
            <label htmlFor="is_staff" className="text-sm text-[#6c7293]">Make this user an admin</label>
          </div>
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              className="flex-1 py-2.5 rounded-xl neu-btn text-[#6c7293] font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 py-2.5 rounded-xl neu-accent-blue text-[#FFFDF7] font-medium flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  Create User
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>
      
      {/* Password Display Modal */}
      <Modal 
        isOpen={showPasswordModal} 
        onClose={() => { setShowPasswordModal(false); setTempPassword(""); setCopiedPassword(false); }} 
        title="Temporary Password"
      >
        <div className="space-y-4">
          <div className="neu-flat rounded-xl p-4">
            <div className="flex items-start gap-3">
              <Key className="w-5 h-5 text-[#6c7293] flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm text-amber-800 font-medium">Important</p>
                <p className="text-sm text-amber-700 mt-1">
                  Share this password with the user securely. They will be required to change it on first login.
                </p>
              </div>
            </div>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-[#6c7293] mb-2">Temporary Password</label>
            <div className="flex gap-2">
              <div className="flex-1 px-4 py-3 rounded-xl neu-pressed font-mono text-lg text-[#3d4468]">
                {tempPassword}
              </div>
              <button
                onClick={handleCopyPassword}
                className={`px-4 py-3 rounded-xl transition-all flex items-center gap-2 ${
                  copiedPassword
                    ? "neu-pressed text-[#6c7293]"
                    : "neu-btn text-[#6c7293] hover:text-[#cc0000]"
                }`}
              >
                {copiedPassword ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
              </button>
            </div>
          </div>
          
          <button
            onClick={() => { setShowPasswordModal(false); setTempPassword(""); setCopiedPassword(false); }}
            className="w-full py-2.5 rounded-xl neu-accent-blue text-[#FFFDF7] font-medium"
          >
            Done
          </button>
        </div>
      </Modal>
      
      {/* Delete Confirmation Modal */}
      <Modal 
        isOpen={showDeleteModal} 
        onClose={() => { setShowDeleteModal(false); setUserToDelete(null); }} 
        title="Delete User"
      >
        <div className="space-y-4">
          <div className="neu-flat rounded-xl p-4">
            <div className="flex items-start gap-3">
              <Trash2 className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm text-red-800 font-medium">Warning</p>
                <p className="text-sm text-red-700 mt-1">
                  This action cannot be undone. All data associated with this user will be permanently deleted.
                </p>
              </div>
            </div>
          </div>
          
          <p className="text-[#6c7293]">
            Are you sure you want to delete user <span className="font-semibold text-[#3d4468]">"{userToDelete?.username}"</span>?
          </p>
          
          <div className="flex gap-3">
            <button
              onClick={() => { setShowDeleteModal(false); setUserToDelete(null); }}
              className="flex-1 py-2.5 rounded-xl neu-btn text-[#6c7293] font-medium"
            >
              Cancel
            </button>
            <button
              onClick={confirmDeleteUser}
              className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-[#FFFDF7] font-medium flex items-center justify-center gap-2 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Delete User
            </button>
          </div>
        </div>
      </Modal>
    </AdminLayout>
  );
}
