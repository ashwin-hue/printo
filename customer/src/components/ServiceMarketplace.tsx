import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Sparkles,
  Printer,
  Clock,
  MapPin,
  Truck,
  Zap,
  Star,
  ChevronRight,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  FileText,
  SlidersHorizontal,
  X,
  Store,
  ChevronDown,
} from 'lucide-react';
import type {
  ServiceCategory,
  MasterService,
  Shop,
  ShopServiceOffering,
  Order,
} from '../types/database';
import { DynamicServiceForm, type DynamicFormValues } from './DynamicServiceForm';
import { calculateServicePrice, type PricingResult } from '../services/pricingEngine';
import {
  fetchMasterCatalog,
  fetchShopsForMarketplaceService,
  submitMarketplaceOrder,
  type MarketplaceShopMatch,
} from '../services/nhostDb';

export interface ServiceMarketplaceProps {
  customerId: string;
  userCoords?: { latitude: number; longitude: number } | null;
  onOrderPlaced: (order: Order) => void;
  onNavigateToOrders: () => void;
  preselectedServiceId?: string | null;
}

export const ServiceMarketplace: React.FC<ServiceMarketplaceProps> = ({
  customerId,
  userCoords,
  onOrderPlaced,
  onNavigateToOrders,
  preselectedServiceId,
}) => {
  // Catalog State
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<MasterService[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  // Filter & Search State
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyPopular, setOnlyPopular] = useState<boolean>(false);

  // Ordering & Configuration Drawer State
  const [activeService, setActiveService] = useState<MasterService | null>(null);
  const [configStep, setConfigStep] = useState<'configure' | 'select_shop'>('configure');
  const [formValues, setFormValues] = useState<DynamicFormValues>({});
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [isFormValid, setIsFormValid] = useState<boolean>(true);

  // Fulfillment & Shop Selection State
  const [fulfillmentType, setFulfillmentType] = useState<'pickup' | 'delivery'>('pickup');
  const [deliveryAddress, setDeliveryAddress] = useState<string>('');
  const [isRush, setIsRush] = useState<boolean>(false);
  const [availableShops, setAvailableShops] = useState<MarketplaceShopMatch[]>([]);
  const [selectedShopMatch, setSelectedShopMatch] = useState<MarketplaceShopMatch | null>(null);
  const [loadingShops, setLoadingShops] = useState<boolean>(false);
  const [submittingOrder, setSubmittingOrder] = useState<boolean>(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  // 1. Load Master Catalog on mount
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const { categories: cats, services: srvs } = await fetchMasterCatalog();
        if (active) {
          setCategories(cats);
          setServices(srvs);
          setLoadingCatalog(false);

          if (preselectedServiceId) {
            const found = srvs.find((s) => s.id === preselectedServiceId || s.slug === preselectedServiceId);
            if (found) {
              setActiveService(found);
              setConfigStep('configure');
            }
          }
        }
      } catch (err) {
        console.error('Failed to load master service catalog:', err);
        if (active) setLoadingCatalog(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [preselectedServiceId]);

  // 2. Filter Services
  const filteredServices = useMemo(() => {
    return services.filter((srv) => {
      if (onlyPopular && !srv.is_popular) return false;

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
  }, [services, categories, selectedCategorySlug, searchQuery, onlyPopular]);

  // 3. Live Pricing Calculation
  const activePricingResult: PricingResult = useMemo(() => {
    if (!activeService) {
      return {
        basePrice: 0,
        unitPrice: 0,
        unitsCount: 1,
        baseCharge: 0,
        optionsTotal: 0,
        optionsBreakdown: [],
        rushFee: 0,
        deliveryFee: 0,
        subtotal: 0,
        total: 0,
        pricingModel: 'per_unit',
        isQuoteRequired: false,
        minOrderQuantity: 1,
        isBelowMinQty: false,
        estimatedTurnaroundHours: 2,
        breakdown: [],
      };
    }

    return calculateServicePrice({
      service: activeService,
      shopService: selectedShopMatch?.offering || null,
      formValues,
      pricingTiers: selectedShopMatch?.offering?.pricing_tiers || [],
      isRush,
      fulfillmentType,
    });
  }, [activeService, selectedShopMatch, formValues, isRush, fulfillmentType]);

  // 4. Load Shops when moving to shop selection step
  const handleProceedToShopSelection = async () => {
    if (!activeService) return;
    setLoadingShops(true);
    setConfigStep('select_shop');
    try {
      const matches = await fetchShopsForMarketplaceService(activeService, {
        userLat: userCoords?.latitude,
        userLng: userCoords?.longitude,
        fulfillmentType,
      });
      setAvailableShops(matches);
      if (matches.length > 0) {
        setSelectedShopMatch(matches[0]);
      }
    } catch (err) {
      console.error('Failed to discover shops for service:', err);
    } finally {
      setLoadingShops(false);
    }
  };

  // 5. Submit Order
  const handleConfirmOrder = async () => {
    if (!activeService || !selectedShopMatch) return;
    if (fulfillmentType === 'delivery' && !deliveryAddress.trim()) {
      setOrderError('Please enter a delivery address');
      return;
    }

    setSubmittingOrder(true);
    setOrderError(null);

    try {
      const res = await submitMarketplaceOrder({
        customerId,
        shopId: selectedShopMatch.shop.id,
        service: activeService,
        formValues,
        pricingBreakdown: activePricingResult.breakdown,
        subtotal: activePricingResult.subtotal,
        totalAmount: activePricingResult.total,
        isRush,
        rushFee: activePricingResult.rushFee,
        fulfillmentType,
        deliveryAddress: fulfillmentType === 'delivery' ? deliveryAddress : undefined,
        deliveryFee: activePricingResult.deliveryFee,
        files: uploadedFiles,
        pageCount: formValues.pages || formValues.page_count || 1,
        copies: formValues.copies || formValues.quantity || 1,
      });

      if (res.order) {
        onOrderPlaced(res.order);
        setActiveService(null);
        setConfigStep('configure');
        setFormValues({});
        setUploadedFiles([]);
      } else {
        setOrderError(res.error || 'Failed to place order. Please try again.');
      }
    } catch (err: any) {
      setOrderError(err?.message || 'Error communicating with print shop.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3.5">
      {/* TOP BENTO BAR: SEARCH, POPULAR TOGGLE & CATEGORY RAIL */}
      <div className="rounded-[24px] bg-[#FAF9F6] text-[#0F1115] p-4 sm:px-6 sm:py-4 shadow-lg shrink-0 space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Search bar */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search 21+ services: Xerox, thesis binding, vinyl banners, ID cards, stamps..."
              className="w-full h-9 pl-9 pr-3 rounded-full bg-white border border-black/15 text-xs text-[#0F1115] placeholder-neutral-400 focus:outline-none focus:border-[#D93200] transition-colors"
            />
          </div>

          <div className="flex items-center gap-2">
            {/* Popular toggle */}
            <button
              type="button"
              onClick={() => setOnlyPopular(!onlyPopular)}
              className={`h-9 px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                onlyPopular
                  ? 'bg-[#D93200] text-white shadow-sm'
                  : 'bg-white border border-black/15 text-neutral-700 hover:border-black'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#FF3B00]" />
              <span>Popular Only</span>
            </button>

            {/* View Orders Pill */}
            <button
              type="button"
              onClick={onNavigateToOrders}
              className="h-9 px-3.5 rounded-full bg-black text-[#FAF9F6] hover:bg-[#D93200] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5 text-[#FDE09B]" />
              <span>My Orders</span>
            </button>
          </div>
        </div>

        {/* 21 Categories Horizontal Pill Rail */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 pb-0.5">
          <button
            type="button"
            onClick={() => setSelectedCategorySlug('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              selectedCategorySlug === 'all'
                ? 'bg-[#0F1115] text-[#FAF9F6]'
                : 'bg-white border border-black/10 text-neutral-700 hover:border-black'
            }`}
          >
            All Services ({services.length})
          </button>

          {categories.map((cat) => {
            const isSelected = selectedCategorySlug === cat.slug;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategorySlug(cat.slug)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#D93200] text-white shadow-sm'
                    : 'bg-white border border-black/10 text-neutral-700 hover:border-black'
                }`}
              >
                <span>{cat.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SERVICES GRID WORKSPACE */}
      <div className="flex-1 min-h-0 rounded-[24px] bg-[#FDE09B] text-[#0F1115] p-4 sm:p-6 overflow-y-auto bento-scroll shadow-xl">
        {loadingCatalog ? (
          <div className="py-20 text-center space-y-2">
            <div className="w-8 h-8 border-2 border-[#D93200] border-t-transparent rounded-full animate-spin mx-auto" />
            <div className="text-xs font-semibold text-neutral-800">
              Loading service catalog...
            </div>
          </div>
        ) : filteredServices.length === 0 ? (
          <div className="py-20 text-center space-y-3">
            <Printer className="w-10 h-10 text-neutral-500 mx-auto" />
            <div className="font-serif font-bold text-lg text-neutral-900">
              No services found
            </div>
            <p className="text-xs text-neutral-600 max-w-sm mx-auto">
              Try adjusting your search query or switching to another category.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {filteredServices.map((srv) => {
              const basePrice = srv.configuration?.default_base_price ?? (
                srv.pricing_model === 'per_page' ? 2 : srv.pricing_model === 'per_sqft' ? 25 : 10
              );

              return (
                <div
                  key={srv.id}
                  onClick={() => {
                    setActiveService(srv);
                    setConfigStep('configure');
                    setFormValues({});
                    setUploadedFiles([]);
                  }}
                  className="group p-4 rounded-2xl bg-white border border-black/10 hover:border-[#D93200] hover:shadow-xl transition-all cursor-pointer flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="w-9 h-9 rounded-xl bg-[#FAF9F6] border border-black/10 group-hover:bg-[#FF3B00]/10 group-hover:border-[#FF3B00]/30 text-[#D93200] flex items-center justify-center shrink-0 transition-colors">
                        <Printer className="w-4 h-4 text-[#D93200]" />
                      </div>
                      <div className="flex items-center gap-1">
                        {srv.is_popular && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold">
                            Popular
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full bg-black/5 text-neutral-700 text-[10px] font-mono uppercase">
                          {srv.pricing_model?.replace('_', ' ')}
                        </span>
                      </div>
                    </div>

                    <div>
                      <h4 className="font-serif font-bold text-sm text-[#0F1115] group-hover:text-[#D93200] transition-colors leading-snug">
                        {srv.name}
                      </h4>
                      {srv.description && (
                        <p className="text-[11px] text-neutral-600 line-clamp-2 mt-1 leading-relaxed">
                          {srv.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-black/5 flex items-center justify-between text-xs font-sans">
                    <div className="font-mono text-[11px] text-neutral-800">
                      Starting <span className="font-bold text-black">₹{basePrice.toFixed(2)}</span>
                      {srv.pricing_model === 'per_page' ? '/page' : srv.pricing_model === 'per_sqft' ? '/sq.ft' : ''}
                    </div>
                    <div className="w-7 h-7 rounded-full bg-[#FAF9F6] group-hover:bg-[#D93200] group-hover:text-white border border-black/10 flex items-center justify-center transition-colors text-neutral-600">
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SERVICE CONFIGURATION & SHOP SELECTION MODAL DRAWER */}
      {activeService && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-fade-in"
        >
          <div className="w-full max-w-2xl max-h-[92vh] rounded-[28px] bg-neutral-950 border border-white/15 text-white flex flex-col shadow-2xl overflow-hidden animate-panel-in">
            {/* Modal Header */}
            <div className="p-4 sm:px-6 sm:py-4 border-b border-white/10 flex items-center justify-between shrink-0 bg-neutral-900">
              <div className="flex items-center gap-3">
                {configStep === 'select_shop' && (
                  <button
                    type="button"
                    onClick={() => setConfigStep('configure')}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-white transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                )}
                <div>
                  <h3 className="font-serif font-black text-lg text-white">
                    {activeService.name}
                  </h3>
                  <div className="text-[11px] text-neutral-400">
                    {configStep === 'configure'
                      ? 'Step 1 of 2: Configure Specifications & Files'
                      : 'Step 2 of 2: Select Campus Shop & Fulfillment'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveService(null);
                  setConfigStep('configure');
                }}
                className="p-1.5 rounded-full bg-white/5 hover:bg-white/20 text-neutral-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 min-h-0 overflow-y-auto bento-scroll p-4 sm:p-6 space-y-6">
              {configStep === 'configure' ? (
                /* STEP 1: DYNAMIC SERVICE FORM */
                <div className="space-y-6">
                  <DynamicServiceForm
                    service={activeService}
                    initialValues={formValues}
                    initialFiles={uploadedFiles}
                    onChange={(vals, isValid, files) => {
                      setFormValues(vals);
                      setIsFormValid(isValid);
                      setUploadedFiles(files);
                    }}
                    hideSubmitButton
                  />

                  {/* Live Pricing Breakdown Card */}
                  <div className="p-4 rounded-2xl bg-neutral-900/90 border border-white/10 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-neutral-400 font-mono">
                        Estimated Pricing Breakdown
                      </span>
                      <span className="text-base font-mono font-bold text-emerald-400">
                        {activePricingResult.isQuoteRequired
                          ? 'Quote on Review'
                          : `₹${activePricingResult.subtotal.toFixed(2)}`}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      {activePricingResult.breakdown.map((item, idx) => (
                        <div key={idx} className="flex items-center justify-between text-neutral-300">
                          <span className="truncate pr-2">{item.label}</span>
                          <span className="font-mono text-neutral-200">
                            {item.amount > 0 ? `₹${item.amount.toFixed(2)}` : 'Included'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                /* STEP 2: SELECT SHOP, RUSH & FULFILLMENT */
                <div className="space-y-6">
                  {/* Fulfillment Tabs */}
                  <div className="p-1 rounded-2xl bg-neutral-900 border border-white/10 grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => setFulfillmentType('pickup')}
                      className={`py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                        fulfillmentType === 'pickup'
                          ? 'bg-[#FF3B00] text-white shadow-sm'
                          : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      <Store className="w-4 h-4" />
                      <span>Self-Pickup at Counter (₹0)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFulfillmentType('delivery')}
                      className={`py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                        fulfillmentType === 'delivery'
                          ? 'bg-[#FF3B00] text-white shadow-sm'
                          : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      <Truck className="w-4 h-4" />
                      <span>Hostel / Campus Delivery (+₹20)</span>
                    </button>
                  </div>

                  {fulfillmentType === 'delivery' && (
                    <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2">
                      <label className="text-xs font-semibold text-neutral-200">
                        Delivery Address / Hostel Room
                      </label>
                      <textarea
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        rows={2}
                        placeholder="e.g. Kaveri Hostel, Block B, Room 304, Ground Floor..."
                        className="w-full text-xs bg-black/40 border border-white/15 rounded-xl px-3.5 py-2.5 text-white placeholder-neutral-500 focus:outline-none focus:border-[#FF3B00]/60 resize-none"
                      />
                    </div>
                  )}

                  {/* Priority Express Rush Toggle */}
                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                        <Zap className="w-4 h-4 text-amber-400" />
                        <span>Priority Express Rush (+₹25)</span>
                      </div>
                      <p className="text-[11px] text-neutral-400 mt-0.5">
                        Guaranteed 1-hour completion time for urgent submissions.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsRush(!isRush)}
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                        isRush ? 'bg-[#FF3B00]' : 'bg-white/20'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform ${
                          isRush ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Campus Shops Comparison List */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-neutral-400 font-mono">
                        Available Shops ({availableShops.length})
                      </span>
                      <span className="text-[11px] text-neutral-400">
                        Ranked by distance & turnaround
                      </span>
                    </div>

                    {loadingShops ? (
                      <div className="py-8 text-center text-xs text-neutral-400">
                        Discovering verified shops offering this service...
                      </div>
                    ) : availableShops.length === 0 ? (
                      <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 text-center text-xs text-neutral-400">
                        No shops currently active for this specific service.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {availableShops.map((match) => {
                          const isSelected = selectedShopMatch?.shop.id === match.shop.id;
                          const turnHours = isRush
                            ? match.offering.rush_turnaround_hours || 1
                            : match.offering.estimated_turnaround_hours || 2;

                          return (
                            <button
                              key={match.shop.id}
                              type="button"
                              onClick={() => setSelectedShopMatch(match)}
                              className={`w-full p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer ${
                                isSelected
                                  ? 'bg-[#FF3B00]/15 border-[#FF3B00] shadow-md'
                                  : 'bg-neutral-900/60 border-white/10 hover:border-white/25'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-white text-xs truncate">
                                    {match.shop.shop_name}
                                  </span>
                                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-neutral-300">
                                    {match.distanceLabel}
                                  </span>
                                </div>
                                <div className="flex items-center gap-3 text-[11px] text-neutral-400 mt-1">
                                  <span className="flex items-center gap-1">
                                    <Clock className="w-3 h-3 text-emerald-400" />
                                    <span>~{turnHours} hr turnaround</span>
                                  </span>
                                  {match.offering.supports_delivery && (
                                    <span className="flex items-center gap-1 text-sky-400">
                                      <Truck className="w-3 h-3" />
                                      <span>Delivery avail.</span>
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <div className="text-xs font-mono font-bold text-white">
                                  ₹{match.offering.base_price?.toFixed(2)}
                                  <span className="text-[10px] font-normal text-neutral-400">
                                    /{match.offering.pricing_unit}
                                  </span>
                                </div>
                                {isSelected && (
                                  <span className="text-[10px] font-bold text-[#FF3B00] uppercase tracking-wider block mt-0.5">
                                    Selected
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {orderError && (
                    <div className="p-3.5 rounded-xl bg-rose-950/80 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{orderError}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Sticky Footer Action Bar */}
            <div className="p-4 sm:px-6 sm:py-4 border-t border-white/10 bg-neutral-900 flex items-center justify-between gap-4 shrink-0">
              <div>
                <div className="text-[10px] uppercase font-mono tracking-wider text-neutral-400">
                  Total Payable
                </div>
                <div className="text-lg font-serif font-black text-white">
                  {activePricingResult.isQuoteRequired
                    ? 'Pending Quote'
                    : `₹${activePricingResult.total.toFixed(2)}`}
                </div>
              </div>

              {configStep === 'configure' ? (
                <button
                  type="button"
                  disabled={!isFormValid}
                  onClick={handleProceedToShopSelection}
                  className="py-3 px-6 rounded-2xl bg-[#FF3B00] hover:bg-[#D93200] disabled:bg-neutral-800 disabled:text-neutral-500 text-white font-sans font-semibold text-xs transition-all flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed shadow-lg shadow-[#FF3B00]/20"
                >
                  <span>Select Shop & Place Order</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submittingOrder || !selectedShopMatch}
                  onClick={handleConfirmOrder}
                  className="py-3 px-6 rounded-2xl bg-[#FF3B00] hover:bg-[#D93200] disabled:bg-neutral-800 disabled:text-neutral-500 text-white font-sans font-semibold text-xs transition-all flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed shadow-lg shadow-[#FF3B00]/20"
                >
                  {submittingOrder ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>{submittingOrder ? 'Submitting Order...' : 'Confirm & Send Order'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
