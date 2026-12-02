import { useTranslation } from "react-i18next";
import { EllipsisIcon, TrashIcon } from "lucide-react";
import { Button } from "@/registry/default/ui/button";
import {
  Menu,
  MenuItem,
  MenuPopup,
  MenuTrigger,
} from "@/registry/default/ui/menu";

interface GroupMoreMenuProps {
  onDeleteAll: () => void;
}

export function GroupMoreMenu({ onDeleteAll }: GroupMoreMenuProps) {
  const { t } = useTranslation();

  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            size="icon-sm"
            variant="ghost"
            className="text-muted-foreground"
          />
        }
        aria-label={t("processes.groupMoreActions")}
        title={t("processes.groupMoreActions")}
      >
        <EllipsisIcon />
      </MenuTrigger>
      <MenuPopup>
        <MenuItem variant="destructive" onClick={onDeleteAll}>
          <TrashIcon aria-hidden="true" />
          {t("processes.deleteAllInGroup")}
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
}
