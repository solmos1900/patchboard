"use client";

import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { THEME_KEY } from "@/lib/theme";

export function ThemeToggle() {
  function toggle() {
    const dark = document.documentElement.classList.toggle("dark");
    try {
      if (dark) localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, "light");
    } catch {}
  }

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={toggle}
      aria-label="Switch between dark and light"
      className="max-sm:size-11 max-sm:px-0"
    >
      <Sun className="hidden size-4 dark:block" />
      <Moon className="size-4 dark:hidden" />
    </Button>
  );
}
