import { Navigate, useLocation } from "react-router-dom";
import { useProfile } from "@/hooks/useProfile";
import { Loader2 } from "lucide-react";

interface OnboardingCheckProps {
  children: React.ReactNode;
}

export function OnboardingCheck({ children }: OnboardingCheckProps) {
  const { profile, loading } = useProfile();
  const location = useLocation();

  // Don't check onboarding on the profile page itself
  if (location.pathname === "/profile") {
    return <>{children}</>;
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  // Check if profile is incomplete (missing full_name or position)
  const isProfileIncomplete = !profile?.full_name || !profile?.position;

  if (isProfileIncomplete) {
    return <Navigate to="/profile?onboarding=true" state={{ from: location }} replace />;
  }

  return <>{children}</>;
}
