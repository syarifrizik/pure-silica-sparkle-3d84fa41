import { forwardRef } from "react";
import { Link } from "react-router-dom";
import { MapPin, Phone, Mail } from "lucide-react";

const quickLinks = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/products", label: "Products" },
  { href: "/gallery", label: "Gallery" },
  { href: "/contact", label: "Contact" },
];

const products = [
  { href: "/products#dried-sand", label: "Dried & Graded Sand" },
  { href: "/products#silica-flour", label: "Silica Flour" },
  { href: "/products#foundry-sand", label: "Foundry Sand" },
  { href: "/products#frac-sand", label: "Frac Sand" },
];

export const Footer = forwardRef<HTMLElement>(function Footer(_, ref) {
  return (
    <footer ref={ref} className="bg-card border-t border-border">
      <div className="container-custom py-8 md:py-16">
        <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
          {/* Company Info */}
          <div className="col-span-2 md:col-span-2 lg:col-span-1">
            <Link to="/" className="flex items-center gap-2 group mb-3 md:mb-4">
              <img 
                src="https://ik.imagekit.io/biajcse64/Silica%20Jayaraya%20Mineral%20(SJM)/Logo%20SJM.webp?updatedAt=1767527912016"
                alt="Silica Jayaraya Mineral"
                className="w-7 h-7 md:w-8 md:h-8 object-contain"
                draggable="false"
                onDragStart={(e) => e.preventDefault()}
              />
              <span className="font-display font-bold text-foreground text-xs md:text-base whitespace-nowrap">
                Silica Jayaraya Mineral
              </span>
            </Link>
            <p className="text-xs text-muted-foreground leading-relaxed mb-2 line-clamp-2 md:line-clamp-none">
              Leading supplier and exporter of premium quality quartz sand products.
            </p>
            <p className="text-[10px] text-muted-foreground hidden md:block">
              PT (Perseroan Terbatas)
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="font-display font-semibold text-foreground text-xs md:text-base mb-2 md:mb-4">
              Quick Links
            </h3>
            <ul className="space-y-1.5 md:space-y-2">
              {quickLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    to={link.href}
                    className="text-[11px] md:text-sm text-muted-foreground hover:text-primary transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Products - hidden on small mobile */}
          <div className="hidden md:block">
            <h3 className="font-display font-semibold text-foreground text-sm md:text-base mb-3 md:mb-4">
              Products
            </h3>
            <ul className="space-y-2">
              {products.map((link) => (
                <li key={link.href}>
                  <Link
                    to={link.href}
                    className="text-xs md:text-sm text-muted-foreground hover:text-primary transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div className="col-span-1 md:col-span-2 lg:col-span-1">
            <h3 className="font-display font-semibold text-foreground text-xs md:text-base mb-2 md:mb-4">
              Contact
            </h3>
            <ul className="space-y-2 md:space-y-3">
              <li className="flex items-start gap-1.5 md:gap-2">
                <MapPin className="w-3.5 h-3.5 md:w-4 md:h-4 text-primary flex-shrink-0 mt-0.5" />
                <span className="text-[11px] md:text-sm text-muted-foreground">
                  Ketapang, Kalbar
                </span>
              </li>
              <li>
                <a
                  href="tel:+6289676443890"
                  className="flex items-center gap-1.5 md:gap-2 text-[11px] md:text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 md:w-4 md:h-4 text-primary flex-shrink-0" />
                  <span>+62 896 7644 3890</span>
                </a>
              </li>
              <li className="hidden md:block">
                <a
                  href="mailto:silicajayarayamineral11@gmail.com"
                  className="flex items-center gap-2 text-xs md:text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  <Mail className="w-4 h-4 text-primary flex-shrink-0" />
                  <span className="truncate">silicajayarayamineral11@gmail.com</span>
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="border-t border-border">
        <div className="container-custom py-4 md:py-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-xs md:text-sm text-muted-foreground text-center sm:text-left">
              © {new Date().getFullYear()} Silica Jayaraya Mineral
            </p>
            <div className="flex items-center gap-4 md:gap-6">
              <Link
                to="/privacy"
                className="text-xs md:text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                Privacy
              </Link>
              <Link
                to="/terms"
                className="text-xs md:text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                Terms
              </Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
});
