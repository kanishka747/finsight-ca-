# FinSight — Smart CA Practice & Compliance Management

Enterprise Chartered Accountancy practice management, GST compliance, and real-time invoice OCR platform for **A Y & COMPANY – Chartered Accountants**.

## Key Features
- **AI Document Scanner & Batch OCR**: Multimodal Gemini extraction with automatic local Tesseract 5.5 OCR failover, GSTIN Luhn modulo-36 checksum validation, Section 17(5) blocked ITC radar, GSTR-2B reconciliation, Tally Prime XML (single & batch) export, and Purchase Register CSV export.
- **FinSight AI Copilot**: Grounded practice intelligence, document Q&A, and confirmable workspace actions (`create_client`, `log_document`, `create_compliance_task`, `create_staff_task`, `draft_reminder`).
- **Compliance & Live GSTR-3B Working**: Statutory calendar alongside real-time Table 3.1(a) Output Tax vs. Table 4(A)(5) Eligible ITC computation.
- **Reminders & Client Portal**: One-click WhatsApp (`wa.me`) and Email (`mailto:`) client follow-up dispatch with audit logging.
- **Dual Persistence**: Firebase Authentication + Cloud Firestore (`firestore.rules`) with Local Workspace fallback (`localStorage`).

## Run Locally
1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure `.env` with `GEMINI_API_KEY`.
3. Start the server (`http://localhost:3000`):
   ```bash
   npm run dev
   ```
4. Verify TypeScript, build, and invoice OCR regression tests:
   ```bash
   npm run lint
   npm run build
   npx tsx scripts/test_invoice_ocr.ts
   ```
