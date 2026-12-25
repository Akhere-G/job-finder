import { Children, type ReactNode } from "react";
import { cn } from "cn";

type RowListProps = {
  label?: string;
  className?: string;
  children: ReactNode;
};

function RowList({ label, className, children }: RowListProps) {
  return (
    <ul
      aria-label={label}
      data-slot="row-list"
      className={cn("min-w-0 divide-y divide-divider-soft", className)}
    >
      {Children.toArray(children).map((child, index) => (
        <li key={index} className="min-w-0">
          {child}
        </li>
      ))}
    </ul>
  );
}

export { RowList };
