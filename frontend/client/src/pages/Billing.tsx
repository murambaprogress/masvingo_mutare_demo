/**
 * Billing Page - Material Dashboard Style with Neumorphism
 * Features: Payment methods, invoices, transactions, billing info
 */

import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import Layout from "@/components/Layout";
import {
  CreditCard,
  Plus,
  Pencil,
  Trash2,
  FileText,
  Download,
  ArrowUpRight,
  ArrowDownLeft,
  Building,
  User,
  Mail,
  MapPin,
  Calendar,
  DollarSign,
  CheckCircle,
  AlertCircle,
  Wifi,
} from "lucide-react";
import { toast } from "sonner";
import { AnimatedList } from "@/components/ui/animated-list";

// Mock data for payment methods
const paymentMethods = [
  {
    id: 1,
    type: "mastercard",
    lastFour: "7852",
    expiry: "11/26",
    isDefault: true,
    brand: "Card",
    color: "from-[#EB001B] to-[#F79E1B]",
  },
  {
    id: 2,
    type: "visa",
    lastFour: "5765",
    expiry: "08/27",
    isDefault: false,
    brand: "Card",
    color: "from-[#1A1F71] to-[#2566AF]",
  },
];

// Mock data for invoices
const invoices = [
  { id: "INV-2026-001", date: "January 10, 2026", amount: 37, status: "paid" },
  { id: "INV-2025-012", date: "December 10, 2025", amount: 37, status: "paid" },
  { id: "INV-2025-011", date: "November 10, 2025", amount: 37, status: "paid" },
  { id: "INV-2025-010", date: "October 10, 2025", amount: 37, status: "paid" },
  { id: "INV-2025-009", date: "September 10, 2025", amount: 37, status: "paid" },
];

// Mock data for transactions
const transactions = [
  {
    id: 1,
    description: "Pro Subscription - January 2026",
    date: "January 10, 2026",
    amount: -37,
    type: "subscription",
    status: "completed",
  },
  {
    id: 2,
    description: "Payment Received",
    date: "January 5, 2026",
    amount: 100,
    type: "payment",
    status: "completed",
  },
  {
    id: 3,
    description: "Pro Subscription - December 2025",
    date: "December 10, 2025",
    amount: -37,
    type: "subscription",
    status: "completed",
  },
  {
    id: 4,
    description: "Storage Add-on",
    date: "December 1, 2025",
    amount: -15,
    type: "addon",
    status: "completed",
  },
  {
    id: 5,
    description: "Payment Received",
    date: "November 28, 2025",
    amount: 150,
    type: "payment",
    status: "completed",
  },
  {
    id: 6,
    description: "Pro Subscription - November 2025",
    date: "November 10, 2025",
    amount: -37,
    type: "subscription",
    status: "completed",
  },
];

// Billing information
const billingInfo = {
  name: "Chirongo Cloud Solutions",
  email: "billing@chirongocloud.com",
  vatNumber: "ZW123456789",
  address: "123 Enterprise Road",
  city: "Harare",
  country: "Zimbabwe",
};

export default function Billing() {
  const [, setLocation] = useLocation();
  const { isAuthenticated } = useAuth();
  const [showAddCard, setShowAddCard] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      setLocation("/");
    }
  }, [isAuthenticated, setLocation]);

  if (!isAuthenticated) {
    return null;
  }

  const handleAddCard = () => {
    toast.success("Card added successfully!");
    setShowAddCard(false);
  };

  const handleDeleteCard = (id: number) => {
    toast.success("Card removed successfully!");
  };

  const handleDownloadInvoice = (id: string) => {
    toast.success(`Downloading invoice ${id}...`);
  };

  return (
    <Layout title="Billing" breadcrumb="Home / Billing">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
              <div className="neu-raised w-14 h-14 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center">
              <CreditCard className="w-7 h-7 text-[#FFFDF7]" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#3d4468]">Billing</h1>
              <p className="text-[#6c7293]">Manage your payment methods and billing information</p>
            </div>
          </div>
        </div>

        {/* Top Row - Payment Methods & Salary Card */}
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Payment Methods */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#3d4468]">Payment Methods</h2>
              <button
                onClick={() => setShowAddCard(true)}
                className="neu-btn px-4 py-2 rounded-xl text-[#cc0000] flex items-center gap-2 text-sm font-medium"
              >
                <Plus className="w-4 h-4" />
                Add New Card
              </button>
            </div>

            <AnimatedList className="grid md:grid-cols-2 gap-4" delay={200}>
              {paymentMethods.map((card) => (
                <div
                  key={card.id}
                  className={`relative overflow-hidden rounded-2xl p-6 bg-gradient-to-br ${card.color} text-[#FFFDF7] `}
                >
                  {/* Card Background Pattern */}
                  <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/2" />
                  <div className="absolute bottom-0 left-0 w-24 h-24 bg-white/10 rounded-full translate-y-1/2 -translate-x-1/2" />
                  
                  <div className="relative z-10">
                    <div className="flex justify-between items-start mb-8">
                      <Wifi className="w-8 h-8 rotate-90 opacity-80" />
                      {card.isDefault && (
                        <span className="px-2 py-1 rounded-lg bg-white/20 text-xs font-medium">
                          Default
                        </span>
                      )}
                    </div>
                    
                    <p className="text-xl font-mono tracking-widest mb-4">
                      •••• •••• •••• {card.lastFour}
                    </p>
                    
                    <div className="flex justify-between items-end">
                      <div>
                        <p className="text-xs opacity-70 mb-1">Card Holder</p>
                        <p className="font-medium">Chirongo Cloud Solutions</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs opacity-70 mb-1">Expires</p>
                        <p className="font-medium">{card.expiry}</p>
                      </div>
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="absolute top-4 right-4 flex gap-2 opacity-0 hover:opacity-100 transition-opacity">
                    <button className="p-2 rounded-lg bg-white/20 hover:bg-white/30 transition-colors">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteCard(card.id)}
                      className="p-2 rounded-lg bg-white/20 hover:bg-white/30 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </AnimatedList>
          </div>

          {/* Account Balance Card */}
          <div className="neu-card p-6 rounded-2xl">
            <div className="flex items-center gap-3 mb-6">
                <div className="neu-raised w-12 h-12 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center">
                <DollarSign className="w-6 h-6 text-[#FFFDF7]" />
              </div>
              <div>
                <p className="text-sm text-[#9499b7]">Account Balance</p>
                <p className="text-2xl font-bold text-[#3d4468]">$161.00</p>
              </div>
            </div>
            
            <div className="space-y-3">
              <div className="neu-flat p-3 rounded-xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center">
                    <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
                  </div>
                  <span className="text-sm text-[#6c7293]">Total Credits</span>
                </div>
                <span className="font-semibold text-emerald-600">+$250.00</span>
              </div>
              
              <div className="neu-flat p-3 rounded-xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-rose-100 flex items-center justify-center">
                    <ArrowUpRight className="w-4 h-4 text-rose-600" />
                  </div>
                  <span className="text-sm text-[#6c7293]">Total Debits</span>
                </div>
                <span className="font-semibold text-rose-600">-$89.00</span>
              </div>
            </div>

            <button className="neu-btn neu-accent-teal w-full mt-6 px-4 py-3 rounded-xl text-[#FFFDF7] font-medium">
              Add Funds
            </button>
          </div>
        </div>

        {/* Middle Row - Billing Info & Invoices */}
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Billing Information */}
          <div className="neu-card p-6 rounded-2xl">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-[#3d4468] flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-violet-100 border border-violet-200 flex items-center justify-center">
                  <Building className="w-4 h-4 text-violet-600" />
                </div>
                Billing Information
              </h3>
              <button className="neu-btn p-2 rounded-lg bg-[#edf0f4] hover:bg-[#bec3cf] transition-colors">
                <Pencil className="w-4 h-4 text-[#6c7293]" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="neu-flat p-4 rounded-xl">
                <div className="flex items-center gap-3 mb-2">
                  <User className="w-4 h-4 text-[#cc0000]" />
                  <span className="text-sm text-[#9499b7]">Company Name</span>
                </div>
                <p className="font-medium text-[#3d4468] ml-7">{billingInfo.name}</p>
              </div>

              <div className="neu-flat p-4 rounded-xl">
                <div className="flex items-center gap-3 mb-2">
                  <Mail className="w-4 h-4 text-emerald-500" />
                  <span className="text-sm text-[#9499b7]">Email Address</span>
                </div>
                <p className="font-medium text-[#3d4468] ml-7">{billingInfo.email}</p>
              </div>

              <div className="neu-flat p-4 rounded-xl">
                <div className="flex items-center gap-3 mb-2">
                  <FileText className="w-4 h-4 text-violet-500" />
                  <span className="text-sm text-[#9499b7]">VAT Number</span>
                </div>
                <p className="font-medium text-[#3d4468] ml-7">{billingInfo.vatNumber}</p>
              </div>

              <div className="neu-flat p-4 rounded-xl">
                <div className="flex items-center gap-3 mb-2">
                  <MapPin className="w-4 h-4 text-amber-500" />
                  <span className="text-sm text-[#9499b7]">Billing Address</span>
                </div>
                <p className="font-medium text-[#3d4468] ml-7">
                  {billingInfo.address}, {billingInfo.city}, {billingInfo.country}
                </p>
              </div>
            </div>
          </div>

          {/* Invoices */}
          <div className="neu-card p-6 rounded-2xl">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-[#3d4468] flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#edf0f4] border border-[#bec3cf] flex items-center justify-center">
                  <FileText className="w-4 h-4 text-[#6c7293]" />
                </div>
                Invoices
              </h3>
              <button className="text-sm text-[#cc0000] hover:underline font-medium">
                View All
              </button>
            </div>

            <AnimatedList className="space-y-3" delay={200}>
              {invoices.map((invoice) => (
                <div
                  key={invoice.id}
                  className="neu-flat p-4 rounded-xl flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#edf0f4] border border-[#bec3cf] flex items-center justify-center">
                      <Calendar className="w-5 h-5 text-[#6c7293]" />
                    </div>
                    <div>
                      <p className="font-medium text-[#3d4468]">{invoice.date}</p>
                      <p className="text-sm text-[#9499b7]">{invoice.id}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-semibold text-[#3d4468]">${invoice.amount}</span>
                    <button
                      onClick={() => handleDownloadInvoice(invoice.id)}
                      className="neu-btn p-2 rounded-lg text-[#cc0000] hover:text-[#cc0000]"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </AnimatedList>
          </div>
        </div>

        {/* Bottom Row - Transactions */}
        <div className="neu-card p-6 rounded-2xl">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-semibold text-[#3d4468] flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-cyan-100 border border-cyan-200 flex items-center justify-center">
                <ArrowUpRight className="w-4 h-4 text-cyan-600" />
              </div>
              Recent Transactions
            </h3>
            <div className="flex items-center gap-2">
              <select className="neu-input px-3 py-2 rounded-lg text-sm">
                <option>All Time</option>
                <option>This Month</option>
                <option>Last 3 Months</option>
                <option>This Year</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left text-sm text-[#9499b7]">
                  <th className="pb-4 font-medium">Description</th>
                  <th className="pb-4 font-medium">Date</th>
                  <th className="pb-4 font-medium">Status</th>
                  <th className="pb-4 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="">
                <AnimatedList delay={200} asFragment>
                  {transactions.map((transaction) => (
                  <tr key={transaction.id} className="hover:bg-[#e0e5ec]/50">
                    <td className="py-4">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                            transaction.amount > 0
                              ? "bg-emerald-100"
                              : "bg-rose-100"
                          }`}
                        >
                          {transaction.amount > 0 ? (
                            <ArrowDownLeft className="w-5 h-5 text-emerald-600" />
                          ) : (
                            <ArrowUpRight className="w-5 h-5 text-rose-600" />
                          )}
                        </div>
                        <span className="font-medium text-[#3d4468]">
                          {transaction.description}
                        </span>
                      </div>
                    </td>
                    <td className="py-4 text-[#9499b7]">{transaction.date}</td>
                    <td className="py-4">
                      <span className="neu-badge inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-600 text-xs font-medium">
                        <CheckCircle className="w-3 h-3" />
                        {transaction.status}
                      </span>
                    </td>
                    <td
                      className={`py-4 text-right font-semibold ${
                        transaction.amount > 0 ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {transaction.amount > 0 ? "+" : ""}${Math.abs(transaction.amount)}
                    </td>
                  </tr>
                ))}
                </AnimatedList>
              </tbody>
            </table>
          </div>
        </div>

        {/* Add Card Modal */}
        {showAddCard && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="neu-card p-6 rounded-2xl w-full max-w-md mx-4">
              <h3 className="text-lg font-semibold text-[#3d4468] mb-6">Add New Card</h3>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[#6c7293] mb-2">
                    Card Number
                  </label>
                  <input
                    type="text"
                    placeholder="1234 5678 9012 3456"
                    className="neu-input w-full px-4 py-3 rounded-xl"
                  />
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-[#6c7293] mb-2">
                      Expiry Date
                    </label>
                    <input
                      type="text"
                      placeholder="MM/YY"
                      className="neu-input w-full px-4 py-3 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#6c7293] mb-2">
                      CVV
                    </label>
                    <input
                      type="text"
                      placeholder="123"
                      className="neu-input w-full px-4 py-3 rounded-xl"
                    />
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-[#6c7293] mb-2">
                    Cardholder Name
                  </label>
                  <input
                    type="text"
                    placeholder="John Doe"
                    className="neu-input w-full px-4 py-3 rounded-xl"
                  />
                </div>
              </div>

              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setShowAddCard(false)}
                  className="neu-btn flex-1 px-4 py-3 rounded-xl text-[#6c7293]"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddCard}
                  className="neu-btn neu-accent-blue flex-1 px-4 py-3 rounded-xl text-[#FFFDF7]"
                >
                  Add Card
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
