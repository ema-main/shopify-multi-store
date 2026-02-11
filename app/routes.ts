import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/_index.tsx"),
  route("stores", "routes/stores.tsx"),
  route("products", "routes/products.tsx"),
  route("orders", "routes/orders.tsx"),
  route("sync", "routes/sync.tsx"),
] satisfies RouteConfig;
