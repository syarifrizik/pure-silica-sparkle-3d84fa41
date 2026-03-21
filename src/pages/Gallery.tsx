import { Layout } from "@/components/layout/Layout";
import { useState, useMemo } from "react";
import { X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  GallerySearchBar,
  GalleryFilterPopup,
  GalleryViewToggle,
  GalleryCategoryPills,
  GalleryCard,
  GalleryListItem,
  type ViewMode,
} from "@/components/gallery";

const galleryImages = [
  {
    id: 1,
    src: "https://images.unsplash.com/photo-504328345606-18bbc8c9d7d1?w=800&h=600&fit=crop",
    title: "Mining operations",
    category: "Operations",
    description: "Our state-of-the-art mining operations ensure quality extraction of raw materials.",
  },
  {
    id: 2,
    src: "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=800&h=600&fit=crop",
    title: "Quartz sand processing",
    category: "Processing",
    description: "Advanced processing techniques for premium quality quartz sand.",
  },
  {
    id: 3,
    src: "https://images.unsplash.com/photo-1589829545856-d10d557cf95f?w=800&h=600&fit=crop",
    title: "Sand deposits",
    category: "Raw Materials",
    description: "Natural sand deposits with high silica content.",
  },
  {
    id: 4,
    src: "https://images.unsplash.com/photo-1581093458791-9d42e3c7e117?w=800&h=600&fit=crop",
    title: "Quality testing",
    category: "Quality Control",
    description: "Rigorous quality testing to meet international standards.",
  },
  {
    id: 5,
    src: "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=800&h=600&fit=crop",
    title: "Product packaging",
    category: "Packaging",
    description: "Professional packaging for safe transportation worldwide.",
  },
  {
    id: 6,
    src: "https://images.unsplash.com/photo-1494412574643-ff11b0a5c1c3?w=800&h=600&fit=crop",
    title: "Export shipment",
    category: "Export",
    description: "Global export capabilities to serve international markets.",
  },
  {
    id: 7,
    src: "https://images.unsplash.com/photo-1497435334941-8c899ee9e8e9?w=800&h=600&fit=crop",
    title: "Processing facility",
    category: "Processing",
    description: "Modern processing facility with advanced equipment.",
  },
  {
    id: 8,
    src: "https://images.unsplash.com/photo-1621905252507-b35492cc74b4?w=800&h=600&fit=crop",
    title: "Loading operations",
    category: "Operations",
    description: "Efficient loading operations for timely delivery.",
  },
];

const categories = ["All", "Operations", "Processing", "Raw Materials", "Quality Control", "Packaging", "Export"];

type SortOption = 'newest' | 'oldest' | 'a-z' | 'z-a';

interface GalleryImage {
  id: number;
  src: string;
  title: string;
  category: string;
  description?: string;
}

const Gallery = () => {
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [lightboxImage, setLightboxImage] = useState<GalleryImage | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  const filteredAndSortedImages = useMemo(() => {
    let result = galleryImages;

    // Filter by category
    if (selectedCategory !== "All") {
      result = result.filter((img) => img.category === selectedCategory);
    }

    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (img) =>
          img.title.toLowerCase().includes(query) ||
          img.category.toLowerCase().includes(query) ||
          img.description?.toLowerCase().includes(query)
      );
    }

    // Sort
    switch (sortBy) {
      case 'oldest':
        result = [...result].sort((a, b) => a.id - b.id);
        break;
      case 'newest':
        result = [...result].sort((a, b) => b.id - a.id);
        break;
      case 'a-z':
        result = [...result].sort((a, b) => a.title.localeCompare(b.title));
        break;
      case 'z-a':
        result = [...result].sort((a, b) => b.title.localeCompare(a.title));
        break;
    }

    return result;
  }, [selectedCategory, searchQuery, sortBy]);

  const handleResetFilters = () => {
    setSortBy('newest');
    setSearchQuery('');
    setSelectedCategory('All');
  };

  return (
    <Layout>
      {/* Hero */}
      <section className="pt-32 pb-12 relative">
        <div className="absolute inset-0 bg-gradient-to-br from-background via-background to-surface" />
        <div className="container-custom relative z-10">
          <motion.div 
            className="max-w-3xl"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <span className="text-sm font-medium text-primary mb-4 block">
              Gallery
            </span>
            <h1 className="font-display text-4xl md:text-5xl lg:text-6xl font-bold text-foreground mb-6">
              See Our Operations
            </h1>
            <p className="text-lg text-muted-foreground">
              Explore our mining, processing, and export operations through our gallery. 
              Quality and professionalism in every step.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Search & Filters */}
      <section className="py-4">
        <div className="container-custom space-y-4">
          {/* Search Bar, Filter & View Toggle Row */}
          <div className="flex items-center gap-2">
            <GallerySearchBar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onFilterClick={() => setIsFilterOpen(true)}
            />
            <GalleryViewToggle 
              viewMode={viewMode} 
              onViewModeChange={setViewMode} 
            />
          </div>

          {/* Category Pills */}
          <GalleryCategoryPills
            categories={categories}
            selectedCategory={selectedCategory}
            onCategoryChange={setSelectedCategory}
          />
        </div>
      </section>

      {/* Gallery Content */}
      <section className="section-padding pt-8">
        <div className="container-custom">
          {filteredAndSortedImages.length === 0 ? (
            <motion.div 
              className="text-center py-20"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <p className="text-muted-foreground text-lg">No images found matching your criteria.</p>
            </motion.div>
          ) : viewMode === 'list' ? (
            <motion.div className="space-y-3" layout>
              <AnimatePresence mode="popLayout">
                {filteredAndSortedImages.map((image, index) => (
                  <GalleryListItem
                    key={image.id}
                    image={image}
                    index={index}
                    onClick={() => setLightboxImage(image)}
                  />
                ))}
              </AnimatePresence>
            </motion.div>
          ) : (
            <motion.div 
              className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 md:gap-6"
              layout
            >
              <AnimatePresence mode="popLayout">
                {filteredAndSortedImages.map((image, index) => (
                  <GalleryCard
                    key={image.id}
                    image={image}
                    index={index}
                    onClick={() => setLightboxImage(image)}
                  />
                ))}
              </AnimatePresence>
            </motion.div>
          )}
        </div>
      </section>

      {/* Filter Popup */}
      <GalleryFilterPopup
        isOpen={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        sortBy={sortBy}
        onSortChange={setSortBy}
        onReset={handleResetFilters}
      />

      {/* Lightbox */}
      <AnimatePresence>
        {lightboxImage && (
          <motion.div
            className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setLightboxImage(null)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
          >
            <motion.button
              className="absolute top-6 right-6 w-10 h-10 rounded-full bg-muted flex items-center justify-center hover:bg-muted/80 transition-colors z-10"
              onClick={() => setLightboxImage(null)}
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
            >
              <X className="w-5 h-5" />
            </motion.button>
            <motion.div 
              className="max-w-4xl w-full"
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              transition={{ duration: 0.3 }}
            >
              <img
                src={lightboxImage.src}
                alt={lightboxImage.title}
                className="w-full rounded-2xl"
                onClick={(e) => e.stopPropagation()}
              />
              <div className="mt-4 text-center">
                <span className="text-sm text-primary font-medium">
                  {lightboxImage.category}
                </span>
                <h3 className="text-xl font-semibold text-foreground">
                  {lightboxImage.title}
                </h3>
                {lightboxImage.description && (
                  <p className="text-muted-foreground mt-2 max-w-xl mx-auto">
                    {lightboxImage.description}
                  </p>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Layout>
  );
};

export default Gallery;
