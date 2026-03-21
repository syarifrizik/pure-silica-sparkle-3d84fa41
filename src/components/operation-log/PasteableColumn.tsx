import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface PasteableColumnProps {
  label: string;
  placeholder: string;
  type: "date" | "text" | "number" | "shift" | "status";
  value: string;
  onChange: (value: string) => void;
  rowCount: number;
  expectedRows?: number;
  errors?: string[];
  required?: boolean;
}

export function PasteableColumn({
  label,
  placeholder,
  type,
  value,
  onChange,
  rowCount,
  expectedRows,
  errors = [],
  required = false,
}: PasteableColumnProps) {
  const hasRowMismatch = expectedRows !== undefined && rowCount !== expectedRows && rowCount > 0;
  const hasErrors = errors.length > 0;
  const isValid = rowCount > 0 && !hasRowMismatch && !hasErrors;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <Label className="text-xs font-medium">
          {label}
          {required && <span className="text-destructive ml-0.5">*</span>}
        </Label>
        <Badge
          variant={rowCount === 0 ? "secondary" : isValid ? "default" : "destructive"}
          className="text-[10px] h-4 px-1.5"
        >
          {rowCount} baris
        </Badge>
      </div>
      <Textarea
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "min-h-[120px] text-xs font-mono resize-none",
          hasRowMismatch && "border-destructive",
          hasErrors && "border-destructive"
        )}
      />
      {hasRowMismatch && (
        <p className="text-[10px] text-destructive">
          Butuh {expectedRows} baris, ada {rowCount}
        </p>
      )}
      {hasErrors && (
        <p className="text-[10px] text-destructive truncate" title={errors.join(", ")}>
          {errors[0]}
          {errors.length > 1 && ` (+${errors.length - 1} error)`}
        </p>
      )}
    </div>
  );
}
