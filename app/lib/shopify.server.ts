import type { Store } from "./db.server";

export interface ShopifyProduct {
  id: number;
  title: string;
  body_html: string;
  vendor: string;
  product_type: string;
  handle: string;
  status: string;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  variants: ShopifyVariant[];
  images: ShopifyImage[];
  options: ShopifyOption[];
  tags: string;
}

export interface ShopifyVariant {
  id: number;
  product_id: number;
  title: string;
  price: string;
  sku: string;
  position: number;
  inventory_policy: string;
  compare_at_price: string | null;
  inventory_quantity: number;
  inventory_management: string | null;
  option1: string | null;
  option2: string | null;
  option3: string | null;
  weight: number;
  weight_unit: string;
  requires_shipping: boolean;
  taxable: boolean;
}

export interface ShopifyImage {
  id: number;
  product_id: number;
  position: number;
  src: string;
  alt: string | null;
  width: number;
  height: number;
}

export interface ShopifyOption {
  id: number;
  product_id: number;
  name: string;
  position: number;
  values: string[];
}

export interface ShopifyOrder {
  id: number;
  name: string;
  email: string;
  created_at: string;
  updated_at: string;
  total_price: string;
  subtotal_price: string;
  total_tax: string;
  currency: string;
  financial_status: string;
  fulfillment_status: string | null;
  line_items: ShopifyLineItem[];
  customer: ShopifyCustomer | null;
}

export interface ShopifyLineItem {
  id: number;
  title: string;
  quantity: number;
  price: string;
  sku: string;
  variant_id: number;
  product_id: number;
}

export interface ShopifyCustomer {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
}

export interface ShopifyShop {
  id: number;
  name: string;
  email: string;
  domain: string;
  myshopify_domain: string;
  currency: string;
  money_format: string;
  created_at: string;
  plan_name: string;
}

class ShopifyClient {
  private baseUrl: string;
  private accessToken: string;
  private apiVersion: string;

  constructor(store: Store) {
    this.baseUrl = `https://${store.shop_domain}/admin/api/${store.api_version}`;
    this.accessToken = store.access_token;
    this.apiVersion = store.api_version;
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    
    const response = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Access-Token": this.accessToken,
        ...options.headers,
      },
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Shopify API error (${response.status}): ${error}`);
    }

    return response.json();
  }

  // Shop info
  async getShop(): Promise<ShopifyShop> {
    const data = await this.request<{ shop: ShopifyShop }>("/shop.json");
    return data.shop;
  }

  // Products
  async getProducts(params: {
    limit?: number;
    since_id?: number;
    fields?: string;
    status?: "active" | "draft" | "archived";
  } = {}): Promise<ShopifyProduct[]> {
    const query = new URLSearchParams();
    if (params.limit) query.set("limit", String(params.limit));
    if (params.since_id) query.set("since_id", String(params.since_id));
    if (params.fields) query.set("fields", params.fields);
    if (params.status) query.set("status", params.status);

    const queryString = query.toString();
    const endpoint = `/products.json${queryString ? `?${queryString}` : ""}`;
    
    const data = await this.request<{ products: ShopifyProduct[] }>(endpoint);
    return data.products;
  }

  async getProduct(id: number): Promise<ShopifyProduct> {
    const data = await this.request<{ product: ShopifyProduct }>(`/products/${id}.json`);
    return data.product;
  }

  async createProduct(product: Partial<ShopifyProduct>): Promise<ShopifyProduct> {
    const data = await this.request<{ product: ShopifyProduct }>("/products.json", {
      method: "POST",
      body: JSON.stringify({ product }),
    });
    return data.product;
  }

  async updateProduct(id: number, product: Partial<ShopifyProduct>): Promise<ShopifyProduct> {
    const data = await this.request<{ product: ShopifyProduct }>(`/products/${id}.json`, {
      method: "PUT",
      body: JSON.stringify({ product }),
    });
    return data.product;
  }

  async deleteProduct(id: number): Promise<void> {
    await this.request(`/products/${id}.json`, { method: "DELETE" });
  }

  // Orders
  async getOrders(params: {
    limit?: number;
    status?: "open" | "closed" | "any";
    financial_status?: string;
    fulfillment_status?: string;
    created_at_min?: string;
    created_at_max?: string;
  } = {}): Promise<ShopifyOrder[]> {
    const query = new URLSearchParams();
    if (params.limit) query.set("limit", String(params.limit));
    if (params.status) query.set("status", params.status);
    if (params.financial_status) query.set("financial_status", params.financial_status);
    if (params.fulfillment_status) query.set("fulfillment_status", params.fulfillment_status);
    if (params.created_at_min) query.set("created_at_min", params.created_at_min);
    if (params.created_at_max) query.set("created_at_max", params.created_at_max);

    const queryString = query.toString();
    const endpoint = `/orders.json${queryString ? `?${queryString}` : ""}`;
    
    const data = await this.request<{ orders: ShopifyOrder[] }>(endpoint);
    return data.orders;
  }

  async getOrdersCount(params: {
    status?: "open" | "closed" | "any";
    financial_status?: string;
    created_at_min?: string;
    created_at_max?: string;
  } = {}): Promise<number> {
    const query = new URLSearchParams();
    if (params.status) query.set("status", params.status);
    if (params.financial_status) query.set("financial_status", params.financial_status);
    if (params.created_at_min) query.set("created_at_min", params.created_at_min);
    if (params.created_at_max) query.set("created_at_max", params.created_at_max);

    const queryString = query.toString();
    const endpoint = `/orders/count.json${queryString ? `?${queryString}` : ""}`;
    
    const data = await this.request<{ count: number }>(endpoint);
    return data.count;
  }

  // Inventory
  async updateInventoryLevel(locationId: number, inventoryItemId: number, available: number): Promise<void> {
    await this.request("/inventory_levels/set.json", {
      method: "POST",
      body: JSON.stringify({
        location_id: locationId,
        inventory_item_id: inventoryItemId,
        available,
      }),
    });
  }

  async getLocations(): Promise<{ id: number; name: string; active: boolean }[]> {
    const data = await this.request<{ locations: { id: number; name: string; active: boolean }[] }>(
      "/locations.json"
    );
    return data.locations;
  }
}

export function createShopifyClient(store: Store): ShopifyClient {
  return new ShopifyClient(store);
}

// Sync a product from source to target store
export async function syncProduct(
  sourceStore: Store,
  targetStore: Store,
  productId: number
): Promise<{ success: boolean; message: string; newProductId?: number }> {
  const sourceClient = createShopifyClient(sourceStore);
  const targetClient = createShopifyClient(targetStore);

  try {
    // Get product from source
    const product = await sourceClient.getProduct(productId);

    // Prepare product for target (remove IDs)
    const newProduct: Partial<ShopifyProduct> = {
      title: product.title,
      body_html: product.body_html,
      vendor: product.vendor,
      product_type: product.product_type,
      tags: product.tags,
      status: product.status,
      options: product.options.map((opt) => ({
        name: opt.name,
        values: opt.values,
      })) as ShopifyOption[],
      variants: product.variants.map((v) => ({
        title: v.title,
        price: v.price,
        sku: v.sku,
        compare_at_price: v.compare_at_price,
        weight: v.weight,
        weight_unit: v.weight_unit,
        requires_shipping: v.requires_shipping,
        taxable: v.taxable,
        option1: v.option1,
        option2: v.option2,
        option3: v.option3,
      })) as ShopifyVariant[],
      images: product.images.map((img) => ({
        src: img.src,
        alt: img.alt,
        position: img.position,
      })) as ShopifyImage[],
    };

    // Create product in target
    const created = await targetClient.createProduct(newProduct);

    return {
      success: true,
      message: `Product "${product.title}" synced successfully`,
      newProductId: created.id,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return {
      success: false,
      message: `Failed to sync product: ${message}`,
    };
  }
}

// Bulk update price across stores
export async function bulkUpdatePrice(
  stores: Store[],
  productHandle: string,
  newPrice: string
): Promise<{ storeId: number; success: boolean; message: string }[]> {
  const results: { storeId: number; success: boolean; message: string }[] = [];

  for (const store of stores) {
    const client = createShopifyClient(store);
    try {
      const products = await client.getProducts({ limit: 250 });
      const product = products.find((p) => p.handle === productHandle);

      if (!product) {
        results.push({
          storeId: store.id,
          success: false,
          message: `Product not found in ${store.name}`,
        });
        continue;
      }

      // Update all variants to new price
      await client.updateProduct(product.id, {
        variants: product.variants.map((v) => ({
          id: v.id,
          price: newPrice,
        })) as ShopifyVariant[],
      });

      results.push({
        storeId: store.id,
        success: true,
        message: `Price updated to ${newPrice}`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      results.push({
        storeId: store.id,
        success: false,
        message,
      });
    }
  }

  return results;
}

// Get aggregated order stats across stores
export async function getAggregatedStats(
  stores: Store[]
): Promise<{
  totalOrders: number;
  totalRevenue: number;
  ordersByStore: { storeId: number; storeName: string; orders: number; revenue: number }[];
}> {
  const ordersByStore: { storeId: number; storeName: string; orders: number; revenue: number }[] = [];
  let totalOrders = 0;
  let totalRevenue = 0;

  for (const store of stores) {
    const client = createShopifyClient(store);
    try {
      const orders = await client.getOrders({ limit: 250, status: "any" });
      const revenue = orders.reduce((sum, o) => sum + parseFloat(o.total_price), 0);

      ordersByStore.push({
        storeId: store.id,
        storeName: store.name,
        orders: orders.length,
        revenue,
      });

      totalOrders += orders.length;
      totalRevenue += revenue;
    } catch (error) {
      console.error(`Error fetching orders from ${store.name}:`, error);
      ordersByStore.push({
        storeId: store.id,
        storeName: store.name,
        orders: 0,
        revenue: 0,
      });
    }
  }

  return { totalOrders, totalRevenue, ordersByStore };
}
