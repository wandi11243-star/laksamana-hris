import { cloneElement, isValidElement, type HTMLAttributes, type ReactElement, type ReactNode } from 'react';
import { cn } from './utils';

// Minimal `asChild`: render the single child element with these props
// merged in (child props win, classes join). Lets <Card asChild> style a
// <section>/<li>/<p> and <Button asChild> style a router link without
// a wrapper element. The React Aria base has no Slot of its own.
export function Sisip({ children, className, ...props }: HTMLAttributes<HTMLElement> & { children?: ReactNode }) {
  if (!isValidElement(children)) return null;
  const anak = children as ReactElement<HTMLAttributes<HTMLElement>>;
  return cloneElement(anak, {
    ...props,
    ...anak.props,
    className: cn(className, anak.props.className),
  });
}
