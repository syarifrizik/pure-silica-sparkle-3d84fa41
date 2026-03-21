import { useState, useEffect } from "react";
import { Layout } from "@/components/layout/Layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { 
  Clock, 
  MapPin, 
  LogIn, 
  LogOut, 
  Calendar,
  ArrowLeft,
  CheckCircle2,
  FileText,
  ClipboardList,
  ExternalLink,
  ChevronLeft,
  ChevronRight
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, isToday, startOfWeek, endOfWeek, eachWeekOfInterval, isWithinInterval } from "date-fns";
import { id } from "date-fns/locale";
import { FadeIn } from "@/components/animations";
import { motion } from "framer-motion";
import { CalendarNavigation } from "@/components/calendar/CalendarNavigation";

type AttendanceStatus = "present" | "sick" | "leave" | "permit";

interface AttendanceRecord {
  id: string;
  user_id: string;
  check_in_time: string | null;
  check_out_time: string | null;
  status: AttendanceStatus;
  location_lat: number | null;
  location_lng: number | null;
  location_name: string | null;
  notes: string | null;
  date: string;
  created_at: string;
}

interface Task {
  id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  status: string;
  priority: string;
  assigned_to: string | null;
  created_by: string;
}

interface CalendarNote {
  id: string;
  date: string;
  user_id: string | null;
  note: string | null;
  color: string | null;
  created_by: string;
}

export default function Attendance() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [todayRecord, setTodayRecord] = useState<AttendanceRecord | null>(null);
  const [monthRecords, setMonthRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<AttendanceStatus>("present");
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedRecord, setSelectedRecord] = useState<AttendanceRecord | null>(null);
  const [editNotes, setEditNotes] = useState("");
  
  // Calendar integration state
  const [tasks, setTasks] = useState<Task[]>([]);
  const [calendarNotes, setCalendarNotes] = useState<CalendarNote[]>([]);
  const [selectedDateInfo, setSelectedDateInfo] = useState<{
    date: Date;
    attendance: AttendanceRecord | null;
    tasks: Task[];
    notes: CalendarNote[];
  } | null>(null);

  useEffect(() => {
    if (user) {
      fetchAttendance();
      fetchTasks();
      fetchCalendarNotes();
    }
  }, [user, currentMonth]);

  const fetchAttendance = async () => {
    if (!user) return;
    
    try {
      const today = format(new Date(), "yyyy-MM-dd");
      
      // Fetch today's record
      const { data: todayData } = await supabase
        .from("attendance_records")
        .select("*")
        .eq("user_id", user.id)
        .eq("date", today)
        .single();

      setTodayRecord(todayData as AttendanceRecord | null);

      // Fetch month records
      const monthStart = format(startOfMonth(currentMonth), "yyyy-MM-dd");
      const monthEnd = format(endOfMonth(currentMonth), "yyyy-MM-dd");

      const { data: monthData } = await supabase
        .from("attendance_records")
        .select("*")
        .eq("user_id", user.id)
        .gte("date", monthStart)
        .lte("date", monthEnd)
        .order("date", { ascending: true });

      setMonthRecords((monthData as AttendanceRecord[]) || []);
    } catch (error) {
      console.error("Error fetching attendance:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchTasks = async () => {
    if (!user) return;
    
    try {
      const monthStart = format(startOfMonth(currentMonth), "yyyy-MM-dd");
      const monthEnd = format(endOfMonth(currentMonth), "yyyy-MM-dd");
      
      const { data, error } = await supabase
        .from("tasks")
        .select("*")
        .or(`assigned_to.eq.${user.id},created_by.eq.${user.id}`)
        .gte("due_date", monthStart)
        .lte("due_date", monthEnd);
      
      if (error) throw error;
      setTasks((data as Task[]) || []);
    } catch (error) {
      console.error("Error fetching tasks:", error);
    }
  };

  const fetchCalendarNotes = async () => {
    if (!user) return;
    
    try {
      const monthStart = format(startOfMonth(currentMonth), "yyyy-MM-dd");
      const monthEnd = format(endOfMonth(currentMonth), "yyyy-MM-dd");
      
      const { data, error } = await supabase
        .from("calendar_notes")
        .select("*")
        .or(`user_id.is.null,user_id.eq.${user.id}`)
        .gte("date", monthStart)
        .lte("date", monthEnd);
      
      if (error) throw error;
      setCalendarNotes((data as CalendarNote[]) || []);
    } catch (error) {
      console.error("Error fetching calendar notes:", error);
    }
  };

  const getLocation = (): Promise<{ lat: number; lng: number; name: string } | null> => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve(null);
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            name: `${position.coords.latitude.toFixed(4)}, ${position.coords.longitude.toFixed(4)}`,
          });
        },
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 5000 }
      );
    });
  };

  const handleCheckIn = async () => {
    if (!user) return;
    setActionLoading(true);

    try {
      const location = await getLocation();
      const now = new Date().toISOString();
      const today = format(new Date(), "yyyy-MM-dd");

      const { error } = await supabase.from("attendance_records").insert([{
        user_id: user.id,
        check_in_time: now,
        status,
        location_lat: location?.lat,
        location_lng: location?.lng,
        location_name: location?.name,
        notes: notes || null,
        date: today,
      }]);

      if (error) throw error;

      toast({
        title: "Check In Berhasil",
        description: `Anda check in pada ${format(new Date(), "HH:mm")}`,
      });

      setNotes("");
      fetchAttendance();
    } catch (error) {
      console.error("Check in error:", error);
      toast({
        title: "Error",
        description: "Gagal melakukan check in",
        variant: "destructive",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleCheckOut = async () => {
    if (!user || !todayRecord) return;
    setActionLoading(true);

    try {
      const now = new Date().toISOString();

      const { error } = await supabase
        .from("attendance_records")
        .update({ 
          check_out_time: now,
          notes: notes || todayRecord.notes,
        })
        .eq("id", todayRecord.id);

      if (error) throw error;

      toast({
        title: "Check Out Berhasil",
        description: `Anda check out pada ${format(new Date(), "HH:mm")}`,
      });

      setNotes("");
      fetchAttendance();
    } catch (error) {
      console.error("Check out error:", error);
      toast({
        title: "Error",
        description: "Gagal melakukan check out",
        variant: "destructive",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdateNotes = async () => {
    if (!selectedRecord) return;

    try {
      const { error } = await supabase
        .from("attendance_records")
        .update({ notes: editNotes || null })
        .eq("id", selectedRecord.id);

      if (error) throw error;

      toast({
        title: "Berhasil",
        description: "Catatan berhasil diperbarui",
      });

      fetchAttendance();
      setSelectedRecord(null);
    } catch (error) {
      console.error("Error updating notes:", error);
      toast({
        title: "Error",
        description: "Gagal memperbarui catatan",
        variant: "destructive",
      });
    }
  };

  const handleCalendarDayClick = (day: Date) => {
    const dateStr = format(day, "yyyy-MM-dd");
    const attendance = monthRecords.find(r => r.date === dateStr) || null;
    const dayTasks = tasks.filter(t => t.due_date === dateStr);
    const dayNotes = calendarNotes.filter(n => n.date === dateStr);
    
    setSelectedDateInfo({
      date: day,
      attendance,
      tasks: dayTasks,
      notes: dayNotes,
    });
  };

  const getStatusBadge = (status: AttendanceStatus) => {
    const variants: Record<AttendanceStatus, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
      present: { label: "Hadir", variant: "default" },
      sick: { label: "Sakit", variant: "destructive" },
      leave: { label: "Cuti", variant: "secondary" },
      permit: { label: "Izin", variant: "outline" },
    };
    return variants[status];
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "urgent": return "bg-red-500";
      case "high": return "bg-orange-500";
      case "medium": return "bg-yellow-500";
      case "low": return "bg-green-500";
      default: return "bg-muted";
    }
  };

  const getDayStatus = (date: Date) => {
    const record = monthRecords.find(r => isSameDay(new Date(r.date), date));
    if (!record) return null;
    return record.status;
  };

  const getDayTasks = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return tasks.filter(t => t.due_date === dateStr);
  };

  const getDayNotes = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return calendarNotes.filter(n => n.date === dateStr);
  };

  // Check if status requires checkout (only "present" needs checkout)
  const needsCheckout = todayRecord?.status === "present" && !todayRecord?.check_out_time;

  // Group records by week
  const getWeeksInMonth = () => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const weeks = eachWeekOfInterval({ start: monthStart, end: monthEnd }, { weekStartsOn: 1 });
    
    return weeks.map(weekStart => {
      const weekEnd = endOfWeek(weekStart, { weekStartsOn: 1 });
      const recordsInWeek = monthRecords.filter(record => {
        const recordDate = new Date(record.date);
        return isWithinInterval(recordDate, { start: weekStart, end: weekEnd });
      });
      return {
        start: weekStart,
        end: weekEnd,
        records: recordsInWeek.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
      };
    }).filter(week => week.records.length > 0);
  };

  const daysInMonth = eachDayOfInterval({
    start: startOfMonth(currentMonth),
    end: endOfMonth(currentMonth),
  });

  if (loading) {
    return (
      <Layout>
        <div className="min-h-screen pt-24 pb-16 flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      </Layout>
    );
  }

  const weeksData = getWeeksInMonth();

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
                  Attendance
                </h1>
                <p className="text-muted-foreground">
                  {format(new Date(), "EEEE, dd MMMM yyyy", { locale: id })}
                </p>
              </div>
            </div>
          </FadeIn>

          <div className="grid lg:grid-cols-3 gap-6">
            {/* Clock In/Out Card */}
            <div className="lg:col-span-2">
              <FadeIn delay={0.1}>
                <Card className="glass">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Clock className="w-5 h-5" />
                      Status Hari Ini
                    </CardTitle>
                    <CardDescription>
                      {todayRecord 
                        ? todayRecord.status !== "present"
                          ? `Anda tercatat ${getStatusBadge(todayRecord.status).label.toLowerCase()} hari ini`
                          : todayRecord.check_out_time 
                            ? "Anda sudah check out hari ini"
                            : "Anda sudah check in, jangan lupa check out"
                        : "Anda belum check in hari ini"
                      }
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {/* Current Status Display */}
                    {todayRecord && (
                      <div className="grid sm:grid-cols-2 gap-4 p-4 bg-muted/50 rounded-lg">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-green-500/10 flex items-center justify-center">
                            <LogIn className="w-5 h-5 text-green-500" />
                          </div>
                          <div>
                            <p className="text-sm text-muted-foreground">Check In</p>
                            <p className="font-semibold">
                              {todayRecord.check_in_time 
                                ? format(new Date(todayRecord.check_in_time), "HH:mm")
                                : "-"
                              }
                            </p>
                          </div>
                        </div>
                        {/* Only show checkout for "present" status */}
                        {todayRecord.status === "present" ? (
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-red-500/10 flex items-center justify-center">
                              <LogOut className="w-5 h-5 text-red-500" />
                            </div>
                            <div>
                              <p className="text-sm text-muted-foreground">Check Out</p>
                              <p className="font-semibold">
                                {todayRecord.check_out_time 
                                  ? format(new Date(todayRecord.check_out_time), "HH:mm")
                                  : "-"
                                }
                              </p>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center">
                              <CheckCircle2 className="w-5 h-5 text-muted-foreground" />
                            </div>
                            <div>
                              <p className="text-sm text-muted-foreground">Status</p>
                              <Badge variant={getStatusBadge(todayRecord.status).variant}>
                                {getStatusBadge(todayRecord.status).label}
                              </Badge>
                            </div>
                          </div>
                        )}
                        {todayRecord.location_name && (
                          <div className="sm:col-span-2 flex items-center gap-2 text-sm text-muted-foreground">
                            <MapPin className="w-4 h-4" />
                            {todayRecord.location_name}
                          </div>
                        )}
                        {todayRecord.notes && (
                          <div className="sm:col-span-2 flex items-start gap-2 text-sm text-muted-foreground">
                            <FileText className="w-4 h-4 mt-0.5" />
                            <span>{todayRecord.notes}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Action Form - Only show if not checked in OR needs checkout */}
                    {(!todayRecord || needsCheckout) && (
                      <div className="space-y-4">
                        {!todayRecord && (
                          <div className="space-y-2">
                            <label className="text-sm font-medium">Status</label>
                            <Select value={status} onValueChange={(v) => setStatus(v as AttendanceStatus)}>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="present">Hadir</SelectItem>
                                <SelectItem value="sick">Sakit</SelectItem>
                                <SelectItem value="leave">Cuti</SelectItem>
                                <SelectItem value="permit">Izin</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        )}

                        <div className="space-y-2">
                          <label className="text-sm font-medium">Catatan (opsional)</label>
                          <Textarea
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Tambahkan catatan..."
                            rows={2}
                          />
                        </div>

                        <div className="flex gap-4">
                          {!todayRecord ? (
                            <Button
                              size="lg"
                              className="flex-1"
                              onClick={handleCheckIn}
                              disabled={actionLoading}
                            >
                              <LogIn className="w-5 h-5 mr-2" />
                              {actionLoading ? "Processing..." : "Check In"}
                            </Button>
                          ) : needsCheckout && (
                            <Button
                              size="lg"
                              variant="destructive"
                              className="flex-1"
                              onClick={handleCheckOut}
                              disabled={actionLoading}
                            >
                              <LogOut className="w-5 h-5 mr-2" />
                              {actionLoading ? "Processing..." : "Check Out"}
                            </Button>
                          )}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </FadeIn>
            </div>

            {/* Calendar Card */}
            <FadeIn delay={0.2}>
              <Card className="glass">
                <CardHeader>
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <CardTitle className="flex items-center gap-2">
                      <Calendar className="w-5 h-5" />
                      Kalender
                    </CardTitle>
                    <CalendarNavigation
                      currentMonth={currentMonth}
                      onMonthChange={setCurrentMonth}
                    />
                  </div>
                  <CardDescription>Klik tanggal untuk melihat detail</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-7 gap-1 text-center text-xs mb-2">
                    {["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"].map(day => (
                      <div key={day} className="font-medium text-muted-foreground py-1">
                        {day}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {/* Empty cells for days before the first of the month */}
                    {Array.from({ length: startOfMonth(currentMonth).getDay() }).map((_, i) => (
                      <div key={`empty-${i}`} className="aspect-square" />
                    ))}
                    {daysInMonth.map((day) => {
                      const dayStatus = getDayStatus(day);
                      const dayTasks = getDayTasks(day);
                      const dayNotes = getDayNotes(day);
                      const isCurrentDay = isToday(day);
                      const hasTask = dayTasks.length > 0;
                      const hasNote = dayNotes.length > 0;
                      const noteColor = dayNotes[0]?.color;
                      
                      const noteColorClasses: Record<string, string> = {
                        red: "ring-red-500",
                        yellow: "ring-yellow-500",
                        green: "ring-green-500",
                        default: "ring-primary/50",
                      };
                      
                      return (
                        <motion.div
                          key={day.toISOString()}
                          whileHover={{ scale: 1.1 }}
                          onClick={() => handleCalendarDayClick(day)}
                          className={`
                            aspect-square flex flex-col items-center justify-center text-sm rounded-md cursor-pointer transition-colors
                            ${isCurrentDay ? "ring-2 ring-primary" : ""}
                            ${hasNote && !isCurrentDay ? `ring-2 ${noteColorClasses[noteColor || "default"]}` : ""}
                            ${dayStatus === "present" ? "bg-green-500/20 text-green-500" : ""}
                            ${dayStatus === "sick" ? "bg-red-500/20 text-red-500" : ""}
                            ${dayStatus === "leave" ? "bg-blue-500/20 text-blue-500" : ""}
                            ${dayStatus === "permit" ? "bg-yellow-500/20 text-yellow-500" : ""}
                            ${!dayStatus ? "hover:bg-muted/50" : "hover:opacity-80"}
                          `}
                        >
                          <span className={isCurrentDay ? "font-bold" : ""}>{format(day, "d")}</span>
                          {hasTask && (
                            <div className="w-1.5 h-1.5 rounded-full bg-orange-500 mt-0.5" />
                          )}
                        </motion.div>
                      );
                    })}
                  </div>

                  {/* Legend */}
                  <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded bg-green-500/20" />
                      <span>Hadir</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded bg-red-500/20" />
                      <span>Sakit</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded bg-blue-500/20" />
                      <span>Cuti</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded bg-yellow-500/20" />
                      <span>Izin</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                      <span>Ada Tugas</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </FadeIn>
          </div>

          {/* History - Grouped by Week */}
          <FadeIn delay={0.3}>
            <Card className="glass mt-6">
              <CardHeader>
                <CardTitle>Riwayat Absensi</CardTitle>
                <CardDescription>Klik untuk melihat detail dan menambah catatan</CardDescription>
              </CardHeader>
              <CardContent>
                {weeksData.length > 0 ? (
                  <Accordion type="single" collapsible defaultValue="week-0" className="space-y-2">
                    {weeksData.map((week, weekIndex) => (
                      <AccordionItem key={weekIndex} value={`week-${weekIndex}`} className="border rounded-lg px-4">
                        <AccordionTrigger className="hover:no-underline">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-primary" />
                            <span>
                              {format(week.start, "d MMM", { locale: id })} - {format(week.end, "d MMM yyyy", { locale: id })}
                            </span>
                            <Badge variant="secondary" className="ml-2">
                              {week.records.length} hari
                            </Badge>
                          </div>
                        </AccordionTrigger>
                        <AccordionContent>
                          <div className="space-y-2 pt-2">
                            {week.records.map((record) => {
                              const statusInfo = getStatusBadge(record.status);
                              return (
                                <div
                                  key={record.id}
                                  className="flex items-center justify-between p-3 bg-muted/30 rounded-lg cursor-pointer hover:bg-muted/50 transition-colors"
                                  onClick={() => {
                                    setSelectedRecord(record);
                                    setEditNotes(record.notes || "");
                                  }}
                                >
                                  <div className="flex items-center gap-3">
                                    <div className="text-sm">
                                      <p className="font-medium">
                                        {format(new Date(record.date), "EEEE, dd MMM", { locale: id })}
                                      </p>
                                      <p className="text-muted-foreground text-xs">
                                        {record.check_in_time && format(new Date(record.check_in_time), "HH:mm")}
                                        {record.status === "present" && record.check_out_time && ` - ${format(new Date(record.check_out_time), "HH:mm")}`}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    {record.notes && <FileText className="w-4 h-4 text-muted-foreground" />}
                                    <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </AccordionContent>
                      </AccordionItem>
                    ))}
                  </Accordion>
                ) : (
                  <p className="text-center text-muted-foreground py-8">
                    Belum ada riwayat absensi bulan ini
                  </p>
                )}
              </CardContent>
            </Card>
          </FadeIn>

          {/* Attendance Detail Dialog */}
          <Dialog open={!!selectedRecord} onOpenChange={(open) => !open && setSelectedRecord(null)}>
            <DialogContent className="max-w-md">
              {selectedRecord && (
                <>
                  <DialogHeader>
                    <DialogTitle>
                      Detail Kehadiran - {format(new Date(selectedRecord.date), "EEEE, dd MMMM yyyy", { locale: id })}
                    </DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4 mt-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-sm text-muted-foreground">Status</p>
                        <Badge variant={getStatusBadge(selectedRecord.status).variant} className="mt-1">
                          {getStatusBadge(selectedRecord.status).label}
                        </Badge>
                      </div>
                      <div>
                        <p className="text-sm text-muted-foreground">Check In</p>
                        <p className="font-medium">
                          {selectedRecord.check_in_time 
                            ? format(new Date(selectedRecord.check_in_time), "HH:mm")
                            : "-"
                          }
                        </p>
                      </div>
                      {selectedRecord.status === "present" && (
                        <div>
                          <p className="text-sm text-muted-foreground">Check Out</p>
                          <p className="font-medium">
                            {selectedRecord.check_out_time 
                              ? format(new Date(selectedRecord.check_out_time), "HH:mm")
                              : "-"
                            }
                          </p>
                        </div>
                      )}
                      {selectedRecord.location_name && (
                        <div className="col-span-2">
                          <p className="text-sm text-muted-foreground">Lokasi</p>
                          <p className="font-medium flex items-center gap-1">
                            <MapPin className="w-4 h-4" />
                            {selectedRecord.location_name}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-medium">Catatan</label>
                      <Textarea
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        placeholder="Tambahkan catatan..."
                        rows={3}
                        disabled={!isToday(new Date(selectedRecord.date))}
                      />
                      {!isToday(new Date(selectedRecord.date)) && (
                        <p className="text-xs text-muted-foreground">
                          Catatan hanya dapat diubah pada hari yang sama
                        </p>
                      )}
                    </div>

                    {isToday(new Date(selectedRecord.date)) && (
                      <Button 
                        className="w-full" 
                        onClick={handleUpdateNotes}
                        disabled={editNotes === (selectedRecord.notes || "")}
                      >
                        Simpan Catatan
                      </Button>
                    )}
                  </div>
                </>
              )}
            </DialogContent>
          </Dialog>

          {/* Calendar Date Info Dialog */}
          <Dialog open={!!selectedDateInfo} onOpenChange={(open) => !open && setSelectedDateInfo(null)}>
            <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
              {selectedDateInfo && (
                <>
                  <DialogHeader>
                    <DialogTitle>
                      {format(selectedDateInfo.date, "EEEE, dd MMMM yyyy", { locale: id })}
                    </DialogTitle>
                  </DialogHeader>
                  
                  <div className="space-y-6 mt-4">
                    {/* Attendance Info */}
                    {selectedDateInfo.attendance ? (
                      <div>
                        <h4 className="font-medium mb-3 flex items-center gap-2">
                          <Clock className="w-4 h-4" />
                          Kehadiran
                        </h4>
                        <div className="p-3 bg-muted/30 rounded-lg space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-muted-foreground">Status</span>
                            <Badge variant={getStatusBadge(selectedDateInfo.attendance.status).variant}>
                              {getStatusBadge(selectedDateInfo.attendance.status).label}
                            </Badge>
                          </div>
                          {selectedDateInfo.attendance.check_in_time && (
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-muted-foreground">Check In</span>
                              <span>{format(new Date(selectedDateInfo.attendance.check_in_time), "HH:mm")}</span>
                            </div>
                          )}
                          {selectedDateInfo.attendance.status === "present" && selectedDateInfo.attendance.check_out_time && (
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-muted-foreground">Check Out</span>
                              <span>{format(new Date(selectedDateInfo.attendance.check_out_time), "HH:mm")}</span>
                            </div>
                          )}
                          {selectedDateInfo.attendance.location_name && (
                            <div className="flex items-center gap-1 text-sm text-muted-foreground">
                              <MapPin className="w-3 h-3" />
                              {selectedDateInfo.attendance.location_name}
                            </div>
                          )}
                          {selectedDateInfo.attendance.notes && (
                            <div className="flex items-start gap-1 text-sm text-muted-foreground">
                              <FileText className="w-3 h-3 mt-0.5" />
                              {selectedDateInfo.attendance.notes}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : isToday(selectedDateInfo.date) ? (
                      <div className="text-center py-4">
                        <p className="text-muted-foreground mb-2">Anda belum check in hari ini</p>
                        <Button size="sm" onClick={() => setSelectedDateInfo(null)}>
                          Check In Sekarang
                        </Button>
                      </div>
                    ) : (
                      <div className="text-center py-4 text-muted-foreground">
                        <Clock className="w-8 h-8 mx-auto mb-2 opacity-50" />
                        <p>Tidak ada data kehadiran</p>
                      </div>
                    )}

                    {/* Tasks */}
                    {selectedDateInfo.tasks.length > 0 && (
                      <div>
                        <h4 className="font-medium mb-3 flex items-center gap-2">
                          <ClipboardList className="w-4 h-4" />
                          Tugas Jatuh Tempo ({selectedDateInfo.tasks.length})
                        </h4>
                        <div className="space-y-2">
                          {selectedDateInfo.tasks.map((task) => (
                            <div 
                              key={task.id} 
                              className="p-3 bg-muted/30 rounded-lg cursor-pointer hover:bg-muted/50 transition-colors"
                              onClick={() => navigate(`/tools/tasks?task=${task.id}`)}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex-1">
                                  <div className="flex items-center gap-2">
                                    <div className={`w-2 h-2 rounded-full ${getPriorityColor(task.priority)}`} />
                                    <p className="font-medium text-sm">{task.title}</p>
                                  </div>
                                  {task.description && (
                                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                                      {task.description}
                                    </p>
                                  )}
                                </div>
                                <ExternalLink className="w-4 h-4 text-muted-foreground shrink-0" />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Calendar Notes from Admin */}
                    {selectedDateInfo.notes.length > 0 && (
                      <div>
                        <h4 className="font-medium mb-3 flex items-center gap-2">
                          <FileText className="w-4 h-4" />
                          Catatan dari Admin
                        </h4>
                        <div className="space-y-2">
                          {selectedDateInfo.notes.map((note) => (
                            <div 
                              key={note.id} 
                              className={`p-3 rounded-lg border-l-4 bg-muted/30
                                ${note.color === "red" ? "border-red-500" : ""}
                                ${note.color === "yellow" ? "border-yellow-500" : ""}
                                ${note.color === "green" ? "border-green-500" : ""}
                                ${!note.color || note.color === "default" ? "border-primary" : ""}
                              `}
                            >
                              <p className="text-sm">{note.note}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* No tasks or notes */}
                    {selectedDateInfo.tasks.length === 0 && selectedDateInfo.notes.length === 0 && !selectedDateInfo.attendance && !isToday(selectedDateInfo.date) && (
                      <div className="text-center py-4 text-muted-foreground">
                        <Calendar className="w-8 h-8 mx-auto mb-2 opacity-50" />
                        <p>Tidak ada aktivitas pada tanggal ini</p>
                      </div>
                    )}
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
