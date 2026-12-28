import type { Metadata } from "next";
import { JetBrains_Mono, Libre_Baskerville, Public_Sans } from "next/font/google";
import "./globals.css";
import { SiteHeader } from "./_components/site-header";
import { SiteFooter } from "./_components/site-footer";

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
  metadataBase: new URL("https://nexova.com"),
  title: {
    default: "Nexova Solutions — Consultora de RRHH y adquisición de talento",
    template: "%s — Nexova Solutions",
  },
  description:
    "Consultora de recursos humanos con más de 10 años ayudando a empresas de tecnología, retail y servicios financieros en España y Estados Unidos a encontrar y desarrollar talento.",
  openGraph: {
    title: "Nexova Solutions",
    description: "Consultora de recursos humanos y adquisición de talento. Valencia y Miami.",
    url: "https://nexova.com",
    siteName: "Nexova Solutions",
    locale: "es_ES",
    type: "website",
  },
};

const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Nexova",
  description: "Consultora de recursos humanos y adquisición de talento",
  url: "https://nexova.com",
  foundingDate: "2011",
  address: [
    {
      "@type": "PostalAddress",
      addressCountry: "ES",
      addressLocality: "Valencia",
      addressRegion: "Comunidad Valenciana",
    },
    {
      "@type": "PostalAddress",
      addressCountry: "US",
      addressLocality: "Miami",
      addressRegion: "Florida",
    },
  ],
  contactPoint: {
    "@type": "ContactPoint",
    telephone: "+34-960-123-456",
    contactType: "customer service",
    availableLanguage: ["Spanish", "English"],
  },
  sameAs: ["https://linkedin.com/company/nexova", "https://instagram.com/nexova"],
};

// Aplica el tema y el meta color-scheme antes del primer paint para evitar FOUC.
const themeInitScript = `(function(){try{var s=localStorage.getItem('nexova-theme');var m=document.querySelector('meta[name="color-scheme"]');if(s==='light'||s==='dark'){document.documentElement.setAttribute('data-theme',s);if(m)m.content=s;}else{var sys=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.setAttribute('data-theme',sys);if(m)m.content='light dark';}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={`${libreBaskerville.variable} ${publicSans.variable} ${jetbrainsMono.variable} h-full scroll-smooth antialiased`}
    >
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-full flex-col bg-bg text-ink">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
        />
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-accent-ink focus:outline-none"
        >
          Saltar al contenido principal
        </a>
        <SiteHeader />
        <div id="contenido" className="flex-1">
          {children}
        </div>
        <SiteFooter />
      </body>
    </html>
  );
}
