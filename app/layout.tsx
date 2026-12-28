import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/manrope";
import "@fontsource/noto-sans-devanagari/devanagari-400.css";
import "@fontsource/noto-sans-devanagari/devanagari-600.css";
import "@fontsource/noto-sans-gujarati/gujarati-400.css";
import "@fontsource/noto-sans-gujarati/gujarati-600.css";
import "@fontsource/noto-sans-bengali/bengali-400.css";
import "@fontsource/noto-sans-bengali/bengali-600.css";
import "@fontsource/noto-sans-gurmukhi/gurmukhi-400.css";
import "@fontsource/noto-sans-gurmukhi/gurmukhi-600.css";
import "@fontsource/noto-sans-tamil/tamil-400.css";
import "@fontsource/noto-sans-tamil/tamil-600.css";
import "@fontsource/noto-sans-telugu/telugu-400.css";
import "@fontsource/noto-sans-telugu/telugu-600.css";
import "@fontsource/noto-sans-kannada/kannada-400.css";
import "@fontsource/noto-sans-kannada/kannada-600.css";
import "@fontsource/noto-sans-malayalam/malayalam-400.css";
import "@fontsource/noto-sans-malayalam/malayalam-600.css";
import "@fontsource/noto-sans-oriya/oriya-400.css";
import "@fontsource/noto-sans-oriya/oriya-600.css";
import type { Metadata, Viewport } from "next";
import "./style.css";

const title = "PAKKA? — Compare agreement terms in 11 languages";
const description =
  "Describe a deal separately by voice or text. Compare prices, tax, deadlines and missing terms, then confirm the same wording together and save a PDF.";
const previewImage = {
  url: "/og-preview.png",
  width: 1200,
  height: 630,
  alt: "PAKKA? — Two people comparing deal expectations",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://pakka-psi.vercel.app"),
  applicationName: "PAKKA?",
  title,
  description,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "PAKKA?",
    url: "/",
    title,
    description,
    images: [previewImage],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [previewImage],
  },
};

export const viewport: Viewport = {
  themeColor: "#F7F3EA",
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
