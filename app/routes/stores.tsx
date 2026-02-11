import { useState } from "react";
import { useLoaderData, Form, useActionData, useNavigation } from "react-router";
import type { MetaFunction, ActionFunctionArgs } from "react-router";
import { Layout } from "~/components/Layout";
import {
  getAllStores,
  addStore,
  deleteStore,
  setPrimaryStore,
  type Store,
} from "~/lib/db.server";
import { createShopifyClient } from "~/lib/shopify.server";

export async function loader(): Promise<{ stores: Store[] }> {
  const stores = getAllStores();
  return { stores };
}

export async function action({ request }: ActionFunctionArgs): Promise<{
  success: boolean;
  message: string;
  error?: string;
}> {
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "add") {
    const name = formData.get("name") as string;
    const shopDomain = formData.get("shopDomain") as string;
    const accessToken = formData.get("accessToken") as string;
    const isPrimary = formData.get("isPrimary") === "true";

    if (!name || !shopDomain || !accessToken) {
      return { success: false, message: "All fields are required", error: "validation" };
    }

    // Validate connection
    try {
      const tempStore = {
        id: 0,
        name,
        shop_domain: shopDomain.replace(/^https?:\/\//, "").replace(/\/$/, ""),
        access_token: accessToken,
        api_version: "2024-01",
        is_primary: 0,
        created_at: "",
        updated_at: "",
      };
      
      const client = createShopifyClient(tempStore);
      await client.getShop(); // Validate credentials
    } catch (error) {
      return {
        success: false,
        message: `Failed to connect: ${error instanceof Error ? error.message : "Invalid credentials"}`,
        error: "connection",
      };
    }

    try {
      addStore({
        name,
        shop_domain: shopDomain,
        access_token: accessToken,
        is_primary: isPrimary,
      });
      return { success: true, message: `Store "${name}" added successfully` };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : "Failed to add store",
        error: "database",
      };
    }
  }

  if (intent === "delete") {
    const id = parseInt(formData.get("id") as string);
    if (deleteStore(id)) {
      return { success: true, message: "Store removed successfully" };
    }
    return { success: false, message: "Failed to remove store" };
  }

  if (intent === "setPrimary") {
    const id = parseInt(formData.get("id") as string);
    setPrimaryStore(id);
    return { success: true, message: "Primary store updated" };
  }

  return { success: false, message: "Unknown action" };
}

export const meta: MetaFunction = () => {
  return [{ title: "Stores | Multi-Store Sync" }];
}

export default function Stores() {
  const { stores } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const [showAddModal, setShowAddModal] = useState(false);

  const isSubmitting = navigation.state === "submitting";

  return (
    <Layout>
      <div className="page-header">
        <h2>Connected Stores</h2>
        <p>Manage your Shopify store connections</p>
      </div>

      {actionData && (
        <div className={`alert ${actionData.success ? "alert-success" : "alert-error"}`}>
          {actionData.message}
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h3>Stores ({stores.length})</h3>
          <button className="btn btn-primary" onClick={() => setShowAddModal(true)}>
            Add Store
          </button>
        </div>
        <div className="card-body">
          {stores.length === 0 ? (
            <div className="empty-state">
              <h3>No stores connected</h3>
              <p>
                Connect your first Shopify store to start syncing products across stores.
              </p>
              <button
                className="btn btn-primary"
                style={{ marginTop: "16px" }}
                onClick={() => setShowAddModal(true)}
              >
                Add Your First Store
              </button>
            </div>
          ) : (
            <ul className="store-list">
              {stores.map((store) => (
                <li key={store.id} className="store-item">
                  <div className="store-info">
                    <h4>
                      {store.name}
                      {store.is_primary ? (
                        <span
                          className="store-status primary"
                          style={{ marginLeft: "8px" }}
                        >
                          Primary
                        </span>
                      ) : null}
                    </h4>
                    <p>{store.shop_domain}</p>
                  </div>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <span className="store-status connected">Connected</span>
                    {!store.is_primary && (
                      <Form method="post" style={{ display: "inline" }}>
                        <input type="hidden" name="intent" value="setPrimary" />
                        <input type="hidden" name="id" value={store.id} />
                        <button
                          type="submit"
                          className="btn btn-secondary btn-sm"
                          disabled={isSubmitting}
                        >
                          Set Primary
                        </button>
                      </Form>
                    )}
                    <Form method="post" style={{ display: "inline" }}>
                      <input type="hidden" name="intent" value="delete" />
                      <input type="hidden" name="id" value={store.id} />
                      <button
                        type="submit"
                        className="btn btn-danger btn-sm"
                        disabled={isSubmitting}
                        onClick={(e) => {
                          if (!confirm("Are you sure you want to remove this store?")) {
                            e.preventDefault();
                          }
                        }}
                      >
                        Remove
                      </button>
                    </Form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {showAddModal && (
        <div className="modal-overlay" onClick={() => setShowAddModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Add Shopify Store</h3>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setShowAddModal(false)}
              >
                ✕
              </button>
            </div>
            <Form method="post" onSubmit={() => setShowAddModal(false)}>
              <div className="modal-body">
                <input type="hidden" name="intent" value="add" />

                <div className="form-group">
                  <label htmlFor="name">Store Name</label>
                  <input
                    type="text"
                    id="name"
                    name="name"
                    placeholder="My Store"
                    required
                  />
                  <p className="help-text">A friendly name for this store</p>
                </div>

                <div className="form-group">
                  <label htmlFor="shopDomain">Shop Domain</label>
                  <input
                    type="text"
                    id="shopDomain"
                    name="shopDomain"
                    placeholder="my-store.myshopify.com"
                    required
                  />
                  <p className="help-text">Your Shopify store domain (e.g., store.myshopify.com)</p>
                </div>

                <div className="form-group">
                  <label htmlFor="accessToken">Access Token</label>
                  <input
                    type="password"
                    id="accessToken"
                    name="accessToken"
                    placeholder="shpat_..."
                    required
                  />
                  <p className="help-text">
                    Your Shopify Admin API access token. Get this from Settings → Apps → Develop apps
                  </p>
                </div>

                <div className="form-group">
                  <label style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <input type="checkbox" name="isPrimary" value="true" />
                    Set as primary store
                  </label>
                  <p className="help-text">
                    The primary store is used as the source when syncing products
                  </p>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowAddModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                  {isSubmitting ? "Connecting..." : "Add Store"}
                </button>
              </div>
            </Form>
          </div>
        </div>
      )}
    </Layout>
  );
}
