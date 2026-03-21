import {
  Sparkles,
  Globe,
  Truck,
  Settings,
  Zap,
  HeadphonesIcon,
} from "lucide-react";
import { motion } from "framer-motion";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const reasons = [
  {
    icon: Sparkles,
    title: "Premium Purity",
    description:
      "Our quartz sand undergoes rigorous quality control to ensure consistent purity levels meeting international standards.",
  },
  {
    icon: Globe,
    title: "Global Export",
    description:
      "We export to 15+ countries worldwide with established logistics networks and reliable shipping partners.",
  },
  {
    icon: Truck,
    title: "Reliable Delivery",
    description:
      "FOB Kendawangan Port delivery with efficient supply chain management for both bulk and specialized orders.",
  },
  {
    icon: Settings,
    title: "Custom Solutions",
    description:
      "Tailored grain sizes, specifications, and packaging options to meet your unique industrial needs.",
  },
  {
    icon: Zap,
    title: "High Capacity",
    description:
      "120,000+ MT monthly production capacity to meet tight deadlines and large-scale requirements.",
  },
  {
    icon: HeadphonesIcon,
    title: "Expert Support",
    description:
      "Dedicated technical team providing guidance on product selection, applications, and optimization.",
  },
];

export function WhyChooseUsSection() {
  return (
    <section className="section-padding bg-surface/50">
      <div className="container-custom">
        {/* Header */}
        <motion.div
          className="text-center mb-10 md:mb-16"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-50px" }}
          transition={{ duration: 0.5 }}
        >
          <span className="text-sm font-medium text-primary mb-4 block">
            Why Choose Us
          </span>
          <h2 className="font-display text-3xl md:text-4xl lg:text-5xl font-bold text-foreground mb-4">
            Your Trusted Partner for Quartz Sand
          </h2>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            Years of experience and commitment to excellence.
          </p>
        </motion.div>

        {/* Mobile: Accordion (less scrolling, easier reading) */}
        <div className="md:hidden">
          <div className="glass rounded-2xl overflow-hidden">
            <Accordion type="single" collapsible className="w-full">
              {reasons.map((reason) => (
                <AccordionItem
                  key={reason.title}
                  value={reason.title}
                  className="border-border/40"
                >
                  <AccordionTrigger className="px-4 py-4 hover:no-underline">
                    <div className="flex items-center gap-3 text-left">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-center flex-shrink-0">
                        <reason.icon className="w-5 h-5 text-primary" />
                      </div>
                      <span className="font-display text-base font-semibold text-foreground">
                        {reason.title}
                      </span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="px-4 pb-4 pt-0 text-sm text-muted-foreground leading-relaxed">
                    {reason.description}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </div>

        {/* Desktop/Tablet: Grid */}
        <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {reasons.map((reason, index) => (
            <motion.div
              key={reason.title}
              className="glass rounded-2xl p-8 hover-lift group"
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              whileHover={{ y: -8 }}
            >
              <motion.div
                className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-center mb-6"
                whileHover={{ scale: 1.1, rotate: 5 }}
                transition={{ type: "spring", stiffness: 300 }}
              >
                <reason.icon className="w-7 h-7 text-primary" />
              </motion.div>
              <h3 className="font-display text-xl font-semibold text-foreground mb-3">
                {reason.title}
              </h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                {reason.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
