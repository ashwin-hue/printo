/**
 * Printo Database Types (PostgreSQL / Hasura / Nhost)
 * Normalized tables for Dynamic Service Catalog, Marketplaces, and Orders
 */

export type UserRole = 'customer' | 'shop_owner' | 'admin';

export type OrderStatus =
  | 'submitted'
  | 'awaiting_shop_acceptance'
  | 'accepted'
  | 'quotation_pending'
  | 'awaiting_customer_approval'
  | 'payment_pending'
  | 'payment_verified'
  | 'processing'
  | 'ready'
  | 'completed'
  | 'rejected'
  | 'cancelled'
  // Legacy status support
  | 'pending'
  | 'printing'
  | 'ready_for_collection';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export type ServicePricingModel =
  | 'per_page'
  | 'per_unit'
  | 'per_sqft'
  | 'custom_quote'
  | 'fixed_tiered';

export type ServiceFieldType =
  | 'text'
  | 'number'
  | 'select'
  | 'multi_select'
  | 'radio'
  | 'checkbox'
  | 'toggle'
  | 'file'
  | 'quantity'
  | 'dimensions'
  | 'color'
  | 'date'
  | 'textarea';

export type FulfillmentType = 'pickup' | 'delivery';

// 1. profiles
export interface Profile {
  id: string; // references auth.users(id)
  full_name: string | null;
  email: string | null;
  phone: string | null;
  role: UserRole;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

// 2. shops
export interface Shop {
  id: string;
  owner_id: string;
  shop_name: string;
  description: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  pincode: string | null;
  latitude: number | null;
  longitude: number | null;
  logo_url: string | null;
  bucket_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  operating_hours?: ShopOperatingHours[];
  services?: ShopService[];
  pricing?: ShopPricing[];
}

// 3. shop_operating_hours
export interface ShopOperatingHours {
  id: string;
  shop_id: string;
  day_of_week: number; // 0 = Sunday, 1 = Monday, ... 6 = Saturday
  opening_time: string | null;
  closing_time: string | null;
  is_closed: boolean;
}

// 4. Master Catalog: service_categories
export interface ServiceCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  services?: MasterService[];
}

// 5. Master Catalog: services
export interface MasterService {
  id: string;
  category_id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string;
  pricing_model: ServicePricingModel;
  is_popular: boolean;
  is_active: boolean;
  display_order: number;
  configuration: {
    minQuantity?: number;
    maxQuantity?: number;
    requiresFileUpload?: boolean;
    allowedExtensions?: string[];
    defaultTurnaroundHours?: number;
    measurementUnit?: string;
    samplePriceLabel?: string;
    [key: string]: any;
  };
  created_at: string;
  updated_at: string;
  category?: ServiceCategory;
  fields?: ServiceField[];
}

// 6. Master Catalog: service_fields
export interface ServiceField {
  id: string;
  service_id: string;
  field_key: string;
  label: string;
  field_type: ServiceFieldType;
  placeholder?: string | null;
  default_value?: any;
  is_required: boolean;
  validation_rules: {
    min?: number;
    max?: number;
    step?: number;
    minLength?: number;
    maxLength?: number;
    pattern?: string;
    allowedExtensions?: string[];
    maxFileSizeMb?: number;
    [key: string]: any;
  };
  conditional_rules: {
    dependsOn?: string;
    equals?: any;
    notEquals?: any;
    in?: any[];
    [key: string]: any;
  };
  display_order: number;
  help_text?: string | null;
  created_at: string;
  options?: ServiceOption[];
}

// 7. Master Catalog: service_options
export interface ServiceOption {
  id: string;
  service_field_id: string;
  label: string;
  value: string;
  default_price_impact: number;
  display_order: number;
  is_default: boolean;
  created_at: string;
}

// 8. shop_services (Shop's offerings configured from master services)
export interface ShopService {
  id: string;
  shop_id: string;
  service_id?: string | null;
  service_name: string;
  description: string | null;
  is_available: boolean;
  is_active?: boolean;
  base_price?: number;
  pricing_unit?: string; // 'page', 'unit', 'sqft', 'set', 'job'
  min_order_quantity?: number;
  estimated_turnaround_hours?: number;
  supports_rush?: boolean;
  rush_fee?: number;
  rush_turnaround_hours?: number;
  supports_delivery?: boolean;
  delivery_fee?: number;
  custom_notes?: string | null;
  created_at?: string;
  updated_at?: string;
  master_service?: MasterService;
  shop?: Shop;
  pricing_tiers?: ShopServicePricingTier[];
  tiered_pricing?: ShopServicePricingTier[];
  custom_options?: ShopServiceOption[];
}

export type ShopServiceOffering = ShopService;

// 9. shop_service_pricing (Tiered quantity pricing)
export interface ShopServicePricingTier {
  id: string;
  shop_service_id: string;
  tier_min_qty: number;
  tier_max_qty?: number | null;
  unit_price: number;
  rule_criteria?: Record<string, any>;
  created_at?: string;
}

// 10. shop_service_options (Shop option availability & price modifiers)
export interface ShopServiceOption {
  id: string;
  shop_service_id: string;
  service_option_id?: string | null;
  field_key?: string | null;
  option_value?: string | null;
  is_available: boolean;
  price_modifier: number;
  created_at?: string;
  master_option?: ServiceOption;
}

// Legacy shop_pricing for basic quick print rates
export interface ShopPricing {
  id: string;
  shop_id: string;
  service_type: string;
  paper_size: string;
  color_mode: string;
  sides: string;
  price_per_page: number;
  created_at: string;
  updated_at: string;
}

// 11. documents
export interface Document {
  id: string;
  customer_id: string;
  storage_file_id?: string | null;
  file_name: string;
  storage_path: string;
  file_size: number;
  mime_type: string;
  page_count: number;
  created_at: string;
}

// 12. orders
export interface Order {
  id: string;
  order_number: string;
  customer_id: string;
  shop_id: string;
  status: OrderStatus;
  total_pages: number;
  total_copies: number;
  subtotal: number;
  total_amount: number;
  customer_notes: string | null;
  estimated_completion: string | null;
  accepted_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  // Marketplace dynamic extensions
  service_id?: string | null;
  service_name?: string | null;
  fulfillment_type?: FulfillmentType;
  delivery_address?: string | null;
  delivery_fee?: number;
  is_rush?: boolean;
  rush_fee?: number;
  specifications?: Record<string, any>;
  pricing_breakdown?: Array<{ label: string; amount: number }>;
  shop?: Shop;
  customer?: Profile;
  service?: MasterService;
  order_documents?: OrderDocument[];
  items?: OrderItem[];
  specifications_list?: OrderSpecification[];
  order_files?: OrderFile[];
  payments?: Payment[];
}

// 13. order_items
export interface OrderItem {
  id: string;
  order_id: string;
  service_id?: string | null;
  service_name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  specifications: Record<string, any>;
  created_at: string;
}

// 14. order_specifications
export interface OrderSpecification {
  id: string;
  order_id: string;
  field_key: string;
  field_label: string;
  field_value: string;
  value_label?: string | null;
  price_impact: number;
  created_at: string;
}

// 15. order_files
export interface OrderFile {
  id: string;
  order_id: string;
  storage_file_id?: string | null;
  file_name: string;
  file_size: number;
  mime_type: string;
  storage_path: string;
  purpose: 'customer_upload' | 'proof_preview' | 'counter_invoice';
  page_count: number;
  created_at: string;
}

// 16. order_documents (Legacy compatibility)
export interface OrderDocument {
  id: string;
  order_id: string;
  document_id: string;
  copies: number;
  page_range: string | null;
  color_mode: string;
  paper_size: string;
  sides: string;
  orientation: string;
  binding_type: string;
  price: number;
  document?: Document;
}

// 17. order_status_history
export interface OrderStatusHistory {
  id: string;
  order_id: string;
  previous_status: string | null;
  new_status: string;
  changed_by: string | null;
  notes: string | null;
  created_at: string;
}

// 18. notifications
export interface Notification {
  id: string;
  user_id: string;
  order_id: string | null;
  title: string;
  message: string;
  notification_type: string;
  is_read: boolean;
  created_at: string;
}

// 19. payments
export interface Payment {
  id: string;
  order_id: string;
  customer_id: string;
  amount: number;
  payment_method: string;
  payment_status: PaymentStatus;
  transaction_id: string | null;
  paid_at: string | null;
  created_at: string;
}

export type PaymentRecord = Payment;

// 20. shop_staff
export interface ShopStaff {
  id: string;
  shop_id: string;
  user_id: string;
  designation: string | null;
  is_active: boolean;
  created_at: string;
  user?: Profile;
}

// 21. reviews
export interface Review {
  id: string;
  customer_id: string;
  shop_id: string;
  order_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  customer?: Profile;
}

// 22. support_tickets
export interface SupportTicket {
  id: string;
  user_id: string;
  order_id: string | null;
  subject: string;
  description: string;
  status: string;
  priority: string;
  created_at: string;
  resolved_at: string | null;
}

// 23. document_access_logs
export interface DocumentAccessLog {
  id: string;
  document_id: string;
  accessed_by: string | null;
  shop_id: string | null;
  action: string;
  accessed_at: string;
}

// Nhost Storage File item
export interface BucketFile {
  id: string;
  bucketId: string;
  name: string;
  size: number;
  mimeType: string;
  createdAt: string;
  uploadedByUserId?: string | null;
  metadata?: Record<string, any> | null;
}

// 24. privacy_consents
export interface PrivacyConsent {
  id: string;
  user_id?: string | null;
  anonymous_id?: string | null;
  consent_status: 'all' | 'essential' | 'custom' | 'withdrawn';
  essential: boolean;
  functional: boolean;
  analytics: boolean;
  marketing: boolean;
  policy_version: string;
  user_agent?: string | null;
  created_at: string;
  updated_at: string;
}

// 25. data_subject_requests
export interface DataSubjectRequest {
  id: string;
  user_id: string;
  request_type: 'export' | 'deletion' | 'correction';
  status: 'pending' | 'processing' | 'completed' | 'rejected';
  request_details: Record<string, any>;
  resolution_notes?: string | null;
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
}

// 26. data_retention_rules
export interface DataRetentionRule {
  category: string;
  description: string;
  retention_hours: number;
  action: 'delete' | 'anonymize';
  is_active: boolean;
  updated_at: string;
}

export interface CookiePreferences {
  essential: boolean;
  functional: boolean;
  analytics: boolean;
  marketing: boolean;
  timestamp: string;
  version: string;
}

