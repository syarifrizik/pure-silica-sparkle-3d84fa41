import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { 
  Plus, 
  Search, 
  Ship, 
  FileText, 
  Pencil, 
  Trash2, 
  Eye,
  ArrowLeft,
  Loader2,
  Calendar
} from "lucide-react";
import { format } from "date-fns";
import { motion } from "framer-motion";
import { FadeIn } from "@/components/animations";

interface DraughtSurveyReport {
  id: string;
  file_order_no: string | null;
  vessel_name: string;
  port: string | null;
  created_at: string;
  status: string;
  cargo_loaded_discharged: number | null;
}

export default function DraughtSurveyList() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [reports, setReports] = useState<DraughtSurveyReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);

  useEffect(() => {
    fetchReports();
  }, []);

  const fetchReports = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("draught_survey_reports")
      .select("id, file_order_no, vessel_name, port, created_at, status, cargo_loaded_discharged")
      .order("created_at", { ascending: false });

    if (error) {
      toast({
        title: "Error",
        description: "Failed to fetch reports",
        variant: "destructive",
      });
    } else {
      setReports(data || []);
    }
    setLoading(false);
  };

  const handleDelete = async () => {
    if (!deleteId) return;

    const { error } = await supabase
      .from("draught_survey_reports")
      .delete()
      .eq("id", deleteId);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to delete report",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Success",
        description: "Report deleted successfully",
      });
      fetchReports();
    }
    setDeleteId(null);
  };

  const filteredReports = reports.filter(
    (report) =>
      report.vessel_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      report.file_order_no?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      report.port?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <Layout>
      <div className="min-h-screen pt-24 pb-16">
        <div className="container-custom">
          {/* Header */}
          <FadeIn>
            <div className="flex items-center gap-4 mb-6">
              <Link to="/tools">
                <Button variant="ghost" size="sm">
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back to Tools
                </Button>
              </Link>
            </div>

            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
              <div>
                <h1 className="text-3xl md:text-4xl font-display font-bold mb-2 flex items-center gap-3">
                  <Ship className="w-8 h-8 text-primary" />
                  Draught Survey Reports
                </h1>
                <p className="text-muted-foreground">
                  Manage all draught survey reports
                </p>
              </div>
              <Button asChild>
                <Link to="/tools/draught-survey/new">
                  <Plus className="w-4 h-4 mr-2" />
                  New Report
                </Link>
              </Button>
            </div>
          </FadeIn>

          {/* Search */}
          <Card className="glass mb-6">
            <CardContent className="pt-6">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search by vessel name, file number, or port..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>
            </CardContent>
          </Card>

          {/* Reports Table */}
          <Card className="glass">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="w-5 h-5" />
                Reports ({filteredReports.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-8 h-8 animate-spin text-primary" />
                </div>
              ) : filteredReports.length === 0 ? (
                <div className="text-center py-12">
                  <Ship className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-medium mb-2">No reports found</h3>
                  <p className="text-muted-foreground mb-4">
                    {searchQuery
                      ? "Try adjusting your search query"
                      : "Create your first draught survey report"}
                  </p>
                  {!searchQuery && (
                    <Button asChild>
                      <Link to="/tools/draught-survey/new">
                        <Plus className="w-4 h-4 mr-2" />
                        Create Report
                      </Link>
                    </Button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>File/Order No</TableHead>
                        <TableHead>Vessel Name</TableHead>
                        <TableHead>Port</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Cargo (MT)</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredReports.map((report, index) => (
                        <motion.tr
                          key={report.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: index * 0.05 }}
                          className="group"
                        >
                          <TableCell className="font-medium">
                            {report.file_order_no || "-"}
                          </TableCell>
                          <TableCell>{report.vessel_name}</TableCell>
                          <TableCell>{report.port || "-"}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2 text-muted-foreground">
                              <Calendar className="w-4 h-4" />
                              {format(new Date(report.created_at), "dd MMM yyyy")}
                            </div>
                          </TableCell>
                          <TableCell>
                            {report.cargo_loaded_discharged
                              ? report.cargo_loaded_discharged.toLocaleString()
                              : "-"}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={report.status === "completed" ? "default" : "secondary"}
                            >
                              {report.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                              <Button variant="ghost" size="icon" asChild>
                                <Link to={`/tools/draught-survey/${report.id}`}>
                                  <Eye className="w-4 h-4" />
                                </Link>
                              </Button>
                              <Button variant="ghost" size="icon" asChild>
                                <Link to={`/tools/draught-survey/${report.id}/edit`}>
                                  <Pencil className="w-4 h-4" />
                                </Link>
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setDeleteId(report.id)}
                              >
                                <Trash2 className="w-4 h-4 text-destructive" />
                              </Button>
                            </div>
                          </TableCell>
                        </motion.tr>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Report?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the
              draught survey report.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Layout>
  );
}
