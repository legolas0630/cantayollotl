import { Platform } from 'react-native';
import Purchases, {
  type CustomerInfo,
  type PurchasesPackage,
} from 'react-native-purchases';

export const PRO_ENTITLEMENT_ID = 'pro';

let purchasesConfigured = false;

export function configurePurchases(appUserId?: string): boolean {
  if (purchasesConfigured) return true;

  const apiKey =
    Platform.OS === 'ios'
      ? process.env.EXPO_PUBLIC_RC_IOS_API_KEY
      : process.env.EXPO_PUBLIC_RC_ANDROID_API_KEY;

  if (!apiKey) return false;

  try {
    Purchases.configure({
      apiKey,
      appUserID: appUserId,
    });
    purchasesConfigured = true;
    return true;
  } catch {
    return false;
  }
}

export function hasProEntitlement(customerInfo: CustomerInfo): boolean {
  const entitlement = customerInfo.entitlements.active[PRO_ENTITLEMENT_ID];
  return Boolean(entitlement && entitlement.isActive);
}

export async function getProOfferingPackage(): Promise<PurchasesPackage | null> {
  try {
    configurePurchases();
    const offerings = await Purchases.getOfferings();
    const current = offerings.current;
    if (!current || current.availablePackages.length === 0) {
      return null;
    }
    return current.monthly ?? current.annual ?? current.availablePackages[0] ?? null;
  } catch {
    return null;
  }
}

export async function purchaseProPackage(
  pkg: PurchasesPackage
): Promise<{ isPro: boolean; cancelled: boolean }> {
  try {
    const { customerInfo } = await Purchases.purchasePackage(pkg);
    return { isPro: hasProEntitlement(customerInfo), cancelled: false };
  } catch (err: unknown) {
    const userCancelled =
      typeof err === 'object' &&
      err !== null &&
      'userCancelled' in err &&
      Boolean((err as { userCancelled?: unknown }).userCancelled);
    if (userCancelled) {
      return { isPro: false, cancelled: true };
    }
    throw err;
  }
}

export async function restorePurchases(): Promise<{ isPro: boolean }> {
  configurePurchases();
  const customerInfo = await Purchases.restorePurchases();
  return { isPro: hasProEntitlement(customerInfo) };
}

export async function getCustomerInfo(): Promise<CustomerInfo | null> {
  try {
    configurePurchases();
    return await Purchases.getCustomerInfo();
  } catch {
    return null;
  }
}
