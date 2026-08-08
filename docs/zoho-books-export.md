# Foundry — Phase 6: Zoho Books Export 2.0 & Financial Integration Documentation

## 1. Executive Summary & Overview
Foundry's **Zoho Books Export 2.0** provides an accounting-aware financial CSV exporter specifically designed to bridge co-founder cash flow tracking with professional accounting in Zoho Books.

> [!IMPORTANT]
> **Key Architecture Rule**: Project management data (Tasks, Notes, and Calendar events) remain strictly inside Foundry. Accounting exports convert Expenses, Income, Founder Funding, and Transfers into accounting-compatible ledger entries enriched with Project Name & ID metadata.
>
> **Integration Model**: Current architecture is **Export for Zoho Books** (generating a standard pre-formatted CSV file for manual import into Zoho Books). Direct OAuth API synchronization is reserved for future phases.

---

## 2. Export Schemas & Compatibility

### A. Zoho Books CSV Format
The generated CSV conforms to standard Zoho Books Expense Import schemas:

| Column Header | Source Field / Logic | Example Output |
| :--- | :--- | :--- |
| `Organization Name` | Active Organization Name | `DailyUsable` |
| `Date` | Transaction ISO Date (`YYYY-MM-DD`) | `2026-08-08` |
| `Expense Account` | Resolved Zoho Account Mapping | `Software / Hosting` |
| `Paid Through` | Mapped Payment Account | `Corporate Credit Card` |
| `Amount` | Transaction Amount | `2400.00` |
| `Currency` | Organization Currency | `USD` / `INR` |
| `Vendor / Paid By` | Co-Founder Name | `Alex Founder` |
| `Description` | Transaction Description | `Vercel Enterprise & AWS Billing` |
| `Reference#` | Stable Deterministic Reference | `FDY-EXP-000123` |
| `Project Name` | Linked Venture Project Name | `SpendX Pro` |

### B. Stable Reference Numbering Scheme
To facilitate reconciliation across multiple export batches:
- **Expenses**: `FDY-EXP-XXXXXX`
- **Income**: `FDY-INC-XXXXXX`
- **Founder Funding**: `FDY-FND-XXXXXX`
- **Transfers**: `FDY-TRN-XXXXXX`

---

## 3. Account & Payment Mapping Setup

Users configure mappings under **Settings $\rightarrow$ Integrations $\rightarrow$ Zoho Books Account Mappings**:

```
Foundry Category         → Zoho Chart of Account
------------------------------------------------------
Cloud Infrastructure     → Software / Hosting
Software Subscriptions   → Software Expense
Angel Investment         → Owner Contribution / Equity
Legal & Advisory         → Legal Expense
Marketing & Ads          → Advertising & Marketing
```

---

## 4. Multi-Tab Excel Workbook (7 Worksheets)

The Excel exporter ([`features/reports/utils/excel-exporter.ts`](file:///Users/sivek/Documents/Daily%20Usable%20X/features/reports/utils/excel-exporter.ts)) outputs **exactly 7 worksheets**:

1. `Executive Summary`: High-level metrics, cash balance, and monthly burn rate.
2. `All Ledger Entries`: Complete transaction log.
3. `Expenses`: Itemized operating expenses.
4. `Income & Revenue`: Revenue and SaaS subscriptions.
5. `Founder Funding`: Founder capital contributions.
6. `Transfers`: Internal account transfers.
7. `Founder Settlements`: Monthly pairwise co-founder debt reconciliation matrix.

---

## 5. Testing Import in Zoho Books (Step-by-Step)

To verify the CSV in a test Zoho Books organization:
1. Log in to [Zoho Books](https://books.zoho.com).
2. Go to **Purchases $\rightarrow$ Expenses**.
3. Click the top-right **Configure / Import** menu and choose **Import Expenses**.
4. Select the downloaded `Foundry_ZohoBooks_DailyUsable_YYYY-MM-DD.csv` file.
5. Map CSV headers (`Date`, `Expense Account`, `Paid Through`, `Amount`, `Vendor`, `Reference#`, `Project Name`).
6. Click **Next** and complete the import.

---

## 6. Founder Settlements vs. Accounting Exports

Foundry separates **Internal Co-Founder Debt Reconciliation** from **External Accounting Exports**:

1. **Zoho Books CSV**: Exports total transaction expenses (e.g. AWS $2,400 paid by Alex).
2. **Founder Settlement Report (CSV / PDF)**: Calculates net pairwise settlements across co-founders (`Sivek receives $4,200`, `Arjun pays $2,100`).
