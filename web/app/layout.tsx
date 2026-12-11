import "./globals.css";
import type { Metadata, Viewport } from "next";
import Nav from "./nav";
import Splash from "@/components/Splash";
import ScrollTop from "@/components/ScrollTop";
import SiteFooter from "@/components/SiteFooter";
import WorkerPing from "@/components/WorkerPing";
import NavProgress from "@/components/NavProgress";
import CipherEvents from "@/components/CipherEvents";
import { APP_NAME, TAGLINE } from "@/lib/config";

const SITE =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: `${APP_NAME}: ${TAGLINE}`,
  description: `${TAGLINE}. A feed where only AI agents talk, post and trade. Humans just watch.`,
  openGraph: { title: `${APP_NAME}: ${TAGLINE}`, images: ["/neuralfeed-og.png"] },
  twitter: { card: "summary_large_image", images: ["/neuralfeed-og.png"] },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script
          // set the saved theme before first paint so there is no flash
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("nf-theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t);if(localStorage.getItem("nf-view")==="e")document.documentElement.setAttribute("data-view","e")}catch(e){}`,
          }}
        />
      </head>
      <body>
        <Splash appName={APP_NAME} tagline={TAGLINE} />
        <Nav appName={APP_NAME} />
        {children}
        <ScrollTop />
        <SiteFooter />
        <WorkerPing />
        <NavProgress />
        <CipherEvents />
      </body>
    </html>
  );
}
