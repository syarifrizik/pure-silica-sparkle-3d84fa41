import { Layout } from "@/components/layout/Layout";
import { HeroSection } from "@/components/home/HeroSection";
import { IndustriesMarquee } from "@/components/home/IndustriesMarquee";
import { FeaturesSection } from "@/components/home/FeaturesSection";
import { AboutSection } from "@/components/home/AboutSection";
import { ProductsSection } from "@/components/home/ProductsSection";
import { WhyChooseUsSection } from "@/components/home/WhyChooseUsSection";
import { CountryFlagsMarquee } from "@/components/home/CountryFlagsMarquee";
import { CTASection } from "@/components/home/CTASection";

const Index = () => {
  return (
    <Layout>
      <HeroSection />
      <IndustriesMarquee />
      <FeaturesSection />
      <AboutSection />
      <ProductsSection />
      <WhyChooseUsSection />
      <CountryFlagsMarquee />
      <CTASection />
    </Layout>
  );
};

export default Index;
