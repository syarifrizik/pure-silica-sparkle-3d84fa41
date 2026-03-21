import { useState, useEffect } from "react";
import { Layout } from "@/components/layout/Layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import { useProfiles } from "@/hooks/useProfile";
import { useUserRole } from "@/hooks/useUserRole";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { 
  Plus, 
  ArrowLeft,
  Calendar,
  User,
  CheckCircle2,
  Circle,
  Clock,
  AlertTriangle,
  MessageSquare,
  Send,
  Trash2,
  Lock,
  Unlock,
  Users
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { format } from "date-fns";
import { id } from "date-fns/locale";
import { FadeIn } from "@/components/animations";
import { motion, AnimatePresence } from "framer-motion";

type TaskPriority = "low" | "medium" | "high" | "urgent";
type TaskStatus = "todo" | "in_progress" | "review" | "done";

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
  is_public: boolean;
}

interface TaskComment {
  id: string;
  task_id: string;
  user_id: string;
  content: string;
  created_at: string;
}

export default function Tasks() {
  const { user } = useAuth();
  const { profiles, getProfileName } = useProfiles();
  const { isAdmin } = useUserRole();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [newComment, setNewComment] = useState("");
  const [filter, setFilter] = useState<TaskStatus | "all">("all");

  // Form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignedTo, setAssignedTo] = useState<string>("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [isPublic, setIsPublic] = useState(false);
  const [formLoading, setFormLoading] = useState(false);

  // Check for task ID from URL query param
  useEffect(() => {
    const taskId = searchParams.get("task");
    if (taskId && tasks.length > 0) {
      const task = tasks.find(t => t.id === taskId);
      if (task) {
        setSelectedTask(task);
      }
    }
  }, [searchParams, tasks]);

  useEffect(() => {
    if (user) {
      fetchTasks();
    }
  }, [user]);

  useEffect(() => {
    if (selectedTask) {
      fetchComments(selectedTask.id);
    }
  }, [selectedTask]);

  const fetchTasks = async () => {
    try {
      const { data, error } = await supabase
        .from("tasks")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;
      setTasks((data as Task[]) || []);
    } catch (error) {
      console.error("Error fetching tasks:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchComments = async (taskId: string) => {
    try {
      const { data, error } = await supabase
        .from("task_comments")
        .select("*")
        .eq("task_id", taskId)
        .order("created_at", { ascending: true });

      if (error) throw error;
      setComments((data as TaskComment[]) || []);
    } catch (error) {
      console.error("Error fetching comments:", error);
    }
  };

  const handleCreateTask = async () => {
    if (!user || !title.trim()) return;
    setFormLoading(true);

    try {
      // Handle "all" assignment - set assigned_to to null but is_public to true
      const finalAssignedTo = assignedTo === "all" ? null : (assignedTo || null);
      const finalIsPublic = assignedTo === "all" ? true : isPublic;

      const { error } = await supabase.from("tasks").insert([{
        title: title.trim(),
        description: description.trim() || null,
        assigned_to: finalAssignedTo,
        created_by: user.id,
        due_date: dueDate || null,
        priority,
        status: "todo" as TaskStatus,
        is_public: finalIsPublic,
      }]);

      if (error) throw error;

      toast({
        title: "Task Created",
        description: "Task berhasil dibuat",
      });

      // Reset form
      setTitle("");
      setDescription("");
      setAssignedTo("");
      setDueDate("");
      setPriority("medium");
      setIsPublic(false);
      setDialogOpen(false);
      fetchTasks();
    } catch (error) {
      console.error("Error creating task:", error);
      toast({
        title: "Error",
        description: "Gagal membuat task",
        variant: "destructive",
      });
    } finally {
      setFormLoading(false);
    }
  };

  const handleUpdateStatus = async (taskId: string, newStatus: TaskStatus) => {
    try {
      const { error } = await supabase
        .from("tasks")
        .update({ status: newStatus })
        .eq("id", taskId);

      if (error) throw error;
      fetchTasks();
      
      // Update selected task if open
      if (selectedTask?.id === taskId) {
        setSelectedTask(prev => prev ? { ...prev, status: newStatus } : null);
      }
    } catch (error) {
      console.error("Error updating task:", error);
    }
  };

  const handleUpdateVisibility = async (taskId: string, newIsPublic: boolean) => {
    try {
      const { error } = await supabase
        .from("tasks")
        .update({ is_public: newIsPublic })
        .eq("id", taskId);

      if (error) throw error;
      fetchTasks();
      
      // Update selected task if open
      if (selectedTask?.id === taskId) {
        setSelectedTask(prev => prev ? { ...prev, is_public: newIsPublic } : null);
      }

      toast({
        title: newIsPublic ? "Task Made Public" : "Task Made Private",
        description: newIsPublic 
          ? "Task sekarang terlihat oleh semua tim" 
          : "Task sekarang hanya terlihat oleh pembuat dan penerima",
      });
    } catch (error) {
      console.error("Error updating task visibility:", error);
    }
  };

  const handleUpdateAssignment = async (taskId: string, newAssignedTo: string) => {
    try {
      const assignedTo = newAssignedTo === "all" ? null : newAssignedTo;
      const isPublicValue = newAssignedTo === "all" ? true : selectedTask?.is_public || false;

      const { error } = await supabase
        .from("tasks")
        .update({ 
          assigned_to: assignedTo,
          is_public: isPublicValue
        })
        .eq("id", taskId);

      if (error) throw error;
      fetchTasks();
      
      // Update selected task if open
      if (selectedTask?.id === taskId) {
        setSelectedTask(prev => prev ? { 
          ...prev, 
          assigned_to: assignedTo,
          is_public: isPublicValue
        } : null);
      }

      toast({
        title: "Assignment Updated",
        description: newAssignedTo === "all" 
          ? "Task sekarang ditugaskan ke semua tim" 
          : `Task ditugaskan ke ${getProfileName(newAssignedTo)}`,
      });
    } catch (error) {
      console.error("Error updating task assignment:", error);
      toast({
        title: "Error",
        description: "Gagal mengubah penugasan",
        variant: "destructive",
      });
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    const task = tasks.find(t => t.id === taskId);
    
    // Only allow delete if user is creator or admin
    if (!task || (task.created_by !== user?.id && !isAdmin)) {
      toast({
        title: "Tidak Diizinkan",
        description: "Hanya pembuat task atau admin yang dapat menghapus",
        variant: "destructive",
      });
      return;
    }

    try {
      const { error } = await supabase
        .from("tasks")
        .delete()
        .eq("id", taskId);

      if (error) throw error;

      toast({
        title: "Task Deleted",
        description: "Task berhasil dihapus",
      });

      setSelectedTask(null);
      fetchTasks();
    } catch (error) {
      console.error("Error deleting task:", error);
    }
  };

  const handleAddComment = async () => {
    if (!user || !selectedTask || !newComment.trim()) return;

    try {
      const { error } = await supabase.from("task_comments").insert([{
        task_id: selectedTask.id,
        user_id: user.id,
        content: newComment.trim(),
      }]);

      if (error) throw error;

      setNewComment("");
      fetchComments(selectedTask.id);
    } catch (error) {
      console.error("Error adding comment:", error);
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

  const getStatusIcon = (status: TaskStatus) => {
    switch (status) {
      case "todo": return <Circle className="w-4 h-4 text-muted-foreground" />;
      case "in_progress": return <Clock className="w-4 h-4 text-blue-500" />;
      case "review": return <AlertTriangle className="w-4 h-4 text-yellow-500" />;
      case "done": return <CheckCircle2 className="w-4 h-4 text-green-500" />;
    }
  };

  const canDeleteTask = (task: Task) => {
    return task.created_by === user?.id || isAdmin;
  };

  const canEditVisibility = (task: Task) => {
    return task.created_by === user?.id || isAdmin;
  };

  const filteredTasks = filter === "all" 
    ? tasks 
    : tasks.filter(t => t.status === filter);

  const tasksByStatus = {
    todo: tasks.filter(t => t.status === "todo"),
    in_progress: tasks.filter(t => t.status === "in_progress"),
    review: tasks.filter(t => t.status === "review"),
    done: tasks.filter(t => t.status === "done"),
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
        <div className="container-custom">
          <FadeIn>
            <Link to="/tools" className="inline-flex items-center text-muted-foreground hover:text-foreground mb-6">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Kembali ke Tools
            </Link>

            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
              <div>
                <h1 className="text-3xl md:text-4xl font-display font-bold mb-2">
                  Task Management
                </h1>
                <p className="text-muted-foreground">
                  Kelola tugas dan proyek tim Anda
                </p>
              </div>
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogTrigger asChild>
                  <Button>
                    <Plus className="w-4 h-4 mr-2" />
                    New Task
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md">
                  <DialogHeader>
                    <DialogTitle>Create New Task</DialogTitle>
                    <DialogDescription>
                      Tambahkan task baru untuk tim Anda
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 mt-4">
                    <div className="space-y-2">
                      <Label>Title *</Label>
                      <Input
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Task title..."
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Description</Label>
                      <Textarea
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Task description..."
                        rows={3}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Priority</Label>
                        <Select value={priority} onValueChange={(v) => setPriority(v as TaskPriority)}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="low">Low</SelectItem>
                            <SelectItem value="medium">Medium</SelectItem>
                            <SelectItem value="high">High</SelectItem>
                            <SelectItem value="urgent">Urgent</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Due Date</Label>
                        <Input
                          type="date"
                          value={dueDate}
                          onChange={(e) => setDueDate(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>Assign To</Label>
                      <Select value={assignedTo} onValueChange={setAssignedTo}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select team member" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">
                            <div className="flex items-center gap-2">
                              <Users className="w-4 h-4" />
                              All Team (Everyone)
                            </div>
                          </SelectItem>
                          {profiles.map((profile) => (
                            <SelectItem key={profile.id} value={profile.id}>
                              {profile.full_name || "Unnamed User"}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    
                    {/* Visibility Toggle */}
                    {assignedTo !== "all" && (
                      <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                        <div className="flex items-center gap-2">
                          {isPublic ? (
                            <Unlock className="w-4 h-4 text-green-500" />
                          ) : (
                            <Lock className="w-4 h-4 text-muted-foreground" />
                          )}
                          <div>
                            <p className="text-sm font-medium">
                              {isPublic ? "Public" : "Private"}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {isPublic 
                                ? "Terlihat oleh semua tim" 
                                : "Hanya pembuat & penerima"
                              }
                            </p>
                          </div>
                        </div>
                        <Switch
                          checked={isPublic}
                          onCheckedChange={setIsPublic}
                        />
                      </div>
                    )}

                    <Button 
                      className="w-full" 
                      onClick={handleCreateTask}
                      disabled={formLoading || !title.trim()}
                    >
                      {formLoading ? "Creating..." : "Create Task"}
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          </FadeIn>

          <Tabs defaultValue="kanban" className="space-y-6">
            <TabsList>
              <TabsTrigger value="kanban">Kanban</TabsTrigger>
              <TabsTrigger value="list">List</TabsTrigger>
            </TabsList>

            {/* Kanban View */}
            <TabsContent value="kanban">
              <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
                {(["todo", "in_progress", "review", "done"] as TaskStatus[]).map((status) => (
                  <div key={status} className="space-y-3">
                    <div className="flex items-center gap-2 font-medium">
                      {getStatusIcon(status)}
                      <span className="capitalize">{status.replace("_", " ")}</span>
                      <Badge variant="secondary" className="ml-auto">
                        {tasksByStatus[status].length}
                      </Badge>
                    </div>
                    <div className="space-y-2 min-h-[200px] p-2 bg-muted/30 rounded-lg">
                      <AnimatePresence>
                        {tasksByStatus[status].map((task) => {
                          const priorityInfo = getPriorityBadge(task.priority);
                          return (
                            <motion.div
                              key={task.id}
                              layout
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -10 }}
                            >
                              <Card 
                                className="cursor-pointer hover:shadow-md transition-shadow"
                                onClick={() => setSelectedTask(task)}
                              >
                                <CardContent className="p-3 space-y-2">
                                  <div className="flex items-start justify-between gap-2">
                                    <p className="font-medium text-sm line-clamp-2">{task.title}</p>
                                    {task.is_public ? (
                                      <Unlock className="w-3 h-3 text-green-500 flex-shrink-0" />
                                    ) : (
                                      <Lock className="w-3 h-3 text-muted-foreground flex-shrink-0" />
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className={`text-xs px-2 py-0.5 rounded ${priorityInfo.className}`}>
                                      {priorityInfo.label}
                                    </span>
                                    {task.due_date && (
                                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                                        <Calendar className="w-3 h-3" />
                                        {format(new Date(task.due_date), "dd MMM")}
                                      </span>
                                    )}
                                  </div>
                                  {task.assigned_to ? (
                                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                                      <User className="w-3 h-3" />
                                      {getProfileName(task.assigned_to)}
                                    </p>
                                  ) : task.is_public && (
                                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                                      <Users className="w-3 h-3" />
                                      All Team
                                    </p>
                                  )}
                                </CardContent>
                              </Card>
                            </motion.div>
                          );
                        })}
                      </AnimatePresence>
                    </div>
                  </div>
                ))}
              </div>
            </TabsContent>

            {/* List View */}
            <TabsContent value="list">
              <Card className="glass">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle>All Tasks</CardTitle>
                    <Select value={filter} onValueChange={(v) => setFilter(v as TaskStatus | "all")}>
                      <SelectTrigger className="w-[150px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All</SelectItem>
                        <SelectItem value="todo">To Do</SelectItem>
                        <SelectItem value="in_progress">In Progress</SelectItem>
                        <SelectItem value="review">Review</SelectItem>
                        <SelectItem value="done">Done</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {filteredTasks.map((task) => {
                      const priorityInfo = getPriorityBadge(task.priority);
                      return (
                        <div
                          key={task.id}
                          className="flex items-center gap-4 p-3 bg-muted/30 rounded-lg hover:bg-muted/50 cursor-pointer transition-colors"
                          onClick={() => setSelectedTask(task)}
                        >
                          {getStatusIcon(task.status)}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="font-medium truncate">{task.title}</p>
                              {task.is_public ? (
                                <Unlock className="w-3 h-3 text-green-500 flex-shrink-0" />
                              ) : (
                                <Lock className="w-3 h-3 text-muted-foreground flex-shrink-0" />
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              Created by {getProfileName(task.created_by)}
                              {task.assigned_to && ` → ${getProfileName(task.assigned_to)}`}
                              {!task.assigned_to && task.is_public && " → All Team"}
                            </p>
                          </div>
                          <span className={`text-xs px-2 py-0.5 rounded ${priorityInfo.className}`}>
                            {priorityInfo.label}
                          </span>
                          {task.due_date && (
                            <span className="text-xs text-muted-foreground hidden sm:flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {format(new Date(task.due_date), "dd MMM")}
                            </span>
                          )}
                        </div>
                      );
                    })}
                    {filteredTasks.length === 0 && (
                      <p className="text-center text-muted-foreground py-8">
                        No tasks found
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          {/* Task Detail Dialog */}
          <Dialog open={!!selectedTask} onOpenChange={(open) => !open && setSelectedTask(null)}>
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
              {selectedTask && (
                <>
                  <DialogHeader>
                    <div className="flex items-start justify-between gap-4">
                      <DialogTitle className="text-xl">{selectedTask.title}</DialogTitle>
                      {canDeleteTask(selectedTask) && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:text-destructive"
                          onClick={() => handleDeleteTask(selectedTask.id)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </DialogHeader>

                  <div className="space-y-4 mt-4">
                    {selectedTask.description && (
                      <p className="text-muted-foreground">{selectedTask.description}</p>
                    )}

                    {/* Visibility Toggle in Detail */}
                    {canEditVisibility(selectedTask) && (
                      <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                        <div className="flex items-center gap-2">
                          {selectedTask.is_public ? (
                            <Unlock className="w-4 h-4 text-green-500" />
                          ) : (
                            <Lock className="w-4 h-4 text-muted-foreground" />
                          )}
                          <div>
                            <p className="text-sm font-medium">
                              {selectedTask.is_public ? "Public" : "Private"}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {selectedTask.is_public 
                                ? "Terlihat oleh semua tim" 
                                : "Hanya pembuat & penerima"
                              }
                            </p>
                          </div>
                        </div>
                        <Switch
                          checked={selectedTask.is_public}
                          onCheckedChange={(checked) => handleUpdateVisibility(selectedTask.id, checked)}
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <p className="text-muted-foreground mb-1">Status</p>
                        <Select 
                          value={selectedTask.status} 
                          onValueChange={(v) => handleUpdateStatus(selectedTask.id, v as TaskStatus)}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="todo">To Do</SelectItem>
                            <SelectItem value="in_progress">In Progress</SelectItem>
                            <SelectItem value="review">Review</SelectItem>
                            <SelectItem value="done">Done</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <p className="text-muted-foreground mb-1">Priority</p>
                        <Badge className={getPriorityBadge(selectedTask.priority).className}>
                          {getPriorityBadge(selectedTask.priority).label}
                        </Badge>
                      </div>
                      <div>
                        <p className="text-muted-foreground mb-1">Created by</p>
                        <p className="font-medium">{getProfileName(selectedTask.created_by)}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground mb-1">Assigned to</p>
                        {(selectedTask.created_by === user?.id || isAdmin) ? (
                          <Select 
                            value={selectedTask.assigned_to || "all"} 
                            onValueChange={(v) => handleUpdateAssignment(selectedTask.id, v)}
                          >
                            <SelectTrigger className="h-8">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all">
                                <div className="flex items-center gap-2">
                                  <Users className="w-4 h-4" />
                                  All Team
                                </div>
                              </SelectItem>
                              {profiles.map((profile) => (
                                <SelectItem key={profile.id} value={profile.id}>
                                  {profile.full_name || "Unnamed User"}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <p className="font-medium">
                            {selectedTask.assigned_to 
                              ? getProfileName(selectedTask.assigned_to) 
                              : selectedTask.is_public 
                                ? "All Team" 
                                : "-"
                            }
                          </p>
                        )}
                      </div>
                      {selectedTask.due_date && (
                        <div>
                          <p className="text-muted-foreground mb-1">Due date</p>
                          <p className="font-medium">
                            {format(new Date(selectedTask.due_date), "dd MMMM yyyy", { locale: id })}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Comments Section */}
                    <div className="border-t pt-4">
                      <h4 className="font-medium flex items-center gap-2 mb-3">
                        <MessageSquare className="w-4 h-4" />
                        Comments ({comments.length})
                      </h4>
                      <div className="space-y-3 max-h-[200px] overflow-y-auto mb-3">
                        {comments.map((comment) => (
                          <div key={comment.id} className="bg-muted/50 rounded-lg p-3">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="font-medium text-sm">
                                {getProfileName(comment.user_id)}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {format(new Date(comment.created_at), "dd MMM HH:mm")}
                              </span>
                            </div>
                            <p className="text-sm">{comment.content}</p>
                          </div>
                        ))}
                        {comments.length === 0 && (
                          <p className="text-sm text-muted-foreground text-center py-4">
                            No comments yet
                          </p>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <Input
                          value={newComment}
                          onChange={(e) => setNewComment(e.target.value)}
                          placeholder="Add a comment..."
                          onKeyDown={(e) => e.key === "Enter" && handleAddComment()}
                        />
                        <Button size="icon" onClick={handleAddComment} disabled={!newComment.trim()}>
                          <Send className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </Layout>
  );
}
