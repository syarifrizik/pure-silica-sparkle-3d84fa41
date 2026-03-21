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
  CheckCircle2, 
  Filter,
  Loader2,
  Circle,
  Clock,
  AlertTriangle,
  ExternalLink
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { id } from "date-fns/locale";
import { FadeIn } from "@/components/animations";

type TaskStatus = "todo" | "in_progress" | "review" | "done";
type TaskPriority = "low" | "medium" | "high" | "urgent";

interface Task {
  id: string;
  title: string;
  description: string | null;
  assigned_to: string | null;
  created_by: string;
  due_date: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  created_at: string;
}

export default function AnalyticsTasks() {
  const { user } = useAuth();
  const { isAdmin } = useUserRole();
  const { profiles, getProfileName } = useProfiles();
  const navigate = useNavigate();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>("done");
  const [filterUser, setFilterUser] = useState<string>("all");

  useEffect(() => {
    if (user) {
      fetchTasks();
    }
  }, [user, isAdmin, filterStatus, filterUser]);

  const fetchTasks = async () => {
    if (!user) return;
    setLoading(true);

    try {
      let query = supabase
        .from("tasks")
        .select("*")
        .order("created_at", { ascending: false });

      // Status filter
      if (filterStatus !== "all") {
        query = query.eq("status", filterStatus as TaskStatus);
      }

      // User filter
      if (!isAdmin) {
        query = query.or(`created_by.eq.${user.id},assigned_to.eq.${user.id}`);
      } else if (filterUser !== "all") {
        query = query.or(`created_by.eq.${filterUser},assigned_to.eq.${filterUser}`);
      }

      const { data, error } = await query;

      if (error) throw error;
      setTasks((data as Task[]) || []);
    } catch (error) {
      console.error("Error fetching tasks:", error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusIcon = (status: TaskStatus) => {
    switch (status) {
      case "todo": return <Circle className="w-4 h-4 text-muted-foreground" />;
      case "in_progress": return <Clock className="w-4 h-4 text-blue-500" />;
      case "review": return <AlertTriangle className="w-4 h-4 text-yellow-500" />;
      case "done": return <CheckCircle2 className="w-4 h-4 text-green-500" />;
    }
  };

  const getPriorityBadge = (priority: TaskPriority) => {
    const variants: Record<TaskPriority, { label: string; className: string }> = {
      low: { label: "Low", className: "bg-gray-500/20 text-gray-500" },
      medium: { label: "Medium", className: "bg-blue-500/20 text-blue-500" },
      high: { label: "High", className: "bg-orange-500/20 text-orange-500" },
      urgent: { label: "Urgent", className: "bg-red-500/20 text-red-500" },
    };
    return variants[priority];
  };

  // Summary stats
  const statusCounts = {
    todo: tasks.filter(t => t.status === "todo").length,
    in_progress: tasks.filter(t => t.status === "in_progress").length,
    review: tasks.filter(t => t.status === "review").length,
    done: tasks.filter(t => t.status === "done").length,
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
                  <CheckCircle2 className="w-8 h-8 text-primary" />
                  Riwayat Tasks
                </h1>
                <p className="text-muted-foreground">
                  {isAdmin ? "Data tasks seluruh tim" : "Data tasks Anda"}
                </p>
              </div>
            </div>
          </FadeIn>

          {/* Summary Cards */}
          <FadeIn delay={0.1}>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <Card className="glass">
                <CardContent className="p-4">
                  <div className="flex items-center gap-2">
                    <Circle className="w-4 h-4 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">To Do</span>
                  </div>
                  <p className="text-2xl font-bold mt-1">{statusCounts.todo}</p>
                </CardContent>
              </Card>
              <Card className="glass">
                <CardContent className="p-4">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-blue-500" />
                    <span className="text-sm text-muted-foreground">In Progress</span>
                  </div>
                  <p className="text-2xl font-bold mt-1">{statusCounts.in_progress}</p>
                </CardContent>
              </Card>
              <Card className="glass">
                <CardContent className="p-4">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-yellow-500" />
                    <span className="text-sm text-muted-foreground">Review</span>
                  </div>
                  <p className="text-2xl font-bold mt-1">{statusCounts.review}</p>
                </CardContent>
              </Card>
              <Card className="glass">
                <CardContent className="p-4">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-green-500" />
                    <span className="text-sm text-muted-foreground">Done</span>
                  </div>
                  <p className="text-2xl font-bold mt-1">{statusCounts.done}</p>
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
                      <SelectItem value="todo">To Do</SelectItem>
                      <SelectItem value="in_progress">In Progress</SelectItem>
                      <SelectItem value="review">Review</SelectItem>
                      <SelectItem value="done">Done</SelectItem>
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

          {/* Tasks List */}
          <FadeIn delay={0.3}>
            <Card className="glass">
              <CardHeader>
                <CardTitle>Daftar Tasks</CardTitle>
                <CardDescription>{tasks.length} tasks</CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="w-8 h-8 animate-spin text-primary" />
                  </div>
                ) : tasks.length > 0 ? (
                  <div className="space-y-2">
                    {tasks.map((task) => {
                      const priorityInfo = getPriorityBadge(task.priority);
                      return (
                        <div
                          key={task.id}
                          className="flex items-center justify-between p-4 bg-muted/30 rounded-lg cursor-pointer hover:bg-muted/50 transition-colors"
                          onClick={() => navigate(`/tools/tasks?task=${task.id}`)}
                        >
                          <div className="flex items-center gap-4">
                            {getStatusIcon(task.status)}
                            <div>
                              <p className="font-medium">{task.title}</p>
                              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <span>by {getProfileName(task.created_by)}</span>
                                {task.assigned_to && (
                                  <span>→ {getProfileName(task.assigned_to)}</span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`text-xs px-2 py-0.5 rounded ${priorityInfo.className}`}>
                              {priorityInfo.label}
                            </span>
                            <ExternalLink className="w-4 h-4 text-muted-foreground" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-center text-muted-foreground py-12">
                    Tidak ada tasks ditemukan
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
