import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  useDuplicateDetection,
  useDeleteAllDuplicates,
  useDeleteAllDuplicatesFromLog,
  DuplicateLogSummary,
} from "@/hooks/useDuplicateDetection";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import {
  AlertTriangle,
  Loader2,
  ExternalLink,
  Trash2,
  CheckCircle2,
  Sun,
  Moon,
} from "lucide-react";

interface DuplicateDetectionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DuplicateDetectionDialog({
  open,
  onOpenChange,
}: DuplicateDetectionDialogProps) {
  const { data: duplicates, isLoading, refetch } = useDuplicateDetection();
  const deleteAllDuplicates = useDeleteAllDuplicates();
  const deleteLogDuplicates = useDeleteAllDuplicatesFromLog();
  
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [selectedLogForDelete, setSelectedLogForDelete] = useState<DuplicateLogSummary | null>(null);

  const totalDuplicateCount = duplicates?.reduce((sum, log) => sum + log.total_duplicates, 0) || 0;

  const handleDeleteAll = () => {
    if (!duplicates) return;
    deleteAllDuplicates.mutate(duplicates, {
      onSuccess: () => {
        setConfirmDeleteAll(false);
        refetch();
      },
    });
  };

  const handleDeleteLogDuplicates = () => {
    if (!selectedLogForDelete) return;
    deleteLogDuplicates.mutate(selectedLogForDelete.duplicate_groups, {
      onSuccess: () => {
        setSelectedLogForDelete(null);
        refetch();
      },
    });
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl max-h-[85vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Deteksi Duplikat Equipment
            </DialogTitle>
            <DialogDescription>
              Memeriksa laporan yang memiliki data equipment duplikat (entry identik lebih dari sekali)
            </DialogDescription>
          </DialogHeader>

          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <span className="ml-2 text-muted-foreground">Memeriksa duplikat...</span>
            </div>
          ) : duplicates && duplicates.length > 0 ? (
            <>
              {/* Summary */}
              <div className="flex items-center justify-between p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-lg">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <span className="text-sm font-medium">
                    Ditemukan {totalDuplicateCount} duplikat di {duplicates.length} laporan
                  </span>
                </div>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setConfirmDeleteAll(true)}
                  disabled={deleteAllDuplicates.isPending}
                >
                  {deleteAllDuplicates.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : (
                    <Trash2 className="h-4 w-4 mr-2" />
                  )}
                  Hapus Semua Duplikat
                </Button>
              </div>

              {/* List of logs with duplicates */}
              <ScrollArea className="h-[400px] pr-4">
                <Accordion type="multiple" className="space-y-2">
                  {duplicates.map((logSummary) => (
                    <AccordionItem
                      key={logSummary.operation_log_id}
                      value={logSummary.operation_log_id}
                      className="border rounded-lg px-4"
                    >
                      <AccordionTrigger className="hover:no-underline">
                        <div className="flex items-center justify-between w-full pr-4">
                          <div className="flex items-center gap-3">
                            {logSummary.shift === "pagi" ? (
                              <Sun className="h-4 w-4 text-amber-500" />
                            ) : (
                              <Moon className="h-4 w-4 text-blue-500" />
                            )}
                            <div className="text-left">
                              <div className="font-medium">
                                {format(new Date(logSummary.date), "dd MMMM yyyy", { locale: idLocale })} -{" "}
                                {logSummary.shift === "pagi" ? "Pagi" : "Malam"}
                              </div>
                              {logSummary.report_title && (
                                <div className="text-sm text-muted-foreground">
                                  {logSummary.report_title}
                                </div>
                              )}
                            </div>
                          </div>
                          <Badge variant="destructive" className="ml-2">
                            {logSummary.total_duplicates} duplikat
                          </Badge>
                        </div>
                      </AccordionTrigger>
                      <AccordionContent>
                        <div className="space-y-3 pt-2">
                          {/* Duplicate details */}
                          <div className="space-y-2">
                            {logSummary.duplicate_groups.map((group, idx) => (
                              <div
                                key={idx}
                                className="p-2 bg-muted/50 rounded-md text-sm"
                              >
                                <div className="flex items-center justify-between">
                                  <div>
                                    <span className="font-medium">
                                      {group.equipment_code || group.equipment_name}
                                    </span>
                                    {group.equipment_code && (
                                      <span className="text-muted-foreground ml-2">
                                        ({group.equipment_name})
                                      </span>
                                    )}
                                  </div>
                                  <Badge variant="outline" className="text-xs">
                                    {group.duplicate_count}x tercatat
                                  </Badge>
                                </div>
                                <div className="text-xs text-muted-foreground mt-1 space-y-0.5">
                                  {group.hm_start !== null && group.hm_end !== null && (
                                    <div>HM: {group.hm_start} → {group.hm_end}</div>
                                  )}
                                  {group.km_start !== null && group.km_end !== null && (
                                    <div>KM: {group.km_start} → {group.km_end}</div>
                                  )}
                                  {group.operator_name && (
                                    <div>Operator: {group.operator_name}</div>
                                  )}
                                  {group.fuel_filled !== null && group.fuel_filled > 0 && (
                                    <div>BBM: {group.fuel_filled} L</div>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>

                          <Separator />

                          {/* Actions */}
                          <div className="flex items-center justify-between gap-2">
                            <Link
                              to={`/tools/operation-log/${logSummary.operation_log_id}/edit`}
                              target="_blank"
                              onClick={() => onOpenChange(false)}
                            >
                              <Button variant="outline" size="sm">
                                <ExternalLink className="h-4 w-4 mr-2" />
                                Buka Laporan
                              </Button>
                            </Link>
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => setSelectedLogForDelete(logSummary)}
                              disabled={deleteLogDuplicates.isPending}
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              Hapus {logSummary.total_duplicates} Duplikat
                            </Button>
                          </div>
                        </div>
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </ScrollArea>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <CheckCircle2 className="h-12 w-12 text-green-500 mb-4" />
              <h3 className="text-lg font-medium">Tidak Ada Duplikat</h3>
              <p className="text-sm text-muted-foreground mt-1">
                Semua data equipment sudah bersih, tidak ada entry yang terduplikasi.
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Confirm Delete All Dialog */}
      <AlertDialog open={confirmDeleteAll} onOpenChange={setConfirmDeleteAll}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Semua Duplikat?</AlertDialogTitle>
            <AlertDialogDescription>
              Ini akan menghapus {totalDuplicateCount} entry duplikat dari {duplicates?.length || 0} laporan.
              Setiap equipment yang terduplikasi akan menyisakan 1 entry saja.
              <br /><br />
              <strong>Aksi ini tidak dapat dibatalkan.</strong>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteAllDuplicates.isPending}>
              Batal
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteAll}
              disabled={deleteAllDuplicates.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteAllDuplicates.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Trash2 className="h-4 w-4 mr-2" />
              )}
              Ya, Hapus Semua
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirm Delete Single Log Duplicates */}
      <AlertDialog 
        open={!!selectedLogForDelete} 
        onOpenChange={(open) => !open && setSelectedLogForDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Duplikat dari Laporan Ini?</AlertDialogTitle>
            <AlertDialogDescription>
              {selectedLogForDelete && (
                <>
                  Ini akan menghapus {selectedLogForDelete.total_duplicates} entry duplikat dari laporan:
                  <br />
                  <strong>
                    {format(new Date(selectedLogForDelete.date), "dd MMMM yyyy", { locale: idLocale })} - Shift{" "}
                    {selectedLogForDelete.shift === "pagi" ? "Pagi" : "Malam"}
                  </strong>
                  <br /><br />
                  Equipment yang akan dibersihkan:
                  <ul className="list-disc list-inside mt-2 text-sm">
                    {selectedLogForDelete.duplicate_groups.map((g, i) => (
                      <li key={i}>
                        {g.equipment_code || g.equipment_name} ({g.duplicate_count - 1} duplikat dihapus)
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteLogDuplicates.isPending}>
              Batal
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteLogDuplicates}
              disabled={deleteLogDuplicates.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteLogDuplicates.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Trash2 className="h-4 w-4 mr-2" />
              )}
              Ya, Hapus Duplikat
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
