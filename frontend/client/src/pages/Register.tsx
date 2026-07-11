/**
 * Registration Page with Email Verification
 * Design: Clean white background with ocean blue accents (matching Login)
 */

import { useState } from "react";
import { useLocation, Link } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import {
  Building2,
  User,
  Mail,
  Phone,
  MapPin,
  Home,
  Lock,
  ChevronRight,
  Eye,
  EyeOff,
  CheckCircle2,
  ArrowLeft,
  Droplets,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import * as api from "@/lib/api";

type Step = "register" | "verify";

export default function Register() {
  const [, setLocation] = useLocation();
  const { isAuthenticated } = useAuth();
  const [step, setStep] = useState<Step>("register");
  
  // Form fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [entityName, setEntityName] = useState("");
  const [contact, setContact] = useState("");
  const [location, setLocationField] = useState("");
  const [representative, setRepresentative] = useState("");
  const [address, setAddress] = useState("");
  
  // UI state
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [verificationCode, setVerificationCode] = useState("");
  const [isResending, setIsResending] = useState(false);

  // Redirect if already authenticated
  if (isAuthenticated) {
    setLocation("/dashboard");
    return null;
  }

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate
    if (!email || !password || !entityName || !contact || !location || !representative || !address) {
      toast.error("Please fill in all fields");
      return;
    }
    
    if (password !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }
    
    if (password.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    
    setIsSubmitting(true);
    try {
      const response = await api.register({
        email,
        password,
        entity_name: entityName,
        contact,
        location,
        representative,
        address,
      });
      
      toast.success(response.message);
      setStep("verify");
    } catch (error: any) {
      const errors = error?.data?.errors;
      if (errors) {
        // Show first error
        const firstError = Object.values(errors)[0] as string;
        toast.error(firstError);
      } else {
        toast.error(error?.message || "Registration failed");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!verificationCode || verificationCode.length !== 6) {
      toast.error("Please enter the 6-digit verification code");
      return;
    }
    
    setIsSubmitting(true);
    try {
      const response = await api.verifyEmail(email, verificationCode);
      toast.success("Email verified! Redirecting to dashboard...");
      
      // Store user in localStorage for AuthContext
      localStorage.setItem("chirongo_user", JSON.stringify(response.user));
      
      // Redirect to dashboard
      setTimeout(() => {
        window.location.href = "/dashboard";
      }, 1000);
    } catch (error: any) {
      toast.error(error?.data?.error || error?.message || "Verification failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendCode = async () => {
    setIsResending(true);
    try {
      await api.resendVerification(email);
      toast.success("Verification code sent!");
    } catch (error: any) {
      toast.error(error?.data?.error || "Failed to resend code");
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="min-h-screen neu-bg">
      {/* Header */}
      <header className="neu-raised px-6 py-4 mb-2">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-xl font-bold text-[#3d4468]">
              Chirongo <span className="text-[#cc0000]">Cloud Solutions</span>
            </span>
          </div>
          <Link href="/" className="px-5 py-2.5 rounded-xl font-medium neu-btn text-[#3d4468] hover:text-[#cc0000] flex items-center gap-2">
            <ArrowLeft className="w-4 h-4" />
            Back to Login
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-2xl mx-auto px-6 py-12">
        {step === "register" ? (
          <div className="neu-card p-8">
            <div className="flex items-center gap-2 text-[#cc0000] mb-4">
              <div className="w-8 h-8 rounded-lg bg-[#edf0f4] border border-[#bec3cf] flex items-center justify-center">
                <Droplets className="w-4 h-4 text-[#6c7293]" />
              </div>
              <span className="text-sm font-semibold uppercase tracking-wider">Create Account</span>
            </div>
            
            <h1 className="text-3xl font-bold text-[#3d4468] mb-2">
              Register for <span className="text-[#cc0000]">HydroCloud</span>
            </h1>
            <p className="text-[#6c7293] mb-8">
              Fill in your organization details to create an account
            </p>

            <form onSubmit={handleRegister} className="space-y-5">
              {/* Email */}
              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-[#3d4468] mb-2">
                  <Mail className="w-4 h-4 text-[#cc0000]" />
                  Email Address
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="your@email.com"
                  className="w-full px-4 py-3.5 rounded-xl neu-input text-[#3d4468] placeholder-[#9499b7] focus:outline-none"
                  required
                />
              </div>

              {/* Entity Name */}
              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-[#3d4468] mb-2">
                  <Building2 className="w-4 h-4 text-[#cc0000]" />
                  Name of Entity/Organization
                </label>
                <input
                  type="text"
                  value={entityName}
                  onChange={(e) => setEntityName(e.target.value)}
                  placeholder="e.g., Chirongo Water Authority"
                  className="w-full px-4 py-3.5 rounded-xl neu-input text-[#3d4468] placeholder-[#9499b7] focus:outline-none"
                  required
                />
              </div>

              {/* Contact */}
              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-[#3d4468] mb-2">
                  <Phone className="w-4 h-4 text-[#cc0000]" />
                  Contact Number
                </label>
                <input
                  type="tel"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="+263 77 123 4567"
                  className="w-full px-4 py-3.5 rounded-xl neu-input text-[#3d4468] placeholder-[#9499b7] focus:outline-none"
                  required
                />
              </div>

              {/* Location */}
              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-[#3d4468] mb-2">
                  <MapPin className="w-4 h-4 text-[#cc0000]" />
                  Location/City
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocationField(e.target.value)}
                  placeholder="e.g., Harare, Zimbabwe"
                  className="w-full px-4 py-3.5 rounded-xl neu-input text-[#3d4468] placeholder-[#9499b7] focus:outline-none"
                  required
                />
              </div>

              {/* Representative */}
              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-[#3d4468] mb-2">
                  <User className="w-4 h-4 text-[#cc0000]" />
                  Representative Name
                </label>
                <input
                  type="text"
                  value={representative}
                  onChange={(e) => setRepresentative(e.target.value)}
                  placeholder="Full name of contact person"
                  className="w-full px-4 py-3.5 rounded-xl neu-input text-[#3d4468] placeholder-[#9499b7] focus:outline-none"
                  required
                />
              </div>

              {/* Address */}
              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-[#3d4468] mb-2">
                  <Home className="w-4 h-4 text-[#cc0000]" />
                  Physical Address
                </label>
                <textarea
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Full physical address"
                  rows={3}
                  className="w-full px-4 py-3.5 rounded-xl neu-input text-[#3d4468] placeholder-[#9499b7] focus:outline-none resize-none"
                  required
                />
              </div>

              {/* Password */}
              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-[#3d4468] mb-2">
                  <Lock className="w-4 h-4 text-[#cc0000]" />
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full px-4 py-3.5 rounded-xl neu-input text-[#3d4468] placeholder-[#9499b7] focus:outline-none pr-12"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[#9499b7] hover:text-[#cc0000]"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              {/* Confirm Password */}
              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-[#3d4468] mb-2">
                  <Lock className="w-4 h-4 text-[#cc0000]" />
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full px-4 py-3.5 rounded-xl neu-input text-[#3d4468] placeholder-[#9499b7] focus:outline-none pr-12"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[#9499b7] hover:text-[#cc0000]"
                  >
                    {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className={`w-full py-3.5 rounded-xl font-semibold text-[#FFFDF7] neu-accent-blue flex items-center justify-center gap-2 transition-all hover:scale-[1.02] ${
                  isSubmitting ? "opacity-60 cursor-not-allowed" : ""
                }`}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Creating Account...
                  </>
                ) : (
                  <>
                    Create Account
                    <ChevronRight className="w-5 h-5" />
                  </>
                )}
              </button>

              <p className="text-center text-sm text-[#6c7293]">
                Already have an account?{" "}
                <Link href="/" className="text-[#cc0000] font-medium hover:underline">
                  Login here
                </Link>
              </p>
            </form>
          </div>
        ) : (
          /* Verification Step */
          <div className="neu-card p-8">
            <div className="text-center mb-8">
              <div className="w-16 h-16 rounded-full bg-[#edf0f4] border border-[#bec3cf] flex items-center justify-center mx-auto mb-4">
                <Mail className="w-8 h-8 text-[#6c7293]" />
              </div>
              <h1 className="text-3xl font-bold text-[#3d4468] mb-2">
                Verify Your Email
              </h1>
              <p className="text-[#6c7293]">
                We've sent a 6-digit verification code to
              </p>
              <p className="text-[#cc0000] font-semibold">{email}</p>
            </div>

            <form onSubmit={handleVerify} className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-[#3d4468] mb-2 text-center">
                  Enter Verification Code
                </label>
                <input
                  type="text"
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="000000"
                  maxLength={6}
                  className="w-full px-4 py-4 rounded-xl neu-input text-[#3d4468] placeholder-[#9499b7] focus:outline-none text-center text-2xl tracking-[0.5em] font-mono"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting || verificationCode.length !== 6}
                className={`w-full py-3.5 rounded-xl font-semibold text-[#FFFDF7] neu-accent-blue flex items-center justify-center gap-2 transition-all hover:scale-[1.02] ${
                  isSubmitting || verificationCode.length !== 6 ? "opacity-60 cursor-not-allowed" : ""
                }`}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Verifying...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-5 h-5" />
                    Verify Email
                  </>
                )}
              </button>

              <div className="text-center">
                <p className="text-sm text-[#6c7293] mb-2">
                  Didn't receive the code?
                </p>
                <button
                  type="button"
                  onClick={handleResendCode}
                  disabled={isResending}
                  className="text-[#cc0000] font-medium hover:underline disabled:opacity-50"
                >
                  {isResending ? "Sending..." : "Resend Code"}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setStep("register")}
                className="w-full py-3 rounded-xl font-medium text-[#3d4468] neu-btn flex items-center justify-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Registration
              </button>
            </form>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="neu-raised px-6 py-6 mt-8">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 text-sm text-[#6c7293]">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[#3d4468]">Chirongo Cloud Solutions ©{new Date().getFullYear()}</span>
          </div>
          <div className="flex items-center gap-4">
            <button className="hover:text-[#cc0000] neu-badge px-3 py-1.5 rounded-lg">Terms of Service</button>
            <button className="hover:text-[#cc0000] neu-badge px-3 py-1.5 rounded-lg">Privacy Policy</button>
          </div>
        </div>
      </footer>
    </div>
  );
}
