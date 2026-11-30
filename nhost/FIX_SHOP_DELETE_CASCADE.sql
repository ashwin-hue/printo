-- ==============================================================================
-- PRINTO FIX: ENABLE ON DELETE CASCADE FOR ALL TABLES REFERENCING SHOPS & ORDERS
-- File: nhost/FIX_SHOP_DELETE_CASCADE.sql
-- 
-- Fixes error:
-- "Can not delete or update due to data being referred. update or delete on table
--  'shops' violates RESTRICT setting of foreign key constraint 'orders_shop_id_fkey'
--  on table 'orders'"
--
-- HOW TO RUN:
-- 1. Open your Nhost Dashboard (https://app.nhost.io) -> Select Project -> Database / SQL Editor
--    OR Open Hasura Console -> Data -> SQL (top right tab)
-- 2. Paste this entire script into the SQL editor
-- 3. Click "Run" (Execute)
-- ==============================================================================

DO $$
DECLARE
    r RECORD;
BEGIN
    -- 1. DYNAMICALLY UPGRADE ALL FOREIGN KEYS POINTING TO 'shops', 'orders', OR 'documents' TO ON DELETE CASCADE
    -- This handles any constraint name created by PostgreSQL or Hasura Console.
    FOR r IN (
        SELECT 
            tc.table_schema, 
            tc.table_name, 
            tc.constraint_name,
            kcu.column_name,
            ccu.table_name AS foreign_table_name,
            ccu.column_name AS foreign_column_name
        FROM information_schema.table_constraints AS tc 
        JOIN information_schema.key_column_usage AS kcu
            ON tc.constraint_name = kcu.constraint_name
            AND tc.table_schema = kcu.table_schema
        JOIN information_schema.constraint_column_usage AS ccu
            ON ccu.constraint_name = tc.constraint_name
            AND ccu.table_schema = tc.table_schema
        WHERE tc.constraint_type = 'FOREIGN KEY' 
          AND tc.table_schema = 'public'
          AND ccu.table_name IN ('shops', 'orders', 'documents')
    ) LOOP
        BEGIN
            EXECUTE format('ALTER TABLE %I.%I DROP CONSTRAINT IF EXISTS %I;', r.table_schema, r.table_name, r.constraint_name);
            EXECUTE format('ALTER TABLE %I.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %I.%I(%I) ON DELETE CASCADE;',
                r.table_schema, r.table_name, r.constraint_name, r.column_name, r.table_schema, r.foreign_table_name, r.foreign_column_name);
            RAISE NOTICE 'Updated foreign key %.% (%) -> % with ON DELETE CASCADE', r.table_schema, r.table_name, r.constraint_name, r.foreign_table_name;
        EXCEPTION
            WHEN OTHERS THEN
                RAISE NOTICE 'Could not alter foreign key %: %', r.constraint_name, SQLERRM;
        END;
    END LOOP;

    -- 2. EXPLICIT NAMED FOREIGN KEYS (Ensures standard naming if constraints were missing)
    -- ORDERS -> SHOPS & CUSTOMERS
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

    -- ORDER_DOCUMENTS -> ORDERS & DOCUMENTS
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

    -- ORDER_STATUS_HISTORY -> ORDERS
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'order_status_history') THEN
      ALTER TABLE public.order_status_history DROP CONSTRAINT IF EXISTS order_status_history_order_id_fkey;
      ALTER TABLE public.order_status_history
        ADD CONSTRAINT order_status_history_order_id_fkey
        FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;
    END IF;

    -- PAYMENTS -> ORDERS & CUSTOMERS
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

    -- REVIEWS -> SHOPS & ORDERS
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

    -- SHOP CHILD TABLES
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

    -- DYNAMIC CATALOG ORDER EXTENSION TABLES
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

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'shop_service_offerings') THEN
      ALTER TABLE public.shop_service_offerings DROP CONSTRAINT IF EXISTS shop_service_offerings_shop_id_fkey;
      ALTER TABLE public.shop_service_offerings
        ADD CONSTRAINT shop_service_offerings_shop_id_fkey
        FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'shop_service_pricing') THEN
      ALTER TABLE public.shop_service_pricing DROP CONSTRAINT IF EXISTS shop_service_pricing_shop_id_fkey;
      ALTER TABLE public.shop_service_pricing
        ADD CONSTRAINT shop_service_pricing_shop_id_fkey
        FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'shop_service_options') THEN
      ALTER TABLE public.shop_service_options DROP CONSTRAINT IF EXISTS shop_service_options_shop_id_fkey;
      ALTER TABLE public.shop_service_options
        ADD CONSTRAINT shop_service_options_shop_id_fkey
        FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE;
    END IF;
END $$;
