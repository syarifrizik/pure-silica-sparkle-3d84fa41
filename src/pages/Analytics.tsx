import { useState, useEffect } from "react";
import { Layout } from "@/components/layout/Layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { supabase } from "@/integrations/supabase/client";
import { 
  ArrowLeft, 
  BarChart3, 
  Users, 
  Clock, 
  Ship, 
  ListTodo,
  CheckCircle2,
  TrendingUp,
  Loader2,
  ChevronRight
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { format, startOfMonth, endOfMonth } from "date-fns";
import { id } from "date-fns/locale";
import { FadeIn, StaggerContainer } from "@/components/animations";
import { motion } from "framer-motion";

interface AnalyticsData {
  attendanceThisMonth: number;
  attendanceTotal: number;
  tasksCompleted: number;
  tasksPending: number;
  reportsCompleted: number;
  reportsDraft: number;
  totalUsers?: number;
}

export default function Analytics() {
  const { user } = useAuth();
  const { isAdmin } = useUserRole();
  const navigate = useNavigate();
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchAnalytics();
    }
  }, [user, isAdmin]);

  const fetchAnalytics = async () => {
    if (!user) return;

    try {
      const monthStart = format(startOfMonth(new Date()), "yyyy-MM-dd");
      const monthEnd = format(endOfMonth(new Date()), "yyyy-MM-dd");

      // Fetch attendance data - this month
      let attendanceMonthQuery = supabase
        .from("attendance_records")
        .select("*", { count: "exact" })
        .gte("date", monthStart)
        .lte("date", monthEnd);

      // Fetch total attendance
      let attendanceTotalQuery = supabase
        .from("attendance_records")
        .select("*", { count: "exact" });

      if (!isAdmin) {
        attendanceMonthQuery = attendanceMonthQuery.eq("user_id", user.id);
        attendanceTotalQuery = attendanceTotalQuery.eq("user_id", user.id);
      }

      const { count: attendanceMonthCount } = await attendanceMonthQuery;
      const { count: attendanceTotalCount } = await attendanceTotalQuery;

      // Fetch tasks data
      let tasksCompletedQuery = supabase
        .from("tasks")
        .select("*", { count: "exact" })
        .eq("status", "done");

      let tasksPendingQuery = supabase
        .from("tasks")
        .select("*", { count: "exact" })
        .neq("status", "done");

      if (!isAdmin) {
        tasksCompletedQuery = tasksCompletedQuery.or(`created_by.eq.${user.id},assigned_to.eq.${user.id}`);
        tasksPendingQuery = tasksPendingQuery.or(`created_by.eq.${user.id},assigned_to.eq.${user.id}`);
      }

      const { count: completedCount } = await tasksCompletedQuery;
      const { count: pendingCount } = await tasksPendingQuery;

      // Fetch reports data
      let reportsCompletedQuery = supabase
        .from("draught_survey_reports")
        .select("*", { count: "exact" })
        .eq("status", "completed");

      let reportsDraftQuery = supabase
        .from("draught_survey_reports")
        .select("*", { count: "exact" })
        .eq("status", "draft");

      if (!isAdmin) {
        reportsCompletedQuery = reportsCompletedQuery.eq("created_by", user.id);
        reportsDraftQuery = reportsDraftQuery.eq("created_by", user.id);
      }

      const { count: reportsCompletedCount } = await reportsCompletedQuery;
      const { count: reportsDraftCount } = await reportsDraftQuery;

      // Get total users count for admin
      let totalUsers = undefined;
      if (isAdmin) {
        const { count } = await supabase
          .from("profiles")
          .select("*", { count: "exact" });
        totalUsers = count || 0;
      }

      setData({
        attendanceThisMonth: attendanceMonthCount || 0,
        attendanceTotal: attendanceTotalCount || 0,
        tasksCompleted: completedCount || 0,
        tasksPending: pendingCount || 0,
        reportsCompleted: reportsCompletedCount || 0,
        reportsDraft: reportsDraftCount || 0,
        totalUsers,
      });
    } catch (error) {
      console.error("Error fetching analytics:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="min-h-screen pt-24 pb-16 flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </Layout>
    );
  }

  const stats = [
    {
      title: "Total Kehadiran",
      value: data?.attendanceTotal || 0,
      description: `${data?.attendanceThisMonth || 0} bulan ini`,
      icon: Clock,
      color: "text-green-500",
      bgColor: "bg-green-500/10",
      href: "/tools/analytics/attendance",
    },
    {
      title: "Tasks Selesai",
      value: data?.tasksCompleted || 0,
      description: `${data?.tasksPending || 0} masih pending`,
      icon: CheckCircle2,
      color: "text-blue-500",
      bgColor: "bg-blue-500/10",
      href: "/tools/analytics/tasks",
    },
    {
      title: "Report Selesai",
      value: data?.reportsCompleted || 0,
      description: `${data?.reportsDraft || 0} draft`,
      icon: Ship,
      color: "text-primary",
      bgColor: "bg-primary/10",
      href: "/tools/analytics/reports",
    },
    ...(isAdmin
      ? [
          {
            title: "Total User",
            value: data?.totalUsers || 0,
            description: "Pengguna terdaftar",
            icon: Users,
            color: "text-purple-500",
            bgColor: "bg-purple-500/10",
            href: "/tools/admin/users",
          },
        ]
      : []),
  ];

  return (
    <Layout>
      <div className="min-h-screen pt-24 pb-16">
        <div className="container-custom">
          <FadeIn>
            <Link to="/tools" className="inline-flex items-center text-muted-foreground hover:text-foreground mb-6">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Kembali ke Tools
            </Link>

            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
              <div>
                <h1 className="text-3xl md:text-4xl font-display font-bold mb-2 flex items-center gap-3">
                  <BarChart3 className="w-8 h-8 text-primary" />
                  Analytics Dashboard
                </h1>
                <p className="text-muted-foreground">
                  {isAdmin ? "Ringkasan data seluruh tim" : "Ringkasan data Anda"}
                </p>
              </div>
            </div>
          </FadeIn>

          <StaggerContainer className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {stats.map((stat, index) => (
              <motion.div
                key={stat.title}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
              >
                <Card 
                  className="glass hover-lift cursor-pointer group"
                  onClick={() => navigate(stat.href)}
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm font-medium text-muted-foreground">
                        {stat.title}
                      </CardTitle>
                      <div className={`w-10 h-10 rounded-lg ${stat.bgColor} flex items-center justify-center`}>
                        <stat.icon className={`w-5 h-5 ${stat.color}`} />
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-end justify-between">
                      <div>
                        <div className="text-3xl font-bold">{stat.value}</div>
                        <p className="text-sm text-muted-foreground mt-1">
                          {stat.description}
                        </p>
                      </div>
                      <ChevronRight className="w-5 h-5 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </StaggerContainer>

          {/* Quick Actions */}
          <FadeIn delay={0.3}>
            <Card className="glass mt-8">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5" />
                  Akses Cepat
                </CardTitle>
                <CardDescription>
                  Navigasi ke fitur yang sering digunakan
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid sm:grid-cols-3 gap-4">
                  <Link to="/tools/attendance">
                    <div className="p-4 rounded-lg bg-muted/50 hover:bg-muted transition-colors cursor-pointer">
                      <Clock className="w-6 h-6 text-primary mb-2" />
                      <p className="font-medium">Attendance</p>
                      <p className="text-sm text-muted-foreground">Absensi harian</p>
                    </div>
                  </Link>
                  <Link to="/tools/tasks">
                    <div className="p-4 rounded-lg bg-muted/50 hover:bg-muted transition-colors cursor-pointer">
                      <ListTodo className="w-6 h-6 text-primary mb-2" />
                      <p className="font-medium">Tasks</p>
                      <p className="text-sm text-muted-foreground">Kelola tugas</p>
                    </div>
                  </Link>
                  <Link to="/tools/draught-survey">
                    <div className="p-4 rounded-lg bg-muted/50 hover:bg-muted transition-colors cursor-pointer">
                      <Ship className="w-6 h-6 text-primary mb-2" />
                      <p className="font-medium">Draught Survey</p>
                      <p className="text-sm text-muted-foreground">Laporan survey</p>
                    </div>
                  </Link>
                </div>
              </CardContent>
            </Card>
          </FadeIn>
        </div>
      </div>
    </Layout>
  );
}
