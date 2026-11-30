import { nhost } from './nhostClient';
import type {
  Shop,
  Order,
  Profile,
  Notification as CustomerNotification,
  ServiceCategory,
  MasterService,
  ShopServiceOffering,
} from '../types/database';
import type { PricingBreakdownItem } from './pricingEngine';
import {
  FALLBACK_SERVICE_CATEGORIES,
  FALLBACK_SERVICES,
} from './masterCatalog';

/**
 * GraphQL & Storage helpers for Printo Customer Portal interacting with Nhost
 */

export async function fetchShops(): Promise<Shop[]> {
  const query = `
    query GetShops {
      shops(where: { is_active: { _eq: true } }, order_by: { shop_name: asc }) {
        id
        shop_name
        description
        phone
        address
        city
        pincode
        latitude
        longitude
        bucket_id
        is_active
        operating_hours(where: { is_closed: { _eq: false } }, limit: 1) {
          opening_time
          closing_time
        }
        services(where: { is_available: { _eq: true } }) {
          id
          service_name
        }
        pricing {
          id
          paper_size
          color_mode
          sides
          price_per_page
        }
      }
    }
  `;

  try {
    const res = await nhost.graphql.request<{ shops: Shop[] }>({ query });
    if (res.body?.errors?.length) {
      console.error('Failed to fetch shops:', res.body.errors);
      return [];
    }
    return res.body?.data?.shops || [];
  } catch (err) {
    console.error('Network error fetching shops:', err);
    return [];
  }
}

export async function upsertCustomerProfile(params: {
  id: string;
  email: string;
  fullName?: string;
  phone?: string;
}): Promise<boolean> {
  const query = `
    mutation UpsertCustomerProfile($id: uuid!, $email: String!, $fullName: String, $phone: String) {
      insert_profiles_one(
        object: {
          id: $id
          email: $email
          full_name: $fullName
          phone: $phone
          role: customer
        }
        on_conflict: {
          constraint: profiles_pkey
          update_columns: [full_name, phone]
        }
      ) {
        id
      }
    }
  `;

  try {
    const res = await nhost.graphql.request({ query, variables: params });
    return !res.body?.errors?.length;
  } catch {
    return false;
  }
}

export async function fetchUserProfile(userId: string): Promise<Profile | null> {
  const query = `
    query GetProfile($id: uuid!) {
      profiles_by_pk(id: $id) {
        id
        full_name
        email
        phone
        role
        avatar_url
        created_at
      }
    }
  `;

  try {
    const res = await nhost.graphql.request<{ profiles_by_pk: Profile }>({
      query,
      variables: { id: userId },
    });
    if (res.body?.errors?.length) {
      console.error('Failed to fetch user profile:', res.body.errors);
      return null;
    }
    return res.body?.data?.profiles_by_pk || null;
  } catch (err) {
    console.error('Network error fetching user profile:', err);
    return null;
  }
}

const CUSTOMER_ORDER_FIELDS = `
  id
  order_number
  status
  total_amount
  completed_at
  updated_at
  created_at
  shop {
    id
    shop_name
    latitude
    longitude
  }
  order_documents {
    id
    document {
      id
      storage_file_id
      file_name
    }
  }
`;

export const READY_FOR_COLLECTION_TTL_MS = 8 * 60 * 60 * 1000;

export function getOrderReadyTimestampMs(order: Pick<Order, 'completed_at' | 'updated_at' | 'created_at'>): number | null {
  const stamp = order.completed_at || order.updated_at || order.created_at;
  if (!stamp) return null;
  const ms = Date.parse(stamp);
  return Number.isNaN(ms) ? null : ms;
}

export function isReadyOrderExpired(
  order: Pick<Order, 'status' | 'completed_at' | 'updated_at' | 'created_at'>,
  nowMs: number = Date.now()
): boolean {
  if (order.status !== 'ready_for_collection' && order.status !== 'completed') {
    return false;
  }
  const readyAtMs = getOrderReadyTimestampMs(order);
  if (readyAtMs === null) return false;
  return nowMs - readyAtMs >= READY_FOR_COLLECTION_TTL_MS;
}

export function getReadyOrderRemainingMs(
  order: Pick<Order, 'status' | 'completed_at' | 'updated_at' | 'created_at'>,
  nowMs: number = Date.now()
): number | null {
  if (order.status !== 'ready_for_collection' && order.status !== 'completed') {
    return null;
  }
  const readyAtMs = getOrderReadyTimestampMs(order);
  if (readyAtMs === null) return null;
  return Math.max(0, READY_FOR_COLLECTION_TTL_MS - (nowMs - readyAtMs));
}

export function formatRemainingPickupTime(remainingMs: number): string {
  if (remainingMs <= 0) return 'Expiring...';
  const totalMinutes = Math.ceil(remainingMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h`;
  return `${mins}m`;
}

const CUSTOMER_NOTIFICATION_FIELDS = `
  id
  title
  message
  notification_type
  created_at
`;

export async function fetchCustomerOrders(customerId: string): Promise<Order[]> {
  const query = `
    query GetCustomerOrders($customerId: uuid!) {
      orders(
        where: { customer_id: { _eq: $customerId } }
        order_by: { created_at: desc }
        limit: 25
      ) {
        ${CUSTOMER_ORDER_FIELDS}
      }
    }
  `;

  try {
    const res = await nhost.graphql.request<{ orders: Order[] }>({
      query,
      variables: { customerId },
    });
    if (res.body?.errors?.length) {
      console.error('Failed to fetch customer orders:', res.body.errors);
      return [];
    }
    return res.body?.data?.orders || [];
  } catch (err) {
    console.error('Network error fetching customer orders:', err);
    return [];
  }
}

/**
 * Uploads customer file directly into the target shop's Nhost Storage bucket,
 * inserts public.documents, creates public.orders, and links public.order_documents.
 */
export async function submitCustomerPrintJob(params: {
  customerId: string;
  customerEmail: string;
  customerName?: string;
  shop: Shop;
  file: File;
  files?: File[];
  pageCount: number;
  copies: number;
  colorMode: 'B&W' | 'Color';
  paperSize: string;
  sides: 'Single' | 'Double';
  bindingType: string;
  printCategory?: string;
  price: number;
  notes?: string;
}): Promise<Order | null> {
  const uploadQueue = params.files && params.files.length > 0 ? params.files : [params.file];

  // 1. Ensure customer profile row exists
  await upsertCustomerProfile({
    id: params.customerId,
    email: params.customerEmail,
    fullName: params.customerName,
  });

  // 2. Upload file(s) into target shop's bucket
  const targetBucket = params.shop.bucket_id || 'default';
  const uploadRes = await nhost.storage.uploadFiles({
    'bucket-id': targetBucket,
    'file[]': uploadQueue,
    'metadata[]': uploadQueue.map((f) => ({
      name: f.name,
      metadata: {
        shopId: params.shop.id,
        shopName: params.shop.shop_name,
        customerId: params.customerId,
        customerEmail: params.customerEmail,
        printCategory: params.printCategory || 'documents',
        colorMode: params.colorMode,
        copies: params.copies,
        bindingType: params.bindingType,
      },
    })),
  });

  const processedFiles = uploadRes.body?.processedFiles || [];
  if (processedFiles.length === 0 || !processedFiles[0]?.id) {
    throw new Error('Failed to upload document into shop bucket.');
  }

  // 3. Insert record(s) in public.documents
  const docMutation = `
    mutation InsertDocument(
      $customerId: uuid!
      $storageFileId: uuid!
      $fileName: String!
      $storagePath: String!
      $fileSize: bigint!
      $mimeType: String!
      $pageCount: Int!
    ) {
      insert_documents_one(object: {
        customer_id: $customerId
        storage_file_id: $storageFileId
        file_name: $fileName
        storage_path: $storagePath
        file_size: $fileSize
        mime_type: $mimeType
        page_count: $pageCount
      }) {
        id
      }
    }
  `;

  const docIds: string[] = [];
  const perFilePages = Math.max(1, Math.round(params.pageCount / Math.max(1, processedFiles.length)));
  for (let i = 0; i < processedFiles.length; i++) {
    const uploaded = processedFiles[i];
    const sourceFile = uploadQueue[i] || params.file;
    const docRes = await nhost.graphql.request<{ insert_documents_one: { id: string } }>({
      query: docMutation,
      variables: {
        customerId: params.customerId,
        storageFileId: uploaded.id,
        fileName: sourceFile.name,
        storagePath: `${targetBucket}/${uploaded.id}`,
        fileSize: sourceFile.size,
        mimeType: sourceFile.type || 'application/octet-stream',
        pageCount: i === 0 && processedFiles.length === 1 ? params.pageCount : perFilePages,
      },
    });
    const insertedId = docRes.body?.data?.insert_documents_one?.id;
    if (!insertedId) {
      throw new Error(docRes.body?.errors?.[0]?.message || 'Could not register document metadata.');
    }
    docIds.push(insertedId);
  }

  // 4. Create Order + OrderDocument(s)
  const orderNumber = `PRT-${Math.floor(100000 + Math.random() * 900000)}`;
  const orderRes =
    docIds.length === 1
      ? await nhost.graphql.request<{ insert_orders_one: Order }>({
          query: `
            mutation CreateFullOrder(
              $orderNumber: String!
              $customerId: uuid!
              $shopId: uuid!
              $totalPages: Int!
              $totalCopies: Int!
              $subtotal: numeric!
              $totalAmount: numeric!
              $customerNotes: String
              $documentId: uuid!
              $copies: Int!
              $colorMode: String!
              $paperSize: String!
              $sides: String!
              $bindingType: String!
              $price: numeric!
            ) {
              insert_orders_one(object: {
                order_number: $orderNumber
                customer_id: $customerId
                shop_id: $shopId
                total_pages: $totalPages
                total_copies: $totalCopies
                subtotal: $subtotal
                total_amount: $totalAmount
                customer_notes: $customerNotes
                order_documents: {
                  data: [{
                    document_id: $documentId
                    copies: $copies
                    color_mode: $colorMode
                    paper_size: $paperSize
                    sides: $sides
                    binding_type: $bindingType
                    price: $price
                  }]
                }
              }) {
                id
                order_number
                status
                total_amount
                created_at
              }
            }
          `,
          variables: {
            orderNumber,
            customerId: params.customerId,
            shopId: params.shop.id,
            totalPages: params.pageCount,
            totalCopies: params.copies,
            subtotal: params.price,
            totalAmount: params.price,
            customerNotes: params.notes || '',
            documentId: docIds[0],
            copies: params.copies,
            colorMode: params.colorMode,
            paperSize: params.paperSize.slice(0, 20),
            sides: params.sides,
            bindingType: params.bindingType.slice(0, 50),
            price: params.price,
          },
        })
      : await nhost.graphql.request<{ insert_orders_one: Order }>({
          query: `
            mutation CreateMultiDocOrder(
              $orderNumber: String!
              $customerId: uuid!
              $shopId: uuid!
              $totalPages: Int!
              $totalCopies: Int!
              $subtotal: numeric!
              $totalAmount: numeric!
              $customerNotes: String
              $orderDocs: [order_documents_insert_input!]!
            ) {
              insert_orders_one(object: {
                order_number: $orderNumber
                customer_id: $customerId
                shop_id: $shopId
                total_pages: $totalPages
                total_copies: $totalCopies
                subtotal: $subtotal
                total_amount: $totalAmount
                customer_notes: $customerNotes
                order_documents: { data: $orderDocs }
              }) {
                id
                order_number
                status
                total_amount
                created_at
              }
            }
          `,
          variables: {
            orderNumber,
            customerId: params.customerId,
            shopId: params.shop.id,
            totalPages: params.pageCount,
            totalCopies: params.copies,
            subtotal: params.price,
            totalAmount: params.price,
            customerNotes: params.notes || '',
            orderDocs: docIds.map((id, idx) => ({
              document_id: id,
              copies: params.copies,
              color_mode: params.colorMode,
              paper_size: params.paperSize.slice(0, 20),
              sides: params.sides,
              binding_type: params.bindingType.slice(0, 50),
              price: idx === 0 ? params.price : 0,
            })),
          },
        });

  if (orderRes.body?.errors?.length) {
    throw new Error(orderRes.body.errors[0]?.message || 'Order creation failed.');
  }

  return orderRes.body?.data?.insert_orders_one || null;
}

/**
 * Single round-trip sync fetching both active customer orders and unread pickup
 * notifications using lean projections and composite/partial indexed filters.
 */
export async function fetchCustomerLiveSync(userId: string): Promise<{
  orders: Order[];
  notifications: CustomerNotification[];
}> {
  const query = `
    query GetCustomerLiveSync($userId: uuid!) {
      orders(
        where: { customer_id: { _eq: $userId } }
        order_by: { created_at: desc }
        limit: 25
      ) {
        ${CUSTOMER_ORDER_FIELDS}
      }
      notifications(
        where: { user_id: { _eq: $userId }, is_read: { _eq: false } }
        order_by: { created_at: desc }
        limit: 20
      ) {
        ${CUSTOMER_NOTIFICATION_FIELDS}
      }
    }
  `;

  try {
    const res = await nhost.graphql.request<{
      orders: Order[];
      notifications: CustomerNotification[];
    }>({
      query,
      variables: { userId },
    });
    if (res.body?.errors?.length) {
      console.error('Failed live sync:', res.body.errors);
      return { orders: [], notifications: [] };
    }
    return {
      orders: res.body?.data?.orders || [],
      notifications: res.body?.data?.notifications || [],
    };
  } catch (err) {
    console.error('Network error during live sync:', err);
    return { orders: [], notifications: [] };
  }
}

export async function fetchCustomerNotifications(
  userId: string
): Promise<CustomerNotification[]> {
  const query = `
    query GetUnreadNotifications($userId: uuid!) {
      notifications(
        where: { user_id: { _eq: $userId }, is_read: { _eq: false } }
        order_by: { created_at: desc }
        limit: 20
      ) {
        ${CUSTOMER_NOTIFICATION_FIELDS}
      }
    }
  `;

  try {
    const res = await nhost.graphql.request<{ notifications: CustomerNotification[] }>({
      query,
      variables: { userId },
    });
    if (res.body?.errors?.length) {
      console.error('Failed to fetch notifications:', res.body.errors);
      return [];
    }
    return res.body?.data?.notifications || [];
  } catch (err) {
    console.error('Network error fetching notifications:', err);
    return [];
  }
}

/**
 * Deletes delivered notifications from public.notifications immediately after
 * the customer client displays/plays them so the table stays clean.
 * Falls back to is_read = true only if Hasura delete_notifications is not yet enabled.
 */
export async function deleteCustomerNotifications(
  ids: string[]
): Promise<{ deleted: boolean }> {
  if (ids.length === 0) return { deleted: true };
  try {
    await nhost.graphql.request({
      query: `
        mutation DeleteDeliveredNotifications($ids: [uuid!]!) {
          delete_notifications(where: { id: { _in: $ids } }) {
            affected_rows
          }
        }
      `,
      variables: { ids },
    });
    return { deleted: true };
  } catch (err) {
    console.warn('delete_notifications unavailable, marking read fallback:', err);
    try {
      await nhost.graphql.request({
        query: `
          mutation MarkNotificationsRead($ids: [uuid!]!) {
            update_notifications(
              where: { id: { _in: $ids } }
              _set: { is_read: true }
            ) {
              affected_rows
            }
          }
        `,
        variables: { ids },
      });
    } catch (fallbackErr) {
      console.warn('Could not acknowledge notifications:', fallbackErr);
    }
    return { deleted: false };
  }
}

async function deleteCustomerBucketFiles(fileIds: string[]): Promise<number> {
  if (fileIds.length === 0) return 0;

  const results = await Promise.all(
    fileIds.map(async (fileId) => {
      try {
        await nhost.storage.deleteFile(fileId);
        return true;
      } catch {
        try {
          await nhost.graphql.request({
            query: `mutation DeleteCustomerFile($fileId: uuid!) { deleteFile(id: $fileId) { id } }`,
            variables: { fileId },
          });
          return true;
        } catch {
          return false;
        }
      }
    })
  );

  return results.filter(Boolean).length;
}

/**
 * Deletes notified/completed customer orders, their documents metadata, and their storage blobs.
 * Purges storage blobs first so files are reclaimed immediately even if DB delete permissions are pending.
 */
export async function cleanupCustomerNotifiedOrders(ordersToDelete: Order[]): Promise<{
  deletedOrderIds: string[];
  deletedFiles: number;
  permissionMissing?: boolean;
}> {
  if (!ordersToDelete || ordersToDelete.length === 0) {
    return { deletedOrderIds: [], deletedFiles: 0 };
  }

  const orderIds = Array.from(new Set(ordersToDelete.map((o) => o.id)));
  const docIds = Array.from(
    new Set(
      ordersToDelete.flatMap((o) =>
        (o.order_documents || [])
          .map((od) => od.document?.id)
          .filter((id): id is string => Boolean(id))
      )
    )
  );
  const fileIds = Array.from(
    new Set(
      ordersToDelete.flatMap((o) =>
        (o.order_documents || [])
          .map((od) => od.document?.storage_file_id)
          .filter((id): id is string => Boolean(id))
      )
    )
  );

  const deletedFiles = await deleteCustomerBucketFiles(fileIds);
  let deletedOrderIds: string[] = [];
  let permissionMissing = false;

  try {
    const deleteOrdersRes = await nhost.graphql.request<{
      delete_orders: { affected_rows: number } | null;
    }>({
      query: `
        mutation DeleteExpiredCustomerOrders($orderIds: [uuid!]!) {
          delete_orders(where: { id: { _in: $orderIds } }) {
            affected_rows
          }
        }
      `,
      variables: { orderIds },
    });

    const ordersErr = deleteOrdersRes.body?.errors?.[0]?.message || '';
    if (ordersErr) {
      permissionMissing = /delete_orders|not found|permission/i.test(ordersErr);
      console.warn('Customer order delete returned error:', ordersErr);
    } else {
      deletedOrderIds = orderIds;
    }

    if (docIds.length > 0 && !ordersErr) {
      const deleteDocsRes = await nhost.graphql.request<{
        delete_documents: { affected_rows: number } | null;
      }>({
        query: `
          mutation DeleteExpiredCustomerDocs($docIds: [uuid!]!) {
            delete_documents(where: { id: { _in: $docIds } }) {
              affected_rows
            }
          }
        `,
        variables: { docIds },
      });
      if (deleteDocsRes.body?.errors?.length) {
        console.warn('Customer document cleanup warning:', deleteDocsRes.body.errors[0]?.message);
      }
    }
  } catch (err: any) {
    const msg = err?.body?.errors?.[0]?.message || err?.message || '';
    permissionMissing = /delete_orders|not found|permission/i.test(msg);
    console.warn('Customer order cleanup skipped:', err);
  }

  if (deletedOrderIds.length === 0 && deletedFiles > 0 && docIds.length > 0) {
    try {
      await nhost.graphql.request({
        query: `
          mutation ClearCustomerDocFileRefs($docIds: [uuid!]!) {
            update_documents(where: { id: { _in: $docIds } }, _set: { storage_file_id: null }) {
              affected_rows
            }
          }
        `,
        variables: { docIds },
      });
    } catch {
      // Ignore if update_documents permission is unavailable
    }
  }

  return { deletedOrderIds, deletedFiles, permissionMissing };
}

/**
 * Executes automated data retention purge based on configurable rules in data_retention_rules.
 * Automatically purges expired ready-for-collection files (8h) and cancelled orders (24h).
 */
export async function runConfiguredDataRetentionCleanup(): Promise<{
  purgedOrdersCount: number;
  purgedFilesCount: number;
}> {
  try {
    let pickupTtlMs = 8 * 3600000;
    let cancelledTtlMs = 24 * 3600000;

    try {
      const rulesRes = await nhost.graphql.request<{
        data_retention_rules: { category: string; retention_hours: number; is_active: boolean }[];
      }>({
        query: `
          query GetRetentionRules {
            data_retention_rules(where: { is_active: { _eq: true } }) {
              category
              retention_hours
              is_active
            }
          }
        `,
      });

      const rules = rulesRes.body?.data?.data_retention_rules || [];
      for (const r of rules) {
        if (r.category === 'ready_pickup_files') pickupTtlMs = r.retention_hours * 3600000;
        if (r.category === 'cancelled_order_files') cancelledTtlMs = r.retention_hours * 3600000;
      }
    } catch {
      // Use defaults if table pending
    }

    const cutoffPickup = new Date(Date.now() - pickupTtlMs).toISOString();
    const cutoffCancelled = new Date(Date.now() - cancelledTtlMs).toISOString();

    const ordersQuery = `
      query GetExpiredOrdersForPurge($cutoffPickup: timestamptz!, $cutoffCancelled: timestamptz!) {
        expired_pickup: orders(
          where: {
            status: { _in: [ready_for_collection, completed] }
            _or: [
              { completed_at: { _lt: $cutoffPickup } }
              { updated_at: { _lt: $cutoffPickup } }
            ]
          }
          limit: 50
        ) {
          id
          order_documents {
            document {
              id
              storage_file_id
            }
          }
        }
        expired_cancelled: orders(
          where: {
            status: { _in: [cancelled, rejected] }
            updated_at: { _lt: $cutoffCancelled }
          }
          limit: 50
        ) {
          id
          order_documents {
            document {
              id
              storage_file_id
            }
          }
        }
      }
    `;

    const res = await nhost.graphql.request<{
      expired_pickup: Order[];
      expired_cancelled: Order[];
    }>({
      query: ordersQuery,
      variables: { cutoffPickup, cutoffCancelled },
    });

    const expiredOrders = [
      ...(res.body?.data?.expired_pickup || []),
      ...(res.body?.data?.expired_cancelled || []),
    ];

    if (expiredOrders.length === 0) {
      return { purgedOrdersCount: 0, purgedFilesCount: 0 };
    }

    const { deletedOrderIds, deletedFiles } = await cleanupCustomerNotifiedOrders(expiredOrders);
    return {
      purgedOrdersCount: deletedOrderIds.length,
      purgedFilesCount: deletedFiles,
    };
  } catch (err) {
    console.warn('Configured data retention cleanup skipped:', err);
    return { purgedOrdersCount: 0, purgedFilesCount: 0 };
  }
}


// ==============================================================================
// DYNAMIC SERVICE CATALOG & MARKETPLACE FUNCTIONS
// ==============================================================================

/**
 * Fetches the categorized master service catalog with form field schemas.
 * Falls back seamlessly to FALLBACK_SERVICE_CATEGORIES and FALLBACK_SERVICES
 * if remote tables are undergoing migration or Hasura is initializing.
 */
export async function fetchMasterCatalog(): Promise<{
  categories: ServiceCategory[];
  services: MasterService[];
}> {
  try {
    const query = `
      query GetMasterCatalog {
        service_categories(where: { is_active: { _eq: true } }, order_by: { display_order: asc }) {
          id
          name
          slug
          description
          icon
          display_order
          is_active
          services(where: { is_active: { _eq: true } }, order_by: { display_order: asc }) {
            id
            category_id
            name
            slug
            description
            icon
            pricing_model
            is_popular
            is_active
            display_order
            configuration
            fields(order_by: { display_order: asc }) {
              id
              service_id
              field_key
              label
              field_type
              placeholder
              default_value
              is_required
              validation_rules
              conditional_rules
              display_order
              help_text
              options(order_by: { display_order: asc }) {
                id
                service_field_id
                label
                value
                default_price_impact
                display_order
                is_default
              }
            }
          }
        }
      }
    `;

    const res = await nhost.graphql.request<{
      service_categories: (ServiceCategory & { services?: MasterService[] })[];
    }>({ query });

    const fetchedCategories = res.body?.data?.service_categories;

    if (fetchedCategories && fetchedCategories.length > 0) {
      const allServices: MasterService[] = [];
      const cleanCategories: ServiceCategory[] = fetchedCategories.map((c) => {
        if (c.services && Array.isArray(c.services)) {
          allServices.push(...c.services);
        }
        return {
          id: c.id,
          name: c.name,
          slug: c.slug,
          description: c.description,
          icon: c.icon,
          display_order: c.display_order,
          is_active: c.is_active,
          created_at: c.created_at || new Date().toISOString(),
          updated_at: c.updated_at || new Date().toISOString(),
        };
      });

      if (allServices.length > 0) {
        return { categories: cleanCategories, services: allServices };
      }
    }
  } catch (err) {
    console.warn('Remote service catalog query returned error, using local master catalog:', err);
  }

  return {
    categories: FALLBACK_SERVICE_CATEGORIES,
    services: FALLBACK_SERVICES,
  };
}

/**
 * Discovers nearby campus shops offering a specific service.
 * Supports filtering by fulfillment type (pickup vs delivery) and sorting.
 */
export interface MarketplaceShopMatch {
  shop: Shop;
  offering: Partial<ShopServiceOffering>;
  distanceKm: number;
  distanceLabel: string;
}

export async function fetchShopsForMarketplaceService(
  service: MasterService,
  options?: {
    userLat?: number;
    userLng?: number;
    fulfillmentType?: 'pickup' | 'delivery';
  }
): Promise<MarketplaceShopMatch[]> {
  const allShops = await fetchShops();
  const userLat = options?.userLat ?? 12.9716;
  const userLng = options?.userLng ?? 77.5946;
  const fulfillment = options?.fulfillmentType ?? 'pickup';

  // Attempt to query shop_services from GraphQL
  let shopOfferingsMap: Record<string, Partial<ShopServiceOffering>> = {};

  try {
    const query = `
      query GetShopOfferingsForService($serviceId: uuid!) {
        shop_services(
          where: {
            service_id: { _eq: $serviceId }
            is_active: { _eq: true }
          }
        ) {
          id
          shop_id
          service_id
          is_active
          base_price
          pricing_unit
          min_order_quantity
          estimated_turnaround_hours
          supports_rush
          rush_fee
          rush_turnaround_hours
          supports_delivery
          delivery_fee
          pricing_tiers {
            id
            tier_min_qty
            tier_max_qty
            unit_price
          }
        }
      }
    `;

    const res = await nhost.graphql.request<{
      shop_services: ShopServiceOffering[];
    }>({
      query,
      variables: { serviceId: service.id },
    });

    if (res.body?.data?.shop_services && res.body.data.shop_services.length > 0) {
      for (const off of res.body.data.shop_services) {
        shopOfferingsMap[off.shop_id] = off;
      }
    }
  } catch {
    // If shop_services table is pending or unseeded, proceed with default fallback shop configuration
  }

  const results: MarketplaceShopMatch[] = [];

  for (const shop of allShops) {
    // Check if shop has explicit offering or is generally active
    const explicitOffering = shopOfferingsMap[shop.id];

    // If explicit offering exists and is inactive, skip
    if (explicitOffering && explicitOffering.is_active === false) {
      continue;
    }

    // If customer requires delivery, check if shop supports delivery
    if (fulfillment === 'delivery' && explicitOffering && !explicitOffering.supports_delivery) {
      continue;
    }

    // Calculate distance
    let distKm = 1.2;
    if (shop.latitude && shop.longitude) {
      const dLat = (shop.latitude - userLat) * 111;
      const dLng = (shop.longitude - userLng) * 111;
      distKm = Math.sqrt(dLat * dLat + dLng * dLng);
    }
    const distanceLabel = distKm < 1 ? `${Math.round(distKm * 1000)}m away` : `${distKm.toFixed(1)} km away`;

    // Construct final offering
    const defaultBasePrice = service.configuration?.default_base_price ?? (
      service.pricing_model === 'per_page' ? 2 : service.pricing_model === 'per_sqft' ? 25 : 10
    );

    const offering: Partial<ShopServiceOffering> = explicitOffering || {
      shop_id: shop.id,
      service_id: service.id,
      is_active: true,
      base_price: defaultBasePrice,
      pricing_unit: service.pricing_model === 'per_page' ? 'page' : 'unit',
      min_order_quantity: 1,
      estimated_turnaround_hours: 2,
      supports_rush: true,
      rush_fee: 25.0,
      rush_turnaround_hours: 1,
      supports_delivery: true,
      delivery_fee: 20.0,
      pricing_tiers: [],
    };

    results.push({
      shop,
      offering,
      distanceKm: Math.round(distKm * 10) / 10,
      distanceLabel,
    });
  }

  return results.sort((a, b) => a.distanceKm - b.distanceKm);
}

/**
 * Submits a complete dynamic marketplace order with uploaded files,
 * specifications snapshot, pricing breakdown, and line items.
 */
export interface SubmitMarketplaceOrderInput {
  customerId: string;
  shopId: string;
  service: MasterService;
  formValues: Record<string, any>;
  pricingBreakdown: PricingBreakdownItem[];
  subtotal: number;
  totalAmount: number;
  isRush?: boolean;
  rushFee?: number;
  fulfillmentType?: 'pickup' | 'delivery';
  deliveryAddress?: string;
  deliveryFee?: number;
  files?: File[];
  customerNotes?: string;
  pageCount?: number;
  copies?: number;
}

export async function submitMarketplaceOrder(
  input: SubmitMarketplaceOrderInput
): Promise<{ order: Order | null; error?: string }> {
  try {
    const orderNumber = `PRN-${Math.floor(1000 + Math.random() * 9000)}`;

    // 1. Upload files to Nhost Storage (if provided)
    const uploadedFileRecords: {
      storage_file_id: string;
      file_name: string;
      file_size: number;
      mime_type: string;
      storage_path: string;
      page_count: number;
    }[] = [];

    if (input.files && input.files.length > 0) {
      try {
        const uploadRes = await nhost.storage.uploadFiles({
          'bucket-id': 'default',
          'file[]': input.files,
          'metadata[]': input.files.map((f) => ({
            name: f.name,
          })),
        });

        const processed = uploadRes.body?.processedFiles || [];
        for (let i = 0; i < processed.length; i++) {
          const item = processed[i];
          const orig = input.files[i];
          if (item?.id) {
            uploadedFileRecords.push({
              storage_file_id: item.id,
              file_name: orig ? orig.name : item.name || 'document.pdf',
              file_size: orig ? orig.size : 0,
              mime_type: orig ? orig.type : 'application/octet-stream',
              storage_path: `/default/${item.id}`,
              page_count: input.pageCount || 1,
            });
          }
        }
      } catch (uploadErr) {
        console.warn('Storage upload error:', uploadErr);
      }
    }

    // 2. Insert into orders table with marketplace columns
    const totalPages = (input.pageCount || 1) * (input.copies || 1);
    const totalCopies = input.copies || 1;

    const insertOrderQuery = `
      mutation InsertMarketplaceOrder(
        $orderNumber: String!
        $customerId: uuid!
        $shopId: uuid!
        $status: order_status!
        $totalPages: Int!
        $totalCopies: Int!
        $subtotal: numeric!
        $totalAmount: numeric!
        $customerNotes: String
        $serviceId: uuid
        $serviceName: String
        $fulfillmentType: String!
        $deliveryAddress: String
        $deliveryFee: numeric!
        $isRush: Boolean!
        $rushFee: numeric!
        $specifications: jsonb!
        $pricingBreakdown: jsonb!
      ) {
        insert_orders_one(
          object: {
            order_number: $orderNumber
            customer_id: $customerId
            shop_id: $shopId
            status: $status
            total_pages: $totalPages
            total_copies: $totalCopies
            subtotal: $subtotal
            total_amount: $totalAmount
            customer_notes: $customerNotes
            service_id: $serviceId
            service_name: $serviceName
            fulfillment_type: $fulfillmentType
            delivery_address: $deliveryAddress
            delivery_fee: $deliveryFee
            is_rush: $isRush
            rush_fee: $rushFee
            specifications: $specifications
            pricing_breakdown: $pricingBreakdown
          }
        ) {
          id
          order_number
          status
          total_amount
          created_at
        }
      }
    `;

    const variables = {
      orderNumber,
      customerId: input.customerId,
      shopId: input.shopId,
      status: 'submitted',
      totalPages,
      totalCopies,
      subtotal: input.subtotal,
      totalAmount: input.totalAmount,
      customerNotes: input.customerNotes || input.formValues.instructions || '',
      serviceId: input.service.id,
      serviceName: input.service.name,
      fulfillmentType: input.fulfillmentType || 'pickup',
      deliveryAddress: input.deliveryAddress || null,
      deliveryFee: input.deliveryFee || 0,
      isRush: Boolean(input.isRush),
      rushFee: input.rushFee || 0,
      specifications: input.formValues,
      pricingBreakdown: input.pricingBreakdown,
    };

    let createdOrder: Order | null = null;

    try {
      const orderRes = await nhost.graphql.request<{ insert_orders_one: Order }>({
        query: insertOrderQuery,
        variables,
      });

      if (orderRes.body?.data?.insert_orders_one) {
        createdOrder = orderRes.body.data.insert_orders_one;
      } else if (orderRes.body?.errors?.length) {
        // Fallback for schema versions without marketplace columns
        console.warn('Marketplace order insert error, attempting standard insert:', orderRes.body.errors);
        const fallbackRes = await nhost.graphql.request<{ insert_orders_one: Order }>({
          query: `
            mutation InsertFallbackOrder(
              $orderNumber: String!
              $customerId: uuid!
              $shopId: uuid!
              $totalPages: Int!
              $totalCopies: Int!
              $subtotal: numeric!
              $totalAmount: numeric!
              $customerNotes: String
            ) {
              insert_orders_one(
                object: {
                  order_number: $orderNumber
                  customer_id: $customerId
                  shop_id: $shopId
                  status: pending
                  total_pages: $totalPages
                  total_copies: $totalCopies
                  subtotal: $subtotal
                  total_amount: $totalAmount
                  customer_notes: $customerNotes
                }
              ) {
                id
                order_number
                status
                total_amount
                created_at
              }
            }
          `,
          variables: {
            orderNumber,
            customerId: input.customerId,
            shopId: input.shopId,
            totalPages,
            totalCopies,
            subtotal: input.subtotal,
            totalAmount: input.totalAmount,
            customerNotes: `[${input.service.name}] ${input.customerNotes || ''}`,
          },
        });
        createdOrder = fallbackRes.body?.data?.insert_orders_one || null;
      }
    } catch (orderErr: any) {
      console.error('Order creation network error:', orderErr);
      return { order: null, error: orderErr?.message || 'Failed to place order' };
    }

    if (!createdOrder) {
      return { order: null, error: 'Could not create order row' };
    }

    const orderId = createdOrder.id;

    // 3. Insert order_items
    try {
      await nhost.graphql.request({
        query: `
          mutation InsertOrderItem($orderId: uuid!, $serviceId: uuid, $serviceName: String!, $quantity: Int!, $unitPrice: numeric!, $totalPrice: numeric!, $specs: jsonb!) {
            insert_order_items_one(
              object: {
                order_id: $orderId
                service_id: $serviceId
                service_name: $serviceName
                quantity: $quantity
                unit_price: $unitPrice
                total_price: $totalPrice
                specifications: $specs
              }
            ) {
              id
            }
          }
        `,
        variables: {
          orderId,
          serviceId: input.service.id,
          serviceName: input.service.name,
          quantity: input.formValues.quantity || totalCopies,
          unitPrice: input.subtotal / Math.max(1, input.formValues.quantity || totalCopies),
          totalPrice: input.subtotal,
          specs: input.formValues,
        },
      });
    } catch {
      // Non-fatal if order_items table is optional
    }

    // 4. Insert normalized order_specifications
    try {
      const specObjects = Object.entries(input.formValues).map(([key, val]) => ({
        order_id: orderId,
        field_key: key,
        field_label: key.replace(/_/g, ' ').toUpperCase(),
        field_value: typeof val === 'object' ? JSON.stringify(val) : String(val),
        price_impact: 0,
      }));

      if (specObjects.length > 0) {
        await nhost.graphql.request({
          query: `
            mutation InsertOrderSpecifications($objects: [order_specifications_insert_input!]!) {
              insert_order_specifications(objects: $objects) {
                affected_rows
              }
            }
          `,
          variables: { objects: specObjects },
        });
      }
    } catch {
      // Non-fatal
    }

    // 5. Connect uploaded files to order_files and documents/order_documents
    for (const fileRec of uploadedFileRecords) {
      try {
        await nhost.graphql.request({
          query: `
            mutation InsertOrderFile($orderId: uuid!, $storageFileId: uuid, $fileName: String!, $fileSize: bigint!, $mimeType: String!, $storagePath: String!, $pageCount: Int!) {
              insert_order_files_one(
                object: {
                  order_id: $orderId
                  storage_file_id: $storageFileId
                  file_name: $fileName
                  file_size: $fileSize
                  mime_type: $mimeType
                  storage_path: $storagePath
                  page_count: $pageCount
                  purpose: "customer_upload"
                }
              ) {
                id
              }
            }
          `,
          variables: {
            orderId,
            storageFileId: fileRec.storage_file_id,
            fileName: fileRec.file_name,
            fileSize: fileRec.file_size,
            mimeType: fileRec.mime_type,
            storagePath: fileRec.storage_path,
            pageCount: fileRec.page_count,
          },
        });
      } catch {
        // Fallback: insert into legacy documents & order_documents
        try {
          const docRes = await nhost.graphql.request<{ insert_documents_one: { id: string } }>({
            query: `
              mutation InsertLegacyDoc($customerId: uuid!, $storageFileId: uuid, $fileName: String!, $fileSize: bigint!, $mimeType: String!, $storagePath: String!, $pageCount: Int!) {
                insert_documents_one(
                  object: {
                    customer_id: $customerId
                    storage_file_id: $storageFileId
                    file_name: $fileName
                    file_size: $fileSize
                    mime_type: $mimeType
                    storage_path: $storagePath
                    page_count: $pageCount
                  }
                ) {
                  id
                }
              }
            `,
            variables: {
              customerId: input.customerId,
              storageFileId: fileRec.storage_file_id,
              fileName: fileRec.file_name,
              fileSize: fileRec.file_size,
              mimeType: fileRec.mime_type,
              storagePath: fileRec.storage_path,
              pageCount: fileRec.page_count,
            },
          });

          if (docRes.body?.data?.insert_documents_one?.id) {
            await nhost.graphql.request({
              query: `
                mutation LinkLegacyOrderDoc($orderId: uuid!, $docId: uuid!, $copies: Int!) {
                  insert_order_documents_one(
                    object: {
                      order_id: $orderId
                      document_id: $docId
                      copies: $copies
                      color_mode: "Color"
                      paper_size: "A4"
                      sides: "Single"
                    }
                  ) {
                    id
                  }
                }
              `,
              variables: {
                orderId,
                docId: docRes.body.data.insert_documents_one.id,
                copies: totalCopies,
              },
            });
          }
        } catch {
          // Ignore
        }
      }
    }

    // 6. Notify Shop
    try {
      await nhost.graphql.request({
        query: `
          mutation NotifyShopOnNewOrder($title: String!, $message: String!, $type: String!) {
            insert_notifications_one(
              object: {
                title: $title
                message: $message
                notification_type: $type
              }
            ) {
              id
            }
          }
        `,
        variables: {
          title: `New Order ${orderNumber}: ${input.service.name}`,
          message: `Customer placed order for ${input.service.name} (Total ₹${input.totalAmount}). Tap to review & accept.`,
          type: 'new_order',
        },
      });
    } catch {
      // Non-fatal
    }

    return { order: createdOrder };
  } catch (err: any) {
    return { order: null, error: err?.message || 'Error submitting order' };
  }
}

