import { Layout } from "@/components/layout/Layout";
import { CheckCircle2, Award, Shield, Users, Target, Eye } from "lucide-react";
import { motion } from "framer-motion";

const timeline = [
  {
    year: "2022",
    title: "Company Established",
    description: "PT Silica Jayaraya Mineral was founded in Ketapang, West Kalimantan with a vision to become a leading quartz sand supplier.",
  },
  {
    year: "2022",
    title: "IUP License Acquired",
    description: "Obtained official mining permit (IUP) valid until 2044, covering 4,370 hectares of premium quartz deposits.",
  },
  {
    year: "2023",
    title: "Operations Commenced",
    description: "Started production with state-of-the-art processing facilities ensuring consistent quality output.",
  },
  {
    year: "2024",
    title: "International Expansion",
    description: "Expanded export operations to serve clients across Asia, Middle East, and beyond.",
  },
  {
    year: "2025",
    title: "Capacity Expansion",
    description: "Expanded production capacity to 120,000+ MT/month with Sucofindo certification under SNI guidelines.",
  },
];

const values = [
  {
    icon: Award,
    title: "Quality Excellence",
    description: "We maintain the highest standards in every grain of sand we produce.",
  },
  {
    icon: Shield,
    title: "Integrity",
    description: "Transparent business practices and honest partnerships with all stakeholders.",
  },
  {
    icon: Users,
    title: "Customer Focus",
    description: "Tailored solutions and dedicated support for every client's unique needs.",
  },
];

const certifications = [
  "Sucofindo Certified (SNI Guidelines)",
  "Environmental Compliance Certificate",
  "IUP Mining License (Valid until 2044)",
  "Export License",
  "99.65% SiO2 Purity Verified",
];

const About = () => {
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
              About Us
            </span>
            <h1 className="font-display text-4xl md:text-5xl lg:text-6xl font-bold text-foreground mb-6">
              Indonesia's Premier Quartz Sand Mining Company
            </h1>
            <p className="text-lg text-muted-foreground">
              Based in Kendawangan, Ketapang, West Kalimantan, we operate one of the largest 
              and purest quartz sand deposits in Indonesia with 99.65% SiO2 purity.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Mission & Vision */}
      <section className="section-padding bg-surface/50">
        <div className="container-custom">
          <div className="grid md:grid-cols-2 gap-8">
            <motion.div 
              className="glass rounded-2xl p-8"
              initial={{ opacity: 0, x: -40 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.5 }}
            >
              <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-6">
                <Target className="w-6 h-6 text-primary" />
              </div>
              <h2 className="font-display text-2xl font-bold text-foreground mb-4">
                Our Mission
              </h2>
              <p className="text-muted-foreground leading-relaxed">
                To deliver premium quality quartz sand products that meet and exceed 
                international standards, while maintaining sustainable mining practices 
                and contributing to the local community's development.
              </p>
            </motion.div>
            <motion.div 
              className="glass rounded-2xl p-8"
              initial={{ opacity: 0, x: 40 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.5, delay: 0.1 }}
            >
              <div className="w-12 h-12 rounded-xl bg-accent/10 flex items-center justify-center mb-6">
                <Eye className="w-6 h-6 text-accent" />
              </div>
              <h2 className="font-display text-2xl font-bold text-foreground mb-4">
                Our Vision
              </h2>
              <p className="text-muted-foreground leading-relaxed">
                To become the most trusted and preferred quartz sand supplier in 
                Southeast Asia, known for exceptional quality, reliability, and 
                sustainable operations.
              </p>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Timeline */}
      <section className="section-padding">
        <div className="container-custom">
          <motion.div 
            className="text-center mb-16"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
          >
            <span className="text-sm font-medium text-primary mb-4 block">
              Our Journey
            </span>
            <h2 className="font-display text-3xl md:text-4xl font-bold text-foreground">
              Company Timeline
            </h2>
          </motion.div>

          <div className="max-w-3xl mx-auto">
            {timeline.map((item, index) => (
              <motion.div 
                key={index} 
                className="relative pl-8 pb-12 last:pb-0"
                initial={{ opacity: 0, x: -30 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, margin: "-50px" }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
              >
                {/* Line */}
                {index !== timeline.length - 1 && (
                  <div className="absolute left-[11px] top-8 bottom-0 w-0.5 bg-border" />
                )}
                {/* Dot */}
                <motion.div 
                  className="absolute left-0 top-1 w-6 h-6 rounded-full bg-primary flex items-center justify-center"
                  initial={{ scale: 0 }}
                  whileInView={{ scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.3, delay: index * 0.1 + 0.2 }}
                >
                  <div className="w-2 h-2 rounded-full bg-primary-foreground" />
                </motion.div>
                {/* Content */}
                <div className="glass rounded-xl p-6">
                  <span className="text-sm font-medium text-primary">{item.year}</span>
                  <h3 className="font-display text-lg font-semibold text-foreground mt-1 mb-2">
                    {item.title}
                  </h3>
                  <p className="text-sm text-muted-foreground">{item.description}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="section-padding bg-surface/50">
        <div className="container-custom">
          <motion.div 
            className="text-center mb-16"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
          >
            <span className="text-sm font-medium text-primary mb-4 block">
              Our Values
            </span>
            <h2 className="font-display text-3xl md:text-4xl font-bold text-foreground">
              What Drives Us
            </h2>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-8">
            {values.map((value, index) => (
              <motion.div 
                key={value.title} 
                className="text-center"
                initial={{ opacity: 0, y: 40 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-50px" }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
              >
                <motion.div 
                  className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-6"
                  whileHover={{ scale: 1.1, rotate: 5 }}
                  transition={{ type: "spring", stiffness: 300 }}
                >
                  <value.icon className="w-8 h-8 text-primary" />
                </motion.div>
                <h3 className="font-display text-xl font-semibold text-foreground mb-3">
                  {value.title}
                </h3>
                <p className="text-muted-foreground">{value.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Certifications */}
      <section className="section-padding">
        <div className="container-custom">
          <motion.div 
            className="glass rounded-3xl p-8 md:p-12"
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-50px" }}
            transition={{ duration: 0.6 }}
          >
            <div className="grid md:grid-cols-2 gap-8 items-center">
              <div>
                <span className="text-sm font-medium text-primary mb-4 block">
                  Certifications & Compliance
                </span>
                <h2 className="font-display text-3xl font-bold text-foreground mb-4">
                  Licensed & Certified
                </h2>
                <p className="text-muted-foreground">
                  We operate under full regulatory compliance with all necessary 
                  licenses and certifications, verified by Sucofindo.
                </p>
              </div>
              <div className="space-y-4">
                {certifications.map((cert, index) => (
                  <motion.div 
                    key={cert} 
                    className="flex items-center gap-3"
                    initial={{ opacity: 0, x: 20 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.4, delay: index * 0.1 }}
                  >
                    <CheckCircle2 className="w-5 h-5 text-accent flex-shrink-0" />
                    <span className="text-foreground">{cert}</span>
                  </motion.div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </section>
    </Layout>
  );
};

export default About;
