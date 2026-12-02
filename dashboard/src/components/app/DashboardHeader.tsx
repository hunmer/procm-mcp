import { useTranslation } from "react-i18next";
import {
  ActivityIcon,
  DoorOpenIcon,
  HistoryIcon,
  ListIcon,
  TrashIcon,
} from "lucide-react";
import { Badge } from "@/registry/default/ui/badge";
import { Button } from "@/registry/default/ui/button";
import {
  Tabs,
  TabsIndicator,
  TabsList,
  TabsTab,
} from "@/registry/default/ui/tabs";
import type { ProcessView } from "@/lib/types";
import { SettingsDialog } from "../SettingsDialog";
import { TAB_ROUTES, type DashboardTab } from "./dashboardRoutes";

interface DashboardHeaderProps {
  activeTab: DashboardTab;
  processes: ProcessView[];
  roomCount: number;
  runningCount: number;
  onTabChange: (tab: DashboardTab) => void;
  onClearAll: () => void;
  onClearLogs: () => void;
  onToast: (message: string, isError?: boolean) => void;
}

export function DashboardHeader({
  activeTab,
  processes,
  roomCount,
  runningCount,
  onTabChange,
  onClearAll,
  onClearLogs,
  onToast,
}: DashboardHeaderProps) {
  const { t } = useTranslation();
  const processCount = processes.length;

  return (
    <div className="flex shrink-0 items-center justify-between gap-2 overflow-x-auto border-b px-4 py-2.5">
      <Tabs
        className="shrink-0"
        value={activeTab}
        onValueChange={(value) => {
          const tab = value in TAB_ROUTES ? (value as DashboardTab) : "processes";
          if (tab !== activeTab) onTabChange(tab);
        }}
      >
        <TabsList className="relative">
          <TabsTab value="processes">
            <ListIcon className="size-3.5" />
            {t("header.tabProcesses")}
            {processCount > 0 && (
              <span className="text-muted-foreground text-xs">({processCount})</span>
            )}
          </TabsTab>
          <TabsTab value="history">
            <HistoryIcon className="size-3.5" />
            {t("header.tabHistory")}
          </TabsTab>
          <TabsTab value="rooms">
            <DoorOpenIcon className="size-3.5" />
            {t("header.tabRooms")}
            {roomCount > 0 && (
              <span className="text-muted-foreground text-xs">({roomCount})</span>
            )}
          </TabsTab>
          <TabsTab value="system">
            <ActivityIcon className="size-3.5" />
            {t("header.tabSystem")}
          </TabsTab>
          <TabsIndicator />
        </TabsList>
      </Tabs>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {activeTab === "processes" && runningCount > 0 && (
          <Badge variant="success" className="gap-1.5">
            <span className="inline-block size-1.5 rounded-full bg-current" />
            {t("header.running", { count: runningCount })}
          </Badge>
        )}
        {activeTab === "processes" && processCount > 0 && (
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t("header.clearAllTitle")}
            title={t("header.clearAllTitle")}
            onClick={onClearAll}
          >
            <TrashIcon />
          </Button>
        )}
        {activeTab === "history" && (
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t("header.clearLogsTitle")}
            title={t("header.clearLogsTitle")}
            onClick={onClearLogs}
          >
            <TrashIcon />
          </Button>
        )}
        <SettingsDialog processes={processes} onToast={onToast} />
      </div>
    </div>
  );
}
