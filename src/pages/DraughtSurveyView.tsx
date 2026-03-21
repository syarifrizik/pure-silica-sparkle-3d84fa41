import { useState, useEffect, useRef } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { 
  ArrowLeft, 
  Ship, 
  Loader2,
  Pencil,
  Printer,
  Download,
  Calendar,
  MapPin,
  Flag,
  Anchor
} from "lucide-react";
import { format } from "date-fns";
import { motion } from "framer-motion";
import { FadeIn } from "@/components/animations";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";

interface DraughtReadings {
  forward_port?: number | null;
  forward_starboard?: number | null;
  forward_mean?: number | null;
  after_port?: number | null;
  after_starboard?: number | null;
  after_mean?: number | null;
  midship_port?: number | null;
  midship_starboard?: number | null;
  midship_mean?: number | null;
}

interface DeductWeights {
  ballast?: number | null;
  fresh_water?: number | null;
  fuel_oil?: number | null;
  diesel_oil?: number | null;
  lub_oil?: number | null;
  other?: number | null;
  total?: number | null;
}

interface Report {
  id: string;
  file_order_no: string | null;
  applicant: string | null;
  consignment: string | null;
  vessel_name: string;
  voyage: string | null;
  port: string | null;
  nationality_flag: string | null;
  deadweight: number | null;
  port_of_registry: string | null;
  light_ship: number | null;
  constant: number | null;
  initial_date_time: string | null;
  final_date_time: string | null;
  initial_readings: DraughtReadings | null;
  final_readings: DraughtReadings | null;
  displacement_initial: number | null;
  displacement_final: number | null;
  trim_correction_initial: number | null;
  trim_correction_final: number | null;
  list_correction_initial: number | null;
  list_correction_final: number | null;
  density_correction_initial: number | null;
  density_correction_final: number | null;
  deduct_weights_initial: DeductWeights | null;
  deduct_weights_final: DeductWeights | null;
  net_displacement_initial: number | null;
  net_displacement_final: number | null;
  cargo_loaded_discharged: number | null;
  remarks: string | null;
  sea_state: string | null;
  master_name: string | null;
  surveyor_name: string | null;
  status: string;
  created_at: string;
}

export default function DraughtSurveyView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [pdfLoading, setPdfLoading] = useState(false);
  const pdfTemplateRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchReport();
  }, [id]);

  const fetchReport = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("draught_survey_reports")
      .select("*")
      .eq("id", id)
      .single();

    if (error) {
      toast({
        title: "Error",
        description: "Failed to fetch report",
        variant: "destructive",
      });
      navigate("/tools/draught-survey");
    } else {
      setReport(data as Report);
    }
    setLoading(false);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPDF = async () => {
    if (!pdfTemplateRef.current || !report) return;
    
    setPdfLoading(true);
    try {
      // Show the PDF template temporarily
      const pdfElement = pdfTemplateRef.current;
      pdfElement.style.display = "block";
      pdfElement.style.position = "absolute";
      pdfElement.style.left = "-9999px";
      pdfElement.style.top = "0";
      
      // Wait for render
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const canvas = await html2canvas(pdfElement, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
        logging: false,
        windowWidth: 794, // A4 width in px at 96 DPI
      });
      
      // Hide the PDF template
      pdfElement.style.display = "none";
      
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });
      
      const imgWidth = 190;
      const pageHeight = 277;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;
      let position = 10;
      
      pdf.addImage(imgData, "PNG", 10, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;
      
      while (heightLeft > 0) {
        position = heightLeft - imgHeight + 10;
        pdf.addPage();
        pdf.addImage(imgData, "PNG", 10, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }
      
      pdf.save(`Draught-Survey-${report.vessel_name.replace(/\s+/g, "-")}.pdf`);
      
      toast({
        title: "PDF Downloaded",
        description: "Laporan berhasil diunduh",
      });
    } catch (error) {
      console.error("Error generating PDF:", error);
      toast({
        title: "Error",
        description: "Gagal membuat PDF",
        variant: "destructive",
      });
    } finally {
      setPdfLoading(false);
    }
  };

  const formatNumber = (value: number | null | undefined): string => {
    if (value === null || value === undefined) return "-";
    return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  };

  if (loading) {
    return (
      <Layout>
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </Layout>
    );
  }

  if (!report) {
    return (
      <Layout>
        <div className="min-h-screen flex items-center justify-center">
          <p>Report not found</p>
        </div>
      </Layout>
    );
  }

  // PDF Template Component - Professional layout for download
  const PDFTemplate = () => (
    <div
      ref={pdfTemplateRef}
      style={{
        display: "none",
        width: "794px",
        padding: "20px 30px",
        backgroundColor: "#ffffff",
        color: "#000000",
        fontFamily: "Arial, sans-serif",
        fontSize: "10px",
        lineHeight: "1.4",
      }}
    >
      {/* Header */}
      <div style={{ textAlign: "center", marginBottom: "15px", borderBottom: "2px solid #000", paddingBottom: "10px" }}>
        <h1 style={{ fontSize: "18px", fontWeight: "bold", margin: "0 0 5px 0", color: "#000" }}>DRAUGHT SURVEY REPORT</h1>
        <p style={{ fontSize: "12px", margin: "0", color: "#333" }}>{report.applicant}</p>
      </div>

      {/* Vessel Information */}
      <div style={{ marginBottom: "12px" }}>
        <h2 style={{ fontSize: "12px", fontWeight: "bold", backgroundColor: "#f0f0f0", padding: "5px 8px", margin: "0 0 8px 0", color: "#000" }}>Vessel Information</h2>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "9px" }}>
          <tbody>
            <tr>
              <td style={{ padding: "3px 5px", width: "25%", color: "#666" }}>File/Order No:</td>
              <td style={{ padding: "3px 5px", width: "25%", fontWeight: "500", color: "#000" }}>{report.file_order_no || "-"}</td>
              <td style={{ padding: "3px 5px", width: "25%", color: "#666" }}>Vessel Name:</td>
              <td style={{ padding: "3px 5px", width: "25%", fontWeight: "500", color: "#000" }}>{report.vessel_name}</td>
            </tr>
            <tr>
              <td style={{ padding: "3px 5px", color: "#666" }}>Consignment:</td>
              <td style={{ padding: "3px 5px", fontWeight: "500", color: "#000" }}>{report.consignment}</td>
              <td style={{ padding: "3px 5px", color: "#666" }}>Voyage:</td>
              <td style={{ padding: "3px 5px", fontWeight: "500", color: "#000" }}>{report.voyage || "-"}</td>
            </tr>
            <tr>
              <td style={{ padding: "3px 5px", color: "#666" }}>Port:</td>
              <td style={{ padding: "3px 5px", fontWeight: "500", color: "#000" }}>{report.port || "-"}</td>
              <td style={{ padding: "3px 5px", color: "#666" }}>Nationality/Flag:</td>
              <td style={{ padding: "3px 5px", fontWeight: "500", color: "#000" }}>{report.nationality_flag || "-"}</td>
            </tr>
            <tr>
              <td style={{ padding: "3px 5px", color: "#666" }}>Deadweight (MT):</td>
              <td style={{ padding: "3px 5px", fontWeight: "500", color: "#000" }}>{formatNumber(report.deadweight)}</td>
              <td style={{ padding: "3px 5px", color: "#666" }}>Light Ship (MT):</td>
              <td style={{ padding: "3px 5px", fontWeight: "500", color: "#000" }}>{formatNumber(report.light_ship)}</td>
            </tr>
            <tr>
              <td style={{ padding: "3px 5px", color: "#666" }}>Port of Registry:</td>
              <td style={{ padding: "3px 5px", fontWeight: "500", color: "#000" }}>{report.port_of_registry || "-"}</td>
              <td style={{ padding: "3px 5px", color: "#666" }}>Constant (MT):</td>
              <td style={{ padding: "3px 5px", fontWeight: "500", color: "#000" }}>{formatNumber(report.constant)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Survey Timing */}
      <div style={{ marginBottom: "12px" }}>
        <h2 style={{ fontSize: "12px", fontWeight: "bold", backgroundColor: "#f0f0f0", padding: "5px 8px", margin: "0 0 8px 0", color: "#000" }}>Survey Timing</h2>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "9px" }}>
          <tbody>
            <tr>
              <td style={{ padding: "3px 5px", width: "25%", color: "#666" }}>Initial Date & Time:</td>
              <td style={{ padding: "3px 5px", width: "25%", fontWeight: "500", color: "#000" }}>
                {report.initial_date_time ? format(new Date(report.initial_date_time), "dd MMM yyyy HH:mm") : "-"}
              </td>
              <td style={{ padding: "3px 5px", width: "25%", color: "#666" }}>Final Date & Time:</td>
              <td style={{ padding: "3px 5px", width: "25%", fontWeight: "500", color: "#000" }}>
                {report.final_date_time ? format(new Date(report.final_date_time), "dd MMM yyyy HH:mm") : "-"}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Draught Readings */}
      <div style={{ marginBottom: "12px" }}>
        <h2 style={{ fontSize: "12px", fontWeight: "bold", backgroundColor: "#f0f0f0", padding: "5px 8px", margin: "0 0 8px 0", color: "#000" }}>Draught Readings</h2>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "9px", border: "1px solid #ccc" }}>
          <thead>
            <tr style={{ backgroundColor: "#e8e8e8" }}>
              <th style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Position</th>
              <th style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Initial Port</th>
              <th style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Initial Stbd</th>
              <th style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Initial Mean</th>
              <th style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Final Port</th>
              <th style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Final Stbd</th>
              <th style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Final Mean</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={{ padding: "4px", border: "1px solid #ccc", fontWeight: "500", color: "#000" }}>Forward</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.initial_readings?.forward_port)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.initial_readings?.forward_starboard)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", fontWeight: "500", color: "#000" }}>{formatNumber(report.initial_readings?.forward_mean)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.final_readings?.forward_port)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.final_readings?.forward_starboard)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", fontWeight: "500", color: "#000" }}>{formatNumber(report.final_readings?.forward_mean)}</td>
            </tr>
            <tr>
              <td style={{ padding: "4px", border: "1px solid #ccc", fontWeight: "500", color: "#000" }}>Midship</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.initial_readings?.midship_port)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.initial_readings?.midship_starboard)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", fontWeight: "500", color: "#000" }}>{formatNumber(report.initial_readings?.midship_mean)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.final_readings?.midship_port)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.final_readings?.midship_starboard)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", fontWeight: "500", color: "#000" }}>{formatNumber(report.final_readings?.midship_mean)}</td>
            </tr>
            <tr>
              <td style={{ padding: "4px", border: "1px solid #ccc", fontWeight: "500", color: "#000" }}>After</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.initial_readings?.after_port)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.initial_readings?.after_starboard)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", fontWeight: "500", color: "#000" }}>{formatNumber(report.initial_readings?.after_mean)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.final_readings?.after_port)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.final_readings?.after_starboard)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", fontWeight: "500", color: "#000" }}>{formatNumber(report.final_readings?.after_mean)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Corrections & Displacement */}
      <div style={{ marginBottom: "12px" }}>
        <h2 style={{ fontSize: "12px", fontWeight: "bold", backgroundColor: "#f0f0f0", padding: "5px 8px", margin: "0 0 8px 0", color: "#000" }}>Corrections & Displacement</h2>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "9px", border: "1px solid #ccc" }}>
          <thead>
            <tr style={{ backgroundColor: "#e8e8e8" }}>
              <th style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Item</th>
              <th style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Initial</th>
              <th style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Final</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Displacement (MT)</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.displacement_initial)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.displacement_final)}</td>
            </tr>
            <tr>
              <td style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Trim Correction</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.trim_correction_initial)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.trim_correction_final)}</td>
            </tr>
            <tr>
              <td style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>List Correction</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.list_correction_initial)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.list_correction_final)}</td>
            </tr>
            <tr>
              <td style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Density Correction</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.density_correction_initial)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.density_correction_final)}</td>
            </tr>
            <tr style={{ backgroundColor: "#f8f8f8" }}>
              <td style={{ padding: "4px", border: "1px solid #ccc", fontWeight: "bold", color: "#000" }}>Net Displacement (MT)</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", fontWeight: "bold", color: "#000" }}>{formatNumber(report.net_displacement_initial)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", fontWeight: "bold", color: "#000" }}>{formatNumber(report.net_displacement_final)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Deduct Weights */}
      <div style={{ marginBottom: "12px" }}>
        <h2 style={{ fontSize: "12px", fontWeight: "bold", backgroundColor: "#f0f0f0", padding: "5px 8px", margin: "0 0 8px 0", color: "#000" }}>Deduct Weights</h2>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "9px", border: "1px solid #ccc" }}>
          <thead>
            <tr style={{ backgroundColor: "#e8e8e8" }}>
              <th style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Item</th>
              <th style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Initial (MT)</th>
              <th style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Final (MT)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Ballast</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.deduct_weights_initial?.ballast)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.deduct_weights_final?.ballast)}</td>
            </tr>
            <tr>
              <td style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Fresh Water</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.deduct_weights_initial?.fresh_water)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.deduct_weights_final?.fresh_water)}</td>
            </tr>
            <tr>
              <td style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Fuel Oil</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.deduct_weights_initial?.fuel_oil)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.deduct_weights_final?.fuel_oil)}</td>
            </tr>
            <tr>
              <td style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Diesel Oil</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.deduct_weights_initial?.diesel_oil)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.deduct_weights_final?.diesel_oil)}</td>
            </tr>
            <tr>
              <td style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Lub Oil</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.deduct_weights_initial?.lub_oil)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.deduct_weights_final?.lub_oil)}</td>
            </tr>
            <tr>
              <td style={{ padding: "4px", border: "1px solid #ccc", color: "#000" }}>Other</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.deduct_weights_initial?.other)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", color: "#000" }}>{formatNumber(report.deduct_weights_final?.other)}</td>
            </tr>
            <tr style={{ backgroundColor: "#f8f8f8" }}>
              <td style={{ padding: "4px", border: "1px solid #ccc", fontWeight: "bold", color: "#000" }}>Total</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", fontWeight: "bold", color: "#000" }}>{formatNumber(report.deduct_weights_initial?.total)}</td>
              <td style={{ padding: "4px", border: "1px solid #ccc", textAlign: "center", fontWeight: "bold", color: "#000" }}>{formatNumber(report.deduct_weights_final?.total)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Results */}
      <div style={{ marginBottom: "12px", backgroundColor: "#f0f8ff", padding: "10px", border: "1px solid #0066cc" }}>
        <h2 style={{ fontSize: "14px", fontWeight: "bold", margin: "0 0 8px 0", color: "#000" }}>CARGO LOADED/DISCHARGED</h2>
        <p style={{ fontSize: "18px", fontWeight: "bold", margin: "0", color: "#000" }}>
          {formatNumber(report.cargo_loaded_discharged)} MT
        </p>
      </div>

      {/* Additional Info */}
      <div style={{ marginBottom: "12px" }}>
        <h2 style={{ fontSize: "12px", fontWeight: "bold", backgroundColor: "#f0f0f0", padding: "5px 8px", margin: "0 0 8px 0", color: "#000" }}>Additional Information</h2>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "9px" }}>
          <tbody>
            <tr>
              <td style={{ padding: "3px 5px", width: "25%", color: "#666" }}>Sea State:</td>
              <td style={{ padding: "3px 5px", width: "25%", fontWeight: "500", color: "#000" }}>{report.sea_state || "-"}</td>
              <td style={{ padding: "3px 5px", width: "25%", color: "#666" }}>Master:</td>
              <td style={{ padding: "3px 5px", width: "25%", fontWeight: "500", color: "#000" }}>{report.master_name || "-"}</td>
            </tr>
            <tr>
              <td style={{ padding: "3px 5px", color: "#666" }}>Surveyor:</td>
              <td style={{ padding: "3px 5px", fontWeight: "500", color: "#000" }}>{report.surveyor_name || "-"}</td>
              <td style={{ padding: "3px 5px", color: "#666" }}>Status:</td>
              <td style={{ padding: "3px 5px", fontWeight: "500", color: "#000" }}>{report.status}</td>
            </tr>
            {report.remarks && (
              <tr>
                <td style={{ padding: "3px 5px", color: "#666" }}>Remarks:</td>
                <td colSpan={3} style={{ padding: "3px 5px", fontWeight: "500", color: "#000" }}>{report.remarks}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Signatures */}
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: "30px", paddingTop: "20px", borderTop: "1px solid #ccc" }}>
        <div style={{ textAlign: "center", width: "45%" }}>
          <div style={{ borderBottom: "1px solid #000", height: "40px", marginBottom: "5px" }}></div>
          <p style={{ fontSize: "9px", margin: "0", color: "#000" }}>Master's Signature</p>
          <p style={{ fontSize: "8px", margin: "2px 0 0 0", color: "#666" }}>{report.master_name || "________________"}</p>
        </div>
        <div style={{ textAlign: "center", width: "45%" }}>
          <div style={{ borderBottom: "1px solid #000", height: "40px", marginBottom: "5px" }}></div>
          <p style={{ fontSize: "9px", margin: "0", color: "#000" }}>Surveyor's Signature</p>
          <p style={{ fontSize: "8px", margin: "2px 0 0 0", color: "#666" }}>{report.surveyor_name || "________________"}</p>
        </div>
      </div>

      {/* Footer */}
      <div style={{ marginTop: "20px", paddingTop: "10px", borderTop: "1px solid #ccc", fontSize: "8px", color: "#666", textAlign: "center" }}>
        <p style={{ margin: "0" }}>Generated on {format(new Date(), "dd MMM yyyy HH:mm")} | {report.applicant}</p>
      </div>
    </div>
  );

  return (
    <Layout>
      <div className="min-h-screen pt-24 pb-16">
        <div className="container-custom max-w-5xl">
          <FadeIn>
            {/* Header - Hidden on print */}
            <div className="flex items-center gap-4 mb-6 print:hidden">
              <Link to="/tools/draught-survey">
                <Button variant="ghost" size="sm">
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back to List
                </Button>
              </Link>
            </div>

            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8 print:hidden">
              <div>
                <h1 className="text-3xl md:text-4xl font-display font-bold mb-2 flex items-center gap-3">
                  <Ship className="w-8 h-8 text-primary" />
                  {report.vessel_name}
                </h1>
                <div className="flex items-center gap-4 text-muted-foreground">
                  {report.file_order_no && (
                    <span className="text-sm">#{report.file_order_no}</span>
                  )}
                  <Badge variant={report.status === "completed" ? "default" : "secondary"}>
                    {report.status}
                  </Badge>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" onClick={handleDownloadPDF} disabled={pdfLoading}>
                  {pdfLoading ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4 mr-2" />
                  )}
                  Download PDF
                </Button>
                <Button variant="outline" onClick={handlePrint}>
                  <Printer className="w-4 h-4 mr-2" />
                  Print
                </Button>
                <Button asChild>
                  <Link to={`/tools/draught-survey/${id}/edit`}>
                    <Pencil className="w-4 h-4 mr-2" />
                    Edit
                  </Link>
                </Button>
              </div>
            </div>
          </FadeIn>

          {/* Print Header */}
          <div className="hidden print:block mb-8 text-center">
            <h1 className="text-2xl font-bold">DRAUGHT SURVEY REPORT</h1>
            <p className="text-lg">{report.applicant}</p>
          </div>

          {/* PDF Template - Hidden, used for PDF generation */}
          <PDFTemplate />

          {/* Report Content */}
          <div className="space-y-6 print-content" id="report-content">
            {/* Vessel Information */}
            <Card className="glass print:border print:shadow-none">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Anchor className="w-5 h-5" />
                  Vessel Information
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div>
                    <p className="text-sm text-muted-foreground">File/Order No</p>
                    <p className="font-medium">{report.file_order_no || "-"}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Applicant</p>
                    <p className="font-medium">{report.applicant}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Consignment</p>
                    <p className="font-medium">{report.consignment}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Vessel Name</p>
                    <p className="font-medium">{report.vessel_name}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Voyage</p>
                    <p className="font-medium">{report.voyage || "-"}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Port</p>
                    <p className="font-medium">{report.port || "-"}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Nationality/Flag</p>
                    <p className="font-medium">{report.nationality_flag || "-"}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Deadweight (MT)</p>
                    <p className="font-medium">{formatNumber(report.deadweight)}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Port of Registry</p>
                    <p className="font-medium">{report.port_of_registry || "-"}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Light Ship (MT)</p>
                    <p className="font-medium">{formatNumber(report.light_ship)}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Constant (MT)</p>
                    <p className="font-medium">{formatNumber(report.constant)}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Survey Timing */}
            <Card className="glass print:border print:shadow-none">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="w-5 h-5" />
                  Survey Timing
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-muted-foreground">Initial Date & Time</p>
                    <p className="font-medium">
                      {report.initial_date_time
                        ? format(new Date(report.initial_date_time), "dd MMM yyyy HH:mm")
                        : "-"}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Final Date & Time</p>
                    <p className="font-medium">
                      {report.final_date_time
                        ? format(new Date(report.final_date_time), "dd MMM yyyy HH:mm")
                        : "-"}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Draught Readings */}
            <Card className="glass print:border print:shadow-none">
              <CardHeader>
                <CardTitle>Draught Readings</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left py-2 px-3">Position</th>
                        <th className="text-center py-2 px-2" colSpan={3}>Initial</th>
                        <th className="text-center py-2 px-2" colSpan={3}>Final</th>
                      </tr>
                      <tr className="border-b bg-muted/30">
                        <th></th>
                        <th className="text-center py-2 px-2 text-xs">Port</th>
                        <th className="text-center py-2 px-2 text-xs">Starboard</th>
                        <th className="text-center py-2 px-2 text-xs">Mean</th>
                        <th className="text-center py-2 px-2 text-xs">Port</th>
                        <th className="text-center py-2 px-2 text-xs">Starboard</th>
                        <th className="text-center py-2 px-2 text-xs">Mean</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b">
                        <td className="py-2 px-3 font-medium">Forward</td>
                        <td className="text-center py-2 px-2">{formatNumber(report.initial_readings?.forward_port)}</td>
                        <td className="text-center py-2 px-2">{formatNumber(report.initial_readings?.forward_starboard)}</td>
                        <td className="text-center py-2 px-2 font-medium">{formatNumber(report.initial_readings?.forward_mean)}</td>
                        <td className="text-center py-2 px-2">{formatNumber(report.final_readings?.forward_port)}</td>
                        <td className="text-center py-2 px-2">{formatNumber(report.final_readings?.forward_starboard)}</td>
                        <td className="text-center py-2 px-2 font-medium">{formatNumber(report.final_readings?.forward_mean)}</td>
                      </tr>
                      <tr className="border-b">
                        <td className="py-2 px-3 font-medium">Midship</td>
                        <td className="text-center py-2 px-2">{formatNumber(report.initial_readings?.midship_port)}</td>
                        <td className="text-center py-2 px-2">{formatNumber(report.initial_readings?.midship_starboard)}</td>
                        <td className="text-center py-2 px-2 font-medium">{formatNumber(report.initial_readings?.midship_mean)}</td>
                        <td className="text-center py-2 px-2">{formatNumber(report.final_readings?.midship_port)}</td>
                        <td className="text-center py-2 px-2">{formatNumber(report.final_readings?.midship_starboard)}</td>
                        <td className="text-center py-2 px-2 font-medium">{formatNumber(report.final_readings?.midship_mean)}</td>
                      </tr>
                      <tr className="border-b">
                        <td className="py-2 px-3 font-medium">After</td>
                        <td className="text-center py-2 px-2">{formatNumber(report.initial_readings?.after_port)}</td>
                        <td className="text-center py-2 px-2">{formatNumber(report.initial_readings?.after_starboard)}</td>
                        <td className="text-center py-2 px-2 font-medium">{formatNumber(report.initial_readings?.after_mean)}</td>
                        <td className="text-center py-2 px-2">{formatNumber(report.final_readings?.after_port)}</td>
                        <td className="text-center py-2 px-2">{formatNumber(report.final_readings?.after_starboard)}</td>
                        <td className="text-center py-2 px-2 font-medium">{formatNumber(report.final_readings?.after_mean)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            {/* Corrections & Displacement */}
            <Card className="glass print:border print:shadow-none">
              <CardHeader>
                <CardTitle>Corrections & Displacement</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/30">
                        <th className="text-left py-2 px-3">Item</th>
                        <th className="text-center py-2 px-3">Initial</th>
                        <th className="text-center py-2 px-3">Final</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b">
                        <td className="py-2 px-3">Displacement (MT)</td>
                        <td className="text-center py-2 px-3">{formatNumber(report.displacement_initial)}</td>
                        <td className="text-center py-2 px-3">{formatNumber(report.displacement_final)}</td>
                      </tr>
                      <tr className="border-b">
                        <td className="py-2 px-3">Trim Correction</td>
                        <td className="text-center py-2 px-3">{formatNumber(report.trim_correction_initial)}</td>
                        <td className="text-center py-2 px-3">{formatNumber(report.trim_correction_final)}</td>
                      </tr>
                      <tr className="border-b">
                        <td className="py-2 px-3">List Correction</td>
                        <td className="text-center py-2 px-3">{formatNumber(report.list_correction_initial)}</td>
                        <td className="text-center py-2 px-3">{formatNumber(report.list_correction_final)}</td>
                      </tr>
                      <tr className="border-b">
                        <td className="py-2 px-3">Density Correction</td>
                        <td className="text-center py-2 px-3">{formatNumber(report.density_correction_initial)}</td>
                        <td className="text-center py-2 px-3">{formatNumber(report.density_correction_final)}</td>
                      </tr>
                      <tr className="bg-primary/5">
                        <td className="py-2 px-3 font-semibold">Net Displacement (MT)</td>
                        <td className="text-center py-2 px-3 font-semibold">{formatNumber(report.net_displacement_initial)}</td>
                        <td className="text-center py-2 px-3 font-semibold">{formatNumber(report.net_displacement_final)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            {/* Deduct Weights */}
            <Card className="glass print:border print:shadow-none">
              <CardHeader>
                <CardTitle>Deduct Weights</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/30">
                        <th className="text-left py-2 px-3">Item</th>
                        <th className="text-center py-2 px-3">Initial (MT)</th>
                        <th className="text-center py-2 px-3">Final (MT)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b">
                        <td className="py-2 px-3">Ballast</td>
                        <td className="text-center py-2 px-3">{formatNumber(report.deduct_weights_initial?.ballast)}</td>
                        <td className="text-center py-2 px-3">{formatNumber(report.deduct_weights_final?.ballast)}</td>
                      </tr>
                      <tr className="border-b">
                        <td className="py-2 px-3">Fresh Water</td>
                        <td className="text-center py-2 px-3">{formatNumber(report.deduct_weights_initial?.fresh_water)}</td>
                        <td className="text-center py-2 px-3">{formatNumber(report.deduct_weights_final?.fresh_water)}</td>
                      </tr>
                      <tr className="border-b">
                        <td className="py-2 px-3">Fuel Oil</td>
                        <td className="text-center py-2 px-3">{formatNumber(report.deduct_weights_initial?.fuel_oil)}</td>
                        <td className="text-center py-2 px-3">{formatNumber(report.deduct_weights_final?.fuel_oil)}</td>
                      </tr>
                      <tr className="border-b">
                        <td className="py-2 px-3">Diesel Oil</td>
                        <td className="text-center py-2 px-3">{formatNumber(report.deduct_weights_initial?.diesel_oil)}</td>
                        <td className="text-center py-2 px-3">{formatNumber(report.deduct_weights_final?.diesel_oil)}</td>
                      </tr>
                      <tr className="border-b">
                        <td className="py-2 px-3">Lub Oil</td>
                        <td className="text-center py-2 px-3">{formatNumber(report.deduct_weights_initial?.lub_oil)}</td>
                        <td className="text-center py-2 px-3">{formatNumber(report.deduct_weights_final?.lub_oil)}</td>
                      </tr>
                      <tr className="border-b">
                        <td className="py-2 px-3">Other</td>
                        <td className="text-center py-2 px-3">{formatNumber(report.deduct_weights_initial?.other)}</td>
                        <td className="text-center py-2 px-3">{formatNumber(report.deduct_weights_final?.other)}</td>
                      </tr>
                      <tr className="bg-muted/50">
                        <td className="py-2 px-3 font-semibold">Total</td>
                        <td className="text-center py-2 px-3 font-semibold">{formatNumber(report.deduct_weights_initial?.total)}</td>
                        <td className="text-center py-2 px-3 font-semibold">{formatNumber(report.deduct_weights_final?.total)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            {/* Results */}
            <Card className="glass bg-primary/5 print:border print:shadow-none">
              <CardHeader>
                <CardTitle className="text-xl">Cargo Loaded/Discharged</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-center">
                  <p className="text-4xl font-bold text-primary">
                    {formatNumber(report.cargo_loaded_discharged)}
                  </p>
                  <p className="text-lg text-muted-foreground mt-1">Metric Tonnes</p>
                </div>
              </CardContent>
            </Card>

            {/* Additional Information */}
            <Card className="glass print:border print:shadow-none">
              <CardHeader>
                <CardTitle>Additional Information</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div>
                    <p className="text-sm text-muted-foreground">Sea State</p>
                    <p className="font-medium">{report.sea_state || "-"}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Master</p>
                    <p className="font-medium">{report.master_name || "-"}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Surveyor</p>
                    <p className="font-medium">{report.surveyor_name || "-"}</p>
                  </div>
                </div>
                {report.remarks && (
                  <div className="mt-4 pt-4 border-t">
                    <p className="text-sm text-muted-foreground">Remarks</p>
                    <p className="mt-1">{report.remarks}</p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Signatures */}
            <Card className="glass print:border print:shadow-none">
              <CardContent className="pt-6">
                <div className="grid grid-cols-2 gap-8">
                  <div className="text-center">
                    <div className="h-20 border-b border-dashed flex items-end justify-center pb-2">
                      {/* Signature area */}
                    </div>
                    <p className="mt-2 font-medium">Master's Signature</p>
                    <p className="text-sm text-muted-foreground">{report.master_name || "________________"}</p>
                  </div>
                  <div className="text-center">
                    <div className="h-20 border-b border-dashed flex items-end justify-center pb-2">
                      {/* Signature area */}
                    </div>
                    <p className="mt-2 font-medium">Surveyor's Signature</p>
                    <p className="text-sm text-muted-foreground">{report.surveyor_name || "________________"}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* Print Styles */}
      <style>{`
        @media print {
          @page {
            size: A4;
            margin: 10mm 15mm;
          }
          
          /* Force all text to be black */
          body, body * {
            color: #000 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          
          /* Force white background */
          body, .glass, [class*="Card"], [class*="card"] {
            background: white !important;
            background-color: white !important;
          }
          
          .glass {
            background: white !important;
            backdrop-filter: none !important;
            border: 1px solid #d1d5db !important;
            box-shadow: none !important;
          }
          
          /* Make muted text visible */
          .text-muted-foreground {
            color: #4b5563 !important;
          }
          
          header, footer, nav, .print\\:hidden {
            display: none !important;
          }
          
          /* Compact spacing */
          .space-y-6 > * {
            margin-bottom: 8px !important;
          }
          
          /* Smaller padding for cards */
          .p-4, .p-6 {
            padding: 8px !important;
          }
          
          /* Compact card headers */
          [class*="CardHeader"] {
            padding: 8px 12px !important;
          }
          
          [class*="CardContent"] {
            padding: 8px 12px !important;
          }
          
          /* Prevent page breaks */
          .glass, [class*="Card"], table {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          
          /* Repeat table headers */
          thead {
            display: table-header-group !important;
          }
          
          /* Compact font sizes */
          h1, h2, h3, [class*="CardTitle"] {
            font-size: 11pt !important;
            margin-bottom: 4px !important;
          }
          
          p, td, th, span {
            font-size: 8pt !important;
          }
          
          .text-sm, .text-xs {
            font-size: 7pt !important;
          }
          
          .text-2xl, .text-3xl, .text-4xl {
            font-size: 14pt !important;
          }
          
          /* Grid adjustments */
          .grid-cols-2, .md\\:grid-cols-3 {
            grid-template-columns: repeat(2, 1fr) !important;
            gap: 8px !important;
          }
          
          .md\\:grid-cols-3 {
            grid-template-columns: repeat(3, 1fr) !important;
          }
          
          /* Table compact */
          table {
            font-size: 8pt !important;
          }
          
          td, th {
            padding: 4px 6px !important;
          }
          
          /* Results section */
          .bg-primary\\/5, .bg-primary\\/10 {
            background: #f3f4f6 !important;
          }
          
          /* Container */
          .container-custom {
            max-width: 100% !important;
            padding: 0 !important;
          }
          
          /* Signatures compact */
          .h-20 {
            height: 40px !important;
          }
          
          /* Remove shadows */
          * {
            box-shadow: none !important;
          }
          
          /* Gap adjustments */
          .gap-6, .gap-8 {
            gap: 8px !important;
          }
          
          .gap-4 {
            gap: 6px !important;
          }
        }
      `}</style>
    </Layout>
  );
}
