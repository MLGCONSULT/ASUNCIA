import "./globals.css";
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0f1936" };
export const metadata = { title: "Koos & Go", description: "Groupes de rencontre mensuels des clubs KOOS" };
export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
