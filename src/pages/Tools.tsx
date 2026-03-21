import { Link } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { useUserRole } from "@/hooks/useUserRole";
import { 
  Ship, 
  Plus, 
  LogOut,
  User,
  ChevronRight,
  Clock,
  ListTodo,
  UserCircle,
  BarChart3,
  Shield,
  ClipboardList
} from "lucide-react";
import { motion } from "framer-motion";
import { FadeIn, StaggerContainer } from "@/components/animations";

export default function Tools() {
  const { user, signOut } = useAuth();
  const { profile } = useProfile();
  const { isAdmin } = useUserRole();

  const tools = [
    {
      title: "Attendance",
      description: "Absensi, check in/out, dan laporan kehadiran bulanan",
      icon: Clock,
      href: "/tools/attendance",
    },
    {
      title: "Task Management",
      description: "Kelola tugas, assign ke tim, dan pantau progress",
      icon: ListTodo,
      href: "/tools/tasks",
    },
    {
      title: "Laporan Operasional",
      description: "Catat produksi, BBM, dan HM alat harian/mingguan/bulanan",
      icon: ClipboardList,
      href: "/tools/operation-log",
    },
    {
      title: "Draught Survey Report",
      description: "Buat dan kelola laporan draught survey untuk operasi kargo",
      icon: Ship,
      href: "/tools/draught-survey",
    },
    {
      title: "Analytics Dashboard",
      description: "Lihat ringkasan data kehadiran, tugas, dan laporan",
      icon: BarChart3,
      href: "/tools/analytics",
    },
  ];

  return (
    <Layout>
      <div className="min-h-screen pt-24 pb-16">
        <div className="container-custom">
          {/* Header */}
          <FadeIn>
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
              <div>
                <h1 className="text-3xl md:text-4xl font-display font-bold mb-2">
                  Staff Tools
                </h1>
                <p className="text-muted-foreground">
                  Internal tools dan manajemen laporan
                </p>
              </div>
              <div className="flex items-center gap-4">
                <Link to="/profile">
                  <Button variant="ghost" size="sm">
                    <UserCircle className="w-4 h-4 mr-2" />
                    Profil
                  </Button>
                </Link>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <User className="w-4 h-4" />
                  <span className="hidden sm:inline">
                    {profile?.full_name || user?.email}
                  </span>
                  {profile?.position && (
                    <span className="text-xs bg-muted px-2 py-0.5 rounded">
                      {profile.position}
                    </span>
                  )}
                </div>
                <Button variant="outline" size="sm" onClick={signOut}>
                  <LogOut className="w-4 h-4 mr-2" />
                  Logout
                </Button>
              </div>
            </div>
          </FadeIn>

          {/* Tools Grid */}
          <StaggerContainer className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {tools.map((tool, index) => (
              <motion.div
                key={tool.title}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
              >
                <Card className="glass hover-lift group cursor-pointer h-full">
                  <Link to={tool.href} className="block h-full">
                    <CardHeader>
                      <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/20 transition-colors">
                        <tool.icon className="w-6 h-6 text-primary" />
                      </div>
                      <CardTitle className="flex items-center justify-between">
                        {tool.title}
                        <ChevronRight className="w-5 h-5 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
                      </CardTitle>
                      <CardDescription>{tool.description}</CardDescription>
                    </CardHeader>
                  </Link>
                </Card>
              </motion.div>
            ))}

            {/* Quick Actions */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
            >
              <Card className="glass border-dashed border-2 h-full flex items-center justify-center min-h-[200px]">
                <CardContent className="text-center py-8">
                  <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
                    <Plus className="w-6 h-6 text-muted-foreground" />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    More tools coming soon
                  </p>
                </CardContent>
              </Card>
            </motion.div>
          </StaggerContainer>
        </div>
      </div>
    </Layout>
  );
}
