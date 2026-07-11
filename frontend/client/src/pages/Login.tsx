/**
 * Login Page - City of Masvingo Council Telemetry System
 * Design: Neumorphic light theme (#e0e5ec background) with red/dark accents
 * Features: MFA support, forced password change, email verification
 */

import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { Loader2, ArrowLeft, CheckCircle2, ShieldCheck, Lock, Mail } from "lucide-react";
import { toast } from "sonner";
import * as api from "@/lib/api";
import "./Login.css";

export default function Login() {
  const [, setLocation] = useLocation();
  const {
    user,
    isAuthenticated,
    isAdmin,
    isLoading: authLoading,
    setUser,
    setToken,
    login,
    verifyMfa,
    clearMustChangePassword,
  } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Verification flow state
  const [needsVerification, setNeedsVerification] = useState(false);
  const [verificationCode, setVerificationCode] = useState("");
  const [isResending, setIsResending] = useState(false);

  // MFA flow state
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaChallengeId, setMfaChallengeId] = useState("");
  const [mfaCode, setMfaCode] = useState("");

  // Forced password change flow state
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Redirect if already authenticated
  useEffect(() => {
    if (authLoading) return;
    if (isAuthenticated) {
      if (user?.project === "mutare") {
        window.location.href = "/mutare/";
        return;
      }
      if (isAdmin) {
        setLocation("/admin");
      } else {
        setLocation("/dashboard");
      }
    }
  }, [authLoading, isAuthenticated, isAdmin, user, setLocation]);

  if (authLoading) {
    return (
      <div style={{ minHeight: "100vh", width: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#e0e5ec" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", color: "#3d4468" }}>
          <Loader2 style={{ width: 20, height: 20, animation: "spin 1s linear infinite", color: "#cc0000" }} />
          <span style={{ fontSize: 14 }}>Loading…</span>
        </div>
      </div>
    );
  }

  if (isAuthenticated) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      toast.error("Please enter email and password");
      return;
    }
    setIsSubmitting(true);
    try {
      const result = await login(email, password);

      if (result.mfaRequired) {
        setMfaRequired(true);
        setMfaChallengeId(result.mfaRequired.challengeId);
        toast.info("Please enter your 2FA code");
        return;
      }

      if (result.mustChangePassword) {
        setMustChangePassword(true);
        toast.info("Please change your password before continuing");
        return;
      }

      toast.success("Login successful!");
      if (result.project === "mutare") {
        window.location.href = "/mutare/";
        return;
      }
      if (result.isAdmin) {
        setLocation("/admin");
      } else {
        setLocation("/dashboard");
      }
    } catch (error: any) {
      if (error?.data?.requires_verification) {
        setNeedsVerification(true);
        toast.info("Please verify your email first");
        return;
      }
      const message = error?.data?.error || error?.data?.detail || error?.message || "Login failed";
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMfaVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaCode || mfaCode.length < 6) {
      toast.error("Please enter a valid 6-digit code");
      return;
    }
    setIsSubmitting(true);
    try {
      const result = await verifyMfa(mfaChallengeId, mfaCode);

      if (result.mustChangePassword) {
        setMfaRequired(false);
        setMustChangePassword(true);
        toast.info("Please change your password before continuing");
        return;
      }

      toast.success("Login successful!");
      if (result.project === "mutare") {
        window.location.href = "/mutare/";
        return;
      }
      if (result.isAdmin) {
        setLocation("/admin");
      } else {
        setLocation("/dashboard");
      }
    } catch (error: any) {
      const message = error?.data?.error || error?.data?.detail || error?.message || "Invalid 2FA code";
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForcedPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }
    if (newPassword === password) {
      toast.error("New password must be different from the old password");
      return;
    }
    setIsSubmitting(true);
    try {
      const response = await api.changePassword(password, newPassword);

      if (response.token) {
        setToken(response.token);
      }

      clearMustChangePassword();
      setMustChangePassword(false);

      toast.success("Password changed successfully!");
      if (isAdmin) {
        setLocation("/admin");
      } else {
        setLocation("/dashboard");
      }
    } catch (error: any) {
      const message = error?.data?.error || error?.data?.detail || error?.message || "Failed to change password";
      toast.error(message);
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
      toast.success("Email verified! Redirecting...");

      if (response.token) {
        setToken(response.token);
      }

      const mappedUser = {
        id: response.user.id,
        username: response.user.username,
        email: response.user.email,
        firstName: response.user.first_name || "",
        lastName: response.user.last_name || "",
        organization: response.user.entity_name || "",
        isAdmin: response.user.is_admin || false,
        isViewer: response.user.is_viewer || false,
        entityName: response.user.entity_name || "",
        contact: response.user.contact || "",
        location: response.user.location || "",
        representative: response.user.representative || "",
        address: response.user.address || "",
        project: response.user.project || "",
      };

      setUser(mappedUser);
      localStorage.setItem("chirongo_user", JSON.stringify(mappedUser));

      setTimeout(() => {
        setLocation("/dashboard");
      }, 800);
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

  // ── Overlay forms (MFA / password change / verification) ─────────────────
  const renderOverlayForm = () => {
    if (mustChangePassword) {
      return (
        <div className="login-panel" style={{ flex: "unset", width: "100%", minWidth: "unset" }}>
          <div className="login-container">
            <div className="login-card">
              <div className="login-header">
                <div className="neu-icon" style={{ background: "#fff8e1", boxShadow: "8px 8px 20px #bec3cf, -8px -8px 20px #edf0f4" }}>
                  <Lock style={{ width: 28, height: 28, color: "#f59e0b" }} />
                </div>
                <h2>Change Your Password</h2>
                <p>You must change your password before continuing</p>
              </div>
              <form className="login-form" onSubmit={handleForcedPasswordChange} noValidate>
                <div className="form-group">
                  <div className="input-group neu-input">
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder=" "
                      required
                    />
                    <label>New Password (min 8 characters)</label>
                  </div>
                </div>
                <div className="form-group">
                  <div className="input-group neu-input">
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder=" "
                      required
                    />
                    <label>Confirm New Password</label>
                  </div>
                </div>
                <button
                  type="submit"
                  className="neu-button login-btn"
                  disabled={isSubmitting || newPassword.length < 8 || newPassword !== confirmPassword}
                  style={isSubmitting || newPassword.length < 8 || newPassword !== confirmPassword ? { opacity: 0.6, cursor: "not-allowed" } : {}}
                >
                  {isSubmitting ? (
                    <span className="btn-text" style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "center" }}>
                      <Loader2 style={{ width: 18, height: 18, animation: "spin 1s linear infinite" }} />
                      Changing Password...
                    </span>
                  ) : (
                    <span className="btn-text" style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "center" }}>
                      <Lock style={{ width: 18, height: 18 }} />
                      Change Password & Continue
                    </span>
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>
      );
    }

    if (mfaRequired) {
      return (
        <div className="login-panel" style={{ flex: "unset", width: "100%", minWidth: "unset" }}>
          <div className="login-container">
            <div className="login-card">
              <div className="login-header">
                <div className="neu-icon" style={{ background: "#f0fdf4", boxShadow: "8px 8px 20px #bec3cf, -8px -8px 20px #edf0f4" }}>
                  <ShieldCheck style={{ width: 28, height: 28, color: "#16a34a" }} />
                </div>
                <h2>Two-Factor Authentication</h2>
                <p>Enter the 6-digit code from your authenticator app</p>
              </div>
              <form className="login-form" onSubmit={handleMfaVerify} noValidate>
                <div className="form-group">
                  <div className="input-group neu-input">
                    <input
                      type="text"
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder=" "
                      maxLength={6}
                      style={{ textAlign: "center", fontSize: 22, letterSpacing: "0.5em", fontFamily: "monospace" }}
                    />
                    <label style={{ left: "50%", transform: "translateX(-50%) translateY(-50%)" }}>000000</label>
                  </div>
                </div>
                <button
                  type="submit"
                  className="neu-button login-btn"
                  disabled={isSubmitting || mfaCode.length !== 6}
                  style={isSubmitting || mfaCode.length !== 6 ? { opacity: 0.6, cursor: "not-allowed" } : {}}
                >
                  {isSubmitting ? (
                    <span className="btn-text" style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "center" }}>
                      <Loader2 style={{ width: 18, height: 18, animation: "spin 1s linear infinite" }} />
                      Verifying...
                    </span>
                  ) : (
                    <span className="btn-text" style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "center" }}>
                      <ShieldCheck style={{ width: 18, height: 18 }} />
                      Verify & Login
                    </span>
                  )}
                </button>
                <div style={{ textAlign: "center", marginTop: 8 }}>
                  <button
                    type="button"
                    onClick={() => { setMfaRequired(false); setMfaCode(""); setMfaChallengeId(""); }}
                    style={{ background: "none", border: "none", cursor: "pointer", color: "#9499b7", fontSize: 13, display: "inline-flex", alignItems: "center", gap: 4 }}
                  >
                    <ArrowLeft style={{ width: 14, height: 14 }} />
                    Back to Login
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      );
    }

    if (needsVerification) {
      return (
        <div className="login-panel" style={{ flex: "unset", width: "100%", minWidth: "unset" }}>
          <div className="login-container">
            <div className="login-card">
              <div className="login-header">
                <div className="neu-icon" style={{ background: "#eff6ff", boxShadow: "8px 8px 20px #bec3cf, -8px -8px 20px #edf0f4" }}>
                  <Mail style={{ width: 28, height: 28, color: "#2563eb" }} />
                </div>
                <h2>Verify Your Email</h2>
                <p>Enter the 6-digit code sent to <strong>{email}</strong></p>
              </div>
              <form className="login-form" onSubmit={handleVerify} noValidate>
                <div className="form-group">
                  <div className="input-group neu-input">
                    <input
                      type="text"
                      value={verificationCode}
                      onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder=" "
                      maxLength={6}
                      style={{ textAlign: "center", fontSize: 22, letterSpacing: "0.5em", fontFamily: "monospace" }}
                    />
                    <label style={{ left: "50%", transform: "translateX(-50%) translateY(-50%)" }}>000000</label>
                  </div>
                </div>
                <button
                  type="submit"
                  className="neu-button login-btn"
                  disabled={isSubmitting || verificationCode.length !== 6}
                  style={isSubmitting || verificationCode.length !== 6 ? { opacity: 0.6, cursor: "not-allowed" } : {}}
                >
                  {isSubmitting ? (
                    <span className="btn-text" style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "center" }}>
                      <Loader2 style={{ width: 18, height: 18, animation: "spin 1s linear infinite" }} />
                      Verifying...
                    </span>
                  ) : (
                    <span className="btn-text" style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "center" }}>
                      <CheckCircle2 style={{ width: 18, height: 18 }} />
                      Verify Email
                    </span>
                  )}
                </button>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: 13 }}>
                  <button
                    type="button"
                    onClick={() => setNeedsVerification(false)}
                    style={{ background: "none", border: "none", cursor: "pointer", color: "#9499b7", display: "inline-flex", alignItems: "center", gap: 4 }}
                  >
                    <ArrowLeft style={{ width: 14, height: 14 }} />
                    Back to Login
                  </button>
                  <button
                    type="button"
                    onClick={handleResendCode}
                    disabled={isResending}
                    style={{ background: "none", border: "none", cursor: "pointer", color: "#6c7293", fontWeight: 600, opacity: isResending ? 0.5 : 1 }}
                  >
                    {isResending ? "Sending..." : "Resend Code"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      );
    }

    return null;
  };

  const overlayForm = renderOverlayForm();

  // ── Full-page overlay for secondary flows ────────────────────────────────
  if (overlayForm) {
    return (
      <div className="page-wrapper" style={{ minHeight: "100vh", width: "100%", background: "#e0e5ec", overflow: "hidden", fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif", lineHeight: 1.6 }}>
        <div className="info-panel">
          <div className="info-card">
            <h1 className="info-title">
              Welcome to <span className="accent">City of Masvingo Council</span> Telemetry System!
            </h1>
            <p className="info-desc">
              A comprehensive cloud-based platform for storing and managing data. City of Masvingo Council
              Telemetry System is designed to adapt to your evolving needs with continuous enhancements and
              the latest features.
            </p>
          </div>
        </div>
        {overlayForm}
        <span className="credit-float">
          System Designed &amp; Managed by Hydrogeospatial Consultancy &copy;2025&ndash;2026
        </span>
      </div>
    );
  }

  // ── Main login page ──────────────────────────────────────────────────────
  return (
    <div className="page-wrapper" style={{ minHeight: "100vh", width: "100%", background: "#e0e5ec", overflow: "hidden", fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif", lineHeight: 1.6 }}>

      {/* Left: Info Panel */}
      <div className="info-panel">
        <div className="info-card">
          <h1 className="info-title">
            Welcome to <span className="accent">City of Masvingo Council</span> Telemetry System!
          </h1>
          <p className="info-desc">
            A comprehensive cloud-based platform for storing and managing data. City of Masvingo Council
            Telemetry System is designed to adapt to your evolving needs with continuous enhancements and
            the latest features.
          </p>
          <p className="info-desc">
            Supports LevelSensor network communications, simplifies setup, and eliminates the need to use
            email addresses. Upload Levelogger log files and manage all your data in one central location.
          </p>
          <div className="features-grid">
            <div className="feature-card">
              <div className="feature-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
              </div>
              <span>Receive alarm notifications</span>
            </div>
            <div className="feature-card">
              <div className="feature-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
              </div>
              <span>Secure data management</span>
            </div>
            <div className="feature-card">
              <div className="feature-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14M4.93 4.93a10 10 0 0 0 0 14.14" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07M8.46 8.46a5 5 0 0 0 0 7.07" />
                </svg>
              </div>
              <span>Remote device control</span>
            </div>
            <div className="feature-card">
              <div className="feature-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="3" width="7" height="7" rx="1" />
                  <rect x="14" y="3" width="7" height="7" rx="1" />
                  <rect x="3" y="14" width="7" height="7" rx="1" />
                  <rect x="14" y="14" width="7" height="7" rx="1" />
                </svg>
              </div>
              <span>Modern Dashboards</span>
            </div>
            <div className="feature-card">
              <div className="feature-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <ellipse cx="12" cy="5" rx="9" ry="3" />
                  <path d="M3 5v4c0 1.66 4.03 3 9 3s9-1.34 9-3V5" />
                  <path d="M3 9v4c0 1.66 4.03 3 9 3s9-1.34 9-3V9" />
                  <path d="M3 13v4c0 1.66 4.03 3 9 3s9-1.34 9-3v-4" />
                </svg>
              </div>
              <span>Cloud storage</span>
            </div>
            <div className="feature-card">
              <div className="feature-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              </div>
              <span>Multiple user support</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Login Panel */}
      <div className="login-panel">
        <div className="login-container">
          <div className="login-card">
            <div className="login-header">
              <div className="neu-icon logo-icon">
                <img
                  src="/logo.png"
                  alt="City of Masvingo Council"
                  className="council-logo"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                    const fallback = e.currentTarget.nextElementSibling as HTMLElement;
                    if (fallback) fallback.style.display = "flex";
                  }}
                />
                <div className="logo-fallback" style={{ display: "none" }}>
                  <span>CM</span>
                </div>
              </div>
              <h2>Welcome back</h2>
              <p>Please sign in to continue</p>
            </div>

            <form className="login-form" id="loginForm" onSubmit={handleLogin} noValidate>
              <div className="form-group">
                <div className="input-group neu-input">
                  <input
                    type="email"
                    id="email"
                    name="email"
                    required
                    autoComplete="email"
                    placeholder=" "
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <label htmlFor="email">Email address</label>
                  <div className="input-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                      <polyline points="22,6 12,13 2,6" />
                    </svg>
                  </div>
                </div>
              </div>

              <div className="form-group">
                <div className="input-group neu-input password-group">
                  <input
                    type="password"
                    id="password"
                    name="password"
                    required
                    autoComplete="current-password"
                    placeholder=" "
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <label htmlFor="password">Password</label>
                  <div className="input-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0110 0v4" />
                    </svg>
                  </div>
                </div>
              </div>

              <div className="form-options">
                <div className="remember-wrapper">
                  <input
                    type="checkbox"
                    id="remember"
                    name="remember"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  <label htmlFor="remember" className="checkbox-label">
                    <div className="neu-checkbox">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </div>
                    Remember me
                  </label>
                </div>
                <a
                  href="#"
                  className="forgot-link"
                  onClick={(e) => { e.preventDefault(); toast.info("Password reset feature coming soon"); }}
                >
                  Forgot password?
                </a>
              </div>

              <button
                type="submit"
                className={`neu-button login-btn${isSubmitting ? " loading" : ""}`}
                disabled={isSubmitting}
              >
                <span className="btn-text">Sign In</span>
                <div className="btn-loader">
                  <div className="neu-spinner"></div>
                </div>
              </button>
            </form>

            <div className="signup-link">
              <p>Don&apos;t have an account? <a href="#">Sign up</a></p>
            </div>
          </div>
        </div>
      </div>

      <span className="credit-float">
        System Designed &amp; Managed by Hydrogeospatial Consultancy &copy;2025&ndash;2026
      </span>
    </div>
  );
}
