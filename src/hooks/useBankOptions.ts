import { useEffect, useState } from 'react';
import { getBanks, getConfig } from '../lib/api';
import { FALLBACK_BANKS, type BankOption } from '../lib/banks';

export function useBankOptions(): BankOption[] {
  const [banks, setBanks] = useState<BankOption[]>(FALLBACK_BANKS);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const config = await getConfig();
        if (!active || !config.paystackConfigured) return;
        const result = await getBanks();
        if (active && result.banks.length > 0) setBanks(result.banks);
      } catch {
        // Keep the fallback list when Paystack is not connected or unreachable.
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return banks;
}
