"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";

// ─── Types ───────────────────────────────────────────────────────────────────
interface Category { id: number; name: string; }
interface MenuItem  { id: number; name: string; price: number; stock: number; isAvailable: boolean; categoryId: number; category?: Category; imageUrl?: string; }
interface OrderItem { menuId: number; quantity: number; menu?: { name: string; price: number }; }
interface Order     { id: number; status: string; totalPrice: number; createdAt: string; user?: { username: string }; items: OrderItem[]; }

type Tab = "dashboard" | "categories" | "menus" | "orders";

// ─── Image Storage (localStorage fallback) ────────────────────────────────────
const IMG_KEY = "menu_images";
function getMenuImages(): Record<number, string> {
  if (typeof window === "undefined") return {};
  try { return JSON.parse(localStorage.getItem(IMG_KEY) || "{}"); } catch { return {}; }
}
function saveMenuImage(id: number, base64: string) {
  const imgs = getMenuImages();
  imgs[id] = base64;
  localStorage.setItem(IMG_KEY, JSON.stringify(imgs));
}
function deleteMenuImage(id: number) {
  const imgs = getMenuImages();
  delete imgs[id];
  localStorage.setItem(IMG_KEY, JSON.stringify(imgs));
}

// ─── API Helper ──────────────────────────────────────────────────────────────
function useApi() {
  const getToken = () => {
    if (typeof window === "undefined") return "";
    return localStorage.getItem("accessToken") || "";
  };
  const headers = () => ({
    "Content-Type": "application/json",
    Authorization: `Bearer ${getToken()}`,
  });
  const get = async (path: string) => {
    const r = await fetch(`/api/proxy?path=${encodeURIComponent(path)}`, { headers: headers() });
    if (!r.ok) throw new Error((await r.json()).message || "Gagal");
    return r.json();
  };
  const post = async (path: string, body: object) => {
    const r = await fetch(`/api/proxy?path=${encodeURIComponent(path)}`, { method: "POST", headers: headers(), body: JSON.stringify(body) });
    if (!r.ok) throw new Error((await r.json()).message || "Gagal");
    return r.json();
  };
  const put = async (path: string, body: object) => {
    const r = await fetch(`/api/proxy?path=${encodeURIComponent(path)}`, { method: "PUT", headers: headers(), body: JSON.stringify(body) });
    if (!r.ok) throw new Error((await r.json()).message || "Gagal");
    return r.json();
  };
  const del = async (path: string) => {
    const r = await fetch(`/api/proxy?path=${encodeURIComponent(path)}`, { method: "DELETE", headers: headers() });
    if (!r.ok) throw new Error((await r.json()).message || "Gagal");
    return r.json();
  };
  return { get, post, put, del };
}

// ─── Modal ───────────────────────────────────────────────────────────────────
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ─── Toast ───────────────────────────────────────────────────────────────────
function Toast({ msg, type, onDone }: { msg: string; type: "ok" | "err"; onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 3000); return () => clearTimeout(t); }, []);
  return <div className={`toast toast-${type}`}>{type === "ok" ? "✓" : "✕"} {msg}</div>;
}

// ─── Confirm Dialog ───────────────────────────────────────────────────────────
function Confirm({ msg, onYes, onNo }: { msg: string; onYes: () => void; onNo: () => void }) {
  return (
    <div className="modal-overlay" onClick={onNo}>
      <div className="confirm-box" onClick={e => e.stopPropagation()}>
        <p>{msg}</p>
        <div className="confirm-actions">
          <button className="btn-ghost" onClick={onNo}>Batal</button>
          <button className="btn-danger" onClick={onYes}>Hapus</button>
        </div>
      </div>
    </div>
  );
}

// ─── Image Upload Field ───────────────────────────────────────────────────────
function ImageUploadField({ value, onChange }: { value: string; onChange: (base64: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert("Ukuran gambar maksimal 2MB");
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      onChange(ev.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = (ev) => onChange(ev.target?.result as string);
    reader.readAsDataURL(file);
  };

  return (
    <div className="form-field">
      <label>Foto Menu <span style={{ color: "rgba(255,255,255,.25)", fontWeight: 400 }}>(opsional, maks 2MB)</span></label>
      <div
        className={`img-upload-zone ${value ? "has-img" : ""}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={e => e.preventDefault()}
        onDrop={handleDrop}
      >
        {value ? (
          <div className="img-preview-wrap">
            <img src={value} alt="preview" className="img-preview" />
            <button
              className="img-remove-btn"
              onClick={e => { e.stopPropagation(); onChange(""); }}
            >✕ Hapus Foto</button>
          </div>
        ) : (
          <div className="img-placeholder">
            <div className="img-placeholder-icon">🖼</div>
            <p className="img-placeholder-text">Klik atau drag & drop gambar di sini</p>
            <p className="img-placeholder-sub">PNG, JPG, WEBP</p>
          </div>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={handleFile}
      />
    </div>
  );
}

// ─── Categories Tab ───────────────────────────────────────────────────────────
function CategoriesTab({ api, toast }: { api: ReturnType<typeof useApi>; toast: (m: string, t: "ok"|"err") => void }) {
  const [cats, setCats] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<null | "add" | { cat: Category }>(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try { const d = await api.get("/categories"); setCats(d.data || d); }
    catch (e: unknown) { toast(e instanceof Error ? e.message : "Gagal load", "err"); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, []);

  const openAdd = () => { setName(""); setModal("add"); };
  const openEdit = (cat: Category) => { setName(cat.name); setModal({ cat }); };

  const save = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      if (modal === "add") {
        await api.post("/categories", { name });
        toast("Kategori ditambahkan!", "ok");
      } else if (modal && typeof modal === "object") {
        await api.put(`/categories/${modal.cat.id}`, { name });
        toast("Kategori diperbarui!", "ok");
      }
      setModal(null);
      load();
    } catch (e: unknown) { toast(e instanceof Error ? e.message : "Gagal", "err"); }
    finally { setSaving(false); }
  };

  const remove = async (id: number) => {
    try { await api.del(`/categories/${id}`); toast("Kategori dihapus", "ok"); load(); }
    catch (e: unknown) { toast(e instanceof Error ? e.message : "Gagal hapus", "err"); }
    finally { setConfirm(null); }
  };

  return (
    <div className="tab-content">
      <div className="tab-topbar">
        <div><h2 className="section-title">Kategori</h2><p className="section-sub">{cats.length} kategori tersedia</p></div>
        <button className="btn-primary" onClick={openAdd}>+ Tambah Kategori</button>
      </div>

      {loading ? <div className="loader-wrap"><span className="spinner-gold" /></div> : (
        <div className="card-grid-1">
          {cats.map((c, i) => (
            <div className="cat-row" key={c.id} style={{ animationDelay: `${i * 40}ms` }}>
              <div className="cat-badge">{c.name[0].toUpperCase()}</div>
              <span className="cat-name">{c.name}</span>
              <span className="cat-id">#{c.id}</span>
              <div className="row-actions">
                <button className="btn-icon-edit" onClick={() => openEdit(c)}>✎</button>
                <button className="btn-icon-del" onClick={() => setConfirm(c.id)}>✕</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modal && (
        <Modal title={modal === "add" ? "Tambah Kategori" : "Edit Kategori"} onClose={() => setModal(null)}>
          <div className="form-field">
            <label>Nama Kategori</label>
            <input autoFocus value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === "Enter" && save()} placeholder="cth: Minuman Panas" />
          </div>
          <div className="modal-footer">
            <button className="btn-ghost" onClick={() => setModal(null)}>Batal</button>
            <button className="btn-primary" onClick={save} disabled={saving || !name.trim()}>
              {saving ? <span className="spinner-sm" /> : "Simpan"}
            </button>
          </div>
        </Modal>
      )}

      {confirm !== null && <Confirm msg="Hapus kategori ini?" onYes={() => remove(confirm)} onNo={() => setConfirm(null)} />}
    </div>
  );
}

// ─── Menus Tab ────────────────────────────────────────────────────────────────
function MenusTab({ api, toast }: { api: ReturnType<typeof useApi>; toast: (m: string, t: "ok"|"err") => void }) {
  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<null | "add" | { menu: MenuItem }>(null);
  const [form, setForm] = useState({ name: "", price: "", stock: "", categoryId: "", isAvailable: true, imageBase64: "" });
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [menuImages, setMenuImages] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [md, cd] = await Promise.all([api.get("/menus"), api.get("/categories")]);
      setMenus(md.data || md);
      setCats(cd.data || cd);
      setMenuImages(getMenuImages());
    } catch (e: unknown) { toast(e instanceof Error ? e.message : "Gagal load", "err"); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, []);

  const openAdd = () => {
    setForm({ name: "", price: "", stock: "", categoryId: cats[0]?.id?.toString() || "", isAvailable: true, imageBase64: "" });
    setModal("add");
  };
  const openEdit = (m: MenuItem) => {
    setForm({
      name: m.name, price: String(m.price), stock: String(m.stock),
      categoryId: String(m.categoryId), isAvailable: m.isAvailable,
      imageBase64: menuImages[m.id] || ""
    });
    setModal({ menu: m });
  };

  const save = async () => {
    if (!form.name || !form.price || !form.stock || !form.categoryId) { toast("Semua field wajib diisi", "err"); return; }
    setSaving(true);
    try {
      const payload = {
        name: form.name, price: Number(form.price), stock: Number(form.stock),
        categoryId: Number(form.categoryId), isAvailable: form.isAvailable
      };
      if (modal === "add") {
        const res = await api.post("/menus", payload);
        // Simpan gambar ke localStorage dengan ID dari response
        const newId = res.data?.id || res.id;
        if (newId && form.imageBase64) saveMenuImage(newId, form.imageBase64);
        toast("Menu ditambahkan!", "ok");
      } else if (modal && typeof modal === "object") {
        await api.put(`/menus/${modal.menu.id}`, payload);
        // Update/hapus gambar
        if (form.imageBase64) saveMenuImage(modal.menu.id, form.imageBase64);
        else deleteMenuImage(modal.menu.id);
        toast("Menu diperbarui!", "ok");
      }
      setModal(null);
      load();
    } catch (e: unknown) { toast(e instanceof Error ? e.message : "Gagal", "err"); }
    finally { setSaving(false); }
  };

  const remove = async (id: number) => {
    try {
      await api.del(`/menus/${id}`);
      deleteMenuImage(id);
      toast("Menu dihapus", "ok");
      load();
    } catch (e: unknown) { toast(e instanceof Error ? e.message : "Gagal hapus", "err"); }
    finally { setConfirm(null); }
  };

  const filtered = menus.filter(m => m.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="tab-content">
      <div className="tab-topbar">
        <div><h2 className="section-title">Menu</h2><p className="section-sub">{menus.length} item menu</p></div>
        <button className="btn-primary" onClick={openAdd}>+ Tambah Menu</button>
      </div>
      <div className="search-bar">
        <span className="search-icon">⌕</span>
        <input placeholder="Cari menu..." value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      {loading ? <div className="loader-wrap"><span className="spinner-gold" /></div> : (
        <div className="menu-grid">
          {filtered.map((m, i) => {
            const img = menuImages[m.id];
            return (
              <div className="menu-card" key={m.id} style={{ animationDelay: `${i * 30}ms` }}>
                {/* Gambar / Placeholder */}
                <div className="menu-img-wrap">
                  {img
                    ? <img src={img} alt={m.name} className="menu-img" />
                    : (
                      <div className="menu-img-placeholder">
                        <span className="menu-img-placeholder-icon">🍽</span>
                      </div>
                    )
                  }
                  <span className={`menu-badge-img ${m.isAvailable ? "badge-on" : "badge-off"}`}>
                    {m.isAvailable ? "Tersedia" : "Habis"}
                  </span>
                </div>

                <div className="menu-card-body">
                  <h4 className="menu-name">{m.name}</h4>
                  <p className="menu-cat">{cats.find(c => c.id === m.categoryId)?.name || "—"}</p>
                  <div className="menu-meta">
                    <span className="menu-price">Rp {m.price.toLocaleString("id-ID")}</span>
                    <span className="menu-stock">Stok: {m.stock}</span>
                  </div>
                  <div className="menu-actions">
                    <button className="btn-icon-edit w-full" onClick={() => openEdit(m)}>Edit</button>
                    <button className="btn-icon-del" onClick={() => setConfirm(m.id)}>✕</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modal && (
        <Modal title={modal === "add" ? "Tambah Menu" : "Edit Menu"} onClose={() => setModal(null)}>
          {/* Image Upload — full width di atas */}
          <ImageUploadField
            value={form.imageBase64}
            onChange={base64 => setForm(f => ({ ...f, imageBase64: base64 }))}
          />

          <div className="form-grid">
            <div className="form-field">
              <label>Nama Menu</label>
              <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="cth: Kopi Espresso" />
            </div>
            <div className="form-field">
              <label>Harga (Rp)</label>
              <input type="number" value={form.price} onChange={e => setForm(f => ({ ...f, price: e.target.value }))} placeholder="25000" />
            </div>
            <div className="form-field">
              <label>Stok</label>
              <input type="number" value={form.stock} onChange={e => setForm(f => ({ ...f, stock: e.target.value }))} placeholder="50" />
            </div>
            <div className="form-field">
              <label>Kategori</label>
              <select value={form.categoryId} onChange={e => setForm(f => ({ ...f, categoryId: e.target.value }))}>
                {cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          </div>
          <div className="form-field">
            <label className="toggle-label">
              <span>Tersedia</span>
              <div className={`toggle ${form.isAvailable ? "on" : ""}`} onClick={() => setForm(f => ({ ...f, isAvailable: !f.isAvailable }))}>
                <div className="toggle-knob" />
              </div>
            </label>
          </div>
          <div className="modal-footer">
            <button className="btn-ghost" onClick={() => setModal(null)}>Batal</button>
            <button className="btn-primary" onClick={save} disabled={saving}>
              {saving ? <span className="spinner-sm" /> : "Simpan"}
            </button>
          </div>
        </Modal>
      )}
      {confirm !== null && <Confirm msg="Hapus menu ini?" onYes={() => remove(confirm)} onNo={() => setConfirm(null)} />}
    </div>
  );
}

// ─── Orders Tab ───────────────────────────────────────────────────────────────
function OrdersTab({ api, toast }: { api: ReturnType<typeof useApi>; toast: (m: string, t: "ok"|"err") => void }) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<Order | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [filter, setFilter] = useState("ALL");

  const load = useCallback(async () => {
    setLoading(true);
    try { const d = await api.get("/orders"); setOrders(d.data || d); }
    catch (e: unknown) { toast(e instanceof Error ? e.message : "Gagal load", "err"); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, []);

  const updateStatus = async (id: number, status: string) => {
    setUpdatingId(id);
    try { await api.put(`/orders/${id}/status`, { status }); toast(`Status → ${status}`, "ok"); load(); setDetail(null); }
    catch (e: unknown) { toast(e instanceof Error ? e.message : "Gagal update", "err"); }
    finally { setUpdatingId(null); }
  };

  const statusColor: Record<string, string> = { PENDING: "status-pending", COMPLETED: "status-done", CANCELLED: "status-cancel" };
  const statuses = ["ALL", "PENDING", "COMPLETED", "CANCELLED"];
  const filtered = filter === "ALL" ? orders : orders.filter(o => o.status === filter);

  return (
    <div className="tab-content">
      <div className="tab-topbar">
        <div><h2 className="section-title">Pesanan</h2><p className="section-sub">{orders.length} total pesanan</p></div>
        <button className="btn-ghost-sm" onClick={load}>↻ Refresh</button>
      </div>

      <div className="filter-bar">
        {statuses.map(s => (
          <button key={s} className={`filter-chip ${filter === s ? "active" : ""}`} onClick={() => setFilter(s)}>{s}</button>
        ))}
      </div>

      {loading ? <div className="loader-wrap"><span className="spinner-gold" /></div> : (
        <div className="orders-table-wrap">
          <table className="orders-table">
            <thead>
              <tr><th>#ID</th><th>Customer</th><th>Total</th><th>Status</th><th>Waktu</th><th>Aksi</th></tr>
            </thead>
            <tbody>
              {filtered.map((o, i) => (
                <tr key={o.id} style={{ animationDelay: `${i * 25}ms` }}>
                  <td><span className="order-id">#{o.id}</span></td>
                  <td>{o.user?.username || "—"}</td>
                  <td><strong>Rp {o.totalPrice?.toLocaleString("id-ID") || "—"}</strong></td>
                  <td><span className={`status-chip ${statusColor[o.status] || ""}`}>{o.status}</span></td>
                  <td className="time-cell">{new Date(o.createdAt).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" })}</td>
                  <td>
                    <div className="table-actions">
                      <button className="btn-icon-view" onClick={() => setDetail(o)}>Detail</button>
                      {o.status === "PENDING" && (
                        <>
                          <button className="btn-complete" disabled={updatingId === o.id} onClick={() => updateStatus(o.id, "COMPLETED")}>✓</button>
                          <button className="btn-cancel" disabled={updatingId === o.id} onClick={() => updateStatus(o.id, "CANCELLED")}>✕</button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && <p className="empty-msg">Tidak ada pesanan {filter !== "ALL" ? filter.toLowerCase() : ""}</p>}
        </div>
      )}

      {detail && (
        <Modal title={`Detail Pesanan #${detail.id}`} onClose={() => setDetail(null)}>
          <div className="order-detail">
            <div className="detail-row"><span>Customer</span><strong>{detail.user?.username || "—"}</strong></div>
            <div className="detail-row"><span>Status</span><span className={`status-chip ${statusColor[detail.status]}`}>{detail.status}</span></div>
            <div className="detail-row"><span>Total</span><strong>Rp {detail.totalPrice?.toLocaleString("id-ID")}</strong></div>
            <div className="detail-row"><span>Waktu</span><span>{new Date(detail.createdAt).toLocaleString("id-ID")}</span></div>
            <div className="detail-items">
              <p className="detail-items-title">Item Pesanan</p>
              {(detail.items || []).map((item, i) => (
                <div className="detail-item" key={i}>
                  <span>{item.menu?.name || `Menu #${item.menuId}`}</span>
                  <span>x{item.quantity}</span>
                  <span>Rp {((item.menu?.price || 0) * item.quantity).toLocaleString("id-ID")}</span>
                </div>
              ))}
            </div>
            {detail.status === "PENDING" && (
              <div className="modal-footer">
                <button className="btn-complete-lg" disabled={updatingId === detail.id} onClick={() => updateStatus(detail.id, "COMPLETED")}>✓ Selesaikan</button>
                <button className="btn-danger" disabled={updatingId === detail.id} onClick={() => updateStatus(detail.id, "CANCELLED")}>✕ Batalkan</button>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

// ─── Dashboard Stats ──────────────────────────────────────────────────────────
function DashboardTab({ api }: { api: ReturnType<typeof useApi> }) {
  const [stats, setStats] = useState({ menus: 0, cats: 0, orders: 0, pending: 0, revenue: 0 });
  const [loading, setLoading] = useState(true);
  const username = typeof window !== "undefined" ? localStorage.getItem("username") || "Manager" : "Manager";

  useEffect(() => {
    Promise.all([api.get("/menus"), api.get("/categories"), api.get("/orders")])
      .then(([m, c, o]) => {
        const menus = m.data || m;
        const cats = c.data || c;
        const orders: Order[] = o.data || o;
        const pending = orders.filter((x: Order) => x.status === "PENDING").length;
        const revenue = orders.filter((x: Order) => x.status === "COMPLETED").reduce((s: number, x: Order) => s + (Number(x.totalPrice) || 0), 0);
        setStats({ menus: menus.length, cats: cats.length, orders: orders.length, pending, revenue });
      })
      .finally(() => setLoading(false));
  }, []);

  const cards = [
    { label: "Total Menu", value: stats.menus, icon: "🍽", color: "card-amber" },
    { label: "Kategori", value: stats.cats, icon: "📂", color: "card-teal" },
    { label: "Total Pesanan", value: stats.orders, icon: "📋", color: "card-indigo" },
    { label: "Pending", value: stats.pending, icon: "⏳", color: "card-rose" },
  ];

  return (
    <div className="tab-content">
      <div className="dash-hero">
        <h2 className="dash-greeting">Selamat datang,</h2>
        <h1 className="dash-name">{username} 👋</h1>
        <p className="dash-sub">Berikut ringkasan operasional café hari ini</p>
      </div>

      {loading ? <div className="loader-wrap"><span className="spinner-gold" /></div> : (
        <>
          <div className="stat-grid">
            {cards.map((c, i) => (
              <div className={`stat-card ${c.color}`} key={i} style={{ animationDelay: `${i * 80}ms` }}>
                <span className="stat-icon">{c.icon}</span>
                <div className="stat-info">
                  <p className="stat-label">{c.label}</p>
                  <p className="stat-value">{c.value}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="revenue-card">
            <div className="rev-left">
              <p className="rev-label">Total Revenue (Selesai)</p>
              <p className="rev-value">Rp {stats.revenue.toLocaleString("id-ID")}</p>
            </div>
            <div className="rev-icon">💰</div>
          </div>
        </>
      )}
    </div>
  );
}

// ─── Main Manager Page ────────────────────────────────────────────────────────
export default function ManagerPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("dashboard");
  const [toast, setToast] = useState<{ msg: string; type: "ok" | "err" } | null>(null);
  const api = useApi();

  useEffect(() => {
    const token = localStorage.getItem("accessToken");
    const role = localStorage.getItem("userRole");
    if (!token || role !== "MANAGER") router.replace("/auth");
  }, []);

  const showToast = (msg: string, type: "ok" | "err") => setToast({ msg, type });

  const logout = () => {
    localStorage.clear();
    router.replace("/auth/login");
  };

  const navItems: { key: Tab; label: string; icon: string }[] = [
    { key: "dashboard", label: "Dashboard", icon: "⊞" },
    { key: "categories", label: "Kategori", icon: "📂" },
    { key: "menus", label: "Menu", icon: "🍽" },
    { key: "orders", label: "Pesanan", icon: "📋" },
  ];

  return (
    <div className="mgr-root">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-icon-sm">☕</div>
          <span className="brand-text">Café POS</span>
        </div>
        <nav className="sidebar-nav">
          {navItems.map(n => (
            <button key={n.key} className={`nav-item ${tab === n.key ? "active" : ""}`} onClick={() => setTab(n.key)}>
              <span className="nav-icon">{n.icon}</span>
              <span>{n.label}</span>
            </button>
          ))}
        </nav>
        <button className="logout-btn" onClick={logout}>
          <span>⎋</span> Logout
        </button>
      </aside>

      {/* Main */}
      <main className="mgr-main">
        {tab === "dashboard"  && <DashboardTab api={api} />}
        {tab === "categories" && <CategoriesTab api={api} toast={showToast} />}
        {tab === "menus"      && <MenusTab api={api} toast={showToast} />}
        {tab === "orders"     && <OrdersTab api={api} toast={showToast} />}
      </main>

      {toast && <Toast msg={toast.msg} type={toast.type} onDone={() => setToast(null)} />}

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:wght@300;500;700&family=DM+Sans:wght@300;400;500;600&display=swap');
        *{box-sizing:border-box;margin:0;padding:0;}

        .mgr-root{display:flex;min-height:100vh;background:#0d0d12;font-family:'DM Sans',sans-serif;color:#e8e0d0;}

        /* Sidebar */
        .sidebar{width:220px;min-height:100vh;background:rgba(255,255,255,0.03);border-right:1px solid rgba(255,255,255,0.07);display:flex;flex-direction:column;padding:24px 16px;position:sticky;top:0;height:100vh;}
        .sidebar-brand{display:flex;align-items:center;gap:10px;padding:0 8px 28px;}
        .brand-icon-sm{font-size:22px;background:linear-gradient(135deg,#c8963a,#e8b84b);width:38px;height:38px;border-radius:10px;display:flex;align-items:center;justify-content:center;}
        .brand-text{font-family:'Fraunces',serif;font-size:18px;font-weight:500;color:#f0e6cc;}
        .sidebar-nav{flex:1;display:flex;flex-direction:column;gap:4px;}
        .nav-item{display:flex;align-items:center;gap:12px;padding:11px 12px;border-radius:10px;border:none;background:none;color:rgba(255,255,255,0.45);font-family:'DM Sans',sans-serif;font-size:14px;font-weight:500;cursor:pointer;transition:all .2s;text-align:left;width:100%;}
        .nav-item:hover{background:rgba(255,255,255,0.06);color:rgba(255,255,255,0.8);}
        .nav-item.active{background:rgba(200,150,58,0.15);color:#e8b84b;border:1px solid rgba(200,150,58,0.25);}
        .nav-icon{font-size:16px;width:20px;text-align:center;}
        .logout-btn{display:flex;align-items:center;gap:8px;padding:11px 12px;border-radius:10px;border:none;background:none;color:rgba(255,100,100,0.5);font-family:'DM Sans',sans-serif;font-size:13px;cursor:pointer;transition:all .2s;}
        .logout-btn:hover{background:rgba(220,53,69,0.1);color:#ff6b6b;}

        /* Main */
        .mgr-main{flex:1;padding:32px;overflow-y:auto;max-width:calc(100vw - 220px);}
        .tab-content{animation:fadeUp .35s ease;}
        @keyframes fadeUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}

        /* Topbar */
        .tab-topbar{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:24px;}
        .section-title{font-family:'Fraunces',serif;font-size:28px;font-weight:500;color:#f0e6cc;letter-spacing:-.5px;}
        .section-sub{font-size:13px;color:rgba(255,255,255,0.35);margin-top:3px;}

        /* Buttons */
        .btn-primary{background:linear-gradient(135deg,#c8963a,#e8b84b);border:none;border-radius:10px;padding:10px 18px;font-family:'DM Sans',sans-serif;font-size:13.5px;font-weight:600;color:#1a1008;cursor:pointer;transition:all .2s;display:flex;align-items:center;gap:6px;white-space:nowrap;}
        .btn-primary:hover{transform:translateY(-1px);box-shadow:0 4px 16px rgba(200,150,58,.35);}
        .btn-primary:disabled{opacity:.6;cursor:not-allowed;transform:none;}
        .btn-ghost{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:10px 18px;font-family:'DM Sans',sans-serif;font-size:13.5px;color:rgba(255,255,255,.6);cursor:pointer;transition:all .2s;}
        .btn-ghost:hover{background:rgba(255,255,255,.1);color:#fff;}
        .btn-ghost-sm{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);border-radius:8px;padding:8px 14px;font-family:'DM Sans',sans-serif;font-size:13px;color:rgba(255,255,255,.5);cursor:pointer;transition:all .2s;}
        .btn-ghost-sm:hover{color:#fff;}
        .btn-danger{background:rgba(220,53,69,.15);border:1px solid rgba(220,53,69,.3);border-radius:10px;padding:10px 18px;font-family:'DM Sans',sans-serif;font-size:13.5px;color:#ff8a95;cursor:pointer;transition:all .2s;}
        .btn-danger:hover{background:rgba(220,53,69,.25);}
        .btn-icon-edit{background:rgba(200,150,58,.1);border:1px solid rgba(200,150,58,.2);border-radius:7px;padding:6px 10px;color:#c8963a;cursor:pointer;font-size:13px;transition:all .2s;}
        .btn-icon-edit:hover{background:rgba(200,150,58,.2);}
        .btn-icon-del{background:rgba(220,53,69,.08);border:1px solid rgba(220,53,69,.2);border-radius:7px;padding:6px 10px;color:#ff8a95;cursor:pointer;font-size:13px;transition:all .2s;}
        .btn-icon-del:hover{background:rgba(220,53,69,.18);}
        .btn-icon-view{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);border-radius:7px;padding:5px 10px;color:rgba(255,255,255,.6);cursor:pointer;font-size:12px;transition:all .2s;}
        .btn-icon-view:hover{color:#fff;}
        .btn-complete{background:rgba(34,197,94,.1);border:1px solid rgba(34,197,94,.25);border-radius:7px;padding:5px 9px;color:#4ade80;cursor:pointer;font-size:12px;transition:all .2s;}
        .btn-complete:hover{background:rgba(34,197,94,.2);}
        .btn-cancel{background:rgba(220,53,69,.08);border:1px solid rgba(220,53,69,.2);border-radius:7px;padding:5px 9px;color:#ff8a95;cursor:pointer;font-size:12px;transition:all .2s;}
        .btn-cancel:hover{background:rgba(220,53,69,.18);}
        .btn-complete-lg{background:rgba(34,197,94,.15);border:1px solid rgba(34,197,94,.3);border-radius:10px;padding:10px 20px;color:#4ade80;cursor:pointer;font-family:'DM Sans',sans-serif;font-size:13.5px;transition:all .2s;}
        .btn-complete-lg:hover{background:rgba(34,197,94,.25);}
        .w-full{flex:1;}

        /* Categories */
        .card-grid-1{display:flex;flex-direction:column;gap:8px;}
        .cat-row{display:flex;align-items:center;gap:14px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);border-radius:12px;padding:14px 16px;animation:fadeUp .3s ease both;transition:border-color .2s;}
        .cat-row:hover{border-color:rgba(200,150,58,.2);}
        .cat-badge{width:36px;height:36px;background:linear-gradient(135deg,rgba(200,150,58,.2),rgba(200,150,58,.1));border-radius:9px;display:flex;align-items:center;justify-content:center;font-weight:700;color:#c8963a;font-size:15px;flex-shrink:0;}
        .cat-name{flex:1;font-size:14.5px;font-weight:500;color:#f0e6cc;}
        .cat-id{font-size:12px;color:rgba(255,255,255,.25);}
        .row-actions{display:flex;gap:6px;}

        /* ── Menu Card (with image) ── */
        .search-bar{display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09);border-radius:11px;padding:10px 14px;margin-bottom:20px;}
        .search-icon{color:rgba(255,255,255,.3);font-size:18px;}
        .search-bar input{background:none;border:none;outline:none;font-family:'DM Sans',sans-serif;font-size:14px;color:#e8e0d0;flex:1;}
        .search-bar input::placeholder{color:rgba(255,255,255,.25);}
        .menu-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:16px;}
        .menu-card{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);border-radius:16px;overflow:hidden;display:flex;flex-direction:column;animation:fadeUp .3s ease both;transition:all .2s;}
        .menu-card:hover{border-color:rgba(200,150,58,.25);transform:translateY(-3px);box-shadow:0 8px 24px rgba(0,0,0,.3);}

        /* Image wrapper */
        .menu-img-wrap{position:relative;width:100%;height:140px;overflow:hidden;flex-shrink:0;}
        .menu-img{width:100%;height:100%;object-fit:cover;transition:transform .3s;}
        .menu-card:hover .menu-img{transform:scale(1.05);}
        .menu-img-placeholder{width:100%;height:100%;background:linear-gradient(135deg,rgba(200,150,58,.08),rgba(255,255,255,.03));display:flex;align-items:center;justify-content:center;}
        .menu-img-placeholder-icon{font-size:40px;opacity:.3;}
        .menu-badge-img{position:absolute;top:8px;right:8px;border-radius:6px;padding:3px 9px;font-size:11px;font-weight:600;backdrop-filter:blur(6px);}

        /* Card body */
        .menu-card-body{padding:14px;display:flex;flex-direction:column;gap:6px;flex:1;}
        .menu-name{font-size:14.5px;font-weight:600;color:#f0e6cc;}
        .menu-cat{font-size:12px;color:rgba(255,255,255,.35);}
        .menu-meta{display:flex;justify-content:space-between;align-items:center;margin-top:2px;}
        .menu-price{font-size:14px;font-weight:700;color:#c8963a;}
        .menu-stock{font-size:12px;color:rgba(255,255,255,.3);}
        .menu-actions{display:flex;gap:6px;margin-top:6px;}

        /* ── Image Upload Zone ── */
        .img-upload-zone{border:2px dashed rgba(255,255,255,.12);border-radius:12px;cursor:pointer;transition:all .2s;overflow:hidden;min-height:120px;display:flex;align-items:center;justify-content:center;}
        .img-upload-zone:hover{border-color:rgba(200,150,58,.4);background:rgba(200,150,58,.04);}
        .img-upload-zone.has-img{border-style:solid;border-color:rgba(200,150,58,.25);}
        .img-placeholder{display:flex;flex-direction:column;align-items:center;gap:8px;padding:24px;}
        .img-placeholder-icon{font-size:32px;opacity:.4;}
        .img-placeholder-text{font-size:13px;color:rgba(255,255,255,.4);text-align:center;}
        .img-placeholder-sub{font-size:11px;color:rgba(255,255,255,.2);}
        .img-preview-wrap{position:relative;width:100%;display:flex;flex-direction:column;align-items:center;}
        .img-preview{width:100%;max-height:200px;object-fit:cover;display:block;}
        .img-remove-btn{position:absolute;top:8px;right:8px;background:rgba(0,0,0,.6);border:1px solid rgba(255,255,255,.2);border-radius:7px;padding:4px 10px;color:rgba(255,255,255,.7);cursor:pointer;font-size:12px;backdrop-filter:blur(4px);transition:all .2s;}
        .img-remove-btn:hover{background:rgba(220,53,69,.4);color:#fff;}

        /* badge on card */
        .badge-on{background:rgba(34,197,94,.12);color:#4ade80;border:1px solid rgba(34,197,94,.2);}
        .badge-off{background:rgba(220,53,69,.1);color:#ff8a95;border:1px solid rgba(220,53,69,.2);}

        /* Orders */
        .filter-bar{display:flex;gap:8px;margin-bottom:20px;flex-wrap:wrap;}
        .filter-chip{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);border-radius:8px;padding:6px 14px;font-family:'DM Sans',sans-serif;font-size:13px;color:rgba(255,255,255,.45);cursor:pointer;transition:all .2s;}
        .filter-chip:hover{color:rgba(255,255,255,.7);}
        .filter-chip.active{background:rgba(200,150,58,.15);border-color:rgba(200,150,58,.35);color:#e8b84b;}
        .orders-table-wrap{overflow-x:auto;border-radius:14px;border:1px solid rgba(255,255,255,.07);}
        .orders-table{width:100%;border-collapse:collapse;}
        .orders-table th{background:rgba(255,255,255,.04);padding:12px 16px;text-align:left;font-size:12px;font-weight:600;color:rgba(255,255,255,.35);text-transform:uppercase;letter-spacing:.6px;white-space:nowrap;}
        .orders-table td{padding:14px 16px;border-top:1px solid rgba(255,255,255,.05);font-size:13.5px;color:rgba(255,255,255,.75);animation:fadeUp .3s ease both;}
        .orders-table tr:hover td{background:rgba(255,255,255,.02);}
        .order-id{font-family:'Fraunces',serif;color:#c8963a;font-weight:500;}
        .time-cell{font-size:12px;color:rgba(255,255,255,.35);}
        .table-actions{display:flex;gap:6px;align-items:center;}
        .status-chip{border-radius:6px;padding:3px 10px;font-size:12px;font-weight:600;}
        .status-pending{background:rgba(251,191,36,.12);color:#fbbf24;border:1px solid rgba(251,191,36,.25);}
        .status-done{background:rgba(34,197,94,.1);color:#4ade80;border:1px solid rgba(34,197,94,.2);}
        .status-cancel{background:rgba(220,53,69,.1);color:#ff8a95;border:1px solid rgba(220,53,69,.2);}
        .empty-msg{text-align:center;padding:40px;color:rgba(255,255,255,.25);font-size:14px;}

        /* Order Detail */
        .order-detail{display:flex;flex-direction:column;gap:12px;}
        .detail-row{display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid rgba(255,255,255,.06);font-size:14px;}
        .detail-row span:first-child{color:rgba(255,255,255,.4);}
        .detail-items{margin-top:8px;}
        .detail-items-title{font-size:12px;text-transform:uppercase;letter-spacing:.6px;color:rgba(255,255,255,.3);margin-bottom:10px;}
        .detail-item{display:flex;justify-content:space-between;padding:8px 12px;background:rgba(255,255,255,.03);border-radius:8px;margin-bottom:6px;font-size:13.5px;}

        /* Dashboard */
        .dash-hero{margin-bottom:32px;}
        .dash-greeting{font-size:14px;color:rgba(255,255,255,.35);text-transform:uppercase;letter-spacing:.8px;}
        .dash-name{font-family:'Fraunces',serif;font-size:36px;font-weight:500;color:#f0e6cc;margin:4px 0 8px;letter-spacing:-.5px;}
        .dash-sub{font-size:13.5px;color:rgba(255,255,255,.35);}
        .stat-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:14px;margin-bottom:16px;}
        .stat-card{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);border-radius:16px;padding:20px;display:flex;align-items:center;gap:14px;animation:fadeUp .4s ease both;transition:all .2s;}
        .stat-card:hover{transform:translateY(-2px);}
        .card-amber{border-color:rgba(200,150,58,.2);}
        .card-teal{border-color:rgba(20,184,166,.2);}
        .card-indigo{border-color:rgba(99,102,241,.2);}
        .card-rose{border-color:rgba(244,63,94,.2);}
        .stat-icon{font-size:28px;}
        .stat-label{font-size:12px;color:rgba(255,255,255,.35);margin-bottom:4px;}
        .stat-value{font-family:'Fraunces',serif;font-size:28px;font-weight:500;color:#f0e6cc;line-height:1;}
        .revenue-card{background:linear-gradient(135deg,rgba(200,150,58,.12),rgba(200,150,58,.05));border:1px solid rgba(200,150,58,.25);border-radius:16px;padding:24px 28px;display:flex;justify-content:space-between;align-items:center;animation:fadeUp .5s .15s ease both;}
        .rev-label{font-size:13px;color:rgba(255,255,255,.4);margin-bottom:8px;}
        .rev-value{font-family:'Fraunces',serif;font-size:32px;font-weight:500;color:#e8b84b;letter-spacing:-.5px;}
        .rev-icon{font-size:40px;opacity:.6;}

        /* Modal */
        .modal-overlay{position:fixed;inset:0;background:rgba(0,0,0,.6);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;z-index:100;padding:20px;animation:fadeIn .2s ease;}
        @keyframes fadeIn{from{opacity:0}to{opacity:1}}
        .modal-box{background:#16161e;border:1px solid rgba(255,255,255,.1);border-radius:18px;padding:28px;width:100%;max-width:480px;animation:slideUp .25s cubic-bezier(.34,1.56,.64,1);max-height:90vh;overflow-y:auto;}
        @keyframes slideUp{from{transform:translateY(20px);opacity:0}to{transform:translateY(0);opacity:1}}
        .modal-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:24px;}
        .modal-header h3{font-family:'Fraunces',serif;font-size:20px;font-weight:500;color:#f0e6cc;}
        .modal-close{background:none;border:none;color:rgba(255,255,255,.3);cursor:pointer;font-size:18px;line-height:1;padding:4px;}
        .modal-close:hover{color:rgba(255,255,255,.7);}
        .modal-footer{display:flex;gap:10px;justify-content:flex-end;margin-top:24px;}

        /* Confirm */
        .confirm-box{background:#16161e;border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:24px;width:100%;max-width:320px;text-align:center;animation:slideUp .2s ease;}
        .confirm-box p{font-size:15px;color:rgba(255,255,255,.7);margin-bottom:20px;}
        .confirm-actions{display:flex;gap:10px;justify-content:center;}

        /* Form */
        .form-field{display:flex;flex-direction:column;gap:7px;margin-bottom:14px;}
        .form-field label{font-size:13px;font-weight:500;color:rgba(255,255,255,.45);}
        .form-field input,.form-field select{background:rgba(255,255,255,.06);border:1.5px solid rgba(255,255,255,.1);border-radius:10px;padding:11px 14px;font-family:'DM Sans',sans-serif;font-size:14px;color:#e8e0d0;outline:none;transition:all .2s;}
        .form-field input::placeholder{color:rgba(255,255,255,.2);}
        .form-field input:focus,.form-field select:focus{border-color:#c8963a;background:rgba(200,150,58,.07);}
        .form-field select option{background:#16161e;color:#e8e0d0;}
        .form-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 14px;}
        .toggle-label{display:flex;align-items:center;justify-content:space-between;cursor:pointer;}
        .toggle{width:42px;height:24px;background:rgba(255,255,255,.1);border-radius:12px;position:relative;transition:background .2s;border:1px solid rgba(255,255,255,.12);}
        .toggle.on{background:rgba(200,150,58,.4);border-color:rgba(200,150,58,.5);}
        .toggle-knob{width:18px;height:18px;background:#fff;border-radius:50%;position:absolute;top:2px;left:2px;transition:transform .2s;box-shadow:0 1px 4px rgba(0,0,0,.3);}
        .toggle.on .toggle-knob{transform:translateX(18px);}

        /* Toast */
        .toast{position:fixed;bottom:28px;right:28px;padding:12px 20px;border-radius:12px;font-size:14px;font-weight:500;z-index:200;animation:slideInRight .3s ease;box-shadow:0 8px 32px rgba(0,0,0,.3);}
        .toast-ok{background:#1a2e1a;border:1px solid rgba(34,197,94,.3);color:#4ade80;}
        .toast-err{background:#2e1a1a;border:1px solid rgba(220,53,69,.3);color:#ff8a95;}
        @keyframes slideInRight{from{transform:translateX(60px);opacity:0}to{transform:translateX(0);opacity:1}}

        /* Loaders */
        .loader-wrap{display:flex;justify-content:center;padding:60px;}
        .spinner-gold{display:inline-block;width:32px;height:32px;border:3px solid rgba(200,150,58,.2);border-top-color:#c8963a;border-radius:50%;animation:spin .7s linear infinite;}
        .spinner-sm{display:inline-block;width:16px;height:16px;border:2px solid rgba(26,16,8,.3);border-top-color:#1a1008;border-radius:50%;animation:spin .7s linear infinite;}
        @keyframes spin{to{transform:rotate(360deg)}}

        /* ══ Tablet ≤900px ══ */
        @media(max-width:900px){
          .mgr-root{flex-direction:column;}
          .sidebar{width:100%;min-height:unset;height:auto;flex-direction:column;padding:12px 16px 0;position:sticky;top:0;z-index:50;border-right:none;border-bottom:1px solid rgba(255,255,255,.08);background:#0d0d12;}
          .sidebar-brand{padding:0 4px 10px;}
          .sidebar-nav{flex-direction:row;overflow-x:auto;gap:4px;padding-bottom:10px;scrollbar-width:none;}
          .sidebar-nav::-webkit-scrollbar{display:none;}
          .nav-item{flex-direction:column;gap:4px;padding:8px 12px;font-size:11px;white-space:nowrap;min-width:64px;align-items:center;}
          .nav-icon{font-size:18px;width:auto;}
          .logout-btn{display:none;}
          .mgr-main{max-width:100%;padding:20px 16px;}
          .dash-name{font-size:28px;}
          .stat-grid{grid-template-columns:repeat(2,1fr);}
          .menu-grid{grid-template-columns:repeat(auto-fill,minmax(170px,1fr));}
          .orders-table th:nth-child(5),.orders-table td:nth-child(5){display:none;}
        }

        /* ══ Mobile ≤600px ══ */
        @media(max-width:600px){
          .mgr-main{padding:16px 12px;}
          .tab-topbar{flex-direction:column;gap:12px;align-items:stretch;}
          .tab-topbar .btn-primary{justify-content:center;}
          .section-title{font-size:22px;}
          .dash-hero{margin-bottom:20px;}
          .dash-name{font-size:24px;}
          .stat-grid{grid-template-columns:repeat(2,1fr);gap:10px;}
          .stat-card{padding:14px;gap:10px;}
          .stat-icon{font-size:22px;}
          .stat-value{font-size:22px;}
          .revenue-card{padding:18px;flex-wrap:wrap;gap:8px;}
          .rev-value{font-size:24px;}
          .rev-icon{font-size:28px;}
          .cat-row{padding:11px 12px;gap:10px;}
          .menu-grid{grid-template-columns:repeat(2,1fr);gap:10px;}
          .menu-img-wrap{height:110px;}
          .menu-card-body{padding:10px;}
          .menu-name{font-size:13px;}
          .menu-price{font-size:13px;}
          .search-bar{padding:9px 12px;}
          .modal-box{padding:20px;border-radius:14px;max-width:100%;}
          .form-grid{grid-template-columns:1fr;}
          .modal-footer{flex-direction:column-reverse;}
          .modal-footer button{width:100%;justify-content:center;}
          .orders-table th,.orders-table td{padding:10px 8px;font-size:12px;}
          .orders-table th:nth-child(2),.orders-table td:nth-child(2),
          .orders-table th:nth-child(5),.orders-table td:nth-child(5){display:none;}
          .table-actions{flex-wrap:wrap;gap:4px;}
          .toast{bottom:16px;right:12px;left:12px;text-align:center;}
          .sidebar{padding:10px 12px 0;}
          .brand-text{font-size:16px;}
          .nav-item{padding:7px 10px;font-size:10px;min-width:56px;}
          .nav-icon{font-size:16px;}
        }

        /* ══ XS ≤380px ══ */
        @media(max-width:380px){
          .menu-grid{grid-template-columns:1fr 1fr;}
          .stat-grid{grid-template-columns:1fr 1fr;}
          .nav-item{min-width:44px;padding:6px 6px;}
        }
      `}</style>
    </div>
  );
}