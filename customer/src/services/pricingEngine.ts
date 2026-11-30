/**
 * PRINTO DYNAMIC PRICING ENGINE
 * 
 * Supports all 5 pricing models:
 * - 'per_page': Documents, Xerox, Books, Spiral/Thesis binding
 * - 'per_unit': ID cards, Photos, Mugs, Stamps, Lamination, Stationery
 * - 'per_sqft': Flex banners, Posters, Foam boards, Vinyl signage
 * - 'fixed_tiered': Bulk institutional printing with volume brackets
 * - 'custom_quote': Complex DTP, custom packaging, special fabrication
 * 
 * Calculates base costs, options price deltas, tiered quantity discounts,
 * rush turnaround surcharges, and fulfillment delivery fees.
 */

import type {
  MasterService,
  ShopServiceOffering,
  ShopServicePricingTier,
  ServicePricingModel,
} from '../types/database';

export interface PricingBreakdownItem {
  label: string;
  amount: number;
  calculation?: string;
}

export interface PricingResult {
  basePrice: number;
  unitPrice: number;
  unitsCount: number;
  baseCharge: number;
  optionsTotal: number;
  optionsBreakdown: PricingBreakdownItem[];
  rushFee: number;
  deliveryFee: number;
  subtotal: number;
  total: number;
  pricingModel: ServicePricingModel;
  isQuoteRequired: boolean;
  minOrderQuantity: number;
  isBelowMinQty: boolean;
  estimatedTurnaroundHours: number;
  breakdown: PricingBreakdownItem[];
}

export interface PricingCalculationInput {
  service: MasterService;
  shopService?: Partial<ShopServiceOffering> | null;
  formValues: Record<string, any>;
  pricingTiers?: ShopServicePricingTier[];
  optionModifiers?: Record<string, number>; // e.g. "paper_size:A3" => 3.00, or "color_mode:Color" => 5.00
  isRush?: boolean;
  fulfillmentType?: 'pickup' | 'delivery';
}

/**
 * Parses numeric dimensions into square feet.
 * Supports units: 'feet', 'inches', 'cm', 'meters'
 */
export function calculateAreaInSqFt(
  width: number,
  height: number,
  unit: string = 'feet'
): number {
  if (!width || width <= 0 || !height || height <= 0) return 1;
  const u = (unit || 'feet').toLowerCase();

  let wInFt = width;
  let hInFt = height;

  if (u.includes('inch')) {
    wInFt = width / 12;
    hInFt = height / 12;
  } else if (u.includes('cm')) {
    wInFt = width / 30.48;
    hInFt = height / 30.48;
  } else if (u.includes('meter') || u === 'm') {
    wInFt = width * 3.28084;
    hInFt = height * 3.28084;
  }

  const area = wInFt * hInFt;
  return Math.max(0.25, Math.round(area * 100) / 100);
}

/**
 * Computes pricing transparently with a line-by-line breakdown.
 */
export function calculateServicePrice(input: PricingCalculationInput): PricingResult {
  const {
    service,
    shopService,
    formValues = {},
    pricingTiers = [],
    optionModifiers = {},
    isRush = false,
    fulfillmentType = 'pickup',
  } = input;

  const pricingModel: ServicePricingModel = service.pricing_model || 'per_unit';
  const isQuoteRequired = pricingModel === 'custom_quote';

  // Base price: shop override takes precedence, then default from config, else standard default
  const basePrice = Number(
    shopService?.base_price ??
      service.configuration?.default_base_price ??
      (pricingModel === 'per_page' ? 2 : pricingModel === 'per_sqft' ? 25 : 10)
  );

  const minOrderQuantity = Number(shopService?.min_order_quantity || 1);

  // Extract core quantity inputs
  const rawQuantity = Number(formValues.quantity || formValues.copies || formValues.sets || 1);
  const quantity = Math.max(1, isNaN(rawQuantity) ? 1 : rawQuantity);
  const isBelowMinQty = quantity < minOrderQuantity;

  // Pages / Copies for per_page model
  const pages = Math.max(1, Number(formValues.page_count || formValues.pages || 1));
  const copies = Math.max(1, Number(formValues.copies || 1));

  // Determine active unit price (tiered or base)
  let unitPrice = basePrice;
  let tierApplied: ShopServicePricingTier | null = null;

  if (pricingTiers.length > 0) {
    const matchedTier = pricingTiers.find((tier) => {
      const min = tier.tier_min_qty;
      const max = tier.tier_max_qty != null ? tier.tier_max_qty : Infinity;
      return quantity >= min && quantity <= max;
    });

    if (matchedTier) {
      unitPrice = Number(matchedTier.unit_price);
      tierApplied = matchedTier;
    }
  }

  // Calculate Base Charge depending on pricing model
  let unitsCount = quantity;
  let baseCharge = 0;
  const breakdown: PricingBreakdownItem[] = [];

  switch (pricingModel) {
    case 'per_page': {
      unitsCount = pages * copies;
      baseCharge = unitPrice * unitsCount;
      breakdown.push({
        label: `Base Printing (${pages} pages × ${copies} copies @ ₹${unitPrice.toFixed(2)})`,
        amount: baseCharge,
        calculation: `${pages} × ${copies} × ₹${unitPrice}`,
      });
      break;
    }

    case 'per_sqft': {
      const width = Number(formValues.width || formValues.banner_width || 3);
      const height = Number(formValues.height || formValues.banner_height || 2);
      const unit = String(formValues.unit || formValues.dimension_unit || 'feet');
      const sqFt = calculateAreaInSqFt(width, height, unit);
      unitsCount = sqFt * quantity;
      baseCharge = unitPrice * unitsCount;
      breakdown.push({
        label: `Banner Area (${sqFt} sq.ft × ${quantity} unit(s) @ ₹${unitPrice.toFixed(2)}/sq.ft)`,
        amount: baseCharge,
        calculation: `${sqFt} sqft × ${quantity} × ₹${unitPrice}`,
      });
      break;
    }

    case 'fixed_tiered': {
      unitsCount = quantity;
      baseCharge = unitPrice * unitsCount;
      breakdown.push({
        label: tierApplied
          ? `Volume Tier (${quantity} units @ ₹${unitPrice.toFixed(2)}/unit)`
          : `Standard Unit Price (${quantity} units @ ₹${unitPrice.toFixed(2)}/unit)`,
        amount: baseCharge,
        calculation: `${quantity} × ₹${unitPrice}`,
      });
      break;
    }

    case 'custom_quote': {
      unitsCount = quantity;
      baseCharge = 0;
      breakdown.push({
        label: 'Custom Quotation (Estimate provided after shop review)',
        amount: 0,
        calculation: 'Shop owner review required',
      });
      break;
    }

    case 'per_unit':
    default: {
      unitsCount = quantity;
      baseCharge = unitPrice * unitsCount;
      breakdown.push({
        label: `Unit Price (${quantity} @ ₹${unitPrice.toFixed(2)})`,
        amount: baseCharge,
        calculation: `${quantity} × ₹${unitPrice}`,
      });
      break;
    }
  }

  // Calculate Option Modifiers (paper size, binding, lamination, color mode, etc.)
  let optionsTotal = 0;
  const optionsBreakdown: PricingBreakdownItem[] = [];

  // Check form fields against options & master service field definitions
  if (service.fields && Array.isArray(service.fields)) {
    for (const field of service.fields) {
      const val = formValues[field.field_key];
      if (val === undefined || val === null || val === '') continue;

      // Single select / Radio
      if (typeof val === 'string' || typeof val === 'number') {
        const strVal = String(val);
        // 1. Check shop override modifier first
        const modifierKey = `${field.field_key}:${strVal}`;
        let delta = optionModifiers[modifierKey];

        // 2. Fall back to master catalog default_price_impact
        if (delta === undefined && field.options) {
          const opt = field.options.find((o) => o.value === strVal);
          if (opt && opt.default_price_impact) {
            delta = Number(opt.default_price_impact);
          }
        }

        if (delta && delta !== 0) {
          // If pricing model is per_page and this is color_mode or paper_type, scale by pages * copies
          const isPerUnitOption = ['binding_type', 'cover_type', 'frame_type', 'finish'].includes(
            field.field_key
          );
          const optionCharge = isPerUnitOption
            ? delta * quantity
            : pricingModel === 'per_page'
            ? delta * (pages * copies)
            : delta * quantity;

          optionsTotal += optionCharge;
          const optItem: PricingBreakdownItem = {
            label: `${field.label}: ${strVal}`,
            amount: optionCharge,
            calculation: `+₹${delta} ${isPerUnitOption ? `× ${quantity}` : `× ${unitsCount}`}`,
          };
          optionsBreakdown.push(optItem);
          breakdown.push(optItem);
        }
      }

      // Multi select / Checkboxes array
      if (Array.isArray(val)) {
        for (const itemVal of val) {
          const strVal = String(itemVal);
          const modifierKey = `${field.field_key}:${strVal}`;
          let delta = optionModifiers[modifierKey];

          if (delta === undefined && field.options) {
            const opt = field.options.find((o) => o.value === strVal);
            if (opt && opt.default_price_impact) {
              delta = Number(opt.default_price_impact);
            }
          }

          if (delta && delta !== 0) {
            const optionCharge = delta * quantity;
            optionsTotal += optionCharge;
            const optItem: PricingBreakdownItem = {
              label: `${field.label}: ${strVal}`,
              amount: optionCharge,
              calculation: `+₹${delta} × ${quantity}`,
            };
            optionsBreakdown.push(optItem);
            breakdown.push(optItem);
          }
        }
      }

      // Boolean toggle / checkbox
      if (typeof val === 'boolean' && val === true) {
        const modifierKey = `${field.field_key}:true`;
        const delta = optionModifiers[modifierKey] ?? 0;
        if (delta > 0) {
          const optionCharge = delta * quantity;
          optionsTotal += optionCharge;
          const optItem: PricingBreakdownItem = {
            label: `${field.label}`,
            amount: optionCharge,
            calculation: `+₹${delta} × ${quantity}`,
          };
          optionsBreakdown.push(optItem);
          breakdown.push(optItem);
        }
      }
    }
  }

  // Calculate Rush Fee
  let rushFee = 0;
  if (isRush && shopService?.supports_rush) {
    rushFee = Number(shopService.rush_fee || 0);
    if (rushFee > 0) {
      breakdown.push({
        label: 'Priority Express Rush Fee',
        amount: rushFee,
        calculation: 'Guaranteed expedited turnaround',
      });
    }
  }

  // Calculate Delivery Fee
  let deliveryFee = 0;
  if (fulfillmentType === 'delivery') {
    deliveryFee = Number(shopService?.delivery_fee ?? 20.0);
    if (deliveryFee > 0) {
      breakdown.push({
        label: 'Campus / Local Delivery Fee',
        amount: deliveryFee,
        calculation: 'Direct doorstep drop-off',
      });
    }
  }

  const subtotal = Math.max(0, baseCharge + optionsTotal);
  const total = isQuoteRequired ? 0 : Math.max(0, subtotal + rushFee + deliveryFee);

  const turnaroundHours = isRush && shopService?.rush_turnaround_hours
    ? Number(shopService.rush_turnaround_hours)
    : Number(shopService?.estimated_turnaround_hours || 2);

  return {
    basePrice,
    unitPrice,
    unitsCount,
    baseCharge: Math.round(baseCharge * 100) / 100,
    optionsTotal: Math.round(optionsTotal * 100) / 100,
    optionsBreakdown,
    rushFee: Math.round(rushFee * 100) / 100,
    deliveryFee: Math.round(deliveryFee * 100) / 100,
    subtotal: Math.round(subtotal * 100) / 100,
    total: Math.round(total * 100) / 100,
    pricingModel,
    isQuoteRequired,
    minOrderQuantity,
    isBelowMinQty,
    estimatedTurnaroundHours: turnaroundHours,
    breakdown,
  };
}
