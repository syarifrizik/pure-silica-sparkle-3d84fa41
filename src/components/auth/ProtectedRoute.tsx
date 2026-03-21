import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { Loader2 } from "lucide-react";

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { user, loading: authLoading } = useAuth();
  const { profile, loading: profileLoading } = useProfile();
  const location = useLocation();

  if (authLoading || profileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  // Check if profile is incomplete (missing full_name or position)
  // Skip this check for the profile page itself
  // Only redirect if profile was actually loaded (not null due to fetch error)
  // Also check sessionStorage to avoid redirect loops
  if (location.pathname !== "/profile") {
    const onboardingDone = sessionStorage.getItem('onboarding_done');
    if (!onboardingDone && profile && (!profile.full_name || !profile.position)) {
      return <Navigate to="/profile?onboarding=true" state={{ from: location }} replace />;
    }
  } else {
    // Mark onboarding as done when user visits profile page
    if (profile?.full_name && profile?.position) {
      sessionStorage.setItem('onboarding_done', 'true');
    }
  }

  return <>{children}</>;
}
