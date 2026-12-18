import { createContext, use } from 'react';

/**
 * Whether an area layout is rendering inside the app shell. The shell owns the primary navigation
 * in that case; rendered on its own, an area layout keeps its own navigation.
 */
export const AppShellContext = createContext(false);

export function useInAppShell(): boolean {
    return use(AppShellContext);
}
