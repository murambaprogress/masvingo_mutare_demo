import { ReactNode, useEffect } from "react";
import { useLocation } from "wouter";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

export default function RequireAuth({
  children,
  requireAdmin = false,
}: {
  children: ReactNode;
  requireAdmin?: boolean;
}) {
  const [, setLocation] = useLocation();
  const { isAuthenticated, isAdmin, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading) return;

    if (!isAuthenticated) {
      setLocation("/");
      return;
    }

    // Redirect non-admins away from admin routes
    if (requireAdmin && !isAdmin) {
      setLocation("/dashboard");
    }
  }, [isAuthenticated, isAdmin, isLoading, requireAdmin, setLocation]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="flex items-center gap-3 text-[#0C2340]">
          <Loader2 className="w-5 h-5 animate-spin text-[#0066A1]" />
          <span className="text-sm">Loading…</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="flex items-center gap-3 text-[#0C2340]">
          <Loader2 className="w-5 h-5 animate-spin text-[#0066A1]" />
          <span className="text-sm">Redirecting to login…</span>
        </div>
      </div>
    );
  }

  if (requireAdmin && !isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="flex items-center gap-3 text-[#0C2340]">
          <Loader2 className="w-5 h-5 animate-spin text-[#0066A1]" />
          <span className="text-sm">Redirecting…</span>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
