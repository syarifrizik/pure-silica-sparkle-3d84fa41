import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";

const highlights = [
  "Premium quality guaranteed",
  "IUP licensed until 2044",
  "Customized grain sizes available",
  "Competitive pricing",
  "FOB Kendawangan Port delivery",
  "Sucofindo certified (SNI)",
];

const stats = [
  { value: "4,370", unit: "Ha", label: "Mining Area" },
  { value: "120K", unit: "MT", label: "Monthly Capacity" },
  { value: "2044", unit: "", label: "License Valid" },
  { value: "99.65", unit: "%", label: "SiO₂ Purity" },
];

export function AboutSection() {
  return (
    <section className="section-padding bg-surface/50">
      <div className="container-custom">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-start">
          {/* Left Content */}
          <motion.div
            initial={{ opacity: 0, x: -40 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-50px" }}
            transition={{ duration: 0.6 }}
          >
            <span className="text-sm font-medium text-primary mb-4 block">
              About Us
            </span>
            <h2 className="font-display text-3xl md:text-4xl lg:text-5xl font-bold text-foreground mb-6">
              Leading Quartz Sand Supplier & Exporter
            </h2>
            
            {/* Stats Cards - Mobile only (after title) */}
            <div className="grid grid-cols-2 gap-3 mb-6 lg:hidden">
              {stats.map((stat, index) => (
                <motion.div 
                  key={stat.label}
                  className="glass rounded-xl p-4 text-center"
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: index * 0.1 }}
                >
                  <div className="font-display text-2xl font-bold text-foreground">
                    {stat.value}
                    {stat.unit && <span className="text-primary text-lg">{stat.unit}</span>}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{stat.label}</p>
                </motion.div>
              ))}
            </div>
            
            <p className="text-muted-foreground mb-8 leading-relaxed">
              PT Silica Jayaraya Mineral is a licensed quartz sand mining company based 
              in Kendawangan, Ketapang, West Kalimantan. Established in 2022 with IUP license valid 
              until 2044, we operate on 4,370 hectares of premium quartz deposits with 
              exceptional SiO₂ purity of 99.65%, certified by Sucofindo under SNI guidelines.
            </p>
            
            {/* Highlights Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-8">
              {highlights.map((item, index) => (
                <motion.div 
                  key={item} 
                  className="flex items-center gap-3"
                  initial={{ opacity: 0, x: -20 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: index * 0.1 }}
                >
                  <CheckCircle2 className="w-5 h-5 text-accent flex-shrink-0" />
                  <span className="text-sm text-foreground">{item}</span>
                </motion.div>
              ))}
            </div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: 0.5 }}
            >
              <Button asChild>
                <Link to="/about">
                  Learn More About Us
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Link>
              </Button>
            </motion.div>
          </motion.div>

          {/* Right - Stats Cards - Desktop only */}
          <div className="hidden lg:grid grid-cols-2 gap-4">
            {stats.map((stat, index) => (
              <motion.div 
                key={stat.label}
                className="glass rounded-2xl p-6 text-center hover-lift"
                initial={{ opacity: 0, y: 40 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-50px" }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                whileHover={{ y: -8, transition: { duration: 0.2 } }}
              >
                <div className="font-display text-3xl md:text-4xl font-bold text-foreground mb-2">
                  {stat.value}
                  {stat.unit && <span className="text-primary">{stat.unit}</span>}
                </div>
                <p className="text-sm text-muted-foreground">{stat.label}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
