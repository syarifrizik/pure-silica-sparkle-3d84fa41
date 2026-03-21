import { useState, useEffect } from "react";
import { Layout } from "@/components/layout/Layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { useProfiles } from "@/hooks/useProfile";
import { supabase } from "@/integrations/supabase/client";
import { 
  ArrowLeft, 
  Ship, 
  Filter,
  Loader2,
  FileCheck,
  FileEdit,
  ExternalLink
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { id } from "date-fns/locale";
import { FadeIn } from "@/components/animations";

type ReportStatus = "draft" | "completed";

interface DraughtSurveyReport {
  id: string;
  vessel_name: string;
  port: string | null;
  created_by: string;
  created_at: string;
  status: ReportStatus;
  cargo_loaded_discharged: number | null;
}

export default function AnalyticsReports() {
  const { user } = useAuth();
  const { isAdmin } = useUserRole();
  const { profiles, getProfileName } = useProfiles();
  const navigate = useNavigate();
  const [reports, setReports] = useState<DraughtSurveyReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>("completed");
  const [filterUser, setFilterUser] = useState<string>("all");

  useEffect(() => {
    if (user) {
      fetchReports();
    }
  }, [user, isAdmin, filterStatus, filterUser]);

  const fetchReports = async () => {
    if (!user) return;
    setLoading(true);

    try {
      let query = supabase
        .from("draught_survey_reports")
        .select("id, vessel_name, port, created_by, created_at, status, cargo_loaded_discharged")
        .order("created_at", { ascending: false });

      // Status filter
      if (filterStatus !== "all") {
        query = query.eq("status", filterStatus as ReportStatus);
      }

      // User filter
      if (!isAdmin) {
        query = query.eq("created_by", user.id);
      } else if (filterUser !== "all") {
        query = query.eq("created_by", filterUser);
      }

      const { data, error } = await query;

      if (error) throw error;
      setReports((data as DraughtSurveyReport[]) || []);
    } catch (error) {
      console.error("Error fetching reports:", error);
    } finally {
      setLoading(false);
    }
  };

  // Summary stats
  const statusCounts = {
    completed: reports.filter(r => r.status === "completed").length,
    draft: reports.filter(r => r.status === "draft").length,
  };

  return (
    <Layout>
      <div className="min-h-screen pt-24 pb-16">
        <div className="container-custom">
          <FadeIn>
            <Link to="/tools/analytics" className="inline-flex items-center text-muted-foreground hover:text-foreground mb-6">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Kembali ke Analytics
            </Link>

            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
              <div>
                <h1 className="text-3xl md:text-4xl font-display font-bold mb-2 flex items-center gap-3">
                  <Ship className="w-8 h-8 text-primary" />
                  Riwayat Reports
                </h1>
                <p className="text-muted-foreground">
                  {isAdmin ? "Data laporan seluruh tim" : "Data laporan Anda"}
                </p>
              </div>
            </div>
          </FadeIn>

          {/* Summary Cards */}
          <FadeIn delay={0.1}>
            <div className="grid grid-cols-2 gap-4 mb-6">
              <Card className="glass">
                <CardContent className="p-4">
                  <div className="flex items-center gap-2">
                    <FileCheck className="w-4 h-4 text-green-500" />
                    <span className="text-sm text-muted-foreground">Completed</span>
                  </div>
                  <p className="text-2xl font-bold mt-1">{statusCounts.completed}</p>
                </CardContent>
              </Card>
              <Card className="glass">
                <CardContent className="p-4">
                  <div className="flex items-center gap-2">
                    <FileEdit className="w-4 h-4 text-yellow-500" />
                    <span className="text-sm text-muted-foreground">Draft</span>
                  </div>
                  <p className="text-2xl font-bold mt-1">{statusCounts.draft}</p>
                </CardContent>
              </Card>
            </div>
          </FadeIn>

          {/* Filters */}
          <FadeIn delay={0.2}>
            <Card className="glass mb-6">
              <CardContent className="p-4">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    <Filter className="w-4 h-4 text-muted-foreground" />
                    <span className="text-sm font-medium">Filter:</span>
                  </div>

                  <Select value={filterStatus} onValueChange={setFilterStatus}>
                    <SelectTrigger className="w-[150px]">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua Status</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                      <SelectItem value="draft">Draft</SelectItem>
                    </SelectContent>
                  </Select>

                  {isAdmin && (
                    <Select value={filterUser} onValueChange={setFilterUser}>
                      <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="Pengguna" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Semua Pengguna</SelectItem>
                        {profiles.map((profile) => (
                          <SelectItem key={profile.id} value={profile.id}>
                            {profile.full_name || "Unnamed User"}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              </CardContent>
            </Card>
          </FadeIn>

          {/* Reports List */}
          <FadeIn delay={0.3}>
            <Card className="glass">
              <CardHeader>
                <CardTitle>Daftar Reports</CardTitle>
                <CardDescription>{reports.length} reports</CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="w-8 h-8 animate-spin text-primary" />
                  </div>
                ) : reports.length > 0 ? (
                  <div className="space-y-2">
                    {reports.map((report) => (
                      <div
                        key={report.id}
                        className="flex items-center justify-between p-4 bg-muted/30 rounded-lg cursor-pointer hover:bg-muted/50 transition-colors"
                        onClick={() => navigate(`/tools/draught-survey/${report.id}`)}
                      >
                        <div className="flex items-center gap-4">
                          <div className="hidden sm:flex flex-col items-center justify-center w-12 h-12 bg-primary/10 rounded-lg">
                            <Ship className="w-6 h-6 text-primary" />
                          </div>
                          <div>
                            <p className="font-medium">{report.vessel_name}</p>
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              {report.port && <span>{report.port}</span>}
                              <span>•</span>
                              <span>by {getProfileName(report.created_by)}</span>
                              <span>•</span>
                              <span>{format(new Date(report.created_at), "dd MMM yyyy", { locale: id })}</span>
                            </div>
                            {report.cargo_loaded_discharged && (
                              <p className="text-sm text-primary font-medium">
                                Cargo: {report.cargo_loaded_discharged.toLocaleString()} MT
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={report.status === "completed" ? "default" : "secondary"}>
                            {report.status === "completed" ? "Completed" : "Draft"}
                          </Badge>
                          <ExternalLink className="w-4 h-4 text-muted-foreground" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-center text-muted-foreground py-12">
                    Tidak ada laporan ditemukan
                  </p>
                )}
              </CardContent>
            </Card>
          </FadeIn>
        </div>
      </div>
    </Layout>
  );
}
