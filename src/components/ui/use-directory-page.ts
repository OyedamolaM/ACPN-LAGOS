"use client";
import { useEffect, useState } from "react";

export function useDirectoryPage<T>(fetchPage: () => Promise<{rows: T[]; hasMore: boolean}>, errorMessage: string, refreshKey = 0) {
  const [result, setResult] = useState<{request: typeof fetchPage; refreshKey: number; rows: T[]; hasMore: boolean; error: string} | null>(null);
  useEffect(() => {
    let stale = false;
    const timer = window.setTimeout(async () => {
      try {
        const page = await fetchPage();
        if (!stale) setResult({request: fetchPage, refreshKey, ...page, error: ""});
      } catch {
        if (!stale) setResult({request: fetchPage, refreshKey, rows: [], hasMore: false, error: errorMessage});
      }
    }, 300);
    return () => { stale = true; window.clearTimeout(timer); };
  }, [fetchPage, errorMessage, refreshKey]);
  const busy = result?.request !== fetchPage || result?.refreshKey !== refreshKey;
  return {rows: busy ? [] : result.rows, hasMore: !busy && result.hasMore, error: busy ? "" : result.error, busy};
}
