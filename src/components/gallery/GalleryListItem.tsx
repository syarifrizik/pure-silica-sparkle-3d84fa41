import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";

interface GalleryImage {
  id: number;
  src: string;
  title: string;
  category: string;
  description?: string;
}

interface GalleryListItemProps {
  image: GalleryImage;
  index: number;
  onClick: () => void;
}

export function GalleryListItem({ image, index, onClick }: GalleryListItemProps) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      transition={{ duration: 0.4, delay: index * 0.05 }}
      className="group flex items-center gap-4 p-3 rounded-xl bg-muted/30 border border-border/50 cursor-pointer hover:bg-muted/50 hover:border-border transition-all"
      onClick={onClick}
    >
      {/* Small Image */}
      <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-lg overflow-hidden flex-shrink-0">
        <img
          src={image.src}
          alt={image.title}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
          loading="lazy"
        />
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <span className="text-[10px] sm:text-xs text-primary font-semibold uppercase tracking-wider">
          {image.category}
        </span>
        <h3 className="text-foreground font-semibold text-sm sm:text-base truncate">
          {image.title}
        </h3>
        {image.description && (
          <p className="text-muted-foreground text-xs sm:text-sm line-clamp-1 sm:line-clamp-2 mt-0.5">
            {image.description}
          </p>
        )}
      </div>

      {/* Arrow */}
      <motion.div
        className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-muted flex items-center justify-center text-muted-foreground group-hover:bg-primary group-hover:text-primary-foreground transition-colors flex-shrink-0"
        whileHover={{ scale: 1.1 }}
      >
        <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5" />
      </motion.div>
    </motion.div>
  );
}
