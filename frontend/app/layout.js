import "./globals.css";
import "./fernly.css";
import AuthProvider from "@/components/AuthProvider";
import Shell from "@/components/Shell";

const TITLE = "NuroCare — AI healthcare navigation & cost transparency";
const DESC = "Find the right doctor, compare hospitals and know the likely cost before you go. Indicative estimates, not medical advice.";
export const metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"), // set NEXT_PUBLIC_SITE_URL to the real domain so share previews use absolute links
  title: TITLE,
  description: DESC,
  applicationName: "NuroCare",
  // favicon: app/icon.svg and app/apple-icon.js; share image: app/opengraph-image.js and app/twitter-image.js (Next adds the tags)
  openGraph: { title: TITLE, description: DESC, siteName: "NuroCare", type: "website", locale: "en_IN" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESC },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body suppressHydrationWarning>
        <AuthProvider>
          <Shell>{children}</Shell>
          <footer className="foot">
            NuroCare is a navigation aid. Cost figures are <b>indicative</b> and built on synthetic demo data. It does not diagnose or replace a doctor. Emergency? Call <b>108</b> / <b>112</b>.
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
