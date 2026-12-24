import { useEffect } from 'react';

const SUFFIX = 'New National PU College';

/**
 * Title and meta description for the public college site. The portal screens
 * keep using `usePageTitle` with the app's "NNPU Academy" suffix.
 */
export const usePageMeta = (title: string, description?: string): void => {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = title ? `${title} · ${SUFFIX}` : SUFFIX;

    const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const previousDescription = meta?.getAttribute('content') ?? null;
    if (description && meta) meta.setAttribute('content', description);

    return () => {
      document.title = previousTitle;
      if (meta && previousDescription !== null) {
        meta.setAttribute('content', previousDescription);
      }
    };
  }, [title, description]);
};
