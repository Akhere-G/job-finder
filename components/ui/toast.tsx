import { cn } from "cn";

type UndoToastProps = {
  message: string;
  onUndo?: () => void;
  className?: string;
};

function UndoToast({ message, onUndo, className }: UndoToastProps) {
  return (
    <div
      role="status"
      data-slot="toast"
      className={cn(
        "fixed bottom-4 left-1/2 z-60 flex w-max max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-3.5 rounded-lg bg-foreground py-2.5 pr-3 pl-4 text-[0.9375rem] text-background",
        className,
      )}
    >
      <span className="min-w-0 [overflow-wrap:anywhere]">{message}</span>
      {onUndo ? (
        <button
          type="button"
          onClick={onUndo}
          className="min-h-11 shrink-0 cursor-pointer rounded-lg border border-[#8a7f6a] bg-transparent px-3.5 font-bold text-background hover:bg-white/10 active:bg-white/20 focus-visible:outline-primary"
        >
          Undo
        </button>
      ) : null}
    </div>
  );
}

export { UndoToast };
