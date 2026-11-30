-- ==============================================================================
-- PRINTO DYNAMIC SERVICE CATALOG & MARKETPLACE MIGRATION
-- Migration: 02_dynamic_service_catalog.sql
-- Normalized dynamic service catalog, forms, tiered pricing, and marketplace orders
-- ==============================================================================

-- 1. EXTEND ORDER_STATUS ENUM
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_status') THEN
    BEGIN
      ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'submitted';
      ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'awaiting_shop_acceptance';
      ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'quotation_pending';
      ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'awaiting_customer_approval';
      ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'payment_pending';
      ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'payment_verified';
      ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'processing';
      ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'ready';
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;

-- 2. SERVICE_CATEGORIES TABLE
CREATE TABLE IF NOT EXISTS public.service_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL UNIQUE,
  slug VARCHAR(255) NOT NULL UNIQUE,
  description TEXT,
  icon VARCHAR(100) DEFAULT 'printer',
  display_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

DROP TRIGGER IF EXISTS trigger_service_categories_updated_at ON public.service_categories;
CREATE TRIGGER trigger_service_categories_updated_at
  BEFORE UPDATE ON public.service_categories
  FOR EACH ROW EXECUTE FUNCTION public.set_current_timestamp_updated_at();

-- 3. SERVICES (MASTER SERVICE CATALOG)
CREATE TABLE IF NOT EXISTS public.services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES public.service_categories(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(255) NOT NULL UNIQUE,
  description TEXT,
  icon VARCHAR(100) DEFAULT 'printer',
  pricing_model VARCHAR(50) DEFAULT 'per_page' NOT NULL, -- 'per_page', 'per_unit', 'per_sqft', 'custom_quote', 'fixed_tiered'
  is_popular BOOLEAN DEFAULT false NOT NULL,
  is_active BOOLEAN DEFAULT true NOT NULL,
  display_order INTEGER DEFAULT 0,
  configuration JSONB DEFAULT '{}'::jsonb NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_services_category_id ON public.services(category_id);
CREATE INDEX IF NOT EXISTS idx_services_slug ON public.services(slug);
CREATE INDEX IF NOT EXISTS idx_services_is_active ON public.services(is_active);

DROP TRIGGER IF EXISTS trigger_services_updated_at ON public.services;
CREATE TRIGGER trigger_services_updated_at
  BEFORE UPDATE ON public.services
  FOR EACH ROW EXECUTE FUNCTION public.set_current_timestamp_updated_at();

-- 4. SERVICE_FIELDS (DYNAMIC FORM CONTROLS FOR EACH SERVICE)
CREATE TABLE IF NOT EXISTS public.service_fields (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  field_key VARCHAR(100) NOT NULL,
  label VARCHAR(255) NOT NULL,
  field_type VARCHAR(50) NOT NULL, -- 'text', 'number', 'select', 'multi_select', 'radio', 'checkbox', 'toggle', 'file', 'quantity', 'dimensions', 'color', 'date', 'textarea'
  placeholder TEXT,
  default_value JSONB,
  is_required BOOLEAN DEFAULT false NOT NULL,
  validation_rules JSONB DEFAULT '{}'::jsonb NOT NULL,
  conditional_rules JSONB DEFAULT '{}'::jsonb NOT NULL,
  display_order INTEGER DEFAULT 0,
  help_text TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  CONSTRAINT uq_service_field_key UNIQUE (service_id, field_key)
);

CREATE INDEX IF NOT EXISTS idx_service_fields_service_id ON public.service_fields(service_id);

-- 5. SERVICE_OPTIONS (DROPDOWN / RADIO VALUES WITH OPTIONAL DEFAULT PRICE DELTAS)
CREATE TABLE IF NOT EXISTS public.service_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_field_id UUID NOT NULL REFERENCES public.service_fields(id) ON DELETE CASCADE,
  label VARCHAR(255) NOT NULL,
  value VARCHAR(255) NOT NULL,
  default_price_impact DECIMAL(10, 2) DEFAULT 0.00 NOT NULL,
  display_order INTEGER DEFAULT 0,
  is_default BOOLEAN DEFAULT false NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_service_options_field_id ON public.service_options(service_field_id);

-- 6. EXTEND PUBLIC.SHOP_SERVICES (PRESERVE EXISTING DATA & ADD MARKETPLACE COLUMNS)
DO $$ BEGIN
  -- Link to master service catalog
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'shop_services' AND column_name = 'service_id'
  ) THEN
    ALTER TABLE public.shop_services 
      ADD COLUMN service_id UUID REFERENCES public.services(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'shop_services' AND column_name = 'is_active'
  ) THEN
    ALTER TABLE public.shop_services 
      ADD COLUMN is_active BOOLEAN DEFAULT true NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'shop_services' AND column_name = 'base_price'
  ) THEN
    ALTER TABLE public.shop_services 
      ADD COLUMN base_price DECIMAL(10, 2) DEFAULT 2.00 NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'shop_services' AND column_name = 'pricing_unit'
  ) THEN
    ALTER TABLE public.shop_services 
      ADD COLUMN pricing_unit VARCHAR(50) DEFAULT 'page' NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'shop_services' AND column_name = 'min_order_quantity'
  ) THEN
    ALTER TABLE public.shop_services 
      ADD COLUMN min_order_quantity INTEGER DEFAULT 1 NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'shop_services' AND column_name = 'estimated_turnaround_hours'
  ) THEN
    ALTER TABLE public.shop_services 
      ADD COLUMN estimated_turnaround_hours INTEGER DEFAULT 2 NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'shop_services' AND column_name = 'supports_rush'
  ) THEN
    ALTER TABLE public.shop_services 
      ADD COLUMN supports_rush BOOLEAN DEFAULT false NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'shop_services' AND column_name = 'rush_fee'
  ) THEN
    ALTER TABLE public.shop_services 
      ADD COLUMN rush_fee DECIMAL(10, 2) DEFAULT 0.00 NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'shop_services' AND column_name = 'rush_turnaround_hours'
  ) THEN
    ALTER TABLE public.shop_services 
      ADD COLUMN rush_turnaround_hours INTEGER DEFAULT 1 NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'shop_services' AND column_name = 'supports_delivery'
  ) THEN
    ALTER TABLE public.shop_services 
      ADD COLUMN supports_delivery BOOLEAN DEFAULT false NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'shop_services' AND column_name = 'delivery_fee'
  ) THEN
    ALTER TABLE public.shop_services 
      ADD COLUMN delivery_fee DECIMAL(10, 2) DEFAULT 0.00 NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'shop_services' AND column_name = 'custom_notes'
  ) THEN
    ALTER TABLE public.shop_services 
      ADD COLUMN custom_notes TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'shop_services' AND column_name = 'created_at'
  ) THEN
    ALTER TABLE public.shop_services 
      ADD COLUMN created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'shop_services' AND column_name = 'updated_at'
  ) THEN
    ALTER TABLE public.shop_services 
      ADD COLUMN updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_shop_services_shop_id ON public.shop_services(shop_id);
CREATE INDEX IF NOT EXISTS idx_shop_services_service_id ON public.shop_services(service_id);

-- 7. SHOP_SERVICE_PRICING (TIERED / SPEC-SPECIFIC PRICING OVERRIDES)
CREATE TABLE IF NOT EXISTS public.shop_service_pricing (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_service_id UUID NOT NULL REFERENCES public.shop_services(id) ON DELETE CASCADE,
  tier_min_qty INTEGER DEFAULT 1 NOT NULL,
  tier_max_qty INTEGER,
  unit_price DECIMAL(10, 2) NOT NULL,
  rule_criteria JSONB DEFAULT '{}'::jsonb NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_shop_service_pricing_shop_service ON public.shop_service_pricing(shop_service_id);

-- 8. SHOP_SERVICE_OPTIONS (SHOP OPTION AVAILABILITY & PRICE MODIFIERS)
CREATE TABLE IF NOT EXISTS public.shop_service_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_service_id UUID NOT NULL REFERENCES public.shop_services(id) ON DELETE CASCADE,
  service_option_id UUID REFERENCES public.service_options(id) ON DELETE CASCADE,
  field_key VARCHAR(100),
  option_value VARCHAR(255),
  is_available BOOLEAN DEFAULT true NOT NULL,
  price_modifier DECIMAL(10, 2) DEFAULT 0.00 NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_shop_service_options_shop_service ON public.shop_service_options(shop_service_id);

-- 9. EXTEND PUBLIC.ORDERS FOR MARKETPLACE SERVICE SPECIFICATIONS
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'service_id'
  ) THEN
    ALTER TABLE public.orders 
      ADD COLUMN service_id UUID REFERENCES public.services(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'service_name'
  ) THEN
    ALTER TABLE public.orders 
      ADD COLUMN service_name VARCHAR(255);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'fulfillment_type'
  ) THEN
    ALTER TABLE public.orders 
      ADD COLUMN fulfillment_type VARCHAR(50) DEFAULT 'pickup' NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'delivery_address'
  ) THEN
    ALTER TABLE public.orders 
      ADD COLUMN delivery_address TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'delivery_fee'
  ) THEN
    ALTER TABLE public.orders 
      ADD COLUMN delivery_fee DECIMAL(10, 2) DEFAULT 0.00 NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'is_rush'
  ) THEN
    ALTER TABLE public.orders 
      ADD COLUMN is_rush BOOLEAN DEFAULT false NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'rush_fee'
  ) THEN
    ALTER TABLE public.orders 
      ADD COLUMN rush_fee DECIMAL(10, 2) DEFAULT 0.00 NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'specifications'
  ) THEN
    ALTER TABLE public.orders 
      ADD COLUMN specifications JSONB DEFAULT '{}'::jsonb NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'pricing_breakdown'
  ) THEN
    ALTER TABLE public.orders 
      ADD COLUMN pricing_breakdown JSONB DEFAULT '[]'::jsonb NOT NULL;
  END IF;
END $$;

-- 10. ORDER_ITEMS (DETAILED LINE ITEMS FOR AN ORDER)
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  service_id UUID REFERENCES public.services(id) ON DELETE SET NULL,
  service_name VARCHAR(255) NOT NULL,
  quantity INTEGER DEFAULT 1 NOT NULL,
  unit_price DECIMAL(10, 2) NOT NULL,
  total_price DECIMAL(10, 2) NOT NULL,
  specifications JSONB DEFAULT '{}'::jsonb NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items(order_id);

-- 11. ORDER_SPECIFICATIONS (NORMALIZED FORM INPUT VALUES PRESERVING ORDER-TIME VALUES)
CREATE TABLE IF NOT EXISTS public.order_specifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  field_key VARCHAR(100) NOT NULL,
  field_label VARCHAR(255) NOT NULL,
  field_value TEXT NOT NULL,
  value_label TEXT,
  price_impact DECIMAL(10, 2) DEFAULT 0.00 NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_order_specifications_order_id ON public.order_specifications(order_id);

-- 12. ORDER_FILES (FILES ATTACHED TO AN ORDER)
CREATE TABLE IF NOT EXISTS public.order_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  storage_file_id UUID,
  file_name VARCHAR(255) NOT NULL,
  file_size BIGINT DEFAULT 0 NOT NULL,
  mime_type VARCHAR(100) DEFAULT 'application/octet-stream' NOT NULL,
  storage_path TEXT NOT NULL,
  purpose VARCHAR(50) DEFAULT 'customer_upload' NOT NULL,
  page_count INTEGER DEFAULT 1 NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_order_files_order_id ON public.order_files(order_id);

-- 13. PAYMENT_RECORDS (VIEW / ALIAS TO COMPLY WITH NORMALIZATION REQ WHILE PRESERVING PAYMENTS TABLE)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.views WHERE table_schema = 'public' AND table_name = 'payment_records') THEN
    CREATE OR REPLACE VIEW public.payment_records AS
      SELECT 
        id, 
        order_id, 
        customer_id, 
        amount, 
        payment_method, 
        payment_status, 
        transaction_id, 
        paid_at, 
        created_at
      FROM public.payments;
  END IF;
END $$;
