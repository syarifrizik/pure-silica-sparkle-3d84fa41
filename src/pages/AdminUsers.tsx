import { useState, useEffect } from "react";
import { Layout } from "@/components/layout/Layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "@/hooks/useUserRole";
import { ArrowLeft, Shield, Users, Loader2, Plus, Key, Trash2, UserPlus } from "lucide-react";
import { Link, Navigate } from "react-router-dom";
import { FadeIn } from "@/components/animations";

const PROTECTED_EMAIL = "syarifrizik@gmail.com";

const POSITION_OPTIONS = [
  "Surveyor", "Senior Surveyor", "Supervisor", "Manager",
  "Admin Staff", "Field Operator", "Quality Control", "Other",
];

interface UserWithRole {
  id: string;
  email: string;
  full_name: string | null;
  position: string | null;
  role: "admin" | "surveyor";
}

async function callAdminFunction(action: string, payload: Record<string, any> = {}) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Not authenticated");
  
  const res = await fetch(
    `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-manage-users`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      },
      body: JSON.stringify({ action, ...payload }),
    }
  );
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Request failed");
  return json;
}

export default function AdminUsers() {
  const { isAdmin, loading: roleLoading } = useUserRole();
  const { toast } = useToast();
  const [users, setUsers] = useState<UserWithRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [currentUserEmail, setCurrentUserEmail] = useState<string>("");

  // Create user dialog
  const [showCreate, setShowCreate] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  // Change password dialog
  const [passwordTarget, setPasswordTarget] = useState<UserWithRole | null>(null);
  const [newPwd, setNewPwd] = useState("");
  const [changingPwd, setChangingPwd] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setCurrentUserEmail(data.user?.email || "");
    });
  }, []);

  useEffect(() => {
    if (isAdmin) fetchUsers();
  }, [isAdmin]);

  const fetchUsers = async () => {
    try {
      // Fetch emails from edge function
      const { users: authUsers } = await callAdminFunction("list_users");
      const emailMap: Record<string, string> = {};
      (authUsers || []).forEach((u: any) => { emailMap[u.id] = u.email; });

      // Fetch profiles
      const { data: profiles } = await supabase.from("profiles").select("*");
      // Fetch roles
      const { data: roles } = await supabase.from("user_roles").select("*");

      const usersWithRoles: UserWithRole[] = (profiles || []).map((p) => {
        const userRole = roles?.find((r) => r.user_id === p.id);
        return {
          id: p.id,
          email: emailMap[p.id] || p.id.slice(0, 8) + "...",
          full_name: p.full_name,
          position: p.position,
          role: (userRole?.role as "admin" | "surveyor") || "surveyor",
        };
      });
      setUsers(usersWithRoles);
    } catch (error: any) {
      console.error("Error fetching users:", error);
      toast({ title: "Error", description: "Gagal memuat daftar pengguna", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleRoleChange = async (userId: string, newRole: "admin" | "surveyor") => {
    const target = users.find(u => u.id === userId);
    if (target?.email === PROTECTED_EMAIL && newRole !== "admin") {
      toast({ title: "Ditolak", description: "Tidak dapat menurunkan role admin utama", variant: "destructive" });
      return;
    }
    setSaving(userId);
    try {
      const { error } = await supabase.from("user_roles").upsert(
        { user_id: userId, role: newRole, updated_at: new Date().toISOString() },
        { onConflict: "user_id" }
      );
      if (error) throw error;
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, role: newRole } : u));
      toast({ title: "Berhasil", description: "Role pengguna berhasil diubah" });
    } catch (error: any) {
      toast({ title: "Error", description: "Gagal mengubah role", variant: "destructive" });
    } finally {
      setSaving(null);
    }
  };

  const handlePositionChange = async (userId: string, newPosition: string) => {
    setSaving(userId);
    try {
      const { error } = await supabase.from("profiles").update({ position: newPosition, updated_at: new Date().toISOString() }).eq("id", userId);
      if (error) throw error;
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, position: newPosition } : u));
      toast({ title: "Berhasil", description: "Jabatan berhasil diubah" });
    } catch {
      toast({ title: "Error", description: "Gagal mengubah jabatan", variant: "destructive" });
    } finally {
      setSaving(null);
    }
  };

  const handleCreateUser = async () => {
    if (!newEmail || !newPassword) {
      toast({ title: "Error", description: "Email dan password wajib diisi", variant: "destructive" });
      return;
    }
    if (newPassword.length < 6) {
      toast({ title: "Error", description: "Password minimal 6 karakter", variant: "destructive" });
      return;
    }
    setCreating(true);
    try {
      await callAdminFunction("create_user", { email: newEmail, password: newPassword, full_name: newName });
      toast({ title: "Berhasil", description: `User ${newEmail} berhasil dibuat` });
      setShowCreate(false);
      setNewEmail("");
      setNewPassword("");
      setNewName("");
      // Refresh
      setLoading(true);
      await fetchUsers();
    } catch (error: any) {
      toast({ title: "Error", description: error.message || "Gagal membuat user", variant: "destructive" });
    } finally {
      setCreating(false);
    }
  };

  const handleChangePassword = async () => {
    if (!passwordTarget || !newPwd) return;
    if (newPwd.length < 6) {
      toast({ title: "Error", description: "Password minimal 6 karakter", variant: "destructive" });
      return;
    }
    setChangingPwd(true);
    try {
      await callAdminFunction("change_password", { user_id: passwordTarget.id, new_password: newPwd });
      toast({ title: "Berhasil", description: `Password ${passwordTarget.email} berhasil diubah` });
      setPasswordTarget(null);
      setNewPwd("");
    } catch (error: any) {
      toast({ title: "Error", description: error.message || "Gagal ganti password", variant: "destructive" });
    } finally {
      setChangingPwd(false);
    }
  };

  const handleDeleteUser = async (user: UserWithRole) => {
    if (user.email === PROTECTED_EMAIL) {
      toast({ title: "Ditolak", description: "Tidak dapat menghapus admin utama", variant: "destructive" });
      return;
    }
    if (!window.confirm(`Yakin ingin menghapus user ${user.email}?`)) return;
    setSaving(user.id);
    try {
      await callAdminFunction("delete_user", { user_id: user.id });
      setUsers(prev => prev.filter(u => u.id !== user.id));
      toast({ title: "Berhasil", description: `User ${user.email} berhasil dihapus` });
    } catch (error: any) {
      toast({ title: "Error", description: error.message || "Gagal menghapus user", variant: "destructive" });
    } finally {
      setSaving(null);
    }
  };

  if (roleLoading) {
    return (
      <Layout>
        <div className="min-h-screen pt-24 pb-16 flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </Layout>
    );
  }

  if (!isAdmin) return <Navigate to="/tools" replace />;

  const isProtectedAdmin = currentUserEmail === PROTECTED_EMAIL;

  return (
    <Layout>
      <div className="min-h-screen pt-24 pb-16">
        <div className="container-custom">
          <FadeIn>
            <Link to="/tools" className="inline-flex items-center text-muted-foreground hover:text-foreground mb-6">
              <ArrowLeft className="w-4 h-4 mr-2" /> Kembali ke Tools
            </Link>
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
              <div>
                <h1 className="text-3xl md:text-4xl font-display font-bold mb-2 flex items-center gap-3">
                  <Shield className="w-8 h-8 text-primary" /> Manajemen User
                </h1>
                <p className="text-muted-foreground">Kelola role, jabatan, dan akun pengguna</p>
              </div>
              <Button onClick={() => setShowCreate(true)} className="gap-2">
                <UserPlus className="w-4 h-4" /> Tambah User
              </Button>
            </div>
          </FadeIn>

          <FadeIn delay={0.1}>
            <Card className="glass">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="w-5 h-5" /> Daftar Pengguna
                </CardTitle>
                <CardDescription>Total {users.length} pengguna terdaftar</CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="w-6 h-6 animate-spin text-primary" />
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Nama / Email</TableHead>
                          <TableHead>Jabatan</TableHead>
                          <TableHead>Role</TableHead>
                          <TableHead className="text-right">Aksi</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {users.map((user) => {
                          const isProtected = user.email === PROTECTED_EMAIL;
                          const canModify = isProtectedAdmin || !isProtected;
                          return (
                            <TableRow key={user.id}>
                              <TableCell>
                                <div>
                                  <p className="font-medium">{user.full_name || "Belum diisi"}</p>
                                  <p className="text-sm text-muted-foreground">{user.email}</p>
                                </div>
                              </TableCell>
                              <TableCell>
                                <Select
                                  value={user.position || ""}
                                  onValueChange={(v) => handlePositionChange(user.id, v)}
                                  disabled={saving === user.id}
                                >
                                  <SelectTrigger className="w-[140px]">
                                    <SelectValue placeholder="Pilih" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {POSITION_OPTIONS.map((pos) => (
                                      <SelectItem key={pos} value={pos}>{pos}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </TableCell>
                              <TableCell>
                                {canModify && !isProtected ? (
                                  <Select
                                    value={user.role}
                                    onValueChange={(v) => handleRoleChange(user.id, v as "admin" | "surveyor")}
                                    disabled={saving === user.id}
                                  >
                                    <SelectTrigger className="w-[110px]">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="surveyor">Surveyor</SelectItem>
                                      <SelectItem value="admin">Admin</SelectItem>
                                    </SelectContent>
                                  </Select>
                                ) : (
                                  <Badge variant={user.role === "admin" ? "default" : "secondary"}>
                                    {user.role} {isProtected && "🔒"}
                                  </Badge>
                                )}
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="flex items-center justify-end gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8"
                                    title="Ganti Password"
                                    onClick={() => { setPasswordTarget(user); setNewPwd(""); }}
                                    disabled={!canModify && !isProtectedAdmin}
                                  >
                                    <Key className="h-4 w-4" />
                                  </Button>
                                  {!isProtected && (
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 text-destructive hover:text-destructive"
                                      title="Hapus User"
                                      onClick={() => handleDeleteUser(user)}
                                      disabled={saving === user.id}
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </FadeIn>
        </div>
      </div>

      {/* Create User Dialog */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5" /> Tambah User Baru
            </DialogTitle>
            <DialogDescription>
              User baru langsung bisa login tanpa konfirmasi email
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Nama Lengkap</Label>
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Nama lengkap" />
            </div>
            <div>
              <Label>Email</Label>
              <Input value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="user@email.com" type="email" />
            </div>
            <div>
              <Label>Password</Label>
              <Input value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Minimal 6 karakter" type="password" />
            </div>
            <Button onClick={handleCreateUser} disabled={creating} className="w-full">
              {creating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
              Buat User
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Change Password Dialog */}
      <Dialog open={!!passwordTarget} onOpenChange={() => setPasswordTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Key className="h-5 w-5" /> Ganti Password
            </DialogTitle>
            <DialogDescription>
              Ganti password untuk {passwordTarget?.email}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Password Baru</Label>
              <Input value={newPwd} onChange={(e) => setNewPwd(e.target.value)} placeholder="Minimal 6 karakter" type="password" />
            </div>
            <Button onClick={handleChangePassword} disabled={changingPwd} className="w-full">
              {changingPwd ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Key className="h-4 w-4 mr-2" />}
              Simpan Password
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
