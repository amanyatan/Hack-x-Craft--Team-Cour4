import "./globals.css";
import "./fernly.css";
import AuthProvider from "@/components/AuthProvider";
import Shell from "@/components/Shell";

export const metadata = {
  title: "MedNavigator — AI healthcare navigation & cost transparency",
  description: "Find the right doctor, compare hospitals and know the likely cost before you go. Indicative estimates, not medical advice.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body suppressHydrationWarning>
        <AuthProvider>
          <Shell>{children}</Shell>
          <footer className="foot">
            MedNavigator is a navigation aid. Cost figures are <b>indicative</b> and built on synthetic demo data. It does not diagnose or replace a doctor. Emergency? Call <b>108</b> / <b>112</b>.
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
