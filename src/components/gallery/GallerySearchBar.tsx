import { Search, SlidersHorizontal } from "lucide-react";
import { motion } from "framer-motion";

interface GallerySearchBarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onFilterClick: () => void;
}

export function GallerySearchBar({ 
  searchQuery, 
  onSearchChange, 
  onFilterClick 
}: GallerySearchBarProps) {
  return (
    <motion.div 
      className="flex items-center gap-2 w-full"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.1 }}
    >
      {/* Search Input */}
      <div className="relative flex-1">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input
          type="text"
          placeholder="Search gallery..."
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          className="w-full h-10 pl-10 pr-3 rounded-xl bg-muted/50 border border-border/50 text-foreground text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all"
        />
      </div>

      {/* Filter Button */}
      <motion.button
        onClick={onFilterClick}
        className="h-10 w-10 flex-shrink-0 rounded-xl bg-muted/50 border border-border/50 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        title="Filter & Sort"
      >
        <SlidersHorizontal className="w-4 h-4" />
      </motion.button>
    </motion.div>
  );
}
