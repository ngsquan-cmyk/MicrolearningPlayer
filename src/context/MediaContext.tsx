import { createContext, useContext } from 'react';
import { resolveRelativeAsset } from '../utils/lessonLoader';

const MediaResolverContext = createContext<Record<string, string>>({});

export const MediaResolverProvider = MediaResolverContext.Provider;

export function useResolvedMediaUrl(path?: string): string | undefined {
  const assetUrls = useContext(MediaResolverContext);
  if (!path) return undefined;
  if (assetUrls[path]) return assetUrls[path];
  return resolveRelativeAsset(path);
}
