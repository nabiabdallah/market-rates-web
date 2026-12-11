import type { ReactNode, Ref } from 'react';

/** The one h1 of a page. With a `ref` it can receive focus from code (after navigation or a retry). */
export function PageTitle({ children, ref }: { children: ReactNode; ref?: Ref<HTMLHeadingElement> }) {
  return (
    <h1
      ref={ref}
      tabIndex={ref ? -1 : undefined}
      className="text-2xl font-semibold text-slate-900 focus:outline-none"
    >
      {children}
    </h1>
  );
}
