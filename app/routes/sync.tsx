import { useState } from "react";
import { useLoaderData, Form, useActionData, useNavigation } from "react-router";
import type { MetaFunction, ActionFunctionArgs } from "react-router";
import { Layout } from "~/components/Layout";
import { getAllStores, addSyncLog, getRecentSyncLogs, type Store, type SyncLog } from "~/lib/db.server";
import { createShopifyClient, syncProduct, type ShopifyProduct } from "~/lib/shopify.server";

export async function loader(): Promise<{
  stores: Store[];
  primaryStore: Store | null;
  products: (ShopifyProduct & { storeId: number })[];
  syncLogs: SyncLog[];
}> {
  const stores = getAllStores();
  const primaryStore = stores.find((s) => s.is_primary) || stores[0] || null;
  const syncLogs = getRecentSyncLogs(20);
  const products: (ShopifyProduct & { storeId: number })[] = [];

  if (primaryStore) {
    try {
      const client = createShopifyClient(primaryStore);
      const storeProducts = await client.getProducts({ limit: 100 });
      products.push(...storeProducts.map((p) => ({ ...p, storeId: primaryStore.id })));
    } catch (error) {
      console.error("Error fetching products from primary store:", error);
    }
  }

  return { stores, primaryStore, products, syncLogs };
}

export async function action({ request }: ActionFunctionArgs): Promise<{
  success: boolean;
  message: string;
  results?: { storeName: string; success: boolean; message: string }[];
}> {
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "sync") {
    const sourceStoreId = parseInt(formData.get("sourceStoreId") as string);
    const productId = parseInt(formData.get("productId") as string);
    const targetStoreIds = formData.getAll("targetStoreIds") as string[];

    if (!sourceStoreId || !productId || targetStoreIds.length === 0) {
      return { success: false, message: "Please select a product and at least one target store" };
    }

    const stores = getAllStores();
    const sourceStore = stores.find((s) => s.id === sourceStoreId);

    if (!sourceStore) {
      return { success: false, message: "Source store not found" };
    }

    const targetStores = stores.filter((s) =>
      targetStoreIds.includes(String(s.id))
    );

    const results: { storeName: string; success: boolean; message: string }[] = [];

    for (const targetStore of targetStores) {
      const result = await syncProduct(sourceStore, targetStore, productId);
      
      // Log the sync
      addSyncLog({
        source_store_id: sourceStore.id,
        target_store_id: targetStore.id,
        product_id: String(productId),
        status: result.success ? "success" : "failed",
        message: result.message,
      });

      results.push({
        storeName: targetStore.name,
        success: result.success,
        message: result.message,
      });
    }

    const successCount = results.filter((r) => r.success).length;
    
    if (successCount === results.length) {
      return {
        success: true,
        message: `Product synced to ${successCount} store(s) successfully`,
        results,
      };
    } else if (successCount > 0) {
      return {
        success: true,
        message: `Product synced to ${successCount}/${results.length} stores`,
        results,
      };
    } else {
      return {
        success: false,
        message: "Failed to sync product to any stores",
        results,
      };
    }
  }

  return { success: false, message: "Unknown action" };
}

export const meta: MetaFunction = () => {
  return [{ title: "Sync | Multi-Store Sync" }];
}

export default function Sync() {
  const { stores, primaryStore, products, syncLogs } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const [selectedProduct, setSelectedProduct] = useState<string>("");

  const isSubmitting = navigation.state === "submitting";
  const otherStores = stores.filter((s) => s.id !== primaryStore?.id);

  const storesById = stores.reduce((acc, s) => {
    acc[s.id] = s;
    return acc;
  }, {} as Record<number, Store>);

  return (
    <Layout>
      <div className="page-header">
        <h2>Product Sync</h2>
        <p>Sync products from your primary store to other stores</p>
      </div>

      {actionData && (
        <div className={`alert ${actionData.success ? "alert-success" : "alert-error"}`}>
          {actionData.message}
          {actionData.results && (
            <ul style={{ margin: "8px 0 0", paddingLeft: "20px" }}>
              {actionData.results.map((r, i) => (
                <li key={i}>
                  {r.storeName}: {r.success ? "✓" : "✗"} {r.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {stores.length < 2 ? (
        <div className="card">
          <div className="card-body">
            <div className="empty-state">
              <h3>Connect at least 2 stores</h3>
              <p>
                You need at least 2 stores connected to sync products between them.
                Currently you have {stores.length} store(s) connected.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="card">
            <div className="card-header">
              <h3>Sync Product</h3>
            </div>
            <div className="card-body">
              <Form method="post">
                <input type="hidden" name="intent" value="sync" />
                <input type="hidden" name="sourceStoreId" value={primaryStore?.id || ""} />

                <div className="alert alert-info">
                  Syncing from:{" "}
                  <strong>{primaryStore?.name || "No primary store"}</strong>
                  {primaryStore?.is_primary && (
                    <span className="sync-badge primary" style={{ marginLeft: "8px" }}>
                      Primary
                    </span>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="productId">Select Product</label>
                  <select
                    id="productId"
                    name="productId"
                    value={selectedProduct}
                    onChange={(e) => setSelectedProduct(e.target.value)}
                    required
                  >
                    <option value="">Choose a product...</option>
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.title} - ${product.variants[0]?.price || "0.00"}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Sync to stores:</label>
                  {otherStores.length === 0 ? (
                    <p className="help-text">No other stores available</p>
                  ) : (
                    otherStores.map((store) => (
                      <label
                        key={store.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          marginTop: "8px",
                        }}
                      >
                        <input
                          type="checkbox"
                          name="targetStoreIds"
                          value={store.id}
                          defaultChecked
                        />
                        {store.name}{" "}
                        <span style={{ fontSize: "12px", color: "#6d7175" }}>
                          ({store.shop_domain})
                        </span>
                      </label>
                    ))
                  )}
                </div>

                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={isSubmitting || !selectedProduct || otherStores.length === 0}
                >
                  {isSubmitting ? "Syncing..." : "Sync Product"}
                </button>
              </Form>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3>Sync History</h3>
            </div>
            <div className="card-body">
              {syncLogs.length === 0 ? (
                <div className="empty-state">
                  <h3>No sync history</h3>
                  <p>Sync a product to see the history here.</p>
                </div>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>From</th>
                      <th>To</th>
                      <th>Product ID</th>
                      <th>Status</th>
                      <th>Message</th>
                    </tr>
                  </thead>
                  <tbody>
                    {syncLogs.map((log) => (
                      <tr key={log.id}>
                        <td>
                          {new Date(log.created_at).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                        <td>{storesById[log.source_store_id]?.name || "Unknown"}</td>
                        <td>{storesById[log.target_store_id]?.name || "Unknown"}</td>
                        <td>{log.product_id}</td>
                        <td>
                          <span
                            className={`sync-badge ${
                              log.status === "success" ? "success" : "failed"
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td
                          style={{
                            maxWidth: "200px",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {log.message || "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </>
      )}
    </Layout>
  );
}
