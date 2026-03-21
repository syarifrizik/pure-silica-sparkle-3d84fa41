import { useState, useEffect, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Menu, X, Phone, Wrench, LogIn, Bell, Check, CheckCheck, Trash2, Search } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/hooks/useAuth";
import { useNotifications } from "@/hooks/useNotifications";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";

const fullNameWords = ["Silica", "Jayaraya", "Mineral"];
const taglineWords = ["Premium", "Silica"];

function AnimatedLogoText({ isScrolled }: { isScrolled: boolean }) {
  return (
    <AnimatePresence mode="wait">
      {isScrolled ? (
        <motion.span
          key="fullname"
          className="flex gap-1 font-display font-bold text-foreground text-sm md:text-base lg:text-lg whitespace-nowrap"
          initial="hidden"
          animate="visible"
          exit="hidden"
          variants={{
            visible: {
              transition: { staggerChildren: 0.08 }
            },
            hidden: {
              transition: { staggerChildren: 0.04, staggerDirection: -1 }
            }
          }}
        >
          {fullNameWords.map((word) => (
            <motion.span
              key={word}
              variants={{
                hidden: { opacity: 0, x: -10, filter: "blur(3px)" },
                visible: { opacity: 1, x: 0, filter: "blur(0px)" }
              }}
              transition={{ duration: 0.25, ease: "easeOut" }}
            >
              {word}
            </motion.span>
          ))}
        </motion.span>
      ) : (
        <motion.span
          key="tagline"
          className="flex gap-1.5 font-display font-bold text-primary text-sm md:text-base lg:text-lg whitespace-nowrap"
          initial="hidden"
          animate="visible"
          exit="hidden"
          variants={{
            visible: {
              transition: { staggerChildren: 0.1 }
            },
            hidden: {
              transition: { staggerChildren: 0.05, staggerDirection: -1 }
            }
          }}
        >
          {taglineWords.map((word) => (
            <motion.span
              key={word}
              variants={{
                hidden: { opacity: 0, y: 8, filter: "blur(2px)" },
                visible: { opacity: 1, y: 0, filter: "blur(0px)" }
              }}
              transition={{ duration: 0.3, ease: "easeOut" }}
            >
              {word}
            </motion.span>
          ))}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

const navLinks = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/products", label: "Products" },
  { href: "/gallery", label: "Gallery" },
  { href: "/contact", label: "Contact" },
];

export function Navbar() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { notifications, unreadCount, markAsRead, markAllAsRead, deleteNotification, deleteAllNotifications, loading: notifLoading } = useNotifications();
  const [notifSearch, setNotifSearch] = useState("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const filteredNotifications = useMemo(() => {
    if (!notifSearch.trim()) return notifications;
    const q = notifSearch.toLowerCase();
    return notifications.filter(
      (n) => n.title.toLowerCase().includes(q) || n.message?.toLowerCase().includes(q)
    );
  }, [notifications, notifSearch]);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [location]);

  const handleNotificationClick = (notification: typeof notifications[0]) => {
    markAsRead(notification.id);
    if (notification.link) {
      navigate(notification.link);
    }
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case "task_assigned":
        return "📋";
      case "task_team":
        return "👥";
      case "task_comment":
        return "💬";
      case "calendar_note":
        return "📅";
      default:
        return "🔔";
    }
  };

  return (
    <>
    <header
      className={cn(
        "fixed top-0 left-0 right-0 z-50 transition-all duration-300",
        isScrolled ? "glass-strong py-2 md:py-3" : "bg-transparent py-3 md:py-5"
      )}
    >
      <div className="container-custom">
        <nav className="flex items-center justify-between">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 group">
            <img 
              src="https://ik.imagekit.io/biajcse64/Silica%20Jayaraya%20Mineral%20(SJM)/Logo%20SJM.webp?updatedAt=1767527912016"
              alt="Silica Jayaraya Mineral"
              className="w-7 h-7 md:w-9 md:h-9 object-contain"
              draggable="false"
              onDragStart={(e) => e.preventDefault()}
            />
            <AnimatedLogoText isScrolled={isScrolled} />
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden lg:flex items-center gap-8">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                to={link.href}
                className={cn(
                  "text-sm font-medium transition-colors hover:text-primary relative",
                  location.pathname === link.href
                    ? "text-primary"
                    : "text-muted-foreground"
                )}
              >
                {link.label}
                {location.pathname === link.href && (
                  <span className="absolute -bottom-1 left-0 w-full h-0.5 bg-primary rounded-full" />
                )}
              </Link>
            ))}
          </div>

          {/* Desktop CTA */}
          <div className="hidden lg:flex items-center gap-4">
            <a
              href="tel:+6289676443890"
              className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <Phone className="w-4 h-4" />
              <span>+62 896 7644 3890</span>
            </a>
            
            {/* Notifications Bell - Only for logged in users */}
            {user && (
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="ghost" size="icon" className="relative">
                    <Bell className="w-4 h-4" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 bg-destructive rounded-full text-[10px] text-destructive-foreground flex items-center justify-center font-medium">
                        {unreadCount > 9 ? "9+" : unreadCount}
                      </span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-80 p-0" align="end">
                  <div className="flex items-center justify-between px-3 py-2 border-b">
                    <h4 className="font-semibold text-sm">Notifikasi</h4>
                    <div className="flex items-center gap-1">
                      {unreadCount > 0 && (
                        <Button variant="ghost" size="sm" className="h-auto py-1 px-1.5 text-[10px]" onClick={markAllAsRead}>
                          <CheckCheck className="w-3 h-3 mr-0.5" />Baca
                        </Button>
                      )}
                      {notifications.length > 0 && (
                        <Button variant="ghost" size="sm" className="h-auto py-1 px-1.5 text-[10px] text-destructive hover:text-destructive" onClick={() => setShowDeleteConfirm(true)}>
                          <Trash2 className="w-3 h-3 mr-0.5" />Hapus
                        </Button>
                      )}
                    </div>
                  </div>
                  {notifications.length > 3 && (
                    <div className="px-3 py-1.5 border-b">
                      <div className="relative">
                        <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
                        <input
                          className="w-full pl-7 pr-2 py-1 text-xs rounded border border-input bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                          placeholder="Cari notifikasi..."
                          value={notifSearch}
                          onChange={(e) => setNotifSearch(e.target.value)}
                        />
                      </div>
                    </div>
                  )}
                  <ScrollArea className="h-[300px]">
                    {notifLoading ? (
                      <div className="flex items-center justify-center py-8">
                        <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
                      </div>
                    ) : filteredNotifications.length > 0 ? (
                      <div className="divide-y">
                        {filteredNotifications.map((notif) => (
                          <motion.div
                            key={notif.id}
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            className={cn(
                              "px-3 py-2.5 cursor-pointer transition-colors hover:bg-muted/50 group relative",
                              !notif.is_read && "bg-primary/5"
                            )}
                            onClick={() => handleNotificationClick(notif)}
                          >
                            <div className="flex items-start gap-2.5">
                              <span className="text-base">{getNotificationIcon(notif.type)}</span>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className={cn("text-xs truncate", !notif.is_read && "font-medium")}>{notif.title}</p>
                                  {!notif.is_read && <div className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />}
                                </div>
                                {notif.message && (
                                  <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">{notif.message}</p>
                                )}
                                <p className="text-[10px] text-muted-foreground mt-0.5">
                                  {format(new Date(notif.created_at), "dd MMM, HH:mm", { locale: idLocale })}
                                </p>
                              </div>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 opacity-0 group-hover:opacity-100 shrink-0 text-muted-foreground hover:text-destructive"
                                onClick={(e) => { e.stopPropagation(); deleteNotification(notif.id); }}
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                        <Bell className="w-8 h-8 mb-2 opacity-50" />
                        <p className="text-sm">Tidak ada notifikasi</p>
                      </div>
                    )}
                  </ScrollArea>
                </PopoverContent>
              </Popover>
            )}
            
            {user ? (
              <Button asChild variant="outline">
                <Link to="/tools">
                  <Wrench className="w-4 h-4 mr-2" />
                  Tools
                </Link>
              </Button>
            ) : (
              <Button asChild variant="ghost" size="sm">
                <Link to="/auth">
                  <LogIn className="w-4 h-4 mr-2" />
                  Staff Login
                </Link>
              </Button>
            )}
            <Button asChild className="bg-primary hover:bg-primary/90">
              <Link to="/quote">Get Quote</Link>
            </Button>
          </div>

          {/* Mobile Menu Button */}
          <div className="flex items-center gap-2 lg:hidden">
            {/* Mobile Notifications Bell */}
            {user && (
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="ghost" size="icon" className="relative">
                    <Bell className="w-4 h-4" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 bg-destructive rounded-full text-[10px] text-destructive-foreground flex items-center justify-center font-medium">
                        {unreadCount > 9 ? "9+" : unreadCount}
                      </span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent 
                  className="w-[calc(100vw-2rem)] max-w-80 p-0" 
                  align="center"
                  sideOffset={8}
                >
                  <div className="flex items-center justify-between px-4 py-3 border-b">
                    <h4 className="font-semibold text-sm">Notifikasi</h4>
                    <div className="flex items-center gap-1">
                      {unreadCount > 0 && (
                        <Button variant="ghost" size="sm" className="h-auto py-1 px-1.5 text-[10px]" onClick={markAllAsRead}>
                          <CheckCheck className="w-3 h-3 mr-0.5" />Baca
                        </Button>
                      )}
                      {notifications.length > 0 && (
                        <Button variant="ghost" size="sm" className="h-auto py-1 px-1.5 text-[10px] text-destructive hover:text-destructive" onClick={() => setShowDeleteConfirm(true)}>
                          <Trash2 className="w-3 h-3 mr-0.5" />Hapus
                        </Button>
                      )}
                    </div>
                  </div>
                  {notifications.length > 3 && (
                    <div className="px-3 py-1.5 border-b">
                      <div className="relative">
                        <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
                        <input
                          className="w-full pl-7 pr-2 py-1 text-xs rounded border border-input bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                          placeholder="Cari notifikasi..."
                          value={notifSearch}
                          onChange={(e) => setNotifSearch(e.target.value)}
                        />
                      </div>
                    </div>
                  )}
                  <ScrollArea className="h-[300px]">
                    {filteredNotifications.length > 0 ? (
                      <div className="divide-y">
                        {filteredNotifications.map((notif) => (
                          <div
                            key={notif.id}
                            className={cn(
                              "px-4 py-3 cursor-pointer transition-colors hover:bg-muted/50 group relative",
                              !notif.is_read && "bg-primary/5"
                            )}
                            onClick={() => handleNotificationClick(notif)}
                          >
                            <div className="flex items-start gap-3">
                              <span className="text-lg">{getNotificationIcon(notif.type)}</span>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className={cn("text-sm truncate", !notif.is_read && "font-medium")}>{notif.title}</p>
                                  {!notif.is_read && <div className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />}
                                </div>
                                {notif.message && (
                                  <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                                    {notif.message}
                                  </p>
                                )}
                                <p className="text-[10px] text-muted-foreground mt-1">
                                  {format(new Date(notif.created_at), "dd MMM, HH:mm", { locale: idLocale })}
                                </p>
                              </div>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 opacity-0 group-hover:opacity-100 shrink-0 text-muted-foreground hover:text-destructive"
                                onClick={(e) => { e.stopPropagation(); deleteNotification(notif.id); }}
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                        <Bell className="w-8 h-8 mb-2 opacity-50" />
                        <p className="text-sm">Tidak ada notifikasi</p>
                      </div>
                    )}
                  </ScrollArea>
                </PopoverContent>
              </Popover>
            )}
            
            <button
              className="p-2 text-foreground"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-label="Toggle menu"
            >
              {isMobileMenuOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </button>
          </div>
        </nav>

        {/* Mobile Menu */}
        <div
          className={cn(
            "lg:hidden overflow-hidden transition-all duration-300",
            isMobileMenuOpen ? "max-h-96 mt-4" : "max-h-0"
          )}
        >
          <div className="glass rounded-xl p-4 space-y-2">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                to={link.href}
                className={cn(
                  "block py-3 px-4 rounded-lg text-sm font-medium transition-colors",
                  location.pathname === link.href
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {link.label}
              </Link>
            ))}
            <div className="pt-4 border-t border-border space-y-3">
              <a
                href="tel:+6289676443890"
                className="flex items-center gap-2 py-2 px-4 text-sm text-muted-foreground"
              >
                <Phone className="w-4 h-4" />
                <span>+62 896 7644 3890</span>
              </a>
              {user ? (
                <Button asChild variant="outline" className="w-full">
                  <Link to="/tools">
                    <Wrench className="w-4 h-4 mr-2" />
                    Staff Tools
                  </Link>
                </Button>
              ) : (
                <Button asChild variant="outline" className="w-full">
                  <Link to="/auth">
                    <LogIn className="w-4 h-4 mr-2" />
                    Staff Login
                  </Link>
                </Button>
              )}
              <Button asChild className="w-full">
                <Link to="/quote">Get Quote</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </header>

    {/* Delete All Notifications Confirmation */}
    <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
      <AlertDialogContent className="max-w-sm w-[calc(100%-2rem)] mx-auto rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus Semua Notifikasi?</AlertDialogTitle>
          <AlertDialogDescription>
            Semua notifikasi akan dihapus permanen dan tidak bisa dikembalikan.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={() => {
              deleteAllNotifications();
              setShowDeleteConfirm(false);
            }}
          >
            Hapus Semua
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
