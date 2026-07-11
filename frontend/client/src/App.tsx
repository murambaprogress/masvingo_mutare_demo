import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch, Router as WouterRouter, useLocation } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import RequireAuth from "./components/RequireAuth";
import { ReactNode, useEffect } from "react";

// User Portal Pages
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import ProjectView from "./pages/ProjectView";
import AccountSettings from "./pages/AccountSettings";
import Alarms from "./pages/Alarms";
import Members from "./pages/Members";
import AlarmNotificationRecipients from "./pages/AlarmNotificationRecipients";
import Operations from "./pages/Operations";
import Analytics from "./pages/Analytics";
import Alerts from "./pages/Alerts";
import Reports from "./pages/Reports";

// Admin Portal Pages
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminUsers from "./pages/admin/AdminUsers";
import AdminProjects from "./pages/admin/AdminProjects";
import AdminDevices from "./pages/admin/AdminDevices";
import AdminAlarms from "./pages/admin/AdminAlarms";
import AdminSubscriptions from "./pages/admin/AdminSubscriptions";
import AdminSettings from "./pages/admin/AdminSettings";

// Redirect viewer accounts away from restricted pages
function ViewerRestrictedRoute({ children }: { children: ReactNode }) {
  const [, setLocation] = useLocation();
  const { isViewer } = useAuth();

  useEffect(() => {
    if (isViewer) {
      setLocation("/dashboard");
    }
  }, [isViewer, setLocation]);

  if (isViewer) return null;

  return <>{children}</>;
}

function DisabledProjectsRoute() {
  const [, setLocation] = useLocation();
  setTimeout(() => setLocation("/dashboard"), 0);
  return null;
}

function DisabledRegisterRoute() {
  const [, setLocation] = useLocation();
  setTimeout(() => setLocation("/"), 0);
  return null;
}


function AppRoutes() {
  return (
    <Switch>
      {/* Root redirects to login */}
      <Route path="/">
        {() => { window.location.replace('/login'); return null; }}
      </Route>

      {/* Login Route */}
      <Route path="/login">
        <Login />
      </Route>
      
      {/* User Portal Routes */}
      <Route path="/dashboard">
        <RequireAuth>
          <Dashboard />
        </RequireAuth>
      </Route>
      <Route path="/operations">
        <RequireAuth>
          <Operations />
        </RequireAuth>
      </Route>
      <Route path="/analytics">
        <RequireAuth>
          <Analytics />
        </RequireAuth>
      </Route>
      <Route path="/alerts">
        <RequireAuth>
          <Alerts />
        </RequireAuth>
      </Route>
      <Route path="/reports">
        <RequireAuth>
          <Reports />
        </RequireAuth>
      </Route>
      <Route path="/projects">
        <RequireAuth>
          <DisabledProjectsRoute />
        </RequireAuth>
      </Route>
      <Route path="/project/:id">
        <RequireAuth>
          <ProjectView />
        </RequireAuth>
      </Route>
      <Route path="/account-settings">
        <RequireAuth>
          <AccountSettings />
        </RequireAuth>
      </Route>
      <Route path="/alarms">
        <RequireAuth>
          <Alarms />
        </RequireAuth>
      </Route>
      <Route path="/members">
        <RequireAuth>
          <ViewerRestrictedRoute>
            <Members />
          </ViewerRestrictedRoute>
        </RequireAuth>
      </Route>
      <Route path="/alarm-notification-recipients">
        <RequireAuth>
          <ViewerRestrictedRoute>
            <AlarmNotificationRecipients />
          </ViewerRestrictedRoute>
        </RequireAuth>
      </Route>
      
      {/* Admin Portal Routes */}
      <Route path="/admin">
        <RequireAuth requireAdmin>
          <AdminDashboard />
        </RequireAuth>
      </Route>
      <Route path="/admin/users">
        <RequireAuth requireAdmin>
          <AdminUsers />
        </RequireAuth>
      </Route>
      <Route path="/admin/projects">
        <RequireAuth requireAdmin>
          <AdminProjects />
        </RequireAuth>
      </Route>
      <Route path="/admin/devices">
        <RequireAuth requireAdmin>
          <AdminDevices />
        </RequireAuth>
      </Route>
      <Route path="/admin/alarms">
        <RequireAuth requireAdmin>
          <AdminAlarms />
        </RequireAuth>
      </Route>
      {/* Subscriptions temporarily disabled
      <Route path="/admin/subscriptions">
        <RequireAuth requireAdmin>
          <AdminSubscriptions />
        </RequireAuth>
      </Route>
      */}
      <Route path="/admin/settings">
        <RequireAuth requireAdmin>
          <AdminSettings />
        </RequireAuth>
      </Route>
      
      {/* Fallback Routes */}
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light" switchable={true}>
        <AuthProvider>
          <TooltipProvider>
            <Toaster />
            <WouterRouter>
              <AppRoutes />
            </WouterRouter>
          </TooltipProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
