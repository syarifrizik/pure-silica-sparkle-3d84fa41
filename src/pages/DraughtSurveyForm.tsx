import { useState, useEffect } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import type { Json } from "@/integrations/supabase/types";
import { 
  ArrowLeft, 
  Save, 
  Ship, 
  Loader2,
  Anchor,
  Clock,
  Ruler,
  Scale,
  Droplets,
  FileText
} from "lucide-react";
import { motion } from "framer-motion";
import { FadeIn } from "@/components/animations";

interface DraughtReadings {
  [key: string]: number | null | undefined;
  forward_port?: number | null;
  forward_starboard?: number | null;
  forward_mean?: number | null;
  after_port?: number | null;
  after_starboard?: number | null;
  after_mean?: number | null;
  midship_port?: number | null;
  midship_starboard?: number | null;
  midship_mean?: number | null;
  mean_fore_aft?: number | null;
  mean_of_means?: number | null;
  quarter_mean?: number | null;
}

interface DeductWeights {
  [key: string]: number | null | undefined;
  ballast?: number | null;
  fresh_water?: number | null;
  fuel_oil?: number | null;
  diesel_oil?: number | null;
  lub_oil?: number | null;
  other?: number | null;
  total?: number | null;
}

const defaultReadings: DraughtReadings = {
  forward_port: null,
  forward_starboard: null,
  forward_mean: null,
  after_port: null,
  after_starboard: null,
  after_mean: null,
  midship_port: null,
  midship_starboard: null,
  midship_mean: null,
  mean_fore_aft: null,
  mean_of_means: null,
  quarter_mean: null,
};

const defaultDeductWeights: DeductWeights = {
  ballast: null,
  fresh_water: null,
  fuel_oil: null,
  diesel_oil: null,
  lub_oil: null,
  other: null,
  total: null,
};

export default function DraughtSurveyForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const isEditing = !!id;

  // Form state
  const [formData, setFormData] = useState({
    file_order_no: "",
    applicant: "PT. Silica Jayaraya Mineral",
    consignment: "Silica Sand",
    vessel_name: "",
    voyage: "",
    port: "",
    nationality_flag: "",
    deadweight: "",
    port_of_registry: "",
    light_ship: "",
    constant: "",
    initial_date_time: "",
    final_date_time: "",
    displacement_initial: "",
    displacement_final: "",
    trim_correction_initial: "",
    trim_correction_final: "",
    list_correction_initial: "",
    list_correction_final: "",
    density_correction_initial: "",
    density_correction_final: "",
    net_displacement_initial: "",
    net_displacement_final: "",
    cargo_loaded_discharged: "",
    remarks: "",
    sea_state: "",
    master_name: "",
    surveyor_name: "",
    status: "draft" as "draft" | "completed",
  });

  const [initialReadings, setInitialReadings] = useState<DraughtReadings>(defaultReadings);
  const [finalReadings, setFinalReadings] = useState<DraughtReadings>(defaultReadings);
  const [deductWeightsInitial, setDeductWeightsInitial] = useState<DeductWeights>(defaultDeductWeights);
  const [deductWeightsFinal, setDeductWeightsFinal] = useState<DeductWeights>(defaultDeductWeights);

  useEffect(() => {
    if (isEditing) {
      fetchReport();
    }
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
    } else if (data) {
      setFormData({
        file_order_no: data.file_order_no || "",
        applicant: data.applicant || "PT. Silica Jayaraya Mineral",
        consignment: data.consignment || "Silica Sand",
        vessel_name: data.vessel_name || "",
        voyage: data.voyage || "",
        port: data.port || "",
        nationality_flag: data.nationality_flag || "",
        deadweight: data.deadweight?.toString() || "",
        port_of_registry: data.port_of_registry || "",
        light_ship: data.light_ship?.toString() || "",
        constant: data.constant?.toString() || "",
        initial_date_time: data.initial_date_time || "",
        final_date_time: data.final_date_time || "",
        displacement_initial: data.displacement_initial?.toString() || "",
        displacement_final: data.displacement_final?.toString() || "",
        trim_correction_initial: data.trim_correction_initial?.toString() || "",
        trim_correction_final: data.trim_correction_final?.toString() || "",
        list_correction_initial: data.list_correction_initial?.toString() || "",
        list_correction_final: data.list_correction_final?.toString() || "",
        density_correction_initial: data.density_correction_initial?.toString() || "",
        density_correction_final: data.density_correction_final?.toString() || "",
        net_displacement_initial: data.net_displacement_initial?.toString() || "",
        net_displacement_final: data.net_displacement_final?.toString() || "",
        cargo_loaded_discharged: data.cargo_loaded_discharged?.toString() || "",
        remarks: data.remarks || "",
        sea_state: data.sea_state || "",
        master_name: data.master_name || "",
        surveyor_name: data.surveyor_name || "",
        status: data.status || "draft",
      });
      if (data.initial_readings) {
        setInitialReadings(data.initial_readings as unknown as DraughtReadings);
      }
      if (data.final_readings) {
        setFinalReadings(data.final_readings as unknown as DraughtReadings);
      }
      if (data.deduct_weights_initial) {
        setDeductWeightsInitial(data.deduct_weights_initial as unknown as DeductWeights);
      }
      if (data.deduct_weights_final) {
        setDeductWeightsFinal(data.deduct_weights_final as unknown as DeductWeights);
      }
    }
    setLoading(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.vessel_name.trim()) {
      toast({
        title: "Validation Error",
        description: "Vessel name is required",
        variant: "destructive",
      });
      return;
    }

    setSaving(true);

    const reportData = {
      file_order_no: formData.file_order_no || null,
      applicant: formData.applicant,
      consignment: formData.consignment,
      vessel_name: formData.vessel_name,
      voyage: formData.voyage || null,
      port: formData.port || null,
      nationality_flag: formData.nationality_flag || null,
      deadweight: formData.deadweight ? parseFloat(formData.deadweight) : null,
      port_of_registry: formData.port_of_registry || null,
      light_ship: formData.light_ship ? parseFloat(formData.light_ship) : null,
      constant: formData.constant ? parseFloat(formData.constant) : null,
      initial_date_time: formData.initial_date_time || null,
      final_date_time: formData.final_date_time || null,
      initial_readings: initialReadings as Json,
      final_readings: finalReadings as Json,
      displacement_initial: formData.displacement_initial ? parseFloat(formData.displacement_initial) : null,
      displacement_final: formData.displacement_final ? parseFloat(formData.displacement_final) : null,
      trim_correction_initial: formData.trim_correction_initial ? parseFloat(formData.trim_correction_initial) : null,
      trim_correction_final: formData.trim_correction_final ? parseFloat(formData.trim_correction_final) : null,
      list_correction_initial: formData.list_correction_initial ? parseFloat(formData.list_correction_initial) : null,
      list_correction_final: formData.list_correction_final ? parseFloat(formData.list_correction_final) : null,
      density_correction_initial: formData.density_correction_initial ? parseFloat(formData.density_correction_initial) : null,
      density_correction_final: formData.density_correction_final ? parseFloat(formData.density_correction_final) : null,
      deduct_weights_initial: deductWeightsInitial as Json,
      deduct_weights_final: deductWeightsFinal as Json,
      net_displacement_initial: formData.net_displacement_initial ? parseFloat(formData.net_displacement_initial) : null,
      net_displacement_final: formData.net_displacement_final ? parseFloat(formData.net_displacement_final) : null,
      cargo_loaded_discharged: formData.cargo_loaded_discharged ? parseFloat(formData.cargo_loaded_discharged) : null,
      remarks: formData.remarks || null,
      sea_state: formData.sea_state || null,
      master_name: formData.master_name || null,
      surveyor_name: formData.surveyor_name || null,
      status: formData.status,
    };

    let error;

    if (isEditing) {
      const result = await supabase
        .from("draught_survey_reports")
        .update(reportData)
        .eq("id", id);
      error = result.error;
    } else {
      const result = await supabase
        .from("draught_survey_reports")
        .insert([{
          ...reportData,
          created_by: user?.id as string,
        }]);
      error = result.error;
    }

    if (error) {
      toast({
        title: "Error",
        description: `Failed to ${isEditing ? "update" : "create"} report`,
        variant: "destructive",
      });
    } else {
      toast({
        title: "Success",
        description: `Report ${isEditing ? "updated" : "created"} successfully`,
      });
      navigate("/tools/draught-survey");
    }

    setSaving(false);
  };

  const updateReading = (
    type: "initial" | "final",
    field: keyof DraughtReadings,
    value: string
  ) => {
    const numValue = value === "" ? null : parseFloat(value);
    if (type === "initial") {
      setInitialReadings((prev) => ({ ...prev, [field]: numValue }));
    } else {
      setFinalReadings((prev) => ({ ...prev, [field]: numValue }));
    }
  };

  const updateDeductWeight = (
    type: "initial" | "final",
    field: keyof DeductWeights,
    value: string
  ) => {
    const numValue = value === "" ? null : parseFloat(value);
    if (type === "initial") {
      setDeductWeightsInitial((prev) => ({ ...prev, [field]: numValue }));
    } else {
      setDeductWeightsFinal((prev) => ({ ...prev, [field]: numValue }));
    }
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

  return (
    <Layout>
      <div className="min-h-screen pt-24 pb-16">
        <div className="container-custom max-w-5xl">
          <FadeIn>
            {/* Header */}
            <div className="flex items-center gap-4 mb-6">
              <Link to="/tools/draught-survey">
                <Button variant="ghost" size="sm">
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back to List
                </Button>
              </Link>
            </div>

            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
              <div>
                <h1 className="text-3xl md:text-4xl font-display font-bold mb-2 flex items-center gap-3">
                  <Ship className="w-8 h-8 text-primary" />
                  {isEditing ? "Edit Report" : "New Draught Survey Report"}
                </h1>
                <p className="text-muted-foreground">
                  {isEditing
                    ? "Update the draught survey report details"
                    : "Fill in the details to create a new report"}
                </p>
              </div>
            </div>
          </FadeIn>

          <form onSubmit={handleSubmit}>
            <Accordion
              type="multiple"
              defaultValue={["vessel-info", "survey-timing", "draught-readings"]}
              className="space-y-4"
            >
              {/* Vessel Information */}
              <AccordionItem value="vessel-info" className="glass rounded-xl border-none">
                <AccordionTrigger className="px-6 py-4 hover:no-underline">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                      <Anchor className="w-5 h-5 text-primary" />
                    </div>
                    <div className="text-left">
                      <h3 className="font-semibold">Vessel Information</h3>
                      <p className="text-sm text-muted-foreground">
                        Ship details and specifications
                      </p>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-6 pb-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="file_order_no">File/Order No</Label>
                      <Input
                        id="file_order_no"
                        value={formData.file_order_no}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, file_order_no: e.target.value }))
                        }
                        placeholder="e.g., SJM-2024-001"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="applicant">Applicant</Label>
                      <Input
                        id="applicant"
                        value={formData.applicant}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, applicant: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="consignment">Consignment</Label>
                      <Input
                        id="consignment"
                        value={formData.consignment}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, consignment: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="vessel_name">
                        Vessel Name <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        id="vessel_name"
                        value={formData.vessel_name}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, vessel_name: e.target.value }))
                        }
                        placeholder="e.g., MV Pacific Star"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="voyage">Voyage</Label>
                      <Input
                        id="voyage"
                        value={formData.voyage}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, voyage: e.target.value }))
                        }
                        placeholder="e.g., V.25"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="port">Port</Label>
                      <Input
                        id="port"
                        value={formData.port}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, port: e.target.value }))
                        }
                        placeholder="e.g., Tanjung Priok"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="nationality_flag">Nationality/Flag</Label>
                      <Input
                        id="nationality_flag"
                        value={formData.nationality_flag}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, nationality_flag: e.target.value }))
                        }
                        placeholder="e.g., Indonesia"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="deadweight">Deadweight (MT)</Label>
                      <Input
                        id="deadweight"
                        type="number"
                        step="0.01"
                        value={formData.deadweight}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, deadweight: e.target.value }))
                        }
                        placeholder="e.g., 5000.00"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="port_of_registry">Port of Registry</Label>
                      <Input
                        id="port_of_registry"
                        value={formData.port_of_registry}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, port_of_registry: e.target.value }))
                        }
                        placeholder="e.g., Jakarta"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="light_ship">Light Ship (MT)</Label>
                      <Input
                        id="light_ship"
                        type="number"
                        step="0.01"
                        value={formData.light_ship}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, light_ship: e.target.value }))
                        }
                        placeholder="e.g., 2500.00"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="constant">Constant (MT)</Label>
                      <Input
                        id="constant"
                        type="number"
                        step="0.01"
                        value={formData.constant}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, constant: e.target.value }))
                        }
                        placeholder="e.g., 150.00"
                      />
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>

              {/* Survey Timing */}
              <AccordionItem value="survey-timing" className="glass rounded-xl border-none">
                <AccordionTrigger className="px-6 py-4 hover:no-underline">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                      <Clock className="w-5 h-5 text-accent" />
                    </div>
                    <div className="text-left">
                      <h3 className="font-semibold">Survey Timing</h3>
                      <p className="text-sm text-muted-foreground">
                        Initial and final survey date/time
                      </p>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-6 pb-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="initial_date_time">Initial Date & Time</Label>
                      <Input
                        id="initial_date_time"
                        type="datetime-local"
                        value={formData.initial_date_time}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, initial_date_time: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="final_date_time">Final Date & Time</Label>
                      <Input
                        id="final_date_time"
                        type="datetime-local"
                        value={formData.final_date_time}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, final_date_time: e.target.value }))
                        }
                      />
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>

              {/* Draught Readings */}
              <AccordionItem value="draught-readings" className="glass rounded-xl border-none">
                <AccordionTrigger className="px-6 py-4 hover:no-underline">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center">
                      <Ruler className="w-5 h-5 text-blue-500" />
                    </div>
                    <div className="text-left">
                      <h3 className="font-semibold">Draught Readings</h3>
                      <p className="text-sm text-muted-foreground">
                        Initial and final draught measurements
                      </p>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-6 pb-6">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {/* Initial Readings */}
                    <div>
                      <h4 className="font-medium mb-4 text-primary">Initial Survey</h4>
                      <div className="space-y-4">
                        <div className="grid grid-cols-3 gap-2">
                          <Label className="text-xs text-center">Port</Label>
                          <Label className="text-xs text-center">Starboard</Label>
                          <Label className="text-xs text-center">Mean</Label>
                        </div>
                        {/* Forward */}
                        <div>
                          <Label className="text-sm mb-2 block">Forward</Label>
                          <div className="grid grid-cols-3 gap-2">
                            <Input
                              type="number"
                              step="0.001"
                              placeholder="0.000"
                              value={initialReadings.forward_port ?? ""}
                              onChange={(e) => updateReading("initial", "forward_port", e.target.value)}
                            />
                            <Input
                              type="number"
                              step="0.001"
                              placeholder="0.000"
                              value={initialReadings.forward_starboard ?? ""}
                              onChange={(e) => updateReading("initial", "forward_starboard", e.target.value)}
                            />
                            <Input
                              type="number"
                              step="0.001"
                              placeholder="0.000"
                              value={initialReadings.forward_mean ?? ""}
                              onChange={(e) => updateReading("initial", "forward_mean", e.target.value)}
                            />
                          </div>
                        </div>
                        {/* After */}
                        <div>
                          <Label className="text-sm mb-2 block">After</Label>
                          <div className="grid grid-cols-3 gap-2">
                            <Input
                              type="number"
                              step="0.001"
                              placeholder="0.000"
                              value={initialReadings.after_port ?? ""}
                              onChange={(e) => updateReading("initial", "after_port", e.target.value)}
                            />
                            <Input
                              type="number"
                              step="0.001"
                              placeholder="0.000"
                              value={initialReadings.after_starboard ?? ""}
                              onChange={(e) => updateReading("initial", "after_starboard", e.target.value)}
                            />
                            <Input
                              type="number"
                              step="0.001"
                              placeholder="0.000"
                              value={initialReadings.after_mean ?? ""}
                              onChange={(e) => updateReading("initial", "after_mean", e.target.value)}
                            />
                          </div>
                        </div>
                        {/* Midship */}
                        <div>
                          <Label className="text-sm mb-2 block">Midship</Label>
                          <div className="grid grid-cols-3 gap-2">
                            <Input
                              type="number"
                              step="0.001"
                              placeholder="0.000"
                              value={initialReadings.midship_port ?? ""}
                              onChange={(e) => updateReading("initial", "midship_port", e.target.value)}
                            />
                            <Input
                              type="number"
                              step="0.001"
                              placeholder="0.000"
                              value={initialReadings.midship_starboard ?? ""}
                              onChange={(e) => updateReading("initial", "midship_starboard", e.target.value)}
                            />
                            <Input
                              type="number"
                              step="0.001"
                              placeholder="0.000"
                              value={initialReadings.midship_mean ?? ""}
                              onChange={(e) => updateReading("initial", "midship_mean", e.target.value)}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Final Readings */}
                    <div>
                      <h4 className="font-medium mb-4 text-accent">Final Survey</h4>
                      <div className="space-y-4">
                        <div className="grid grid-cols-3 gap-2">
                          <Label className="text-xs text-center">Port</Label>
                          <Label className="text-xs text-center">Starboard</Label>
                          <Label className="text-xs text-center">Mean</Label>
                        </div>
                        {/* Forward */}
                        <div>
                          <Label className="text-sm mb-2 block">Forward</Label>
                          <div className="grid grid-cols-3 gap-2">
                            <Input
                              type="number"
                              step="0.001"
                              placeholder="0.000"
                              value={finalReadings.forward_port ?? ""}
                              onChange={(e) => updateReading("final", "forward_port", e.target.value)}
                            />
                            <Input
                              type="number"
                              step="0.001"
                              placeholder="0.000"
                              value={finalReadings.forward_starboard ?? ""}
                              onChange={(e) => updateReading("final", "forward_starboard", e.target.value)}
                            />
                            <Input
                              type="number"
                              step="0.001"
                              placeholder="0.000"
                              value={finalReadings.forward_mean ?? ""}
                              onChange={(e) => updateReading("final", "forward_mean", e.target.value)}
                            />
                          </div>
                        </div>
                        {/* After */}
                        <div>
                          <Label className="text-sm mb-2 block">After</Label>
                          <div className="grid grid-cols-3 gap-2">
                            <Input
                              type="number"
                              step="0.001"
                              placeholder="0.000"
                              value={finalReadings.after_port ?? ""}
                              onChange={(e) => updateReading("final", "after_port", e.target.value)}
                            />
                            <Input
                              type="number"
                              step="0.001"
                              placeholder="0.000"
                              value={finalReadings.after_starboard ?? ""}
                              onChange={(e) => updateReading("final", "after_starboard", e.target.value)}
                            />
                            <Input
                              type="number"
                              step="0.001"
                              placeholder="0.000"
                              value={finalReadings.after_mean ?? ""}
                              onChange={(e) => updateReading("final", "after_mean", e.target.value)}
                            />
                          </div>
                        </div>
                        {/* Midship */}
                        <div>
                          <Label className="text-sm mb-2 block">Midship</Label>
                          <div className="grid grid-cols-3 gap-2">
                            <Input
                              type="number"
                              step="0.001"
                              placeholder="0.000"
                              value={finalReadings.midship_port ?? ""}
                              onChange={(e) => updateReading("final", "midship_port", e.target.value)}
                            />
                            <Input
                              type="number"
                              step="0.001"
                              placeholder="0.000"
                              value={finalReadings.midship_starboard ?? ""}
                              onChange={(e) => updateReading("final", "midship_starboard", e.target.value)}
                            />
                            <Input
                              type="number"
                              step="0.001"
                              placeholder="0.000"
                              value={finalReadings.midship_mean ?? ""}
                              onChange={(e) => updateReading("final", "midship_mean", e.target.value)}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>

              {/* Displacement & Corrections */}
              <AccordionItem value="displacement" className="glass rounded-xl border-none">
                <AccordionTrigger className="px-6 py-4 hover:no-underline">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-green-500/10 flex items-center justify-center">
                      <Scale className="w-5 h-5 text-green-500" />
                    </div>
                    <div className="text-left">
                      <h3 className="font-semibold">Displacement & Corrections</h3>
                      <p className="text-sm text-muted-foreground">
                        Displacement calculations and corrections
                      </p>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-6 pb-6">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {/* Initial */}
                    <div>
                      <h4 className="font-medium mb-4 text-primary">Initial</h4>
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <Label>Displacement (MT)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={formData.displacement_initial}
                            onChange={(e) =>
                              setFormData((prev) => ({ ...prev, displacement_initial: e.target.value }))
                            }
                            placeholder="0.00"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Trim Correction</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={formData.trim_correction_initial}
                            onChange={(e) =>
                              setFormData((prev) => ({ ...prev, trim_correction_initial: e.target.value }))
                            }
                            placeholder="0.00"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>List Correction</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={formData.list_correction_initial}
                            onChange={(e) =>
                              setFormData((prev) => ({ ...prev, list_correction_initial: e.target.value }))
                            }
                            placeholder="0.00"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Density Correction</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={formData.density_correction_initial}
                            onChange={(e) =>
                              setFormData((prev) => ({ ...prev, density_correction_initial: e.target.value }))
                            }
                            placeholder="0.00"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Final */}
                    <div>
                      <h4 className="font-medium mb-4 text-accent">Final</h4>
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <Label>Displacement (MT)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={formData.displacement_final}
                            onChange={(e) =>
                              setFormData((prev) => ({ ...prev, displacement_final: e.target.value }))
                            }
                            placeholder="0.00"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Trim Correction</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={formData.trim_correction_final}
                            onChange={(e) =>
                              setFormData((prev) => ({ ...prev, trim_correction_final: e.target.value }))
                            }
                            placeholder="0.00"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>List Correction</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={formData.list_correction_final}
                            onChange={(e) =>
                              setFormData((prev) => ({ ...prev, list_correction_final: e.target.value }))
                            }
                            placeholder="0.00"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Density Correction</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={formData.density_correction_final}
                            onChange={(e) =>
                              setFormData((prev) => ({ ...prev, density_correction_final: e.target.value }))
                            }
                            placeholder="0.00"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>

              {/* Deduct Weights */}
              <AccordionItem value="deduct-weights" className="glass rounded-xl border-none">
                <AccordionTrigger className="px-6 py-4 hover:no-underline">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-purple-500/10 flex items-center justify-center">
                      <Droplets className="w-5 h-5 text-purple-500" />
                    </div>
                    <div className="text-left">
                      <h3 className="font-semibold">Deduct Weights</h3>
                      <p className="text-sm text-muted-foreground">
                        Ballast, fuel, water, and other deductions
                      </p>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-6 pb-6">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {/* Initial */}
                    <div>
                      <h4 className="font-medium mb-4 text-primary">Initial</h4>
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <Label>Ballast (MT)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={deductWeightsInitial.ballast ?? ""}
                            onChange={(e) => updateDeductWeight("initial", "ballast", e.target.value)}
                            placeholder="0.00"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Fresh Water (MT)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={deductWeightsInitial.fresh_water ?? ""}
                            onChange={(e) => updateDeductWeight("initial", "fresh_water", e.target.value)}
                            placeholder="0.00"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Fuel Oil/MFO (MT)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={deductWeightsInitial.fuel_oil ?? ""}
                            onChange={(e) => updateDeductWeight("initial", "fuel_oil", e.target.value)}
                            placeholder="0.00"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Diesel Oil/MDO (MT)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={deductWeightsInitial.diesel_oil ?? ""}
                            onChange={(e) => updateDeductWeight("initial", "diesel_oil", e.target.value)}
                            placeholder="0.00"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Lubricating Oil (MT)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={deductWeightsInitial.lub_oil ?? ""}
                            onChange={(e) => updateDeductWeight("initial", "lub_oil", e.target.value)}
                            placeholder="0.00"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Other (MT)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={deductWeightsInitial.other ?? ""}
                            onChange={(e) => updateDeductWeight("initial", "other", e.target.value)}
                            placeholder="0.00"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Final */}
                    <div>
                      <h4 className="font-medium mb-4 text-accent">Final</h4>
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <Label>Ballast (MT)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={deductWeightsFinal.ballast ?? ""}
                            onChange={(e) => updateDeductWeight("final", "ballast", e.target.value)}
                            placeholder="0.00"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Fresh Water (MT)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={deductWeightsFinal.fresh_water ?? ""}
                            onChange={(e) => updateDeductWeight("final", "fresh_water", e.target.value)}
                            placeholder="0.00"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Fuel Oil/MFO (MT)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={deductWeightsFinal.fuel_oil ?? ""}
                            onChange={(e) => updateDeductWeight("final", "fuel_oil", e.target.value)}
                            placeholder="0.00"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Diesel Oil/MDO (MT)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={deductWeightsFinal.diesel_oil ?? ""}
                            onChange={(e) => updateDeductWeight("final", "diesel_oil", e.target.value)}
                            placeholder="0.00"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Lubricating Oil (MT)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={deductWeightsFinal.lub_oil ?? ""}
                            onChange={(e) => updateDeductWeight("final", "lub_oil", e.target.value)}
                            placeholder="0.00"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Other (MT)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={deductWeightsFinal.other ?? ""}
                            onChange={(e) => updateDeductWeight("final", "other", e.target.value)}
                            placeholder="0.00"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>

              {/* Results & Signatures */}
              <AccordionItem value="results" className="glass rounded-xl border-none">
                <AccordionTrigger className="px-6 py-4 hover:no-underline">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-amber-500/10 flex items-center justify-center">
                      <FileText className="w-5 h-5 text-amber-500" />
                    </div>
                    <div className="text-left">
                      <h3 className="font-semibold">Results & Signatures</h3>
                      <p className="text-sm text-muted-foreground">
                        Final results, remarks, and signatures
                      </p>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-6 pb-6">
                  <div className="space-y-6">
                    {/* Net Displacement & Cargo */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label>Net Displacement Initial (MT)</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={formData.net_displacement_initial}
                          onChange={(e) =>
                            setFormData((prev) => ({ ...prev, net_displacement_initial: e.target.value }))
                          }
                          placeholder="0.00"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Net Displacement Final (MT)</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={formData.net_displacement_final}
                          onChange={(e) =>
                            setFormData((prev) => ({ ...prev, net_displacement_final: e.target.value }))
                          }
                          placeholder="0.00"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Cargo Loaded/Discharged (MT)</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={formData.cargo_loaded_discharged}
                          onChange={(e) =>
                            setFormData((prev) => ({ ...prev, cargo_loaded_discharged: e.target.value }))
                          }
                          placeholder="0.00"
                        />
                      </div>
                    </div>

                    {/* Remarks & Sea State */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Sea State</Label>
                        <Input
                          value={formData.sea_state}
                          onChange={(e) =>
                            setFormData((prev) => ({ ...prev, sea_state: e.target.value }))
                          }
                          placeholder="e.g., Calm, Moderate"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Status</Label>
                        <Select
                          value={formData.status}
                          onValueChange={(value: "draft" | "completed") =>
                            setFormData((prev) => ({ ...prev, status: value }))
                          }
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="draft">Draft</SelectItem>
                            <SelectItem value="completed">Completed</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label>Remarks</Label>
                      <Textarea
                        value={formData.remarks}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, remarks: e.target.value }))
                        }
                        placeholder="Additional notes or remarks..."
                        rows={3}
                      />
                    </div>

                    {/* Signatures */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Master/Chief Officer Name</Label>
                        <Input
                          value={formData.master_name}
                          onChange={(e) =>
                            setFormData((prev) => ({ ...prev, master_name: e.target.value }))
                          }
                          placeholder="Name of Master or Chief Officer"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Surveyor Name</Label>
                        <Input
                          value={formData.surveyor_name}
                          onChange={(e) =>
                            setFormData((prev) => ({ ...prev, surveyor_name: e.target.value }))
                          }
                          placeholder="Name of Surveyor"
                        />
                      </div>
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>
            </Accordion>

            {/* Submit Button */}
            <div className="flex justify-end gap-4 mt-8">
              <Button type="button" variant="outline" asChild>
                <Link to="/tools/draught-survey">Cancel</Link>
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4 mr-2" />
                    {isEditing ? "Update Report" : "Create Report"}
                  </>
                )}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </Layout>
  );
}
