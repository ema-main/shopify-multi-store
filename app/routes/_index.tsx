import { useLoaderData } from "react-router";
import type { MetaFunction } from "react-router";
import { Layout } from "~/components/Layout";
import { getAllStores } from "~/lib/db.server";
import { createShopifyClient, type ShopifyOrder } from "~/lib/shopify.server";

interface StoreStats {
  storeId: number;
  storeName: string;
  orders: number;
  revenue: number;
  products: number;
  error?: string;
}

export async function loader(): Promise<{
  stores: ReturnType<typeof getAllStores>;
  stats: StoreStats[];
  totals: { orders: number; revenue: number; products: number };
}> {
  const stores = getAllStores();
  const stats: StoreStats[] = [];
  let totalOrders = 0;
  let totalRevenue = 0;
  let totalProducts = 0;

  for (const store of stores) {
    try {
      const client = createShopifyClient(store);
      const [products, orders] = await Promise.all([
        client.getProducts({ limit: 250 }),
        client.getOrders({ limit: 250, status: "any" }),
      ]);

      const revenue = orders.reduce(
        (sum: number, o: ShopifyOrder) => sum + parseFloat(o.total_price),
        0
      );

      stats.push({
        storeId: store.id,
        storeName: store.name,
        orders: orders.length,
        revenue,
        products: products.length,
      });

      totalOrders += orders.length;
      totalRevenue += revenue;
      totalProducts += products.length;
    } catch (error) {
      stats.push({
        storeId: store.id,
        storeName: store.name,
        orders: 0,
        revenue: 0,
        products: 0,
        error: error instanceof Error ? error.message : "Connection failed",
      });
    }
  }

  return {
    stores,
    stats,
    totals: { orders: totalOrders, revenue: totalRevenue, products: totalProducts },
  };
}

export const meta: MetaFunction = () => {
  return [
    { title: "Dashboard | Multi-Store Sync" },
    { name: "description", content: "Manage all your Shopify stores in one place" },
  ];
}

export default function Dashboard() {
  const { stores, stats, totals } = useLoaderData<typeof loader>();

  return (
    <Layout>
      <div className="page-header">
        <h2>Dashboard</h2>
        <p>Overview of all your connected Shopify stores</p>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <h3>Connected Stores</h3>
          <div className="value">{stores.length}</div>
        </div>
        <div className="stat-card">
          <h3>Total Products</h3>
          <div className="value">{totals.products}</div>
        </div>
        <div className="stat-card">
          <h3>Total Orders</h3>
          <div className="value">{totals.orders}</div>
        </div>
        <div className="stat-card">
          <h3>Total Revenue</h3>
          <div className="value success">
            ${totals.revenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3>Store Performance</h3>
        </div>
        <div className="card-body">
          {stores.length === 0 ? (
            <div className="empty-state">
              <h3>No stores connected</h3>
              <p>Add your first Shopify store to get started.</p>
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Store</th>
                  <th>Products</th>
                  <th>Orders</th>
                  <th>Revenue</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {stats.map((stat) => (
                  <tr key={stat.storeId}>
                    <td>
                      <strong>{stat.storeName}</strong>
                    </td>
                    <td>{stat.products}</td>
                    <td>{stat.orders}</td>
                    <td>
                      ${stat.revenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td>
                      {stat.error ? (
                        <span className="sync-badge failed">{stat.error}</span>
                      ) : (
                        <span className="sync-badge success">Connected</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </Layout>
  );
}
