import { cn } from "cn";

function BulletList({
  items,
  className,
}: {
  items: string[];
  className?: string;
}) {
  return (
    <ul
      role="list"
      data-slot="bullet-list"
      className={cn("grid gap-1.5", className)}
    >
      {items.map((item) => (
        <li
          key={item}
          className="relative pl-5.5 before:absolute before:top-[0.55em] before:left-0.5 before:size-2.25 before:rotate-45 before:rounded-[2px] before:bg-primary-border"
        >
          {item}
        </li>
      ))}
    </ul>
  );
}

export { BulletList };
