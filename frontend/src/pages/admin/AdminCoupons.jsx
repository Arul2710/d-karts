import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil, Trash2, Gift } from 'lucide-react';
import api from '../../services/api';
import Button from '../../components/common/Button';
import AdminPage from '../../components/admin/AdminPage';
import ConfirmModal from '../../components/admin/ConfirmModal';

const empty = { code: '', type: 'percentage', value: '', minPurchase: 0, maxDiscount: 0, usageLimit: 0, expiresAt: '', isActive: true };

export default function AdminCoupons() {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [savingOffer, setSavingOffer] = useState(false);
  const [products, setProducts] = useState([]);
  const [freeGift, setFreeGift] = useState({ enabled: false, minCartValue: 0, product: '', message: '' });
  const load = () => api.get('/admin/coupons').then((r) => setItems(r.data.data.items || [])).catch(() => {});
  useEffect(() => { load();
    api.get('/admin/settings').then((r) => { const fg = r.data?.data?.item?.freeGift || {}; setFreeGift({ enabled: !!fg.enabled, minCartValue: Number(fg.minCartValue || 0), product: fg.product?._id || fg.product || '', message: fg.message || '' }); }).catch(() => {});
    api.get('/admin/products?limit=200&sort=newest').then((r) => setProducts(r.data?.data?.items || r.data?.data?.products || [])).catch(() => {});
  }, []);
  const save = async () => {
    try {
      if (!String(form.code || '').trim()) return toast.error('Coupon code is required');
      if (form.value === '' || Number.isNaN(Number(form.value))) return toast.error('Value is required');
      if (!form.expiresAt) return toast.error('Expiry date is required');
      const payload = { ...form, code: String(form.code).toUpperCase().trim(), value: Number(form.value || 0), minPurchase: Number(form.minPurchase || 0), maxDiscount: Number(form.maxDiscount || 0), usageLimit: Math.max(0, parseInt(form.usageLimit || 0, 10) || 0) };
      if (editing) await api.put(`/admin/coupons/${editing}`, payload); else await api.post('/admin/coupons', payload);
      toast.success('Coupon saved'); setForm(empty); setEditing(null); load();
    } catch (e) { toast.error(e.response?.data?.message || 'Failed'); }
  };
  const edit = (c) => { setEditing(c._id); setForm({ code: c.code || '', type: c.type || 'percentage', value: c.value ?? '', minPurchase: c.minPurchase ?? 0, maxDiscount: c.maxDiscount ?? 0, usageLimit: c.usageLimit ?? 0, expiresAt: c.expiresAt ? String(c.expiresAt).slice(0, 10) : '', isActive: c.isActive !== false }); };
  const del = async () => { if (!confirm) return; try { await api.delete(`/admin/coupons/${confirm}`); toast.success('Coupon deleted'); setConfirm(null); load(); } catch (e) { toast.error(e.response?.data?.message || 'Failed'); } };
  const saveFreeGift = async () => {
    try {
      if (freeGift.enabled && (!freeGift.product || Number(freeGift.minCartValue || 0) <= 0)) return toast.error('Select a gift product and minimum cart value');
      setSavingOffer(true);
      await api.put('/admin/settings', { freeGift: { enabled: !!freeGift.enabled, minCartValue: Math.max(0, Number(freeGift.minCartValue || 0)), product: freeGift.product || null, message: String(freeGift.message || '').trim() } });
      toast.success('Free gift offer saved');
    } catch (e) { toast.error(e.response?.data?.message || 'Failed to save offer'); }
    finally { setSavingOffer(false); }
  };

  return (
    <AdminPage title="Coupons & Offers" subtitle="Create discount codes and configure cart offers.">
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="rounded-2xl border border-line bg-white p-5 shadow-card overflow-x-auto -mx-2 px-2 sm:mx-0 sm:px-5">
          <table className="w-full min-w-[560px] text-sm">
            <thead><tr className="border-b border-line text-left text-muted"><th className="py-2 pr-3">Code</th><th className="py-2 pr-3">Type</th><th className="py-2 pr-3">Value</th><th className="py-2 pr-3">Usage</th><th className="py-2 pr-3">Active</th><th className="py-2 text-right">Actions</th></tr></thead>
            <tbody>
              {items.map((c) => (
                <tr key={c._id} className="border-b border-line/60 last:border-0">
                  <td className="py-3 pr-3 font-medium text-ink">{c.code}</td><td className="py-3 pr-3 capitalize text-muted">{c.type}</td><td className="py-3 pr-3 text-muted">{c.type === 'percentage' ? `${c.value}%` : `Rs. ${c.value}`}</td>
                  <td className="py-3 pr-3 text-muted">{c.usedCount || 0}{c.usageLimit ? ` / ${c.usageLimit}` : ' / Unlimited'}</td>
                  <td className="py-3 pr-3"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${c.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>{c.isActive ? 'Yes' : 'No'}</span></td>
                  <td className="py-3 text-right"><div className="inline-flex gap-2"><button onClick={() => edit(c)} className="rounded-lg p-2 text-muted hover:bg-surface hover:text-accent"><Pencil size={15} /></button><button onClick={() => setConfirm(c._id)} className="rounded-lg p-2 text-muted hover:bg-red-50 hover:text-red-600"><Trash2 size={15} /></button></div></td>
                </tr>
              ))}
              {!items.length && <tr><td colSpan="6" className="py-8 text-center text-muted">No coupons yet.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="rounded-2xl border border-line bg-white p-5 shadow-card space-y-3">
          <p className="font-heading text-2xl text-ink">{editing ? 'Edit' : 'Add'} Coupon</p>
          <label className="block text-sm text-muted">Coupon code<input placeholder="e.g. WELCOME10" value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))} className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-accent" /></label>
          <label className="block text-sm text-muted">Discount type<select value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))} className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-accent"><option value="percentage">Percentage (%)</option><option value="fixed">Fixed amount (Rs.)</option></select></label>
          <label className="block text-sm text-muted">{form.type === 'percentage' ? 'Discount value (%)' : 'Discount value (Rs.)'}<input type="number" min="0" placeholder={form.type === 'percentage' ? 'e.g. 10' : 'e.g. 100'} value={form.value} onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))} className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-accent" /></label>
          <label className="block text-sm text-muted">Minimum purchase (Rs.)<input type="number" min="0" placeholder="e.g. 499" value={form.minPurchase} onChange={(e) => setForm((f) => ({ ...f, minPurchase: e.target.value }))} className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-accent" /></label>
          <label className="block text-sm text-muted">Max discount (Rs., 0 = no limit)<input type="number" min="0" placeholder="e.g. 200" value={form.maxDiscount} onChange={(e) => setForm((f) => ({ ...f, maxDiscount: e.target.value }))} className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-accent" /></label>
          <label className="block text-sm text-muted">Customer usage limit (0 = unlimited)<input type="number" min="0" placeholder="e.g. 200" value={form.usageLimit} onChange={(e) => setForm((f) => ({ ...f, usageLimit: e.target.value }))} className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-accent" /></label>
          <label className="block text-sm text-muted">Expiry date<input type="date" value={form.expiresAt} onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))} className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-accent" /></label>
          <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))} />Active</label>
          <Button onClick={save} className="w-full">Save</Button>
          {editing && <Button variant="secondary" className="w-full" onClick={() => { setEditing(null); setForm(empty); }}>Cancel</Button>}
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-line bg-white p-5 shadow-card space-y-4">
        <div className="flex items-center gap-2 text-ink"><Gift size={18} className="text-accent" /><p className="font-heading text-xl">Free Gift Offer</p></div>
        <p className="text-sm text-muted">Show a free gift when cart value reaches a target. Customer sees the gift and can claim it (added as Rs. 0). You can disable this anytime.</p>
        <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={!!freeGift.enabled} onChange={(e) => setFreeGift((f) => ({ ...f, enabled: e.target.checked }))} />Enable free gift offer</label>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block text-sm"><span className="mb-1 block text-muted">Minimum cart value (Rs.)</span><input type="number" min="0" value={freeGift.minCartValue ?? 0} onChange={(e) => setFreeGift((f) => ({ ...f, minCartValue: e.target.value }))} className="w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-accent" placeholder="e.g. 999" /></label>
          <label className="block text-sm"><span className="mb-1 block text-muted">Free gift product</span>
            <select value={freeGift.product || ''} onChange={(e) => setFreeGift((f) => ({ ...f, product: e.target.value }))} className="w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-accent">
              <option value="">Select a product</option>
              {products.map((p) => <option key={p._id} value={p._id}>{p.name} (Rs. {p.price}){p.isActive === false ? ' - inactive' : ''}</option>)}
            </select>
          </label>
          <label className="block text-sm md:col-span-2"><span className="mb-1 block text-muted">Message (optional)</span><input value={freeGift.message || ''} onChange={(e) => setFreeGift((f) => ({ ...f, message: e.target.value }))} className="w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-accent" placeholder="e.g. Add more and claim your free gift!" /></label>
        </div>
        {freeGift.enabled && (!freeGift.product || Number(freeGift.minCartValue || 0) <= 0) && <p className="text-xs text-amber-700">Select a gift product and set minimum cart value to activate this offer.</p>}
        <Button onClick={saveFreeGift} disabled={savingOffer}>{savingOffer ? 'Saving...' : 'Save Free Gift Offer'}</Button>
      </div>

          <ConfirmModal open={!!confirm} title="Delete coupon" message="Delete this coupon?" onConfirm={del} onClose={() => setConfirm(null)} />
    </AdminPage>
  );
}
