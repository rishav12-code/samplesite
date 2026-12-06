import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "./compact.css";
import "./commerce.css";
import { QuickView } from "@/components/quick-view";
import { MotionProvider, PageMotion } from "@/components/motion-ui";
import { CartProvider, AuthProvider, ToastProvider } from "@/lib/store";
import { Header, Footer, Loader, RouteLoader, WelcomePopup, CartDrawer, FlyLayer } from "@/components/chrome";

export const metadata: Metadata = {
  title: "Prabhat Printing Zone — Your Ideas. Our Prints.",
  description: "Premium on-demand printing from Haldwani. T-shirts, mugs, visiting cards, photo frames & more. MOQ from 1 pc.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.getItem('pp_theme')==='dark'){document.documentElement.classList.add('dark')}}catch(e){}" }} />
        <link rel="preload" as="image" href="/images/hero.jpg" />
        <link rel="preconnect" href="https://images.pexels.com" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,500;0,9..144,600;1,9..144,400;1,9..144,500&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Great+Vibes&family=Bebas+Neue&family=Pacifico&family=Lilita+One&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#FAF7F1] text-[#141210]">
        <AuthProvider>
          <CartProvider>
            <ToastProvider>
              <MotionProvider>
              <Loader />
              <RouteLoader />
              <Header />
              <main className="min-h-screen"><PageMotion>{children}</PageMotion></main>
              <Footer />
              <WelcomePopup />
              <CartDrawer />
              <FlyLayer />
              <QuickView />
              </MotionProvider>
            </ToastProvider>
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
