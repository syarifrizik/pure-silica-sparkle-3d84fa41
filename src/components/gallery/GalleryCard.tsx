import { motion } from "framer-motion";

interface GalleryImage {
  id: number;
  src: string;
  title: string;
  category: string;
  description?: string;
}

interface GalleryCardProps {
  image: GalleryImage;
  index: number;
  onClick: () => void;
}

export function GalleryCard({ image, index, onClick }: GalleryCardProps) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.8 }}
      transition={{ duration: 0.4, delay: index * 0.03 }}
      className="group relative rounded-2xl overflow-hidden cursor-pointer bg-muted/30"
      onClick={onClick}
      whileHover={{ y: -8 }}
    >
      <img
        src={image.src}
        alt={image.title}
        className="w-full h-48 sm:h-56 object-cover transition-transform duration-700 group-hover:scale-110"
        loading="lazy"
      />
      
      {/* Improved gradient overlay for better text readability */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
      
      {/* Always visible content */}
      <div className="absolute bottom-0 left-0 right-0 p-3 sm:p-4">
        <span className="inline-block text-[10px] sm:text-xs text-white/80 font-semibold uppercase tracking-wider mb-1">
          {image.category}
        </span>
        <h3 className="text-white font-medium text-sm sm:text-base truncate drop-shadow-md">
          {image.title}
        </h3>
        {image.description && (
          <p className="text-white/70 text-xs sm:text-sm line-clamp-2 mt-1 drop-shadow-sm">
            {image.description}
          </p>
        )}
      </div>

      {/* Hover glow effect */}
      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
        <div className="absolute inset-0 bg-primary/5" />
      </div>
    </motion.div>
  );
}
