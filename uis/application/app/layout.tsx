import type { Metadata } from "next";
import { JetBrains_Mono, Libre_Baskerville, Public_Sans } from "next/font/google";
import "./globals.css";
import { AppShell } from "./_components/app-shell";

const libreBaskerville = Libre_Baskerville({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-libre-baskerville",
  display: "swap",
});

const publicSans = Public_Sans({
  subsets: ["latin"],
  variable: "--font-public-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Nexova · Operaciones",
    template: "%s · Nexova Operaciones",
  },
  description: "Aplicación interna de operaciones de Nexova: directorio de proveedores y gestor de incidencias.",
};

// Aplica el tema y el meta color-scheme antes del primer paint para evitar FOUC.
const themeInitScript = `(function(){try{var s=localStorage.getItem('nexova-theme');var m=document.querySelector('meta[name="color-scheme"]');if(s==='light'||s==='dark'){document.documentElement.setAttribute('data-theme',s);if(m)m.content=s;}else{var sys=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.setAttribute('data-theme',sys);if(m)m.content='light dark';}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={`${libreBaskerville.variable} ${publicSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full bg-bg text-ink">
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-accent-ink focus:outline-none"
        >
          Saltar al contenido principal
        </a>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
