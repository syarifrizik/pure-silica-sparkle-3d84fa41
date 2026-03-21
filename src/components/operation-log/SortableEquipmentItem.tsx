import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";
import { ReactNode } from "react";

interface SortableEquipmentItemProps {
  id: string;
  children: ReactNode;
  isDragging?: boolean;
}

export function SortableEquipmentItem({ id, children }: SortableEquipmentItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "relative",
        isDragging && "z-50"
      )}
    >
      {/* Drag overlay effect when dragging */}
      <div
        className={cn(
          "p-4 border rounded-lg space-y-4 bg-muted/30 transition-all duration-200",
          isDragging && "shadow-2xl border-primary bg-background scale-[1.02] opacity-95 ring-2 ring-primary/20",
          !isDragging && "hover:border-muted-foreground/30"
        )}
      >
        {/* Drag handle */}
        <div className="absolute left-2 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
          <div
            {...attributes}
            {...listeners}
            className={cn(
              "cursor-grab active:cursor-grabbing p-2 -m-2 rounded hover:bg-muted touch-none",
              "flex items-center justify-center"
            )}
            title="Drag untuk memindahkan"
          >
            <GripVertical className="h-5 w-5 text-muted-foreground" />
          </div>
        </div>
        
        {/* Visible drag handle bar at top */}
        <div 
          {...attributes}
          {...listeners}
          className={cn(
            "absolute top-0 left-0 right-0 h-6 cursor-grab active:cursor-grabbing flex items-center justify-center",
            "bg-gradient-to-b from-muted/50 to-transparent rounded-t-lg",
            "opacity-60 hover:opacity-100 transition-opacity touch-none"
          )}
          title="Drag untuk memindahkan urutan"
        >
          <div className="flex gap-1">
            <div className="w-8 h-1 rounded-full bg-muted-foreground/30" />
          </div>
        </div>
        
        <div className="pt-2">
          {children}
        </div>
      </div>
    </div>
  );
}
