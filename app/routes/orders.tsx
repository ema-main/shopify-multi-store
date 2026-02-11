import { useLoaderData } from "react-router";
import type { MetaFunction } from "react-router";
import { Layout } from "~/components/Layout";
import { getAllStores, type Store } from "~/lib/db.server";
import { createShopifyClient, type ShopifyOrder } from "~/lib/shopify.server";

interface OrderWithStore extends ShopifyOrder {
  storeId: number;
  storeName: string;
}

export async function loader(): Promise<{
  stores: Store[];
  orders: OrderWithStore[];
  totals: { orders: number; revenue: number };
}> {
  const stores = getAllStores();
  const orders: OrderWithStore[] = [];
  let totalOrders = 0;
  let totalRevenue = 0;

  for (const store of stores) {
    try {
      const client = createShopifyClient(store);
      const storeOrders = await client.getOrders({ limit: 50, status: "any" });

      orders.push(
        ...storeOrders.map((o) => ({
          ...o,
          storeId: store.id,
          storeName: store.name,
        }))
      );

      totalOrders += storeOrders.length;
      totalRevenue += storeOrders.reduce(
        (sum, o) => sum + parseFloat(o.total_price),
        0
      );
    } catch (error) {
      console.error(`Error fetching orders from ${store.name}:`, error);
    }
  }

  // Sort by created_at descending
  orders.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  return { stores, orders, totals: { orders: totalOrders, revenue: totalRevenue } };
}

export const meta: MetaFunction = () => {
  return [{ title: "Orders | Multi-Store Sync" }];
}

function getStatusBadge(financial: string, fulfillment: string | null) {
  if (financial === "paid" && fulfillment === "fulfilled") {
    return <span className="sync-badge success">Completed</span>;
  }
  if (financial === "paid" && !fulfillment) {
    return <span className="sync-badge pending">Unfulfilled</span>;
  }
  if (financial === "pending") {
    return <span className="sync-badge pending">Pending Payment</span>;
  }
  if (financial === "refunded") {
    return <span className="sync-badge failed">Refunded</span>;
  }
  return <span className="sync-badge">{financial}</span>;
}

export default function Orders() {
  const { stores, orders, totals } = useLoaderData<typeof loader>();

  return (
    <Layout>
      <div className="page-header">
        <h2>Orders</h2>
        <p>View orders from all connected stores</p>
      </div>

      <div className="stats-grid">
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
        <div className="stat-card">
          <h3>Connected Stores</h3>
          <div className="value">{stores.length}</div>
        </div>
        <div className="stat-card">
          <h3>Avg Order Value</h3>
          <div className="value">
            $
            {totals.orders > 0
              ? (totals.revenue / totals.orders).toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                })
              : "0.00"}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3>Recent Orders</h3>
        </div>
        <div className="card-body">
          {stores.length === 0 ? (
            <div className="empty-state">
              <h3>No stores connected</h3>
              <p>Connect a Shopify store to see orders.</p>
            </div>
          ) : orders.length === 0 ? (
            <div className="empty-state">
              <h3>No orders found</h3>
              <p>Your stores don&apos;t have any orders yet.</p>
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Store</th>
                  <th>Customer</th>
                  <th>Date</th>
                  <th>Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {orders.slice(0, 50).map((order) => (
                  <tr key={`${order.storeId}-${order.id}`}>
                    <td>
                      <strong>{order.name}</strong>
                    </td>
                    <td>
                      <span className="sync-badge success">{order.storeName}</span>
                    </td>
                    <td>
                      {order.customer
                        ? `${order.customer.first_name} ${order.customer.last_name}`
                        : order.email || "Guest"}
                    </td>
                    <td>
                      {new Date(order.created_at).toLocaleDateString(undefined, {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </td>
                    <td>
                      <strong>
                        ${parseFloat(order.total_price).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                        })}
                      </strong>
                      <span
                        style={{ marginLeft: "4px", fontSize: "11px", color: "#6d7175" }}
                      >
                        {order.currency}
                      </span>
                    </td>
                    <td>
                      {getStatusBadge(order.financial_status, order.fulfillment_status)}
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
