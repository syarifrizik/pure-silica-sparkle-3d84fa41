const industries = [
  "Glass Manufacturing",
  "Water Filtration",
  "Construction",
  "Ceramics",
  "Oil & Gas",
  "Foundry",
  "Chemical Industry",
  "Paint & Coatings",
];

export function IndustriesMarquee() {
  // Duplicate once for a seamless marquee loop
  const doubledIndustries = [...industries, ...industries];

  return (
    <section className="py-6 md:py-8 border-y border-border/30 bg-surface/30 overflow-hidden">
      <div className="relative">
        {/* Gradient masks */}
        <div className="absolute left-0 top-0 bottom-0 w-16 md:w-40 bg-gradient-to-r from-background to-transparent z-10" />
        <div className="absolute right-0 top-0 bottom-0 w-16 md:w-40 bg-gradient-to-l from-background to-transparent z-10" />

        {/* Marquee track */}
        <div className="overflow-hidden">
          <div className="industries-track hover:[animation-play-state:paused]">
            {doubledIndustries.map((industry, index) => (
              <div
                key={index}
                className="flex items-center gap-3 md:gap-4 px-4 md:px-12 flex-shrink-0"
              >
                <span className="text-[10px] sm:text-xs md:text-base font-semibold uppercase tracking-[0.15em] md:tracking-[0.2em] text-foreground/80 whitespace-nowrap hover:text-primary transition-colors duration-300">
                  {industry}
                </span>
                <span className="w-1 h-1 md:w-1.5 md:h-1.5 rounded-full bg-primary/60" />
              </div>
            ))}
          </div>
        </div>
      </div>

      <style>{`
        .industries-track {
          display: flex;
          width: max-content;
          will-change: transform;
          animation: industries-marquee 40s linear infinite;
        }
        @keyframes industries-marquee {
          0% {
            transform: translateX(0);
          }
          100% {
            transform: translateX(-50%);
          }
        }
        @media (max-width: 768px) {
          .industries-track {
            animation-duration: 16s !important;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .industries-track {
            animation: none !important;
            transform: none !important;
          }
        }
      `}</style>
    </section>
  );
}
