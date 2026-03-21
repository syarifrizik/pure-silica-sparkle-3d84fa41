import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ScrollToTop } from "@/components/ScrollToTop";
import { AuthProvider } from "@/hooks/useAuth";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import Index from "./pages/Index";
import About from "./pages/About";
import Products from "./pages/Products";
import Gallery from "./pages/Gallery";
import Contact from "./pages/Contact";
import Quote from "./pages/Quote";
import Auth from "./pages/Auth";
import Tools from "./pages/Tools";
import DraughtSurveyList from "./pages/DraughtSurveyList";
import DraughtSurveyForm from "./pages/DraughtSurveyForm";
import DraughtSurveyView from "./pages/DraughtSurveyView";
import OperationLogList from "./pages/OperationLogList";
import OperationLogForm from "./pages/OperationLogForm";
import OperationLogView from "./pages/OperationLogView";
import ProductionTargets from "./pages/ProductionTargets";
import Profile from "./pages/Profile";
import Attendance from "./pages/Attendance";
import Tasks from "./pages/Tasks";
import Analytics from "./pages/Analytics";
import AnalyticsAttendance from "./pages/AnalyticsAttendance";
import AnalyticsTasks from "./pages/AnalyticsTasks";
import AnalyticsReports from "./pages/AnalyticsReports";
import AdminUsers from "./pages/AdminUsers";
import ShareableLinksManage from "./pages/ShareableLinksManage";
import PendingSubmissionsReview from "./pages/PendingSubmissionsReview";
import SubmissionHistory from "./pages/SubmissionHistory";
import PublicSubmitForm from "./pages/PublicSubmitForm";
import PublicOperationLogView from "./pages/PublicOperationLogView";
import PublicOperationLogDetailView from "./pages/PublicOperationLogDetailView";
import PublicReviewPage from "./pages/PublicReviewPage";
import PublicCardViewsOnly from "./pages/PublicCardViewsOnly";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <ScrollToTop />
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/about" element={<About />} />
            <Route path="/products" element={<Products />} />
            <Route path="/gallery" element={<Gallery />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/quote" element={<Quote />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/tools" element={<ProtectedRoute><Tools /></ProtectedRoute>} />
            <Route path="/tools/draught-survey" element={<ProtectedRoute><DraughtSurveyList /></ProtectedRoute>} />
            <Route path="/tools/draught-survey/new" element={<ProtectedRoute><DraughtSurveyForm /></ProtectedRoute>} />
            <Route path="/tools/draught-survey/:id" element={<ProtectedRoute><DraughtSurveyView /></ProtectedRoute>} />
            <Route path="/tools/draught-survey/:id/edit" element={<ProtectedRoute><DraughtSurveyForm /></ProtectedRoute>} />
            <Route path="/tools/operation-log" element={<ProtectedRoute><OperationLogList /></ProtectedRoute>} />
            <Route path="/tools/operation-log/new" element={<ProtectedRoute><OperationLogForm /></ProtectedRoute>} />
            <Route path="/tools/operation-log/targets" element={<ProtectedRoute><ProductionTargets /></ProtectedRoute>} />
            <Route path="/tools/operation-log/:id" element={<ProtectedRoute><OperationLogView /></ProtectedRoute>} />
            <Route path="/tools/operation-log/:id/edit" element={<ProtectedRoute><OperationLogForm /></ProtectedRoute>} />
            <Route path="/tools/attendance" element={<ProtectedRoute><Attendance /></ProtectedRoute>} />
            <Route path="/tools/tasks" element={<ProtectedRoute><Tasks /></ProtectedRoute>} />
            <Route path="/tools/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
            <Route path="/tools/analytics/attendance" element={<ProtectedRoute><AnalyticsAttendance /></ProtectedRoute>} />
            <Route path="/tools/analytics/tasks" element={<ProtectedRoute><AnalyticsTasks /></ProtectedRoute>} />
            <Route path="/tools/analytics/reports" element={<ProtectedRoute><AnalyticsReports /></ProtectedRoute>} />
            <Route path="/tools/admin/users" element={<ProtectedRoute><AdminUsers /></ProtectedRoute>} />
            <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
            {/* Shareable Links Routes */}
            <Route path="/tools/operation-log/share" element={<ProtectedRoute><ShareableLinksManage /></ProtectedRoute>} />
            <Route path="/tools/operation-log/review" element={<ProtectedRoute><PendingSubmissionsReview /></ProtectedRoute>} />
            <Route path="/tools/operation-log/history" element={<ProtectedRoute><SubmissionHistory /></ProtectedRoute>} />
            {/* Public Routes (no auth required) */}
            <Route path="/submit/:code" element={<PublicSubmitForm />} />
            <Route path="/submit/:code/cards-views-only" element={<PublicCardViewsOnly />} />
            <Route path="/reports/operation-log" element={<PublicOperationLogView />} />
            <Route path="/reports/operation-log/:id" element={<PublicOperationLogDetailView />} />
            <Route path="/review/:categoryCode" element={<PublicReviewPage />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
