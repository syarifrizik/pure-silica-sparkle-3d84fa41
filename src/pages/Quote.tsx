import { Layout } from "@/components/layout/Layout";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";

const products = [
  { value: "dried-sand", label: "Dried & Graded Quartz Sand" },
  { value: "silica-flour", label: "Silica Flour" },
  { value: "foundry-sand", label: "Foundry Sand" },
  { value: "frac-sand", label: "Frac Sand" },
  { value: "custom", label: "Custom Requirements" },
];

const quantities = [
  { value: "sample", label: "Sample (up to 1 MT)" },
  { value: "small", label: "1 - 10 MT" },
  { value: "medium", label: "10 - 100 MT" },
  { value: "large", label: "100 - 1000 MT" },
  { value: "bulk", label: "1000+ MT (Bulk Vessel)" },
  { value: "monthly", label: "10,000 - 20,000 MT/month" },
];

const urgencies = [
  { value: "flexible", label: "Flexible" },
  { value: "standard", label: "Standard (2-4 weeks)" },
  { value: "urgent", label: "Urgent (within 1 week)" },
];

const Quote = () => {
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    company: "",
    phone: "",
    country: "",
    product: "",
    quantity: "",
    grainSize: "",
    urgency: "",
    deliveryLocation: "",
    specifications: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    // Simulate form submission
    await new Promise((resolve) => setTimeout(resolve, 1000));

    toast({
      title: "Quote Request Submitted!",
      description: "Our team will prepare a detailed quote within 24-48 hours.",
    });

    setFormData({
      name: "",
      email: "",
      company: "",
      phone: "",
      country: "",
      product: "",
      quantity: "",
      grainSize: "",
      urgency: "",
      deliveryLocation: "",
      specifications: "",
    });
    setIsSubmitting(false);
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleSelectChange = (name: string, value: string) => {
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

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
              Request a Quote
            </span>
            <h1 className="font-display text-4xl md:text-5xl lg:text-6xl font-bold text-foreground mb-6">
              Get Your Personalized Quote
            </h1>
            <p className="text-lg text-muted-foreground">
              Fill out the form below with your requirements and our team will 
              provide a detailed quote within 24-48 hours. FOB Kendawangan Port delivery available.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Quote Form */}
      <section className="section-padding">
        <div className="container-custom max-w-4xl">
          <motion.div 
            className="glass rounded-2xl p-6 md:p-10"
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <form onSubmit={handleSubmit} className="space-y-8">
              {/* Contact Information */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: 0.1 }}
              >
                <h2 className="font-display text-xl font-bold text-foreground mb-6">
                  Contact Information
                </h2>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Full Name *</Label>
                    <Input
                      id="name"
                      name="name"
                      placeholder="John Doe"
                      required
                      value={formData.name}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">Email Address *</Label>
                    <Input
                      id="email"
                      name="email"
                      type="email"
                      placeholder="john@company.com"
                      required
                      value={formData.email}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="company">Company Name *</Label>
                    <Input
                      id="company"
                      name="company"
                      placeholder="Company Inc."
                      required
                      value={formData.company}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone">Phone Number</Label>
                    <Input
                      id="phone"
                      name="phone"
                      type="tel"
                      placeholder="+1 234 567 890"
                      value={formData.phone}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="country">Country *</Label>
                    <Input
                      id="country"
                      name="country"
                      placeholder="Country"
                      required
                      value={formData.country}
                      onChange={handleChange}
                    />
                  </div>
                </div>
              </motion.div>

              {/* Product Requirements */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: 0.2 }}
              >
                <h2 className="font-display text-xl font-bold text-foreground mb-6">
                  Product Requirements
                </h2>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Product Type *</Label>
                    <Select
                      value={formData.product}
                      onValueChange={(value) => handleSelectChange("product", value)}
                      required
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select product" />
                      </SelectTrigger>
                      <SelectContent>
                        {products.map((product) => (
                          <SelectItem key={product.value} value={product.value}>
                            {product.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Quantity Required *</Label>
                    <Select
                      value={formData.quantity}
                      onValueChange={(value) => handleSelectChange("quantity", value)}
                      required
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select quantity" />
                      </SelectTrigger>
                      <SelectContent>
                        {quantities.map((qty) => (
                          <SelectItem key={qty.value} value={qty.value}>
                            {qty.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="grainSize">Preferred Grain Size</Label>
                    <Input
                      id="grainSize"
                      name="grainSize"
                      placeholder="e.g., 0.5mm - 1.0mm"
                      value={formData.grainSize}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Urgency</Label>
                    <Select
                      value={formData.urgency}
                      onValueChange={(value) => handleSelectChange("urgency", value)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select urgency" />
                      </SelectTrigger>
                      <SelectContent>
                        {urgencies.map((urgency) => (
                          <SelectItem key={urgency.value} value={urgency.value}>
                            {urgency.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="deliveryLocation">Delivery Location (FOB Kendawangan Port available)</Label>
                    <Input
                      id="deliveryLocation"
                      name="deliveryLocation"
                      placeholder="City, Country or Port Name"
                      value={formData.deliveryLocation}
                      onChange={handleChange}
                    />
                  </div>
                </div>
              </motion.div>

              {/* Additional Specifications */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: 0.3 }}
              >
                <h2 className="font-display text-xl font-bold text-foreground mb-6">
                  Additional Information
                </h2>
                <div className="space-y-2">
                  <Label htmlFor="specifications">
                    Specifications & Special Requirements
                  </Label>
                  <Textarea
                    id="specifications"
                    name="specifications"
                    placeholder="Please provide any specific requirements, purity levels (we offer 99.65% SiO2), packaging preferences, certifications needed (Sucofindo available), etc."
                    rows={5}
                    value={formData.specifications}
                    onChange={handleChange}
                  />
                </div>
              </motion.div>

              {/* Submit */}
              <motion.div 
                className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: 0.4 }}
              >
                <p className="text-sm text-muted-foreground">
                  * Required fields
                </p>
                <Button type="submit" size="lg" disabled={isSubmitting}>
                  {isSubmitting ? "Submitting..." : "Submit Quote Request"}
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </motion.div>
            </form>
          </motion.div>

          {/* Contact Alternative */}
          <motion.div 
            className="text-center mt-12"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.4, delay: 0.5 }}
          >
            <p className="text-muted-foreground mb-4">
              Prefer to speak with someone directly?
            </p>
            <Button asChild variant="outline">
              <Link to="/contact">Contact Our Team</Link>
            </Button>
          </motion.div>
        </div>
      </section>
    </Layout>
  );
};

export default Quote;
