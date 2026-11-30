import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Printer,
  Sparkles,
  Plus,
  Check,
  X,
  SlidersHorizontal,
  Clock,
  Zap,
  Truck,
  Layers,
  ChevronRight,
  AlertCircle,
  HelpCircle,
  Trash2,
  Save,
  CheckCircle2,
} from 'lucide-react';
import type {
  Shop,
  ServiceCategory,
  MasterService,
  ShopServiceOffering,
  ShopServicePricingTier,
} from '../types/database';
import {
  fetchShopServiceCatalog,
  upsertShopServiceOffering,
  toggleShopServiceOfferingActive,
  deleteShopServiceOffering,
} from '../services/nhostDb';

export interface ShopServicesManagerProps {
  shop: Shop;
  onClose?: () => void;
}

export const ShopServicesManager: React.FC<ShopServicesManagerProps> = ({
  shop,
  onClose,
}) => {
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<MasterService[]>([]);
  const [offerings, setOfferings] = useState<ShopServiceOffering[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'enabled' | 'available'>('all');

  // Edit Service Drawer / Modal
  const [editingService, setEditingService] = useState<MasterService | null>(null);
  const [editingOffering, setEditingOffering] = useState<Partial<ShopServiceOffering> | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Load catalog on mount
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetchShopServiceCatalog(shop.id);
        if (active) {
          setCategories(res.categories);
          setServices(res.services);
          setOfferings(res.offerings);
          setLoading(false);
        }
      } catch (err) {
        console.error('Failed to load shop services:', err);
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [shop.id]);

  // Fast map of serviceId -> ShopServiceOffering
  const offeringsByServiceId = useMemo(() => {
    const map = new Map<string, ShopServiceOffering>();
    for (const off of offerings) {
      if (off.service_id) {
        map.set(off.service_id, off);
      }
    }
    return map;
  }, [offerings]);

  // Filtered services
  const filteredServices = useMemo(() => {
    return services.filter((srv) => {
      const offering = offeringsByServiceId.get(srv.id);
      const isEnabled = offering ? offering.is_active !== false : false;

      if (filterMode === 'enabled' && !isEnabled) return false;
      if (filterMode === 'available' && isEnabled) return false;

      if (selectedCategorySlug !== 'all') {
        const cat = categories.find((c) => c.slug === selectedCategorySlug);
        if (cat && srv.category_id !== cat.id) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = srv.name.toLowerCase().includes(q);
        const matchesDesc = (srv.description || '').toLowerCase().includes(q);
        return matchesName || matchesDesc;
      }

      return true;
    });
  }, [services, offeringsByServiceId, filterMode, selectedCategorySlug, searchQuery, categories]);

  // Toggle active service state in 1-click
  const handleToggleOffering = async (service: MasterService) => {
    const existing = offeringsByServiceId.get(service.id);

    if (existing) {
      const nextState = !existing.is_active;
      // Optimistic update
      setOfferings((prev) =>
        prev.map((o) => (o.id === existing.id ? { ...o, is_active: nextState } : o))
      );
      await toggleShopServiceOfferingActive(existing.id, nextState);
    } else {
      // Create new offering
      const defaultBase = service.configuration?.default_base_price ?? (
        service.pricing_model === 'per_page' ? 2 : service.pricing_model === 'per_sqft' ? 25 : 10
      );
      const newOfferingPayload: Partial<ShopServiceOffering> = {
        shop_id: shop.id,
        service_id: service.id,
        service_name: service.name,
        is_active: true,
        is_available: true,
        base_price: defaultBase,
        pricing_unit: service.pricing_model === 'per_page' ? 'page' : 'unit',
        min_order_quantity: 1,
        estimated_turnaround_hours: 2,
        supports_rush: true,
        rush_fee: 25.0,
        rush_turnaround_hours: 1,
        supports_delivery: true,
        delivery_fee: 20.0,
      };

      const res = await upsertShopServiceOffering(shop.id, newOfferingPayload);
      if (res.offering) {
        setOfferings((prev) => [...prev, res.offering!]);
      }
    }
  };

  // Open Edit Modal for a service
  const handleOpenEdit = (service: MasterService) => {
    const existing = offeringsByServiceId.get(service.id);
    const defaultBase = service.configuration?.default_base_price ?? (
      service.pricing_model === 'per_page' ? 2 : service.pricing_model === 'per_sqft' ? 25 : 10
    );

    setEditingService(service);
    setEditingOffering(
      existing || {
        shop_id: shop.id,
        service_id: service.id,
        service_name: service.name,
        is_active: true,
        is_available: true,
        base_price: defaultBase,
        pricing_unit: service.pricing_model === 'per_page' ? 'page' : 'unit',
        min_order_quantity: 1,
        estimated_turnaround_hours: 2,
        supports_rush: true,
        rush_fee: 25.0,
        rush_turnaround_hours: 1,
        supports_delivery: true,
        delivery_fee: 20.0,
        custom_notes: '',
        pricing_tiers: [],
      }
    );
    setSaveError(null);
    setSaveSuccess(false);
  };

  // Save changes
  const handleSaveOffering = async () => {
    if (!editingService || !editingOffering) return;
    setSaving(true);
    setSaveError(null);

    try {
      const res = await upsertShopServiceOffering(shop.id, editingOffering);
      if (res.offering) {
        setOfferings((prev) => {
          const idx = prev.findIndex((o) => o.id === res.offering!.id);
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = res.offering!;
            return next;
          }
          return [...prev, res.offering!];
        });
        setSaveSuccess(true);
        setTimeout(() => {
          setEditingService(null);
          setEditingOffering(null);
        }, 600);
      } else {
        setSaveError(res.error || 'Failed to save offering');
      }
    } catch (err: any) {
      setSaveError(err?.message || 'Error updating service configuration');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      {/* Top Header Card */}
      <div className="p-4 sm:px-6 sm:py-4 rounded-[24px] bg-[#FAF9F6] text-[#0F1115] shadow-lg shrink-0 space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-serif font-black text-xl text-[#0F1115]">
                Services & Pricing Hub
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-[#D93200] text-white text-[11px] font-bold">
                {offerings.filter((o) => o.is_active).length} Active
              </span>
            </div>
            <p className="text-xs text-neutral-600 mt-0.5">
              Enable services from the 21 master categories, set custom rates, rush fees, and delivery options.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* Filter buttons */}
            <div className="p-1 rounded-full bg-black/5 flex items-center text-xs font-semibold">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`px-3 py-1 rounded-full transition-all cursor-pointer ${
                  filterMode === 'all'
                    ? 'bg-black text-[#FAF9F6] shadow-xs'
                    : 'text-neutral-700 hover:text-black'
                }`}
              >
                All ({services.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('enabled')}
                className={`px-3 py-1 rounded-full transition-all cursor-pointer ${
                  filterMode === 'enabled'
                    ? 'bg-[#D93200] text-white shadow-xs'
                    : 'text-neutral-700 hover:text-black'
                }`}
              >
                Offered ({offerings.filter((o) => o.is_active).length})
              </button>
            </div>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3 rounded-full bg-black hover:bg-[#D93200] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>Back to Print Queue</span>
              </button>
            )}
          </div>
        </div>

        {/* Search & Categories Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search master catalog (e.g. Spiral Binding, Foam Board, Passport, Stamp)..."
              className="w-full h-9 pl-9 pr-3 rounded-full bg-white border border-black/15 text-xs text-[#0F1115] placeholder-neutral-400 focus:outline-none focus:border-[#D93200]"
            />
          </div>

          {/* Categories Pill Rail */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 max-w-full sm:max-w-xl">
            <button
              type="button"
              onClick={() => setSelectedCategorySlug('all')}
              className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                selectedCategorySlug === 'all'
                  ? 'bg-black text-white'
                  : 'bg-white border border-black/10 text-neutral-700 hover:border-black'
              }`}
            >
              All Categories
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCategorySlug(c.slug)}
                className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  selectedCategorySlug === c.slug
                    ? 'bg-[#D93200] text-white'
                    : 'bg-white border border-black/10 text-neutral-700 hover:border-black'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Services Grid Workspace */}
      <div className="flex-1 min-h-0 rounded-[24px] bg-[#FDE09B] text-[#0F1115] p-4 sm:p-6 overflow-y-auto bento-scroll shadow-xl">
        {loading ? (
          <div className="py-20 text-center space-y-2">
            <div className="w-8 h-8 border-2 border-[#D93200] border-t-transparent rounded-full animate-spin mx-auto" />
            <div className="text-xs font-semibold text-neutral-800">
              Loading services and pricing offerings...
            </div>
          </div>
        ) : filteredServices.length === 0 ? (
          <div className="py-20 text-center space-y-2">
            <Printer className="w-10 h-10 text-neutral-500 mx-auto" />
            <div className="font-serif font-bold text-lg text-neutral-900">
              No services match your filter
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filteredServices.map((srv) => {
              const offering = offeringsByServiceId.get(srv.id);
              const isEnabled = offering ? offering.is_active !== false : false;
              const displayBasePrice = offering?.base_price ?? srv.configuration?.default_base_price ?? (
                srv.pricing_model === 'per_page' ? 2 : srv.pricing_model === 'per_sqft' ? 25 : 10
              );
              const displayUnit = offering?.pricing_unit || (srv.pricing_model === 'per_page' ? 'page' : 'unit');

              return (
                <div
                  key={srv.id}
                  className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                    isEnabled
                      ? 'bg-white border-black/15 shadow-md'
                      : 'bg-white/60 border-black/5 opacity-80 hover:opacity-100'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs p-1.5 ${
                            isEnabled
                              ? 'bg-[#FF3B00]/15 text-[#D93200] border border-[#FF3B00]/30'
                              : 'bg-black/5 text-neutral-500'
                          }`}
                        >
                          <img src="/assets/3d/doc-3d.png" alt="Service" className="w-full h-full object-contain" />
                        </div>
                        <div>
                          <h4 className="font-serif font-bold text-sm text-[#0F1115] leading-tight">
                            {srv.name}
                          </h4>
                          <span className="text-[10px] font-mono text-neutral-500 uppercase">
                            {srv.pricing_model?.replace('_', ' ')}
                          </span>
                        </div>
                      </div>

                      {/* 1-Click Enable / Disable Toggle Switch */}
                      <button
                        type="button"
                        onClick={() => handleToggleOffering(srv)}
                        className={`w-12 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                          isEnabled ? 'bg-emerald-600' : 'bg-neutral-300'
                        }`}
                        title={isEnabled ? 'Click to disable service' : 'Click to enable service'}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white transition-transform ${
                            isEnabled ? 'translate-x-6' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {srv.description && (
                      <p className="text-[11px] text-neutral-600 line-clamp-2 leading-relaxed">
                        {srv.description}
                      </p>
                    )}
                  </div>

                  {/* Config Snapshot & Edit Button */}
                  <div className="pt-2 border-t border-black/5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-mono text-xs font-bold text-black">
                        ₹{Number(displayBasePrice).toFixed(2)}
                        <span className="text-[10px] font-normal text-neutral-500">
                          /{displayUnit}
                        </span>
                      </div>
                      <div className="text-[10px] text-neutral-500 flex items-center gap-1.5 mt-0.5">
                        <Clock className="w-3 h-3 text-emerald-600" />
                        <span>~{offering?.estimated_turnaround_hours ?? 2}h turnaround</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenEdit(srv)}
                      className="px-3 py-1.5 rounded-full bg-[#FAF9F6] hover:bg-[#D93200] hover:text-white border border-black/15 text-[#0F1115] text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>Configure</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* EDIT SERVICE OFFERING MODAL DRAWER */}
      {editingService && editingOffering && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-fade-in"
        >
          <div className="w-full max-w-xl max-h-[92vh] rounded-[28px] bg-neutral-950 border border-white/15 text-white flex flex-col shadow-2xl overflow-hidden animate-panel-in">
            {/* Header */}
            <div className="p-4 sm:px-6 sm:py-4 border-b border-white/10 flex items-center justify-between bg-neutral-900 shrink-0">
              <div>
                <h3 className="font-serif font-black text-lg text-white">
                  Configure {editingService.name}
                </h3>
                <div className="text-[11px] text-neutral-400">
                  Pricing model: {editingService.pricing_model?.replace('_', ' ')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingService(null)}
                className="p-1.5 rounded-full bg-white/5 hover:bg-white/20 text-neutral-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form Fields */}
            <div className="flex-1 min-h-0 overflow-y-auto bento-scroll p-4 sm:p-6 space-y-4">
              {/* Active Toggle */}
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-white">Offer this Service</div>
                  <div className="text-[11px] text-neutral-400">
                    Customers can see and order this service when active.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setEditingOffering((prev) => ({ ...prev, is_active: !prev?.is_active }))
                  }
                  className={`w-12 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                    editingOffering.is_active ? 'bg-emerald-600' : 'bg-neutral-700'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white transition-transform ${
                      editingOffering.is_active ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Base Price & Pricing Unit */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1.5">
                  <label className="text-xs font-semibold text-neutral-200">
                    Base Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={editingOffering.base_price ?? 2}
                    onChange={(e) =>
                      setEditingOffering((prev) => ({
                        ...prev,
                        base_price: parseFloat(e.target.value) || 0,
                      }))
                    }
                    className="w-full text-xs font-mono font-bold bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#FF3B00]"
                  />
                </div>

                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1.5">
                  <label className="text-xs font-semibold text-neutral-200">
                    Pricing Unit
                  </label>
                  <input
                    type="text"
                    value={editingOffering.pricing_unit || 'page'}
                    onChange={(e) =>
                      setEditingOffering((prev) => ({
                        ...prev,
                        pricing_unit: e.target.value,
                      }))
                    }
                    placeholder="e.g. page, unit, sqft, book"
                    className="w-full text-xs bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#FF3B00]"
                  />
                </div>
              </div>

              {/* Turnaround Hours & MOQ */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1.5">
                  <label className="text-xs font-semibold text-neutral-200">
                    Est. Turnaround (Hours)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={editingOffering.estimated_turnaround_hours ?? 2}
                    onChange={(e) =>
                      setEditingOffering((prev) => ({
                        ...prev,
                        estimated_turnaround_hours: parseInt(e.target.value, 10) || 1,
                      }))
                    }
                    className="w-full text-xs font-mono bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#FF3B00]"
                  />
                </div>

                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1.5">
                  <label className="text-xs font-semibold text-neutral-200">
                    Min Order Quantity (MOQ)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={editingOffering.min_order_quantity ?? 1}
                    onChange={(e) =>
                      setEditingOffering((prev) => ({
                        ...prev,
                        min_order_quantity: parseInt(e.target.value, 10) || 1,
                      }))
                    }
                    className="w-full text-xs font-mono bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#FF3B00]"
                  />
                </div>
              </div>

              {/* Priority Express Rush Settings */}
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <Zap className="w-4 h-4 text-amber-400" />
                    <span>Support Priority Rush Orders</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingOffering((prev) => ({
                        ...prev,
                        supports_rush: !prev?.supports_rush,
                      }))
                    }
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                      editingOffering.supports_rush ? 'bg-[#FF3B00]' : 'bg-neutral-700'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-white transition-transform ${
                        editingOffering.supports_rush ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {editingOffering.supports_rush && (
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <div>
                      <label className="text-[11px] text-neutral-400 block mb-1">
                        Rush Surcharge (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={editingOffering.rush_fee ?? 25}
                        onChange={(e) =>
                          setEditingOffering((prev) => ({
                            ...prev,
                            rush_fee: parseFloat(e.target.value) || 0,
                          }))
                        }
                        className="w-full text-xs font-mono bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#FF3B00]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-neutral-400 block mb-1">
                        Rush Turnaround (Hours)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={editingOffering.rush_turnaround_hours ?? 1}
                        onChange={(e) =>
                          setEditingOffering((prev) => ({
                            ...prev,
                            rush_turnaround_hours: parseInt(e.target.value, 10) || 1,
                          }))
                        }
                        className="w-full text-xs font-mono bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#FF3B00]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Delivery Settings */}
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <Truck className="w-4 h-4 text-sky-400" />
                    <span>Support Hostel / Campus Delivery</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingOffering((prev) => ({
                        ...prev,
                        supports_delivery: !prev?.supports_delivery,
                      }))
                    }
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                      editingOffering.supports_delivery ? 'bg-[#FF3B00]' : 'bg-neutral-700'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-white transition-transform ${
                        editingOffering.supports_delivery ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {editingOffering.supports_delivery && (
                  <div className="pt-2">
                    <label className="text-[11px] text-neutral-400 block mb-1">
                      Delivery Charge (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={editingOffering.delivery_fee ?? 20}
                      onChange={(e) =>
                        setEditingOffering((prev) => ({
                          ...prev,
                          delivery_fee: parseFloat(e.target.value) || 0,
                        }))
                      }
                      className="w-full text-xs font-mono bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#FF3B00]"
                    />
                  </div>
                )}
              </div>

              {/* Custom Shop Notes */}
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1.5">
                <label className="text-xs font-semibold text-neutral-200">
                  Shop Instructions / Notes for Customers
                </label>
                <textarea
                  value={editingOffering.custom_notes || ''}
                  onChange={(e) =>
                    setEditingOffering((prev) => ({
                      ...prev,
                      custom_notes: e.target.value,
                    }))
                  }
                  rows={2}
                  placeholder="e.g. Spiral binding includes transparent PVC front cover and hard black plastic back sheet..."
                  className="w-full text-xs bg-black/40 border border-white/15 rounded-xl px-3.5 py-2 text-white placeholder-neutral-500 focus:outline-none focus:border-[#FF3B00] resize-none"
                />
              </div>

              {saveError && (
                <div className="p-3.5 rounded-xl bg-rose-950/80 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{saveError}</span>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 sm:px-6 sm:py-4 border-t border-white/10 bg-neutral-900 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => setEditingService(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-neutral-400 hover:text-white transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={handleSaveOffering}
                className="py-2.5 px-6 rounded-2xl bg-[#FF3B00] hover:bg-[#D93200] disabled:bg-neutral-800 text-white font-sans font-semibold text-xs flex items-center gap-2 transition-all shadow-lg shadow-[#FF3B00]/20 cursor-pointer disabled:cursor-not-allowed"
              >
                {saving ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : saveSuccess ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{saving ? 'Saving...' : saveSuccess ? 'Saved!' : 'Save Offering'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
