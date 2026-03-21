import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MoreHorizontal } from "lucide-react";

interface PaginationJumpProps {
  totalPages: number;
  onPageSelect: (page: number) => void;
}

export function PaginationJump({ totalPages, onPageSelect }: PaginationJumpProps) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");

  const handleGo = () => {
    const page = parseInt(value);
    if (page >= 1 && page <= totalPages) {
      onPageSelect(page);
      setOpen(false);
      setValue("");
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9 cursor-pointer"
        >
          <MoreHorizontal className="h-4 w-4" />
          <span className="sr-only">Lompat halaman</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-48 p-3" align="center">
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">Lompat ke halaman (1-{totalPages})</p>
          <div className="flex gap-2">
            <Input
              type="number"
              min={1}
              max={totalPages}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleGo()}
              placeholder="No."
              className="h-8 text-sm"
              autoFocus
            />
            <Button size="sm" className="h-8 px-3" onClick={handleGo}>
              Go
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
