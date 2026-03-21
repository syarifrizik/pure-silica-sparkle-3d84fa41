const row1Countries = [
  { name: "Singapore", flag: "https://ik.imagekit.io/biajcse64/Silica%20Jayaraya%20Mineral%20(SJM)/Country/singapore-flag-round-circle-icon.webp?updatedAt=1767515588072" },
  { name: "USA", flag: "https://ik.imagekit.io/biajcse64/Silica%20Jayaraya%20Mineral%20(SJM)/Country/usa-flag-round-circle-icon.webp?updatedAt=1767515588087" },
  { name: "UK", flag: "https://ik.imagekit.io/biajcse64/Silica%20Jayaraya%20Mineral%20(SJM)/Country/united-kingdom-flag-icon.webp?updatedAt=1767515588044" },
  { name: "Thailand", flag: "https://ik.imagekit.io/biajcse64/Silica%20Jayaraya%20Mineral%20(SJM)/Country/thailand-flag-round-circle-icon.webp?updatedAt=1767515588048" },
  { name: "India", flag: "https://ik.imagekit.io/biajcse64/Silica%20Jayaraya%20Mineral%20(SJM)/Country/india-flag-round-circle-icon.webp?updatedAt=1767515588088" },
  { name: "South Korea", flag: "https://ik.imagekit.io/biajcse64/Silica%20Jayaraya%20Mineral%20(SJM)/Country/south-korea-flag-round-circle-icon.webp?updatedAt=1767515588073" },
  { name: "UAE", flag: "https://ik.imagekit.io/biajcse64/Silica%20Jayaraya%20Mineral%20(SJM)/Country/united-arab-emirates-flag-round-circle-icon.webp?updatedAt=1767515588025" },
  { name: "Vietnam", flag: "https://ik.imagekit.io/biajcse64/Silica%20Jayaraya%20Mineral%20(SJM)/Country/vietnam-flag-round-circle-icon.webp?updatedAt=1767515588018" },
];

const row2Countries = [
  { name: "Japan", flag: "https://ik.imagekit.io/biajcse64/Silica%20Jayaraya%20Mineral%20(SJM)/Country/japan-flag-round-circle-icon.webp?updatedAt=1767515588055" },
  { name: "Saudi Arabia", flag: "https://ik.imagekit.io/biajcse64/Silica%20Jayaraya%20Mineral%20(SJM)/Country/saudi-arabia-flag-icon.webp?updatedAt=1767515588001" },
  { name: "China", flag: "https://ik.imagekit.io/biajcse64/Silica%20Jayaraya%20Mineral%20(SJM)/Country/china-flag-round-circle-icon.webp?updatedAt=1767515588030" },
  { name: "Australia", flag: "https://ik.imagekit.io/biajcse64/Silica%20Jayaraya%20Mineral%20(SJM)/Country/australia-flag-round-circle-icon.webp?updatedAt=1767515588030" },
  { name: "Malaysia", flag: "https://ik.imagekit.io/biajcse64/Silica%20Jayaraya%20Mineral%20(SJM)/Country/malaysia-flag-round-circle-icon.webp?updatedAt=1767515587965" },
  { name: "Germany", flag: "https://ik.imagekit.io/biajcse64/Silica%20Jayaraya%20Mineral%20(SJM)/Country/germany-flag-round-circle-icon.webp?updatedAt=1767515587985" },
  { name: "Belgium", flag: "https://ik.imagekit.io/biajcse64/Silica%20Jayaraya%20Mineral%20(SJM)/Country/belgium-flag-round-circle-icon.webp?updatedAt=1767515587953" },
];

export function CountryFlagsMarquee() {
  // Duplicate once for a truly seamless marquee loop
  const doubledRow1 = [...row1Countries, ...row1Countries];
  const doubledRow2 = [...row2Countries, ...row2Countries];

  return (
    <section className="py-10 md:py-16 bg-surface/30 overflow-hidden">
      <div className="container-custom mb-5 md:mb-8">
        <div className="text-center">
          <span className="text-[10px] sm:text-xs md:text-sm font-medium text-primary mb-2 block">
            Export Ready
          </span>
          <h3 className="font-display text-lg md:text-2xl font-semibold text-foreground">
            Available Worldwide
          </h3>
          <p className="text-xs md:text-sm text-muted-foreground mt-1">
            Premium quartz sand ready for export to 15+ countries
          </p>
        </div>
      </div>

      <div className="relative space-y-3 md:space-y-6">
        {/* Gradient masks */}
        <div className="absolute left-0 top-0 bottom-0 w-12 sm:w-16 md:w-40 bg-gradient-to-r from-surface/30 via-surface/30 to-transparent z-10 pointer-events-none" />
        <div className="absolute right-0 top-0 bottom-0 w-12 sm:w-16 md:w-40 bg-gradient-to-l from-surface/30 via-surface/30 to-transparent z-10 pointer-events-none" />

        {/* Row 1 - Move left forever */}
        <div className="overflow-hidden">
          <div className="flags-track flags-track-left hover:[animation-play-state:paused]">
            {doubledRow1.map((country, index) => (
              <div
                key={`row1-${index}`}
                className="flex flex-col items-center gap-1 sm:gap-1.5 md:gap-2 px-3 sm:px-4 md:px-10 flex-shrink-0"
              >
                <div className="w-9 h-9 sm:w-10 sm:h-10 md:w-14 md:h-14 rounded-full overflow-hidden border-2 border-border/50 shadow-lg hover:scale-110 transition-transform duration-300">
                  <img
                    src={country.flag}
                    alt={`${country.name} flag`}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                </div>
                <span className="text-[9px] sm:text-[10px] md:text-xs text-muted-foreground whitespace-nowrap">
                  {country.name}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Row 2 - Move right forever */}
        <div className="overflow-hidden">
          <div className="flags-track flags-track-right hover:[animation-play-state:paused]">
            {doubledRow2.map((country, index) => (
              <div
                key={`row2-${index}`}
                className="flex flex-col items-center gap-1 sm:gap-1.5 md:gap-2 px-3 sm:px-4 md:px-10 flex-shrink-0"
              >
                <div className="w-9 h-9 sm:w-10 sm:h-10 md:w-14 md:h-14 rounded-full overflow-hidden border-2 border-border/50 shadow-lg hover:scale-110 transition-transform duration-300">
                  <img
                    src={country.flag}
                    alt={`${country.name} flag`}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                </div>
                <span className="text-[9px] sm:text-[10px] md:text-xs text-muted-foreground whitespace-nowrap">
                  {country.name}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <style>{`
        .flags-track {
          display: flex;
          width: max-content;
          will-change: transform;
        }
        .flags-track-left {
          animation: flags-left 30s linear infinite;
        }
        .flags-track-right {
          animation: flags-right 30s linear infinite;
        }
        @keyframes flags-left {
          0% {
            transform: translateX(0);
          }
          100% {
            transform: translateX(-50%);
          }
        }
        @keyframes flags-right {
          0% {
            transform: translateX(-50%);
          }
          100% {
            transform: translateX(0);
          }
        }
        @media (max-width: 768px) {
          .flags-track-left,
          .flags-track-right {
            animation-duration: 12s !important;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .flags-track-left,
          .flags-track-right {
            animation: none !important;
            transform: none !important;
          }
        }
      `}</style>
    </section>
  );
}
