import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ExchangeRateService,
  type RateCacheStorage,
} from "./exchangeRateService";

const CACHE_KEY = "everyday_tools_exchange_rates_v1";

const storage: RateCacheStorage = {
  get: () => AsyncStorage.getItem(CACHE_KEY),
  set: (value) => AsyncStorage.setItem(CACHE_KEY, value),
  clear: () => AsyncStorage.removeItem(CACHE_KEY),
};

export const exchangeRateService = new ExchangeRateService(storage);

