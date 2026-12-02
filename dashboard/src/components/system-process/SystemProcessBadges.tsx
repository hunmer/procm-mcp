import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AppWindowIcon, GlobeIcon } from "lucide-react";
import { systemProcessIconUrl } from "@/lib/api";
import { cn } from "@/registry/default/lib/utils";

// Remember executable paths whose icon endpoint returned 404/failed so
// re-renders, pagination, and live-refresh ticks don't re-request them.
const failedIconPaths = new Set<string>();

// Executable icon for a system process row/panel. Loads lazily from the
// backend PNG endpoint and falls back cleanly to a muted generic icon when
// no path is available or extraction fails.
export function ProcessIcon({
  exe,
  className,
}: {
  exe: string | null;
  className?: string;
}) {
  const [failedExe, setFailedExe] = useState<string | null>(null);
  const canLoad =
    Boolean(exe) && failedExe !== exe && !failedIconPaths.has(exe!);

  if (!canLoad || !exe) {
    return (
      <AppWindowIcon
        aria-hidden="true"
        className={cn(
          "text-muted-foreground/60 size-4 shrink-0",
          className,
        )}
      />
    );
  }

  return (
    <img
      src={systemProcessIconUrl(exe)}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => {
        failedIconPaths.add(exe);
        setFailedExe(exe);
      }}
      className={cn("size-4 shrink-0 object-contain", className)}
    />
  );
}

// A ×N badge marking a merged row — several processes sharing the same name
// and parent collapsed into one. Purely informational; the member list lives
// in the info panel/dialog.
export function CountBadge({ count }: { count: number }) {
  const { t } = useTranslation();
  return (
    <span
      className="text-muted-foreground inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] leading-none"
      title={t("system.groupBadgeTitle", { count })}
    >
      ×{count}
    </span>
  );
}

// A listening-port badge shown in the ports column. Clicking opens
// http://localhost:<port> in a new tab; stopPropagation keeps the row's
// context-menu trigger from also firing.
export function PortBadge({ port }: { port: number }) {
  const { t } = useTranslation();
  return (
    <a
      href={`http://localhost:${port}`}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="hover:bg-accent inline-flex shrink-0 items-center gap-0.5 rounded-md border px-1.5 py-0.5 font-mono text-[10px] leading-none"
      title={t("system.portBadgeTitle", { port })}
    >
      <GlobeIcon className="size-2.5" />
      {port}
    </a>
  );
}
