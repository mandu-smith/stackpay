
# StackPay

---

## Table of Contents

- [StackPay](#stackpay)
  - [Table of Contents](#table-of-contents)
  - [Introduction](#introduction)
  - [Architecture Overview](#architecture-overview)
    - [High-Level Flow](#high-level-flow)
  - [Smart Contracts](#smart-contracts)
    - [Features](#features)
    - [Testing](#testing)
  - [Web Application](#web-application)
    - [Main Folders](#main-folders)
  - [Integrations](#integrations)
  - [Project Structure](#project-structure)
  - [Getting Started](#getting-started)
    - [Prerequisites](#prerequisites)
    - [Setup](#setup)
  - [Development Workflow](#development-workflow)
  - [Testing](#testing-1)
  - [Deployment](#deployment)
  - [Troubleshooting](#troubleshooting)
  - [FAQ](#faq)
  - [Contributing](#contributing)
  - [License](#license)
  - [Acknowledgements](#acknowledgements)
  - [Contact](#contact)
  - [Project Structure](#project-structure-1)
  - [Getting Started](#getting-started-1)
    - [Prerequisites](#prerequisites-1)
    - [Setup](#setup-1)
  - [Testing](#testing-2)
  - [Deployment](#deployment-1)
  - [Contributing](#contributing-1)
  - [License](#license-1)
  - [Acknowledgements](#acknowledgements-1)

---

## Introduction

StackPay is a comprehensive payment processing platform designed for the Stacks blockchain ecosystem. It enables merchants and developers to create, manage, and process crypto payments, invoices, and subscriptions with ease. The project combines secure Clarity smart contracts, a modern TypeScript/React web application, and robust integrations (Supabase, Vercel, Tailwind CSS) to deliver a seamless experience for both end-users and developers.

## Architecture Overview

StackPay is organized into three main components:

1. **Smart Contracts**: Written in Clarity, these contracts handle payment logic, merchant registration, invoice management, and on-chain state.
2. **Web Application**: A React/TypeScript frontend for merchants and users to interact with the platform, manage invoices, and monitor payments.
3. **Integrations**: Supabase for authentication and data storage, Vercel for deployment, and other tools for monitoring and analytics.

### High-Level Flow

1. Merchant registers and configures their account.
2. Merchant creates invoices or payment links via the web app.
3. Customers pay using Stacks wallets; transactions are processed by Clarity contracts.
4. The app monitors blockchain events and updates invoice/payment status in real time.
5. Data is synchronized with Supabase for analytics and off-chain features.

## Smart Contracts

- **Location:** `stackpay/contracts/`
- **Languages:** Clarity
- **Key Contracts:**
  - `architecture.clar`: Core merchant and payment architecture.
  - `processor.clar`: Payment processing logic.
  - `*.tests.clar`: Contract-level tests.

### Features

- Merchant registration and management
- Invoice creation and tracking
- Payment processing and settlement
- Upgradeable and modular design
- Security checks and access control

### Testing

- Use Clarinet for local testing and integration.
- Test files are co-located with contracts and in `stackpay/tests/`.

## Web Application

- **Location:** `stackpay-app/`
- **Framework:** React (TypeScript)
- **Key Features:**
  - Merchant dashboard
  - Invoice and payment management
  - Wallet connection (Stacks wallets)
  - Real-time payment monitoring
  - Customizable UI (Tailwind CSS)
  - Responsive design for mobile/desktop

### Main Folders

- `src/components/`: UI and payment components (e.g., QR code, wallet connector)
- `src/pages/`: App pages (Dashboard, Invoices, PaymentPage, etc.)
- `src/hooks/`: Custom React hooks for blockchain, auth, and UI
- `src/integrations/`: Supabase and other service integrations
- `src/jobs/`: Background jobs (e.g., transaction monitoring)
- `src/utils/`: Utility functions for blockchain, webhooks, etc.

## Integrations

- **Supabase**: Authentication, user management, and off-chain data storage. Edge functions for notifications.
- **Vercel**: Fast, serverless deployment for the web app.
- **Tailwind CSS**: Utility-first CSS framework for rapid UI development.
- **Clarinet**: Local development and testing of Clarity contracts.

## Project Structure

```
stackpay/
  contracts/         # Clarity smart contracts
  deployments/       # Deployment plans for devnet/mainnet
  settings/          # Network configuration files
  tests/             # Contract and integration tests
  package.json       # Project dependencies and scripts
  tsconfig.json      # TypeScript configuration
stackpay-app/
  src/               # React app source code
    components/      # UI and payment components
    contexts/        # React context providers
    hooks/           # Custom React hooks
    integrations/    # Supabase and other integrations
    jobs/            # Background jobs (e.g., transaction monitor)
    lib/             # Utility libraries
    pages/           # App pages (Dashboard, Invoices, etc.)
    types/           # TypeScript types
    utils/           # Utility functions
  public/            # Static assets
  package.json       # App dependencies and scripts
  tailwind.config.ts # Tailwind CSS config
  vite.config.ts     # Vite build config
supabase/
  functions/         # Supabase edge functions
  migrations/        # Database migrations
```

## Getting Started

### Prerequisites

- Node.js (>=18)
- npm or yarn
- Clarinet (for Clarity contract development)
- Docker (for local Supabase)
- Git

### Setup

1. **Clone the repository:**

   ```sh
   git clone https://github.com/mandu-smith/stackpay.git
   cd stackpay
   ```

2. **Install dependencies:**

   ```sh
   cd stackpay
   npm install
   cd ../stackpay-app
   npm install
   ```

3. **Configure Environment:**
   - Copy and edit environment files as needed (e.g., `.env`, `settings/Devnet.toml`).
   - Set up a Supabase project and update credentials in the app.
   - Configure deployment plans in `deployments/` for your target network.

4. **Run Contracts Locally:**

   ```sh
   clarinet test
   clarinet integrate
   ```

5. **Start the Web App:**

   ```sh
   cd stackpay-app
   npm run dev
   ```

   The app will be available at `http://localhost:5173` by default.

6. **Run Supabase Locally (optional):**

   ```sh
   cd supabase
   docker-compose up
   ```

## Development Workflow

1. **Contract Development:**
   - Write or update Clarity contracts in `contracts/`.
   - Use Clarinet for local testing and integration.
   - Update deployment plans as needed.

2. **Frontend Development:**
   - Build new features or UI components in `stackpay-app/src/`.
   - Use hooks and context for state management.
   - Integrate with contracts and Supabase as needed.

3. **Testing:**
   - Write contract tests in `.clar` files and integration tests in TypeScript.
   - Use Vitest/Jest for frontend tests.

4. **Deployment:**
   - Deploy contracts using Clarinet deployment plans.
   - Deploy the web app to Vercel or your preferred static host.

## Testing

- **Contracts:**

  ```sh
  cd stackpay
  clarinet test
  ```

- **Web App:**

  ```sh
  cd stackpay-app
  npm run test
  ```

- **Integration Tests:**
  - Located in `stackpay/tests/` and `stackpay-app/src/test/`.
  - Use mock data and blockchain simulators for end-to-end tests.

## Deployment

- **Contracts:**
  - Use Clarinet deployment plans in `deployments/` for devnet/mainnet.
  - Example:

    ```sh
    clarinet deployment generate --mainnet --low-cost
    clarinet deploy --network mainnet
    ```

- **Web App:**
  - Deploy with Vercel (recommended) or your preferred static hosting provider.
  - Configure environment variables for production.

## Troubleshooting

- **Common Issues:**
  - Contract deployment errors: Check Clarity syntax and deployment plan.
  - Web app build failures: Ensure all dependencies are installed and TypeScript config is correct.
  - Supabase connection issues: Verify credentials and network access.
- **Debugging Tips:**
  - Use Clarinet logs for contract debugging.
  - Use browser dev tools and React DevTools for frontend issues.
  - Check Supabase logs for backend errors.

## FAQ

**Q: Can I use StackPay for fiat payments?**
A: No, StackPay is designed for crypto payments on the Stacks blockchain.

**Q: How do I add a new payment method?**
A: Extend the Clarity contracts and update the frontend to support new logic.

**Q: Is StackPay production-ready?**
A: The platform is under active development. Review code and test thoroughly before production use.

## Contributing

We welcome contributions from the community!

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/your-feature`)
3. Commit your changes with clear messages
4. Push to your fork and open a Pull Request
5. Follow the code style and contribution guidelines

## License

MIT License. See [LICENSE](LICENSE) for details.

## Acknowledgements

- [Stacks](https://stacks.co/)
- [Clarinet](https://docs.hiro.so/clarinet/overview)
- [Supabase](https://supabase.com/)
- [Vercel](https://vercel.com/)
- [Tailwind CSS](https://tailwindcss.com/)

---

## Contact

For questions, support, or partnership inquiries, please open an issue on GitHub or contact the maintainers via the repository.

---

For more information, see the documentation or open an issue on GitHub.

## Project Structure

```
stackpay/
  contracts/         # Clarity smart contracts
  deployments/       # Deployment plans for devnet/mainnet
  settings/          # Network configuration files
  tests/             # Contract and integration tests
  package.json       # Project dependencies and scripts
  tsconfig.json      # TypeScript configuration
stackpay-app/
  src/               # React app source code
    components/      # UI and payment components
    contexts/        # React context providers
    hooks/           # Custom React hooks
    integrations/    # Supabase and other integrations
    jobs/            # Background jobs (e.g., transaction monitor)
    lib/             # Utility libraries
    pages/           # App pages (Dashboard, Invoices, etc.)
    types/           # TypeScript types
    utils/           # Utility functions
  public/            # Static assets
  package.json       # App dependencies and scripts
  tailwind.config.ts # Tailwind CSS config
  vite.config.ts     # Vite build config
supabase/
  functions/         # Supabase edge functions
  migrations/        # Database migrations
```

## Getting Started

### Prerequisites

- Node.js (>=18)
- npm or yarn
- Clarinet (for Clarity contract development)
- Docker (for local Supabase)

### Setup

1. **Clone the repository:**

   ```sh
   git clone https://github.com/mandu-smith/stackpay.git
   cd stackpay
   ```

2. **Install dependencies:**

   ```sh
   cd stackpay
   npm install
   cd ../stackpay-app
   npm install
   ```

3. **Configure Environment:**
   - Copy and edit environment files as needed (e.g., `.env`, `settings/Devnet.toml`).
   - Set up Supabase project and update credentials in the app.

4. **Run Contracts Locally:**

   ```sh
   clarinet test
   clarinet integrate
   ```

5. **Start the Web App:**

   ```sh
   cd stackpay-app
   npm run dev
   ```

   The app will be available at `http://localhost:5173` by default.

6. **Run Supabase Locally (optional):**

   ```sh
   cd supabase
   docker-compose up
   ```

## Testing

- **Contracts:**

  ```sh
  cd stackpay
  clarinet test
  ```

- **Web App:**

  ```sh
  cd stackpay-app
  npm run test
  ```

## Deployment

- **Contracts:**
  Use Clarinet deployment plans in `deployments/` for devnet/mainnet.
- **Web App:**
  Deploy with Vercel or your preferred static hosting provider.

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/your-feature`)
3. Commit your changes
4. Push to your fork and open a Pull Request

## License

MIT License. See [LICENSE](LICENSE) for details.

## Acknowledgements

- [Stacks](https://stacks.co/)
- [Clarinet](https://docs.hiro.so/clarinet/overview)
- [Supabase](https://supabase.com/)
- [Vercel](https://vercel.com/)
- [Tailwind CSS](https://tailwindcss.com/)

---

For more information, see the documentation or open an issue on GitHub.
