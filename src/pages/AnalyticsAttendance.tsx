import { useState, useEffect } from "react";
import { Layout } from "@/components/layout/Layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { useProfiles } from "@/hooks/useProfile";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { 
  ArrowLeft, 
  Clock, 
  Calendar,
  Filter,
  Loader2,
  Download,
  MapPin,
  FileText,
  Plus,
  LinkIcon
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { format, startOfMonth, endOfMonth, subMonths, eachDayOfInterval, isSameDay, isToday } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { FadeIn } from "@/components/animations";
import jsPDF from "jspdf";
import { CalendarNavigation } from "@/components/calendar/CalendarNavigation";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

type AttendanceStatus = "present" | "sick" | "leave" | "permit";

interface AttendanceRecord {
  id: string;
  user_id: string;
  check_in_time: string | null;
  check_out_time: string | null;
  status: AttendanceStatus;
  location_name: string | null;
  notes: string | null;
  date: string;
}

interface CalendarNote {
  id: string;
  date: string;
  user_id: string | null;
  note: string | null;
  color: string | null;
  created_by: string;
  task_id: string | null;
}

export default function AnalyticsAttendance() {
  const { user } = useAuth();
  const { isAdmin } = useUserRole();
  const { profiles, getProfileName } = useProfiles();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [filterUser, setFilterUser] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterMonth, setFilterMonth] = useState<string>("current");
  const [currentMonth, setCurrentMonth] = useState(new Date());
  
  // Calendar Dialog State
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<Date | null>(null);
  const [dateRecords, setDateRecords] = useState<AttendanceRecord[]>([]);
  const [calendarNotes, setCalendarNotes] = useState<CalendarNote[]>([]);
  const [dateNotes, setDateNotes] = useState<CalendarNote[]>([]);
  const [loadingDateRecords, setLoadingDateRecords] = useState(false);
  
  // Admin Note Form State
  const [noteContent, setNoteContent] = useState("");
  const [noteTargetUser, setNoteTargetUser] = useState<string>("all");
  const [noteColor, setNoteColor] = useState<string>("default");
  const [savingNote, setSavingNote] = useState(false);
  const [createAsTask, setCreateAsTask] = useState(false);

  useEffect(() => {
    if (user) {
      fetchAttendance();
      fetchCalendarNotes();
    }
  }, [user, isAdmin, filterUser, filterStatus, filterMonth]);

  const getDateRange = () => {
    const now = new Date();
    switch (filterMonth) {
      case "current":
        return { start: startOfMonth(now), end: endOfMonth(now) };
      case "last":
        const lastMonth = subMonths(now, 1);
        return { start: startOfMonth(lastMonth), end: endOfMonth(lastMonth) };
      case "all":
        return { start: null, end: null };
      default:
        return { start: startOfMonth(now), end: endOfMonth(now) };
    }
  };

  const fetchAttendance = async () => {
    if (!user) return;
    setLoading(true);

    try {
      const { start, end } = getDateRange();
      
      let query = supabase
        .from("attendance_records")
        .select("*")
        .order("date", { ascending: false })
        .order("check_in_time", { ascending: false });

      // Date filter
      if (start && end) {
        query = query
          .gte("date", format(start, "yyyy-MM-dd"))
          .lte("date", format(end, "yyyy-MM-dd"));
      }

      // User filter (only for admin)
      if (!isAdmin) {
        query = query.eq("user_id", user.id);
      } else if (filterUser !== "all") {
        query = query.eq("user_id", filterUser);
      }

      // Status filter
      if (filterStatus !== "all") {
        query = query.eq("status", filterStatus as AttendanceStatus);
      }

      const { data, error } = await query;

      if (error) throw error;
      setRecords((data as AttendanceRecord[]) || []);
    } catch (error) {
      console.error("Error fetching attendance:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchCalendarNotes = async () => {
    try {
      const monthStart = format(startOfMonth(currentMonth), "yyyy-MM-dd");
      const monthEnd = format(endOfMonth(currentMonth), "yyyy-MM-dd");
      
      const { data, error } = await supabase
        .from("calendar_notes")
        .select("*")
        .gte("date", monthStart)
        .lte("date", monthEnd);
      
      if (error) throw error;
      setCalendarNotes((data as CalendarNote[]) || []);
    } catch (error) {
      console.error("Error fetching calendar notes:", error);
    }
  };

  const fetchDateRecords = async (date: Date) => {
    setLoadingDateRecords(true);
    try {
      const dateStr = format(date, "yyyy-MM-dd");
      
      // Fetch all attendance records for this date
      const { data: attendanceData, error: attendanceError } = await supabase
        .from("attendance_records")
        .select("*")
        .eq("date", dateStr);
      
      if (attendanceError) throw attendanceError;
      setDateRecords((attendanceData as AttendanceRecord[]) || []);
      
      // Fetch notes for this date
      const notes = calendarNotes.filter(n => n.date === dateStr);
      setDateNotes(notes);
    } catch (error) {
      console.error("Error fetching date records:", error);
    } finally {
      setLoadingDateRecords(false);
    }
  };

  const handleCalendarDayClick = (day: Date) => {
    setSelectedCalendarDate(day);
    setNoteContent("");
    setNoteTargetUser("all");
    setNoteColor("default");
    setCreateAsTask(false);
    fetchDateRecords(day);
  };

  const handleSaveNote = async () => {
    if (!user || !selectedCalendarDate || !noteContent.trim()) return;
    
    setSavingNote(true);
    try {
      let taskId: string | null = null;
      
      // If createAsTask is checked, create a task first
      if (createAsTask) {
        const taskTitle = noteContent.trim().length > 50 
          ? noteContent.trim().substring(0, 50) + "..." 
          : noteContent.trim();
        
        const priorityMap: Record<string, "low" | "medium" | "high" | "urgent"> = {
          green: "low",
          default: "medium",
          yellow: "high",
          red: "urgent",
        };
        
        const { data: taskData, error: taskError } = await supabase
          .from("tasks")
          .insert([{
            title: taskTitle,
            description: noteContent.trim(),
            assigned_to: noteTargetUser === "all" ? null : noteTargetUser,
            created_by: user.id,
            due_date: format(selectedCalendarDate, "yyyy-MM-dd"),
            priority: priorityMap[noteColor] || "medium",
            status: "todo" as const,
            is_public: noteTargetUser === "all",
          }])
          .select("id")
          .single();
        
        if (taskError) throw taskError;
        taskId = taskData?.id || null;
      }
      
      // Create the calendar note (with task_id if task was created)
      const { error } = await supabase
        .from("calendar_notes")
        .insert([{
          date: format(selectedCalendarDate, "yyyy-MM-dd"),
          user_id: noteTargetUser === "all" ? null : noteTargetUser,
          note: noteContent.trim(),
          color: noteColor,
          created_by: user.id,
          task_id: taskId,
        }]);
      
      if (error) throw error;
      
      const targetName = noteTargetUser === "all" 
        ? "semua user" 
        : getProfileName(noteTargetUser);
      
      toast({
        title: "Berhasil",
        description: createAsTask 
          ? `Catatan & task berhasil dibuat untuk ${targetName}`
          : `Catatan berhasil disimpan untuk ${targetName}`,
      });
      
      setNoteContent("");
      setCreateAsTask(false);
      fetchCalendarNotes();
      fetchDateRecords(selectedCalendarDate);
    } catch (error) {
      console.error("Error saving note:", error);
      toast({
        title: "Error",
        description: "Gagal menyimpan catatan",
        variant: "destructive",
      });
    } finally {
      setSavingNote(false);
    }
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

  // Summary stats
  const statusCounts = {
    present: records.filter(r => r.status === "present").length,
    sick: records.filter(r => r.status === "sick").length,
    leave: records.filter(r => r.status === "leave").length,
    permit: records.filter(r => r.status === "permit").length,
  };

  // Calendar days
  const daysInMonth = eachDayOfInterval({
    start: startOfMonth(currentMonth),
    end: endOfMonth(currentMonth),
  });

  const getDayRecord = (date: Date) => {
    return records.find(r => isSameDay(new Date(r.date), date));
  };

  const getDayNote = (date: Date) => {
    return calendarNotes.find(n => isSameDay(new Date(n.date), date));
  };

  // Export PDF function
  const handleExportPDF = async () => {
    setPdfLoading(true);
    try {
      const pdf = new jsPDF();
      const pageWidth = pdf.internal.pageSize.getWidth();
      
      // Header
      pdf.setFontSize(18);
      pdf.text("Laporan Kehadiran", pageWidth / 2, 20, { align: "center" });
      
      pdf.setFontSize(12);
      const periodText = filterMonth === "current" 
        ? format(new Date(), "MMMM yyyy", { locale: idLocale })
        : filterMonth === "last"
          ? format(subMonths(new Date(), 1), "MMMM yyyy", { locale: idLocale })
          : "Semua Waktu";
      pdf.text(`Periode: ${periodText}`, pageWidth / 2, 28, { align: "center" });
      
      if (filterUser !== "all") {
        pdf.text(`User: ${getProfileName(filterUser)}`, pageWidth / 2, 35, { align: "center" });
      }
      
      // Summary
      pdf.setFontSize(14);
      pdf.text("Ringkasan", 14, 50);
      
      pdf.setFontSize(10);
      pdf.text(`Hadir: ${statusCounts.present}`, 14, 60);
      pdf.text(`Sakit: ${statusCounts.sick}`, 60, 60);
      pdf.text(`Cuti: ${statusCounts.leave}`, 100, 60);
      pdf.text(`Izin: ${statusCounts.permit}`, 140, 60);
      pdf.text(`Total: ${records.length}`, 180, 60);
      
      // Table header
      let yPos = 75;
      pdf.setFontSize(10);
      pdf.setFont("helvetica", "bold");
      pdf.text("Tanggal", 14, yPos);
      pdf.text("Nama", 50, yPos);
      pdf.text("Status", 110, yPos);
      pdf.text("Check In", 140, yPos);
      pdf.text("Check Out", 170, yPos);
      
      pdf.setFont("helvetica", "normal");
      yPos += 8;
      
      // Table rows
      records.forEach((record) => {
        if (yPos > 280) {
          pdf.addPage();
          yPos = 20;
        }
        
        pdf.text(format(new Date(record.date), "dd/MM/yyyy"), 14, yPos);
        pdf.text(getProfileName(record.user_id).substring(0, 20), 50, yPos);
        pdf.text(getStatusBadge(record.status).label, 110, yPos);
        pdf.text(record.check_in_time ? format(new Date(record.check_in_time), "HH:mm") : "-", 140, yPos);
        pdf.text(record.check_out_time ? format(new Date(record.check_out_time), "HH:mm") : "-", 170, yPos);
        yPos += 7;
      });
      
      // Footer
      pdf.setFontSize(8);
      pdf.text(`Generated on ${format(new Date(), "dd MMM yyyy HH:mm")}`, 14, 290);
      
      pdf.save(`Attendance-Report-${format(new Date(), "yyyy-MM-dd")}.pdf`);
      
      toast({
        title: "PDF Downloaded",
        description: "Laporan kehadiran berhasil diunduh",
      });
    } catch (error) {
      console.error("Error generating PDF:", error);
      toast({
        title: "Error",
        description: "Gagal membuat PDF",
        variant: "destructive",
      });
    } finally {
      setPdfLoading(false);
    }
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
                  <Clock className="w-8 h-8 text-primary" />
                  Riwayat Kehadiran
                </h1>
                <p className="text-muted-foreground">
                  {isAdmin ? "Data kehadiran seluruh tim" : "Data kehadiran Anda"}
                </p>
              </div>
              <Button onClick={handleExportPDF} disabled={pdfLoading || records.length === 0}>
                {pdfLoading ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Download className="w-4 h-4 mr-2" />
                )}
                Export PDF
              </Button>
            </div>
          </FadeIn>

          {/* Summary Cards */}
          <FadeIn delay={0.1}>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <Card className="glass">
                <CardContent className="p-4">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-green-500" />
                    <span className="text-sm text-muted-foreground">Hadir</span>
                  </div>
                  <p className="text-2xl font-bold mt-1">{statusCounts.present}</p>
                </CardContent>
              </Card>
              <Card className="glass">
                <CardContent className="p-4">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-red-500" />
                    <span className="text-sm text-muted-foreground">Sakit</span>
                  </div>
                  <p className="text-2xl font-bold mt-1">{statusCounts.sick}</p>
                </CardContent>
              </Card>
              <Card className="glass">
                <CardContent className="p-4">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-blue-500" />
                    <span className="text-sm text-muted-foreground">Cuti</span>
                  </div>
                  <p className="text-2xl font-bold mt-1">{statusCounts.leave}</p>
                </CardContent>
              </Card>
              <Card className="glass">
                <CardContent className="p-4">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-yellow-500" />
                    <span className="text-sm text-muted-foreground">Izin</span>
                  </div>
                  <p className="text-2xl font-bold mt-1">{statusCounts.permit}</p>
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
                  
                  <Select value={filterMonth} onValueChange={setFilterMonth}>
                    <SelectTrigger className="w-[150px]">
                      <SelectValue placeholder="Periode" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="current">Bulan Ini</SelectItem>
                      <SelectItem value="last">Bulan Lalu</SelectItem>
                      <SelectItem value="all">Semua</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={filterStatus} onValueChange={setFilterStatus}>
                    <SelectTrigger className="w-[130px]">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua Status</SelectItem>
                      <SelectItem value="present">Hadir</SelectItem>
                      <SelectItem value="sick">Sakit</SelectItem>
                      <SelectItem value="leave">Cuti</SelectItem>
                      <SelectItem value="permit">Izin</SelectItem>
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

          {/* Attendance List */}
          <FadeIn delay={0.3}>
            <Card className="glass">
              <CardHeader>
                <CardTitle>Data Kehadiran</CardTitle>
                <CardDescription>{records.length} records</CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="w-8 h-8 animate-spin text-primary" />
                  </div>
                ) : records.length > 0 ? (
                  <div className="space-y-2">
                    {records.map((record) => {
                      const statusInfo = getStatusBadge(record.status);
                      return (
                        <div
                          key={record.id}
                          className="flex items-center justify-between p-4 bg-muted/30 rounded-lg"
                        >
                          <div className="flex items-center gap-4">
                            <div className="hidden sm:flex flex-col items-center justify-center w-12 h-12 bg-primary/10 rounded-lg">
                              <span className="text-lg font-bold text-primary">
                                {format(new Date(record.date), "dd")}
                              </span>
                              <span className="text-[10px] text-muted-foreground uppercase">
                                {format(new Date(record.date), "MMM")}
                              </span>
                            </div>
                            <div>
                              <p className="font-medium">
                                {format(new Date(record.date), "EEEE, dd MMMM yyyy", { locale: idLocale })}
                              </p>
                              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                {isAdmin && (
                                  <span className="font-medium text-foreground">
                                    {getProfileName(record.user_id)}
                                  </span>
                                )}
                                {record.check_in_time && (
                                  <span>
                                    {format(new Date(record.check_in_time), "HH:mm")}
                                    {record.status === "present" && record.check_out_time && 
                                      ` - ${format(new Date(record.check_out_time), "HH:mm")}`
                                    }
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-center text-muted-foreground py-12">
                    Tidak ada data kehadiran
                  </p>
                )}
              </CardContent>
            </Card>
          </FadeIn>

          {/* Calendar View */}
          <FadeIn delay={0.4}>
            <Card className="glass mt-6">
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
                <p className="text-sm text-muted-foreground">Klik tanggal untuk melihat detail</p>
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
                  {/* Empty cells for days before the 1st */}
                  {Array.from({ length: daysInMonth[0]?.getDay() || 0 }).map((_, i) => (
                    <div key={`empty-${i}`} className="aspect-square" />
                  ))}
                  {daysInMonth.map((day) => {
                    const record = getDayRecord(day);
                    const note = getDayNote(day);
                    const statusColors: Record<AttendanceStatus, string> = {
                      present: "bg-green-500",
                      sick: "bg-red-500",
                      leave: "bg-blue-500",
                      permit: "bg-yellow-500",
                    };
                    const noteColors: Record<string, string> = {
                      red: "ring-red-500",
                      yellow: "ring-yellow-500",
                      green: "ring-green-500",
                      default: "ring-primary/50",
                    };
                    
                    return (
                      <div
                        key={day.toISOString()}
                        onClick={() => handleCalendarDayClick(day)}
                        className={`aspect-square flex flex-col items-center justify-center rounded-lg text-xs relative cursor-pointer hover:bg-muted/70 transition-colors
                          ${isToday(day) ? "ring-2 ring-primary" : ""}
                          ${record ? "bg-muted/50" : ""}
                          ${note ? `ring-2 ${noteColors[note.color || "default"]}` : ""}
                        `}
                      >
                        <span className={isToday(day) ? "font-bold text-primary" : ""}>
                          {format(day, "d")}
                        </span>
                        <div className="flex gap-0.5 mt-0.5">
                          {record && (
                            <div className={`w-2 h-2 rounded-full ${statusColors[record.status]}`} />
                          )}
                          {note && (
                            <FileText className="w-2 h-2 text-muted-foreground" />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                
                {/* Legend */}
                <div className="flex flex-wrap gap-4 mt-4 pt-4 border-t">
                  <div className="flex items-center gap-1 text-xs">
                    <div className="w-2 h-2 rounded-full bg-green-500" />
                    <span>Hadir</span>
                  </div>
                  <div className="flex items-center gap-1 text-xs">
                    <div className="w-2 h-2 rounded-full bg-red-500" />
                    <span>Sakit</span>
                  </div>
                  <div className="flex items-center gap-1 text-xs">
                    <div className="w-2 h-2 rounded-full bg-blue-500" />
                    <span>Cuti</span>
                  </div>
                  <div className="flex items-center gap-1 text-xs">
                    <div className="w-2 h-2 rounded-full bg-yellow-500" />
                    <span>Izin</span>
                  </div>
                  <div className="flex items-center gap-1 text-xs">
                    <FileText className="w-3 h-3 text-muted-foreground" />
                    <span>Ada Catatan</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </FadeIn>
        </div>
      </div>

      {/* Calendar Date Detail Dialog */}
      <Dialog open={!!selectedCalendarDate} onOpenChange={(open) => !open && setSelectedCalendarDate(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          {selectedCalendarDate && (
            <>
              <DialogHeader>
                <DialogTitle>
                  Detail - {format(selectedCalendarDate, "EEEE, dd MMMM yyyy", { locale: idLocale })}
                </DialogTitle>
              </DialogHeader>
              
              {loadingDateRecords ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin text-primary" />
                </div>
              ) : (
                <div className="space-y-6 mt-4">
                  {/* Attendance Records */}
                  <div>
                    <h4 className="font-medium mb-3 flex items-center gap-2">
                      <Clock className="w-4 h-4" />
                      Kehadiran ({dateRecords.length})
                    </h4>
                    {dateRecords.length > 0 ? (
                      <div className="space-y-2">
                        {dateRecords.map((record) => {
                          const statusInfo = getStatusBadge(record.status);
                          return (
                            <div key={record.id} className="p-3 bg-muted/30 rounded-lg">
                              <div className="flex items-center justify-between mb-2">
                                <span className="font-medium">{getProfileName(record.user_id)}</span>
                                <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
                              </div>
                              <div className="text-sm text-muted-foreground space-y-1">
                                {record.check_in_time && (
                                  <p>Check In: {format(new Date(record.check_in_time), "HH:mm")}</p>
                                )}
                                {record.status === "present" && record.check_out_time && (
                                  <p>Check Out: {format(new Date(record.check_out_time), "HH:mm")}</p>
                                )}
                                {record.location_name && (
                                  <p className="flex items-center gap-1">
                                    <MapPin className="w-3 h-3" />
                                    {record.location_name}
                                  </p>
                                )}
                                {record.notes && (
                                  <p className="flex items-start gap-1">
                                    <FileText className="w-3 h-3 mt-0.5" />
                                    {record.notes}
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">Tidak ada data kehadiran</p>
                    )}
                  </div>

                  {/* Existing Calendar Notes */}
                  {dateNotes.length > 0 && (
                    <div>
                      <h4 className="font-medium mb-3 flex items-center gap-2">
                        <FileText className="w-4 h-4" />
                        Catatan Admin
                      </h4>
                      <div className="space-y-2">
                        {dateNotes.map((note) => (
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
                            <div className="flex items-center justify-between mt-1">
                              <p className="text-xs text-muted-foreground">
                                Untuk: {note.user_id ? getProfileName(note.user_id) : "Semua User"}
                              </p>
                              {note.task_id && (
                                <button
                                  onClick={() => navigate(`/tools/tasks?task=${note.task_id}`)}
                                  className="flex items-center gap-1 text-xs text-primary hover:underline"
                                >
                                  <LinkIcon className="w-3 h-3" />
                                  Lihat Task
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Admin Note Form */}
                  {isAdmin && (
                    <div className="border-t pt-4">
                      <h4 className="font-medium mb-3 flex items-center gap-2">
                        <Plus className="w-4 h-4" />
                        Tambah Catatan
                      </h4>
                      <div className="space-y-3">
                        <Select value={noteTargetUser} onValueChange={setNoteTargetUser}>
                          <SelectTrigger>
                            <SelectValue placeholder="Target" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">Semua User</SelectItem>
                            {profiles.map((profile) => (
                              <SelectItem key={profile.id} value={profile.id}>
                                {profile.full_name || "Unnamed User"}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        
                        <Textarea
                          value={noteContent}
                          onChange={(e) => setNoteContent(e.target.value)}
                          placeholder="Tulis catatan..."
                          rows={2}
                        />
                        
                        <Select value={noteColor} onValueChange={setNoteColor}>
                          <SelectTrigger>
                            <SelectValue placeholder="Warna" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="default">Default</SelectItem>
                            <SelectItem value="red">🔴 Merah (Penting)</SelectItem>
                            <SelectItem value="yellow">🟡 Kuning (Perhatian)</SelectItem>
                            <SelectItem value="green">🟢 Hijau (Info)</SelectItem>
                          </SelectContent>
                        </Select>
                        
                        {/* Create as Task Checkbox */}
                        <div className="flex items-center space-x-2 p-3 bg-primary/5 rounded-lg">
                          <Checkbox
                            id="createAsTask"
                            checked={createAsTask}
                            onCheckedChange={(checked) => setCreateAsTask(checked === true)}
                          />
                          <Label
                            htmlFor="createAsTask"
                            className="text-sm font-medium cursor-pointer flex-1"
                          >
                            Buat juga sebagai Task
                          </Label>
                        </div>
                        
                        <Button 
                          className="w-full" 
                          onClick={handleSaveNote}
                          disabled={!noteContent.trim() || savingNote}
                        >
                          {savingNote ? (
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          ) : (
                            <Plus className="w-4 h-4 mr-2" />
                          )}
                          {createAsTask ? "Simpan Catatan & Buat Task" : "Simpan Catatan"}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
