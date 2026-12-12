import {
  loadCurrencyPreferences,
  saveCurrencyPreferences,
} from "@/services/everyday-tools/currency/currencyStore";
import { exchangeRateService } from "@/services/everyday-tools/currency/exchangeRateClient";
import type { CurrencyPreferences } from "@/services/everyday-tools/currency/types";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

export function useCurrencyRates() {
  const { t } = useTranslation();
  const [preferences, setPreferences] = useState<CurrencyPreferences | null>(
    null,
  );
  const [cache, setCache] =
    useState<Awaited<ReturnType<typeof exchangeRateService.readCache>>>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const refreshRates = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const next = await exchangeRateService.refresh();
      setCache(next);
    } catch (cause) {
      console.error("Could not refresh exchange rates:", cause);
      setError(t("everydayTools.currency.refreshFailed"));
    } finally {
      setBusy(false);
    }
  }, [t]);

  useEffect(() => {
    let active = true;
    void exchangeRateService
      .readCache()
      .then((nextCache) => {
        if (!active) return;
        setCache(nextCache);
        if (exchangeRateService.isStale(nextCache)) void refreshRates();
      })
      .catch((cause) => {
        console.error("Could not load currency converter:", cause);
        if (active) setError(t("everydayTools.currency.refreshFailed"));
      });
    return () => {
      active = false;
    };
  }, [refreshRates, t]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadCurrencyPreferences()
        .then((nextPreferences) => {
          if (active) setPreferences(nextPreferences);
        })
        .catch((cause) => {
          console.error("Could not reload currency preferences:", cause);
          if (active) setError(t("everydayTools.currency.refreshFailed"));
        });
      return () => {
        active = false;
      };
    }, [t]),
  );

  const persist = (next: CurrencyPreferences) => {
    setPreferences(next);
    void saveCurrencyPreferences(next).catch((cause) => {
      console.error("Could not save currency preferences:", cause);
      setError(t("everydayTools.currency.refreshFailed"));
    });
  };
  return { preferences, cache, busy, error, setError, refreshRates, persist };
}
