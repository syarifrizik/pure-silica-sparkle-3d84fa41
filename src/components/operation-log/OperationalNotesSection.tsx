import { useState, useMemo } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { OperationLog } from "@/types/operationLog";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { ChevronDown, FileText, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatNotesWithDashes } from "@/lib/notesUtils";

interface OperationalNotesSectionProps {
  logs: OperationLog[];
}

function ExpandableText({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const isLong = text.length > 120;

  return (
    <p
      className={cn(
        "whitespace-pre-wrap cursor-pointer transition-all",
        !expanded && isLong && "line-clamp-3"
      )}
      onClick={(e) => {
        e.stopPropagation();
        if (isLong) setExpanded(!expanded);
      }}
      title={isLong ? (expanded ? "Klik untuk menutup" : "Klik untuk melihat selengkapnya") : undefined}
    >
      {text}
      {isLong && !expanded && (
        <span className="text-primary/70 ml-1 text-[10px] font-medium">…</span>
      )}
    </p>
  );
}

export function OperationalNotesSection({ logs }: OperationalNotesSectionProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [search, setSearch] = useState("");

  // Filter logs that have notes or auto_notes
  const logsWithNotes = useMemo(() => {
    return logs
      .filter((log) => log.notes || log.auto_notes)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [logs]);

  const filteredNotes = useMemo(() => {
    if (!search.trim()) return logsWithNotes;
    const q = search.toLowerCase();
    return logsWithNotes.filter(
      (log) =>
        log.notes?.toLowerCase().includes(q) ||
        log.auto_notes?.toLowerCase().includes(q) ||
        log.date.includes(q) ||
        log.shift.toLowerCase().includes(q)
    );
  }, [logsWithNotes, search]);

  if (logsWithNotes.length === 0) return null;

  return (
    <div className="no-export mt-6">
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CollapsibleTrigger className="flex items-center gap-1.5 md:gap-2 w-full p-2 md:p-3 rounded-lg border border-primary/30 bg-gradient-to-r from-primary/15 to-primary/5 hover:from-primary/25 hover:to-primary/10 shadow-sm hover:shadow-md transition-all">
          <FileText className="h-3.5 w-3.5 md:h-4 md:w-4 text-primary shrink-0" />
          <span className="font-semibold text-xs md:text-sm flex-1 text-left text-foreground">
            Catatan Operasional
          </span>
          <span className="text-[9px] md:text-[10px] text-muted-foreground hidden sm:inline">
            {isOpen ? "Tutup" : "Lihat"}
          </span>
          <Badge variant="secondary" className="text-[10px] md:text-xs">
            {logsWithNotes.length}
          </Badge>
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 md:h-4 md:w-4 text-primary transition-transform duration-200",
              isOpen && "rotate-180"
            )}
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-2">
          <div className="border rounded-lg bg-card">
            <div className="p-3 border-b">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Cari catatan..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-8 text-sm"
                />
              </div>
            </div>
            <div className="max-h-[400px] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                     <TableHead className="w-[80px] md:w-[100px] text-[10px] md:text-xs">Tanggal</TableHead>
                     <TableHead className="w-[50px] md:w-[70px] text-[10px] md:text-xs">Shift</TableHead>
                     <TableHead className="text-[10px] md:text-xs">Catatan Sistem</TableHead>
                     <TableHead className="text-[10px] md:text-xs whitespace-nowrap">Catatan/Kendala</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredNotes.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground py-6">
                        Tidak ada catatan ditemukan
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredNotes.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="text-xs font-medium whitespace-nowrap">
                          {format(new Date(log.date), "dd MMM yyyy", { locale: idLocale })}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-xs">
                            {log.shift === "pagi" ? "Pagi" : "Malam"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-[300px]">
                          {log.auto_notes ? (
                            <ExpandableText text={formatNotesWithDashes(log.auto_notes) || log.auto_notes} />
                          ) : (
                            <span className="text-muted-foreground/50">-</span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs max-w-[300px]">
                          {log.notes ? (
                            <ExpandableText text={log.notes.replace(/\s*\[Weather Timeline:[^\]]*\]/g, '').trim()} />
                          ) : (
                            <span className="text-muted-foreground/50">-</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
