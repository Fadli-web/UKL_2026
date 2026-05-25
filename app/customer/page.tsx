"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";

// ─── Types ────────────────────────────────────────────────────────────────────
interface Category  { id: number; name: string; }
interface MenuItem  { id: number; name: string; price: number; stock: number; isAvailable: boolean; categoryId: number; }
interface CartItem  { menu: MenuItem; quantity: number; }
interface OrderItem { menuId: number; quantity: number; menu?: { name: string; price: number }; }
interface Order     { id: number; status: string; totalPrice: number; createdAt: string; items: OrderItem[]; }

type Tab = "menu" | "cart" | "orders";

// ─── FIX: Image Storage — reactive, shared key with manager ──────────────────
const IMG_KEY = "menu_images"; // same key as manager page

function getMenuImages(): Record<number, string> {
  if (typeof window === "undefined") return {};
  try { return JSON.parse(localStorage.getItem(IMG_KEY) || "{}"); } catch { return {}; }
}

// Hook that re-reads images whenever storage changes (cross-tab sync)
function useMenuImages() {
  const [images, setImages] = useState<Record<number, string>>({});

  const refresh = useCallback(() => {
    setImages(getMenuImages());
  }, []);

  useEffect(() => {
    refresh(); // initial load

    // Listen for changes from manager page (same tab or other tabs)
    const handleStorage = (e: StorageEvent) => {
      if (e.key === IMG_KEY || e.key === null) refresh();
    };
    window.addEventListener("storage", handleStorage);

    // Also poll every 2s as fallback for same-tab updates
    const interval = setInterval(refresh, 2000);

    return () => {
      window.removeEventListener("storage", handleStorage);
      clearInterval(interval);
    };
  }, [refresh]);

  return images;
}

// ─── API Helper ───────────────────────────────────────────────────────────────
function useApi() {
  const getToken = () => typeof window !== "undefined" ? localStorage.getItem("accessToken") || "" : "";
  const h = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` });
  const get  = async (path: string) => { const r = await fetch(`/api/proxy?path=${encodeURIComponent(path)}`, { headers: h() }); if (!r.ok) throw new Error((await r.json()).message || "Gagal"); return r.json(); };
  const post = async (path: string, body: object) => { const r = await fetch(`/api/proxy?path=${encodeURIComponent(path)}`, { method:"POST", headers: h(), body: JSON.stringify(body) }); if (!r.ok) throw new Error((await r.json()).message || "Gagal"); return r.json(); };
  return { get, post };
}

// ─── Toast ────────────────────────────────────────────────────────────────────
function Toast({ msg, type, onDone }: { msg: string; type: "ok"|"err"|"info"; onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 3000); return () => clearTimeout(t); }, []);
  const icons = { ok: "✓", err: "✕", info: "🛒" };
  return <div className={`c-toast c-toast-${type}`}><span className="c-toast-icon">{icons[type]}</span> {msg}</div>;
}

// ─── Modal ────────────────────────────────────────────────────────────────────
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="c-modal-overlay" onClick={onClose}>
      <div className="c-modal-box" onClick={e => e.stopPropagation()}>
        <div className="c-modal-header">
          <h3>{title}</h3>
          <button className="c-modal-close" onClick={onClose}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ─── Menu Card ────────────────────────────────────────────────────────────────
function MenuCard({ item, image, qty, onAdd, onRemove }: {
  item: MenuItem; image?: string; qty: number;
  onAdd: () => void; onRemove: () => void;
}) {
  const unavail = !item.isAvailable || item.stock === 0;
  return (
    <div className={`mc-card ${unavail ? "mc-unavail" : ""}`}>
      <div className="mc-img-wrap">
        {image
          ? <img src={image} alt={item.name} className="mc-img" />
          : (
            <div className="mc-img-ph">
              <div className="mc-img-ph-inner">
                <span className="mc-img-ph-icon">☕</span>
              </div>
            </div>
          )
        }
        <div className="mc-img-overlay" />
        {unavail && <div className="mc-sold-out"><span>Habis</span></div>}
        {item.stock <= 5 && item.isAvailable && item.stock > 0 && (
          <div className="mc-low-stock">Sisa {item.stock}</div>
        )}
        {/* Price tag on image */}
        <div className="mc-price-tag">Rp {item.price.toLocaleString("id-ID")}</div>
      </div>
      <div className="mc-body">
        <h4 className="mc-name">{item.name}</h4>
        <div className="mc-actions">
          {qty === 0 ? (
            <button className="mc-btn-add" disabled={unavail} onClick={onAdd}>
              <span className="mc-btn-plus">+</span> Tambah
            </button>
          ) : (
            <div className="mc-qty-ctrl">
              <button className="mc-qty-btn" onClick={onRemove}>−</button>
              <span className="mc-qty-num">{qty}</span>
              <button className="mc-qty-btn" onClick={onAdd} disabled={qty >= item.stock}>+</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Menu Tab ─────────────────────────────────────────────────────────────────
function MenuTab({ api, cart, onCartChange, toast }: {
  api: ReturnType<typeof useApi>;
  cart: CartItem[];
  onCartChange: (cart: CartItem[]) => void;
  toast: (m: string, t: "ok"|"err"|"info") => void;
}) {
  const [menus, setMenus]       = useState<MenuItem[]>([]);
  const [cats, setCats]         = useState<Category[]>([]);
  const [loading, setLoading]   = useState(true);
  const [search, setSearch]     = useState("");
  const [activeCat, setActiveCat] = useState<number | null>(null);
  const images = useMenuImages(); // FIX: reactive image hook

  useEffect(() => {
    Promise.all([api.get("/menus"), api.get("/categories")])
      .then(([m, c]) => { setMenus(m.data || m); setCats(c.data || c); })
      .catch(() => toast("Gagal memuat menu", "err"))
      .finally(() => setLoading(false));
  }, []);

  const getQty = (id: number) => cart.find(c => c.menu.id === id)?.quantity || 0;

  const addToCart = (item: MenuItem) => {
    const existing = cart.find(c => c.menu.id === item.id);
    if (existing) {
      if (existing.quantity >= item.stock) return;
      onCartChange(cart.map(c => c.menu.id === item.id ? { ...c, quantity: c.quantity + 1 } : c));
    } else {
      onCartChange([...cart, { menu: item, quantity: 1 }]);
      toast(`${item.name} ditambahkan`, "info");
    }
  };

  const removeFromCart = (item: MenuItem) => {
    const existing = cart.find(c => c.menu.id === item.id);
    if (!existing) return;
    if (existing.quantity === 1) onCartChange(cart.filter(c => c.menu.id !== item.id));
    else onCartChange(cart.map(c => c.menu.id === item.id ? { ...c, quantity: c.quantity - 1 } : c));
  };

  const filtered = menus
    .filter(m => activeCat === null || m.categoryId === activeCat)
    .filter(m => m.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="c-tab-content">
      {/* Search */}
      <div className="c-search-bar">
        <span className="c-search-icon">⌕</span>
        <input placeholder="Cari menu favoritmu..." value={search} onChange={e => setSearch(e.target.value)} />
        {search && <button className="c-search-clear" onClick={() => setSearch("")}>✕</button>}
      </div>

      {/* Category filter */}
      <div className="c-cat-bar">
        <button className={`c-cat-chip ${activeCat === null ? "active" : ""}`} onClick={() => setActiveCat(null)}>
          ✦ Semua
        </button>
        {cats.map(c => (
          <button key={c.id} className={`c-cat-chip ${activeCat === c.id ? "active" : ""}`} onClick={() => setActiveCat(c.id)}>
            {c.name}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="c-loader">
          <div className="c-loader-ring" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="c-empty">
          <div className="c-empty-icon">🔍</div>
          <p>Menu tidak ditemukan</p>
        </div>
      ) : (
        <div className="c-menu-grid">
          {filtered.map((m, i) => (
            <MenuCard
              key={m.id}
              item={m}
              image={images[m.id]} // FIX: use reactive images
              qty={getQty(m.id)}
              onAdd={() => addToCart(m)}
              onRemove={() => removeFromCart(m)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Cart Tab ─────────────────────────────────────────────────────────────────
function CartTab({ cart, onCartChange, onCheckout, toast }: {
  cart: CartItem[];
  onCartChange: (cart: CartItem[]) => void;
  onCheckout: () => void;
  toast: (m: string, t: "ok"|"err"|"info") => void;
}) {
  const total = cart.reduce((s, c) => s + c.menu.price * c.quantity, 0);

  const updateQty = (id: number, delta: number) => {
    onCartChange(
      cart.map(c => c.menu.id === id
        ? { ...c, quantity: Math.max(0, Math.min(c.quantity + delta, c.menu.stock)) }
        : c
      ).filter(c => c.quantity > 0)
    );
  };

  const remove = (id: number) => onCartChange(cart.filter(c => c.menu.id !== id));

  if (cart.length === 0) return (
    <div className="c-tab-content">
      <div className="c-empty c-empty-tall">
        <div className="c-empty-blob" />
        <div className="c-empty-icon">🛒</div>
        <p className="c-empty-title">Keranjang masih kosong</p>
        <p className="c-empty-sub">Tambahkan menu favoritmu!</p>
      </div>
    </div>
  );

  return (
    <div className="c-tab-content">
      <div className="c-cart-list">
        {cart.map((c, i) => (
          <div className="c-cart-item" key={c.menu.id} style={{ animationDelay: `${i * 50}ms` }}>
            <div className="c-cart-num">{i + 1}</div>
            <div className="c-cart-info">
              <h4 className="c-cart-name">{c.menu.name}</h4>
              <p className="c-cart-price">Rp {c.menu.price.toLocaleString("id-ID")}</p>
            </div>
            <div className="c-cart-right">
              <div className="mc-qty-ctrl">
                <button className="mc-qty-btn" onClick={() => updateQty(c.menu.id, -1)}>−</button>
                <span className="mc-qty-num">{c.quantity}</span>
                <button className="mc-qty-btn" onClick={() => updateQty(c.menu.id, 1)} disabled={c.quantity >= c.menu.stock}>+</button>
              </div>
              <p className="c-cart-subtotal">Rp {(c.menu.price * c.quantity).toLocaleString("id-ID")}</p>
              <button className="c-cart-del" onClick={() => remove(c.menu.id)}>✕</button>
            </div>
          </div>
        ))}
      </div>

      {/* Summary */}
      <div className="c-cart-summary">
        <div className="c-summary-label">Ringkasan Pesanan</div>
        <div className="c-summary-rows">
          {cart.map(c => (
            <div className="c-summary-row" key={c.menu.id}>
              <span>{c.menu.name} <span className="c-summary-qty">×{c.quantity}</span></span>
              <span>Rp {(c.menu.price * c.quantity).toLocaleString("id-ID")}</span>
            </div>
          ))}
        </div>
        <div className="c-summary-divider" />
        <div className="c-summary-total">
          <span>Total Pembayaran</span>
          <span className="c-total-val">Rp {total.toLocaleString("id-ID")}</span>
        </div>
        <button className="c-btn-checkout" onClick={onCheckout}>
          Pesan Sekarang →
        </button>
        <button className="c-btn-clear" onClick={() => { onCartChange([]); toast("Keranjang dikosongkan", "info"); }}>
          Kosongkan Keranjang
        </button>
      </div>
    </div>
  );
}

// ─── Orders Tab ───────────────────────────────────────────────────────────────
function OrdersTab({ api, refreshTrigger, toast }: {
  api: ReturnType<typeof useApi>;
  refreshTrigger: number;
  toast: (m: string, t: "ok"|"err"|"info") => void;
}) {
  const [orders, setOrders]   = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail]   = useState<Order | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try { const d = await api.get("/orders"); setOrders(d.data || d); }
    catch { toast("Gagal memuat pesanan", "err"); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [refreshTrigger]);

  const statusMeta: Record<string, { cls: string; label: string; dot: string }> = {
    PENDING:   { cls: "s-pending",  label: "Menunggu",   dot: "#fbbf24" },
    COMPLETED: { cls: "s-done",     label: "Selesai",    dot: "#4ade80" },
    CANCELLED: { cls: "s-cancel",   label: "Dibatalkan", dot: "#ff8a95" },
  };

  if (loading) return <div className="c-loader"><div className="c-loader-ring" /></div>;

  if (orders.length === 0) return (
    <div className="c-tab-content">
      <div className="c-empty c-empty-tall">
        <div className="c-empty-icon">📋</div>
        <p className="c-empty-title">Belum ada pesanan</p>
        <p className="c-empty-sub">Pesananmu akan muncul di sini</p>
      </div>
    </div>
  );

  return (
    <div className="c-tab-content">
      <div className="c-orders-header">
        <div>
          <h2 className="c-section-title">Riwayat Pesanan</h2>
          <p className="c-section-sub">{orders.length} pesanan tercatat</p>
        </div>
        <button className="c-refresh-btn" onClick={load}>↻ Refresh</button>
      </div>

      <div className="c-orders-list">
        {orders.map((o, i) => {
          const meta = statusMeta[o.status] || { cls: "", label: o.status, dot: "#888" };
          return (
            <div className="c-order-card" key={o.id} style={{ animationDelay: `${i * 40}ms` }}>
              <div className="c-order-accent" style={{ background: meta.dot }} />
              <div className="c-order-inner">
                <div className="c-order-top">
                  <div>
                    <span className="c-order-id">Pesanan #{o.id}</span>
                    <span className="c-order-time">{new Date(o.createdAt).toLocaleString("id-ID", { dateStyle:"short", timeStyle:"short" })}</span>
                  </div>
                  <span className={`c-status-chip ${meta.cls}`}>
                    <span className="c-status-dot" style={{ background: meta.dot }} />
                    {meta.label}
                  </span>
                </div>

                <div className="c-order-items-preview">
                  {(o.items||[]).slice(0, 3).map((it, j) => (
                    <span key={j} className="c-item-tag">
                      {it.menu?.name || `Menu #${it.menuId}`} ×{it.quantity}
                    </span>
                  ))}
                  {(o.items||[]).length > 3 && (
                    <span className="c-item-tag c-item-more">+{o.items.length - 3} lagi</span>
                  )}
                </div>

                <div className="c-order-bottom">
                  <span className="c-order-total">Rp {Number(o.totalPrice).toLocaleString("id-ID")}</span>
                  <button className="c-detail-btn" onClick={() => setDetail(o)}>Lihat Detail →</button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {detail && (
        <Modal title={`Detail Pesanan #${detail.id}`} onClose={() => setDetail(null)}>
          <div className="c-detail-wrap">
            <div className="c-detail-row">
              <span>Status</span>
              <span className={`c-status-chip ${statusMeta[detail.status]?.cls || ""}`}>
                <span className="c-status-dot" style={{ background: statusMeta[detail.status]?.dot }} />
                {statusMeta[detail.status]?.label || detail.status}
              </span>
            </div>
            <div className="c-detail-row">
              <span>Waktu</span>
              <span>{new Date(detail.createdAt).toLocaleString("id-ID")}</span>
            </div>
            <div className="c-detail-divider" />
            <p className="c-detail-subtitle">Item Pesanan</p>
            {(detail.items||[]).map((it, i) => (
              <div className="c-detail-item" key={i}>
                <span className="c-di-name">{it.menu?.name || `Menu #${it.menuId}`}</span>
                <span className="c-di-qty">×{it.quantity}</span>
                <span className="c-di-price">Rp {((it.menu?.price||0)*it.quantity).toLocaleString("id-ID")}</span>
              </div>
            ))}
            <div className="c-detail-divider" />
            <div className="c-detail-total">
              <span>Total</span>
              <strong>Rp {Number(detail.totalPrice).toLocaleString("id-ID")}</strong>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ─── Checkout Modal ───────────────────────────────────────────────────────────
function CheckoutModal({ cart, onConfirm, onClose, loading }: {
  cart: CartItem[];
  onConfirm: () => void;
  onClose: () => void;
  loading: boolean;
}) {
  const total = cart.reduce((s, c) => s + c.menu.price * c.quantity, 0);
  return (
    <Modal title="Konfirmasi Pesanan" onClose={onClose}>
      <div className="c-checkout-wrap">
        <p className="c-checkout-sub">Periksa kembali pesananmu sebelum melanjutkan</p>
        <div className="c-checkout-items">
          {cart.map((c, i) => (
            <div className="c-co-item" key={i}>
              <span className="c-co-dot" />
              <span className="c-co-name">{c.menu.name}</span>
              <span className="c-co-qty">×{c.quantity}</span>
              <span className="c-co-price">Rp {(c.menu.price*c.quantity).toLocaleString("id-ID")}</span>
            </div>
          ))}
        </div>
        <div className="c-co-total">
          <span>Total Pembayaran</span>
          <strong>Rp {total.toLocaleString("id-ID")}</strong>
        </div>
        <div className="c-co-actions">
          <button className="c-btn-ghost" onClick={onClose} disabled={loading}>Batal</button>
          <button className="c-btn-order" onClick={onConfirm} disabled={loading}>
            {loading ? <span className="c-spinner-sm" /> : "Konfirmasi Pesanan →"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Main Customer Page ───────────────────────────────────────────────────────
export default function CustomerPage() {
  const router  = useRouter();
  const api     = useApi();
  const [tab, setTab]             = useState<Tab>("menu");
  const [cart, setCart]           = useState<CartItem[]>([]);
  const [toast, setToast]         = useState<{ msg: string; type: "ok"|"err"|"info" } | null>(null);
  const [showCheckout, setShowCheckout] = useState(false);
  const [ordering, setOrdering]   = useState(false);
  const [orderRefresh, setOrderRefresh] = useState(0);

  const username = typeof window !== "undefined" ? localStorage.getItem("username") || "Customer" : "Customer";

  useEffect(() => {
    const token = localStorage.getItem("accessToken");
    const role  = localStorage.getItem("userRole");
    if (!token || role !== "CUSTOMER") router.replace("/auth/login");
  }, []);

  const showToast = (msg: string, type: "ok"|"err"|"info") => setToast({ msg, type });
  const logout = () => { localStorage.clear(); router.replace("/auth/login"); };

  const cartCount = cart.reduce((s, c) => s + c.quantity, 0);
  const cartTotal = cart.reduce((s, c) => s + c.menu.price * c.quantity, 0);

  const doCheckout = async () => {
    setOrdering(true);
    try {
      await api.post("/orders", {
        items: cart.map(c => ({ menuId: c.menu.id, quantity: c.quantity }))
      });
      setCart([]);
      setShowCheckout(false);
      setTab("orders");
      setOrderRefresh(x => x + 1);
      showToast("Pesanan berhasil dibuat! 🎉", "ok");
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : "Gagal membuat pesanan", "err");
    } finally {
      setOrdering(false);
    }
  };

  const navItems: { key: Tab; icon: string; label: string }[] = [
    { key: "menu",   icon: "☕", label: "Menu"      },
    { key: "cart",   icon: "🛒", label: "Keranjang" },
    { key: "orders", icon: "📋", label: "Pesanan"   },
  ];

  const heroContent = {
    menu:   { title: "Menu Kami",    sub: "Pilih menu favoritmu" },
    cart:   { title: "Keranjang",    sub: cartCount > 0 ? `${cartCount} item · Rp ${cartTotal.toLocaleString("id-ID")}` : "Keranjang kosong" },
    orders: { title: "Pesananku",    sub: "Pantau status pesananmu" },
  };

  return (
    <div className="c-root">
      {/* ── Ambient background blobs ── */}
      <div className="c-bg-blob c-bg-blob-1" />
      <div className="c-bg-blob c-bg-blob-2" />
      <div className="c-bg-blob c-bg-blob-3" />

      {/* ── Top Header ── */}
      <header className="c-header">
        <div className="c-header-left">
          <div className="c-logo">
            <span className="c-logo-icon">☕</span>
          </div>
          <div className="c-header-brand-wrap">
            <p className="c-header-brand">Café POS</p>
            <p className="c-header-user">Halo, <strong>{username}</strong></p>
          </div>
        </div>

        <nav className="c-nav-desktop">
          {navItems.map(n => (
            <button key={n.key} className={`c-nav-btn ${tab===n.key?"active":""}`} onClick={() => setTab(n.key)}>
              <span className="c-nav-icon">{n.icon}</span>
              {n.label}
              {n.key === "cart" && cartCount > 0 && <span className="c-badge">{cartCount}</span>}
            </button>
          ))}
        </nav>

        <button className="c-logout-btn" onClick={logout}>Keluar</button>
      </header>

      {/* ── Hero Section ── */}
      <div className="c-hero">
        <div className="c-hero-inner">
          <h1 className="c-hero-title">{heroContent[tab].title}</h1>
          <p className="c-hero-sub">{heroContent[tab].sub}</p>
        </div>
        <div className="c-hero-line" />
      </div>

      {/* ── Page Content ── */}
      <main className="c-main">
        {tab === "menu"   && <MenuTab   api={api} cart={cart} onCartChange={setCart} toast={showToast} />}
        {tab === "cart"   && <CartTab   cart={cart} onCartChange={setCart} onCheckout={() => setShowCheckout(true)} toast={showToast} />}
        {tab === "orders" && <OrdersTab api={api} refreshTrigger={orderRefresh} toast={showToast} />}
      </main>

      {/* ── Mobile Bottom Nav ── */}
      <nav className="c-bottom-nav">
        {navItems.map(n => (
          <button key={n.key} className={`c-bottom-btn ${tab===n.key?"active":""}`} onClick={() => setTab(n.key)}>
            <span className="c-bottom-icon">{n.icon}</span>
            <span className="c-bottom-label">{n.label}</span>
            {n.key === "cart" && cartCount > 0 && <span className="c-bottom-badge">{cartCount}</span>}
          </button>
        ))}
      </nav>

      {/* ── Floating Cart Button (mobile, menu tab only) ── */}
      {tab === "menu" && cartCount > 0 && (
        <button className="c-float-cart" onClick={() => setTab("cart")}>
          <span>🛒</span>
          <span>{cartCount} item</span>
          <span className="c-float-divider">·</span>
          <span>Rp {cartTotal.toLocaleString("id-ID")}</span>
          <span className="c-float-arrow">→</span>
        </button>
      )}

      {/* ── Checkout Modal ── */}
      {showCheckout && (
        <CheckoutModal
          cart={cart}
          onConfirm={doCheckout}
          onClose={() => setShowCheckout(false)}
          loading={ordering}
        />
      )}

      {toast && <Toast msg={toast.msg} type={toast.type} onDone={() => setToast(null)} />}

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,600;1,400&family=Outfit:wght@300;400;500;600&display=swap');

        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        html { scroll-behavior: smooth; }

        /* ── Root ── */
        .c-root {
          min-height: 100vh;
          background: #0a090f;
          font-family: 'Outfit', sans-serif;
          color: #e8e2d6;
          display: flex;
          flex-direction: column;
          position: relative;
          overflow-x: hidden;
        }

        /* ── Ambient Blobs ── */
        .c-bg-blob {
          position: fixed;
          border-radius: 50%;
          filter: blur(80px);
          pointer-events: none;
          z-index: 0;
          opacity: 0.35;
        }
        .c-bg-blob-1 {
          width: 500px; height: 500px;
          background: radial-gradient(circle, #7c3a1a 0%, transparent 70%);
          top: -150px; left: -150px;
        }
        .c-bg-blob-2 {
          width: 400px; height: 400px;
          background: radial-gradient(circle, #3a2a0a 0%, transparent 70%);
          top: 40%; right: -100px;
        }
        .c-bg-blob-3 {
          width: 300px; height: 300px;
          background: radial-gradient(circle, #1a0a2e 0%, transparent 70%);
          bottom: 100px; left: 30%;
        }

        /* ── Header ── */
        .c-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 16px 36px;
          background: rgba(10, 9, 15, 0.8);
          border-bottom: 1px solid rgba(255,255,255,.06);
          backdrop-filter: blur(20px);
          position: sticky;
          top: 0;
          z-index: 40;
        }
        .c-header-left { display: flex; align-items: center; gap: 14px; }
        .c-logo {
          width: 44px; height: 44px;
          background: linear-gradient(135deg, #8b5e2a, #d4a04a);
          border-radius: 14px;
          display: flex; align-items: center; justify-content: center;
          font-size: 22px;
          box-shadow: 0 4px 16px rgba(140, 90, 40, 0.4);
          flex-shrink: 0;
        }
        .c-header-brand { font-family: 'Playfair Display', serif; font-size: 18px; color: #f0e8d8; line-height: 1.1; }
        .c-header-user { font-size: 12px; color: rgba(255,255,255,.35); margin-top: 2px; }
        .c-header-user strong { color: rgba(212, 160, 74, 0.8); }

        /* Desktop nav */
        .c-nav-desktop { display: flex; gap: 4px; }
        .c-nav-btn {
          display: flex; align-items: center; gap: 8px;
          padding: 9px 18px; border-radius: 12px;
          border: 1px solid transparent;
          background: none;
          color: rgba(255,255,255,.4);
          font-family: 'Outfit', sans-serif; font-size: 14px; font-weight: 500;
          cursor: pointer;
          transition: all .2s;
          position: relative;
        }
        .c-nav-btn:hover { background: rgba(255,255,255,.05); color: rgba(255,255,255,.75); }
        .c-nav-btn.active {
          background: rgba(140, 90, 40, 0.15);
          border-color: rgba(140, 90, 40, 0.3);
          color: #d4a04a;
        }
        .c-nav-icon { font-size: 16px; }
        .c-badge {
          background: #d4a04a;
          color: #1a0d00;
          border-radius: 20px;
          padding: 1px 7px;
          font-size: 11px;
          font-weight: 700;
          min-width: 20px;
          text-align: center;
        }
        .c-logout-btn {
          padding: 8px 16px;
          border-radius: 10px;
          border: 1px solid rgba(255,255,255,.08);
          background: none;
          color: rgba(255,255,255,.3);
          font-family: 'Outfit', sans-serif; font-size: 13px;
          cursor: pointer;
          transition: all .2s;
        }
        .c-logout-btn:hover { color: #ff9a9a; border-color: rgba(220, 60, 60, .3); }

        /* ── Hero ── */
        .c-hero {
          padding: 36px 36px 0;
          position: relative;
          z-index: 1;
        }
        .c-hero-title {
          font-family: 'Playfair Display', serif;
          font-size: 42px;
          font-weight: 600;
          color: #f0e8d8;
          letter-spacing: -0.5px;
          line-height: 1.1;
        }
        .c-hero-sub {
          font-size: 14px;
          color: rgba(255,255,255,.35);
          margin-top: 8px;
        }
        .c-hero-line {
          height: 1px;
          background: linear-gradient(90deg, rgba(140,90,40,.4) 0%, transparent 60%);
          margin-top: 24px;
        }

        /* ── Main ── */
        .c-main {
          flex: 1;
          padding: 28px 36px 120px;
          max-width: 1280px;
          width: 100%;
          margin: 0 auto;
          position: relative;
          z-index: 1;
        }

        /* Tab content */
        .c-tab-content { animation: cFadeUp .3s ease; }
        @keyframes cFadeUp { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }

        /* ── Search ── */
        .c-search-bar {
          display: flex; align-items: center; gap: 12px;
          background: rgba(255,255,255,.04);
          border: 1px solid rgba(255,255,255,.08);
          border-radius: 14px;
          padding: 13px 18px;
          margin-bottom: 18px;
          transition: border-color .2s;
        }
        .c-search-bar:focus-within { border-color: rgba(140, 90, 40, .4); }
        .c-search-icon { font-size: 20px; color: rgba(255,255,255,.25); }
        .c-search-bar input {
          background: none; border: none; outline: none;
          font-family: 'Outfit', sans-serif; font-size: 14px;
          color: #e8e2d6; flex: 1;
        }
        .c-search-bar input::placeholder { color: rgba(255,255,255,.2); }
        .c-search-clear {
          background: none; border: none;
          color: rgba(255,255,255,.25); cursor: pointer; font-size: 13px;
          padding: 3px 7px; border-radius: 6px;
          transition: all .15s;
        }
        .c-search-clear:hover { color: rgba(255,255,255,.6); background: rgba(255,255,255,.07); }

        /* ── Category chips ── */
        .c-cat-bar {
          display: flex; gap: 8px;
          margin-bottom: 28px;
          overflow-x: auto;
          padding-bottom: 4px;
          scrollbar-width: none;
        }
        .c-cat-bar::-webkit-scrollbar { display: none; }
        .c-cat-chip {
          padding: 7px 18px;
          border-radius: 30px;
          border: 1px solid rgba(255,255,255,.09);
          background: rgba(255,255,255,.03);
          color: rgba(255,255,255,.4);
          font-family: 'Outfit', sans-serif; font-size: 13px; font-weight: 500;
          cursor: pointer; transition: all .2s;
          white-space: nowrap; flex-shrink: 0;
          letter-spacing: 0.2px;
        }
        .c-cat-chip:hover { color: rgba(255,255,255,.7); border-color: rgba(255,255,255,.18); }
        .c-cat-chip.active {
          background: linear-gradient(135deg, rgba(140,90,40,.25), rgba(140,90,40,.12));
          border-color: rgba(140, 90, 40, .45);
          color: #d4a04a;
          font-weight: 600;
        }

        /* ── Menu Grid ── */
        .c-menu-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
          gap: 18px;
        }

        /* ── Menu Card ── */
        .mc-card {
          background: rgba(255,255,255,.025);
          border: 1px solid rgba(255,255,255,.07);
          border-radius: 20px;
          overflow: hidden;
          display: flex; flex-direction: column;
          transition: all .3s cubic-bezier(.25, .8, .25, 1);
          animation: cFadeUp .4s ease both;
          cursor: default;
        }
        .mc-card:hover {
          border-color: rgba(140, 90, 40, .35);
          transform: translateY(-5px);
          box-shadow: 0 16px 48px rgba(0,0,0,.4), 0 0 0 1px rgba(140,90,40,.1);
        }
        .mc-unavail { opacity: .5; }

        /* Card image */
        .mc-img-wrap {
          position: relative; height: 160px;
          overflow: hidden; flex-shrink: 0;
        }
        .mc-img {
          width: 100%; height: 100%;
          object-fit: cover;
          transition: transform .5s ease;
        }
        .mc-card:hover .mc-img { transform: scale(1.08); }
        .mc-img-ph {
          width: 100%; height: 100%;
          background: linear-gradient(135deg, #1a1208, #0f0c08);
          display: flex; align-items: center; justify-content: center;
        }
        .mc-img-ph-inner {
          width: 64px; height: 64px;
          background: rgba(140, 90, 40, .1);
          border-radius: 50%;
          display: flex; align-items: center; justify-content: center;
          border: 1px solid rgba(140, 90, 40, .2);
        }
        .mc-img-ph-icon { font-size: 28px; opacity: 0.5; }
        .mc-img-overlay {
          position: absolute; inset: 0;
          background: linear-gradient(to top, rgba(0,0,0,.7) 0%, transparent 50%);
          pointer-events: none;
        }
        .mc-sold-out {
          position: absolute; inset: 0;
          background: rgba(0,0,0,.6);
          display: flex; align-items: center; justify-content: center;
          backdrop-filter: blur(2px);
        }
        .mc-sold-out span {
          font-size: 12px; font-weight: 700;
          color: rgba(255,255,255,.6);
          letter-spacing: 2px; text-transform: uppercase;
          border: 1px solid rgba(255,255,255,.2);
          padding: 4px 12px; border-radius: 6px;
        }
        .mc-low-stock {
          position: absolute; top: 10px; left: 10px;
          background: rgba(251, 191, 36, .2);
          border: 1px solid rgba(251, 191, 36, .35);
          border-radius: 8px;
          padding: 3px 9px;
          font-size: 11px; color: #fbbf24; font-weight: 600;
          backdrop-filter: blur(6px);
        }
        .mc-price-tag {
          position: absolute; bottom: 10px; left: 12px;
          font-family: 'Outfit', sans-serif;
          font-size: 15px; font-weight: 700;
          color: #f0c060;
          text-shadow: 0 1px 4px rgba(0,0,0,.6);
        }

        /* Card body */
        .mc-body {
          padding: 14px 14px 14px;
          display: flex; flex-direction: column; gap: 10px; flex: 1;
        }
        .mc-name { font-size: 14.5px; font-weight: 600; color: #f0e8d8; line-height: 1.3; }

        /* Buttons */
        .mc-btn-add {
          width: 100%; padding: 10px;
          background: linear-gradient(135deg, #7c4a1a, #c8923a);
          border: none; border-radius: 10px;
          font-family: 'Outfit', sans-serif; font-size: 13.5px; font-weight: 600;
          color: #fff8ee;
          cursor: pointer; transition: all .2s;
          display: flex; align-items: center; justify-content: center; gap: 6px;
        }
        .mc-btn-add:hover { transform: translateY(-1px); box-shadow: 0 6px 20px rgba(140, 90, 40, .4); }
        .mc-btn-add:disabled { opacity: .4; cursor: not-allowed; transform: none; box-shadow: none; }
        .mc-btn-plus { font-size: 18px; line-height: 1; }

        .mc-qty-ctrl {
          display: flex; align-items: center;
          background: rgba(255,255,255,.06);
          border: 1px solid rgba(255,255,255,.1);
          border-radius: 10px; overflow: hidden;
          width: 100%;
        }
        .mc-qty-btn {
          flex: 1; padding: 10px;
          background: none; border: none;
          color: #d4a04a; font-size: 18px; font-weight: 700;
          cursor: pointer; transition: background .15s; line-height: 1;
        }
        .mc-qty-btn:hover { background: rgba(140, 90, 40, .15); }
        .mc-qty-btn:disabled { opacity: .3; cursor: not-allowed; }
        .mc-qty-num {
          flex: 1; text-align: center;
          font-size: 15px; font-weight: 700; color: #f0e8d8;
        }

        /* ── Cart ── */
        .c-cart-list { display: flex; flex-direction: column; gap: 10px; margin-bottom: 24px; }
        .c-cart-item {
          display: flex; align-items: center; gap: 14px;
          background: rgba(255,255,255,.03);
          border: 1px solid rgba(255,255,255,.07);
          border-radius: 16px; padding: 16px 18px;
          animation: cFadeUp .3s ease both;
          transition: border-color .2s;
        }
        .c-cart-item:hover { border-color: rgba(140, 90, 40, .25); }
        .c-cart-num {
          width: 26px; height: 26px;
          background: rgba(140, 90, 40, .15);
          border-radius: 50%;
          display: flex; align-items: center; justify-content: center;
          font-size: 12px; font-weight: 700; color: #d4a04a;
          flex-shrink: 0;
        }
        .c-cart-info { flex: 1; min-width: 0; }
        .c-cart-name { font-size: 14.5px; font-weight: 600; color: #f0e8d8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .c-cart-price { font-size: 12px; color: rgba(255,255,255,.3); margin-top: 3px; }
        .c-cart-right { display: flex; align-items: center; gap: 14px; flex-shrink: 0; }
        .c-cart-subtotal { font-size: 14px; font-weight: 700; color: #c8923a; min-width: 100px; text-align: right; }
        .c-cart-del {
          background: none; border: none;
          color: rgba(255,255,255,.2); cursor: pointer; font-size: 14px;
          padding: 4px; transition: color .15s;
        }
        .c-cart-del:hover { color: #ff9a9a; }

        /* Cart summary */
        .c-cart-summary {
          background: rgba(255,255,255,.025);
          border: 1px solid rgba(255,255,255,.07);
          border-radius: 20px; padding: 24px 28px;
        }
        .c-summary-label {
          font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px;
          color: rgba(255,255,255,.25); margin-bottom: 16px; font-weight: 600;
        }
        .c-summary-rows { display: flex; flex-direction: column; gap: 10px; margin-bottom: 16px; }
        .c-summary-row {
          display: flex; justify-content: space-between;
          font-size: 13.5px; color: rgba(255,255,255,.45);
        }
        .c-summary-qty { color: rgba(255,255,255,.3); }
        .c-summary-divider { height: 1px; background: rgba(255,255,255,.06); margin: 16px 0; }
        .c-summary-total {
          display: flex; justify-content: space-between; align-items: center;
          margin-bottom: 20px;
        }
        .c-summary-total span { font-size: 14px; color: rgba(255,255,255,.4); }
        .c-total-val {
          font-family: 'Playfair Display', serif;
          font-size: 28px; font-weight: 600; color: #d4a04a;
        }
        .c-btn-checkout {
          width: 100%; padding: 15px;
          background: linear-gradient(135deg, #7c4a1a, #c8923a);
          border: none; border-radius: 14px;
          font-family: 'Outfit', sans-serif; font-size: 15px; font-weight: 700;
          color: #fff8ee; cursor: pointer; transition: all .25s;
          margin-bottom: 10px;
          letter-spacing: 0.3px;
        }
        .c-btn-checkout:hover { transform: translateY(-2px); box-shadow: 0 8px 28px rgba(140, 90, 40, .45); }
        .c-btn-clear {
          width: 100%; padding: 11px;
          background: none; border: 1px solid rgba(255,255,255,.08);
          border-radius: 12px;
          font-family: 'Outfit', sans-serif; font-size: 13.5px;
          color: rgba(255,255,255,.3); cursor: pointer; transition: all .2s;
        }
        .c-btn-clear:hover { border-color: rgba(220, 60, 60, .3); color: #ff9a9a; }

        /* ── Orders ── */
        .c-orders-header {
          display: flex; justify-content: space-between; align-items: flex-start;
          margin-bottom: 24px;
        }
        .c-section-title {
          font-family: 'Playfair Display', serif;
          font-size: 24px; font-weight: 600; color: #f0e8d8;
        }
        .c-section-sub { font-size: 13px; color: rgba(255,255,255,.3); margin-top: 4px; }
        .c-refresh-btn {
          padding: 8px 16px; border-radius: 10px;
          border: 1px solid rgba(255,255,255,.09);
          background: rgba(255,255,255,.04);
          color: rgba(255,255,255,.45);
          font-family: 'Outfit', sans-serif; font-size: 13px;
          cursor: pointer; transition: all .2s;
        }
        .c-refresh-btn:hover { color: #fff; }

        .c-orders-list { display: flex; flex-direction: column; gap: 12px; }
        .c-order-card {
          display: flex;
          background: rgba(255,255,255,.025);
          border: 1px solid rgba(255,255,255,.07);
          border-radius: 18px; overflow: hidden;
          animation: cFadeUp .35s ease both;
          transition: border-color .2s, transform .2s;
        }
        .c-order-card:hover { border-color: rgba(140, 90, 40, .25); transform: translateX(3px); }
        .c-order-accent { width: 4px; flex-shrink: 0; }
        .c-order-inner { flex: 1; padding: 18px 20px; display: flex; flex-direction: column; gap: 12px; }

        .c-order-top { display: flex; justify-content: space-between; align-items: flex-start; }
        .c-order-id {
          font-family: 'Playfair Display', serif;
          font-size: 16px; font-weight: 600; color: #c8923a;
          display: block;
        }
        .c-order-time { font-size: 12px; color: rgba(255,255,255,.25); margin-top: 3px; display: block; }

        .c-status-chip {
          display: flex; align-items: center; gap: 6px;
          border-radius: 8px; padding: 4px 12px;
          font-size: 12px; font-weight: 600;
        }
        .c-status-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }
        .s-pending  { background: rgba(251,191,36,.1);  color: #fbbf24; border: 1px solid rgba(251,191,36,.2); }
        .s-done     { background: rgba(34,197,94,.08);  color: #4ade80; border: 1px solid rgba(34,197,94,.18); }
        .s-cancel   { background: rgba(220,53,69,.08);  color: #ff9a9a; border: 1px solid rgba(220,53,69,.18); }

        .c-order-items-preview { display: flex; flex-wrap: wrap; gap: 6px; }
        .c-item-tag {
          background: rgba(255,255,255,.04);
          border: 1px solid rgba(255,255,255,.07);
          border-radius: 7px; padding: 3px 10px;
          font-size: 12px; color: rgba(255,255,255,.4);
        }
        .c-item-more { color: rgba(255,255,255,.25); font-style: italic; }

        .c-order-bottom { display: flex; justify-content: space-between; align-items: center; }
        .c-order-total {
          font-family: 'Playfair Display', serif;
          font-size: 20px; font-weight: 600; color: #d4a04a;
        }
        .c-detail-btn {
          padding: 7px 14px; border-radius: 9px;
          border: 1px solid rgba(140, 90, 40, .25);
          background: rgba(140, 90, 40, .08);
          color: #c8923a;
          font-family: 'Outfit', sans-serif; font-size: 13px;
          cursor: pointer; transition: all .2s;
        }
        .c-detail-btn:hover { background: rgba(140, 90, 40, .18); }

        /* Order detail modal */
        .c-detail-wrap { display: flex; flex-direction: column; gap: 10px; }
        .c-detail-row {
          display: flex; justify-content: space-between; align-items: center;
          font-size: 14px; padding: 6px 0;
          color: rgba(255,255,255,.6);
        }
        .c-detail-row span:first-child { color: rgba(255,255,255,.35); }
        .c-detail-divider { height: 1px; background: rgba(255,255,255,.07); margin: 6px 0; }
        .c-detail-subtitle {
          font-size: 11px; text-transform: uppercase; letter-spacing: 1.2px;
          color: rgba(255,255,255,.25); font-weight: 600;
        }
        .c-detail-item {
          display: flex; align-items: center; gap: 10px;
          padding: 10px 14px;
          background: rgba(255,255,255,.03);
          border-radius: 10px;
        }
        .c-di-name { flex: 1; font-size: 13.5px; color: #f0e8d8; }
        .c-di-qty { font-size: 13px; color: rgba(255,255,255,.35); }
        .c-di-price { font-size: 13.5px; font-weight: 600; color: #c8923a; }
        .c-detail-total { display: flex; justify-content: space-between; align-items: center; padding-top: 4px; }
        .c-detail-total span { font-size: 14px; color: rgba(255,255,255,.35); }
        .c-detail-total strong { font-family: 'Playfair Display', serif; font-size: 24px; color: #d4a04a; }

        /* Checkout modal */
        .c-checkout-wrap { display: flex; flex-direction: column; gap: 16px; }
        .c-checkout-sub { font-size: 13.5px; color: rgba(255,255,255,.35); }
        .c-checkout-items {
          display: flex; flex-direction: column; gap: 10px;
          background: rgba(255,255,255,.03);
          border-radius: 14px; padding: 14px 16px;
        }
        .c-co-item { display: flex; align-items: center; gap: 10px; font-size: 13.5px; }
        .c-co-dot { width: 5px; height: 5px; border-radius: 50%; background: #d4a04a; flex-shrink: 0; }
        .c-co-name { flex: 1; color: #f0e8d8; }
        .c-co-qty { color: rgba(255,255,255,.35); }
        .c-co-price { color: #c8923a; font-weight: 600; }
        .c-co-total {
          display: flex; justify-content: space-between; align-items: center;
          padding: 14px 0; border-top: 1px solid rgba(255,255,255,.08);
        }
        .c-co-total span { font-size: 14px; color: rgba(255,255,255,.35); }
        .c-co-total strong { font-family: 'Playfair Display', serif; font-size: 26px; color: #d4a04a; }
        .c-co-actions { display: flex; gap: 10px; }
        .c-btn-ghost {
          flex: 1; padding: 12px;
          background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.1);
          border-radius: 12px; color: rgba(255,255,255,.5);
          font-family: 'Outfit', sans-serif; font-size: 14px;
          cursor: pointer; transition: all .2s;
        }
        .c-btn-ghost:hover { background: rgba(255,255,255,.1); color: #fff; }
        .c-btn-ghost:disabled { opacity: .5; cursor: not-allowed; }
        .c-btn-order {
          flex: 2; padding: 12px;
          background: linear-gradient(135deg, #7c4a1a, #c8923a);
          border: none; border-radius: 12px;
          font-family: 'Outfit', sans-serif; font-size: 14px; font-weight: 700;
          color: #fff8ee; cursor: pointer; transition: all .2s;
          display: flex; align-items: center; justify-content: center; gap: 8px;
        }
        .c-btn-order:hover { transform: translateY(-1px); box-shadow: 0 6px 20px rgba(140, 90, 40, .4); }
        .c-btn-order:disabled { opacity: .6; cursor: not-allowed; transform: none; }

        /* ── Modal ── */
        .c-modal-overlay {
          position: fixed; inset: 0;
          background: rgba(0,0,0,.7);
          backdrop-filter: blur(8px);
          display: flex; align-items: center; justify-content: center;
          z-index: 100; padding: 20px;
          animation: cFadeIn .2s ease;
        }
        @keyframes cFadeIn { from { opacity: 0; } to { opacity: 1; } }
        .c-modal-box {
          background: #131118;
          border: 1px solid rgba(255,255,255,.09);
          border-radius: 22px; padding: 30px;
          width: 100%; max-width: 460px; max-height: 90vh;
          overflow-y: auto;
          animation: cSlideUp .28s cubic-bezier(.34, 1.4, .64, 1);
        }
        @keyframes cSlideUp { from { transform: translateY(24px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        .c-modal-header {
          display: flex; justify-content: space-between; align-items: center;
          margin-bottom: 22px;
        }
        .c-modal-header h3 { font-family: 'Playfair Display', serif; font-size: 20px; font-weight: 600; color: #f0e8d8; }
        .c-modal-close {
          background: rgba(255,255,255,.06); border: none;
          color: rgba(255,255,255,.4); cursor: pointer; font-size: 16px;
          width: 32px; height: 32px; border-radius: 50%;
          display: flex; align-items: center; justify-content: center;
          transition: all .15s;
        }
        .c-modal-close:hover { background: rgba(255,255,255,.12); color: rgba(255,255,255,.8); }

        /* ── Toast ── */
        .c-toast {
          position: fixed; bottom: 88px; right: 24px;
          padding: 12px 18px;
          border-radius: 14px;
          font-size: 14px; font-weight: 500;
          z-index: 200;
          animation: cSlideInR .3s ease;
          box-shadow: 0 8px 32px rgba(0,0,0,.4);
          max-width: 320px;
          display: flex; align-items: center; gap: 8px;
        }
        .c-toast-ok  { background: rgba(20, 40, 20, .95); border: 1px solid rgba(34,197,94,.25); color: #4ade80; }
        .c-toast-err { background: rgba(40, 15, 15, .95); border: 1px solid rgba(220,53,69,.25); color: #ff9a9a; }
        .c-toast-info { background: rgba(25, 18, 10, .95); border: 1px solid rgba(140,90,40,.35); color: #d4a04a; }
        .c-toast-icon { font-style: normal; }
        @keyframes cSlideInR { from { transform: translateX(50px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }

        /* ── Loader ── */
        .c-loader { display: flex; justify-content: center; padding: 80px; }
        .c-loader-ring {
          width: 40px; height: 40px;
          border-radius: 50%;
          border: 3px solid rgba(140, 90, 40, .15);
          border-top-color: #c8923a;
          animation: cSpin .7s linear infinite;
        }
        .c-spinner-sm {
          display: inline-block; width: 16px; height: 16px;
          border: 2px solid rgba(255,255,255,.2);
          border-top-color: #fff8ee;
          border-radius: 50%;
          animation: cSpin .7s linear infinite;
        }
        @keyframes cSpin { to { transform: rotate(360deg); } }

        /* ── Empty ── */
        .c-empty {
          text-align: center; padding: 40px 20px;
          display: flex; flex-direction: column; align-items: center; gap: 10px;
        }
        .c-empty-tall { padding-top: 80px; }
        .c-empty-blob {
          width: 120px; height: 120px;
          background: radial-gradient(circle, rgba(140,90,40,.12), transparent);
          border-radius: 50%;
          margin-bottom: -60px;
        }
        .c-empty-icon { font-size: 44px; opacity: 0.35; }
        .c-empty-title { font-size: 16px; font-weight: 600; color: rgba(255,255,255,.35); }
        .c-empty-sub { font-size: 13px; color: rgba(255,255,255,.2); }

        /* ── Mobile Bottom Nav ── */
        .c-bottom-nav {
          display: none;
          position: fixed; bottom: 0; left: 0; right: 0;
          background: rgba(10, 9, 15, .97);
          border-top: 1px solid rgba(255,255,255,.07);
          padding: 8px 0 max(10px, env(safe-area-inset-bottom));
          z-index: 50;
          backdrop-filter: blur(16px);
        }
        .c-bottom-btn {
          flex: 1; display: flex; flex-direction: column; align-items: center; gap: 3px;
          padding: 6px 8px;
          background: none; border: none;
          color: rgba(255,255,255,.35);
          font-family: 'Outfit', sans-serif; font-size: 10px;
          cursor: pointer; transition: all .2s;
          position: relative;
        }
        .c-bottom-btn.active { color: #d4a04a; }
        .c-bottom-icon { font-size: 20px; line-height: 1; }
        .c-bottom-label { font-size: 10px; font-weight: 500; }
        .c-bottom-badge {
          position: absolute; top: 3px; right: calc(50% - 20px);
          background: #d4a04a; color: #1a0d00;
          border-radius: 20px; padding: 1px 5px;
          font-size: 9px; font-weight: 700; min-width: 16px; text-align: center;
        }

        /* Floating cart button */
        .c-float-cart {
          display: none;
          position: fixed; bottom: 78px; left: 16px; right: 16px;
          padding: 15px 20px;
          background: linear-gradient(135deg, #7c4a1a, #c8923a);
          border: none; border-radius: 16px;
          font-family: 'Outfit', sans-serif; font-size: 14.5px; font-weight: 700;
          color: #fff8ee; cursor: pointer; z-index: 45;
          box-shadow: 0 8px 28px rgba(140, 90, 40, .5);
          transition: all .2s;
          align-items: center; justify-content: center; gap: 10px;
        }
        .c-float-cart:hover { transform: translateY(-2px); }
        .c-float-divider { opacity: 0.5; }
        .c-float-arrow { margin-left: 4px; }

        /* ══ Tablet ≤900px ══ */
        @media (max-width: 900px) {
          .c-header { padding: 12px 20px; }
          .c-nav-desktop { display: none; }
          .c-logout-btn { display: none; }
          .c-bottom-nav { display: flex; }
          .c-float-cart { display: flex; }
          .c-hero { padding: 24px 20px 0; }
          .c-main { padding: 24px 20px 120px; }
          .c-toast { bottom: 84px; right: 16px; }
          .c-menu-grid { grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); }
        }

        /* ══ Mobile ≤600px ══ */
        @media (max-width: 600px) {
          .c-header { padding: 10px 14px; }
          .c-hero { padding: 20px 14px 0; }
          .c-hero-title { font-size: 30px; }
          .c-main { padding: 20px 14px 120px; }
          .c-menu-grid { grid-template-columns: repeat(2, 1fr); gap: 12px; }
          .mc-img-wrap { height: 120px; }
          .mc-body { padding: 10px 10px 12px; }
          .mc-name { font-size: 13px; }
          .mc-price-tag { font-size: 13px; }
          .c-cart-item { flex-direction: column; align-items: stretch; padding: 14px; }
          .c-cart-right { justify-content: space-between; }
          .c-cart-subtotal { min-width: auto; }
          .c-cart-summary { padding: 18px; }
          .c-total-val { font-size: 24px; }
          .c-order-card:hover { transform: none; }
          .c-order-top { flex-direction: column; gap: 8px; align-items: flex-start; }
          .c-orders-header { flex-direction: column; gap: 12px; }
          .c-modal-box { padding: 20px; border-radius: 16px; }
          .c-co-actions { flex-direction: column-reverse; }
          .c-btn-ghost, .c-btn-order { flex: none; width: 100%; }
          .c-toast { bottom: 78px; left: 12px; right: 12px; max-width: none; text-align: center; justify-content: center; }
          .c-float-cart { font-size: 13.5px; padding: 13px 16px; }
        }

        /* ══ XS ≤380px ══ */
        @media (max-width: 380px) {
          .c-menu-grid { grid-template-columns: 1fr 1fr; }
          .mc-img-wrap { height: 100px; }
          .c-bottom-icon { font-size: 18px; }
          .c-hero-title { font-size: 26px; }
        }
      `}</style>
    </div>
  );
}