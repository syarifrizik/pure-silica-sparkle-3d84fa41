import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Plus, Trash2, ChevronDown, ChevronRight, MapPin, X, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";
import { parseIndonesianNumber } from "@/lib/indonesianNumber";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

export interface PitBreakdownEntry {
  id: string;
  pitName: string;
  volume: string;
}

/** Normalize pit location name: trim, collapse whitespace, keep embedded dashes (e.g. "FT 36-10") */
export function normalizePitName(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, ' ')       // Collapse multiple spaces
    .trim();
}

interface PitBreakdownInputProps {
  label: string;
  icon: React.ReactNode;
  iconColor: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: React.ReactNode;
  onEntriesChange?: (entries: PitBreakdownEntry[]) => void;
  initialEntries?: PitBreakdownEntry[];
  category?: string;
  allowDeleteSuggestions?: boolean;
}

export function PitBreakdownInput({
  label,
  icon,
  iconColor,
  value,
  onChange,
  placeholder = "0,00",
  hint,
  onEntriesChange,
  initialEntries = [],
  category,
  allowDeleteSuggestions = true,
}: PitBreakdownInputProps) {
  const createEmptyEntry = (): PitBreakdownEntry => ({
    id: `pit-${Date.now()}`,
    pitName: "",
    volume: "",
  });

  const [entries, setEntries] = useState<PitBreakdownEntry[]>(
    initialEntries.length > 0 ? initialEntries : [createEmptyEntry()]
  );
  const [showBreakdown, setShowBreakdown] = useState(true);
  const hasInitialized = useRef(false);
  const prevInitialRef = useRef<string>("");

  // Autocomplete state
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [activeSuggestionId, setActiveSuggestionId] = useState<string | null>(null);

  // Fetch pit location suggestions sorted by last_used_at DESC (MRU first)
  useEffect(() => {
    if (!category) return;
    const fetchSuggestions = async () => {
      const { data } = await supabase
        .from('pit_locations' as any)
        .select('name')
        .eq('category', category)
        .order('last_used_at', { ascending: false })
        .limit(20);
      if (data) {
        setSuggestions((data as any[]).map((d: any) => d.name));
      }
    };
    fetchSuggestions();
  }, [category]);

  const isSyncingFromParent = useRef(false);

  useEffect(() => {
    const serialized = JSON.stringify(initialEntries);
    if (serialized === prevInitialRef.current) return;
    prevInitialRef.current = serialized;

    if (initialEntries && initialEntries.length > 0) {
      isSyncingFromParent.current = true;
      setEntries(initialEntries);
      setShowBreakdown(true);
      hasInitialized.current = true;
    } else if (hasInitialized.current && entries.length > 0) {
      // Reset when initialEntries becomes empty (e.g. date change)
      isSyncingFromParent.current = true;
      setEntries([createEmptyEntry()]);
      setShowBreakdown(true);
    } else if (!hasInitialized.current) {
      hasInitialized.current = true;
    }
  }, [initialEntries]);

  const entriesTotal = useMemo(() => {
    return entries.reduce((sum, entry) => {
      return sum + parseIndonesianNumber(entry.volume);
    }, 0);
  }, [entries]);

  const mainValue = parseIndonesianNumber(value);
  const hasDiscrepancy = entries.length > 0 && Math.abs(mainValue - entriesTotal) > 0.01;

  useEffect(() => {
    if (entries.length > 0) {
      onChange(entriesTotal.toLocaleString("id-ID", { maximumFractionDigits: 3 }));
    }
  }, [entriesTotal, entries.length]);

  useEffect(() => {
    if (isSyncingFromParent.current) {
      isSyncingFromParent.current = false;
      return;
    }
    // Filter out completely empty entries before emitting to parent
    // Keep entries with volume even if pitName is empty
    const nonEmpty = entries.filter(e => e.pitName.trim() !== '' || parseIndonesianNumber(e.volume) > 0);
    onEntriesChange?.(nonEmpty);
  }, [entries]);

  const addEntry = () => {
    const newEntry: PitBreakdownEntry = {
      id: `pit-${Date.now()}`,
      pitName: "",
      volume: "",
    };
    const newEntries = [...entries, newEntry];
    setEntries(newEntries);
    setShowBreakdown(true);
  };

  const updateEntry = (id: string, field: keyof PitBreakdownEntry, newValue: string) => {
    const newEntries = entries.map(e => 
      e.id === id ? { ...e, [field]: newValue } : e
    );
    setEntries(newEntries);
  };

  const removeEntry = (id: string) => {
    const newEntries = entries.filter(e => e.id !== id);
    if (newEntries.length === 0) {
      // Always keep at least 1 entry
      setEntries([createEmptyEntry()]);
    } else {
      setEntries(newEntries);
    }
  };

  const selectSuggestion = useCallback((entryId: string, name: string) => {
    updateEntry(entryId, "pitName", name);
    setActiveSuggestionId(null);
    // Auto-focus volume input after selecting suggestion
    setTimeout(() => {
      const entryRow = document.querySelector(`[data-entry-id="${entryId}"]`);
      if (entryRow) {
        const volumeInput = entryRow.querySelector('input[inputmode="decimal"]') as HTMLInputElement;
        volumeInput?.focus();
      }
    }, 50);
  }, [entries]);

  const getFilteredSuggestions = (currentValue: string) => {
    if (!currentValue.trim()) return suggestions;
    return suggestions.filter(s => 
      s.toLowerCase().includes(currentValue.toLowerCase())
    );
  };

  const { toast } = useToast();

  const handleDeleteSuggestion = async (name: string) => {
    const { error } = await supabase
      .from('pit_locations' as any)
      .delete()
      .eq('name', name)
      .eq('category', category as string);
    if (!error) {
      setSuggestions(prev => prev.filter(s => s !== name));
    }
  };

  const handleRenameSuggestion = async (oldName: string) => {
    const newName = window.prompt(`Rename "${oldName}" menjadi:`, oldName);
    if (!newName || newName.trim() === '' || newName.trim() === oldName) return;
    const trimmedNew = newName.trim();

    // 1. Update pit_locations table
    const { error: pitError } = await supabase
      .from('pit_locations' as any)
      .update({ name: trimmedNew } as any)
      .eq('name', oldName)
      .eq('category', category as string);
    if (pitError) {
      toast({ title: 'Error', description: 'Gagal rename lokasi', variant: 'destructive' });
      return;
    }

    // 2. Bulk update operation_logs JSONB columns
    const breakdownCol = category === 'mining' ? 'mining_pit_breakdown' 
      : category === 'washing' ? 'washing_pit_breakdown' 
      : category === 'barging' ? 'barging_pit_breakdown' : null;
    
    if (breakdownCol) {
      // Fetch all logs that contain this pit name in the breakdown
      const { data: logs } = await supabase
        .from('operation_logs')
        .select(`id, ${breakdownCol}, auto_notes`)
        .not(breakdownCol, 'is', null);
      
      if (logs) {
        for (const log of logs) {
          const breakdown = (log as any)[breakdownCol] as any[];
          if (!Array.isArray(breakdown)) continue;
          const hasOldName = breakdown.some((e: any) => e.pitName === oldName);
          if (!hasOldName) continue;
          
          const updated = breakdown.map((e: any) => 
            e.pitName === oldName ? { ...e, pitName: trimmedNew } : e
          );
          
          // Also update auto_notes if it contains the old name
          let updatedAutoNotes = (log as any).auto_notes;
          if (updatedAutoNotes && updatedAutoNotes.includes(oldName)) {
            updatedAutoNotes = updatedAutoNotes.replaceAll(oldName, trimmedNew);
          }
          
          await supabase
            .from('operation_logs')
            .update({ 
              [breakdownCol]: updated,
              ...(updatedAutoNotes !== (log as any).auto_notes ? { auto_notes: updatedAutoNotes } : {}),
            } as any)
            .eq('id', log.id);
        }
      }
    }

    // 3. Update local suggestions
    setSuggestions(prev => prev.map(s => s === oldName ? trimmedNew : s));
    
    // 4. Update current entries if they reference the old name
    setEntries(prev => prev.map(e => e.pitName === oldName ? { ...e, pitName: trimmedNew } : e));
    
    toast({ title: 'Berhasil', description: `"${oldName}" → "${trimmedNew}" (semua data diupdate)` });
  };

  // Local typing state to prevent cursor jumping
  const [defaultTypingValue, setDefaultTypingValue] = useState("");

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label className="flex items-center gap-2">
          {icon}
          {label}
        </Label>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-6 px-2 text-xs gap-1 hover:bg-muted"
          onClick={addEntry}
          title="Tambah rincian per pit"
        >
          <Plus className="h-3 w-3" />
          <span className="hidden sm:inline">Pit</span>
        </Button>
      </div>

      {/* Read-only total display */}
      <div className={cn(
        "flex items-center gap-2 px-3 py-2 rounded-md border text-sm bg-muted/50",
        hasDiscrepancy && "border-destructive/50"
      )}>
        <span className="text-muted-foreground">Total:</span>
        <span className={cn("font-medium", hasDiscrepancy ? "text-destructive" : "text-foreground")}>
          {entriesTotal > 0 ? entriesTotal.toLocaleString("id-ID", { maximumFractionDigits: 3 }) : "0"} ton
        </span>
      </div>

      {/* Breakdown entries */}
      <Collapsible open={showBreakdown} onOpenChange={setShowBreakdown} defaultOpen={true}>
          <CollapsibleTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full justify-between h-7 px-2 text-xs"
            >
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3 w-3" />
                {entries.length} Lokasi
                {hasDiscrepancy && (
                  <Badge variant="destructive" className="text-xs h-4 px-1">
                    ≠ Total
                  </Badge>
                )}
              </span>
              {showBreakdown ? (
                <ChevronDown className="h-3 w-3" />
              ) : (
                <ChevronRight className="h-3 w-3" />
              )}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-2 pt-2">
            {entries.map((entry, index) => (
              <div key={entry.id} data-entry-id={entry.id} className="flex items-center gap-2 pl-2 border-l-2 border-muted">
                <div className="relative flex-1 min-w-0">
                  <Input
                    type="text"
                    placeholder={`Lokasi ${index + 1}`}
                    value={entry.pitName}
                    onChange={(e) => updateEntry(entry.id, "pitName", e.target.value)}
                    onFocus={() => setActiveSuggestionId(entry.id)}
                    onBlur={() => setTimeout(() => setActiveSuggestionId(null), 200)}
                    className="h-8 text-xs"
                    title={entry.pitName}
                  />
                  {activeSuggestionId === entry.id && suggestions.length > 0 && (
                    <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-popover border rounded-md shadow-md max-h-32 overflow-y-auto">
                      {getFilteredSuggestions(entry.pitName).map((s, i) => (
                        <div key={i} className="flex items-center group">
                          <button
                            type="button"
                            className="flex-1 text-left px-2 py-1.5 text-xs hover:bg-accent whitespace-normal break-words"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              selectSuggestion(entry.id, s);
                            }}
                          >
                            {s}
                          </button>
                          {allowDeleteSuggestions && (
                            <div className="flex shrink-0">
                              <button
                                type="button"
                                className="p-1.5 text-muted-foreground hover:text-primary"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleRenameSuggestion(s);
                                }}
                                title="Rename lokasi ini"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                className="p-1.5 text-muted-foreground hover:text-destructive"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  if (window.confirm(`Hapus lokasi "${s}" dari daftar?`)) {
                                    handleDeleteSuggestion(s);
                                  }
                                }}
                                title="Hapus lokasi ini"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <Input
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={entry.volume}
                  onChange={(e) => updateEntry(entry.id, "volume", e.target.value)}
                  className="w-24 h-8 text-xs"
                />
                <span className="text-xs text-muted-foreground">ton</span>
                {entries.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive"
                    onClick={() => removeEntry(entry.id)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                )}
              </div>
            ))}
            <div className="flex items-center justify-between text-xs px-2 py-1 bg-muted/50 rounded">
              <span className="text-muted-foreground">Total dari lokasi:</span>
              <span className={cn(
                "font-medium",
                hasDiscrepancy ? "text-destructive" : "text-foreground"
              )}>
                {entriesTotal.toLocaleString("id-ID", { maximumFractionDigits: 2 })} ton
              </span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full h-7 text-xs gap-1 text-muted-foreground hover:text-foreground"
              onClick={addEntry}
            >
              <Plus className="h-3 w-3" />
              Tambah Lokasi
            </Button>
          </CollapsibleContent>
        </Collapsible>
    </div>
  );
}
