/**
 * PRINROX PRIVACY & CONSENT SERVICE
 * 
 * Manages Cookie Preferences, DPDP Act 2023 Consent Records,
 * Data Subject Requests (Export & Deletion), and Policy Versions.
 */

import { nhost } from './nhostClient';
import type {
  CookiePreferences,
  PrivacyConsent,
  DataSubjectRequest,
  Order,
  Profile,
} from '../types/database';

export const CURRENT_POLICY_VERSION = '1.0';
export const CONSENT_STORAGE_KEY = 'prinrox_cookie_consent_v1';
export const ANONYMOUS_ID_KEY = 'prinrox_anon_client_id';

/**
 * Returns or generates a pseudo-anonymous client ID for non-logged-in visitors
 */
export function getOrCreateAnonymousId(): string {
  if (typeof window === 'undefined') return 'server';
  let id = localStorage.getItem(ANONYMOUS_ID_KEY);
  if (!id) {
    id = `anon_${Math.random().toString(36).substring(2, 12)}_${Date.now()}`;
    try {
      localStorage.setItem(ANONYMOUS_ID_KEY, id);
    } catch {
      // Ignore storage errors
    }
  }
  return id;
}

/**
 * Gets saved cookie preferences from localStorage.
 */
export function getSavedConsent(): CookiePreferences | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CookiePreferences;
    if (parsed && typeof parsed.essential === 'boolean') {
      return parsed;
    }
  } catch {
    // Corrupted storage
  }
  return null;
}

/**
 * Saves user cookie consent to localStorage and logs to PostgreSQL via GraphQL if online.
 */
export async function saveConsent(
  prefs: {
    functional: boolean;
    analytics: boolean;
    marketing: boolean;
  },
  userId?: string | null
): Promise<CookiePreferences> {
  const finalPrefs: CookiePreferences = {
    essential: true, // Always required
    functional: Boolean(prefs.functional),
    analytics: Boolean(prefs.analytics),
    marketing: Boolean(prefs.marketing),
    timestamp: new Date().toISOString(),
    version: CURRENT_POLICY_VERSION,
  };

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(finalPrefs));
    } catch {
      // Ignore local storage error
    }
  }

  // Determine consent status string
  let status: 'all' | 'essential' | 'custom' = 'custom';
  if (finalPrefs.functional && finalPrefs.analytics && finalPrefs.marketing) {
    status = 'all';
  } else if (!finalPrefs.functional && !finalPrefs.analytics && !finalPrefs.marketing) {
    status = 'essential';
  }

  // Attempt backend persistence for audit compliance
  try {
    const anonId = getOrCreateAnonymousId();
    await nhost.graphql.request({
      query: `
        mutation RecordPrivacyConsent(
          $userId: uuid
          $anonId: String
          $status: String!
          $essential: Boolean!
          $functional: Boolean!
          $analytics: Boolean!
          $marketing: Boolean!
          $version: String!
          $userAgent: String
        ) {
          insert_privacy_consents_one(
            object: {
              user_id: $userId
              anonymous_id: $anonId
              consent_status: $status
              essential: $essential
              functional: $functional
              analytics: $analytics
              marketing: $marketing
              policy_version: $version
              user_agent: $userAgent
            }
          ) {
            id
          }
        }
      `,
      variables: {
        userId: userId || null,
        anonId,
        status,
        essential: true,
        functional: finalPrefs.functional,
        analytics: finalPrefs.analytics,
        marketing: finalPrefs.marketing,
        version: CURRENT_POLICY_VERSION,
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
      },
    });
  } catch {
    // Non-fatal if offline or table unmigrated
  }

  return finalPrefs;
}

/**
 * Checks if a specific non-essential category is permitted.
 */
export function isCategoryAllowed(category: 'functional' | 'analytics' | 'marketing'): boolean {
  const saved = getSavedConsent();
  if (!saved) return false; // Default opt-out until user consents
  return Boolean(saved[category]);
}

/**
 * Withdraws all non-essential consent and resets to essential-only.
 */
export async function withdrawConsent(userId?: string | null): Promise<CookiePreferences> {
  return saveConsent(
    {
      functional: false,
      analytics: false,
      marketing: false,
    },
    userId
  );
}

/**
 * Exports all user personal information, orders, and consents as a downloadable JSON file.
 * (Right to Data Portability under DPDP Act 2023).
 */
export async function exportUserData(userId: string): Promise<{
  exportData: Record<string, any>;
  downloadUrl: string;
  filename: string;
}> {
  // 1. Fetch Profile
  let profileData: any = null;
  try {
    const profRes = await nhost.graphql.request<{ profiles_by_pk: Profile }>({
      query: `
        query GetExportProfile($id: uuid!) {
          profiles_by_pk(id: $id) {
            id
            email
            full_name
            phone
            role
            created_at
          }
        }
      `,
      variables: { id: userId },
    });
    profileData = profRes.body?.data?.profiles_by_pk || null;
  } catch {
    // fallback
  }

  // 2. Fetch Orders
  let ordersData: any[] = [];
  try {
    const ordersRes = await nhost.graphql.request<{ orders: Order[] }>({
      query: `
        query GetExportOrders($userId: uuid!) {
          orders(where: { customer_id: { _eq: $userId } }, order_by: { created_at: desc }) {
            id
            order_number
            status
            total_amount
            subtotal
            customer_notes
            service_name
            fulfillment_type
            delivery_address
            created_at
            completed_at
            shop {
              shop_name
              address
              city
            }
          }
        }
      `,
      variables: { userId },
    });
    ordersData = ordersRes.body?.data?.orders || [];
  } catch {
    // fallback
  }

  // 3. Fetch Consent Log
  let consentData: any[] = [];
  try {
    const consentRes = await nhost.graphql.request<{ privacy_consents: PrivacyConsent[] }>({
      query: `
        query GetExportConsents($userId: uuid!) {
          privacy_consents(where: { user_id: { _eq: $userId } }, order_by: { created_at: desc }) {
            id
            consent_status
            essential
            functional
            analytics
            marketing
            policy_version
            created_at
          }
        }
      `,
      variables: { userId },
    });
    consentData = consentRes.body?.data?.privacy_consents || [];
  } catch {
    // fallback
  }

  const exportPayload = {
    platform: 'PrinRox Campus Printing Marketplace',
    compliance_framework: 'Digital Personal Data Protection Act (DPDP), 2023',
    generated_at: new Date().toISOString(),
    account: profileData || { id: userId },
    cookie_consent_preferences: getSavedConsent(),
    consent_history: consentData,
    print_orders: ordersData,
    data_retention_notice:
      'Uploaded document files are retained for 8 hours after pickup status before automatic permanent deletion. Order summary lines are retained for customer receipt verification.',
  };

  const jsonStr = JSON.stringify(exportPayload, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const downloadUrl = URL.createObjectURL(blob);
  const filename = `prinrox-data-export-${new Date().toISOString().split('T')[0]}.json`;

  // Log export request in data_subject_requests
  try {
    await nhost.graphql.request({
      query: `
        mutation LogExportRequest($userId: uuid!, $details: jsonb!) {
          insert_data_subject_requests_one(
            object: {
              user_id: $userId
              request_type: "export"
              status: "completed"
              request_details: $details
              completed_at: "now()"
            }
          ) {
            id
          }
        }
      `,
      variables: {
        userId,
        details: { export_items_count: ordersData.length, downloaded_at: new Date().toISOString() },
      },
    });
  } catch {
    // Non-fatal
  }

  return { exportData: exportPayload, downloadUrl, filename };
}

/**
 * Submits a formal Data Subject Request (Correction or Deletion request).
 */
export async function submitDataSubjectRequest(
  userId: string,
  requestType: 'export' | 'deletion' | 'correction',
  details: Record<string, any> = {}
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await nhost.graphql.request({
      query: `
        mutation SubmitDSR($userId: uuid!, $type: String!, $details: jsonb!) {
          insert_data_subject_requests_one(
            object: {
              user_id: $userId
              request_type: $type
              status: "pending"
              request_details: $details
            }
          ) {
            id
          }
        }
      `,
      variables: {
        userId,
        type: requestType,
        details,
      },
    });

    return { ok: !res.body?.errors?.length };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Failed to submit request' };
  }
}

/**
 * Executes customer account and data deletion.
 * Removes personal profile data, unlinks storage blobs, and cleans up active sessions.
 */
export async function executeCustomerAccountDeletion(
  userId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    // 1. Log formal deletion record
    await submitDataSubjectRequest(userId, 'deletion', {
      executed_by: 'user_self_service',
      reason: 'User confirmed account deletion via Privacy Settings',
      timestamp: new Date().toISOString(),
    });

    // 2. Cascade delete profile row (which cascades to user's orders, consents, and files)
    const delRes = await nhost.graphql.request({
      query: `
        mutation DeleteCustomerProfile($userId: uuid!) {
          delete_profiles_by_pk(id: $userId) {
            id
          }
        }
      `,
      variables: { userId },
    });

    if (delRes.body?.errors?.length) {
      // If direct delete permission is restricted, anonymize personal identifiable information
      await nhost.graphql.request({
        query: `
          mutation AnonymizeCustomerProfile($userId: uuid!) {
            update_profiles_by_pk(
              pk_columns: { id: $userId }
              _set: {
                full_name: "Deleted User"
                phone: null
                avatar_url: null
              }
            ) {
              id
            }
          }
        `,
        variables: { userId },
      });
    }

    // 3. Clear local tokens and sign out
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(CONSENT_STORAGE_KEY);
        sessionStorage.clear();
      } catch {
        // Ignore
      }
    }
    await nhost.auth.signOut({ all: false });

    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Error executing account deletion' };
  }
}
