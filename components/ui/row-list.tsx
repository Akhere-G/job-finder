import { Children, isValidElement, type ReactNode } from "react";
import { cn } from "cn";

type RowListProps = {
  label?: string;
  ordered?: boolean;
  className?: string;
  children: ReactNode;
};

function RowList({
  label,
  ordered = false,
  className,
  children,
}: RowListProps) {
  const List = ordered ? "ol" : "ul";

  return (
    <List
      role="list"
      aria-label={label}
      data-slot="row-list"
      className={cn("min-w-0 divide-y divide-divider-soft", className)}
    >
      {Children.toArray(children).map((child, index) => (
        <li key={isValidElement(child) ? child.key : index} className="min-w-0">
          {child}
        </li>
      ))}
    </List>
  );
}

export { RowList };
