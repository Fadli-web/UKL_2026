"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";

// ─── Types ────────────────────────────────────────────────────────────────────
interface Category { id: number; name: string; }
interface MenuItem  { id: number; name: string; price: number; stock: number; isAvailable: boolean; categoryId: number; }
interface CartItem  { menu: MenuItem; quantity: number; }
interface OrderItem { menuId: number; quantity: number; menu?: { name: string; price: number }; }
interface Order     { id: number; status: string; totalPrice: number; createdAt: string; user?: { username: string }; items: OrderItem[]; }

// ─── Image Storage ────────────────────────────────────────────────────────────
const IMG_KEY = "menu_images";
function getMenuImages(): Record<number, string> {
  if (typeof window === "undefined") return {};
  try { return JSON.parse(localStorage.getItem(IMG_KEY) || "{}"); } catch { return {}; }
}
function useMenuImages() {
  const [images, setImages] = useState<Record<number, string>>({});
  const refresh = useCallback(() => setImages(getMenuImages()), []);
  useEffect(() => {
    refresh();
    const h = (e: StorageEvent) => { if (e.key === IMG_KEY || !e.key) refresh(); };
    window.addEventListener("storage", h);
    const t = setInterval(refresh, 2000);
    return () => { window.removeEventListener("storage", h); clearInterval(t); };
  }, [refresh]);
  return images;
}

// ─── API Helper ───────────────────────────────────────────────────────────────
function useApi() {
  const token = () => typeof window !== "undefined" ? localStorage.getItem("accessToken") || "" : "";
  const h = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${token()}` });
  const get  = async (p: string) => { const r = await fetch(`/api/proxy?path=${encodeURIComponent(p)}`, { headers: h() }); if (!r.ok) throw new Error((await r.json()).message || "Gagal"); return r.json(); };
  const post = async (p: string, b: object) => { const r = await fetch(`/api/proxy?path=${encodeURIComponent(p)}`, { method: "POST", headers: h(), body: JSON.stringify(b) }); if (!r.ok) throw new Error((await r.json()).message || "Gagal"); return r.json(); };
  const put  = async (p: string, b: object) => { const r = await fetch(`/api/proxy?path=${encodeURIComponent(p)}`, { method: "PUT",  headers: h(), body: JSON.stringify(b) }); if (!r.ok) throw new Error((await r.json()).message || "Gagal"); return r.json(); };
  return { get, post, put };
}

// ─── Notification Toast ───────────────────────────────────────────────────────
function Toast({ msg, type, onDone }: { msg: string; type: "ok"|"err"|"info"; onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 3000); return () => clearTimeout(t); }, []);
  const cfg = { ok: { bg: "#0f2e1a", border: "rgba(34,197,94,.3)", color: "#4ade80", icon: "✓" }, err: { bg: "#2e0f0f", border: "rgba(220,53,69,.3)", color: "#ff8a95", icon: "✕" }, info: { bg: "#1a180a", border: "rgba(212,170,60,.3)", color: "#d4aa3c", icon: "ℹ" } };
  const c = cfg[type];
  return (
    <div style={{ position:"fixed", bottom:24, right:24, zIndex:300, background:c.bg, border:`1px solid ${c.border}`, borderRadius:14, padding:"12px 18px", display:"flex", alignItems:"center", gap:10, color:c.color, fontSize:14, fontWeight:600, boxShadow:"0 8px 32px rgba(0,0,0,.5)", animation:"toastIn .3s cubic-bezier(.34,1.56,.64,1)" }}>
      <span style={{ fontSize:16 }}>{c.icon}</span> {msg}
    </div>
  );
}

// ─── Confirm Dialog ───────────────────────────────────────────────────────────
function Confirm({ title, msg, onYes, onNo, danger = true }: { title: string; msg: string; onYes: () => void; onNo: () => void; danger?: boolean }) {
  return (
    <div className="cs-overlay" onClick={onNo}>
      <div className="cs-confirm-box" onClick={e => e.stopPropagation()}>
        <div className="cs-confirm-icon">{danger ? "⚠" : "❓"}</div>
        <h3>{title}</h3>
        <p>{msg}</p>
        <div className="cs-confirm-btns">
          <button className="cs-btn-ghost" onClick={onNo}>Batal</button>
          <button className={danger ? "cs-btn-danger" : "cs-btn-primary"} onClick={onYes}>Konfirmasi</button>
        </div>
      </div>
    </div>
  );
}

// ─── Receipt Modal ────────────────────────────────────────────────────────────
function ReceiptModal({ order, onClose }: { order: Order; onClose: () => void }) {
  const now = new Date(order.createdAt);
  const handlePrint = () => window.print();

  return (
    <div className="cs-overlay" onClick={onClose}>
      <div className="cs-receipt" onClick={e => e.stopPropagation()}>
        <div className="cs-receipt-header">
          <div className="cs-receipt-logo">☕</div>
          <h2>CAFÉ POS</h2>
          <p className="cs-receipt-tagline">Terima kasih atas kunjungan Anda</p>
          <div className="cs-receipt-dashes" />
        </div>

        <div className="cs-receipt-meta">
          <div className="cs-receipt-row"><span>No. Pesanan</span><strong>#{order.id}</strong></div>
          <div className="cs-receipt-row"><span>Kasir</span><strong>{typeof window !== "undefined" ? localStorage.getItem("username") || "Cashier" : "Cashier"}</strong></div>
          <div className="cs-receipt-row"><span>Pelanggan</span><strong>{order.user?.username || "Walk-in"}</strong></div>
          <div className="cs-receipt-row"><span>Waktu</span><strong>{now.toLocaleString("id-ID", { dateStyle:"short", timeStyle:"short" })}</strong></div>
        </div>

        <div className="cs-receipt-dashes" />

        <div className="cs-receipt-items">
          {(order.items || []).map((it, i) => (
            <div className="cs-receipt-item" key={i}>
              <span className="cs-ri-name">{it.menu?.name || `Menu #${it.menuId}`}</span>
              <span className="cs-ri-qty">x{it.quantity}</span>
              <span className="cs-ri-price">Rp {((it.menu?.price || 0) * it.quantity).toLocaleString("id-ID")}</span>
            </div>
          ))}
        </div>

        <div className="cs-receipt-dashes" />

        <div className="cs-receipt-total">
          <span>TOTAL</span>
          <strong>Rp {Number(order.totalPrice).toLocaleString("id-ID")}</strong>
        </div>

        <div className="cs-receipt-dashes" />
        <p className="cs-receipt-footer">★ Selamat menikmati ★</p>

        <div className="cs-receipt-actions">
          <button className="cs-btn-ghost" onClick={onClose}>Tutup</button>
          <button className="cs-btn-primary" onClick={handlePrint}>🖨 Cetak Struk</button>
        </div>
      </div>
    </div>
  );
}

// ─── Orders Panel (right drawer on desktop) ───────────────────────────────────
function ActiveOrdersPanel({ orders, onComplete, onCancel, onViewReceipt, updatingId }: {
  orders: Order[];
  onComplete: (id: number) => void;
  onCancel: (id: number) => void;
  onViewReceipt: (o: Order) => void;
  updatingId: number | null;
}) {
  const pending   = orders.filter(o => o.status === "PENDING");
  const completed = orders.filter(o => o.status === "COMPLETED").slice(0, 5);

  return (
    <div className="cs-orders-panel">
      <div className="cs-panel-header">
        <div className="cs-panel-title-wrap">
          <span className="cs-panel-icon">📋</span>
          <h3>Antrian Pesanan</h3>
        </div>
        {pending.length > 0 && <span className="cs-queue-badge">{pending.length}</span>}
      </div>

      {pending.length === 0 ? (
        <div className="cs-panel-empty">
          <div className="cs-panel-empty-icon">🍃</div>
          <p>Tidak ada antrian</p>
        </div>
      ) : (
        <div className="cs-pending-list">
          {pending.map((o, i) => (
            <div className="cs-pending-card" key={o.id} style={{ animationDelay: `${i * 60}ms` }}>
              <div className="cs-pending-top">
                <div>
                  <span className="cs-pending-id">#{o.id}</span>
                  <span className="cs-pending-cust">{o.user?.username || "Walk-in"}</span>
                </div>
                <span className="cs-pending-time">{new Date(o.createdAt).toLocaleTimeString("id-ID", { hour:"2-digit", minute:"2-digit" })}</span>
              </div>

              <div className="cs-pending-items">
                {(o.items || []).map((it, j) => (
                  <span key={j} className="cs-pending-tag">
                    {it.menu?.name || `#${it.menuId}`} ×{it.quantity}
                  </span>
                ))}
              </div>

              <div className="cs-pending-bottom">
                <span className="cs-pending-total">Rp {Number(o.totalPrice).toLocaleString("id-ID")}</span>
                <div className="cs-pending-actions">
                  <button
                    className="cs-btn-cancel-sm"
                    disabled={updatingId === o.id}
                    onClick={() => onCancel(o.id)}
                  >✕</button>
                  <button
                    className="cs-btn-done-sm"
                    disabled={updatingId === o.id}
                    onClick={() => onComplete(o.id)}
                  >{updatingId === o.id ? <span className="cs-spin-sm" /> : "✓ Selesai"}</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {completed.length > 0 && (
        <>
          <div className="cs-panel-divider"><span>Selesai Hari Ini</span></div>
          <div className="cs-done-list">
            {completed.map(o => (
              <div className="cs-done-row" key={o.id}>
                <span className="cs-done-id">#{o.id}</span>
                <span className="cs-done-cust">{o.user?.username || "Walk-in"}</span>
                <span className="cs-done-total">Rp {Number(o.totalPrice).toLocaleString("id-ID")}</span>
                <button className="cs-btn-receipt" onClick={() => onViewReceipt(o)}>🧾</button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ─── Main Cashier Page ────────────────────────────────────────────────────────
export default function CashierPage() {
  const router = useRouter();
  const api    = useApi();
  const images = useMenuImages();

  const [menus, setMenus]   = useState<MenuItem[]>([]);
  const [cats, setCats]     = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [cart, setCart]     = useState<CartItem[]>([]);
  const [loading, setLoading]     = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const [search, setSearch]       = useState("");
  const [activeCat, setActiveCat] = useState<number | null>(null);
  const [toast, setToast]         = useState<{ msg: string; type: "ok"|"err"|"info" } | null>(null);
  const [receipt, setReceipt]     = useState<Order | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<number | null>(null);
  const [showOrdersDrawer, setShowOrdersDrawer] = useState(false);
  const [note, setNote]           = useState("");

  const username = typeof window !== "undefined" ? localStorage.getItem("username") || "Kasir" : "Kasir";
  const pendingCount = orders.filter(o => o.status === "PENDING").length;
  const cartTotal    = cart.reduce((s, c) => s + c.menu.price * c.quantity, 0);
  const cartCount    = cart.reduce((s, c) => s + c.quantity, 0);

  useEffect(() => {
    const token = localStorage.getItem("accessToken");
    const role  = localStorage.getItem("userRole");
    if (!token || role !== "CASHIER") router.replace("/auth");
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [m, c, o] = await Promise.all([api.get("/menus"), api.get("/categories"), api.get("/orders")]);
      setMenus(m.data || m);
      setCats(c.data || c);
      setOrders(o.data || o);
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : "Gagal memuat data", "err");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, []);

  // Auto-refresh orders every 15s
  useEffect(() => {
    const t = setInterval(async () => {
      try { const o = await api.get("/orders"); setOrders(o.data || o); } catch {}
    }, 15000);
    return () => clearInterval(t);
  }, []);

  const showToast = (msg: string, type: "ok"|"err"|"info") => setToast({ msg, type });

  // Cart operations
  const addItem = (item: MenuItem) => {
    if (!item.isAvailable || item.stock === 0) return;
    setCart(prev => {
      const ex = prev.find(c => c.menu.id === item.id);
      if (ex) {
        if (ex.quantity >= item.stock) { showToast("Stok tidak mencukupi", "err"); return prev; }
        return prev.map(c => c.menu.id === item.id ? { ...c, quantity: c.quantity + 1 } : c);
      }
      return [...prev, { menu: item, quantity: 1 }];
    });
  };
  const removeItem = (id: number) => {
    setCart(prev => prev.map(c => c.menu.id === id ? { ...c, quantity: c.quantity - 1 } : c).filter(c => c.quantity > 0));
  };
  const deleteItem = (id: number) => setCart(prev => prev.filter(c => c.menu.id !== id));
  const getQty     = (id: number) => cart.find(c => c.menu.id === id)?.quantity || 0;
  const clearCart  = () => { setCart([]); setNote(""); };

  // Checkout
  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setSubmitting(true);
    try {
      const res = await api.post("/orders", {
        items: cart.map(c => ({ menuId: c.menu.id, quantity: c.quantity }))
      });
      showToast("Pesanan berhasil dibuat! 🎉", "ok");
      clearCart();
      loadAll();
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : "Gagal membuat pesanan", "err");
    } finally {
      setSubmitting(false);
    }
  };

  // Order management
  const completeOrder = async (id: number) => {
    setUpdatingId(id);
    try {
      await api.put(`/orders/${id}/status`, { status: "COMPLETED" });
      showToast("Pesanan diselesaikan ✓", "ok");
      const updated = orders.map(o => o.id === id ? { ...o, status: "COMPLETED" } : o);
      setOrders(updated);
      const done = updated.find(o => o.id === id);
      if (done) setReceipt(done);
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : "Gagal update status", "err");
    } finally {
      setUpdatingId(null);
    }
  };

  const cancelOrder = async (id: number) => {
    setUpdatingId(id);
    try {
      await api.put(`/orders/${id}/status`, { status: "CANCELLED" });
      showToast("Pesanan dibatalkan", "info");
      setOrders(orders.map(o => o.id === id ? { ...o, status: "CANCELLED" } : o));
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : "Gagal batalkan", "err");
    } finally {
      setUpdatingId(null);
      setConfirmCancel(null);
    }
  };

  // Filtered menus
  const filtered = menus
    .filter(m => activeCat === null || m.categoryId === activeCat)
    .filter(m => m.name.toLowerCase().includes(search.toLowerCase()));

  const logout = () => { localStorage.clear(); router.replace("/auth/login"); };

  return (
    <div className="cs-root">
      {/* Grain texture overlay */}
      <div className="cs-grain" />

      {/* ── Top Bar ── */}
      <header className="cs-topbar">
        <div className="cs-topbar-left">
          <div className="cs-brand">
            <div className="cs-brand-icon">☕</div>
            <div>
              <p className="cs-brand-name">Café POS</p>
              <p className="cs-brand-role">Kasir: <strong>{username}</strong></p>
            </div>
          </div>
        </div>

        <div className="cs-topbar-center">
          <div className="cs-topbar-clock" id="cs-clock" suppressHydrationWarning>
            {new Date().toLocaleString("id-ID", { weekday:"short", day:"numeric", month:"short", hour:"2-digit", minute:"2-digit" })}
          </div>
        </div>

        <div className="cs-topbar-right">
          <button className="cs-topbar-orders-btn" onClick={() => setShowOrdersDrawer(true)}>
            <span>📋 Antrian</span>
            {pendingCount > 0 && <span className="cs-topbar-badge">{pendingCount}</span>}
          </button>
          <button className="cs-btn-logout" onClick={logout}>⎋</button>
        </div>
      </header>

      {/* ── Main Layout ── */}
      <div className="cs-body">

        {/* ── LEFT: Menu Browser ── */}
        <section className="cs-menu-section">
          {/* Search + filter */}
          <div className="cs-menu-controls">
            <div className="cs-search">
              <span className="cs-search-ico">⌕</span>
              <input
                placeholder="Cari menu..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              {search && <button onClick={() => setSearch("")}>✕</button>}
            </div>
          </div>

          <div className="cs-cat-strip">
            <button className={`cs-cat-pill ${activeCat === null ? "active" : ""}`} onClick={() => setActiveCat(null)}>
              ✦ Semua
            </button>
            {cats.map(c => (
              <button key={c.id} className={`cs-cat-pill ${activeCat === c.id ? "active" : ""}`} onClick={() => setActiveCat(c.id)}>
                {c.name}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="cs-loading">
              <div className="cs-loading-ring" />
              <p>Memuat menu...</p>
            </div>
          ) : (
            <div className="cs-item-grid">
              {filtered.map((item, i) => {
                const img = images[item.id];
                const qty = getQty(item.id);
                const unavail = !item.isAvailable || item.stock === 0;
                return (
                  <button
                    key={item.id}
                    className={`cs-item-card ${unavail ? "unavail" : ""} ${qty > 0 ? "in-cart" : ""}`}
                    style={{ animationDelay: `${i * 20}ms` }}
                    onClick={() => addItem(item)}
                    disabled={unavail}
                  >
                    {/* Image */}
                    <div className="cs-item-img-wrap">
                      {img
                        ? <img src={img} alt={item.name} className="cs-item-img" />
                        : <div className="cs-item-img-ph"><span>☕</span></div>
                      }
                      {unavail && <div className="cs-item-overlay"><span>Habis</span></div>}
                      {item.stock <= 5 && !unavail && (
                        <div className="cs-item-low">Sisa {item.stock}</div>
                      )}
                      {qty > 0 && <div className="cs-item-qty-badge">{qty}</div>}
                    </div>

                    <div className="cs-item-info">
                      <p className="cs-item-name">{item.name}</p>
                      <p className="cs-item-price">Rp {item.price.toLocaleString("id-ID")}</p>
                    </div>
                  </button>
                );
              })}
              {filtered.length === 0 && (
                <div className="cs-empty-grid">
                  <span>🔍</span>
                  <p>Menu tidak ditemukan</p>
                </div>
              )}
            </div>
          )}
        </section>

        {/* ── RIGHT: Cart + Order Panel ── */}
        <aside className="cs-right-panel">

          {/* Cart */}
          <div className="cs-cart-section">
            <div className="cs-cart-header">
              <div className="cs-cart-title-row">
                <h2>Transaksi</h2>
                {cart.length > 0 && (
                  <button className="cs-btn-clear-cart" onClick={clearCart}>Kosongkan</button>
                )}
              </div>
              {cart.length > 0 && (
                <p className="cs-cart-sub">{cartCount} item · Rp {cartTotal.toLocaleString("id-ID")}</p>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="cs-cart-empty">
                <div className="cs-cart-empty-anim">
                  <div className="cs-empty-circle" />
                  <span className="cs-empty-icon-main">🛒</span>
                </div>
                <p>Ketuk menu untuk menambahkan</p>
              </div>
            ) : (
              <div className="cs-cart-items">
                {cart.map((c, i) => (
                  <div className="cs-cart-row" key={c.menu.id} style={{ animationDelay: `${i * 40}ms` }}>
                    <div className="cs-cr-info">
                      <p className="cs-cr-name">{c.menu.name}</p>
                      <p className="cs-cr-price">Rp {c.menu.price.toLocaleString("id-ID")}</p>
                    </div>
                    <div className="cs-cr-right">
                      <div className="cs-qty-ctrl">
                        <button onClick={() => removeItem(c.menu.id)}>−</button>
                        <span>{c.quantity}</span>
                        <button onClick={() => addItem(c.menu)} disabled={c.quantity >= c.menu.stock}>+</button>
                      </div>
                      <span className="cs-cr-sub">Rp {(c.menu.price * c.quantity).toLocaleString("id-ID")}</span>
                      <button className="cs-cr-del" onClick={() => deleteItem(c.menu.id)}>✕</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Note */}
            {cart.length > 0 && (
              <div className="cs-note-field">
                <label>📝 Catatan</label>
                <input
                  placeholder="Catatan pesanan (opsional)..."
                  value={note}
                  onChange={e => setNote(e.target.value)}
                />
              </div>
            )}

            {/* Total + Checkout */}
            <div className="cs-checkout-area">
              <div className="cs-total-row">
                <span>Total Pembayaran</span>
                <strong>Rp {cartTotal.toLocaleString("id-ID")}</strong>
              </div>
              <button
                className="cs-btn-checkout"
                onClick={handleCheckout}
                disabled={cart.length === 0 || submitting}
              >
                {submitting
                  ? <><span className="cs-spin-sm" /> Memproses...</>
                  : <><span>💳</span> Proses Pembayaran</>
                }
              </button>
            </div>
          </div>

          {/* Active Orders Panel (desktop only) */}
          <ActiveOrdersPanel
            orders={orders}
            onComplete={completeOrder}
            onCancel={id => setConfirmCancel(id)}
            onViewReceipt={setReceipt}
            updatingId={updatingId}
          />
        </aside>
      </div>

      {/* ── Mobile Orders Drawer ── */}
      {showOrdersDrawer && (
        <div className="cs-drawer-overlay" onClick={() => setShowOrdersDrawer(false)}>
          <div className="cs-drawer" onClick={e => e.stopPropagation()}>
            <div className="cs-drawer-handle" />
            <div className="cs-drawer-head">
              <h3>Antrian Pesanan</h3>
              <button onClick={() => setShowOrdersDrawer(false)}>✕</button>
            </div>
            <div className="cs-drawer-body">
              <ActiveOrdersPanel
                orders={orders}
                onComplete={id => { completeOrder(id); setShowOrdersDrawer(false); }}
                onCancel={id => { setConfirmCancel(id); setShowOrdersDrawer(false); }}
                onViewReceipt={o => { setReceipt(o); setShowOrdersDrawer(false); }}
                updatingId={updatingId}
              />
            </div>
          </div>
        </div>
      )}

      {/* ── Mobile Bottom Cart Bar ── */}
      {cart.length > 0 && (
        <div className="cs-mobile-cart-bar">
          <div className="cs-mcb-info">
            <span className="cs-mcb-count">{cartCount} item</span>
            <span className="cs-mcb-total">Rp {cartTotal.toLocaleString("id-ID")}</span>
          </div>
          <button className="cs-mcb-btn" onClick={handleCheckout} disabled={submitting}>
            {submitting ? <span className="cs-spin-sm" /> : "Bayar →"}
          </button>
        </div>
      )}

      {/* ── Modals ── */}
      {receipt && <ReceiptModal order={receipt} onClose={() => setReceipt(null)} />}

      {confirmCancel !== null && (
        <Confirm
          title="Batalkan Pesanan?"
          msg={`Pesanan #${confirmCancel} akan dibatalkan dan tidak dapat dikembalikan.`}
          onYes={() => cancelOrder(confirmCancel)}
          onNo={() => setConfirmCancel(null)}
        />
      )}

      {toast && <Toast msg={toast.msg} type={toast.type} onDone={() => setToast(null)} />}

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;500;600;700;800&family=Epilogue:wght@300;400;500;600;700&display=swap');

        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

        /* ── Root ── */
        .cs-root {
          min-height: 100vh;
          background: #0b0b10;
          font-family: 'Epilogue', sans-serif;
          color: #ede8de;
          display: flex;
          flex-direction: column;
          position: relative;
          overflow: hidden;
        }

        /* Grain texture */
        .cs-grain {
          position: fixed; inset: 0; pointer-events: none; z-index: 1;
          background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)' opacity='0.04'/%3E%3C/svg%3E");
          opacity: 0.4;
        }

        /* ── Topbar ── */
        .cs-topbar {
          display: flex; align-items: center; justify-content: space-between;
          padding: 0 24px;
          height: 64px;
          background: rgba(11, 11, 16, 0.95);
          border-bottom: 1px solid rgba(255,255,255,.07);
          backdrop-filter: blur(20px);
          position: sticky; top: 0; z-index: 50;
          flex-shrink: 0;
        }
        .cs-topbar-left, .cs-topbar-right { display: flex; align-items: center; gap: 12px; flex: 1; }
        .cs-topbar-right { justify-content: flex-end; }
        .cs-topbar-center { flex: 1; display: flex; justify-content: center; }

        .cs-brand { display: flex; align-items: center; gap: 12px; }
        .cs-brand-icon {
          width: 40px; height: 40px;
          background: linear-gradient(135deg, #8b5c22, #d4952a);
          border-radius: 12px; display: flex; align-items: center; justify-content: center;
          font-size: 20px; flex-shrink: 0;
          box-shadow: 0 4px 14px rgba(140, 90, 40, .4);
        }
        .cs-brand-name { font-family: 'Syne', sans-serif; font-size: 16px; font-weight: 700; color: #f0e8d8; }
        .cs-brand-role { font-size: 11px; color: rgba(255,255,255,.3); margin-top: 1px; }
        .cs-brand-role strong { color: rgba(212, 149, 42, 0.8); }

        .cs-topbar-clock {
          font-size: 12.5px; font-weight: 500;
          color: rgba(255,255,255,.3);
          background: rgba(255,255,255,.04);
          border: 1px solid rgba(255,255,255,.07);
          border-radius: 8px; padding: 5px 14px;
          letter-spacing: 0.3px;
        }

        .cs-topbar-orders-btn {
          display: flex; align-items: center; gap: 8px;
          padding: 8px 14px; border-radius: 10px;
          border: 1px solid rgba(255,255,255,.09);
          background: rgba(255,255,255,.04);
          color: rgba(255,255,255,.55);
          font-family: 'Epilogue', sans-serif; font-size: 13px; font-weight: 500;
          cursor: pointer; transition: all .2s; position: relative;
        }
        .cs-topbar-orders-btn:hover { background: rgba(255,255,255,.08); color: #fff; }
        .cs-topbar-badge {
          background: #e8953a; color: #1a0800;
          border-radius: 20px; padding: 1px 7px;
          font-size: 11px; font-weight: 800;
          min-width: 20px; text-align: center;
        }
        .cs-btn-logout {
          width: 38px; height: 38px;
          background: rgba(255,255,255,.04);
          border: 1px solid rgba(255,255,255,.08);
          border-radius: 10px; color: rgba(255,255,255,.3);
          font-size: 17px; cursor: pointer; transition: all .2s;
          display: flex; align-items: center; justify-content: center;
        }
        .cs-btn-logout:hover { background: rgba(220,53,69,.1); color: #ff8a95; border-color: rgba(220,53,69,.25); }

        /* ── Body Layout ── */
        .cs-body {
          display: flex; flex: 1;
          height: calc(100vh - 64px);
          overflow: hidden;
          position: relative; z-index: 2;
        }

        /* ── Menu Section ── */
        .cs-menu-section {
          flex: 1; display: flex; flex-direction: column;
          padding: 20px 20px 20px 24px;
          overflow: hidden;
          border-right: 1px solid rgba(255,255,255,.06);
          min-width: 0;
        }

        .cs-menu-controls { margin-bottom: 14px; }
        .cs-search {
          display: flex; align-items: center; gap: 10px;
          background: rgba(255,255,255,.04);
          border: 1px solid rgba(255,255,255,.09);
          border-radius: 12px; padding: 10px 16px;
          transition: border-color .2s;
        }
        .cs-search:focus-within { border-color: rgba(212, 149, 42, .4); }
        .cs-search-ico { font-size: 18px; color: rgba(255,255,255,.25); }
        .cs-search input {
          background: none; border: none; outline: none;
          font-family: 'Epilogue', sans-serif; font-size: 14px;
          color: #ede8de; flex: 1;
        }
        .cs-search input::placeholder { color: rgba(255,255,255,.2); }
        .cs-search button {
          background: none; border: none; color: rgba(255,255,255,.25);
          cursor: pointer; font-size: 12px; padding: 2px 6px; border-radius: 5px;
          transition: all .15s;
        }
        .cs-search button:hover { color: rgba(255,255,255,.6); background: rgba(255,255,255,.07); }

        .cs-cat-strip {
          display: flex; gap: 7px; overflow-x: auto; padding-bottom: 6px;
          margin-bottom: 16px; scrollbar-width: none;
        }
        .cs-cat-strip::-webkit-scrollbar { display: none; }
        .cs-cat-pill {
          padding: 6px 16px; border-radius: 30px; flex-shrink: 0;
          border: 1px solid rgba(255,255,255,.08);
          background: rgba(255,255,255,.025);
          color: rgba(255,255,255,.4);
          font-family: 'Epilogue', sans-serif; font-size: 12.5px; font-weight: 500;
          cursor: pointer; transition: all .2s; white-space: nowrap;
        }
        .cs-cat-pill:hover { color: rgba(255,255,255,.7); border-color: rgba(255,255,255,.15); }
        .cs-cat-pill.active {
          background: rgba(140, 90, 40, .2);
          border-color: rgba(212, 149, 42, .4);
          color: #d4952a; font-weight: 600;
        }

        /* Menu grid */
        .cs-item-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(155px, 1fr));
          gap: 12px;
          overflow-y: auto; padding-right: 4px;
          flex: 1;
          scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.08) transparent;
        }
        .cs-item-grid::-webkit-scrollbar { width: 5px; }
        .cs-item-grid::-webkit-scrollbar-thumb { background: rgba(255,255,255,.08); border-radius: 3px; }

        .cs-item-card {
          background: rgba(255,255,255,.025);
          border: 1.5px solid rgba(255,255,255,.07);
          border-radius: 16px; overflow: hidden;
          display: flex; flex-direction: column;
          cursor: pointer; transition: all .22s cubic-bezier(.25,.8,.25,1);
          animation: fadeItem .4s ease both;
          text-align: left; padding: 0;
        }
        @keyframes fadeItem { from { opacity: 0; transform: scale(.96); } to { opacity: 1; transform: scale(1); } }
        .cs-item-card:hover:not(.unavail) {
          border-color: rgba(212, 149, 42, .4);
          transform: translateY(-4px);
          box-shadow: 0 12px 36px rgba(0,0,0,.4), 0 0 0 1px rgba(212,149,42,.1);
        }
        .cs-item-card.in-cart {
          border-color: rgba(212, 149, 42, .5);
          background: rgba(140, 90, 40, .07);
        }
        .cs-item-card.unavail { opacity: .45; cursor: not-allowed; }

        .cs-item-img-wrap {
          position: relative; height: 120px; overflow: hidden; flex-shrink: 0;
        }
        .cs-item-img { width: 100%; height: 100%; object-fit: cover; transition: transform .4s; }
        .cs-item-card:hover:not(.unavail) .cs-item-img { transform: scale(1.07); }
        .cs-item-img-ph {
          width: 100%; height: 100%;
          background: linear-gradient(135deg, #181208, #0f0c08);
          display: flex; align-items: center; justify-content: center;
          font-size: 32px; opacity: .35;
        }
        .cs-item-overlay {
          position: absolute; inset: 0; background: rgba(0,0,0,.6);
          display: flex; align-items: center; justify-content: center;
          backdrop-filter: blur(2px);
        }
        .cs-item-overlay span {
          font-size: 11px; font-weight: 700; color: rgba(255,255,255,.55);
          border: 1px solid rgba(255,255,255,.2); padding: 3px 10px;
          border-radius: 6px; text-transform: uppercase; letter-spacing: 1.5px;
        }
        .cs-item-low {
          position: absolute; top: 8px; left: 8px;
          background: rgba(251,191,36,.18); border: 1px solid rgba(251,191,36,.35);
          border-radius: 7px; padding: 2px 8px;
          font-size: 10px; font-weight: 700; color: #fbbf24;
          backdrop-filter: blur(6px);
        }
        .cs-item-qty-badge {
          position: absolute; top: 8px; right: 8px;
          background: #d4952a; color: #1a0800;
          width: 24px; height: 24px; border-radius: 50%;
          display: flex; align-items: center; justify-content: center;
          font-size: 12px; font-weight: 800;
          box-shadow: 0 2px 8px rgba(0,0,0,.4);
        }

        .cs-item-info { padding: 10px 12px 12px; }
        .cs-item-name { font-size: 13px; font-weight: 600; color: #ede8de; line-height: 1.3; margin-bottom: 4px; }
        .cs-item-price { font-size: 13px; font-weight: 700; color: #c8892a; }

        .cs-loading { display: flex; flex-direction: column; align-items: center; justify-content: center; flex: 1; gap: 16px; }
        .cs-loading-ring {
          width: 44px; height: 44px; border-radius: 50%;
          border: 3px solid rgba(140,90,40,.12); border-top-color: #c8892a;
          animation: csSpin .7s linear infinite;
        }
        .cs-loading p { font-size: 13px; color: rgba(255,255,255,.25); }

        .cs-empty-grid {
          grid-column: 1/-1; text-align: center;
          padding: 60px 20px;
          display: flex; flex-direction: column; align-items: center; gap: 10px;
        }
        .cs-empty-grid span { font-size: 36px; opacity: .3; }
        .cs-empty-grid p { font-size: 14px; color: rgba(255,255,255,.25); }

        /* ── Right Panel ── */
        .cs-right-panel {
          width: 360px; flex-shrink: 0;
          display: flex; flex-direction: column;
          height: 100%; overflow: hidden;
        }

        /* Cart Section */
        .cs-cart-section {
          display: flex; flex-direction: column;
          flex: 1; padding: 20px 20px 0 20px;
          border-bottom: 1px solid rgba(255,255,255,.06);
          overflow: hidden; min-height: 0;
        }

        .cs-cart-header { margin-bottom: 12px; flex-shrink: 0; }
        .cs-cart-title-row { display: flex; justify-content: space-between; align-items: center; }
        .cs-cart-section h2 { font-family: 'Syne', sans-serif; font-size: 18px; font-weight: 700; color: #f0e8d8; }
        .cs-cart-sub { font-size: 12px; color: rgba(255,255,255,.3); margin-top: 3px; }
        .cs-btn-clear-cart {
          background: none; border: none;
          color: rgba(255,100,100,.4); font-size: 12px; cursor: pointer; transition: color .2s;
          font-family: 'Epilogue', sans-serif;
        }
        .cs-btn-clear-cart:hover { color: #ff8a95; }

        .cs-cart-empty {
          flex: 1; display: flex; flex-direction: column;
          align-items: center; justify-content: center; gap: 12px;
          padding: 20px;
        }
        .cs-cart-empty-anim { position: relative; width: 80px; height: 80px; display: flex; align-items: center; justify-content: center; }
        .cs-empty-circle {
          position: absolute; inset: 0; border-radius: 50%;
          background: radial-gradient(circle, rgba(140,90,40,.1), transparent);
          animation: pulse 2s ease infinite;
        }
        @keyframes pulse { 0%,100% { transform: scale(1); opacity: .5; } 50% { transform: scale(1.1); opacity: 1; } }
        .cs-empty-icon-main { font-size: 36px; opacity: .3; position: relative; }
        .cs-cart-empty p { font-size: 13px; color: rgba(255,255,255,.2); text-align: center; }

        /* Cart items */
        .cs-cart-items {
          flex: 1; overflow-y: auto; padding-right: 4px; min-height: 0;
          scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.07) transparent;
        }
        .cs-cart-items::-webkit-scrollbar { width: 4px; }
        .cs-cart-items::-webkit-scrollbar-thumb { background: rgba(255,255,255,.07); border-radius: 3px; }

        .cs-cart-row {
          display: flex; align-items: center; gap: 10px;
          padding: 10px 0;
          border-bottom: 1px solid rgba(255,255,255,.05);
          animation: slideIn .25s ease both;
        }
        @keyframes slideIn { from { opacity: 0; transform: translateX(-10px); } to { opacity: 1; transform: translateX(0); } }
        .cs-cr-info { flex: 1; min-width: 0; }
        .cs-cr-name { font-size: 13px; font-weight: 600; color: #ede8de; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .cs-cr-price { font-size: 11px; color: rgba(255,255,255,.3); margin-top: 2px; }
        .cs-cr-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
        .cs-cr-sub { font-size: 12.5px; font-weight: 700; color: #c8892a; min-width: 70px; text-align: right; }
        .cs-cr-del {
          background: none; border: none; color: rgba(255,255,255,.2);
          cursor: pointer; font-size: 12px; padding: 3px 5px; border-radius: 5px;
          transition: all .15s;
        }
        .cs-cr-del:hover { color: #ff8a95; background: rgba(220,53,69,.1); }

        .cs-qty-ctrl {
          display: flex; align-items: center;
          background: rgba(255,255,255,.06);
          border: 1px solid rgba(255,255,255,.09);
          border-radius: 8px; overflow: hidden;
        }
        .cs-qty-ctrl button {
          width: 26px; height: 26px; background: none; border: none;
          color: #d4952a; font-size: 16px; font-weight: 700;
          cursor: pointer; transition: background .15s; line-height: 1;
          display: flex; align-items: center; justify-content: center;
        }
        .cs-qty-ctrl button:hover { background: rgba(140,90,40,.15); }
        .cs-qty-ctrl button:disabled { opacity: .3; cursor: not-allowed; }
        .cs-qty-ctrl span { font-size: 13px; font-weight: 700; color: #f0e8d8; width: 24px; text-align: center; }

        /* Note field */
        .cs-note-field {
          flex-shrink: 0; padding: 10px 0 0;
          display: flex; flex-direction: column; gap: 6px;
        }
        .cs-note-field label { font-size: 11.5px; color: rgba(255,255,255,.3); font-weight: 500; }
        .cs-note-field input {
          background: rgba(255,255,255,.04);
          border: 1px solid rgba(255,255,255,.09);
          border-radius: 9px; padding: 8px 12px;
          font-family: 'Epilogue', sans-serif; font-size: 13px;
          color: #ede8de; outline: none; transition: border-color .2s;
        }
        .cs-note-field input::placeholder { color: rgba(255,255,255,.2); }
        .cs-note-field input:focus { border-color: rgba(212,149,42,.4); }

        /* Checkout area */
        .cs-checkout-area { flex-shrink: 0; padding: 14px 0 20px; }
        .cs-total-row {
          display: flex; justify-content: space-between; align-items: center;
          padding: 12px 0; margin-bottom: 12px;
          border-top: 1px solid rgba(255,255,255,.08);
        }
        .cs-total-row span { font-size: 13px; color: rgba(255,255,255,.4); }
        .cs-total-row strong { font-family: 'Syne', sans-serif; font-size: 22px; font-weight: 700; color: #d4952a; }

        .cs-btn-checkout {
          width: 100%; padding: 14px;
          background: linear-gradient(135deg, #7c4a18, #c8892a);
          border: none; border-radius: 13px;
          font-family: 'Syne', sans-serif; font-size: 15px; font-weight: 700;
          color: #fff8ee; cursor: pointer; transition: all .25s;
          display: flex; align-items: center; justify-content: center; gap: 8px;
          letter-spacing: 0.3px;
        }
        .cs-btn-checkout:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 8px 28px rgba(140,90,40,.5);
        }
        .cs-btn-checkout:disabled { opacity: .5; cursor: not-allowed; transform: none; }

        /* ── Orders Panel ── */
        .cs-orders-panel {
          flex-shrink: 0; padding: 16px 20px 20px;
          overflow-y: auto; max-height: 42%;
          border-top: 1px solid rgba(255,255,255,.06);
          scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.06) transparent;
        }
        .cs-orders-panel::-webkit-scrollbar { width: 4px; }
        .cs-orders-panel::-webkit-scrollbar-thumb { background: rgba(255,255,255,.06); border-radius: 3px; }

        .cs-panel-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
        .cs-panel-title-wrap { display: flex; align-items: center; gap: 8px; }
        .cs-panel-icon { font-size: 15px; }
        .cs-panel-title-wrap h3 { font-family: 'Syne', sans-serif; font-size: 14px; font-weight: 700; color: #f0e8d8; }
        .cs-queue-badge { background: #e8953a; color: #1a0800; border-radius: 20px; padding: 2px 8px; font-size: 11px; font-weight: 800; }

        .cs-panel-empty { text-align: center; padding: 16px 0; }
        .cs-panel-empty-icon { font-size: 24px; opacity: .25; margin-bottom: 6px; }
        .cs-panel-empty p { font-size: 12.5px; color: rgba(255,255,255,.2); }

        .cs-pending-list { display: flex; flex-direction: column; gap: 8px; }
        .cs-pending-card {
          background: rgba(255,255,255,.025);
          border: 1px solid rgba(255,255,255,.08);
          border-left: 3px solid #e8953a;
          border-radius: 10px; padding: 11px 12px;
          animation: fadeItem .3s ease both;
        }
        .cs-pending-top { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 7px; }
        .cs-pending-id { font-family: 'Syne', sans-serif; font-size: 13px; font-weight: 700; color: #e8953a; display: block; }
        .cs-pending-cust { font-size: 11px; color: rgba(255,255,255,.35); margin-top: 1px; display: block; }
        .cs-pending-time { font-size: 11px; color: rgba(255,255,255,.25); }
        .cs-pending-items { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 8px; }
        .cs-pending-tag { background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.07); border-radius: 5px; padding: 2px 7px; font-size: 11px; color: rgba(255,255,255,.4); }
        .cs-pending-bottom { display: flex; justify-content: space-between; align-items: center; }
        .cs-pending-total { font-size: 13px; font-weight: 700; color: #c8892a; }
        .cs-pending-actions { display: flex; gap: 6px; }

        .cs-btn-done-sm {
          padding: 5px 12px; border-radius: 7px;
          background: rgba(34,197,94,.12); border: 1px solid rgba(34,197,94,.25);
          color: #4ade80; font-size: 12px; font-weight: 600;
          cursor: pointer; transition: all .2s; display: flex; align-items: center; gap: 4px;
        }
        .cs-btn-done-sm:hover { background: rgba(34,197,94,.22); }
        .cs-btn-done-sm:disabled { opacity: .5; cursor: not-allowed; }
        .cs-btn-cancel-sm {
          padding: 5px 10px; border-radius: 7px;
          background: rgba(220,53,69,.08); border: 1px solid rgba(220,53,69,.2);
          color: #ff8a95; font-size: 12px;
          cursor: pointer; transition: all .2s;
        }
        .cs-btn-cancel-sm:hover { background: rgba(220,53,69,.18); }
        .cs-btn-cancel-sm:disabled { opacity: .5; cursor: not-allowed; }

        .cs-panel-divider {
          text-align: center; padding: 10px 0 8px;
          position: relative; margin: 4px 0;
        }
        .cs-panel-divider::before {
          content: ""; position: absolute; top: 50%; left: 0; right: 0;
          height: 1px; background: rgba(255,255,255,.06);
        }
        .cs-panel-divider span {
          position: relative; background: #0b0b10;
          padding: 0 10px; font-size: 10.5px;
          color: rgba(255,255,255,.2); text-transform: uppercase; letter-spacing: 1px;
        }

        .cs-done-list { display: flex; flex-direction: column; gap: 5px; }
        .cs-done-row {
          display: flex; align-items: center; gap: 8px;
          padding: 7px 8px; border-radius: 8px;
          background: rgba(255,255,255,.015);
          transition: background .15s;
        }
        .cs-done-row:hover { background: rgba(255,255,255,.03); }
        .cs-done-id { font-size: 12px; font-weight: 600; color: #4ade80; min-width: 32px; }
        .cs-done-cust { flex: 1; font-size: 12px; color: rgba(255,255,255,.35); }
        .cs-done-total { font-size: 12px; font-weight: 600; color: rgba(255,255,255,.45); }
        .cs-btn-receipt {
          background: none; border: none; font-size: 14px;
          cursor: pointer; padding: 2px 4px; border-radius: 5px; transition: all .15s;
        }
        .cs-btn-receipt:hover { background: rgba(255,255,255,.07); }

        /* ── Receipt Modal ── */
        .cs-overlay {
          position: fixed; inset: 0;
          background: rgba(0,0,0,.75);
          backdrop-filter: blur(8px);
          display: flex; align-items: center; justify-content: center;
          z-index: 200; padding: 20px;
          animation: overlayIn .2s ease;
        }
        @keyframes overlayIn { from { opacity: 0; } to { opacity: 1; } }

        .cs-receipt {
          background: #f5f0e8;
          border-radius: 8px; padding: 28px 24px;
          width: 100%; max-width: 340px; max-height: 90vh; overflow-y: auto;
          animation: receiptIn .3s cubic-bezier(.34,1.4,.64,1);
          box-shadow: 0 24px 64px rgba(0,0,0,.6);
          color: #2a1e0a;
          font-family: 'Courier New', Courier, monospace;
        }
        @keyframes receiptIn { from { transform: translateY(20px) scale(.95); opacity: 0; } to { transform: translateY(0) scale(1); opacity: 1; } }
        .cs-receipt-header { text-align: center; margin-bottom: 16px; }
        .cs-receipt-logo { font-size: 32px; margin-bottom: 6px; }
        .cs-receipt h2 { font-size: 20px; font-weight: 700; letter-spacing: 3px; color: #1a0e00; }
        .cs-receipt-tagline { font-size: 11px; color: #7a6030; margin-top: 4px; }
        .cs-receipt-dashes { border-top: 2px dashed rgba(0,0,0,.15); margin: 12px 0; }
        .cs-receipt-meta { display: flex; flex-direction: column; gap: 5px; }
        .cs-receipt-row { display: flex; justify-content: space-between; font-size: 12px; color: #5a4020; }
        .cs-receipt-row strong { color: #1a0e00; }
        .cs-receipt-items { display: flex; flex-direction: column; gap: 7px; }
        .cs-receipt-item { display: flex; gap: 8px; font-size: 12.5px; }
        .cs-ri-name { flex: 1; color: #2a1e0a; }
        .cs-ri-qty { color: #7a6030; min-width: 24px; text-align: center; }
        .cs-ri-price { font-weight: 700; color: #1a0e00; min-width: 80px; text-align: right; }
        .cs-receipt-total { display: flex; justify-content: space-between; align-items: center; padding: 4px 0; }
        .cs-receipt-total span { font-size: 13px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; }
        .cs-receipt-total strong { font-size: 20px; font-weight: 700; color: #1a0e00; }
        .cs-receipt-footer { text-align: center; font-size: 13px; color: #7a6030; letter-spacing: 2px; padding: 4px 0; }
        .cs-receipt-actions { display: flex; gap: 8px; margin-top: 16px; }

        /* Confirm dialog */
        .cs-confirm-box {
          background: #16161e;
          border: 1px solid rgba(255,255,255,.1);
          border-radius: 18px; padding: 28px; text-align: center;
          width: 100%; max-width: 320px;
          animation: receiptIn .25s ease;
        }
        .cs-confirm-icon { font-size: 32px; margin-bottom: 12px; }
        .cs-confirm-box h3 { font-family: 'Syne', sans-serif; font-size: 17px; font-weight: 700; color: #f0e8d8; margin-bottom: 8px; }
        .cs-confirm-box p { font-size: 13.5px; color: rgba(255,255,255,.45); margin-bottom: 20px; line-height: 1.5; }
        .cs-confirm-btns { display: flex; gap: 10px; }

        /* Buttons */
        .cs-btn-primary {
          flex: 1; padding: 10px 16px; border-radius: 10px;
          background: linear-gradient(135deg, #7c4a18, #c8892a);
          border: none;
          font-family: 'Epilogue', sans-serif; font-size: 13.5px; font-weight: 700;
          color: #fff8ee; cursor: pointer; transition: all .2s;
        }
        .cs-btn-primary:hover { transform: translateY(-1px); box-shadow: 0 4px 16px rgba(140,90,40,.4); }
        .cs-btn-ghost {
          flex: 1; padding: 10px 16px; border-radius: 10px;
          background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.1);
          color: rgba(255,255,255,.55);
          font-family: 'Epilogue', sans-serif; font-size: 13.5px;
          cursor: pointer; transition: all .2s;
        }
        .cs-btn-ghost:hover { background: rgba(255,255,255,.1); color: #fff; }
        .cs-btn-danger {
          flex: 1; padding: 10px 16px; border-radius: 10px;
          background: rgba(220,53,69,.15); border: 1px solid rgba(220,53,69,.3);
          color: #ff8a95;
          font-family: 'Epilogue', sans-serif; font-size: 13.5px; font-weight: 600;
          cursor: pointer; transition: all .2s;
        }
        .cs-btn-danger:hover { background: rgba(220,53,69,.28); }

        /* Mobile drawer */
        .cs-drawer-overlay {
          position: fixed; inset: 0; background: rgba(0,0,0,.6);
          backdrop-filter: blur(6px); z-index: 100;
          display: flex; align-items: flex-end; justify-content: center;
          animation: overlayIn .2s ease;
        }
        .cs-drawer {
          background: #131118; border-radius: 24px 24px 0 0;
          width: 100%; max-width: 600px; max-height: 85vh;
          display: flex; flex-direction: column;
          padding: 12px 0 0;
          animation: drawerUp .3s cubic-bezier(.34,1.2,.64,1);
        }
        @keyframes drawerUp { from { transform: translateY(100%); } to { transform: translateY(0); } }
        .cs-drawer-handle {
          width: 40px; height: 4px; background: rgba(255,255,255,.15);
          border-radius: 2px; margin: 0 auto 12px;
        }
        .cs-drawer-head {
          display: flex; justify-content: space-between; align-items: center;
          padding: 0 20px 14px;
          border-bottom: 1px solid rgba(255,255,255,.07);
        }
        .cs-drawer-head h3 { font-family: 'Syne', sans-serif; font-size: 17px; font-weight: 700; color: #f0e8d8; }
        .cs-drawer-head button { background: rgba(255,255,255,.07); border: none; color: rgba(255,255,255,.5); width: 30px; height: 30px; border-radius: 50%; cursor: pointer; font-size: 14px; transition: all .15s; }
        .cs-drawer-head button:hover { background: rgba(255,255,255,.12); color: #fff; }
        .cs-drawer-body { overflow-y: auto; flex: 1; }

        /* Mobile bottom bar */
        .cs-mobile-cart-bar {
          display: none;
          position: fixed; bottom: 16px; left: 16px; right: 16px;
          background: linear-gradient(135deg, #7c4a18, #c8892a);
          border-radius: 16px; padding: 14px 18px;
          align-items: center; justify-content: space-between;
          z-index: 80;
          box-shadow: 0 8px 28px rgba(140,90,40,.5);
          animation: barUp .3s cubic-bezier(.34,1.4,.64,1);
        }
        @keyframes barUp { from { transform: translateY(80px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        .cs-mcb-info { display: flex; flex-direction: column; }
        .cs-mcb-count { font-size: 11px; color: rgba(255,248,238,.6); font-weight: 500; }
        .cs-mcb-total { font-family: 'Syne', sans-serif; font-size: 18px; font-weight: 700; color: #fff8ee; }
        .cs-mcb-btn {
          background: rgba(255,255,255,.2); border: 1.5px solid rgba(255,255,255,.35);
          border-radius: 10px; padding: 10px 20px;
          font-family: 'Syne', sans-serif; font-size: 14px; font-weight: 700;
          color: #fff8ee; cursor: pointer; transition: all .2s;
          display: flex; align-items: center; gap: 6px;
        }
        .cs-mcb-btn:hover { background: rgba(255,255,255,.3); }
        .cs-mcb-btn:disabled { opacity: .6; cursor: not-allowed; }

        /* Spinner */
        .cs-spin-sm {
          display: inline-block; width: 14px; height: 14px;
          border: 2px solid rgba(255,255,255,.25); border-top-color: #fff;
          border-radius: 50%; animation: csSpin .65s linear infinite;
        }
        @keyframes csSpin { to { transform: rotate(360deg); } }

        @keyframes toastIn { from { transform: translateX(50px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }

        /* ══ Print styles ══ */
        @media print {
          .cs-topbar, .cs-menu-section, .cs-orders-panel,
          .cs-receipt-actions, .cs-overlay { display: none !important; }
          .cs-receipt { box-shadow: none; max-height: none; overflow: visible; }
        }

        /* ══ Tablet ≤ 1024px ══ */
        @media (max-width: 1024px) {
          .cs-right-panel { width: 320px; }
          .cs-item-grid { grid-template-columns: repeat(auto-fill, minmax(135px, 1fr)); }
        }

        /* ══ Mobile ≤ 768px ══ */
        @media (max-width: 768px) {
          .cs-body { flex-direction: column; height: auto; overflow: visible; }

          .cs-menu-section {
            padding: 16px 14px; border-right: none;
            border-bottom: 1px solid rgba(255,255,255,.06);
            overflow: visible; height: auto;
          }
          .cs-item-grid {
            grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
            max-height: none; overflow: visible;
            padding-bottom: 100px;
          }

          .cs-right-panel {
            width: 100%; max-height: none;
            padding: 0 14px 100px;
            border-top: 1px solid rgba(255,255,255,.06);
          }
          .cs-cart-section {
            padding: 16px 0 0; max-height: none; overflow: visible;
          }
          .cs-cart-items { max-height: none; overflow: visible; }
          .cs-orders-panel { display: none; } /* replaced by drawer on mobile */
          .cs-mobile-cart-bar { display: flex; }

          .cs-topbar { padding: 0 14px; }
          .cs-topbar-clock { display: none; }
          .cs-brand-name { font-size: 15px; }
        }

        /* ══ XS ≤ 480px ══ */
        @media (max-width: 480px) {
          .cs-item-grid { grid-template-columns: repeat(2, 1fr); gap: 10px; }
          .cs-item-img-wrap { height: 100px; }
          .cs-item-info { padding: 8px 10px 10px; }
          .cs-item-name { font-size: 12px; }
          .cs-item-price { font-size: 12px; }
          .cs-cart-row { flex-direction: column; align-items: flex-start; gap: 8px; }
          .cs-cr-right { width: 100%; justify-content: space-between; }
          .cs-receipt { padding: 20px 18px; }
        }
      `}</style>
    </div>
  );
}