import { FileText, Hammer, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { GreenlightMode } from "@/lib/greenlight";
import { startLabel, startModes } from "@/lib/note-status";
import type { NoteType } from "@/lib/notes";

const ICON = { build: Hammer, plan: FileText, explore: Lightbulb };

/** How to begin a note: the usual way in teal, any others in gray. */
export function StartButtons({
  type,
  busy,
  onStart,
}: {
  type: NoteType | null;
  busy: boolean;
  onStart: (mode: GreenlightMode) => void;
}) {
  return (
    <div className="grid gap-2">
      {startModes(type).map((mode, i) => {
        const Icon = ICON[mode];
        return (
          <Button
            key={mode}
            size="touch"
            variant={i === 0 ? "default" : "outline"}
            disabled={busy}
            onClick={() => onStart(mode)}
          >
            <Icon />
            {startLabel(mode, type)}
          </Button>
        );
      })}
    </div>
  );
}
