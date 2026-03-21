import { LayoutGrid, List } from "lucide-react";
import { motion } from "framer-motion";

export type ViewMode = 'grid' | 'list';

interface GalleryViewToggleProps {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
}

export function GalleryViewToggle({ viewMode, onViewModeChange }: GalleryViewToggleProps) {
  const toggleView = () => {
    onViewModeChange(viewMode === 'grid' ? 'list' : 'grid');
  };

  return (
    <motion.button
      onClick={toggleView}
      className="h-10 w-10 rounded-xl bg-muted/50 border border-border/50 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.95 }}
      title={viewMode === 'grid' ? 'Switch to List' : 'Switch to Grid'}
    >
      {viewMode === 'grid' ? (
        <List className="w-4 h-4" />
      ) : (
        <LayoutGrid className="w-4 h-4" />
      )}
    </motion.button>
  );
}
