import { Link } from "react-router-dom";
import { ArrowRight, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";

const products = [
  {
    id: "dried-sand",
    title: "Dried & Graded Quartz Sand",
    description: "High-quality dried and graded quartz sand for glass manufacturing, water filtration systems, and construction applications.",
    tags: ["Glass", "Water Filtration", "Construction"],
    image: "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=600&h=400&fit=crop",
  },
  {
    id: "silica-flour",
    title: "Silica Flour",
    description: "Ultra-fine silica flour for ceramics, paints, coatings, and various chemical applications.",
    tags: ["Ceramics", "Paints", "Chemicals"],
    image: "https://images.unsplash.com/photo-1589829545856-d10d557cf95f?w=600&h=400&fit=crop",
  },
  {
    id: "foundry-sand",
    title: "Foundry Sand",
    description: "Specialty quartz sand designed for foundry casting and metal manufacturing processes.",
    tags: ["Foundry", "Metal Casting"],
    image: "https://images.unsplash.com/photo-1504328345606-18bbc8c9d7d1?w=600&h=400&fit=crop",
  },
  {
    id: "frac-sand",
    title: "Frac Sand",
    description: "Premium frac sand for oil and gas hydraulic fracturing operations with optimal grain properties.",
    tags: ["Oil & Gas", "Energy"],
    image: "https://images.unsplash.com/photo-1497435334941-8c899ee9e8e9?w=600&h=400&fit=crop",
  },
];

export function ProductsSection() {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const nextSlide = () => {
    const maxIndex = isMobile ? products.length - 1 : products.length - 2;
    setCurrentIndex((prev) => (prev >= maxIndex ? 0 : prev + 1));
  };

  const prevSlide = () => {
    const maxIndex = isMobile ? products.length - 1 : products.length - 2;
    setCurrentIndex((prev) => (prev <= 0 ? maxIndex : prev - 1));
  };

  // Calculate translation percentage based on device
  const getTranslation = () => {
    if (isMobile) {
      return currentIndex * 100; // 100% per card on mobile
    }
    return currentIndex * 50; // 50% per card on desktop (2 cards visible)
  };

  return (
    <section className="section-padding">
      <div className="container-custom">
        {/* Header */}
        <motion.div 
          className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-12"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-50px" }}
          transition={{ duration: 0.5 }}
        >
          <div>
            <span className="text-sm font-medium text-primary mb-4 block">
              Our Products
            </span>
            <h2 className="font-display text-3xl md:text-4xl lg:text-5xl font-bold text-foreground">
              Premium Quartz Sand Products
            </h2>
            <p className="text-muted-foreground mt-4 max-w-2xl">
              Comprehensive range of natural and processed quartz sand solutions 
              tailored for diverse industrial applications.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <motion.button
              onClick={prevSlide}
              className="w-12 h-12 rounded-full glass flex items-center justify-center hover:bg-muted transition-colors"
              aria-label="Previous slide"
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.95 }}
            >
              <ArrowLeft className="w-5 h-5" />
            </motion.button>
            <motion.button
              onClick={nextSlide}
              className="w-12 h-12 rounded-full glass flex items-center justify-center hover:bg-muted transition-colors"
              aria-label="Next slide"
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.95 }}
            >
              <ArrowRight className="w-5 h-5" />
            </motion.button>
          </div>
        </motion.div>

        {/* Products Carousel */}
        <div className="relative overflow-hidden">
          <motion.div 
            className="flex"
            animate={{ x: `-${getTranslation()}%` }}
            transition={{ duration: 0.5, ease: [0.25, 0.4, 0.25, 1] }}
          >
            {products.map((product, index) => (
              <motion.div
                key={product.id}
                className="w-full flex-shrink-0 md:w-1/2 px-2 md:px-3"
                initial={{ opacity: 0, scale: 0.9 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
              >
                <div className="glass rounded-2xl overflow-hidden group hover-lift h-full">
                  {/* Image */}
                  <div className="relative h-48 md:h-56 overflow-hidden">
                    <img
                      src={product.image}
                      alt={product.title}
                      className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-card to-transparent" />
                  </div>
                  
                  {/* Content */}
                  <div className="p-6">
                    {/* Tags */}
                    <div className="flex flex-wrap gap-2 mb-4">
                      {product.tags.map((tag) => (
                        <span
                          key={tag}
                          className="text-xs px-3 py-1 rounded-full bg-primary/10 text-primary"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                    
                    <h3 className="font-display text-xl font-semibold text-foreground mb-3">
                      {product.title}
                    </h3>
                    <p className="text-sm text-muted-foreground mb-4 line-clamp-2">
                      {product.description}
                    </p>
                    <Link
                      to={`/products#${product.id}`}
                      className="text-sm font-medium text-primary hover:text-primary/80 inline-flex items-center gap-1 transition-colors group/link"
                    >
                      Learn More
                      <ArrowRight className="w-4 h-4 group-hover/link:translate-x-1 transition-transform" />
                    </Link>
                  </div>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </div>

        {/* Dots indicator */}
        <div className="flex justify-center gap-2 mt-8">
          {products.map((_, index) => {
            const maxIndex = isMobile ? products.length - 1 : products.length - 2;
            const isActive = isMobile 
              ? index === currentIndex 
              : index <= maxIndex && index === currentIndex;
            
            // On desktop, only show dots for positions where we can scroll to
            if (!isMobile && index > maxIndex) return null;
            
            return (
              <motion.button
                key={index}
                onClick={() => setCurrentIndex(index)}
                className={`h-2 rounded-full transition-all ${
                  isActive
                    ? "bg-primary w-8"
                    : "bg-muted-foreground/30 hover:bg-muted-foreground/50 w-2"
                }`}
                aria-label={`Go to slide ${index + 1}`}
                whileHover={{ scale: 1.2 }}
                whileTap={{ scale: 0.9 }}
              />
            );
          })}
        </div>

        {/* CTA */}
        <motion.div 
          className="text-center mt-12"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.3 }}
        >
          <Button asChild variant="outline" size="lg">
            <Link to="/products">
              Request Product Catalog
              <ArrowRight className="w-4 h-4 ml-2" />
            </Link>
          </Button>
        </motion.div>
      </div>
    </section>
  );
}
