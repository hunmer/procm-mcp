import { useTranslation } from "react-i18next";
import { GlobeIcon, RadioIcon, RefreshCwIcon } from "lucide-react";
import { FilterSearchGroup } from "@/components/FilterGroup";
import { Button } from "@/registry/default/ui/button";
import {
  Select,
  SelectItem,
  SelectItemText,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "@/registry/default/ui/select";
import { INTERVAL_OPTIONS } from "./types";

// Refresh-interval select labels: render "Ns" for each option.
function intervalLabel(ms: number): string {
  return `${ms / 1000}s`;
}

// Filter + refresh bar. Four independent substring filters (name, path, cmd,
// port), icon toggles for HTTP-ports-only and live refresh (with interval),
// plus a manual refresh button.
export function SystemProcessFilterBar({
  nameFilter,
  onNameFilterChange,
  pathFilter,
  onPathFilterChange,
  cmdFilter,
  onCmdFilterChange,
  portFilter,
  onPortFilterChange,
  portsOnly,
  onPortsOnlyChange,
  liveRefresh,
  onLiveRefreshChange,
  intervalMs,
  onIntervalMsChange,
  refreshing,
  onRefresh,
}: {
  nameFilter: string;
  onNameFilterChange: (v: string) => void;
  pathFilter: string;
  onPathFilterChange: (v: string) => void;
  cmdFilter: string;
  onCmdFilterChange: (v: string) => void;
  portFilter: string;
  onPortFilterChange: (v: string) => void;
  portsOnly: boolean;
  onPortsOnlyChange: (v: boolean) => void;
  liveRefresh: boolean;
  onLiveRefreshChange: (v: boolean) => void;
  intervalMs: number;
  onIntervalMsChange: (v: number) => void;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-4 py-2.5">
      <FilterSearchGroup
        value={nameFilter}
        onChange={onNameFilterChange}
        onClear={() => onNameFilterChange("")}
        label={t("system.filterNameLabel")}
        placeholder={t("system.filterName")}
      />
      <FilterSearchGroup
        value={pathFilter}
        onChange={onPathFilterChange}
        onClear={() => onPathFilterChange("")}
        label={t("system.filterPathLabel")}
        placeholder={t("system.filterPath")}
      />
      <FilterSearchGroup
        value={cmdFilter}
        onChange={onCmdFilterChange}
        onClear={() => onCmdFilterChange("")}
        label={t("system.filterCmdLabel")}
        placeholder={t("system.filterCmd")}
      />
      <FilterSearchGroup
        value={portFilter}
        onChange={onPortFilterChange}
        onClear={() => onPortFilterChange("")}
        label={t("system.filterPortLabel")}
        placeholder={t("system.filterPort")}
        inputMode="numeric"
        className="w-[140px] min-w-0 flex-none"
      />

      <div className="ml-auto flex items-center gap-2">
        {/* Ports-only icon toggle: keeps just the processes listening on a TCP port. */}
        <Button
          size="icon-sm"
          variant={portsOnly ? "default" : "outline"}
          aria-pressed={portsOnly}
          aria-label={t("system.portsOnly")}
          title={t("system.portsOnly")}
          onClick={() => onPortsOnlyChange(!portsOnly)}
        >
          <GlobeIcon className="size-3.5" />
        </Button>

        {/* Live refresh icon toggle + interval select (only shown while active). */}
        <div className="flex items-center gap-1.5">
          <Button
            size="icon-sm"
            variant={liveRefresh ? "default" : "outline"}
            aria-pressed={liveRefresh}
            aria-label={t("system.liveRefresh")}
            title={t("system.liveRefresh")}
            onClick={() => onLiveRefreshChange(!liveRefresh)}
          >
            <RadioIcon
              className={liveRefresh ? "size-3.5 animate-pulse" : "size-3.5"}
            />
          </Button>
          {liveRefresh && (
            <Select
              value={String(intervalMs)}
              onValueChange={(v) => onIntervalMsChange(Number(v) || 2000)}
            >
              <SelectTrigger size="sm" className="h-8 w-[68px]">
                <SelectValue>{intervalLabel(intervalMs)}</SelectValue>
              </SelectTrigger>
              <SelectPopup>
                {INTERVAL_OPTIONS.map((ms) => (
                  <SelectItem key={ms} value={String(ms)}>
                    <SelectItemText>{intervalLabel(ms)}</SelectItemText>
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          )}
        </div>

        <Button
          size="icon-sm"
          variant="outline"
          aria-label={t("system.refreshNow")}
          title={t("system.refreshNow")}
          onClick={onRefresh}
        >
          <RefreshCwIcon
            className={refreshing ? "size-3.5 animate-spin" : "size-3.5"}
          />
        </Button>
      </div>
    </div>
  );
}
