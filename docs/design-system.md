# 🎨 Foundry Design System & Semantic Token Guide

This document serves as the single source of truth for **Foundry’s** visual language, semantic tokens, glassmorphism rules, light/dark themes, typography, and motion guidelines.

---

## 1. Core Principles

- **Minimal & Premium**: Calm, high-density financial workspace inspired by Apple/VisionOS glass controls and Linear-style crisp data tables.
- **Selective Glassmorphism**: Glass is applied *only* where it enhances visual hierarchy (Navigation floating docks, Header navbar, Modals/Sheets, Command Menu ⌘K).
- **Solid Data Surfaces**: Financial cards, tables, reports, tasks, and notes use stable, solid surfaces (`bg-card`, `bg-surface`) for optimal contrast and readability.
- **Tabular Numerals**: All financial figures use `font-numeric` (`font-variant-numeric: tabular-nums lining-nums`) for precise vertical column alignment.

---

## 2. Semantic Color Token Palette (`app/globals.css`)

| Token | Light Value | Dark Value | Usage |
| :--- | :--- | :--- | :--- |
| `background` | `#f8fafc` | `#090d16` | Main PWA background |
| `foreground` | `#0f172a` | `#f8fafc` | Primary text and headings |
| `surface` | `#ffffff` | `#0f172a` | Cards, modals, and container backgrounds |
| `surface-muted` | `#f1f5f9` | `#1e293b` | Secondary background areas & input fills |
| `card` | `#ffffff` | `#0f172a` | Financial cards & data containers |
| `border` | `#e2e8f0` | `rgba(255,255,255,0.1)` | Subtle divider lines & borders |
| `primary` | `#2563eb` | `#3b82f6` | Primary action buttons & active states |
| `accent` | `#4f46e5` | `#6366f1` | Team invitations & secondary badges |
| `success` | `#059669` | `#10b981` | Income, settled splits & synced states |
| `warning` | `#d97706` | `#f59e0b` | Pending splits, offline badges & warnings |
| `destructive` | `#e11d48` | `#f43f5e` | Expenses, delete actions & sync failures |
| `info` | `#0284c7` | `#38bdf8` | Transfers & informational indicators |

---

## 3. Glassmorphism Policy

### ✅ Approved Glass Components
- Floating Bottom Navigation Dock (`.glass-dock`)
- Top Navbar Header (`.glass-card`)
- Command Menu ⌘K Modal
- Floating + Action Button
- Drawers / Sheets / Modals

### ❌ Prohibited Glass Components
- Financial overview cards
- Transaction ledger rows
- Tasks and subtasks
- Markdown project notes
- Calendar grid lines

---

## 4. Financial Semantic Colors

- **Income**: `text-emerald-600 dark:text-emerald-400`
- **Expense**: `text-rose-600 dark:text-rose-400`
- **Funding**: `text-blue-600 dark:text-blue-400`
- **Transfer**: `text-sky-600 dark:text-sky-400`
- **Pending Split**: `text-amber-600 dark:text-amber-400`

---

## 5. Theme Switching & Persistence

- Supported Modes: **System** (default) | **Light** | **Dark**
- Managed by `ThemeProvider` (`components/theme-provider.tsx`)
- Preference stored in `localStorage` (`foundry_theme`)
- Listens to OS `prefers-color-scheme` updates dynamically.

---

## 6. Brand Logo, Favicon & PWA Iconography

- **Primary Mark**: Foundry anvil + blue spark (`public/logo.png`, 512×512)
- **Reusable Component**: `BrandLogo` (`components/brand-logo.tsx`) — used in the top `Navbar`, `AuthGuard` loading splash, `/login`, `/onboarding`, `/join`, and Settings PWA card.
- **Browser & PWA Icons**:
  - `public/favicon.ico` (16×16, 32×32, 48×48)
  - `public/icon-192.png` (192×192) & `public/icon-512.png` (512×512) for `app/manifest.ts`
  - `public/apple-touch-icon.png` (180×180) for iOS/Safari
  - Pre-cached by `public/sw.js` (`foundry-static-v2`)
