import { Layout } from "@/components/layout/Layout";
import { Link } from "react-router-dom";
import { ArrowRight, Download, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";

const products = [
  {
    id: "dried-sand",
    title: "Dried & Graded Quartz Sand",
    description: "High-quality dried and graded quartz sand for glass manufacturing, water filtration systems, and construction applications. Our dried sand undergoes controlled moisture reduction and precise grading to ensure consistent particle size distribution.",
    image: "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=800&h=500&fit=crop",
    tags: ["Glass", "Water Filtration", "Construction"],
    specs: [
      { label: "SiO2 Content", value: "99.65%" },
      { label: "Moisture", value: "<0.5%" },
      { label: "Available Sizes", value: "0.1mm - 2.0mm" },
      { label: "Color", value: "White to Off-white" },
    ],
    applications: [
      "Float glass manufacturing",
      "Container glass production",
      "Water treatment filters",
      "Concrete & mortar",
      "Landscaping & decorative use",
    ],
  },
  {
    id: "silica-flour",
    title: "Silica Flour",
    description: "Ultra-fine silica flour for ceramics, paints, coatings, and various chemical applications. Finely ground to achieve consistent particle size below 75 microns for optimal dispersion and performance.",
    image: "https://images.unsplash.com/photo-1589829545856-d10d557cf95f?w=800&h=500&fit=crop",
    tags: ["Ceramics", "Paints", "Chemicals"],
    specs: [
      { label: "SiO2 Content", value: "99.65%" },
      { label: "Particle Size", value: "<75 microns" },
      { label: "Moisture", value: "<0.3%" },
      { label: "Whiteness", value: ">90%" },
    ],
    applications: [
      "Ceramic glazes & bodies",
      "Paint & coating fillers",
      "Rubber compounding",
      "Fiberglass production",
      "Chemical manufacturing",
    ],
  },
  {
    id: "foundry-sand",
    title: "Foundry Sand",
    description: "Specialty quartz sand designed for foundry casting and metal manufacturing processes. Engineered for excellent thermal stability, refractoriness, and optimal grain shape for casting applications.",
    image: "https://images.unsplash.com/photo-1504328345606-18bbc8c9d7d1?w=800&h=500&fit=crop",
    tags: ["Foundry", "Metal Casting"],
    specs: [
      { label: "SiO2 Content", value: "98%+" },
      { label: "AFS GFN", value: "40-70" },
      { label: "Shape", value: "Sub-angular to Rounded" },
      { label: "Refractoriness", value: ">1700°C" },
    ],
    applications: [
      "Iron & steel casting",
      "Aluminum foundry",
      "Core making",
      "Mold preparation",
      "Investment casting",
    ],
  },
  {
    id: "frac-sand",
    title: "Frac Sand",
    description: "Premium frac sand for oil and gas hydraulic fracturing operations with optimal grain properties. High crush resistance and sphericity for maximum proppant performance in unconventional well stimulation.",
    image: "https://images.unsplash.com/photo-1497435334941-8c899ee9e8e9?w=800&h=500&fit=crop",
    tags: ["Oil & Gas", "Energy"],
    specs: [
      { label: "SiO2 Content", value: "99.65%" },
      { label: "Sphericity", value: ">0.7" },
      { label: "Roundness", value: ">0.7" },
      { label: "Crush Resistance", value: "API/ISO Compliant" },
    ],
    applications: [
      "Hydraulic fracturing",
      "Well stimulation",
      "Proppant applications",
      "Oil & gas production",
      "Geothermal wells",
    ],
  },
];

const Products = () => {
  return (
    <Layout>
      {/* Hero */}
      <section className="pt-32 pb-20 relative">
        <div className="absolute inset-0 bg-gradient-to-br from-background via-background to-surface" />
        <div className="container-custom relative z-10">
          <motion.div 
            className="max-w-3xl"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <span className="text-sm font-medium text-primary mb-4 block">
              Our Products
            </span>
            <h1 className="font-display text-4xl md:text-5xl lg:text-6xl font-bold text-foreground mb-6">
              Premium Quartz Sand Products
            </h1>
            <p className="text-lg text-muted-foreground mb-8">
              Comprehensive range of natural and processed quartz sand solutions 
              tailored for diverse industrial applications. All products feature 
              99.65% SiO2 purity, certified by Sucofindo.
            </p>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.3 }}
            >
              <Button asChild>
                <Link to="/quote">
                  Request Product Catalog
                  <Download className="w-4 h-4 ml-2" />
                </Link>
              </Button>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* Products List */}
      <section className="section-padding">
        <div className="container-custom space-y-20">
          {products.map((product, index) => (
            <motion.div
              key={product.id}
              id={product.id}
              className={`grid lg:grid-cols-2 gap-8 lg:gap-16 items-center`}
              initial={{ opacity: 0, y: 50 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-100px" }}
              transition={{ duration: 0.6 }}
            >
              {/* Image */}
              <motion.div 
                className={`${index % 2 === 1 ? "lg:order-2" : ""}`}
                whileHover={{ scale: 1.02 }}
                transition={{ duration: 0.3 }}
              >
                <div className="relative rounded-2xl overflow-hidden">
                  <img
                    src={product.image}
                    alt={product.title}
                    className="w-full h-64 md:h-80 object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-background/80 to-transparent" />
                  <div className="absolute bottom-4 left-4 flex flex-wrap gap-2">
                    {product.tags.map((tag, tagIndex) => (
                      <motion.span
                        key={tag}
                        className="text-xs px-3 py-1 rounded-full bg-primary/20 text-primary backdrop-blur-sm"
                        initial={{ opacity: 0, scale: 0.8 }}
                        whileInView={{ opacity: 1, scale: 1 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.3, delay: tagIndex * 0.1 }}
                      >
                        {tag}
                      </motion.span>
                    ))}
                  </div>
                </div>
              </motion.div>

              {/* Content */}
              <div className={`${index % 2 === 1 ? "lg:order-1" : ""}`}>
                <h2 className="font-display text-2xl md:text-3xl font-bold text-foreground mb-4">
                  {product.title}
                </h2>
                <p className="text-muted-foreground mb-6 leading-relaxed">
                  {product.description}
                </p>

                {/* Specifications */}
                <motion.div 
                  className="glass rounded-xl p-4 mb-6"
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: 0.2 }}
                >
                  <h3 className="text-sm font-semibold text-foreground mb-3">
                    Technical Specifications
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    {product.specs.map((spec) => (
                      <div key={spec.label}>
                        <span className="text-xs text-muted-foreground">
                          {spec.label}
                        </span>
                        <p className="text-sm font-medium text-foreground">
                          {spec.value}
                        </p>
                      </div>
                    ))}
                  </div>
                </motion.div>

                {/* Applications */}
                <div className="mb-6">
                  <h3 className="text-sm font-semibold text-foreground mb-3">
                    Applications
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {product.applications.map((app, appIndex) => (
                      <motion.div 
                        key={app} 
                        className="flex items-center gap-2"
                        initial={{ opacity: 0, x: -10 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.3, delay: appIndex * 0.05 }}
                      >
                        <CheckCircle2 className="w-4 h-4 text-accent flex-shrink-0" />
                        <span className="text-sm text-muted-foreground">{app}</span>
                      </motion.div>
                    ))}
                  </div>
                </div>

                <Button asChild variant="outline">
                  <Link to="/quote">
                    Request Quote
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Link>
                </Button>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="section-padding bg-surface/50">
        <div className="container-custom">
          <motion.div 
            className="glass rounded-3xl p-8 md:p-12 text-center"
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-50px" }}
            transition={{ duration: 0.6 }}
          >
            <h2 className="font-display text-2xl md:text-3xl font-bold text-foreground mb-4">
              Need Custom Specifications?
            </h2>
            <p className="text-muted-foreground max-w-2xl mx-auto mb-8">
              We offer customized grain sizes, packaging options, and processing 
              to meet your specific requirements. Contact our technical team today.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button asChild size="lg">
                <Link to="/contact">
                  Contact Technical Team
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link to="/quote">
                  Request Quote
                </Link>
              </Button>
            </div>
          </motion.div>
        </div>
      </section>
    </Layout>
  );
};

export default Products;
