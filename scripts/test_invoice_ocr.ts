import assert from 'node:assert/strict';
import { parseRealOcrText } from '../src/utils/realOcrParser.ts';
import { validateGSTIN, reconcileGstArithmetic } from '../src/utils/caOcrEngine.ts';

const FIXTURE_TEXT = `
  TAX INVOICE — AUDIT TEST SAMPLE (DISCREPANCY SIMULATOR)
  VENDOR: MARWAR METAL FABRICATORS
  GSTIN: 08AABCM9999M1Z9 (demo, invalid checksum)
  Invoice No: MMF/TEST/099
  Date: 18-Nov-2026
  Stated Taxable Value: ₹ 1,00,000.00
  Stated CGST (9%): ₹ 9,000.00
  Stated SGST (9%): ₹ 9,000.00
  Computed Correct Total: ₹ 1,18,000.00
  Invoice Printed Grand Total: ₹ 1,50,000.00 (₹ 32,000 mismatch)
`;

const parsed = parseRealOcrText(FIXTURE_TEXT, 'Sample_6_Audit_Warning_Tax_Invoice.png');

assert.equal(parsed.partyName, 'MARWAR METAL FABRICATORS', 'vendor_name mismatch');
assert.equal(parsed.counterpartyName, null, 'recipient_name should be null when absent');
assert.equal(parsed.gstin, '08AABCM9999M1Z9', 'supplier_gstin must be copied verbatim');
assert.equal(parsed.pan, 'AABCM9999M', 'pan must be derived from GSTIN chars 3-12');
assert.equal(parsed.invoiceOrRefNo, 'MMF/TEST/099', 'invoice_number mismatch');
assert.equal(parsed.documentDate, '2026-11-18', 'invoice_date must be yyyy-mm-dd');
assert.equal(parsed.taxableValue, 100000, 'taxable_value mismatch');
assert.equal(parsed.cgst, 9000, 'cgst mismatch');
assert.equal(parsed.sgst, 9000, 'sgst mismatch');
assert.equal(parsed.igst, 0, 'igst should default to 0');
assert.equal(parsed.totalAmount, 150000, 'printed_total must not be overwritten');

const gstinCheck = validateGSTIN(parsed.gstin);
assert.equal(gstinCheck.isValid, true, 'GSTIN regex format should be valid');
assert.equal(gstinCheck.checksumValid, false, 'Demo GSTIN checksum should be flagged invalid');

const recon = reconcileGstArithmetic(
  parsed.taxableValue || 0,
  parsed.cgst || 0,
  parsed.sgst || 0,
  parsed.igst || 0,
  parsed.totalAmount || 0,
  parsed.gstin.slice(0, 2),
  parsed.gstin.slice(0, 2)
);
assert.equal(recon.computedTotal, 118000, 'computed_total mismatch');
assert.equal(recon.variance, 32000, 'discrepancy/variance should be 32000');
assert.equal(recon.isBalanced, false, 'arithmetic check must flag discrepancy');

console.log('ALL MMF/TEST/099 REGRESSION TESTS PASSED:', {
  vendor_name: parsed.partyName,
  recipient_name: parsed.counterpartyName,
  supplier_gstin: parsed.gstin,
  checksumValid: gstinCheck.checksumValid,
  pan: parsed.pan,
  invoice_number: parsed.invoiceOrRefNo,
  invoice_date: parsed.documentDate,
  taxable_value: parsed.taxableValue,
  cgst: parsed.cgst,
  sgst: parsed.sgst,
  igst: parsed.igst,
  printed_total: parsed.totalAmount,
  computed_total: recon.computedTotal,
  discrepancy: recon.variance,
});
