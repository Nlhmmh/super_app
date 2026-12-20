import { useCallback, useEffect, useRef, useState } from "react";
import {
  listMetadataOverrides,
  subscribeMetadataOverrides,
} from "@/services/music/ai-tagging/metadataOverrideStore";
import type { MetadataOverride } from "@/services/music/ai-tagging/musicTaggingTypes";

export const useMetadataOverrides = () => {
  const [overrides, setOverrides] = useState<Map<string, MetadataOverride>>(
    new Map(),
  );
  const [loaded, setLoaded] = useState(false);
  const mountedRef = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const next = await listMetadataOverrides();
      if (mountedRef.current) {
        setOverrides(next);
        setLoaded(true);
      }
      return next;
    } catch (error) {
      console.error("Could not load music metadata overrides:", error);
      if (mountedRef.current) setLoaded(true);
      return null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void refresh();
    const unsubscribe = subscribeMetadataOverrides(() => {
      void refresh();
    });
    return () => {
      mountedRef.current = false;
      unsubscribe();
    };
  }, [refresh]);

  const hasOverride = useCallback(
    (uri: string) => overrides.has(uri),
    [overrides],
  );
  const getOverride = useCallback(
    (uri: string) => overrides.get(uri),
    [overrides],
  );

  return { overrides, loaded, refresh, hasOverride, getOverride };
};
