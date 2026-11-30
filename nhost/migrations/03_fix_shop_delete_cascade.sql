-- ==============================================================================
-- PRINTO FIX: ENABLE ON DELETE CASCADE FOR SHOPS AND ORDERS
-- Migration: 03_fix_shop_delete_cascade.sql
-- Fixes: "violates RESTRICT setting of foreign key constraint orders_shop_id_fkey on table orders"
-- Allows shop owners to delete their shops cleanly and enables smooth 8-hour order cleanup.
-- ==============================================================================

DO $$
BEGIN
  -- 1. ORDERS -> SHOPS (Fixes the exact error shown in Hasura console)
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'orders') THEN
    ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_shop_id_fkey;
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_shop_id_fkey
      FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE;

    ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_customer_id_fkey;
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_customer_id_fkey
      FOREIGN KEY (customer_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;

  -- 2. ORDER_DOCUMENTS -> ORDERS & DOCUMENTS
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'order_documents') THEN
    ALTER TABLE public.order_documents DROP CONSTRAINT IF EXISTS order_documents_order_id_fkey;
    ALTER TABLE public.order_documents
      ADD CONSTRAINT order_documents_order_id_fkey
      FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;

    ALTER TABLE public.order_documents DROP CONSTRAINT IF EXISTS order_documents_document_id_fkey;
    ALTER TABLE public.order_documents
      ADD CONSTRAINT order_documents_document_id_fkey
      FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE;
  END IF;

  -- 3. ORDER_STATUS_HISTORY -> ORDERS
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'order_status_history') THEN
    ALTER TABLE public.order_status_history DROP CONSTRAINT IF EXISTS order_status_history_order_id_fkey;
    ALTER TABLE public.order_status_history
      ADD CONSTRAINT order_status_history_order_id_fkey
      FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;
  END IF;

  -- 4. PAYMENTS -> ORDERS & CUSTOMERS
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'payments') THEN
    ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_order_id_fkey;
    ALTER TABLE public.payments
      ADD CONSTRAINT payments_order_id_fkey
      FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;

    ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_customer_id_fkey;
    ALTER TABLE public.payments
      ADD CONSTRAINT payments_customer_id_fkey
      FOREIGN KEY (customer_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;

  -- 5. REVIEWS -> SHOPS & ORDERS
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'reviews') THEN
    ALTER TABLE public.reviews DROP CONSTRAINT IF EXISTS reviews_shop_id_fkey;
    ALTER TABLE public.reviews
      ADD CONSTRAINT reviews_shop_id_fkey
      FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE;

    ALTER TABLE public.reviews DROP CONSTRAINT IF EXISTS reviews_order_id_fkey;
    ALTER TABLE public.reviews
      ADD CONSTRAINT reviews_order_id_fkey
      FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;
  END IF;

  -- 6. SHOP TABLES -> SHOPS
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'shop_operating_hours') THEN
    ALTER TABLE public.shop_operating_hours DROP CONSTRAINT IF EXISTS shop_operating_hours_shop_id_fkey;
    ALTER TABLE public.shop_operating_hours
      ADD CONSTRAINT shop_operating_hours_shop_id_fkey
      FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'shop_services') THEN
    ALTER TABLE public.shop_services DROP CONSTRAINT IF EXISTS shop_services_shop_id_fkey;
    ALTER TABLE public.shop_services
      ADD CONSTRAINT shop_services_shop_id_fkey
      FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'shop_pricing') THEN
    ALTER TABLE public.shop_pricing DROP CONSTRAINT IF EXISTS shop_pricing_shop_id_fkey;
    ALTER TABLE public.shop_pricing
      ADD CONSTRAINT shop_pricing_shop_id_fkey
      FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'shop_staff') THEN
    ALTER TABLE public.shop_staff DROP CONSTRAINT IF EXISTS shop_staff_shop_id_fkey;
    ALTER TABLE public.shop_staff
      ADD CONSTRAINT shop_staff_shop_id_fkey
      FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE;
  END IF;

  -- 7. ORDER_ITEMS, ORDER_SPECIFICATIONS, ORDER_FILES (Dynamic Service Catalog)
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'order_items') THEN
    ALTER TABLE public.order_items DROP CONSTRAINT IF EXISTS order_items_order_id_fkey;
    ALTER TABLE public.order_items
      ADD CONSTRAINT order_items_order_id_fkey
      FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'order_specifications') THEN
    ALTER TABLE public.order_specifications DROP CONSTRAINT IF EXISTS order_specifications_order_id_fkey;
    ALTER TABLE public.order_specifications
      ADD CONSTRAINT order_specifications_order_id_fkey
      FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'order_files') THEN
    ALTER TABLE public.order_files DROP CONSTRAINT IF EXISTS order_files_order_id_fkey;
    ALTER TABLE public.order_files
      ADD CONSTRAINT order_files_order_id_fkey
      FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;
  END IF;
END $$;
