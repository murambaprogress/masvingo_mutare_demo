/**
 * AccountSettings Page - Light Sky Blue Theme
 * Features: Semi-circle donut for plan usage, data usage gauge
 */

import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import * as api from "@/lib/api";
import Layout from "@/components/Layout";
import {
  ChevronDown,
  ChevronRight,
  User,
  Lock,
  Package,
  Building,
  Mail,
  Phone,
  MapPin,
  Globe,
  TrendingUp,
  Calendar,
  CheckCircle,
  Eye,
  EyeOff,
  Save,
  DollarSign,
  Monitor,
  ShieldOff,
} from "lucide-react";
import { toast } from "sonner";
import { SemiCircleDonut, AngularGauge } from "@/components/charts";
import { AnimatedList } from "@/components/ui/animated-list";

export default function AccountSettings() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, isViewer, setUser } = useAuth();
  const [expandedSections, setExpandedSections] = useState<string[]>(["contact", "plan"]);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(true);

  // Form states
  const [contactInfo, setContactInfo] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    organization: "",
    address: "",
    city: "",
    state: "",
    country: "",
    postalCode: "",
  });

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deviceSessions, setDeviceSessions] = useState<api.DeviceSessionsResponse | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      setLocation("/");
      return;
    }

    const loadUserData = async () => {
      try {
        const userData = await api.getMe();
        setContactInfo({
          firstName: userData.first_name || "",
          lastName: userData.last_name || "",
          email: userData.email || "",
          phone: (userData as any).contact || "",
          organization: (userData as any).entity_name || "",
          address: (userData as any).address || "",
          city: (userData as any).location || "",
          state: "",
          country: "Zimbabwe",
          postalCode: "",
        });
      } catch (error) {
        console.error("Failed to load user data:", error);
        toast.error("Failed to load user data");
      } finally {
        setLoading(false);
      }
    };

    loadUserData();

    if (isViewer) {
      api.getDeviceSessions().then(setDeviceSessions).catch(console.error);
    }
  }, [isAuthenticated, isViewer, setLocation]);

  if (!isAuthenticated) {
    return null;
  }

  if (loading) {
    return (
      <Layout title="Account Settings" breadcrumb="Home / Account Settings">
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-ocean-blue"></div>
        </div>
      </Layout>
    );
  }

  const toggleSection = (section: string) => {
    setExpandedSections((prev) =>
      prev.includes(section) ? prev.filter((s) => s !== section) : [...prev, section]
    );
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await api.updateMe({
        first_name: contactInfo.firstName,
        last_name: contactInfo.lastName,
        email: contactInfo.email,
        entity_name: contactInfo.organization,
      } as any);
      // Re-fetch user and update AuthContext so the sidebar reflects changes instantly
      const updatedUser = await api.getMe();
      const mapped = {
        id: updatedUser.id,
        username: updatedUser.username,
        email: updatedUser.email,
        firstName: updatedUser.first_name || '',
        lastName: updatedUser.last_name || '',
        organization: (updatedUser as any).entity_name || '',
        isAdmin: (updatedUser as any).is_admin || false,
        isViewer: (updatedUser as any).is_viewer || false,
        entityName: (updatedUser as any).entity_name,
        contact: (updatedUser as any).contact,
        location: (updatedUser as any).location,
        representative: (updatedUser as any).representative,
        address: (updatedUser as any).address,
        project: (updatedUser as any).project,
      };
      setUser(mapped);
      localStorage.setItem("chirongo_user", JSON.stringify(mapped));
      toast.success("Contact information updated successfully!");
    } catch (error: any) {
      toast.error(error?.data?.detail || "Failed to update contact information");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error("New passwords do not match");
      return;
    }
    if (!passwordForm.currentPassword || !passwordForm.newPassword) {
      toast.error("Please fill in all password fields");
      return;
    }
    setIsSubmitting(true);
    try {
      await api.changePassword(passwordForm.currentPassword, passwordForm.newPassword);
      toast.success("Password updated successfully!");
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch (error: any) {
      toast.error(error?.data?.detail || "Failed to update password");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Layout title="Account Settings" breadcrumb="Home / Account Settings">
      <div className="space-y-6">
        <AnimatedList className="space-y-6" delay={200}>

          {/* Viewer: Active Device Sessions panel */}
          {isViewer && deviceSessions && (
            <div className="rounded-2xl neu-card overflow-hidden">
              <div className="p-5 flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#edf0f4] border border-[#bec3cf] flex items-center justify-center">
                  <Monitor className="w-4 h-4 text-ocean-blue" />
                </div>
                <div className="flex-1">
                  <span className="font-semibold text-ocean-deep">Active Devices</span>
                  <p className="text-xs text-[#9499b7] mt-0.5">
                    {deviceSessions.count} / {deviceSessions.max} device slots used — oldest device is removed when the limit is reached
                  </p>
                </div>
                <span className={`text-sm font-bold px-3 py-1 rounded-full ${deviceSessions.count >= deviceSessions.max ? 'bg-rose-100 text-rose-600' : 'bg-emerald-100 text-emerald-600'}`}>
                  {deviceSessions.count}/{deviceSessions.max}
                </span>
              </div>
              {deviceSessions.sessions.length > 0 && (
                <div className="px-5 pb-5 space-y-2">
                  {deviceSessions.sessions.map((s) => (
                    <div key={s.id} className={`flex items-center gap-3 p-3 rounded-xl ${s.is_current ? 'neu-pressed' : 'bg-[#edf0f4]/50'}`}>
                      <Monitor className={`w-4 h-4 flex-shrink-0 ${s.is_current ? 'text-ocean-blue' : 'text-[#9499b7]'}`} />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-ocean-deep truncate">{s.device_info || 'Unknown device'}</p>
                        <p className="text-xs text-[#9499b7]">
                          {s.ip_address && <span className="mr-2">{s.ip_address}</span>}
                          Last active: {new Date(s.last_active).toLocaleString()}
                        </p>
                      </div>
                      {s.is_current && <span className="text-xs font-medium text-ocean-blue flex-shrink-0">This device</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Contact Information */}
          <div className="rounded-2xl neu-card overflow-hidden">
            <button
              onClick={() => toggleSection("contact")}
              className="w-full p-5 flex items-center gap-3 hover:bg-[#e0e5ec]/50 transition-colors"
            >
              {expandedSections.includes("contact") ? (
                <ChevronDown className="w-5 h-5 text-[#9499b7]/70" />
              ) : (
                <ChevronRight className="w-5 h-5 text-[#9499b7]/70" />
              )}
              <div className="w-8 h-8 rounded-lg bg-[#edf0f4] border border-[#bec3cf] flex items-center justify-center">
                <User className="w-4 h-4 text-[#6c7293]" />
              </div>
              <span className="font-semibold text-ocean-deep">Contact Information</span>
              {isViewer && (
                <span className="ml-auto text-xs text-[#9499b7] flex items-center gap-1">
                  <ShieldOff className="w-3 h-3" /> Read only
                </span>
              )}
            </button>
            {expandedSections.includes("contact") && (
              <form onSubmit={isViewer ? (e) => e.preventDefault() : handleContactSubmit} className="px-5 pb-5">
                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <label className="flex items-center gap-2 text-[#6c7293] text-sm font-medium mb-2">
                      <User className="w-4 h-4 text-ocean-blue" />
                      First Name
                    </label>
                    <input
                      type="text"
                      value={contactInfo.firstName}
                      readOnly={isViewer}
                      onChange={isViewer ? undefined : (e) => setContactInfo({ ...contactInfo, firstName: e.target.value })}
                      className={`w-full px-4 py-3 rounded-xl neu-input text-ocean-deep transition-all outline-none ${isViewer ? 'opacity-70 cursor-default' : ''}`}
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-2 text-[#6c7293] text-sm font-medium mb-2">
                      <User className="w-4 h-4 text-ocean-blue" />
                      Last Name
                    </label>
                    <input
                      type="text"
                      value={contactInfo.lastName}
                      readOnly={isViewer}
                      onChange={isViewer ? undefined : (e) => setContactInfo({ ...contactInfo, lastName: e.target.value })}
                      className={`w-full px-4 py-3 rounded-xl neu-input text-ocean-deep transition-all outline-none ${isViewer ? 'opacity-70 cursor-default' : ''}`}
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-2 text-[#6c7293] text-sm font-medium mb-2">
                      <Mail className="w-4 h-4 text-[#6c7293]" />
                      Email
                    </label>
                    <input
                      type="email"
                      value={contactInfo.email}
                      readOnly={isViewer}
                      onChange={isViewer ? undefined : (e) => setContactInfo({ ...contactInfo, email: e.target.value })}
                      className={`w-full px-4 py-3 rounded-xl neu-input text-ocean-deep transition-all outline-none ${isViewer ? 'opacity-70 cursor-default' : ''}`}
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-2 text-[#6c7293] text-sm font-medium mb-2">
                      <Phone className="w-4 h-4 text-[#6c7293]" />
                      Phone
                    </label>
                    <input
                      type="tel"
                      value={contactInfo.phone}
                      readOnly={isViewer}
                      onChange={isViewer ? undefined : (e) => setContactInfo({ ...contactInfo, phone: e.target.value })}
                      className={`w-full px-4 py-3 rounded-xl neu-input text-ocean-deep transition-all outline-none ${isViewer ? 'opacity-70 cursor-default' : ''}`}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="flex items-center gap-2 text-[#6c7293] text-sm font-medium mb-2">
                      <Building className="w-4 h-4 text-[#6c7293]" />
                      Organization
                    </label>
                    <input
                      type="text"
                      value={contactInfo.organization}
                      readOnly={isViewer}
                      onChange={isViewer ? undefined : (e) => setContactInfo({ ...contactInfo, organization: e.target.value })}
                      className={`w-full px-4 py-3 rounded-xl neu-input text-ocean-deep transition-all outline-none ${isViewer ? 'opacity-70 cursor-default' : ''}`}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="flex items-center gap-2 text-[#6c7293] text-sm font-medium mb-2">
                      <MapPin className="w-4 h-4 text-[#6c7293]" />
                      Address
                    </label>
                    <input
                      type="text"
                      value={contactInfo.address}
                      readOnly={isViewer}
                      onChange={isViewer ? undefined : (e) => setContactInfo({ ...contactInfo, address: e.target.value })}
                      className={`w-full px-4 py-3 rounded-xl neu-input text-ocean-deep transition-all outline-none ${isViewer ? 'opacity-70 cursor-default' : ''}`}
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-2 text-[#6c7293] text-sm font-medium mb-2">
                      <MapPin className="w-4 h-4 text-[#6c7293]" />
                      City
                    </label>
                    <input
                      type="text"
                      value={contactInfo.city}
                      readOnly={isViewer}
                      onChange={isViewer ? undefined : (e) => setContactInfo({ ...contactInfo, city: e.target.value })}
                      className={`w-full px-4 py-3 rounded-xl neu-input text-ocean-deep transition-all outline-none ${isViewer ? 'opacity-70 cursor-default' : ''}`}
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-2 text-[#6c7293] text-sm font-medium mb-2">
                      <Globe className="w-4 h-4 text-[#6c7293]" />
                      Country
                    </label>
                    <select
                      value={contactInfo.country}
                      disabled={isViewer}
                      onChange={isViewer ? undefined : (e) => setContactInfo({ ...contactInfo, country: e.target.value })}
                      className={`w-full px-4 py-3 rounded-xl neu-input text-ocean-deep transition-all outline-none ${isViewer ? 'opacity-70 cursor-default' : ''}`}
                    >
                      <option value="Zimbabwe">Zimbabwe</option>
                      <option value="South Africa">South Africa</option>
                      <option value="Botswana">Botswana</option>
                      <option value="Zambia">Zambia</option>
                    </select>
                  </div>
                </div>
                {!isViewer && (
                  <button type="submit" disabled={isSubmitting} className="mt-6 flex items-center gap-2 px-6 py-3 rounded-xl neu-btn neu-accent-teal text-[#FFFDF7] font-medium transition-all disabled:opacity-50">
                    <Save className="w-5 h-5" />
                    Save Changes
                  </button>
                )}
              </form>
            )}
          </div>

          {/* Current Plan */}
          <div className="rounded-2xl neu-card overflow-hidden opacity-50 cursor-not-allowed">
            <div className="w-full p-5 flex items-center gap-3">
              <ChevronRight className="w-5 h-5 text-[#9499b7]/70" />
              <div className="w-8 h-8 rounded-lg neu-raised flex items-center justify-center">
                <Package className="w-4 h-4 text-[#6c7293]" />
              </div>
              <span className="font-semibold text-[#6c7293]">Current Plan (Coming Soon)</span>
            </div>
            {false && expandedSections.includes("plan") && (
              <div className="px-5 pb-5">
                <div className="grid md:grid-cols-3 gap-4 mb-6">
                  <div className="p-4 rounded-xl neu-card-sm">
                    <div className="flex items-center gap-2 text-[#9499b7] text-sm mb-1">
                      <Package className="w-4 h-4" />
                      Plan
                    </div>
                    <p className="text-xl font-bold text-ocean-deep">PLAN 3</p>
                    <p className="text-ocean-blue font-medium">1 GB Storage</p>
                  </div>
                  <div className="p-4 rounded-xl neu-card-sm">
                    <div className="flex items-center gap-2 text-[#9499b7] text-sm mb-1">
                      <DollarSign className="w-4 h-4" />
                      Price
                    </div>
                    <p className="text-xl font-bold text-ocean-deep">$37</p>
                    <p className="text-[#6c7293] font-medium">per year</p>
                  </div>
                  <div className="p-4 rounded-xl neu-card-sm">
                    <div className="flex items-center gap-2 text-[#9499b7] text-sm mb-1">
                      <Calendar className="w-4 h-4" />
                      Renewal
                    </div>
                    <p className="text-xl font-bold text-ocean-deep">Jan 15</p>
                    <p className="text-[#6c7293] font-medium">2027</p>
                  </div>
                </div>
                <div className="p-4 rounded-xl neu-pressed mb-4">
                  <h4 className="text-ocean-deep font-medium mb-2">Plan Features:</h4>
                  <ul className="text-[#6c7293] text-sm space-y-1">
                    <li>• 50 LevelSensors</li>
                    <li>• 12 Log Files</li>
                    <li>• Email Support</li>
                  </ul>
                </div>
                <button className="flex items-center gap-2 px-6 py-3 rounded-xl neu-btn text-ocean-blue font-medium transition-all">
                  <TrendingUp className="w-5 h-5" />
                  Upgrade Plan
                </button>
              </div>
            )}
          </div>

          {/* Change Password */}
          <div className="rounded-2xl neu-card overflow-hidden">
            <button
              onClick={() => toggleSection("password")}
              className="w-full p-5 flex items-center gap-3 hover:bg-[#e0e5ec]/50 transition-colors"
            >
              {expandedSections.includes("password") ? (
                <ChevronDown className="w-5 h-5 text-[#9499b7]/70" />
              ) : (
                <ChevronRight className="w-5 h-5 text-[#9499b7]/70" />
              )}
              <div className="w-8 h-8 rounded-lg bg-[#edf0f4] border border-[#bec3cf] flex items-center justify-center">
                <Lock className="w-4 h-4 text-[#6c7293]" />
              </div>
              <span className="font-semibold text-ocean-deep">Change Password</span>
            </button>
            {expandedSections.includes("password") && (
              <form onSubmit={handlePasswordSubmit} className="px-5 pb-5">
                <div className="max-w-md space-y-4">
                  <div>
                    <label className="flex items-center gap-2 text-[#6c7293] text-sm font-medium mb-2">
                      <Lock className="w-4 h-4 text-[#6c7293]" />
                      Current Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? "text" : "password"}
                        value={passwordForm.currentPassword}
                        onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                        className="w-full pl-4 pr-10 py-3 rounded-xl neu-input text-ocean-deep transition-all outline-none"
                        placeholder="Enter current password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9499b7]/70 hover:text-[#6c7293]"
                      >
                        {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="flex items-center gap-2 text-[#6c7293] text-sm font-medium mb-2">
                      <Lock className="w-4 h-4 text-[#6c7293]" />
                      New Password
                    </label>
                    <input
                      type={showPassword ? "text" : "password"}
                      value={passwordForm.newPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl neu-input text-ocean-deep transition-all outline-none"
                      placeholder="Enter new password"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-2 text-[#6c7293] text-sm font-medium mb-2">
                      <Lock className="w-4 h-4 text-[#6c7293]" />
                      Confirm New Password
                    </label>
                    <input
                      type={showPassword ? "text" : "password"}
                      value={passwordForm.confirmPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl neu-input text-ocean-deep transition-all outline-none"
                      placeholder="Confirm new password"
                    />
                  </div>
                </div>
                <button type="submit" className="mt-6 flex items-center gap-2 px-6 py-3 rounded-xl neu-btn neu-accent-orange text-[#FFFDF7] font-medium transition-all">
                  <Save className="w-5 h-5" />
                  Update Password
                </button>
              </form>
            )}
          </div>
        </AnimatedList>
      </div>
    </Layout>
  );
}
