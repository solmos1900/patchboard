import type { Metadata, Viewport } from "next";
import { DM_Sans, IBM_Plex_Mono } from "next/font/google";
import { DARK_BACKGROUND, THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const dmSans = DM_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: "--font-geist-mono",
  weight: ["400", "500"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Patchboard",
  appleWebApp: {
    capable: true,
    title: "Patchboard",
    statusBarStyle: "black",
  },
  description:
    "Jot notes, have Claude plan and build them, and review what is waiting on you.",
};

// Lets the bottom bars sit clear of the iPhone home indicator.
export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: DARK_BACKGROUND,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${dmSans.variable} ${ibmPlexMono.variable} dark h-full antialiased`}
      // The script below may remove `dark` before React starts.
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="app-shell min-h-full flex flex-col">{children}</body>
    </html>
  );
}
