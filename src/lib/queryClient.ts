import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        const code = (error as { code?: string })?.code;
        // Do not retry permission/validation errors.
        if (code && /^(42501|22023|P0002|28000|PGRST)/.test(code)) return false;
        return failureCount < 2;
      },
    },
  },
});
