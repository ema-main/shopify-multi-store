import { useState } from "react";
import { useLoaderData, Form, useActionData, useNavigation } from "react-router";
import type { MetaFunction, ActionFunctionArgs } from "react-router";
import { Layout } from "~/components/Layout";
import { getAllStores, type Store } from "~/lib/db.server";
import {
  createShopifyClient,
  type ShopifyProduct,
} from "~/lib/shopify.server";

interface ProductWithStore extends ShopifyProduct {
  storeId: number;
  storeName: string;
}

export async function loader(): Promise<{
  stores: Store[];
  products: ProductWithStore[];
  selectedStore: number | null;
}> {
  const stores = getAllStores();
  const products: ProductWithStore[] = [];

  // Fetch products from all stores
  for (const store of stores) {
    try {
      const client = createShopifyClient(store);
      const storeProducts = await client.getProducts({ limit: 50 });
      
      products.push(
        ...storeProducts.map((p) => ({
          ...p,
          storeId: store.id,
          storeName: store.name,
        }))
      );
    } catch (error) {
      console.error(`Error fetching products from ${store.name}:`, error);
    }
  }

  return { stores, products, selectedStore: null };
}

export async function action({ request }: ActionFunctionArgs): Promise<{
  success: boolean;
  message: string;
}> {
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "bulkPrice") {
    const productHandle = formData.get("productHandle") as string;
    const newPrice = formData.get("newPrice") as string;
    const storeIds = formData.getAll("storeIds") as string[];

    if (!productHandle || !newPrice || storeIds.length === 0) {
      return { success: false, message: "Missing required fields" };
    }

    const stores = getAllStores().filter((s) =>
      storeIds.includes(String(s.id))
    );

    let successCount = 0;
    const errors: string[] = [];

    for (const store of stores) {
      try {
        const client = createShopifyClient(store);
        const products = await client.getProducts({ limit: 250 });
        const product = products.find((p) => p.handle === productHandle);

        if (!product) {
          errors.push(`${store.name}: Product not found`);
          continue;
        }

        await client.updateProduct(product.id, {
          variants: product.variants.map((v) => ({
            id: v.id,
            price: newPrice,
          })) as ShopifyProduct["variants"],
        });

        successCount++;
      } catch (error) {
        errors.push(
          `${store.name}: ${error instanceof Error ? error.message : "Failed"}`
        );
      }
    }

    if (successCount === stores.length) {
      return { success: true, message: `Price updated across ${successCount} stores` };
    } else if (successCount > 0) {
      return {
        success: true,
        message: `Price updated in ${successCount}/${stores.length} stores. Errors: ${errors.join("; ")}`,
      };
    } else {
      return { success: false, message: errors.join("; ") };
    }
  }

  return { success: false, message: "Unknown action" };
}

export const meta: MetaFunction = () => {
  return [{ title: "Products | Multi-Store Sync" }];
}

export default function Products() {
  const { stores, products } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const [filter, setFilter] = useState<number | "all">("all");
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<ProductWithStore | null>(null);

  const isSubmitting = navigation.state === "submitting";

  const filteredProducts =
    filter === "all"
      ? products
      : products.filter((p) => p.storeId === filter);

  // Group products by handle to show which stores have them
  const productsByHandle = products.reduce((acc, product) => {
    if (!acc[product.handle]) {
      acc[product.handle] = [];
    }
    acc[product.handle].push(product);
    return acc;
  }, {} as Record<string, ProductWithStore[]>);

  return (
    <Layout>
      <div className="page-header">
        <h2>Products</h2>
        <p>View and manage products across all stores</p>
      </div>

      {actionData && (
        <div className={`alert ${actionData.success ? "alert-success" : "alert-error"}`}>
          {actionData.message}
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h3>All Products ({products.length})</h3>
          <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
            <select
              value={filter}
              onChange={(e) =>
                setFilter(e.target.value === "all" ? "all" : parseInt(e.target.value))
              }
              style={{
                padding: "8px 12px",
                borderRadius: "8px",
                border: "1px solid #c9cccf",
              }}
            >
              <option value="all">All Stores</option>
              {stores.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="card-body">
          {stores.length === 0 ? (
            <div className="empty-state">
              <h3>No stores connected</h3>
              <p>Connect a Shopify store to see products.</p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="empty-state">
              <h3>No products found</h3>
              <p>No products in the selected store(s).</p>
            </div>
          ) : (
            <div className="product-grid">
              {filteredProducts.map((product) => {
                const storesWithProduct = productsByHandle[product.handle] || [];
                const price = product.variants[0]?.price || "0.00";

                return (
                  <div key={`${product.storeId}-${product.id}`} className="product-card">
                    {product.images[0] ? (
                      <img
                        src={product.images[0].src}
                        alt={product.title}
                        className="product-image"
                      />
                    ) : (
                      <div className="product-image placeholder">No Image</div>
                    )}
                    <div className="product-details">
                      <h4>{product.title}</h4>
                      <div className="product-price">${price}</div>
                      <div className="product-meta">
                        <span className="sync-badge success">{product.storeName}</span>
                        {storesWithProduct.length > 1 && (
                          <span
                            style={{
                              marginLeft: "8px",
                              fontSize: "11px",
                              color: "#6d7175",
                            }}
                          >
                            +{storesWithProduct.length - 1} other{" "}
                            {storesWithProduct.length - 1 === 1 ? "store" : "stores"}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="product-actions">
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setSelectedProduct(product);
                          setShowBulkModal(true);
                        }}
                      >
                        Bulk Update Price
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {showBulkModal && selectedProduct && (
        <div className="modal-overlay" onClick={() => setShowBulkModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Bulk Update Price</h3>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setShowBulkModal(false)}
              >
                ✕
              </button>
            </div>
            <Form method="post" onSubmit={() => setShowBulkModal(false)}>
              <div className="modal-body">
                <input type="hidden" name="intent" value="bulkPrice" />
                <input
                  type="hidden"
                  name="productHandle"
                  value={selectedProduct.handle}
                />

                <div className="alert alert-info">
                  Updating price for: <strong>{selectedProduct.title}</strong>
                </div>

                <div className="form-group">
                  <label htmlFor="newPrice">New Price</label>
                  <input
                    type="number"
                    id="newPrice"
                    name="newPrice"
                    step="0.01"
                    min="0"
                    defaultValue={selectedProduct.variants[0]?.price}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Update in stores:</label>
                  {stores.map((store) => (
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
                        name="storeIds"
                        value={store.id}
                        defaultChecked
                      />
                      {store.name}
                    </label>
                  ))}
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowBulkModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                  {isSubmitting ? "Updating..." : "Update Price"}
                </button>
              </div>
            </Form>
          </div>
        </div>
      )}
    </Layout>
  );
}
