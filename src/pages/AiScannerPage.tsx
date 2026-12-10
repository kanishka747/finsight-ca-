import React, { useMemo, useRef, useState, useEffect } from 'react';
import {
  ScanLine,
  UploadCloud,
  AlertTriangle,
  CheckCircle2,
  Save,
  Info,
  Loader2,
  ShieldAlert,
  ZoomIn,
  ZoomOut,
  Calculator,
  Zap,
  Bot,
  Camera,
  Copy,
  FileSpreadsheet,
  Download,
  RefreshCw,
  ShieldCheck,
  Layers,
  Eye,
  EyeOff,
  RotateCw,
  Sparkles,
  Building2,
  UserCheck,
  Check,
  ArrowRight,
  HelpCircle,
  FileText,
  FolderDown,
  FileDown,
  Package,
  UserPlus,
} from 'lucide-react';
import { formatINR, usePractice } from '../context/PracticeContext';
import {
  ClientType,
  DocumentCategory,
  ExtractedDocumentPayload,
  FinancialYear,
  InvoiceLineItem,
  BankStatementTransaction,
  CaVerificationStamp,
} from '../types';
import {
  validateGSTIN,
  validatePAN,
  reconcileGstArithmetic,
  checkBlockedItcSection17_5,
  simulateGstr2bMatch,
  generateUdin,
  generateTallyXml,
  generateBatchTallyXml,
  generatePurchaseRegisterCsv,
  generateBatchPurchaseRegisterCsv,
  PRESET_SCENARIOS,
  parseLocalDocument,
  PresetScenario,
  INDIAN_STATE_CODES,
} from '../utils/caOcrEngine';

interface DemoTestFile {
  name: string;
  fileName: string;
  size: string;
  format: string;
  path: string;
  badge: string;
  desc: string;
  scenarioId?: string;
}

const DEMO_TEST_FILES: DemoTestFile[] = [
  {
    name: 'B2B Tax Invoice (Rajasthan 08)',
    fileName: 'Sample_1_B2B_Tax_Invoice_Jaipur_Steel.png',
    size: '141 KB',
    format: 'Image PNG',
    path: '/demo-documents/Sample_1_B2B_Tax_Invoice_Jaipur_Steel.png',
    badge: 'Intra-State · CGST+SGST 18%',
    desc: 'Jaipur Precision Steels -> ABC Pvt Ltd (HSN 7208 & 7209, Total ₹2,18,300)',
    scenarioId: 'tax-invoice-rajasthan',
  },
  {
    name: 'Inter-State Tech Cloud Invoice',
    fileName: 'Sample_2_Interstate_Cloud_Tech_Invoice.png',
    size: '103 KB',
    format: 'Image PNG',
    path: '/demo-documents/Sample_2_Interstate_Cloud_Tech_Invoice.png',
    badge: 'Maharashtra -> Rajasthan · IGST 18%',
    desc: 'Mumbai Cloud Infra Tech -> ABC Pvt Ltd (SAC 998315, Total ₹1,41,600)',
    scenarioId: 'tax-invoice-mumbai-interstate',
  },
  {
    name: 'HDFC Current A/C Statement',
    fileName: 'Sample_3_HDFC_Bank_Current_Account_Oct2026.csv',
    size: '790 B',
    format: 'Banking CSV',
    path: '/demo-documents/Sample_3_HDFC_Bank_Current_Account_Oct2026.csv',
    badge: '7 Commercial Entries',
    desc: 'Automated ledger categorization (Electricity, GST Challan, Vendor, Debtor)',
    scenarioId: 'bank-statement-hdfc',
  },
  {
    name: 'Form GST REG-06 Certificate',
    fileName: 'Sample_4_GST_REG06_Registration_Certificate.txt',
    size: '1.1 KB',
    format: 'Statutory Text',
    path: '/demo-documents/Sample_4_GST_REG06_Registration_Certificate.txt',
    badge: 'Govt Registration Form',
    desc: 'Official GST Certificate for Greenfield Industries with Luhn checksum',
    scenarioId: 'gst-certificate-reg06',
  },
  {
    name: 'Form 16A TDS Certificate (194J)',
    fileName: 'Sample_5_Form16A_TDS_Certificate.txt',
    size: '1.6 KB',
    format: 'TRACES Text',
    path: '/demo-documents/Sample_5_Form16A_TDS_Certificate.txt',
    badge: 'Sec 194J Retainer',
    desc: 'Withholding Tax Certificate on Professional Services with BSR Challan deposit',
    scenarioId: 'tds-certificate-16a',
  },
  {
    name: 'Audit Warning Discrepancy Test',
    fileName: 'Sample_6_Audit_Warning_Tax_Invoice.png',
    size: '53 KB',
    format: 'Audit Test PNG',
    path: '/demo-documents/Sample_6_Audit_Warning_Tax_Invoice.png',
    badge: 'Variance ₹32,000 Alert',
    desc: 'Deliberate arithmetic mismatch to test FinSight compliance detection radar',
    scenarioId: 'tax-invoice-rajasthan',
  },
];

interface BatchQueueItem {
  id: string;
  fileName: string;
  fileSize: string;
  imageDataUrl: string | null;
  status: 'queued' | 'scanning' | 'done' | 'error';
  payload?: ExtractedDocumentPayload;
  gstinValid?: boolean;
  arithmeticBalanced?: boolean;
  error?: string;
}

type ActiveTab = 'fields' | 'lineItems' | 'compliance' | 'tallyExport' | 'caSignOff';

export const AiScannerPage: React.FC = () => {
  const {
    firebaseUser,
    localMode,
    clients,
    selectedFY,
    settings,
    currentUser,
    employees,
    addClientAsync,
    addDocument,
    addFinancialRecord,
    addStaffTask,
    runDocumentToActionPipeline,
    openCopilotWithPrompt,
    addToast,
  } = usePractice();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraCaptureInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // General State
  const [clientId, setClientId] = useState(clients[0]?.id || '');
  const [fy, setFy] = useState<FinancialYear>(selectedFY);
  const [activeTab, setActiveTab] = useState<ActiveTab>('fields');
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>('tax-invoice-rajasthan');
  const [creatingClientFromScan, setCreatingClientFromScan] = useState(false);

  useEffect(() => {
    if (!clientId || !clients.some((c) => c.id === clientId)) {
      setClientId(clients[0]?.id || '');
    }
  }, [clients, clientId]);
  const [showDemoTray, setShowDemoTray] = useState<boolean>(true);

  // Scanner State
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploadedFileSize, setUploadedFileSize] = useState<string>('480 KB');
  const [uploadedImageDataUrl, setUploadedImageDataUrl] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgressStage, setScanProgressStage] = useState<string>('');
  const [apiError, setApiError] = useState<string | null>(null);

  // Inspector Viewer State
  const [zoom, setZoom] = useState<number>(100);
  const [rotation, setRotation] = useState<number>(0);
  const [showHotspots, setShowHotspots] = useState<boolean>(true);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Camera Modal State
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Task Assign Modal State
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [assignedEmployeeId, setAssignedEmployeeId] = useState(employees[0]?.id || '');
  useEffect(() => {
    if (!assignedEmployeeId && employees[0]?.id) {
      setAssignedEmployeeId(employees[0].id);
    }
  }, [employees, assignedEmployeeId]);
  const [taskPriority, setTaskPriority] = useState<'Medium' | 'High' | 'Urgent'>('High');
  const [taskDueDate, setTaskDueDate] = useState(() =>
    new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  );
  const [batchQueue, setBatchQueue] = useState<BatchQueueItem[]>([]);
  const [isBatchScanning, setIsBatchScanning] = useState(false);

  // Loaded Document State
  const [currentScenario, setCurrentScenario] = useState<PresetScenario>(PRESET_SCENARIOS[0]);
  const [extractedData, setExtractedData] = useState<ExtractedDocumentPayload>(PRESET_SCENARIOS[0].payload);
  const [caStamp, setCaStamp] = useState<CaVerificationStamp | null>(null);
  const [isCaApproved, setIsCaApproved] = useState(false);

  // Load default preset on mount
  useEffect(() => {
    loadScenario('tax-invoice-rajasthan');
  }, []);

  const loadScenario = (scenarioId: string) => {
    const sc = PRESET_SCENARIOS.find((s) => s.id === scenarioId) || PRESET_SCENARIOS[0];
    setSelectedScenarioId(sc.id);
    setCurrentScenario(sc);
    setUploadedFileName(sc.fileName);
    setUploadedFileSize(sc.fileSize);
    setUploadedImageDataUrl(null);
    setExtractedData(JSON.parse(JSON.stringify(sc.payload)));
    setCaStamp(null);
    setIsCaApproved(false);
    setApiError(null);
    setActiveTab('fields');
  };

  const handleLoadDemoFile = async (demo: DemoTestFile) => {
    setIsScanning(true);
    setUploadedFileName(demo.fileName);
    setUploadedFileSize(demo.size);
    setApiError(null);
    setCaStamp(null);
    setIsCaApproved(false);

    try {
      setScanProgressStage(`Loading ${demo.fileName} into FinSight Dual-Engine OCR...`);
      const response = await fetch(demo.path);
      if (!response.ok) throw new Error('Failed to load demo document.');
      const blob = await response.blob();
      const file = new File([blob], demo.fileName, { type: blob.type || 'application/octet-stream' });

      if (demo.fileName.endsWith('.png') || demo.fileName.endsWith('.jpg')) {
        setUploadedImageDataUrl(demo.path);
      } else {
        setUploadedImageDataUrl(null);
      }

      await handleUserFileSelected(file);
    } catch {
      if (demo.scenarioId) {
        loadScenario(demo.scenarioId);
      }
    } finally {
      setIsScanning(false);
      setScanProgressStage('');
    }
  };

  const handleCopy = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
    addToast('Copied to Clipboard', text);
  };

  // Live GST Validation
  const gstValidation = useMemo(() => {
    return validateGSTIN(extractedData.gstin || '');
  }, [extractedData.gstin]);

  // Live PAN Validation
  const panValidation = useMemo(() => {
    return validatePAN(extractedData.pan || '');
  }, [extractedData.pan]);

  // Live Tax Reconciliation
  const taxRecon = useMemo(() => {
    return reconcileGstArithmetic(
      extractedData.taxableValue || 0,
      extractedData.cgst || 0,
      extractedData.sgst || 0,
      extractedData.igst || 0,
      extractedData.totalAmount || 0,
      extractedData.supplierStateCode || '08',
      extractedData.buyerStateCode || '08'
    );
  }, [
    extractedData.taxableValue,
    extractedData.cgst,
    extractedData.sgst,
    extractedData.igst,
    extractedData.totalAmount,
    extractedData.supplierStateCode,
    extractedData.buyerStateCode,
  ]);

  // Ineligible / Blocked ITC check
  const blockedItcCheck = useMemo(() => {
    const lines = extractedData.lineItems?.map((li) => li.description) || extractedData.verbatimLineItems;
    return checkBlockedItcSection17_5(lines);
  }, [extractedData.lineItems, extractedData.verbatimLineItems]);

  // GSTR-2B 3-Way Reconciliation
  const gstr2bCheck = useMemo(() => {
    return simulateGstr2bMatch(extractedData.invoiceOrRefNo, extractedData.totalAmount || 0);
  }, [extractedData.invoiceOrRefNo, extractedData.totalAmount]);

  // Shared helper: extract any single file via backend Gemini/Tesseract OCR
  const extractPayloadFromFile = async (
    file: File
  ): Promise<{ payload: ExtractedDocumentPayload; imageDataUrl: string | null }> => {
    const isImage = file.type.startsWith('image/');
    let imageDataUrl: string | null = null;
    if (isImage) {
      imageDataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(String(e.target?.result || ''));
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      });
    }

    const isText =
      file.name.toLowerCase().endsWith('.csv') ||
      file.name.toLowerCase().endsWith('.txt') ||
      file.type.startsWith('text/');

    if (isText) {
      const text = await file.text();
      return { payload: parseLocalDocument(file.name, text), imageDataUrl: null };
    }

    const base64Data =
      imageDataUrl && imageDataUrl.includes(',')
        ? imageDataUrl.split(',')[1]
        : await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const res = String(reader.result || '');
            resolve(res.includes(',') ? res.split(',')[1] : res);
          };
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });

    const res = await fetch('/api/copilot/extract-document', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: file.name,
        mimeType: file.type || 'application/pdf',
        base64Data,
      }),
    });

    if (res.ok) {
      const json = await res.json();
      if (json.extracted) {
        const ext = json.extracted as ExtractedDocumentPayload;
        const gstinStr = (ext.gstin || '').trim();
        return {
          imageDataUrl,
          payload: {
            ...ext,
            supplierStateCode:
              ext.supplierStateCode ||
              (/^\d{2}/.test(gstinStr) ? gstinStr.slice(0, 2) : '08'),
            buyerStateCode:
              ext.buyerStateCode ||
              (ext.igst && ext.igst > 0
                ? '08'
                : /^\d{2}/.test(gstinStr)
                  ? gstinStr.slice(0, 2)
                  : '08'),
          },
        };
      }
    }

    return { payload: parseLocalDocument(file.name, ''), imageDataUrl };
  };

  // Multi-file Batch OCR Processor
  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    if (fileList.length === 1) {
      await handleUserFileSelected(fileList[0]);
      return;
    }

    const files = Array.from(fileList);
    const initialQueue: BatchQueueItem[] = files.map((f, i) => {
      const sizeKB = Math.max(12, Math.round(f.size / 1024));
      return {
        id: `batch-${Date.now()}-${i}`,
        fileName: f.name,
        fileSize: sizeKB >= 1024 ? `${(sizeKB / 1024).toFixed(1)} MB` : `${sizeKB} KB`,
        imageDataUrl: null,
        status: 'queued',
      };
    });

    setBatchQueue(initialQueue);
    setIsBatchScanning(true);

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const itemId = initialQueue[i].id;
      setBatchQueue((prev) =>
        prev.map((q) => (q.id === itemId ? { ...q, status: 'scanning' } : q))
      );

      try {
        const { payload, imageDataUrl } = await extractPayloadFromFile(f);
        const gstinCheck = validateGSTIN(payload.gstin || '');
        const arithCheck = reconcileGstArithmetic(
          payload.taxableValue || 0,
          payload.cgst || 0,
          payload.sgst || 0,
          payload.igst || 0,
          payload.totalAmount || 0,
          payload.supplierStateCode || '08',
          payload.buyerStateCode || '08'
        );

        setBatchQueue((prev) =>
          prev.map((q) =>
            q.id === itemId
              ? {
                ...q,
                status: 'done',
                payload,
                imageDataUrl,
                gstinValid: !payload.gstin || gstinCheck.isValid,
                arithmeticBalanced: arithCheck.isBalanced,
              }
              : q
          )
        );

        if (i === 0) {
          setUploadedFileName(f.name);
          setUploadedFileSize(initialQueue[i].fileSize);
          setUploadedImageDataUrl(imageDataUrl);
          setExtractedData(payload);
        }
      } catch (err) {
        setBatchQueue((prev) =>
          prev.map((q) =>
            q.id === itemId
              ? {
                ...q,
                status: 'error',
                error: err instanceof Error ? err.message : 'OCR error',
              }
              : q
          )
        );
      }
    }

    setIsBatchScanning(false);
    addToast(
      'Batch OCR Complete',
      `Processed ${files.length} document(s). Review register below and save or export.`
    );
  };

  const handleSaveBatchToClient = () => {
    if (!clientId || !clients.some((c) => c.id === clientId)) {
      addToast('Client required', 'Please select or onboard a client before saving batch records.', 'warning');
      return;
    }
    const readyItems = batchQueue.filter((q) => q.status === 'done' && q.payload);
    if (readyItems.length === 0) return;

    const currentMonthLabel = new Date().toLocaleDateString('en-US', {
      month: 'short',
      year: 'numeric',
    });

    readyItems.forEach((item) => {
      const p = item.payload!;
      const taxable = p.taxableValue || 0;
      const cgst = p.cgst || 0;
      const sgst = p.sgst || 0;
      const igst = p.igst || 0;
      const total = p.totalAmount || 0;

      addDocument({
        name: item.fileName,
        fileType: item.fileName.toLowerCase().endsWith('.png')
          ? 'PNG'
          : item.fileName.toLowerCase().endsWith('.jpg') || item.fileName.toLowerCase().endsWith('.jpeg')
            ? 'JPG'
            : item.fileName.toLowerCase().endsWith('.csv')
              ? 'CSV'
              : 'PDF',
        fileSize: item.fileSize,
        clientId,
        category: p.detectedCategory,
        financialYear: fy,
        uploadedBy: currentUser.name,
        uploadedByRole: 'Staff',
        status: item.arithmeticBalanced && item.gstinValid ? 'Verified' : 'Pending Review',
        previewSummary: p.executiveBriefing || `Batch OCR extracted voucher (${item.fileName}).`,
        extractedMetrics: {
          taxableValue: taxable || undefined,
          gstAmount: cgst + sgst + igst || undefined,
          totalAmount: total || undefined,
          period: p.period || currentMonthLabel,
        },
      });

      if ((p.detectedCategory === 'Purchase Invoices' || p.detectedCategory === 'Sales Invoices') && taxable > 0) {
        const isSales = p.detectedCategory === 'Sales Invoices';
        addFinancialRecord({
          clientId,
          financialYear: fy,
          month: (p.period || currentMonthLabel).trim().slice(0, 40) || currentMonthLabel,
          sourceType: 'Document-Extracted (Provisional)',
          revenue: isSales ? taxable : 0,
          expenses: isSales ? 0 : taxable,
          taxableValue: taxable,
          cgst,
          sgst,
          igst,
          invoiceCount: 1,
        });
      }
    });

    addToast(
      'Batch Saved to Vault & Ledger',
      `${readyItems.length} invoice(s) saved to Documents & Financial Overview.`
    );
  };

  const handleDownloadBatchCsv = () => {
    const readyItems = batchQueue.filter((q) => q.status === 'done' && q.payload);
    if (readyItems.length === 0) return;
    const csv = generateBatchPurchaseRegisterCsv(
      readyItems.map((item) => {
        const p = item.payload!;
        const match = simulateGstr2bMatch(p.invoiceOrRefNo, p.totalAmount || 0);
        return {
          invoiceNo: p.invoiceOrRefNo || item.fileName,
          invoiceDate: p.documentDate || new Date().toISOString().slice(0, 10),
          supplierName: p.partyName || 'Unknown Party',
          supplierGstin: p.gstin || '',
          placeOfSupply: p.placeOfSupply || '08-Rajasthan',
          taxableValue: p.taxableValue || 0,
          cgst: p.cgst || 0,
          sgst: p.sgst || 0,
          igst: p.igst || 0,
          totalAmount: p.totalAmount || 0,
          gstr2bStatus: match.status,
        };
      })
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Batch_Invoice_Register_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addToast('Batch CSV Exported', `${readyItems.length} rows exported for Excel / GSTR-2B.`);
  };

  const handleDownloadBatchTallyXml = () => {
    const readyItems = batchQueue.filter((q) => q.status === 'done' && q.payload);
    if (readyItems.length === 0) return;
    const activeClientName = clients.find((c) => c.id === clientId)?.name || 'FinSight Client';
    const xml = generateBatchTallyXml(
      activeClientName,
      readyItems.map((item) => {
        const p = item.payload!;
        return {
          invoiceNo: p.invoiceOrRefNo || item.fileName,
          invoiceDate: p.documentDate || new Date().toISOString().slice(0, 10),
          supplierName: p.partyName || 'Sundry Creditor',
          supplierGstin: p.gstin,
          customerName: activeClientName,
          taxableValue: p.taxableValue || 0,
          cgst: p.cgst || 0,
          sgst: p.sgst || 0,
          igst: p.igst || 0,
          totalAmount: p.totalAmount || 0,
          voucherType: p.detectedCategory === 'Sales Invoices' ? 'Sales' : 'Purchase',
        };
      })
    );
    const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Tally_Batch_Vouchers_${new Date().toISOString().slice(0, 10)}.xml`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addToast('Batch Tally XML Ready', `${readyItems.length} voucher(s) packaged for Tally Prime import.`);
  };

  // User File Processing
  const handleUserFileSelected = async (file: File | null) => {
    if (!file) return;
    setUploadedFileName(file.name);
    const sizeKB = Math.max(12, Math.round(file.size / 1024));
    setUploadedFileSize(sizeKB >= 1024 ? `${(sizeKB / 1024).toFixed(1)} MB` : `${sizeKB} KB`);
    setApiError(null);
    setIsScanning(true);
    setCaStamp(null);
    setIsCaApproved(false);

    try {
      setScanProgressStage('Stage 1/3: Reading file & preparing Optical Character Recognition...');
      const { payload: payloadData, imageDataUrl } = await extractPayloadFromFile(file);
      setUploadedImageDataUrl(imageDataUrl);

      setScanProgressStage('Stage 2/3: Running GSTIN Luhn Checksum & Statutory State Audit...');
      await new Promise((r) => setTimeout(r, 250));

      setScanProgressStage('Stage 3/3: Reconciling 3-Way GSTR-2B & ITC Eligibility...');
      await new Promise((r) => setTimeout(r, 200));

      setExtractedData(payloadData);
      addToast('OCR Complete', `${file.name} successfully extracted and verified with Indian CA rules.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Extraction error';
      setApiError(msg);
      setExtractedData(parseLocalDocument(file.name, ''));
    } finally {
      setIsScanning(false);
      setScanProgressStage('');
    }
  };

  // Webcam Capture Handlers
  const startCamera = async () => {
    setCameraModalOpen(true);
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      setCameraStream(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      setCameraError('Camera access denied or device has no camera. Upload a photo file instead.');
    }
  };

  const stopCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
      setCameraStream(null);
    }
    setCameraModalOpen(false);
  };

  const capturePhoto = async () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    const base64Data = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const fileName = `Camera_Voucher_Scan_${stamp}.jpg`;

    stopCamera();
    setUploadedImageDataUrl(dataUrl);
    setUploadedFileName(fileName);
    setUploadedFileSize(`${Math.max(40, Math.round((base64Data.length * 3) / 4 / 1024))} KB`);
    setIsScanning(true);
    setScanProgressStage('Extracting real-time OCR & GST figures from camera capture...');

    try {
      const res = await fetch('/api/copilot/extract-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: fileName,
          mimeType: 'image/jpeg',
          base64Data,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.extracted) {
          setExtractedData(json.extracted);
          addToast('Camera Voucher Scanned', 'Real document figures extracted and ready for CA review.');
          return;
        }
      }
      setExtractedData(parseLocalDocument(fileName, ''));
    } catch {
      setExtractedData(parseLocalDocument(fileName, ''));
    } finally {
      setIsScanning(false);
      setScanProgressStage('');
    }
  };

  // CA Digital Sign-Off with UDIN
  const handleCaSignOff = () => {
    if (isCaApproved) {
      setIsCaApproved(false);
      setCaStamp(null);
      addToast('Sign-Off Revoked', 'Document returned to Provisional Status.');
      return;
    }

    const udin = generateUdin(settings.icaiRegNo || '428190');
    const stamp: CaVerificationStamp = {
      caName: currentUser.name,
      membershipNo: settings.icaiRegNo || 'M.No. 428190',
      udin,
      certifiedDate: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      firmName: settings.firmName || 'A Y & COMPANY — Chartered Accountants',
    };

    setCaStamp(stamp);
    setIsCaApproved(true);
    setExtractedData((prev) => ({
      ...prev,
      caStamp: stamp,
    }));

    addToast('Document CA-Certified with UDIN', `Official UDIN ${udin} generated & stamped.`);
  };

  // Save to Client Records
  const handleSaveToClient = () => {
    if (!clientId || !clients.some((c) => c.id === clientId)) {
      addToast('Client required', 'Onboard a client first (or click Add Client from Scan) before saving records.', 'warning');
      return;
    }

    const total = extractedData.totalAmount || 0;
    const taxable = extractedData.taxableValue || 0;
    const cgst = extractedData.cgst || 0;
    const sgst = extractedData.sgst || 0;
    const igst = extractedData.igst || 0;

    addDocument({
      name: uploadedFileName || currentScenario.fileName,
      fileType: (uploadedFileName || currentScenario.fileName).toLowerCase().endsWith('.png')
        ? 'PNG'
        : (uploadedFileName || currentScenario.fileName).toLowerCase().endsWith('.jpg') ||
          (uploadedFileName || currentScenario.fileName).toLowerCase().endsWith('.jpeg')
          ? 'JPG'
          : (uploadedFileName || currentScenario.fileName).toLowerCase().endsWith('.csv')
            ? 'CSV'
            : 'PDF',
      fileSize: uploadedFileSize,
      clientId,
      category: extractedData.detectedCategory,
      financialYear: fy,
      uploadedBy: currentUser.name,
      uploadedByRole: 'Staff',
      status: isCaApproved ? 'Verified' : 'Pending Review',
      previewSummary:
        extractedData.executiveBriefing ||
        `${isCaApproved ? 'CA-Approved' : 'Provisional OCR'} entry from FinSight Scanner.`,
      extractedMetrics: {
        taxableValue: taxable || undefined,
        gstAmount: cgst + sgst + igst || undefined,
        totalAmount: total || undefined,
        period: extractedData.period || 'Nov 2026',
      },
    });

    if ((extractedData.detectedCategory === 'Purchase Invoices' || extractedData.detectedCategory === 'Sales Invoices') && taxable > 0) {
      const isSales = extractedData.detectedCategory === 'Sales Invoices';
      const periodLabel = (extractedData.period || 'Nov 2026').trim().slice(0, 40) || 'Nov 2026';
      addFinancialRecord({
        clientId,
        financialYear: fy,
        month: periodLabel,
        sourceType: isCaApproved ? 'Finalized Accounting Record' : 'Document-Extracted (Provisional)',
        revenue: isSales ? taxable : 0,
        expenses: isSales ? 0 : taxable,
        taxableValue: taxable,
        cgst,
        sgst,
        igst,
        invoiceCount: 1,
      });
    }

    addToast(
      'Saved to Client Vault',
      isCaApproved
        ? 'Stored as Verified Document with UDIN certification.'
        : 'Saved as Provisional OCR Record pending senior CA review.'
    );
  };

  // Create Client directly from scanned party
  const handleAddClientFromScan = async () => {
    if (!firebaseUser && !localMode) {
      addToast('Sign in required', 'Sign in with Google or open Local Workspace to save clients.', 'warning');
      return;
    }
    const cleanField = (v?: string) => {
      const s = (v || '').trim();
      return !s || /^(not found in document|not found|n\/a|na|none|unknown|null|undefined|-|—)$/i.test(s)
        ? ''
        : s;
    };
    const party = cleanField(extractedData.partyName).slice(0, 160);
    const panClean = cleanField(extractedData.pan).slice(0, 20).toUpperCase();
    const gstinClean = cleanField(extractedData.gstin).slice(0, 30).toUpperCase();
    if (!party) return;

    setCreatingClientFromScan(true);
    try {
      const existing = clients.find(
        (c) =>
          c.name.toLowerCase() === party.toLowerCase() ||
          (panClean && c.pan && c.pan.toUpperCase() === panClean) ||
          (gstinClean && c.gstin && c.gstin.toUpperCase() === gstinClean)
      );
      if (existing) {
        setClientId(existing.id);
        addToast('Existing Client Linked', `Selected ${existing.name} (${existing.clientCode}).`);
        return;
      }
      const inferredType: ClientType =
        extractedData.inferredEntityType ||
        (party.toLowerCase().includes('llp')
          ? 'LLP'
          : party.toLowerCase().includes('partner')
            ? 'Partnership'
            : party.toLowerCase().includes('proprietor')
              ? 'Proprietorship'
              : 'Private Limited');
      const created = await addClientAsync({
        name: party,
        type: inferredType,
        dobOrIncDate: '',
        email: cleanField(extractedData.email).slice(0, 200),
        phone: cleanField(extractedData.phone).slice(0, 40),
        address: cleanField(extractedData.address).slice(0, 300),
        city: cleanField(extractedData.city).slice(0, 80),
        state: cleanField(extractedData.state).slice(0, 80),
        pinCode: cleanField(extractedData.pinCode).slice(0, 20),
        pan: panClean,
        ...(gstinClean ? { gstin: gstinClean } : {}),
        financialYear: fy,
        services: [],
        assignedEmployeeId: currentUser.id,
        onboardingDate: new Date().toISOString().slice(0, 10),
        notes: `Created directly from AI Scanner (${uploadedFileName || currentScenario.fileName}).`,
        status: 'Active',
        requiredCategories: [],
      });
      setClientId(created.id);
      addToast('Client Onboarded', `${created.name} (${created.clientCode}) saved to Firestore.`);
    } finally {
      setCreatingClientFromScan(false);
    }
  };

  // Assign Review Task
  const handleCreateTask = () => {
    const emp = employees.find((e) => e.id === assignedEmployeeId) || employees[0];
    addStaffTask({
      title: `Verify OCR Data & Reconciliation: ${extractedData.invoiceOrRefNo || uploadedFileName}`,
      description: `Review extracted voucher ${extractedData.invoiceOrRefNo} from ${extractedData.partyName}. Confirm GSTR-2B matching (Total: ₹${extractedData.totalAmount?.toLocaleString()}).`,
      clientId,
      assignedEmployeeId: emp ? emp.id : employees[0]?.id || 'emp-1',
      createdBy: currentUser.name,
      priority: taskPriority,
      startDate: new Date().toISOString().slice(0, 10),
      dueDate: taskDueDate,
      status: 'In Progress',
      attachments: [uploadedFileName || currentScenario.fileName],
    });
    setTaskModalOpen(false);
    addToast('Review Task Assigned', `Task routed to ${emp ? emp.name : 'staff member'}.`);
  };

  // Download Tally XML
  const handleDownloadTallyXml = () => {
    const xml = generateTallyXml({
      invoiceNo: extractedData.invoiceOrRefNo,
      invoiceDate: extractedData.documentDate,
      supplierName: extractedData.partyName,
      supplierGstin: extractedData.gstin,
      customerName: extractedData.counterpartyName || 'ABC Private Limited',
      taxableValue: extractedData.taxableValue || 0,
      cgst: extractedData.cgst || 0,
      sgst: extractedData.sgst || 0,
      igst: extractedData.igst || 0,
      totalAmount: extractedData.totalAmount || 0,
      lineItems: extractedData.lineItems,
    });

    const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Tally_Voucher_${(extractedData.invoiceOrRefNo || 'INV').replace(/[^a-zA-Z0-9]/g, '_')}.xml`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addToast('Tally XML Downloaded', 'Import directly into Tally Prime / ERP 9 via "Import Data > Vouchers".');
  };

  // Download Purchase Register CSV
  const handleDownloadCsv = () => {
    const csv = generatePurchaseRegisterCsv({
      invoiceNo: extractedData.invoiceOrRefNo,
      invoiceDate: extractedData.documentDate,
      supplierName: extractedData.partyName,
      supplierGstin: extractedData.gstin || '',
      placeOfSupply: extractedData.placeOfSupply || '08-Rajasthan',
      taxableValue: extractedData.taxableValue || 0,
      cgst: extractedData.cgst || 0,
      sgst: extractedData.sgst || 0,
      igst: extractedData.igst || 0,
      totalAmount: extractedData.totalAmount || 0,
      gstr2bStatus: gstr2bCheck.status,
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Purchase_Register_Row_${(extractedData.invoiceOrRefNo || 'INV').replace(/[^a-zA-Z0-9]/g, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addToast('CSV Downloaded', 'Audit Purchase Register row ready for Excel / Google Sheets.');
  };

  // Visual hotspot styling
  const isFieldFocused = (k: string) => focusedField === k;

  return (
    <div className="space-y-6">
      {/* Top Banner & Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl font-bold text-slate-100 font-display">
              AI Document OCR &amp; CA Verification Workbench
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-teal-500/10 text-teal-300 border border-teal-500/30">
              <Sparkles className="w-3 h-3 text-teal-400" />
              Dual-Engine AI &amp; Indian CA Statutory Rules
            </span>
            {isCaApproved && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                <ShieldCheck className="w-3 h-3" />
                UDIN Certified
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Real-time multimodal extraction for Tax Invoices, Bank Statements, GST &amp; TDS Certificates with live GSTIN checksum, GSTR-2B matching &amp; Tally Prime XML export.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={startCamera}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-[#0B1426] hover:bg-[#12203D] border border-[#223559] rounded-lg transition-colors"
          >
            <Camera className="w-3.5 h-3.5 text-sky-400" />
            Scan Voucher (Webcam)
          </button>
          <button
            type="button"
            onClick={() =>
              openCopilotWithPrompt(
                'Explain how FinSight verifies GSTIN checksum and performs 3-way reconciliation with GSTR-2B.'
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-200 bg-[#0E2240] hover:bg-[#14305A] border border-teal-500/40 rounded-lg whitespace-nowrap transition-colors"
          >
            <Bot className="w-3.5 h-3.5 text-teal-400" />
            FinSight Copilot
          </button>
        </div>
      </div>

      {/* Preset Scenarios Selector Bar */}
      <div className="bg-[#0B1426] border border-[#1E2E4E] rounded-xl p-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-teal-400" />
            Preloaded Indian CA Real-World Test Scenarios (1-Click Switch):
          </span>
          <span className="text-[11px] text-slate-400">Click any preset to test instantly</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          {PRESET_SCENARIOS.map((scenario) => {
            const isSelected = selectedScenarioId === scenario.id;
            return (
              <button
                key={scenario.id}
                type="button"
                onClick={() => loadScenario(scenario.id)}
                className={`p-2.5 rounded-lg border text-left transition-all flex flex-col justify-between ${isSelected
                  ? 'bg-teal-500/15 border-teal-500 text-teal-100 shadow-md shadow-teal-950/40'
                  : 'bg-[#081020] border-[#1E2E4E] text-slate-300 hover:border-slate-500/60 hover:bg-[#0D182E]'
                  }`}
              >
                <div>
                  <div className="text-xs font-semibold truncate">{scenario.name}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">{scenario.badge}</div>
                </div>
                <div className="mt-2 flex items-center justify-between text-[10px]">
                  <span className="text-teal-400 font-mono">{scenario.fileSize}</span>
                  {isSelected && <Check className="w-3 h-3 text-teal-300" />}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Downloadable Demo Documents Testing Tray */}
      <div className="bg-[#0B1426] border border-[#1E2E4E] rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1E2E4E] pb-2.5">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-teal-400" />
            <h3 className="text-xs font-bold text-slate-100 font-display">
              Downloadable Sample Testing Documents (Ready for Demo &amp; OCR Testing)
            </h3>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-500/10 text-teal-300 border border-teal-500/30 font-mono">
              6 Real CA Documents
            </span>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="/FinSight_CA_Demo_Documents_Pack.zip"
              download="FinSight_CA_Demo_Documents_Pack.zip"
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-500 rounded-lg transition-colors shadow-sm"
            >
              <FolderDown className="w-3.5 h-3.5" />
              Download All (.zip)
            </a>
            <button
              type="button"
              onClick={() => setShowDemoTray((prev) => !prev)}
              className="text-xs text-slate-400 hover:text-slate-200 px-2 py-1"
            >
              {showDemoTray ? 'Collapse' : 'Expand'}
            </button>
          </div>
        </div>

        {showDemoTray && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
            {DEMO_TEST_FILES.map((file, idx) => (
              <div
                key={idx}
                className="p-3 rounded-lg bg-[#081020] border border-[#1B2B4A] hover:border-teal-500/50 transition-colors flex flex-col justify-between space-y-2 group"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-semibold text-teal-400">
                      {file.format} · {file.size}
                    </span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#101F3B] text-slate-300 border border-[#223B69]">
                      {file.badge}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-200 mt-1 truncate">
                    {file.name}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                    {file.desc}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-[#15223C]">
                  <a
                    href={file.path}
                    download={file.fileName}
                    className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 font-medium"
                  >
                    <FileDown className="w-3 h-3" />
                    Download File
                  </a>
                  <button
                    type="button"
                    onClick={() => handleLoadDemoFile(file)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-300 hover:text-teal-200 group-hover:translate-x-0.5 transition-transform"
                  >
                    Test in OCR ➔
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Upload & Context Selector Card */}
      <section className="bg-[#0B1426] border border-[#1E2E4E] rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Select Client Record
            </label>
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-[#223559] rounded-lg bg-[#081020] text-slate-100 focus:outline-none focus:border-teal-500"
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.clientCode}) · {c.city}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Financial Year
            </label>
            <select
              value={fy}
              onChange={(e) => setFy(e.target.value as FinancialYear)}
              className="w-full px-3 py-2 text-xs border border-[#223559] rounded-lg bg-[#081020] text-slate-100 focus:outline-none focus:border-teal-500"
            >
              {settings.availableFinancialYears.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Document Category
            </label>
            <div className="px-3 py-2 text-xs border border-[#223559] rounded-lg bg-[#081020] text-teal-300 font-semibold truncate flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-teal-400" />
              {extractedData.detectedCategory}
            </div>
          </div>
        </div>

        {/* Drag and Drop Zone (Single or Multi-File Batch) */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void handleFilesSelected(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-[#223559] hover:border-teal-500 rounded-xl p-5 text-center cursor-pointer bg-[#081020] transition-colors group"
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.jpg,.jpeg,.png,.webp,.csv,.txt"
            className="hidden"
            onChange={(e) => {
              void handleFilesSelected(e.target.files);
              e.target.value = '';
            }}
          />
          <UploadCloud className="w-8 h-8 text-teal-400 mx-auto mb-2 group-hover:scale-110 transition-transform" />
          <p className="text-sm font-semibold text-slate-100">
            {uploadedFileName
              ? `Loaded: ${uploadedFileName} (${uploadedFileSize})`
              : 'Drop 1 or multiple Invoices, Bank Statements, or Tax Forms here (.pdf, .png, .jpg, .csv)'}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Single files open in Split Verification; dropping 2+ files runs automated Batch Register OCR &amp; Tally XML packaging.
          </p>
        </div>

        {batchQueue.length > 0 && (
          <div className="bg-[#081020] border border-[#1E2E4E] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#1E2E4E] flex flex-wrap items-center justify-between gap-2 bg-[#060C18]">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-100 font-display">
                  Batch OCR Register ({batchQueue.filter((q) => q.status === 'done').length}/{batchQueue.length} Extracted)
                </span>
                {isBatchScanning && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-teal-300 font-mono">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Processing queue...
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={isBatchScanning}
                  onClick={handleSaveBatchToClient}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-teal-600 hover:bg-teal-500 rounded-md disabled:opacity-50"
                >
                  <Save className="w-3 h-3" />
                  Save All to Vault
                </button>
                <button
                  type="button"
                  disabled={isBatchScanning}
                  onClick={handleDownloadBatchCsv}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-200 bg-[#101C33] hover:bg-[#172848] border border-[#243B63] rounded-md disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-3 h-3 text-emerald-400" />
                  Batch CSV
                </button>
                <button
                  type="button"
                  disabled={isBatchScanning}
                  onClick={handleDownloadBatchTallyXml}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-200 bg-[#101C33] hover:bg-[#172848] border border-[#243B63] rounded-md disabled:opacity-50"
                >
                  <FileDown className="w-3 h-3 text-sky-400" />
                  Batch Tally XML
                </button>
                <button
                  type="button"
                  onClick={() => setBatchQueue([])}
                  className="text-[11px] text-slate-400 hover:text-slate-200 px-1.5"
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px] border-collapse">
                <thead>
                  <tr className="border-b border-[#1E2E4E] text-slate-400 bg-[#0A1324]">
                    <th className="py-2 px-3">File</th>
                    <th className="py-2 px-3">Party / Supplier</th>
                    <th className="py-2 px-3">GSTIN</th>
                    <th className="py-2 px-3">Invoice No.</th>
                    <th className="py-2 px-3 text-right">Taxable</th>
                    <th className="py-2 px-3 text-right">Total</th>
                    <th className="py-2 px-3">Audit Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#15223C]">
                  {batchQueue.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => {
                        if (item.payload) {
                          setUploadedFileName(item.fileName);
                          setUploadedFileSize(item.fileSize);
                          setUploadedImageDataUrl(item.imageDataUrl);
                          setExtractedData(item.payload);
                        }
                      }}
                      className="hover:bg-[#101C33] cursor-pointer transition-colors"
                    >
                      <td className="py-2 px-3 font-mono text-slate-200 truncate max-w-[160px]">{item.fileName}</td>
                      <td className="py-2 px-3 text-slate-100 font-medium truncate max-w-[180px]">
                        {item.payload?.partyName || (item.status === 'scanning' ? 'Extracting...' : 'Queued')}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-300">
                        {item.payload?.gstin || '—'}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-300">
                        {item.payload?.invoiceOrRefNo || '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-slate-200">
                        {item.payload?.taxableValue ? formatINR(item.payload.taxableValue) : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-teal-300">
                        {item.payload?.totalAmount ? formatINR(item.payload.totalAmount) : '—'}
                      </td>
                      <td className="py-2 px-3">
                        {item.status === 'scanning' ? (
                          <span className="text-teal-400 font-mono">Scanning...</span>
                        ) : item.status === 'queued' ? (
                          <span className="text-slate-500">Queued</span>
                        ) : item.status === 'error' ? (
                          <span className="text-rose-400">Error</span>
                        ) : item.gstinValid && item.arithmeticBalanced ? (
                          <span className="text-emerald-400 font-medium">Balanced ✓</span>
                        ) : (
                          <span className="text-amber-400 font-medium">Review Variance ⚠</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {apiError && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
            <span>{apiError}</span>
          </div>
        )}
      </section>

      {/* Progress Bar during Scanning */}
      {isScanning && (
        <div className="bg-[#0B1426] border border-[#1E2E4E] rounded-xl p-8 text-center space-y-3">
          <Loader2 className="w-8 h-8 text-teal-400 animate-spin mx-auto" />
          <div className="text-sm font-bold text-slate-100 font-display">
            FinSight Real-Time OCR Processing
          </div>
          <p className="text-xs text-teal-300 font-mono">{scanProgressStage || 'Processing document layout...'}</p>
          <div className="w-full max-w-md mx-auto bg-[#081020] rounded-full h-1.5 overflow-hidden">
            <div className="bg-teal-500 h-full w-3/4 animate-pulse rounded-full" />
          </div>
        </div>
      )}

      {/* Main Split-Screen Verification Workbench */}
      {!isScanning && (
        <section className="bg-[#0B1426] border border-[#1E2E4E] rounded-xl overflow-hidden shadow-2xl">
          {/* Action Header */}
          <div className="px-5 py-3.5 border-b border-[#1E2E4E] flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#081020]">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-bold text-slate-100 font-display">
                  Visual Document Inspector &amp; Audit Trace
                </h2>
                <span className="text-xs text-slate-400 font-mono">
                  {uploadedFileName || currentScenario.fileName}
                </span>
                {isCaApproved ? (
                  <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    CA Certified (UDIN: {caStamp?.udin || 'Active'})
                  </span>
                ) : (
                  <span className="text-xs font-medium text-amber-400">
                    · Awaiting CA Approval
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                Hover any field on the right to visually spotlight its location on the document preview.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {extractedData.partyName &&
                !/^(not found|n\/a|none|unknown|-|—)$/i.test(extractedData.partyName.trim()) && (
                  <button
                    type="button"
                    disabled={creatingClientFromScan}
                    onClick={() => void handleAddClientFromScan()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-200 bg-[#0E2240] hover:bg-[#14305A] border border-teal-500/40 rounded-lg transition-colors disabled:opacity-50"
                  >
                    {creatingClientFromScan ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <UserPlus className="w-3.5 h-3.5 text-teal-400" />
                    )}
                    Add Client from Scan
                  </button>
                )}
              <button
                type="button"
                onClick={handleCaSignOff}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${isCaApproved
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/30'
                  : 'bg-[#0E2A1C] border-emerald-600/50 text-emerald-300 hover:bg-[#133A26]'
                  }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {isCaApproved ? 'UDIN Certified ✓' : 'CA Sign-Off & Generate UDIN'}
              </button>
              <button
                type="button"
                onClick={() => setTaskModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#122240] hover:bg-[#1A315C] border border-[#23437D] rounded-lg transition-colors"
              >
                <UserCheck className="w-3.5 h-3.5 text-sky-400" />
                Assign Article Review
              </button>
              <button
                type="button"
                onClick={handleSaveToClient}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-teal-600 hover:bg-teal-500 rounded-lg transition-colors shadow-sm"
              >
                <Save className="w-3.5 h-3.5" />
                Save to Vault
              </button>
            </div>
          </div>

          {/* Workbench Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#1E2E4E]">
            {/* Left Pane: Visual Document Facsimile & Hotspots */}
            <div className="lg:col-span-5 bg-[#060C17] p-4 flex flex-col">
              {/* Viewer Controls */}
              <div className="flex items-center justify-between mb-3 text-xs text-slate-300">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-teal-400" />
                  Document Source Preview
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowHotspots((prev) => !prev)}
                    className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors flex items-center gap-1 ${showHotspots
                      ? 'bg-teal-500/20 border-teal-500/50 text-teal-300'
                      : 'bg-[#0B1426] border-[#223559] text-slate-400'
                      }`}
                  >
                    {showHotspots ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    Hotspots
                  </button>
                  <button
                    type="button"
                    onClick={() => setRotation((r) => (r + 90) % 360)}
                    className="p-1 rounded bg-[#0B1426] border border-[#223559] hover:bg-[#101C33] text-slate-300"
                    title="Rotate 90°"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(75, z - 15))}
                    className="p-1 rounded bg-[#0B1426] border border-[#223559] hover:bg-[#101C33] text-slate-300"
                    title="Zoom Out"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono text-[11px] w-9 text-center text-slate-300">
                    {zoom}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(130, z + 15))}
                    className="p-1 rounded bg-[#0B1426] border border-[#223559] hover:bg-[#101C33] text-slate-300"
                    title="Zoom In"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Document Facsimile Container */}
              <div className="flex-1 overflow-auto flex justify-center p-1">
                <div
                  className="relative bg-[#091122] border border-[#1E2E4E] rounded-lg p-5 w-full text-[11px] text-slate-300 space-y-4 origin-top transition-all shadow-inner"
                  style={{
                    transform: `scale(${zoom / 100}) rotate(${rotation}deg)`,
                    minHeight: '480px',
                  }}
                >
                  {/* CA Official UDIN Watermark Stamp */}
                  {isCaApproved && caStamp && (
                    <div className="absolute top-1/3 right-8 transform rotate-[-12deg] pointer-events-none z-20 border-2 border-emerald-500/80 rounded-xl p-3 bg-emerald-950/80 backdrop-blur-sm text-center shadow-2xl">
                      <div className="text-[10px] font-bold tracking-wider text-emerald-300 uppercase">
                        ICAI AUDIT VERIFIED
                      </div>
                      <div className="text-xs font-extrabold text-emerald-100 font-display mt-0.5">
                        {caStamp.firmName}
                      </div>
                      <div className="text-[10px] text-emerald-300 font-mono mt-1">
                        UDIN: {caStamp.udin}
                      </div>
                      <div className="text-[9px] text-emerald-400 mt-0.5">
                        {caStamp.caName} · {caStamp.membershipNo} · {caStamp.certifiedDate}
                      </div>
                    </div>
                  )}

                  {/* Real Image Render if uploaded */}
                  {uploadedImageDataUrl ? (
                    <div className="relative">
                      <img
                        src={uploadedImageDataUrl}
                        alt="Uploaded document voucher"
                        className="w-full h-auto rounded border border-[#1B2945]"
                      />
                      {showHotspots && (
                        <div className="absolute inset-0 pointer-events-none">
                          <div className="absolute bottom-3 right-3 border border-teal-400/80 bg-[#050A14]/85 text-teal-200 px-2 py-0.5 rounded text-[10px] font-mono shadow-sm">
                            OCR Active Zone
                          </div>
                        </div>
                      )}
                    </div>
                  ) : currentScenario.previewType === 'invoice' ? (
                    /* High-Fidelity Tax Invoice Facsimile */
                    <div className="space-y-4">
                      {/* Invoice Header */}
                      <div className="flex justify-between border-b border-[#1E2E4E] pb-3">
                        <div
                          className={`p-1.5 rounded transition-colors ${isFieldFocused('partyName') || isFieldFocused('gstin')
                            ? 'bg-teal-500/25 ring-2 ring-teal-400'
                            : ''
                            }`}
                        >
                          <div className="font-bold text-xs text-slate-100">{extractedData.partyName}</div>
                          <div className="text-slate-400 text-[10px]">
                            Sitapura Industrial Area, Tonk Road, Jaipur · Rajasthan
                          </div>
                          <div className="font-mono text-teal-400 text-[11px] mt-0.5">
                            GSTIN: {extractedData.gstin || '08AAECJ0041M1Z2'}
                          </div>
                          <div className="font-mono text-slate-400 text-[10px]">
                            PAN: {extractedData.pan || 'AAECJ0041M'} · State Code: 08
                          </div>
                        </div>
                        <div
                          className={`text-right p-1.5 rounded transition-colors ${isFieldFocused('invoiceOrRefNo') || isFieldFocused('documentDate')
                            ? 'bg-sky-500/25 ring-2 ring-sky-400'
                            : ''
                            }`}
                        >
                          <div className="font-bold text-teal-400 text-xs">TAX INVOICE</div>
                          <div className="font-mono text-slate-200 text-xs mt-1">
                            {extractedData.invoiceOrRefNo}
                          </div>
                          <div className="font-mono text-slate-400 text-[10px]">
                            Date: {extractedData.documentDate}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            POS: {extractedData.placeOfSupply || '08-Rajasthan'}
                          </div>
                        </div>
                      </div>

                      {/* Recipient Details */}
                      <div
                        className={`p-2 rounded border border-[#16243E] bg-[#070D19] transition-colors ${isFieldFocused('counterpartyName')
                          ? 'bg-teal-500/20 ring-2 ring-teal-400'
                          : ''
                          }`}
                      >
                        <div className="text-slate-400 text-[10px]">Billed &amp; Shipped To:</div>
                        <div className="font-bold text-slate-100 text-xs">
                          {extractedData.counterpartyName || 'ABC Private Limited'}
                        </div>
                        <div className="text-slate-400 text-[10px]">Sitapura Industrial Area, Jaipur 302022</div>
                        <div className="font-mono text-slate-300 text-[10px] mt-0.5">
                          GSTIN: 08AABCA0001D1Z5 · State: 08-Rajasthan
                        </div>
                      </div>

                      {/* Line Items Table */}
                      <table className="w-full text-left border-collapse text-[10px]">
                        <thead>
                          <tr className="border-b border-[#1E2E4E] text-slate-400">
                            <th className="py-1">Description / HSN</th>
                            <th className="py-1 text-right">Taxable (₹)</th>
                            <th className="py-1 text-right">GST</th>
                            <th className="py-1 text-right">Total (₹)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#15223C] font-mono">
                          {extractedData.lineItems && extractedData.lineItems.length > 0 ? (
                            extractedData.lineItems.map((li, idx) => (
                              <tr key={idx}>
                                <td className="py-1.5 font-sans">
                                  <div className="text-slate-200">{li.description}</div>
                                  <div className="text-slate-400 text-[9px]">HSN/SAC: {li.hsnSac || '7208'} · Qty: {li.quantity || 1}</div>
                                </td>
                                <td className="py-1.5 text-right text-slate-200">
                                  {li.taxableAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </td>
                                <td className="py-1.5 text-right text-teal-400">{li.gstRate}%</td>
                                <td className="py-1.5 text-right text-slate-100 font-semibold">
                                  {li.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td className="py-1.5 font-sans">Goods / Professional Supply</td>
                              <td className="py-1.5 text-right">
                                {(extractedData.taxableValue || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </td>
                              <td className="py-1.5 text-right text-teal-400">18%</td>
                              <td className="py-1.5 text-right">
                                {(extractedData.totalAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>

                      {/* Tax Breakdown Summary */}
                      <div className="border-t border-[#1E2E4E] pt-2 space-y-1 font-mono text-[10px]">
                        <div
                          className={`flex justify-between py-0.5 px-1 rounded transition-colors ${isFieldFocused('taxableValue') ? 'bg-teal-500/25 ring-2 ring-teal-400' : ''
                            }`}
                        >
                          <span className="text-slate-400 font-sans">Taxable Value:</span>
                          <span className="text-slate-200">
                            ₹{(extractedData.taxableValue || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </span>
                        </div>

                        {extractedData.cgst !== undefined && extractedData.cgst !== null && extractedData.cgst > 0 && (
                          <div
                            className={`flex justify-between py-0.5 px-1 rounded transition-colors ${isFieldFocused('cgst') ? 'bg-teal-500/25 ring-2 ring-teal-400' : ''
                              }`}
                          >
                            <span className="text-slate-400 font-sans">CGST @ 9%:</span>
                            <span className="text-slate-200">
                              ₹{(extractedData.cgst || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                        )}

                        {extractedData.sgst !== undefined && extractedData.sgst !== null && extractedData.sgst > 0 && (
                          <div
                            className={`flex justify-between py-0.5 px-1 rounded transition-colors ${isFieldFocused('sgst') ? 'bg-teal-500/25 ring-2 ring-teal-400' : ''
                              }`}
                          >
                            <span className="text-slate-400 font-sans">SGST @ 9%:</span>
                            <span className="text-slate-200">
                              ₹{(extractedData.sgst || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                        )}

                        {extractedData.igst !== undefined && extractedData.igst !== null && extractedData.igst > 0 && (
                          <div
                            className={`flex justify-between py-0.5 px-1 rounded transition-colors ${isFieldFocused('igst') ? 'bg-teal-500/25 ring-2 ring-teal-400' : ''
                              }`}
                          >
                            <span className="text-slate-400 font-sans">IGST @ 18%:</span>
                            <span className="text-slate-200">
                              ₹{(extractedData.igst || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                        )}

                        <div
                          className={`flex justify-between py-1.5 px-1 border-t border-[#223559] text-xs font-bold rounded transition-colors ${isFieldFocused('totalAmount') ? 'bg-teal-500/30 ring-2 ring-teal-400' : ''
                            }`}
                        >
                          <span className="text-slate-100 font-sans">Total Invoice Amount:</span>
                          <span className="text-teal-300">
                            ₹{(extractedData.totalAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : currentScenario.previewType === 'bank' ? (
                    /* Bank Statement Facsimile */
                    <div className="space-y-4">
                      <div className="flex justify-between border-b border-[#1E2E4E] pb-3">
                        <div>
                          <div className="font-bold text-xs text-sky-400">{extractedData.partyName}</div>
                          <div className="text-[10px] text-slate-300">Sitapura Industrial Branch, Jaipur</div>
                          <div className="text-[10px] text-slate-400">IFSC: HDFC0001423 · MICR: 302240012</div>
                        </div>
                        <div className="text-right font-mono">
                          <div className="text-slate-200 text-xs font-semibold">
                            A/C: {extractedData.invoiceOrRefNo}
                          </div>
                          <div className="text-slate-400 text-[10px]">{extractedData.period}</div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 bg-[#070D19] border border-[#16243E] p-2.5 rounded font-mono text-[10px]">
                        <div>
                          <div className="text-slate-400 font-sans">Opening Balance</div>
                          <div className="font-semibold text-slate-200">
                            ₹{(extractedData.taxableValue || 0).toLocaleString('en-IN')}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400 font-sans">Inflows / Outflows</div>
                          <div className="font-semibold text-teal-400">+₹7.78L / -₹3.41L</div>
                        </div>
                        <div>
                          <div className="text-slate-400 font-sans">Closing Balance</div>
                          <div className="font-semibold text-emerald-300">
                            ₹{(extractedData.totalAmount || 0).toLocaleString('en-IN')}
                          </div>
                        </div>
                      </div>

                      <div className="border border-[#16243E] rounded overflow-hidden">
                        <div className="bg-[#070D19] px-2.5 py-1 text-[10px] font-semibold text-slate-400 border-b border-[#16243E]">
                          Recent Statement Entries (Extracted)
                        </div>
                        <div className="divide-y divide-[#15223C] font-mono text-[10px]">
                          {extractedData.bankTransactions?.slice(0, 4).map((tx, idx) => (
                            <div key={idx} className="p-2 flex justify-between items-center">
                              <div>
                                <div className="text-slate-200 font-sans">{tx.narration}</div>
                                <div className="text-slate-400 text-[9px]">{tx.date} · Ref: {tx.chqRef}</div>
                              </div>
                              <div className="text-right">
                                {tx.deposit ? (
                                  <span className="text-emerald-400 font-bold">+₹{tx.deposit.toLocaleString()}</span>
                                ) : (
                                  <span className="text-rose-400 font-bold">-₹{(tx.withdrawal || 0).toLocaleString()}</span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : currentScenario.previewType === 'certificate' ? (
                    /* GST REG-06 Certificate Facsimile */
                    <div className="space-y-4 text-center">
                      <div className="border-b border-[#1E2E4E] pb-3">
                        <div className="w-8 h-8 rounded-full bg-amber-500/20 text-amber-300 font-bold text-xs flex items-center justify-center mx-auto mb-1 border border-amber-500/40">
                          GOI
                        </div>
                        <div className="text-[10px] text-slate-400 uppercase tracking-widest font-mono">
                          Government of India · Goods and Services Tax
                        </div>
                        <div className="font-bold text-xs text-sky-400 mt-0.5">
                          FORM GST REG-06 · CERTIFICATE OF REGISTRATION
                        </div>
                      </div>

                      <div className="space-y-2 text-left bg-[#070D19] border border-[#16243E] p-3 rounded text-[11px]">
                        <div>
                          <span className="text-slate-400">Legal Name:</span>{' '}
                          <span className="font-bold text-slate-100">{extractedData.partyName}</span>
                        </div>
                        <div>
                          <span className="text-slate-400">Trade Name:</span>{' '}
                          <span className="text-slate-200">{extractedData.counterpartyName}</span>
                        </div>
                        <div className="font-mono text-teal-400">
                          <span className="text-slate-400 font-sans">GSTIN:</span> {extractedData.gstin}
                        </div>
                        <div className="font-mono text-slate-300">
                          <span className="text-slate-400 font-sans">PAN:</span> {extractedData.pan}
                        </div>
                        <div>
                          <span className="text-slate-400">Constitution:</span> Private Limited Company
                        </div>
                        <div>
                          <span className="text-slate-400">Jurisdiction:</span> Jaipur Ward 4, Rajasthan
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Form 16A TDS Facsimile */
                    <div className="space-y-4">
                      <div className="border-b border-[#1E2E4E] pb-2 text-center">
                        <div className="text-[10px] text-teal-400 font-mono uppercase tracking-wider">
                          TRACES · Directorate of Income Tax
                        </div>
                        <div className="font-bold text-xs text-slate-100">
                          FORM NO. 16A [See Rule 31(1)(b)]
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Certificate of Tax Deduction at Source u/s 203 of Income-tax Act, 1961
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[10px] bg-[#070D19] p-2.5 rounded border border-[#16243E]">
                        <div>
                          <div className="text-slate-400">Deductor TAN / Name:</div>
                          <div className="font-semibold text-slate-200">{extractedData.partyName}</div>
                          <div className="font-mono text-teal-400">TAN: JPRP01824F</div>
                        </div>
                        <div>
                          <div className="text-slate-400">Deductee PAN / Name:</div>
                          <div className="font-semibold text-slate-200">{extractedData.counterpartyName}</div>
                          <div className="font-mono text-teal-400">PAN: {extractedData.pan}</div>
                        </div>
                      </div>

                      <div className="border border-[#16243E] rounded p-2 text-[10px] space-y-1 font-mono">
                        <div className="flex justify-between">
                          <span className="text-slate-400 font-sans">Section:</span>
                          <span className="text-slate-200">194J (Professional Services)</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400 font-sans">Gross Credited:</span>
                          <span className="text-slate-200">
                            ₹{(extractedData.taxableValue || 0).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex justify-between font-bold text-teal-300 border-t border-[#1E2E4E] pt-1">
                          <span className="font-sans">TDS Deducted (10%):</span>
                          <span>₹{(extractedData.totalAmount || 0).toLocaleString()}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Pane: Multi-Tab Workbench */}
            <div className="lg:col-span-7 flex flex-col">
              {/* Tabs Navigation */}
              <div className="flex border-b border-[#1E2E4E] bg-[#081020] px-3 pt-2 gap-1 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab('fields')}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg transition-colors border-t-2 ${activeTab === 'fields'
                    ? 'bg-[#0B1426] border-teal-500 text-teal-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                >
                  Extracted Fields
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('lineItems')}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg transition-colors border-t-2 ${activeTab === 'lineItems'
                    ? 'bg-[#0B1426] border-teal-500 text-teal-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                >
                  Line Items &amp; Ledger ({extractedData.lineItems?.length || extractedData.bankTransactions?.length || 0})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('compliance')}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg transition-colors border-t-2 flex items-center gap-1.5 ${activeTab === 'compliance'
                    ? 'bg-[#0B1426] border-teal-500 text-teal-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                >
                  CA Compliance Radar
                  <span className="w-2 h-2 rounded-full bg-teal-400 animate-ping" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('tallyExport')}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg transition-colors border-t-2 ${activeTab === 'tallyExport'
                    ? 'bg-[#0B1426] border-teal-500 text-teal-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                >
                  Tally XML &amp; Export
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('caSignOff')}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg transition-colors border-t-2 ${activeTab === 'caSignOff'
                    ? 'bg-[#0B1426] border-teal-500 text-teal-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                >
                  UDIN Sign-Off
                </button>
              </div>

              {/* Tab Content Body */}
              <div className="p-5 flex-1 overflow-auto space-y-4">
                {/* TAB 1: EXTRACTED FIELDS */}
                {activeTab === 'fields' && (
                  <div className="space-y-4">
                    {/* Live Validation Alert Bar */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* GSTIN Checksum Card */}
                      <div
                        className={`p-3 rounded-lg border text-xs space-y-1 ${gstValidation.isValid && gstValidation.checksumValid
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                          : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                          }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                          <span className="flex items-center gap-1.5 min-w-0">
                            <ShieldCheck className="w-4 h-4 shrink-0" />
                            <span className="truncate">GSTIN Checksum (Luhn Modulo 36)</span>
                          </span>
                          <span className="font-mono text-[11px] shrink-0">
                            {gstValidation.checksumValid ? 'Verified ✓' : 'Checksum Warning'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300">
                          State: <strong>{gstValidation.stateName} ({gstValidation.stateCode})</strong> · Entity: <strong>{gstValidation.entityType}</strong>
                        </div>
                      </div>

                      {/* Tax Arithmetic Card */}
                      <div
                        className={`p-3 rounded-lg border text-xs space-y-1 ${taxRecon.isBalanced
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                          : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                          }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                          <span className="flex items-center gap-1.5 min-w-0">
                            <Calculator className="w-4 h-4 shrink-0" />
                            <span className="truncate">GST Arithmetic Check</span>
                          </span>
                          <span className="font-mono text-[11px] shrink-0">
                            {taxRecon.isBalanced ? 'Reconciled (Diff: ₹0.00)' : `Variance: ₹${taxRecon.variance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300">
                          Taxable: <strong>₹{taxRecon.taxable.toLocaleString()}</strong> + Tax: <strong>₹{taxRecon.computedTax.toLocaleString()}</strong> = Total: <strong>₹{taxRecon.invoiceTotal.toLocaleString()}</strong>
                        </div>
                      </div>
                    </div>

                    {/* Editable Fields Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {/* Party Name */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                          <span>Primary Party / Issuer</span>
                          <span className="text-[10px] text-teal-400 font-mono">99% confidence</span>
                        </label>
                        <input
                          value={extractedData.partyName}
                          onFocus={() => setFocusedField('partyName')}
                          onBlur={() => setFocusedField(null)}
                          onChange={(e) =>
                            setExtractedData({ ...extractedData, partyName: e.target.value })
                          }
                          className="w-full px-3 py-2 text-xs font-medium border border-[#223559] bg-[#081020] rounded-lg text-slate-100 focus:outline-none focus:border-teal-500"
                        />
                      </div>

                      {/* Recipient / Customer */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                          <span>Recipient / Customer</span>
                          <span className="text-[10px] text-teal-400 font-mono">98% confidence</span>
                        </label>
                        <input
                          value={extractedData.counterpartyName || ''}
                          onFocus={() => setFocusedField('counterpartyName')}
                          onBlur={() => setFocusedField(null)}
                          onChange={(e) =>
                            setExtractedData({ ...extractedData, counterpartyName: e.target.value })
                          }
                          className="w-full px-3 py-2 text-xs font-medium border border-[#223559] bg-[#081020] rounded-lg text-slate-100 focus:outline-none focus:border-teal-500"
                        />
                      </div>

                      {/* Supplier GSTIN */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                          <span>Supplier GSTIN (15-Char)</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(extractedData.gstin || '', 'gstin')}
                            className="text-[10px] text-teal-400 hover:text-teal-300 flex items-center gap-1 font-mono"
                          >
                            <Copy className="w-3 h-3" />
                            {copiedKey === 'gstin' ? 'Copied!' : 'Copy'}
                          </button>
                        </label>
                        <input
                          value={extractedData.gstin || ''}
                          onFocus={() => setFocusedField('gstin')}
                          onBlur={() => setFocusedField(null)}
                          onChange={(e) =>
                            setExtractedData({ ...extractedData, gstin: e.target.value.toUpperCase() })
                          }
                          className="w-full px-3 py-2 text-xs font-mono border border-[#223559] bg-[#081020] rounded-lg text-slate-100 focus:outline-none focus:border-teal-500"
                        />
                      </div>

                      {/* PAN */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                          <span>PAN (Verbatim)</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(extractedData.pan || '', 'pan')}
                            className="text-[10px] text-teal-400 hover:text-teal-300 flex items-center gap-1 font-mono"
                          >
                            <Copy className="w-3 h-3" />
                            {copiedKey === 'pan' ? 'Copied!' : 'Copy'}
                          </button>
                        </label>
                        <input
                          value={extractedData.pan || ''}
                          onFocus={() => setFocusedField('pan')}
                          onBlur={() => setFocusedField(null)}
                          onChange={(e) =>
                            setExtractedData({ ...extractedData, pan: e.target.value.toUpperCase() })
                          }
                          className="w-full px-3 py-2 text-xs font-mono border border-[#223559] bg-[#081020] rounded-lg text-slate-100 focus:outline-none focus:border-teal-500"
                        />
                      </div>

                      {/* Invoice No */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                          <span>Invoice / Ref Number</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(extractedData.invoiceOrRefNo || '', 'inv')}
                            className="text-[10px] text-teal-400 hover:text-teal-300 flex items-center gap-1 font-mono"
                          >
                            <Copy className="w-3 h-3" />
                            {copiedKey === 'inv' ? 'Copied!' : 'Copy'}
                          </button>
                        </label>
                        <input
                          value={extractedData.invoiceOrRefNo}
                          onFocus={() => setFocusedField('invoiceOrRefNo')}
                          onBlur={() => setFocusedField(null)}
                          onChange={(e) =>
                            setExtractedData({ ...extractedData, invoiceOrRefNo: e.target.value })
                          }
                          className="w-full px-3 py-2 text-xs font-mono border border-[#223559] bg-[#081020] rounded-lg text-slate-100 focus:outline-none focus:border-teal-500"
                        />
                      </div>

                      {/* Invoice Date */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-300">Invoice Date</label>
                        <input
                          type="date"
                          value={extractedData.documentDate}
                          onFocus={() => setFocusedField('documentDate')}
                          onBlur={() => setFocusedField(null)}
                          onChange={(e) =>
                            setExtractedData({ ...extractedData, documentDate: e.target.value })
                          }
                          className="w-full px-3 py-2 text-xs font-mono border border-[#223559] bg-[#081020] rounded-lg text-slate-100 focus:outline-none focus:border-teal-500"
                        />
                      </div>

                      {/* Taxable Value */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-300">Taxable Value (INR)</label>
                        <input
                          type="number"
                          value={extractedData.taxableValue ?? ''}
                          onFocus={() => setFocusedField('taxableValue')}
                          onBlur={() => setFocusedField(null)}
                          onChange={(e) =>
                            setExtractedData({
                              ...extractedData,
                              taxableValue: e.target.value ? Number(e.target.value) : null,
                            })
                          }
                          className="w-full px-3 py-2 text-xs font-mono border border-[#223559] bg-[#081020] rounded-lg text-slate-100 focus:outline-none focus:border-teal-500"
                        />
                      </div>

                      {/* CGST */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-300">CGST (INR)</label>
                        <input
                          type="number"
                          value={extractedData.cgst ?? ''}
                          onFocus={() => setFocusedField('cgst')}
                          onBlur={() => setFocusedField(null)}
                          onChange={(e) =>
                            setExtractedData({
                              ...extractedData,
                              cgst: e.target.value ? Number(e.target.value) : null,
                            })
                          }
                          className="w-full px-3 py-2 text-xs font-mono border border-[#223559] bg-[#081020] rounded-lg text-slate-100 focus:outline-none focus:border-teal-500"
                        />
                      </div>

                      {/* SGST */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-300">SGST (INR)</label>
                        <input
                          type="number"
                          value={extractedData.sgst ?? ''}
                          onFocus={() => setFocusedField('sgst')}
                          onBlur={() => setFocusedField(null)}
                          onChange={(e) =>
                            setExtractedData({
                              ...extractedData,
                              sgst: e.target.value ? Number(e.target.value) : null,
                            })
                          }
                          className="w-full px-3 py-2 text-xs font-mono border border-[#223559] bg-[#081020] rounded-lg text-slate-100 focus:outline-none focus:border-teal-500"
                        />
                      </div>

                      {/* IGST */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-300">IGST (INR)</label>
                        <input
                          type="number"
                          value={extractedData.igst ?? ''}
                          onFocus={() => setFocusedField('igst')}
                          onBlur={() => setFocusedField(null)}
                          onChange={(e) =>
                            setExtractedData({
                              ...extractedData,
                              igst: e.target.value ? Number(e.target.value) : null,
                            })
                          }
                          className="w-full px-3 py-2 text-xs font-mono border border-[#223559] bg-[#081020] rounded-lg text-slate-100 focus:outline-none focus:border-teal-500"
                        />
                      </div>

                      {/* Grand Total */}
                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-xs font-bold text-teal-300">
                          Total Invoice / Voucher Amount (INR)
                        </label>
                        <input
                          type="number"
                          value={extractedData.totalAmount ?? ''}
                          onFocus={() => setFocusedField('totalAmount')}
                          onBlur={() => setFocusedField(null)}
                          onChange={(e) =>
                            setExtractedData({
                              ...extractedData,
                              totalAmount: e.target.value ? Number(e.target.value) : null,
                            })
                          }
                          className="w-full px-3 py-2 text-xs font-mono font-bold border border-teal-500/60 bg-[#081020] rounded-lg text-teal-200 focus:outline-none focus:border-teal-400"
                        />
                      </div>
                    </div>

                    {/* Executive Briefing Box */}
                    <div className="p-3.5 rounded-lg bg-[#070E1C] border border-[#1E2E4E] space-y-1.5">
                      <div className="text-[10px] font-mono text-teal-400 uppercase tracking-wider flex items-center gap-1.5">
                        <Sparkles className="w-3 h-3" />
                        FinSight CA Executive Briefing
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {extractedData.executiveBriefing}
                      </p>
                    </div>
                  </div>
                )}

                {/* TAB 2: LINE ITEMS & BANK LEDGER */}
                {activeTab === 'lineItems' && (
                  <div className="space-y-4">
                    {extractedData.lineItems && extractedData.lineItems.length > 0 ? (
                      <div className="border border-[#1E2E4E] rounded-lg overflow-hidden">
                        <div className="bg-[#081020] px-4 py-2.5 border-b border-[#1E2E4E] flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-200">
                            Itemized Goods / Services Breakdown
                          </span>
                          <span className="text-[11px] text-teal-400 font-mono">
                            {extractedData.lineItems.length} lines parsed
                          </span>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="bg-[#081020] text-slate-400 border-b border-[#1E2E4E] text-[11px]">
                              <tr>
                                <th className="p-2.5">Item Description</th>
                                <th className="p-2.5">HSN/SAC</th>
                                <th className="p-2.5 text-right">Qty</th>
                                <th className="p-2.5 text-right">Rate (₹)</th>
                                <th className="p-2.5 text-right">Taxable (₹)</th>
                                <th className="p-2.5 text-right">GST %</th>
                                <th className="p-2.5 text-right">Total (₹)</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#15223C] font-mono text-[11px]">
                              {extractedData.lineItems.map((item, idx) => (
                                <tr key={idx} className="hover:bg-[#0D182E] transition-colors">
                                  <td className="p-2.5 font-sans font-medium text-slate-200">
                                    {item.description}
                                  </td>
                                  <td className="p-2.5 text-teal-400">{item.hsnSac || '7208'}</td>
                                  <td className="p-2.5 text-right text-slate-300">
                                    {item.quantity} {item.unit}
                                  </td>
                                  <td className="p-2.5 text-right text-slate-300">
                                    {item.rate?.toLocaleString('en-IN')}
                                  </td>
                                  <td className="p-2.5 text-right text-slate-100 font-semibold">
                                    {item.taxableAmount.toLocaleString('en-IN')}
                                  </td>
                                  <td className="p-2.5 text-right text-teal-400">{item.gstRate}%</td>
                                  <td className="p-2.5 text-right text-emerald-300 font-bold">
                                    {item.totalAmount.toLocaleString('en-IN')}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ) : extractedData.bankTransactions && extractedData.bankTransactions.length > 0 ? (
                      <div className="border border-[#1E2E4E] rounded-lg overflow-hidden">
                        <div className="bg-[#081020] px-4 py-2.5 border-b border-[#1E2E4E] flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-200">
                            Bank Statement Register &amp; Chart of Accounts Mapping
                          </span>
                          <span className="text-[11px] text-teal-400 font-mono">
                            {extractedData.bankTransactions.length} entries classified
                          </span>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="bg-[#081020] text-slate-400 border-b border-[#1E2E4E] text-[11px]">
                              <tr>
                                <th className="p-2.5">Date</th>
                                <th className="p-2.5">Narration / Particulars</th>
                                <th className="p-2.5">Suggested Tally Ledger Head</th>
                                <th className="p-2.5 text-right">Withdrawal (Dr)</th>
                                <th className="p-2.5 text-right">Deposit (Cr)</th>
                                <th className="p-2.5 text-right">Balance</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#15223C] font-mono text-[11px]">
                              {extractedData.bankTransactions.map((tx, idx) => (
                                <tr key={idx} className="hover:bg-[#0D182E] transition-colors">
                                  <td className="p-2.5 text-slate-400">{tx.date}</td>
                                  <td className="p-2.5 font-sans font-medium text-slate-200">
                                    {tx.narration}
                                  </td>
                                  <td className="p-2.5 font-sans">
                                    <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-teal-500/10 text-teal-300 border border-teal-500/30">
                                      {tx.suggestedLedger}
                                    </span>
                                  </td>
                                  <td className="p-2.5 text-right text-rose-400">
                                    {tx.withdrawal ? `₹${tx.withdrawal.toLocaleString()}` : '-'}
                                  </td>
                                  <td className="p-2.5 text-right text-emerald-400">
                                    {tx.deposit ? `₹${tx.deposit.toLocaleString()}` : '-'}
                                  </td>
                                  <td className="p-2.5 text-right text-slate-100 font-semibold">
                                    ₹{tx.balance.toLocaleString()}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ) : (
                      <div className="p-6 text-center text-slate-400 border border-dashed border-[#1E2E4E] rounded-lg">
                        <FileText className="w-8 h-8 mx-auto mb-2 text-slate-500" />
                        <div className="text-xs font-semibold text-slate-200">
                          Verbatim Lines Extracted
                        </div>
                        <ul className="mt-3 space-y-1 text-left font-mono text-xs max-w-lg mx-auto">
                          {extractedData.verbatimLineItems.map((line, i) => (
                            <li key={i} className="p-2 bg-[#081020] rounded border border-[#16243E]">
                              {line}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 3: CA COMPLIANCE RADAR */}
                {activeTab === 'compliance' && (
                  <div className="space-y-4">
                    {/* Compliance Checklist */}
                    <div className="space-y-3">
                      {/* 1. GSTIN Checksum Check */}
                      <div className="p-3.5 rounded-lg bg-[#081020] border border-[#1E2E4E] flex items-start gap-3">
                        <div className="mt-0.5">
                          {gstValidation.isValid && gstValidation.checksumValid ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                          ) : (
                            <AlertTriangle className="w-5 h-5 text-amber-400" />
                          )}
                        </div>
                        <div className="flex-1 text-xs">
                          <div className="font-bold text-slate-100">
                            GSTIN Luhn Modulo-36 Checksum Verification
                          </div>
                          <p className="text-slate-400 mt-0.5">
                            Supplier GSTIN: <span className="font-mono text-slate-200">{extractedData.gstin}</span>.
                            {gstValidation.checksumValid
                              ? ` Check digit is valid. Registered entity in ${gstValidation.stateName} (${gstValidation.stateCode}).`
                              : ` ${gstValidation.error || 'Checksum mismatch detected.'}`}
                          </p>
                        </div>
                      </div>

                      {/* 2. Intra-State vs Inter-State Supply Rule */}
                      <div className="p-3.5 rounded-lg bg-[#081020] border border-[#1E2E4E] flex items-start gap-3">
                        <div className="mt-0.5">
                          {taxRecon.jurisdictionAnalysis.isStatutorilyCompliant ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                          ) : (
                            <AlertTriangle className="w-5 h-5 text-rose-400" />
                          )}
                        </div>
                        <div className="flex-1 text-xs">
                          <div className="font-bold text-slate-100">
                            Place of Supply &amp; Statutory Tax Type Rule (Sec 7/8 IGST Act)
                          </div>
                          <p className="text-slate-400 mt-0.5">
                            Supplier State: <strong>{taxRecon.jurisdictionAnalysis.supplierState}</strong> · Place of Supply: <strong>{taxRecon.jurisdictionAnalysis.posState}</strong>.
                            {taxRecon.jurisdictionAnalysis.isInterState
                              ? ' Inter-state supply: IGST is mandatory; CGST/SGST cannot be levied.'
                              : ' Intra-state supply: CGST + SGST are mandatory in equal proportions; IGST cannot be charged.'}
                          </p>
                          {taxRecon.jurisdictionAnalysis.warning && (
                            <div className="mt-1 text-rose-300 font-medium">
                              ⚠ {taxRecon.jurisdictionAnalysis.warning}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* 3. 3-Way GSTR-2B Auto-Reconciliation */}
                      <div className="p-3.5 rounded-lg bg-[#081020] border border-[#1E2E4E] flex items-start gap-3">
                        <div className="mt-0.5">
                          {gstr2bCheck.status === 'Matched 100%' ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                          ) : (
                            <AlertTriangle className="w-5 h-5 text-amber-400" />
                          )}
                        </div>
                        <div className="flex-1 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-100">
                              GSTR-2B 3-Way ITC Matching Status
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${gstr2bCheck.status === 'Matched 100%'
                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                }`}
                            >
                              {gstr2bCheck.status}
                            </span>
                          </div>
                          <p className="text-slate-400 mt-0.5">{gstr2bCheck.notes}</p>
                        </div>
                      </div>

                      {/* 4. Section 17(5) Blocked ITC Radar */}
                      <div className="p-3.5 rounded-lg bg-[#081020] border border-[#1E2E4E] flex items-start gap-3">
                        <div className="mt-0.5">
                          {blockedItcCheck.hasBlockedItc ? (
                            <AlertTriangle className="w-5 h-5 text-rose-400" />
                          ) : (
                            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                          )}
                        </div>
                        <div className="flex-1 text-xs">
                          <div className="font-bold text-slate-100">
                            Section 17(5) Ineligible / Blocked ITC Radar
                          </div>
                          <p className="text-slate-400 mt-0.5">
                            {blockedItcCheck.hasBlockedItc
                              ? 'Potential blocked credit detected. Expenses under Sec 17(5) (Motor vehicle, Food & Catering, Club fees) cannot be claimed in GSTR-3B.'
                              : 'No blocked credit keywords detected in extracted line items. 100% eligible for Input Tax Credit.'}
                          </p>
                          {blockedItcCheck.reasons.length > 0 && (
                            <ul className="mt-1.5 list-disc pl-5 text-rose-300 text-[11px] space-y-0.5">
                              {blockedItcCheck.reasons.map((r, i) => (
                                <li key={i}>{r}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 4: TALLY XML & EXPORTS */}
                {activeTab === 'tallyExport' && (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg bg-[#081020] border border-[#1E2E4E]">
                      <div>
                        <div className="text-xs font-bold text-slate-100 font-display">
                          Direct Tally Prime / ERP 9 XML Voucher Export
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Download XML voucher formatted specifically for Indian accounting standards with debit/credit ledger mappings.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleDownloadTallyXml}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-500 rounded-lg transition-colors shadow-sm"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download Tally XML
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadCsv}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#0F1C34] hover:bg-[#16294D] border border-[#233C6E] rounded-lg transition-colors"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                          Download CSV
                        </button>
                      </div>
                    </div>

                    {/* XML Preview Code Block */}
                    <div className="border border-[#1E2E4E] rounded-lg overflow-hidden">
                      <div className="bg-[#081020] px-3.5 py-2 border-b border-[#1E2E4E] flex items-center justify-between">
                        <span className="text-[11px] font-mono text-slate-400">
                          TallyPrime_PurchaseVoucher.xml
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const xml = generateTallyXml({
                              invoiceNo: extractedData.invoiceOrRefNo,
                              invoiceDate: extractedData.documentDate,
                              supplierName: extractedData.partyName,
                              supplierGstin: extractedData.gstin,
                              customerName: extractedData.counterpartyName || 'ABC Private Limited',
                              taxableValue: extractedData.taxableValue || 0,
                              cgst: extractedData.cgst || 0,
                              sgst: extractedData.sgst || 0,
                              igst: extractedData.igst || 0,
                              totalAmount: extractedData.totalAmount || 0,
                              lineItems: extractedData.lineItems,
                            });
                            handleCopy(xml, 'xml');
                          }}
                          className="text-[10px] text-teal-400 hover:text-teal-300 flex items-center gap-1 font-mono"
                        >
                          <Copy className="w-3 h-3" />
                          {copiedKey === 'xml' ? 'Copied XML!' : 'Copy Code'}
                        </button>
                      </div>
                      <pre className="p-3.5 text-[10px] font-mono text-teal-200/90 bg-[#060C17] overflow-x-auto max-h-72 leading-relaxed">
                        {generateTallyXml({
                          invoiceNo: extractedData.invoiceOrRefNo,
                          invoiceDate: extractedData.documentDate,
                          supplierName: extractedData.partyName,
                          supplierGstin: extractedData.gstin,
                          customerName: extractedData.counterpartyName || 'ABC Private Limited',
                          taxableValue: extractedData.taxableValue || 0,
                          cgst: extractedData.cgst || 0,
                          sgst: extractedData.sgst || 0,
                          igst: extractedData.igst || 0,
                          totalAmount: extractedData.totalAmount || 0,
                          lineItems: extractedData.lineItems,
                        })}
                      </pre>
                    </div>
                  </div>
                )}

                {/* TAB 5: CA SIGN-OFF & UDIN */}
                {activeTab === 'caSignOff' && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl bg-[#081020] border border-[#1E2E4E] space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-9 h-9 rounded-lg bg-teal-500/20 text-teal-300 font-bold flex items-center justify-center font-display">
                            CA
                          </div>
                          <div>
                            <div className="text-xs font-bold text-slate-100 font-display">
                              ICAI Chartered Accountant Audit Seal &amp; UDIN
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {settings.firmName} · {settings.icaiRegNo || 'M.No. 428190'}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleCaSignOff}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border transition-colors shadow-sm ${isCaApproved
                            ? 'bg-rose-500/15 border-rose-500/40 text-rose-300 hover:bg-rose-500/25'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500'
                            }`}
                        >
                          <ShieldCheck className="w-4 h-4" />
                          {isCaApproved ? 'Revoke Certification' : 'Generate UDIN & Sign Off'}
                        </button>
                      </div>

                      {isCaApproved && caStamp ? (
                        <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 space-y-1 font-mono">
                          <div className="font-bold text-emerald-300 text-sm">
                            UDIN: {caStamp.udin}
                          </div>
                          <div>Certified By: {caStamp.caName} ({caStamp.membershipNo})</div>
                          <div>Date of Certification: {caStamp.certifiedDate}</div>
                          <div>Status: Digitally Signed &amp; Watermarked on Source Preview</div>
                        </div>
                      ) : (
                        <div className="p-3 rounded-lg bg-[#060C17] border border-[#16243E] text-xs text-slate-400">
                          Signing off certifies that:
                          <ul className="list-disc pl-5 mt-1 text-[11px] space-y-0.5 text-slate-300">
                            <li>Invoice details have been verified against GST portal returns.</li>
                            <li>Supplier GSTIN checksum is mathematically valid.</li>
                            <li>Input Tax Credit complies with Section 16 &amp; 17(5) of the CGST Act.</li>
                            <li>Voucher is locked for modification and archived with audit trail.</li>
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Suggested Additions & Roadmap for Real-Time CA Firm Usage */}
      <section className="bg-[#0B1426] border border-[#1E2E4E] rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal-400" />
            <h3 className="text-sm font-bold text-slate-100 font-display">
              Recommended Capabilities for Real-Time CA Practice Scaling
            </h3>
          </div>
          <span className="text-[11px] text-teal-400 font-mono">Real-Time Operational Ready</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div className="p-3.5 rounded-lg bg-[#081020] border border-[#1A2A48] space-y-1.5">
            <div className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
              <Calculator className="w-3.5 h-3.5 text-teal-400" />
              1. 3-Way Auto GSTR-2B vs Books
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Auto-reconciles vendor purchase registers with GST portal 2B statements monthly, automatically isolating ₹1 rounding errors and unfiled supplier invoices.
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-[#081020] border border-[#1A2A48] space-y-1.5">
            <div className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5 text-sky-400" />
              2. Client WhatsApp Bill Bot
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Allows client store managers and accountants to snap bill photos over WhatsApp; FinSight ingests them directly into the CA review queue without manual email forwarding.
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-[#081020] border border-[#1A2A48] space-y-1.5">
            <div className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              3. Bank BRS Narration Engine
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Learns recurring transaction patterns (GST PMT-06, electricity, payroll, rent) and maps them to Chart of Accounts heads for automated Bank Reconciliation Statements.
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-[#081020] border border-[#1A2A48] space-y-1.5">
            <div className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
              4. 3-Tier Articleship Hierarchy
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Enforces structured CA firm governance: Article Trainee extracts &amp; drafts, Senior CA reconciles, and Partner executes UDIN certification and portal filing.
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-[#081020] border border-[#1A2A48] space-y-1.5">
            <div className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5 text-purple-400" />
              5. Tally Prime / Busy Direct Sync
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Connects via local ODBC / XML gateway to push approved purchase and bank vouchers directly into client Tally companies with zero manual ledger re-typing.
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-[#081020] border border-[#1A2A48] space-y-1.5">
            <div className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-teal-400" />
              6. Statutory Compliance Countdown
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Automated reminders before 11th (GSTR-1), 20th (GSTR-3B), 7th (TDS payments), and 15th (Advance Tax) with client notification statuses.
            </p>
          </div>
        </div>
      </section>

      {/* Webcam Capture Modal */}
      {cameraModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0B1426] border border-[#1E2E4E] rounded-xl max-w-lg w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#1E2E4E] pb-3">
              <div className="text-sm font-bold text-slate-100 font-display flex items-center gap-2">
                <Camera className="w-4 h-4 text-teal-400" />
                Physical Voucher Camera Scanner
              </div>
              <button
                type="button"
                onClick={stopCamera}
                className="text-slate-400 hover:text-slate-200 text-xs px-2 py-1"
              >
                ✕ Cancel
              </button>
            </div>

            <input
              ref={cameraCaptureInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const snapped = e.target.files?.[0] || null;
                e.target.value = '';
                if (snapped) {
                  stopCamera();
                  void handleUserFileSelected(snapped);
                }
              }}
            />

            {cameraError ? (
              <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-3 text-center">
                <p>{cameraError}</p>
                <p className="text-[11px] text-slate-400">
                  Note: Mobile browsers block live webcam streams on plain HTTP LAN URLs, but you can still use your phone&apos;s native camera directly:
                </p>
                <button
                  type="button"
                  onClick={() => cameraCaptureInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-500 rounded-lg transition-colors"
                >
                  <Camera className="w-4 h-4" />
                  Open Phone Camera &amp; Scan
                </button>
              </div>
            ) : (
              <div className="relative rounded-lg overflow-hidden border border-[#223559] bg-black">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  className="w-full h-64 object-cover"
                />
                <div className="absolute inset-4 border-2 border-dashed border-teal-400/70 rounded-lg pointer-events-none flex items-center justify-center">
                  <span className="text-[10px] bg-black/60 text-teal-200 px-2 py-1 rounded font-mono">
                    Align Receipt / Bill within frame
                  </span>
                </div>
              </div>
            )}

            <canvas ref={canvasRef} className="hidden" />

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={stopCamera}
                className="px-3.5 py-2 text-xs font-medium text-slate-300 bg-[#081020] hover:bg-[#101C33] border border-[#223559] rounded-lg transition-colors"
              >
                Close
              </button>
              <button
                type="button"
                onClick={capturePhoto}
                disabled={Boolean(cameraError)}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-50"
              >
                Capture &amp; OCR Extract
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign Article Review Task Modal */}
      {taskModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0B1426] border border-[#1E2E4E] rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#1E2E4E] pb-3">
              <div className="text-sm font-bold text-slate-100 font-display flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-sky-400" />
                Assign Voucher Review to Article Trainee
              </div>
              <button
                type="button"
                onClick={() => setTaskModalOpen(false)}
                className="text-slate-400 hover:text-slate-200 text-xs px-2 py-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Assignee</label>
                <select
                  value={assignedEmployeeId}
                  onChange={(e) => setAssignedEmployeeId(e.target.value)}
                  className="w-full px-3 py-2 border border-[#223559] rounded-lg bg-[#081020] text-slate-100 focus:outline-none focus:border-teal-500"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.role} · {emp.department})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Priority</label>
                <select
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value as any)}
                  className="w-full px-3 py-2 border border-[#223559] rounded-lg bg-[#081020] text-slate-100 focus:outline-none focus:border-teal-500"
                >
                  <option value="Medium">Medium</option>
                  <option value="High">High Priority</option>
                  <option value="Urgent">Urgent / Filing Deadline</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Due Date</label>
                <input
                  type="date"
                  value={taskDueDate}
                  onChange={(e) => setTaskDueDate(e.target.value)}
                  className="w-full px-3 py-2 border border-[#223559] rounded-lg bg-[#081020] text-slate-100 font-mono focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="p-2.5 rounded bg-[#081020] border border-[#16243E] text-[11px] text-slate-400">
                Task will be created in the FinSight Task Management board linked to Client:{' '}
                <strong className="text-slate-200">
                  {clients.find((c) => c.id === clientId)?.name || 'Client'}
                </strong>.
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1E2E4E]">
              <button
                type="button"
                onClick={() => setTaskModalOpen(false)}
                className="px-3 py-1.5 text-xs text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateTask}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-500 rounded-lg transition-colors shadow-sm"
              >
                Create Task
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
