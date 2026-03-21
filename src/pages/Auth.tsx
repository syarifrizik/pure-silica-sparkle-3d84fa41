import { useState, useEffect, useCallback } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Mail, Lock, ArrowLeft, ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";

const MAX_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 60;

export default function Auth() {
  const { user, signIn, signUp, loading: authLoading } = useAuth();
  const location = useLocation();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutEnd, setLockoutEnd] = useState<number | null>(null);
  const [countdown, setCountdown] = useState(0);

  const from = (location.state as { from?: { pathname: string } })?.from?.pathname || "/tools";

  // Countdown timer
  useEffect(() => {
    if (!lockoutEnd) { setCountdown(0); return; }
    const tick = () => {
      const remaining = Math.ceil((lockoutEnd - Date.now()) / 1000);
      if (remaining <= 0) {
        setLockoutEnd(null);
        setFailedAttempts(0);
        setCountdown(0);
      } else {
        setCountdown(remaining);
      }
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [lockoutEnd]);

  const isLockedOut = lockoutEnd !== null && Date.now() < lockoutEnd;
  const remainingAttempts = MAX_ATTEMPTS - failedAttempts;

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (user) {
    return <Navigate to={from} replace />;
  }

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLockedOut) return;

    setLoading(true);
    const { error } = await signIn(email, password);

    if (error) {
      const newAttempts = failedAttempts + 1;
      setFailedAttempts(newAttempts);

      if (newAttempts >= MAX_ATTEMPTS) {
        const end = Date.now() + LOCKOUT_SECONDS * 1000;
        setLockoutEnd(end);
        toast({
          title: "Terlalu banyak percobaan",
          description: `Akun dikunci selama ${LOCKOUT_SECONDS} detik. Coba lagi nanti.`,
          variant: "destructive",
        });
      } else {
        toast({
          title: "Login Gagal",
          description: newAttempts >= 3
            ? `${error.message} — Sisa ${MAX_ATTEMPTS - newAttempts} percobaan`
            : error.message,
          variant: "destructive",
        });
      }
    } else {
      setFailedAttempts(0);
      setLockoutEnd(null);
      toast({
        title: "Welcome back!",
        description: "You have successfully logged in.",
      });
    }

    setLoading(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <div className="p-4">
        <Link 
          to="/" 
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </Link>
      </div>

      <div className="flex-1 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="w-full max-w-md"
        >
          <Card className="glass-strong border-border/50">
            <CardHeader className="text-center">
              <div className="mx-auto mb-4">
                <img 
                  src="https://ik.imagekit.io/biajcse64/Silica%20Jayaraya%20Mineral%20(SJM)/Logo%20SJM.webp?updatedAt=1767527912016"
                  alt="Silica Jayaraya Mineral"
                  className="w-12 h-12 object-contain"
                />
              </div>
              <CardTitle className="text-2xl font-display">Staff Portal</CardTitle>
              <CardDescription>
                Login to access internal tools and reports
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSignIn} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="login-email">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="login-email"
                      type="email"
                      placeholder="email@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-10"
                      required
                      disabled={isLockedOut}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="login-password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="login-password"
                      type="password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-10"
                      required
                      disabled={isLockedOut}
                    />
                  </div>
                </div>

                {/* Lockout warning */}
                {isLockedOut && (
                  <div className="flex items-center gap-2 p-3 rounded-md bg-destructive/10 text-destructive text-sm">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>Terlalu banyak percobaan. Coba lagi dalam <strong>{countdown}</strong> detik.</span>
                  </div>
                )}

                {/* Remaining attempts warning */}
                {!isLockedOut && failedAttempts >= 3 && (
                  <p className="text-xs text-destructive text-center">
                    Sisa {remainingAttempts} percobaan sebelum akun dikunci sementara
                  </p>
                )}

                <Button type="submit" className="w-full" disabled={loading || isLockedOut}>
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Signing in...
                    </>
                  ) : isLockedOut ? (
                    <>
                      <ShieldAlert className="w-4 h-4 mr-2" />
                      Dikunci ({countdown}s)
                    </>
                  ) : (
                    "Sign In"
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
