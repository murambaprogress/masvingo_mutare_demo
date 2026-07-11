/**
 * AdminSubscriptions Page - Modern Futuristic Design
 * Design: Dark theme with glassmorphism cards, neon accents
 * Features: Subscription and plan management
 */

import AdminLayout from "@/components/AdminLayout";
import { useState } from "react";
import { Search, Wallet, Edit2, Eye, Banknote, DollarSign, TrendingUp, Waves, Users, CreditCard } from "lucide-react";
import { toast } from "sonner";
import { AnimatedList } from "@/components/ui/animated-list";
import { OceanWave } from "@/components/ui/ocean-wave";

export default function AdminSubscriptions() {
  const [searchTerm, setSearchTerm] = useState("");

  const subscriptions = [
    {
      id: 1,
      user: "Chirongo Cloud Solutions",
      email: "info@chirongocloud.com",
      plan: "1 GB",
      price: "$40/month",
      status: "active",
      startDate: "2024-03-15",
      renewalDate: "2025-03-15",
      paymentMethod: "Card •••• 4062",
    },
    {
      id: 2,
      user: "Water Resources Ltd",
      email: "contact@waterresources.com",
      plan: "10 GB",
      price: "$60/month",
      status: "active",
      startDate: "2024-01-10",
      renewalDate: "2025-01-10",
      paymentMethod: "Card •••• 5521",
    },
    {
      id: 3,
      user: "Environmental Monitoring Co",
      email: "info@envmonitor.com",
      plan: "500 MB",
      price: "$25/month",
      status: "active",
      startDate: "2024-06-20",
      renewalDate: "2025-06-20",
      paymentMethod: "Card •••• 1234",
    },
    {
      id: 4,
      user: "Groundwater Solutions",
      email: "admin@groundwater.com",
      plan: "50 GB",
      price: "$75/month",
      status: "expired",
      startDate: "2023-11-05",
      renewalDate: "2024-11-05",
      paymentMethod: "AMEX •••• 9876",
    },
    {
      id: 5,
      user: "Aquifer Analytics Inc",
      email: "support@aquifer.com",
      plan: "10 MB",
      price: "Free",
      status: "active",
      startDate: "2024-04-01",
      renewalDate: "N/A",
      paymentMethod: "N/A",
    },
  ];

  const plans = [
    { name: "10 MB", price: "Free", users: 45, color: "from-slate-500 to-slate-600" },
    { name: "500 MB", price: "$25/month", users: 32, color: "from-cyan-500 to-blue-600" },
    { name: "1 GB", price: "$40/month", users: 48, color: "from-violet-500 to-purple-600" },
    { name: "10 GB", price: "$60/month", users: 24, color: "from-amber-500 to-orange-600" },
    { name: "50 GB", price: "$75/month", users: 7, color: "from-emerald-500 to-teal-600" },
  ];

  const filteredSubscriptions = subscriptions.filter(
    (sub) =>
      sub.user.toLowerCase().includes(searchTerm.toLowerCase()) ||
      sub.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalRevenue = subscriptions
    .filter((s) => s.status === "active" && s.price !== "Free")
    .reduce((sum, s) => {
      const price = parseInt(s.price.replace(/[^0-9]/g, "")) || 0;
      return sum + price;
    }, 0);

  return (
    <AdminLayout title="Subscriptions">
      <div className="space-y-6">
        {/* Page Header */}
        <div>
          <p className="text-[#6c7293] text-sm">Manage subscription plans and payments</p>
        </div>

        {/* Revenue Stats */}
        <AnimatedList className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-fade-in-up" delay={200}>
          <div className="bg-gradient-to-br from-[#0C6BA1] to-[#0D92C7] rounded-2xl p-5 relative overflow-hidden group hover:scale-[1.02] transition-transform  animate-fade-in-up" style={{ animationDelay: '0ms' }}>
            <CreditCard className="w-16 h-16 text-[#9499b7]/70/10 absolute -right-2 -top-2 rotate-12 pointer-events-none" />
            <OceanWave variant="light" />
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-sm flex-shrink-0">
                  <CreditCard className="w-5 h-5 text-[#FFFDF7]" />
                </div>
              </div>
              <p className="text-3xl font-bold text-[#FFFDF7] mb-1 truncate">
                {subscriptions.filter((s) => s.status === "active").length}
              </p>
              <p className="text-[#FFFDF7]/80 text-sm font-medium truncate">Active Subscriptions</p>
            </div>
          </div>
          <div className="bg-gradient-to-br from-[#10B981] to-[#059669] rounded-2xl p-5 relative overflow-hidden group hover:scale-[1.02] transition-transform  animate-fade-in-up" style={{ animationDelay: '100ms' }}>
            <DollarSign className="w-16 h-16 text-[#9499b7]/70/10 absolute -right-2 -top-2 rotate-12 pointer-events-none" />
            <OceanWave variant="light" />
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-sm flex-shrink-0">
                  <DollarSign className="w-5 h-5 text-[#FFFDF7]" />
                </div>
              </div>
              <p className="text-3xl font-bold text-[#FFFDF7] mb-1 truncate">${totalRevenue}</p>
              <p className="text-[#FFFDF7]/80 text-sm font-medium truncate">Annual Revenue</p>
            </div>
          </div>
          <div className="bg-gradient-to-br from-[#6c7293] to-[#9499b7] rounded-2xl p-5 relative overflow-hidden group hover:scale-[1.02] transition-transform  animate-fade-in-up" style={{ animationDelay: '200ms' }}>
            <TrendingUp className="w-16 h-16 text-[#9499b7]/70/10 absolute -right-2 -top-2 rotate-12 pointer-events-none" />
            <OceanWave variant="light" />
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-sm flex-shrink-0">
                  <TrendingUp className="w-5 h-5 text-[#FFFDF7]" />
                </div>
              </div>
              <p className="text-3xl font-bold text-[#FFFDF7] mb-1 truncate">
                {subscriptions.filter((s) => s.price !== "Free").length}
              </p>
              <p className="text-[#FFFDF7]/80 text-sm font-medium truncate">Paid Users</p>
            </div>
          </div>
        </AnimatedList>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#9499b7]/70" />
          <input
            type="text"
            placeholder="Search subscriptions by user or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-3 rounded-xl neu-input text-[#3d4468] placeholder-gray-400 transition-all outline-none"
          />
        </div>

        {/* Subscriptions Table */}
        <div className="rounded-2xl neu-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-[#e0e5ec]/50">
                  <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    User
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Plan
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Price
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Renewal
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Payment
                  </th>
                  <th className="px-6 py-4 text-right text-xs font-semibold text-[#3d4468] uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="">
                <AnimatedList delay={200} asFragment>
                {filteredSubscriptions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-[#e0e5ec]/50 transition-all">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-violet-100 border border-violet-200 flex items-center justify-center flex-shrink-0">
                          <Users className="w-5 h-5 text-violet-600" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[#3d4468] font-medium truncate">{sub.user}</p>
                          <p className="text-[#9499b7] text-sm truncate">{sub.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="px-2 py-1 rounded-lg neu-badge bg-cyan-50 text-cyan-700 text-xs font-medium">
                        {sub.plan}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-[#3d4468] font-medium">{sub.price}</td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-2 py-1 rounded-lg text-xs font-medium neu-badge ${sub.status === "active"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                          }`}
                      >
                        {sub.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-[#9499b7]">{sub.renewalDate}</td>
                    <td className="px-6 py-4 text-[#9499b7]">{sub.paymentMethod}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => toast.info("View subscription details")}
                          className="p-2 rounded-lg neu-raised text-[#9499b7]/70 hover:text-cyan-600 transition-all"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => toast.info("Edit subscription")}
                          className="p-2 rounded-lg neu-raised text-[#9499b7]/70 hover:text-[#6c7293] transition-all"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                </AnimatedList>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
