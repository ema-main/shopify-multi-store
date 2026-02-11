import { Link, useLocation } from "react-router";
import { Icon } from "@shopify/polaris";
import {
  HomeIcon,
  StoreIcon,
  ProductIcon,
  OrderIcon,
  RefreshIcon,
} from "@shopify/polaris-icons";

interface LayoutProps {
  children: React.ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const location = useLocation();

  const navItems = [
    { to: "/", icon: HomeIcon, label: "Dashboard" },
    { to: "/stores", icon: StoreIcon, label: "Stores" },
    { to: "/products", icon: ProductIcon, label: "Products" },
    { to: "/orders", icon: OrderIcon, label: "Orders" },
    { to: "/sync", icon: RefreshIcon, label: "Sync" },
  ];

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-header">
          <h1>Multi-Store Sync</h1>
          <p>Shopify Management</p>
        </div>
        <nav>
          <ul className="sidebar-nav">
            {navItems.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  className={location.pathname === item.to ? "active" : ""}
                >
                  <Icon source={item.icon} />
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <main className="main-content">{children}</main>
    </div>
  );
}
