import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { useUserRole } from "@/hooks/useUserRole";
import { useToast } from "@/hooks/use-toast";
import { User, Save, ArrowLeft, AlertCircle, CheckCircle2 } from "lucide-react";
import { Link } from "react-router-dom";
import { FadeIn } from "@/components/animations";

const POSITION_OPTIONS = [
  "Surveyor",
  "Senior Surveyor",
  "Supervisor",
  "Manager",
  "Admin Staff",
  "Field Operator",
  "Quality Control",
  "Other",
];

export default function Profile() {
  const { user } = useAuth();
  const { profile, loading, updateProfile } = useProfile();
  const { isAdmin } = useUserRole();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  
  const isOnboarding = searchParams.get("onboarding") === "true";
  
  const [fullName, setFullName] = useState("");
  const [position, setPosition] = useState("");
const [saving, setSaving] = useState(false);
  const [onboardingComplete, setOnboardingComplete] = useState(false);

  // Can edit position if: admin OR position is currently empty
  const canEditPosition = isAdmin || !profile?.position;

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || "");
      setPosition(profile.position || "");
    }
  }, [profile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validation for onboarding
    if (isOnboarding) {
      if (!fullName.trim()) {
        toast({
          title: "Error",
          description: "Nama lengkap wajib diisi",
          variant: "destructive",
        });
        return;
      }
      if (!position) {
        toast({
          title: "Error",
          description: "Jabatan wajib dipilih",
          variant: "destructive",
        });
        return;
      }
    }

    setSaving(true);

    const updates: { full_name?: string; position?: string } = {
      full_name: fullName,
    };

    // Only include position if user can edit it
    if (canEditPosition && position) {
      updates.position = position;
    }

    const { error } = await updateProfile(updates);

    if (error) {
      toast({
        title: "Error",
        description: "Gagal memperbarui profil",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Berhasil",
        description: "Profil berhasil diperbarui",
      });
      
      // Show back button after onboarding complete instead of auto-redirect
      if (isOnboarding) {
        setOnboardingComplete(true);
      }
    }

    setSaving(false);
  };

  if (loading) {
    return (
      <Layout>
        <div className="min-h-screen pt-24 pb-16 flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="min-h-screen pt-24 pb-16">
        <div className="container-custom max-w-2xl">
          <FadeIn>
            {!isOnboarding && (
              <Link to="/tools" className="inline-flex items-center text-muted-foreground hover:text-foreground mb-6">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Kembali ke Tools
              </Link>
            )}

            {isOnboarding && !onboardingComplete && (
              <div className="mb-6 p-4 bg-primary/10 rounded-lg border border-primary/20">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-primary mt-0.5" />
                  <div>
                    <h3 className="font-semibold text-primary">Selamat Datang!</h3>
                    <p className="text-sm text-muted-foreground">
                      Silakan lengkapi profil Anda terlebih dahulu sebelum melanjutkan.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {onboardingComplete && (
              <div className="mb-6 p-4 bg-green-500/10 rounded-lg border border-green-500/20">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-green-500 mt-0.5" />
                  <div className="flex-1">
                    <h3 className="font-semibold text-green-600 dark:text-green-400">Profil Berhasil Disimpan!</h3>
                    <p className="text-sm text-muted-foreground mb-3">
                      Anda sekarang dapat mengakses semua tools.
                    </p>
                    <Button onClick={() => navigate("/tools")} className="w-full sm:w-auto">
                      <ArrowLeft className="w-4 h-4 mr-2" />
                      Kembali ke Tools
                    </Button>
                  </div>
                </div>
              </div>
            )}

            <Card className="glass">
              <CardHeader>
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
                    <User className="w-8 h-8 text-primary" />
                  </div>
                  <div>
                    <CardTitle>{isOnboarding ? "Lengkapi Profil" : "Edit Profil"}</CardTitle>
                    <CardDescription>{user?.email}</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-6">
                  <div className="space-y-2">
                    <Label htmlFor="fullName">
                      Nama Lengkap {isOnboarding && <span className="text-destructive">*</span>}
                    </Label>
                    <Input
                      id="fullName"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Masukkan nama lengkap"
                      required={isOnboarding}
                    />
                    <p className="text-sm text-muted-foreground">
                      Nama ini akan ditampilkan pada laporan dan tugas yang Anda buat.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="position">
                      Jabatan {isOnboarding && <span className="text-destructive">*</span>}
                    </Label>
                    <Select
                      value={position}
                      onValueChange={setPosition}
                      disabled={!canEditPosition}
                      required={isOnboarding}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Pilih jabatan" />
                      </SelectTrigger>
                      <SelectContent>
                        {POSITION_OPTIONS.map((pos) => (
                          <SelectItem key={pos} value={pos}>
                            {pos}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {!canEditPosition && (
                      <p className="text-sm text-muted-foreground">
                        Jabatan hanya dapat diubah oleh admin.
                      </p>
                    )}
                    {canEditPosition && !profile?.position && (
                      <p className="text-sm text-muted-foreground">
                        Pilih jabatan Anda. Setelah dipilih, hanya admin yang dapat mengubahnya.
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label>Email</Label>
                    <Input value={user?.email || ""} disabled />
                    <p className="text-sm text-muted-foreground">
                      Email tidak dapat diubah.
                    </p>
                  </div>

                  <Button type="submit" disabled={saving} className="w-full">
                    <Save className="w-4 h-4 mr-2" />
                    {saving ? "Menyimpan..." : isOnboarding ? "Simpan dan Lanjutkan" : "Simpan Perubahan"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </FadeIn>
        </div>
      </div>
    </Layout>
  );
}
