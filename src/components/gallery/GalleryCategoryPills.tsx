import { motion } from "framer-motion";

interface GalleryCategoryPillsProps {
  categories: string[];
  selectedCategory: string;
  onCategoryChange: (category: string) => void;
}

export function GalleryCategoryPills({ 
  categories, 
  selectedCategory, 
  onCategoryChange 
}: GalleryCategoryPillsProps) {
  return (
    <motion.div 
      className="overflow-x-auto hide-scrollbar -mx-4 px-4 md:mx-0 md:px-0"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.15 }}
    >
      <div className="flex items-center gap-2 w-max md:w-auto md:flex-wrap">
        {categories.map((category, index) => (
          <motion.button
            key={category}
            onClick={() => onCategoryChange(category)}
            className={`relative px-4 py-2.5 rounded-full text-sm font-medium whitespace-nowrap transition-all ${
              selectedCategory === category
                ? 'bg-primary text-primary-foreground shadow-lg shadow-primary/25'
                : 'bg-muted/50 text-muted-foreground border border-border/50 hover:bg-muted hover:text-foreground hover:border-border'
            }`}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3, delay: index * 0.03 }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            {selectedCategory === category && (
              <motion.span
                className="absolute inset-0 rounded-full bg-primary"
                layoutId="activePill"
                transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
              />
            )}
            <span className="relative z-10">{category}</span>
          </motion.button>
        ))}
      </div>
    </motion.div>
  );
}
