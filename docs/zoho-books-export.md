# Foundry — Phase 6: Zoho Books Export 2.0 & Financial Integration Documentation

## 1. Executive Summary & Overview
Foundry's **Zoho Books Export 2.0** provides an accounting-aware financial CSV exporter specifically designed to bridge co-founder cash flow tracking with professional accounting in Zoho Books.

> [!IMPORTANT]
> **Key Architecture Rule**: Project management data (Tasks, Notes, and Calendar events) remain strictly inside Foundry. Accounting exports convert Expenses, Income, Founder Funding, and Transfers into accounting-compatible ledger entries enriched with Project Name & ID metadata.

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

### Payment Accounts
```
Foundry Method           → Zoho Payment Account
------------------------------------------------------
Card                     → Corporate Credit Card
Wire / Transfer          → Primary Operating Bank
Stripe                   → Stripe Clearing Account
```

---

## 4. Founder Settlements vs. Accounting Exports

Foundry separates **Internal Co-Founder Debt Reconciliation** from **External Accounting Exports**:

1. **Zoho Books CSV**: Exports total transaction expenses (e.g. AWS $2,400 paid by Alex).
2. **Founder Settlement Report (CSV / PDF)**: Calculates net pairwise settlements across co-founders (`Sivek receives $4,200`, `Arjun pays $2,100`).

---

## 5. Security & Export Batches
- **Role Policy**: Export actions are allowed for `owner`, `admin`, and `member` roles (`viewer` role is restricted).
- **Audit Logging**: Every generated export batch is logged with timestamp, record count, total amount, and downloader ID in `export_batches` and the Activity Timeline.

---

## 6. Future Integration Roadmap
- **Phase 6 (Current)**: Zoho-compatible CSV export & account mapping.
- **Phase 7 (Future)**: Direct Zoho Books OAuth 2.0 integration & API auto-sync.
