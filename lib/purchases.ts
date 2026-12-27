import Purchases, { CustomerInfo } from 'react-native-purchases';

export const PRO_ENTITLEMENT_ID = 'pro';

export function hasProEntitlement(customerInfo: CustomerInfo): boolean {
  const entitlement = customerInfo.entitlements.active[PRO_ENTITLEMENT_ID];
  return Boolean(entitlement && entitlement.isActive);
}

export async function restorePurchases(): Promise<{ isPro: boolean }> {
  const customerInfo = await Purchases.restorePurchases();
  return { isPro: hasProEntitlement(customerInfo) };
}

export async function getCustomerInfo(): Promise<CustomerInfo | null> {
  try {
    return await Purchases.getCustomerInfo();
  } catch {
    return null;
  }
}
