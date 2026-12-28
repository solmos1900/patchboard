"use client";

import { ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = {
  onCollapseAll: () => void;
  onExpandAll: () => void;
  disabled?: boolean;
};

export function CollapseControls({
  onCollapseAll,
  onExpandAll,
  disabled,
}: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={onCollapseAll}
        disabled={disabled}
      >
        <ChevronsDownUp className="size-4" />
        Collapse all
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={onExpandAll}
        disabled={disabled}
      >
        <ChevronsUpDown className="size-4" />
        Expand all
      </Button>
    </div>
  );
}
