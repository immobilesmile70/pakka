import "@fontsource-variable/dm-sans";
import "@fontsource-variable/fraunces";
import "./style.css";
export const metadata = {
  title: "PAKKA? | Agreement check",
  description:
    "Compare two accounts of a deal, resolve the differences and confirm a shared summary.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
