import {
  runLocalTesseractOcr,
  parseRealOcrText,
  answerQuestionAboutDocument,
  ParsedOcrDocument,
} from './realOcrParser.ts';

let LAST_EXTRACTED_DOC: ParsedOcrDocument | null = null;

export interface FallbackAttachment {
  name: string;
  mimeType: string;
  base64Data?: string;
  textContent?: string;
}

export function extractDocumentLocally(attachment: FallbackAttachment): {
  extracted: Record<string, unknown>;
  modelUsed: string;
} {
  let rawText = attachment.textContent || '';
  if (!rawText && attachment.base64Data) {
    rawText = runLocalTesseractOcr(attachment.base64Data, attachment.mimeType);
  }
  const parsed = parseRealOcrText(rawText, attachment.name);
  LAST_EXTRACTED_DOC = parsed;

  const inferredEntityType = /llp/i.test(parsed.partyName)
    ? 'LLP'
    : /partner/i.test(parsed.partyName)
    ? 'Partnership'
    : /proprietor|traders|enterprise/i.test(parsed.partyName)
    ? 'Proprietorship'
    : 'Private Limited';

  return {
    extracted: {
      documentTitle: parsed.documentTitle,
      detectedCategory: parsed.detectedCategory,
      partyName: parsed.partyName,
      counterpartyName: parsed.counterpartyName,
      inferredEntityType,
      pan: parsed.pan,
      gstin: parsed.gstin,
      email: '',
      phone: '',
      address: '',
      city: '',
      state: parsed.placeOfSupply?.split('-')[1]?.trim() || '',
      pinCode: '',
      invoiceOrRefNo: parsed.invoiceOrRefNo,
      documentDate: parsed.documentDate,
      period: parsed.period,
      placeOfSupply: parsed.placeOfSupply,
      taxableValue: parsed.taxableValue,
      cgst: parsed.cgst,
      sgst: parsed.sgst,
      igst: parsed.igst,
      gstAmount: parsed.gstAmount,
      totalAmount: parsed.totalAmount,
      verbatimLineItems: parsed.verbatimLineItems,
      anomaliesDetected: parsed.anomaliesDetected,
      executiveBriefing: parsed.executiveBriefing,
    },
    modelUsed: parsed.ocrEngineUsed,
  };
}

export interface LocalProposedAction {
  id: string;
  name: 'create_client' | 'log_document' | 'create_compliance_task' | 'create_staff_task' | 'draft_reminder';
  args: Record<string, unknown>;
}

export function generateLocalCopilotFallback(
  userQuery: string,
  context: any,
  attachment?: FallbackAttachment
): { reply: string; proposedActions: LocalProposedAction[]; modelUsed: string } {
  let currentDoc = LAST_EXTRACTED_DOC;
  if (attachment) {
    let rawOcr = attachment.textContent || '';
    if (!rawOcr && attachment.base64Data) {
      rawOcr = runLocalTesseractOcr(attachment.base64Data, attachment.mimeType);
    }
    if (rawOcr) {
      currentDoc = parseRealOcrText(rawOcr, attachment.name);
      LAST_EXTRACTED_DOC = currentDoc;
    }
  }

  const q = (userQuery || '').toLowerCase();

  const isPracticeQuery =
    !attachment &&
    (q.includes('checksum') ||
      q.includes('reconciliation') ||
      q.includes('overdue') ||
      q.includes('task') ||
      q.includes('workload') ||
      q.includes('employee') ||
      q.includes('staff') ||
      q.includes("haven't") ||
      q.includes('missing bank') ||
      q.includes('follow-up') ||
      q.includes('reminder') ||
      q.includes('how finsight'));

  if (!isPracticeQuery) {
    const isDocRelated =
      Boolean(attachment) ||
      Boolean(
        currentDoc &&
          (q.includes('invoice') ||
            q.includes('supplier') ||
            q.includes('vendor') ||
            q.includes('party') ||
            q.includes('customer') ||
            q.includes('buyer') ||
            q.includes('recipient') ||
            q.includes('total') ||
            q.includes('amount') ||
            q.includes('value') ||
            q.includes('cost') ||
            q.includes('price') ||
            q.includes('how much') ||
            q.includes('tax') ||
            q.includes('gst') ||
            q.includes('cgst') ||
            q.includes('sgst') ||
            q.includes('igst') ||
            q.includes('hsn') ||
            q.includes('item') ||
            q.includes('product') ||
            q.includes('service') ||
            q.includes('date') ||
            q.includes('document') ||
            q.includes('bill') ||
            q.includes('pan') ||
            q.includes('number') ||
            q.includes('place') ||
            q.includes('pos') ||
            q.includes('warning') ||
            q.includes('error') ||
            q.includes('what is') ||
            q.includes('this') ||
            q.includes('brief') ||
            q.includes('extract'))
      );

    if (currentDoc && isDocRelated) {
      const proposedActions: LocalProposedAction[] = [];
      const wantsCreateClient =
        (q.includes('create') || q.includes('add') || q.includes('onboard')) && q.includes('client');
      const wantsLogDoc = q.includes('log') || q.includes('save') || q.includes('vault');

      if (wantsCreateClient && currentDoc.partyName && !/not found|unknown/i.test(currentDoc.partyName)) {
        const inferredType = /llp/i.test(currentDoc.partyName)
          ? 'LLP'
          : /partner/i.test(currentDoc.partyName)
          ? 'Partnership'
          : /proprietor|traders|enterprise/i.test(currentDoc.partyName)
          ? 'Proprietorship'
          : 'Private Limited';
        proposedActions.push({
          id: `act-local-${Date.now()}-client`,
          name: 'create_client',
          args: {
            name: currentDoc.partyName,
            type: inferredType,
            pan: currentDoc.pan || '',
            gstin: currentDoc.gstin || '',
            state: currentDoc.placeOfSupply?.split('-')[1]?.trim() || '',
            notes: `Staged from OCR scan (${currentDoc.invoiceOrRefNo || attachment?.name || 'Document'}).`,
          },
        });
      }

      if (wantsLogDoc && currentDoc.partyName) {
        proposedActions.push({
          id: `act-local-${Date.now()}-doc`,
          name: 'log_document',
          args: {
            clientName: currentDoc.partyName,
            name: attachment?.name || currentDoc.documentTitle,
            category: currentDoc.detectedCategory,
            fileType: attachment?.name?.toLowerCase().endsWith('.png') ? 'PNG' : 'PDF',
            previewSummary: currentDoc.executiveBriefing,
            taxableValue: currentDoc.taxableValue ?? undefined,
            gstAmount: currentDoc.gstAmount ?? undefined,
            totalAmount: currentDoc.totalAmount ?? undefined,
            period: currentDoc.period || 'Nov 2026',
            referenceNo: currentDoc.invoiceOrRefNo || '',
            detectedIssues: currentDoc.anomaliesDetected || [],
          },
        });
      }

      let reply = answerQuestionAboutDocument(userQuery, currentDoc);
      if (proposedActions.length > 0) {
        reply += `\n\nI've also staged the requested workspace action(s) below — click **Confirm & Save** to commit to Firestore.`;
      }

      return {
        reply,
        proposedActions,
        modelUsed: 'FinSight-Real-Time-OCR-QA',
      };
    }
  }

  if (q.includes('gstin') || q.includes('checksum') || q.includes('2b') || q.includes('reconciliation')) {
    return {
      reply: `### FinSight GSTIN Verification & 3-Way Reconciliation System

1. **Luhn Modulo-36 GSTIN Checksum**: Validates all 15 characters (2-digit State Code + 10-char PAN + Entity Code + \`Z\` + Check Digit).
2. **Intra-State vs. Inter-State Supply (Sec 7/8 IGST Act)**: Enforces CGST + SGST when Supplier State matches Place of Supply, and IGST when states differ.
3. **3-Way GSTR-2B Matching & Sec 17(5) Radar**: Flags invoice variances > ₹1.00 and detects blocked credits before GSTR-3B Table 4(A)(5) filing.`,
      proposedActions: [],
      modelUsed: 'FinSight-CA-Local-Assistant',
    };
  }

  if (q.includes('bank') || q.includes('statement') || q.includes("haven't") || q.includes('missing')) {
    const clients = context?.clients || [];
    const missing = clients.filter(
      (c: any) => Array.isArray(c.missingDocuments) && c.missingDocuments.includes('Bank Statements')
    );
    const fy = context?.activeFinancialYear || 'Active FY';
    let reply = `### Bank Statement Status (${fy})\n\n`;
    reply += `#### Pending Bank Statements (${missing.length}):\n`;
    if (missing.length === 0) {
      reply += `- All active clients have submitted Bank Statements or none are marked pending.\n`;
    } else {
      missing.slice(0, 8).forEach((c: any) => {
        reply += `- **${c.name}** (\`${c.code || c.id}\`) · Assigned: ${c.assignedEmployee || 'Unassigned'} · Risk: **${c.riskLevel || 'N/A'}**\n`;
      });
    }
    return { reply, proposedActions: [], modelUsed: 'FinSight-CA-Local-Assistant' };
  }

  if (q.includes('overdue') || q.includes('gst') || q.includes('task') || q.includes('compliance')) {
    const compTasks = context?.complianceTasks || [];
    const matched = compTasks.filter(
      (t: any) => t.status === 'Overdue' || String(t.type || '').toLowerCase().includes('gst')
    );
    let reply = `### GST & Overdue Statutory Compliance Overview\n\n`;
    if (matched.length === 0) {
      reply += `- No overdue or GST compliance filings found in the active workspace.\n`;
    } else {
      matched.slice(0, 8).forEach((t: any) => {
        reply += `- **${t.title}** (${t.client}) — Due \`${t.dueDate}\` · Status: **${t.status}** · Priority: ${t.priority} · Assignee: ${t.assignee}\n`;
      });
    }
    return { reply, proposedActions: [], modelUsed: 'FinSight-CA-Local-Assistant' };
  }

  if (q.includes('workload') || q.includes('employee') || q.includes('staff') || q.includes('pending work')) {
    const workload = [...(context?.staffWorkload || [])].sort(
      (a: any, b: any) => (b.totalPendingWork || 0) - (a.totalPendingWork || 0)
    );
    let reply = `### FinSight Staff Workload Summary\n\n`;
    if (workload.length === 0) {
      reply += `- No staff workload entries indexed in the active workspace.\n`;
    } else {
      workload.forEach((w: any) => {
        reply += `- **${w.name}** (${w.role}): **${w.totalPendingWork || 0} pending** (${w.openStaffTasks || 0} staff, ${w.openComplianceTasks || 0} compliance)\n`;
      });
    }
    return { reply, proposedActions: [], modelUsed: 'FinSight-CA-Local-Assistant' };
  }

  const clientCount = Array.isArray(context?.clients) ? context.clients.length : 0;
  return {
    reply: `### FinSight CA Intelligence Response

Analyzing **${clientCount} active client(s)** for **${context?.firm || 'A Y & COMPANY'}** (${context?.activeFinancialYear || 'FY 2026-27'}).

- Upload an invoice, bank statement, or GST certificate to run verbatim OCR extraction and interactive Q&A.
- Ask about missing bank statements, overdue GST compliance tasks, or staff workload.`,
    proposedActions: [],
    modelUsed: 'FinSight-CA-Local-Assistant',
  };
}

export function generateLocalFinancialForecast(companies: any[], financialYear?: string) {
  const predictions = companies.slice(0, 30).map((c) => {
    const revenue = Number(c?.revenue || 0);
    const expenses = Number(c?.expenses || 0);
    const netProfit = Number(c?.netProfit ?? revenue - expenses);
    const series = Array.isArray(c?.monthlySeries) ? c.monthlySeries : [];
    const hasActivity = revenue > 0 || expenses > 0;

    const currentVerdict = !hasActivity
      ? 'Insufficient Data'
      : netProfit > 0
      ? 'Profit'
      : netProfit < 0
      ? 'Loss'
      : 'Break-Even';

    let avgMonthlyNet = series.length > 0
      ? series.reduce((sum: number, p: any) => sum + Number(p?.net || 0), 0) / series.length
      : netProfit / 3;

    if (!hasActivity) avgMonthlyNet = 0;
    const projectedNextQuarterNet = Math.round(avgMonthlyNet * 3);

    const futurePrediction = !hasActivity
      ? 'Insufficient Data'
      : projectedNextQuarterNet > 0
      ? 'Predicted Profit'
      : projectedNextQuarterNet < 0
      ? 'Predicted Loss'
      : 'Break-Even / Uncertain';

    const marginPct = revenue > 0 ? ((netProfit / revenue) * 100).toFixed(1) : '0.0';

    return {
      clientId: String(c?.clientId || ''),
      clientName: String(c?.clientName || 'Client'),
      currentVerdict,
      futurePrediction,
      projectedNextQuarterNet,
      confidence: series.length >= 3 ? 'High' : hasActivity ? 'Medium' : 'Low',
      trendSignal: hasActivity
        ? `Based on ${series.length || 1} period(s), net margin stands at ${marginPct}% with quarterly run-rate of INR ${projectedNextQuarterNet.toLocaleString('en-IN')}.`
        : 'Insufficient recorded sales/purchase invoices to project next-quarter earnings.',
      keyDrivers: [
        `Recorded Revenue: INR ${revenue.toLocaleString('en-IN')}`,
        `Recorded Expenses: INR ${expenses.toLocaleString('en-IN')}`,
        `Open Anomalies: ${Number(c?.openAnomaliesCount || 0)} · Overdue Tasks: ${Number(c?.overdueTasksCount || 0)}`,
      ],
      recommendedAction:
        futurePrediction === 'Predicted Loss'
          ? 'Review high-value purchase vouchers for ITC optimization and cost containment before quarter close.'
          : futurePrediction === 'Insufficient Data'
          ? 'Upload client sales & purchase invoices in AI Scanner to populate ledger analytics.'
          : 'Schedule advance tax projection check and verify GSTR-2B credit eligibility.',
    };
  });

  return {
    firmOutlookSummary: `Automated analytical projection for ${predictions.length} client(s) in ${financialYear || 'the active financial year'} based on recorded ledger totals (fallback projection engine).`,
    predictions,
  };
}
