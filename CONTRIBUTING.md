# Contributing to Foundry

Thank you for your interest in contributing to **Foundry**! We welcome bug fixes, open-source documentation improvements, and lightweight feature enhancements.

## Development Principles

1. **Keep Foundry Minimal**: Do not add bloat (no Jira/Notion clones, chat, or heavy accounting frameworks).
2. **Security First**: All database access must be backed by PostgreSQL Row Level Security (RLS).
3. **Mobile-First PWA**: Maintain <3s entry performance on mobile devices.

## Local Setup Workflow

1. Fork & clone the repository:
   ```bash
   git clone https://github.com/masheddesigns/foundry.git
   cd foundry
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy environment template:
   ```bash
   cp .env.example .env.local
   ```
4. Run development server:
   ```bash
   npm run dev
   ```
5. Run lint, tests, type verification, and build before submitting a PR:
   ```bash
   npm run lint
   npm test
   npx tsc --noEmit
   npm run build
   ```
