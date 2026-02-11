# Shopify Multi-Store Sync

A unified dashboard to manage multiple Shopify stores from one place. Sync products, view orders, and perform bulk updates across all your stores.

## Features

- **Store Connector** — Connect multiple Shopify stores via Admin API credentials
- **Product Sync** — Sync products (title, description, price, images) from one store to others
- **Unified Dashboard** — See orders and revenue from all stores in one place
- **Bulk Actions** — Update price or inventory across all stores at once

## Tech Stack

- React Router v7 (Remix framework)
- Shopify Polaris UI components
- SQLite with WAL mode (better-sqlite3)
- Shopify Admin API
- TypeScript

## Getting Started

### Prerequisites

- Node.js 20+
- npm or yarn

### Installation

```bash
# Install dependencies
npm install

# Start development server
npm run dev
```

The app will be available at `http://localhost:5173`

### Connecting a Store

1. Go to **Stores** in the sidebar
2. Click **Add Store**
3. Enter:
   - **Store Name**: A friendly name for the store
   - **Shop Domain**: Your `.myshopify.com` domain
   - **Access Token**: Your Admin API access token

### Getting a Shopify Access Token

1. Go to your Shopify admin
2. Navigate to **Settings → Apps and sales channels → Develop apps**
3. Create a new app or use an existing one
4. Configure Admin API scopes:
   - `read_products`, `write_products`
   - `read_orders`
   - `read_inventory`, `write_inventory`
5. Install the app and copy the Admin API access token

## Usage

### Dashboard
View aggregated stats across all connected stores including total products, orders, and revenue.

### Products
Browse products from all stores. Use the filter to view products from a specific store. Click "Bulk Update Price" to change a product's price across multiple stores.

### Orders
View recent orders from all stores in a unified table with customer details and status.

### Sync
Sync products from your primary store to other connected stores:
1. Select a product from the primary store
2. Choose which stores to sync to
3. Click "Sync Product"

The product will be created in the target stores with the same title, description, price, images, and variants.

## Database

The app uses SQLite with WAL mode for better concurrent access. The database is stored at `data/stores.db` and contains:

- `stores` — Connected Shopify stores
- `sync_logs` — History of product sync operations

## Development

```bash
# Run development server
npm run dev

# Type checking
npm run typecheck

# Build for production
npm run build

# Start production server
npm start
```

## License

MIT
