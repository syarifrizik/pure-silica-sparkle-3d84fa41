import { useState, useEffect } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { AlertTriangle, Settings, CheckCircle2, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

const REMINDER_KEY = "post_download_reminder_message";
const REMINDER_ENABLED_KEY = "post_download_reminder_enabled";
const REMINDER_TITLE_KEY = "post_download_reminder_title";

const DEFAULT_TITLE = "Reminder Sebelum Kirim";
const DEFAULT_MESSAGE = `✅ Pastikan cross-check sebelum kirim:

- Produksi (Mining/Washing/Barging) sudah sesuai?
- HM Awal & Akhir cocok dengan buku?
- KM Awal & Akhir cocok dengan odometer?
- BBM Terisi sesuai dengan catatan?
- Operator sudah benar?
- Stock Ore sudah benar?`;

// Helper: read from localStorage with defaults
function getLocalEnabled(): boolean {
  const saved = localStorage.getItem(REMINDER_ENABLED_KEY);
  return saved !== "false";
}
function getLocalMessage(): string {
  return localStorage.getItem(REMINDER_KEY) || DEFAULT_MESSAGE;
}
function getLocalTitle(): string {
  return localStorage.getItem(REMINDER_TITLE_KEY) || DEFAULT_TITLE;
}

// Public getter used by ExportDialog etc.
export function getPostDownloadReminderEnabled(): boolean {
  return getLocalEnabled();
}
export function getPostDownloadReminderMessage(): string {
  return getLocalMessage();
}
export function getPostDownloadReminderTitle(): string {
  return getLocalTitle();
}

// Boot-time sync: load user's reminder settings from Supabase into localStorage
export async function syncReminderSettingsFromSupabase(userId: string) {
  await loadFromSupabase(userId);
}

// Sync helpers
async function loadFromSupabase(userId: string) {
  const { data } = await supabase
    .from("user_settings")
    .select("reminder_enabled, reminder_title, reminder_message")
    .eq("user_id", userId)
    .maybeSingle();
  
  if (data) {
    localStorage.setItem(REMINDER_ENABLED_KEY, String(data.reminder_enabled ?? true));
    if (data.reminder_title) localStorage.setItem(REMINDER_TITLE_KEY, data.reminder_title);
    if (data.reminder_message) localStorage.setItem(REMINDER_KEY, data.reminder_message);
    return data;
  }
  return null;
}

async function saveToSupabase(userId: string, settings: { enabled: boolean; title: string; message: string }) {
  localStorage.setItem(REMINDER_ENABLED_KEY, String(settings.enabled));
  localStorage.setItem(REMINDER_TITLE_KEY, settings.title);
  localStorage.setItem(REMINDER_KEY, settings.message);

  const { error } = await supabase
    .from("user_settings")
    .upsert({
      user_id: userId,
      reminder_enabled: settings.enabled,
      reminder_title: settings.title,
      reminder_message: settings.message,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
  
  if (error) console.error("Failed to save reminder settings:", error);
}

// Parse message into structured lines for rendering
function renderFormattedMessage(message: string) {
  const lines = message.split('\n');
  
  return (
    <div className="space-y-1.5">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1.5" />;
        
        if (/^[-•]\s/.test(trimmed)) {
          const text = trimmed.replace(/^[-•]\s*/, '');
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
              <span className="text-sm text-foreground leading-relaxed">{text}</span>
            </div>
          );
        }
        
        return (
          <p key={i} className="text-sm font-medium text-foreground leading-relaxed">{trimmed}</p>
        );
      })}
    </div>
  );
}

interface PostDownloadReminderProps {
  open: boolean;
  onClose: () => void;
}

export function PostDownloadReminder({ open, onClose }: PostDownloadReminderProps) {
  const { user } = useAuth();
  // Initialize from localStorage immediately (no loading state)
  const [message, setMessage] = useState(getLocalMessage());
  const [title, setTitle] = useState(getLocalTitle());
  const [isLoading, setIsLoading] = useState(false);

  // Silently sync from Supabase in background (don't show loading spinner)
  useEffect(() => {
    if (open && user?.id) {
      loadFromSupabase(user.id).then((data) => {
        if (data) {
          setTitle(data.reminder_title || DEFAULT_TITLE);
          setMessage(data.reminder_message || DEFAULT_MESSAGE);
        }
      });
    }
  }, [open, user?.id]);

  return (
    <AlertDialog open={open} onOpenChange={(v) => !v && onClose()}>
      <AlertDialogContent className="max-w-md w-[calc(100%-2rem)] mx-auto rounded-2xl">
        <AlertDialogHeader className="text-left">
          <AlertDialogTitle className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="mt-3 p-4 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/40 text-left">
              {isLoading ? (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="h-4 w-4 animate-spin text-primary mr-2" />
                  <span className="text-sm text-muted-foreground">Memuat...</span>
                </div>
              ) : (
                renderFormattedMessage(message)
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="sm:justify-end">
          <AlertDialogAction onClick={onClose} className="w-full sm:w-auto">
            Sudah Dicek ✓
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

interface ReminderSettingsProps {
  open: boolean;
  onClose: () => void;
}

export function ReminderSettings({ open, onClose }: ReminderSettingsProps) {
  const { user } = useAuth();
  const [message, setMessage] = useState(getLocalMessage());
  const [enabled, setEnabled] = useState(getLocalEnabled());
  const [title, setTitle] = useState(getLocalTitle());
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Load from Supabase on open
  useEffect(() => {
    if (open && user?.id) {
      setIsLoading(true);
      loadFromSupabase(user.id).then((data) => {
        if (data) {
          setEnabled(data.reminder_enabled ?? true);
          setTitle(data.reminder_title || DEFAULT_TITLE);
          setMessage(data.reminder_message || DEFAULT_MESSAGE);
        }
      }).finally(() => setIsLoading(false));
    }
  }, [open, user?.id]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      if (user?.id) {
        await saveToSupabase(user.id, { enabled, title, message });
      } else {
        localStorage.setItem(REMINDER_ENABLED_KEY, String(enabled));
        localStorage.setItem(REMINDER_TITLE_KEY, title);
        localStorage.setItem(REMINDER_KEY, message);
      }
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  if (!open) return null;

  return (
    <AlertDialog open={open} onOpenChange={(v) => !v && onClose()}>
      <AlertDialogContent className="max-w-lg w-[calc(100%-2rem)] mx-auto rounded-2xl max-h-[90vh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Settings className="h-5 w-5" />
            Pengaturan Reminder Download
          </AlertDialogTitle>
        </AlertDialogHeader>

        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-primary mr-2" />
            <span className="text-sm text-muted-foreground">Memuat pengaturan...</span>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-muted/50">
              <Label htmlFor="reminder-enabled" className="text-sm font-medium cursor-pointer">
                Tampilkan reminder setelah download
              </Label>
              <Switch
                id="reminder-enabled"
                checked={enabled}
                onCheckedChange={setEnabled}
              />
            </div>
            
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Judul Reminder</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Judul reminder..."
                className="text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Pesan Reminder</Label>
              <p className="text-xs text-muted-foreground">
                Gunakan <code className="bg-muted px-1 rounded">-</code> di awal baris untuk membuat daftar checklist
              </p>
              <Textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={8}
                placeholder="Tulis pesan reminder..."
                className="text-sm font-mono"
              />
            </div>

            {/* Live preview */}
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Preview:</Label>
              <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/40">
                {renderFormattedMessage(message)}
              </div>
            </div>

            <div className="flex justify-between pt-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setMessage(DEFAULT_MESSAGE);
                  setTitle(DEFAULT_TITLE);
                }}
              >
                Reset ke Default
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={onClose}>
                  Batal
                </Button>
                <Button size="sm" onClick={handleSave} disabled={isSaving}>
                  {isSaving && <Loader2 className="h-3 w-3 animate-spin mr-1" />}
                  Simpan
                </Button>
              </div>
            </div>
          </div>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
