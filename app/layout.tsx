import "./globals.css";
import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "列国纪事｜粉丝大陆管理平台",
  description: "粉丝大陆国家资料、地图与历史档案管理平台",
  applicationName: "列国纪事",
  appleWebApp: {
    capable: true,
    title: "列国纪事",
    statusBarStyle: "black-translucent",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0b1220",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
